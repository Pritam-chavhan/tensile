// Crowd sounds, synthesised like everything else here: no recordings.
//
// Applause is a few hundred short noise bursts, one per clap, each with its
// own brightness, loudness and place in the stereo field, rendered into a
// buffer in one go. The whistle is the two-finger kind: a bright sine that
// rises, wavers and falls.

export class CrowdSynth {
  constructor(ctx, out) {
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = 0.55;
    this.out.connect(out);
    this.lastWhistle = -10;
  }

  applause(intensity = 0.6, { short = false } = {}) {
    const ctx = this.ctx;
    const sr = ctx.sampleRate;
    const dur = short ? 1.4 : 2.2 + intensity * 1.8;
    const people = Math.round(6 + intensity * 14);
    const n = Math.floor(sr * (dur + 0.3));
    const buf = ctx.createBuffer(2, n, sr);
    const L = buf.getChannelData(0);
    const R = buf.getChannelData(1);
    for (let p = 0; p < people; p++) {
      const rate = 3 + Math.random() * 2.4; // claps per second
      const pan = Math.random();
      const bright = 0.35 + Math.random() * 0.5; // one-pole low-pass coefficient
      const loud = 0.25 + Math.random() * 0.5;
      const start = Math.random() * 0.35 * (short ? 0.3 : 1);
      for (let t = start; t < dur; t += (1 / rate) * (0.85 + Math.random() * 0.3)) {
        // swell in, fade out
        const env = Math.min(1, t / 0.3) * Math.pow(1 - t / dur, 1.4);
        if (Math.random() > env + 0.1) continue;
        const i0 = Math.floor(t * sr);
        const len = Math.floor(sr * (0.006 + Math.random() * 0.01));
        let y = 0;
        const g = loud * env * (0.7 + Math.random() * 0.3);
        for (let i = 0; i < len * 4 && i0 + i < n; i++) {
          const x = (Math.random() * 2 - 1) * Math.exp(-i / len);
          y += bright * (x - y);
          const v = (x - y * 0.6) * g;
          L[i0 + i] += v * (1 - pan);
          R[i0 + i] += v * pan;
        }
      }
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'peaking';
    bp.frequency.value = 1800;
    bp.Q.value = 0.7;
    bp.gain.value = 3;
    const g = ctx.createGain();
    g.gain.value = 0.32 + intensity * 0.18;
    src.connect(bp).connect(g).connect(this.out);
    src.start();
  }

  whistle(delay = 0) {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    if (t0 - this.lastWhistle < 1.5) return;
    this.lastWhistle = t0;
    const f0 = 2300 + Math.random() * 500;
    const notes = Math.random() < 0.5 ? [[0, 0.32, 1, 1.32], [0.4, 0.5, 1.2, 0.9]] : [[0, 0.6, 1, 1.25]];
    for (const [at, len, from, to] of notes) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      const s = t0 + at;
      o.frequency.setValueAtTime(f0 * from, s);
      o.frequency.exponentialRampToValueAtTime(f0 * to, s + len * 0.6);
      o.frequency.exponentialRampToValueAtTime(f0 * to * 0.94, s + len);
      const vib = ctx.createOscillator();
      vib.frequency.value = 7;
      const vg = ctx.createGain();
      vg.gain.value = 35;
      vib.connect(vg).connect(o.frequency);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, s);
      g.gain.linearRampToValueAtTime(0.07, s + 0.03);
      g.gain.setValueAtTime(0.07, s + len - 0.06);
      g.gain.linearRampToValueAtTime(0, s + len);
      o.connect(g).connect(this.out);
      o.start(s);
      vib.start(s);
      o.stop(s + len + 0.02);
      vib.stop(s + len + 0.02);
    }
  }
}
