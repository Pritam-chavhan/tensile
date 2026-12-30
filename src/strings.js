// The strings on screen: geometry, the vibration you see, and pluck detection.

import { dist, segmentIntersection } from './geometry.js';
import { KSString } from './audio/ksCore.js';

let nextId = 1;

export class AirString {
  /**
   * @param {{x:number,y:number}} a  one anchor
   * @param {{x:number,y:number}} b  the other anchor
   * @param {object} pitch           { midi, freq }
   */
  constructor(a, b, pitch, { kind = 'free', width = 2 } = {}) {
    this.id = `s${nextId++}`;
    this.a = { ...a };
    this.b = { ...b };
    this.kind = kind;
    this.width = width;
    this.setPitch(pitch);
    this.excitations = [];
    this.born = performance.now();
    this.muted = false;
    this.lastPluck = -Infinity;
  }

  setPitch({ midi, freq }) {
    this.midi = midi;
    this.freq = freq;
    // the picture vibrates slowly enough to see, but higher strings shimmer faster
    this.visualHz = 5.5 + 4.2 * Math.log2(Math.max(30, freq) / 65);
    this.visualDecay = Math.min(3.2, KSString.decayTime(freq) * 0.32);
  }

  get length() {
    return dist(this.a, this.b);
  }

  /** Register a pluck at position u (0..1 along the string). */
  pluck(u, velocity, now, dir = 1) {
    const L = this.length;
    const amp = (5 + 26 * velocity) * Math.min(1, L / 260) * dir;
    this.excitations.push({ u: Math.min(0.92, Math.max(0.08, u)), amp, t0: now });
    if (this.excitations.length > 3) this.excitations.shift();
    this.lastPluck = now;
  }

  mute(now) {
    // fade out what is ringing on screen
    for (const e of this.excitations) e.amp *= 0.25;
    this.lastPluck = Math.min(this.lastPluck, now - 2000);
  }

  /**
   * Transverse displacement (px) at fraction x of the length. A plucked ideal
   * string is a sum of standing waves sin(nπx); the pluck point sets how much
   * of each harmonic there is: b_n ∝ sin(nπβ) / n².
   */
  displacement(x, now) {
    let y = 0;
    for (const e of this.excitations) {
      const t = (now - e.t0) / 1000;
      if (t > this.visualDecay * 4) continue;
      const beta = e.u;
      const norm = 2 / (Math.PI * Math.PI * beta * (1 - beta));
      for (let n = 1; n <= 7; n++) {
        const f = this.visualHz * n;
        if (f > 26) break; // faster than the screen can show; would just flicker
        const bn = (norm * Math.sin(n * Math.PI * beta)) / (n * n);
        const env = Math.exp(-t / (this.visualDecay / Math.pow(n, 0.7)));
        y += e.amp * bn * Math.sin(n * Math.PI * x) * Math.cos(2 * Math.PI * f * t) * env;
      }
    }
    return y;
  }

  /** 0..1, how strongly the string is still ringing (for glow). */
  energy(now) {
    let e = 0;
    for (const ex of this.excitations) {
      const t = (now - ex.t0) / 1000;
      e += (Math.abs(ex.amp) / 31) * Math.exp(-t / this.visualDecay);
    }
    return Math.min(1, e);
  }

  /** Normalised geometry so a string set can be shared in a link. */
  toJSON(w, h) {
    return [this.a.x / w, this.a.y / h, this.b.x / w, this.b.y / h].map((v) => Math.round(v * 1000) / 1000);
  }
}

/**
 * Finds strings crossed by moving fingertips.
 *
 * Every frame each fingertip has a short path (where it was → where it is).
 * A pluck is that path crossing a string. Fast sweeps across several strings
 * in one frame come back ordered by when each crossing happened, with a delay
 * so the notes roll like a real strum instead of firing as one block.
 */
export class PluckDetector {
  constructor({ cooldownMs = 85, minSpeed = 0.12, maxSpread = 0.045, maxJump = 0.5 } = {}) {
    this.cooldownMs = cooldownMs;
    this.maxJump = maxJump; // a tip that "teleports" this far in one frame is a tracking glitch
    this.minSpeed = minSpeed; // in screen diagonals per second
    this.maxSpread = maxSpread;
    this.last = new Map(); // `${pointerKey}|${stringId}` -> time
  }

  /**
   * @param {Array<{key:string, group?:string, prev:{x,y}, curr:{x,y}, dt:number}>} pointers
   *   `group` ties fingertips of one hand together: a strum with four fingers
   *   still sounds each string once, like a pick.
   * @param {AirString[]} strings
   * @param {number} now   ms
   * @param {number} diag  screen diagonal in px
   */
  detect(pointers, strings, now, diag) {
    const hits = [];
    for (const p of pointers) {
      if (!p.prev || !p.curr || p.dt <= 0) continue;
      const travel = dist(p.prev, p.curr);
      if (travel > this.maxJump * diag) continue;
      const speed = travel / p.dt / diag; // diagonals per second
      if (speed < this.minSpeed) continue;
      for (const s of strings) {
        if (s.muted) continue;
        const hit = segmentIntersection(p.prev, p.curr, s.a, s.b);
        if (!hit) continue;
        const k = `${p.group ?? p.key}|${s.id}`;
        const lastT = this.last.get(k) ?? -Infinity;
        if (now - lastT < this.cooldownMs) continue;
        this.last.set(k, now);
        // which way the finger crossed, so the drawn string swings the right way
        const cross = (s.b.x - s.a.x) * (p.curr.y - p.prev.y) - (s.b.y - s.a.y) * (p.curr.x - p.prev.x);
        const velocity = Math.min(1, Math.max(0.06, Math.pow((speed - this.minSpeed) / 3.2, 0.75)));
        hits.push({ string: s, key: p.key, t: hit.t, u: hit.u, speed, velocity, dir: cross > 0 ? 1 : -1, dt: p.dt });
      }
    }
    hits.sort((a, b) => a.t - b.t);
    if (hits.length) {
      const t0 = hits[0].t;
      for (const h of hits) h.delay = Math.min(this.maxSpread, Math.max(0, (h.t - t0) * h.dt));
    }
    if (this.last.size > 4000) this.last.clear();
    return hits;
  }
}

/** Six horizontal strings for Guitar mode, low E on top like a guitar held in front of you. */
export function guitarLayout(w, h) {
  const portrait = h > w;
  const x0 = w * (portrait ? 0.12 : 0.36);
  const x1 = w * (portrait ? 0.88 : 0.93);
  const y0 = h * (portrait ? 0.5 : 0.3);
  const y1 = h * (portrait ? 0.78 : 0.74);
  return Array.from({ length: 6 }, (_, i) => {
    const y = y0 + ((y1 - y0) * i) / 5;
    // a slight fan, like strings spreading from the nut to the bridge
    return { a: { x: x0, y: y + (i - 2.5) * -2 }, b: { x: x1, y: y + (i - 2.5) * 3 }, width: 3.4 - i * 0.42 };
  });
}
