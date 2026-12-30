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
  const base = Math.min(w * (portrait ? 0.32 : 0.16), h * 0.27);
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
 * Generous hit test: the drums are drawn in perspective, so the head is a
 * thin ellipse on screen, but a hand coming down onto it in front of a camera
 * wobbles vertically. Accept a taller area, and keep r (for zones) honest.
 */
export function hitPoint(drum, p) {
  const dx = (p.x - drum.x) / drum.rx;
  const dyLoose = (p.y - drum.y) / (drum.ry * 1.9);
  if (Math.hypot(dx, dyLoose) > 1.08) return null;
  const r = Math.min(1, Math.hypot(dx, (p.y - drum.y) / (drum.ry * 1.4)));
  return { r, dx };
}

/**
 * Finds strikes the way a drum feels them: at the moment of impact.
 *
 * A fingertip that was moving down quickly and then suddenly stops (or turns
 * back up) has just hit something. If that happens over a drum head, that's
 * a stroke, however small the movement was. A very fast stroke that dives
 * into the head without stopping counts too.
 *
 * Fingertips of one hand on one drum make one stroke (the strongest), and a
 * stroke where the palm itself comes down is a closed, flat-hand bol.
 */
export class StrikeDetector {
  constructor({ minSpeed = 0.28, cooldownMs = 95, release = 0.4 } = {}) {
    this.minSpeed = minSpeed; // screen diagonals per second, downward
    this.cooldownMs = cooldownMs;
    this.release = release; // impact = speed falls below this share of its peak
    this.state = new Map();
    this.last = new Map();
  }

  /**
   * @param {Array<{key, group, prev, curr, dt, palm?}>} pointers
   *   `palm` marks the palm centre of a hand, `flat` that the hand is open and flat
   * @param {{bayan, dayan}} drums
   */
  detect(pointers, drums, now, diag) {
    const raw = [];
    for (const p of pointers) {
      if (!p.prev || p.dt <= 0) continue;
      const vy = (p.curr.y - p.prev.y) / p.dt / diag;
      let st = this.state.get(p.key);
      if (!st) { st = { armed: false, peak: 0 }; this.state.set(p.key, st); }
      let fire = false;
      if (vy > this.minSpeed) {
        st.armed = true;
        st.peak = Math.max(st.peak, vy);
        // a very fast dive into a head counts at once
        if (vy > this.minSpeed * 3.2) {
          for (const d of [drums.bayan, drums.dayan]) if (hitPoint(d, p.curr) && !hitPoint(d, p.prev)) fire = true;
        }
      } else if (st.armed && vy < st.peak * this.release) {
        fire = true;
      }
      if (!fire) continue;
      const peak = Math.max(st.peak, vy);
      st.armed = false;
      st.peak = 0;
      for (const drum of [drums.bayan, drums.dayan]) {
        const hp = hitPoint(drum, p.curr) ?? hitPoint(drum, p.prev);
        if (!hp) continue;
        raw.push({
          drum: drum.name, group: p.group ?? p.key, palm: !!p.palm, flat: !!p.flat, r: hp.r, p: p.curr,
          velocity: Math.min(1, Math.max(0.3, 0.38 + (peak - this.minSpeed) / 1.2)),
        });
        break;
      }
    }
    const byHandDrum = new Map();
    for (const s of raw) {
      const k = `${s.group}|${s.drum}`;
      (byHandDrum.get(k) ?? byHandDrum.set(k, []).get(k)).push(s);
    }
    const out = [];
    for (const [k, list] of byHandDrum) {
      if (now - (this.last.get(k) ?? -Infinity) < this.cooldownMs) continue;
      this.last.set(k, now);
      // a slap: the palm lands too, from an open, flat hand (resting the heel
      // of a curled hand on the bayan is just how Ge is played)
      const closed = list.some((x) => x.palm && x.flat);
      const fingers = list.filter((x) => !x.palm);
      const best = (fingers.length ? fingers : list).reduce((a, b) => (b.velocity > a.velocity ? b : a));
      out.push({ ...best, closed, bol: bolFor(best.drum, best.r, closed) });
    }
    if (this.state.size > 400) this.state.clear();
    return out;
  }
}
