// Extended Karplus–Strong plucked string.
//
// Karplus & Strong (1983) showed that a short burst of noise fed through a
// delay line with an averaging filter in its feedback loop sounds like a
// plucked string. Jaffe & Smith (1983) extended it with the pieces used here:
//
//   * an allpass filter in the loop for exact (fractional-sample) tuning,
//   * a pick-position comb on the excitation, so plucking near the end of a
//     string sounds thin and bright while plucking the middle sounds round,
//   * a pick-direction low-pass whose cutoff follows pluck velocity, so a
//     soft touch is dark and a fast swipe is bright,
//   * a per-period loop gain derived from a target decay time (T60).
//
// This file has no browser dependencies so the exact same code runs inside
// the AudioWorklet and in the Node test suite.

const MIN_FREQ = 30;

/**
 * Instrument voices. Same algorithm, different physics:
 *   loss     weight of the previous sample in the loop's loss filter
 *            (0.5 = plain average; lower = brighter, longer-ringing highs)
 *   sustain  multiplies the natural decay time
 *   buzz     a soft limit on the string's travel inside the loop, like the
 *            curved jawari bridge of a sitar: loud notes buzz, and the buzz
 *            fades as the note dies away
 *   pick     default pluck position (fraction of the length)
 *   gain     output level, so every voice sounds about as loud
 */
export const VOICES = {
  guitar: { loss: 0.5, sustain: 1, buzz: 0, pick: 0.22, gain: 1 },
  harp: { loss: 0.36, sustain: 1.7, buzz: 0, pick: 0.42, gain: 0.9 },
  sitar: { loss: 0.44, sustain: 1.5, buzz: 0.6, pick: 0.12, gain: 1.45 },
};
const MAX_FREQ = 4200;

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Small, fast, seedable PRNG (mulberry32) so tests are deterministic. */
export function makeRng(seed = 0x9e3779b9) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class KSString {
  /**
   * @param {number} sampleRate
   * @param {object} [opts]
   * @param {number} [opts.sustain=1]   multiplies the natural decay time
   * @param {() => number} [opts.rng]   random source in [0, 1)
   */
  constructor(sampleRate, opts = {}) {
    this.sr = sampleRate;
    this.size = Math.ceil(sampleRate / MIN_FREQ) + 8;
    this.buf = new Float32Array(this.size);
    this.w = 0;
    this.sustain = opts.sustain ?? 1;
    this.loss = opts.loss ?? 0.5;
    this.buzz = opts.buzz ?? 0;
    this.gain = opts.gain ?? 1;
    this.rng = opts.rng ?? Math.random;

    // filter states
    this.lossPrev = 0; // previous delay-line output (for the averaging filter)
    this.apIn = 0; // allpass x[n-1]
    this.apOut = 0; // allpass y[n-1]
    this.dcIn = 0;
    this.dcOut = 0;

    this.quiet = 0; // consecutive near-silent samples
    this.active = false;
    this.dampSamples = 0; // > 0 while a mute is in progress
    this.pending = []; // scheduled plucks: { at, velocity, position }
    this.clock = 0;

    this.setFrequency(220);
  }

  /** Natural decay time (s) for a frequency: low strings ring longer. */
  static decayTime(freq, sustain = 1) {
    return clamp(7.5 * Math.pow(110 / freq, 0.55), 0.9, 14) * sustain;
  }

  /** Switch instrument voice (see VOICES). */
  setVoice(name) {
    const v = VOICES[name] ?? VOICES.guitar;
    this.loss = v.loss;
    this.sustain = v.sustain;
    this.buzz = v.buzz;
    this.gain = v.gain;
    this.voice = name in VOICES ? name : 'guitar';
    this.setFrequency(this.freq ?? 220);
  }

  setFrequency(freq) {
    const f = clamp(freq, MIN_FREQ, MAX_FREQ);
    this.freq = f;
    // Total loop delay must be sr / f samples. The loss filter adds `loss`
    // samples of delay, the allpass adds `frac`, the delay line the rest.
    const period = this.sr / f;
    const lossDelay = this.loss ?? 0.5;
    let d = Math.floor(period - lossDelay - 0.15);
    if (d < 2) d = 2;
    const frac = period - lossDelay - d; // ~[0.15, 1.15): keeps the allpass well-behaved
    this.D = d;
    this.C = (1 - frac) / (1 + frac);
    this.period = period;
    const t60 = KSString.decayTime(f, this.sustain);
    // amplitude after t60 seconds (= f * t60 periods) should be 1e-3
    this.g = Math.pow(0.001, 1 / (f * t60));
  }

  /**
   * Excite the string.
   * @param {number} velocity  0..1, sets loudness and brightness
   * @param {number} position  0..0.5, pluck point as a fraction of the length
   * @param {number} [delaySamples=0] start this many samples in the future
   */
  pluck(velocity = 0.7, position = 0.25, delaySamples = 0) {
    if (delaySamples > 0) {
      this.pending.push({ at: this.clock + Math.round(delaySamples), velocity, position });
      return;
    }
    this._excite(velocity, position);
  }

  _excite(velocity, position) {
    const v = clamp(velocity, 0, 1);
    const n = Math.max(2, this.D);
    const e = new Float32Array(n);

    // 1. white noise burst
    let mean = 0;
    for (let i = 0; i < n; i++) {
      e[i] = this.rng() * 2 - 1;
      mean += e[i];
    }
    mean /= n;

    // 2. pick-direction low-pass: soft pluck = dark, hard pluck = bright
    const b = 0.86 - 0.78 * v;
    let lp = 0;
    for (let i = 0; i < n; i++) {
      lp = (1 - b) * (e[i] - mean) + b * lp;
      e[i] = lp;
    }

    // 3. pick-position comb: notches the harmonics that have a node at the pick point
    const p = clamp(position, 0.04, 0.5);
    const lag = Math.max(1, Math.round(p * n));
    for (let i = n - 1; i >= lag; i--) e[i] -= e[i - lag];

    // 4. normalise and scale by a gentle velocity curve
    let peak = 1e-9;
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(e[i]));
    const amp = (0.12 + 0.88 * Math.pow(v, 1.4)) * 0.9 / peak;

    // a real re-pluck partly stops what was already ringing
    for (let i = 0; i < this.size; i++) this.buf[i] *= 0.45;

    // write the excitation into the delay line (most recent sample first)
    for (let k = 0; k < n; k++) {
      let idx = this.w - 1 - k;
      if (idx < 0) idx += this.size;
      this.buf[idx] += e[k] * amp;
    }
    this.active = true;
    this.quiet = 0;
  }

  /** Mute the string over ~60 ms, like a palm resting on it. */
  damp(ms = 60) {
    this.dampSamples = Math.round((ms / 1000) * this.sr);
  }

  /** Produce the next output sample. */
  tick() {
    this.clock++;
    if (this.pending.length) {
      for (let i = this.pending.length - 1; i >= 0; i--) {
        const p = this.pending[i];
        if (p.at <= this.clock) {
          this.pending.splice(i, 1);
          this._excite(p.velocity, p.position);
        }
      }
    }
    if (!this.active) return 0;

    let r = this.w - this.D;
    if (r < 0) r += this.size;
    const x = this.buf[r];

    // loss filter: two-point weighted average (gentle high cut)
    const loss = (1 - this.loss) * x + this.loss * this.lossPrev;
    this.lossPrev = x;

    // allpass for the fractional part of the delay
    const ap = this.C * loss + this.apIn - this.C * this.apOut;
    this.apIn = loss;
    this.apOut = ap;

    let g = this.g;
    if (this.dampSamples > 0) {
      g *= 0.985;
      this.dampSamples--;
    }
    let y = g * ap;
    if (this.buzz > 0) {
      // jawari: a gentle cubic bend on the string's travel. Big swings get
      // squashed a little (so energy only ever goes down) and the lost energy
      // reappears as bright upper harmonics; quiet tails pass through clean.
      if (y > 1) y = 1;
      else if (y < -1) y = -1;
      y -= this.buzz * y * y * y;
    }
    this.buf[this.w] = y;
    this.w++;
    if (this.w >= this.size) this.w = 0;

    // DC blocker on the output only
    const out = y - this.dcIn + 0.995 * this.dcOut;
    this.dcIn = y;
    this.dcOut = out;

    if (Math.abs(out) < 2e-5) {
      if (++this.quiet > this.size * 2 && this.pending.length === 0) this._sleep();
    } else {
      this.quiet = 0;
    }
    return out * this.gain;
  }

  _sleep() {
    this.active = false;
    this.buf.fill(0);
    this.lossPrev = this.apIn = this.apOut = this.dcIn = this.dcOut = 0;
  }

  /** Render `count` samples into a new Float32Array (handy for tests). */
  render(count) {
    const out = new Float32Array(count);
    for (let i = 0; i < count; i++) out[i] = this.tick();
    return out;
  }
}
