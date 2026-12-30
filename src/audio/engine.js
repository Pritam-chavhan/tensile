// Main-thread side of the audio: loads the string worklet and builds the
// signal chain  strings -> body -> bus -> (dry + reverb) -> limiter -> speakers.
// The tabla joins at the bus (a drum has its own body).
//
// A recording tap and an analyser hang off the end so the recorder and the
// visuals hear exactly what the player hears.

import { TablaSynth } from './drums.js';
import { CrowdSynth } from './crowd.js';

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.node = null;
    this.ready = false;
    this.analyser = null;
    this.recordStream = null;
    this.reverbAmount = 0.28;
  }

  async init() {
    if (this.ready) return;
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    this.ctx = ctx;
    await ctx.audioWorklet.addModule(new URL('./stringWorklet.js', import.meta.url));
    const node = new AudioWorkletNode(ctx, 'string-bank', {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [2],
    });
    this.node = node;

    // A guitar body is a resonant box: a few broad peaks colour the tone.
    const body = [
      { f: 98, q: 1.4, g: 4.5 }, // air resonance of the cavity
      { f: 205, q: 1.6, g: 3.0 }, // top plate
      { f: 2600, q: 0.8, g: 2.0 }, // presence / pick attack
    ].map(({ f, q, g }) => {
      const b = ctx.createBiquadFilter();
      b.type = 'peaking';
      b.frequency.value = f;
      b.Q.value = q;
      b.gain.value = g;
      return b;
    });
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 45;

    node.connect(hp);
    let last = hp;
    for (const b of body) { last.connect(b); last = b; }

    const dry = ctx.createGain();
    dry.gain.value = 1;
    const wet = ctx.createGain();
    wet.gain.value = this.reverbAmount;
    const reverb = ctx.createConvolver();
    reverb.buffer = makeHallImpulse(ctx, 2.8);

    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.knee.value = 6;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.18;

    const bus = ctx.createGain();
    last.connect(bus);
    bus.connect(dry).connect(limiter);
    bus.connect(reverb).connect(wet).connect(limiter);
    this.tabla = new TablaSynth(ctx, bus);
    this.crowd = new CrowdSynth(ctx, bus);

    const out = ctx.createGain();
    out.gain.value = 0.95;
    limiter.connect(out).connect(ctx.destination);

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.6;
    out.connect(this.analyser);
    this.wave = new Float32Array(this.analyser.fftSize);

    const rec = ctx.createMediaStreamDestination();
    out.connect(rec);
    this.recordStream = rec.stream;
    this.wet = wet;

    if (ctx.state !== 'running') await ctx.resume();
    this.ready = true;
  }

  /** Output latency in ms as reported by the browser (0 when unknown). */
  latencyMs() {
    if (!this.ctx) return 0;
    return ((this.ctx.baseLatency || 0) + (this.ctx.outputLatency || 0)) * 1000;
  }

  pluck(id, freq, { velocity = 0.7, position = 0.25, pan = 0, delay = 0, sustain } = {}) {
    if (!this.ready) return;
    this.node.port.postMessage({ type: 'pluck', id, freq, velocity, position, pan, delay, sustain });
  }

  tune(id, freq) {
    this.node?.port.postMessage({ type: 'tune', id, freq });
  }

  damp(id, ms) {
    this.node?.port.postMessage({ type: 'damp', id, ms });
  }

  dampAll(ms) {
    this.node?.port.postMessage({ type: 'dampAll', ms });
  }

  remove(id) {
    this.node?.port.postMessage({ type: 'remove', id });
  }

  /** Switch every string to another instrument voice: 'guitar' | 'harp' | 'sitar'. */
  setVoice(name) {
    this.node?.port.postMessage({ type: 'voice', name });
    this.setReverb({ guitar: 0.28, harp: 0.42, sitar: 0.34 }[name] ?? 0.28);
  }

  setReverb(v) {
    this.reverbAmount = v;
    if (this.wet) this.wet.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  /** Current output waveform (for the oscilloscope ribbon). */
  waveform() {
    if (!this.analyser) return null;
    this.analyser.getFloatTimeDomainData(this.wave);
    return this.wave;
  }

  /** Loudness 0..1 of what is playing right now. */
  level() {
    const w = this.waveform();
    if (!w) return 0;
    let s = 0;
    for (let i = 0; i < w.length; i += 4) s += w[i] * w[i];
    return Math.min(1, Math.sqrt(s / (w.length / 4)) * 4);
  }
}

/**
 * Synthetic stereo impulse response: exponentially decaying noise with a
 * little pre-delay and high frequencies dying faster, like a soft hall.
 */
export function makeHallImpulse(ctx, seconds = 2.5) {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * seconds);
  const ir = ctx.createBuffer(2, len, sr);
  const pre = Math.floor(sr * 0.018);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    let lp = 0;
    for (let i = pre; i < len; i++) {
      const t = (i - pre) / sr;
      const env = Math.pow(1 - (i - pre) / (len - pre), 2.2) * Math.exp(-t * 1.6);
      const k = Math.min(0.92, 0.25 + t * 0.35); // darker as the tail goes on
      lp = (1 - k) * (Math.random() * 2 - 1) + k * lp;
      d[i] = lp * env * 0.6;
    }
  }
  return ir;
}
