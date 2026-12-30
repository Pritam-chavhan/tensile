// AudioWorklet processor: one Karplus–Strong voice per string on screen.
// Runs on the audio thread, so plucks never wait for the next video frame.
import { KSString } from './ksCore.js';

const MAX_VOICES = 48;

class StringBankProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    /** @type {Map<string, {ks: KSString, l: number, r: number, used: number}>} */
    this.voices = new Map();
    this.master = 0.32;
    this.voiceName = 'guitar';
    this.port.onmessage = (ev) => this.onMessage(ev.data);
  }

  voice(id) {
    let v = this.voices.get(id);
    if (!v) {
      if (this.voices.size >= MAX_VOICES) this.evictOldest();
      v = { ks: new KSString(sampleRate), l: 0.707, r: 0.707, used: currentFrame };
      v.ks.setVoice(this.voiceName);
      this.voices.set(id, v);
    }
    return v;
  }

  evictOldest() {
    let oldestId = null;
    let oldest = Infinity;
    for (const [id, v] of this.voices) {
      if (!v.ks.active && v.used < oldest) { oldest = v.used; oldestId = id; }
    }
    if (oldestId === null) {
      for (const [id, v] of this.voices) if (v.used < oldest) { oldest = v.used; oldestId = id; }
    }
    this.voices.delete(oldestId);
  }

  setPan(v, pan) {
    // equal-power pan, pan in [-1, 1]
    const a = (Math.max(-1, Math.min(1, pan)) + 1) * Math.PI / 4;
    v.l = Math.cos(a);
    v.r = Math.sin(a);
  }

  onMessage(msg) {
    switch (msg.type) {
      case 'pluck': {
        const v = this.voice(msg.id);
        if (msg.freq) v.ks.setFrequency(msg.freq);
        if (msg.pan !== undefined) this.setPan(v, msg.pan);
        if (msg.sustain) v.ks.sustain = msg.sustain;
        v.used = currentFrame;
        v.ks.pluck(msg.velocity ?? 0.7, msg.position ?? 0.25, (msg.delay ?? 0) * sampleRate);
        break;
      }
      case 'tune': {
        const v = this.voices.get(msg.id);
        if (v) v.ks.setFrequency(msg.freq);
        break;
      }
      case 'damp': {
        const v = this.voices.get(msg.id);
        if (v) v.ks.damp(msg.ms ?? 60);
        break;
      }
      case 'dampAll':
        for (const v of this.voices.values()) v.ks.damp(msg.ms ?? 90);
        break;
      case 'remove':
        this.voices.delete(msg.id);
        break;
      case 'voice':
        this.voiceName = msg.name;
        for (const v of this.voices.values()) v.ks.setVoice(msg.name);
        break;
      case 'master':
        this.master = msg.value;
        break;
    }
  }

  process(_inputs, outputs) {
    const out = outputs[0];
    const L = out[0];
    const R = out[1] ?? out[0];
    L.fill(0);
    if (R !== L) R.fill(0);
    for (const v of this.voices.values()) {
      const ks = v.ks;
      if (!ks.active && ks.pending.length === 0) continue;
      const gl = v.l * this.master;
      const gr = v.r * this.master;
      for (let i = 0; i < L.length; i++) {
        const s = ks.tick();
        L[i] += s * gl;
        if (R !== L) R[i] += s * gr;
      }
    }
    return true;
  }
}

registerProcessor('string-bank', StringBankProcessor);
