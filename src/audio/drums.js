// Tabla synthesis with plain Web Audio nodes (no samples).
//
// Dayan: Raman showed the loaded membrane rings at near-harmonic ratios
// 1 : 2 : 3 : 4 : 5. Each bol is the same drum excited differently:
//   Na  (rim)     strong 2nd-3rd harmonics, bright ring + a sharp click
//   Tin (middle)  fundamental and 2nd harmonic, softer
//   Tun (centre)  mostly the fundamental, long and round
//   Te  (flat)    damped: a dry slap, almost no pitch
// Bayan: a low, loosely tuned membrane.
//   Ge  open bass that rises a little in pitch, and more if you "press" (meend)
//   Ke  flat-hand slap, closed and short

import { BOL_PARTS } from '../tabla.js';

const DAYAN_PARTIALS = {
  na: { amps: [0.32, 0.95, 0.6, 0.34, 0.18], decays: [0.85, 0.7, 0.48, 0.34, 0.24], click: 0.55, clickHz: 3800 },
  tin: { amps: [0.9, 0.62, 0.24, 0.1, 0.05], decays: [1.0, 0.62, 0.4, 0.28, 0.2], click: 0.25, clickHz: 2600 },
  tun: { amps: [1.0, 0.28, 0.08], decays: [1.35, 0.5, 0.3], click: 0.12, clickHz: 1500 },
};

export class TablaSynth {
  /**
   * @param {AudioContext} ctx
   * @param {AudioNode} bus  where the drums join the mix
   */
  constructor(ctx, bus) {
    this.ctx = ctx;
    this.bus = bus;
    this.dayanHz = 261.63; // tuned to Sa (C4), the root of the string scales
    this.bayanHz = 92;
    this.noise = makeNoise(ctx);
    this.lastGe = null;
  }

  /** Play a spoken bol (dha, dhin, na, ge...) on one or both drums. */
  bol(name, velocity = 0.8, when = this.ctx.currentTime, pan = 0) {
    const [d, b] = BOL_PARTS[name] ?? [null, null];
    if (d) this.dayan(d, velocity, when, pan + 0.25);
    if (b) this.bayan(b, velocity, when, pan - 0.25);
  }

  out(pan, when) {
    const g = this.ctx.createGain();
    const p = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (p) {
      p.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), when);
      g.connect(p).connect(this.bus);
    } else g.connect(this.bus);
    return g;
  }

  partial(dest, freq, amp, decay, when) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq, when);
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(amp, when + 0.0025);
    g.gain.exponentialRampToValueAtTime(0.0001, when + decay * 1.6);
    o.connect(g).connect(dest);
    o.start(when);
    o.stop(when + decay * 1.6 + 0.05);
    return o;
  }

  click(dest, amp, hz, dur, when, type = 'highpass') {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = hz;
    f.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(amp, when);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(f).connect(g).connect(dest);
    src.start(when, Math.random() * 0.5);
    src.stop(when + dur + 0.02);
  }

  dayan(bol, velocity, when, pan) {
    const v = 0.2 + 0.8 * velocity;
    const out = this.out(pan, when);
    out.gain.value = 0.42 * v;
    if (bol === 'te') {
      this.click(out, 0.9, 1800, 0.05, when, 'bandpass');
      this.partial(out, this.dayanHz * 0.5, 0.5, 0.05, when);
      return;
    }
    const spec = DAYAN_PARTIALS[bol] ?? DAYAN_PARTIALS.na;
    // harder strokes ring a touch sharp at first, like a real membrane
    spec.amps.forEach((a, i) => {
      const o = this.partial(out, this.dayanHz * (i + 1), a, spec.decays[i] * (0.7 + 0.3 * velocity), when);
      o.frequency.setValueAtTime(this.dayanHz * (i + 1) * (1 + 0.006 * velocity), when);
      o.frequency.exponentialRampToValueAtTime(this.dayanHz * (i + 1), when + 0.08);
    });
    this.click(out, spec.click, spec.clickHz, 0.012, when);
  }

  bayan(bol, velocity, when, pan) {
    const v = 0.2 + 0.8 * velocity;
    const out = this.out(pan, when);
    out.gain.value = 0.62 * v;
    if (bol === 'ke') {
      this.click(out, 0.8, 520, 0.06, when, 'lowpass');
      this.partial(out, this.bayanHz * 1.35, 0.6, 0.07, when);
      return;
    }
    const f0 = this.bayanHz;
    const o1 = this.partial(out, f0, 1.0, 1.1, when);
    const o2 = this.partial(out, f0 * 2.02, 0.22, 0.5, when);
    // the characteristic little upward swoop of an open Ge
    for (const [o, m] of [[o1, 1], [o2, 2.02]]) {
      o.frequency.setValueAtTime(f0 * m * 0.94, when);
      o.frequency.exponentialRampToValueAtTime(f0 * m, when + 0.12);
    }
    this.click(out, 0.35, 900, 0.02, when, 'lowpass');
    this.lastGe = { oscs: [[o1, 1], [o2, 2.02]], until: when + 1.6 };
  }

  /** Meend: press the bayan after a Ge to slide its pitch up (ratio 1..1.5). */
  meend(ratio) {
    const g = this.lastGe;
    const now = this.ctx.currentTime;
    if (!g || now > g.until) return;
    for (const [o, m] of g.oscs) o.frequency.setTargetAtTime(this.bayanHz * m * ratio, now, 0.04);
  }
}

/**
 * Plays the Teentaal theka with sample-accurate timing: a short timer looks
 * ahead and schedules each beat on the audio clock, then tells the visuals.
 */
export class ThekaPlayer {
  constructor(synth, pattern, onBeat) {
    this.synth = synth;
    this.pattern = pattern;
    this.onBeat = onBeat;
    this.bpm = 96;
    this.timer = null;
  }

  get playing() {
    return this.timer !== null;
  }

  start() {
    if (this.timer) return;
    const ctx = this.synth.ctx;
    this.beat = 0;
    this.next = ctx.currentTime + 0.08;
    this.timer = setInterval(() => this.tick(), 25);
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
  }

  tick() {
    const ctx = this.synth.ctx;
    const spb = 60 / this.bpm;
    while (this.next < ctx.currentTime + 0.12) {
      const i = this.beat % this.pattern.length;
      const bol = this.pattern[i];
      const accent = i === 0 ? 1 : i === 8 ? 0.55 : 0.72;
      this.synth.bol(bol, accent, this.next);
      const delayMs = Math.max(0, (this.next - ctx.currentTime) * 1000);
      setTimeout(() => this.onBeat?.(i, bol, accent), delayMs);
      this.next += spb;
      this.beat++;
    }
  }
}

function makeNoise(ctx) {
  const len = ctx.sampleRate;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}
