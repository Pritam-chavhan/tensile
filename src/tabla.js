// Tabla: layout, strike detection, bols and the Teentaal theka.
//
// The tabla is a pair: the small wooden dayan (right hand, tuned to Sa) and
// the big metal bayan (left hand, the bass). The black spot on each head, the
// syahi, loads the membrane so its overtones line up as harmonics, which is
// why the tabla sounds pitched instead of thuddy. C. V. Raman worked this out
// in 1920 and 1934; the synth in audio/drums.js uses exactly those harmonics.

export const BOLS = {
  na: { label: 'Na', deva: 'ना' },
  tin: { label: 'Tin', deva: 'तिं' },
  tun: { label: 'Tun', deva: 'तुन' },
  te: { label: 'Te', deva: 'ते' },
  ge: { label: 'Ge', deva: 'गे' },
  ke: { label: 'Ke', deva: 'के' },
  // two-hand bols: dayan + bayan together
  dha: { label: 'Dha', deva: 'धा' },
  dhin: { label: 'Dhin', deva: 'धिं' },
  ta: { label: 'Ta', deva: 'ता' },
};

/** Which bols the dayan and bayan play for each spoken bol. */
export const BOL_PARTS = {
  na: ['na', null], ta: ['na', null], tin: ['tin', null], tun: ['tun', null], te: ['te', null],
  ge: [null, 'ge'], ke: [null, 'ke'],
  dha: ['na', 'ge'], dhin: ['tin', 'ge'],
};

/** Teentaal: 16 beats in 4 vibhags. Beat 1 is sam (X), beat 9 is khali (0). */
export const TEENTAAL = [
  'dha', 'dhin', 'dhin', 'dha',
  'dha', 'dhin', 'dhin', 'dha',
  'dha', 'tin', 'tin', 'ta',
  'ta', 'dhin', 'dhin', 'dha',
];
export const TEENTAAL_MARKS = { 0: 'X', 4: '2', 8: '0', 12: '3' };

/** Two drums sitting on the floor in front of the player. */
export function tablaLayout(stage) {
  const { x, y, w, h } = stage;
  const portrait = h > w;
  const base = Math.min(w * (portrait ? 0.3 : 0.145), h * 0.25);
  const cy = y + h * (portrait ? 0.62 : 0.57);
  return {
    bayan: { name: 'bayan', x: x + w * (portrait ? 0.29 : 0.355), y: cy + base * 0.08, rx: base * 1.02, ry: base * 0.42, depth: base * 0.85 },
    dayan: { name: 'dayan', x: x + w * (portrait ? 0.73 : 0.645), y: cy - base * 0.04, rx: base * 0.76, ry: base * 0.31, depth: base * 1.1 },
  };
}

/** Position on a drum head: r = 0 at the centre, 1 at the rim; null if outside. */
export function headPoint(drum, p) {
  const dx = (p.x - drum.x) / drum.rx;
  const dy = (p.y - drum.y) / drum.ry;
  const r = Math.hypot(dx, dy);
  return r <= 1 ? { r, dx, dy } : null;
}

/**
 * Bol for a strike. Dayan: rim = Na, middle = Tin, centre = Tun; a flat hand
 * (three or more fingers at once) = Te. Bayan: open = Ge, flat hand = Ke.
 */
export function bolFor(drumName, r, closed = false) {
  if (drumName === 'bayan') return closed ? 'ke' : 'ge';
  if (closed) return 'te';
  if (r > 0.76) return 'na';
  if (r > 0.36) return 'tin';
  return 'tun';
}

/** Name for what the listener hears when both drums sound together. */
export function combinedBol(dayanBol, bayanBol) {
  if (bayanBol === 'ge') {
    if (dayanBol === 'na') return 'dha';
    if (dayanBol === 'tin' || dayanBol === 'tun') return 'dhin';
  }
  return null;
}

/**
 * Finds strikes: a fingertip moving down into a drum head between two frames.
 * Hands strike from above, so we look for the tip entering the head (or
 * moving down fast inside it after being lifted).
 */
export class StrikeDetector {
  constructor({ minSpeed = 0.32, cooldownMs = 110 } = {}) {
    this.minSpeed = minSpeed; // screen diagonals per second, downward
    this.cooldownMs = cooldownMs;
    this.last = new Map();
  }

  /**
   * @param {Array<{key, group, prev, curr, dt, flat?}>} pointers
   *   `flat` marks fingertips of a hand held open and flat (4+ fingers up)
   * @param {{bayan, dayan}} drums
   */
  detect(pointers, drums, now, diag) {
    const raw = [];
    for (const p of pointers) {
      if (!p.prev || p.dt <= 0) continue;
      const vy = (p.curr.y - p.prev.y) / p.dt / diag;
      if (vy < this.minSpeed) continue;
      for (const drum of [drums.bayan, drums.dayan]) {
        const hitNow = headPoint(drum, p.curr);
        if (!hitNow) continue;
        const wasIn = headPoint(drum, p.prev);
        // entering the head, or a fresh downward stroke inside it
        if (wasIn && vy < this.minSpeed * 2.2) continue;
        const k = `${p.key}|${drum.name}`;
        if (now - (this.last.get(k) ?? -Infinity) < this.cooldownMs) continue;
        this.last.set(k, now);
        raw.push({ drum: drum.name, group: p.group ?? p.key, flat: !!p.flat, r: hitNow.r, p: p.curr, velocity: Math.min(1, Math.max(0.15, (vy - this.minSpeed) / 2.2 + 0.25)) });
      }
    }
    // one hand hitting one drum with several fingers at once is a flat-hand stroke
    const out = [];
    const byHandDrum = new Map();
    for (const s of raw) {
      const k = `${s.group}|${s.drum}`;
      (byHandDrum.get(k) ?? byHandDrum.set(k, []).get(k)).push(s);
    }
    for (const list of byHandDrum.values()) {
      // several fingertips landing together from an open, flat hand
      const closed = list.length >= 3 || (list.length >= 2 && list.some((x) => x.flat));
      const first = list.reduce((a, b) => (b.velocity > a.velocity ? b : a));
      const r = list.reduce((a, b) => a + b.r, 0) / list.length;
      out.push({ ...first, r, closed, bol: bolFor(first.drum, r, closed) });
    }
    if (this.last.size > 2000) this.last.clear();
    return out;
  }
}
