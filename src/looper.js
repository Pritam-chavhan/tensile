// A one-button looper, like a guitar pedal.
//   press 1: start recording what you play
//   press 2: the take starts repeating; anything you play now is layered on
//   press 3: stop and clear

const MAX_EVENTS = 600;

export class Looper {
  constructor() {
    this.reset();
  }

  reset() {
    this.mode = 'idle'; // 'idle' | 'rec' | 'play'
    this.events = [];
    this.start = 0;
    this.length = 0;
    this.lastPos = 0;
  }

  press(now) {
    if (this.mode === 'idle') {
      this.mode = 'rec';
      this.start = now;
      this.events = [];
    } else if (this.mode === 'rec') {
      if (!this.events.length) { this.reset(); return this.mode; }
      // the loop is as long as you recorded (at least half a second)
      this.length = Math.max(500, now - this.start);
      this.mode = 'play';
      this.start = now;
      this.lastPos = 0;
      // anything played at the very start of the take fires on the first beat
    } else {
      this.reset();
    }
    return this.mode;
  }

  /** Store a pluck (only while recording or layering). */
  record(ev, now) {
    if (this.events.length >= MAX_EVENTS) return;
    if (this.mode === 'rec') this.events.push({ ...ev, t: now - this.start });
    else if (this.mode === 'play') this.events.push({ ...ev, t: (now - this.start) % this.length });
  }

  /** Events whose time has come since the last call. */
  due(now) {
    if (this.mode !== 'play') return [];
    const pos = (now - this.start) % this.length;
    const out = [];
    if (pos >= this.lastPos) {
      for (const e of this.events) if (e.t > this.lastPos && e.t <= pos) out.push(e);
    } else {
      // wrapped around the end of the loop
      for (const e of this.events) if (e.t > this.lastPos || e.t <= pos) out.push(e);
    }
    // events at exactly 0 belong to the first pass too
    if (this.lastPos === 0 && pos >= 0) for (const e of this.events) if (e.t === 0 && !out.includes(e)) out.push(e);
    this.lastPos = pos;
    return out;
  }

  /** 0..1 position in the loop while playing, time-based pulse while recording. */
  progress(now) {
    if (this.mode === 'play') return ((now - this.start) % this.length) / this.length;
    if (this.mode === 'rec') return ((now - this.start) % 1000) / 1000;
    return 0;
  }
}
