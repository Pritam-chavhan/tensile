// A small, warm crowd that sits around you and listens.
//
// Everyone is drawn in code: seated or standing figures lit by the stage,
// each with their own way of enjoying music. Quiet playing gets nods and the
// famous side-to-side head wobble, a good run gets claps, and when you stop
// after a big passage they applaud, someone whistles and a "वाह वाह!" floats up.
//
// Coordinates: every figure has its own unit box. The hip (or seat) is at
// (0, 0), y points down, and one unit is `s` pixels. Seated, the top of the
// head is at about y = -0.78.

const TAU = Math.PI * 2;
const DEVA = '"Tiro Devanagari Hindi", "Noto Sans Devanagari", "Space Grotesk", system-ui, sans-serif';

const SKIN = ['#8d5a3b', '#a86b45', '#c58b5f', '#71442b', '#b97a50', '#d39b6d', '#9b6440'];
const HAIR = ['#15100d', '#1d1511', '#261b15', '#120e0c'];
const KURTA = ['#e6e0d2', '#d8c8a2', '#8fb0cc', '#7a2633', '#c99a2e', '#3f6b4a', '#2a3a63', '#7d7d80', '#6b4a33', '#a7432f', '#e8d9b8'];
const BRIGHT = ['#d9462b', '#e07b24', '#e0b020', '#c2185b', '#d46a8c', '#2e7d5b', '#3f51b5', '#f2efe6', '#9c27b0', '#00897b'];
const PANTS = ['#2b2b33', '#3b3328', '#e9e4d8', '#4a4f5c', '#5a4632'];

export const CHEERS = ['वाह वाह!', 'क्या बात है!', 'एक और!', 'बहुत खूब!', 'जियो उस्ताद!', 'मज़ा आ गया!', 'लय भारी!', 'वाह उस्ताद!', 'शाबाश!', 'फिर से!'];

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (v, target, dt, tau) => v + (target - v) * (1 - Math.exp(-dt / tau));

export function makeRng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];

function hex(c) {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function shade(c, k) {
  const [r, g, b] = hex(c);
  const f = (v) => Math.round(clamp(v * k, 0, 255));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

// One person in the crowd. `seat` comes from the scene; the rest is chosen
// with the scene's own random seed so the same scene always seats the same
// people.
function makeMember(seat, r, style) {
  if (seat.kind === 'dog') return { ...seat, dog: true, phase: r() * TAU, lift: 0, wag: 0 };
  const kid = seat.kid ?? r() < (style.kid ?? 0.1);
  const woman = seat.woman ?? r() < (style.woman ?? 0.38);
  const elder = !kid && (seat.elder ?? r() < (style.elder ?? 0.2));
  let head = seat.head;
  if (!head) {
    if (woman) head = r() < (style.dupatta ?? 0.7) ? 'dupatta' : 'bun';
    else if (kid) head = 'hair';
    else {
      const x = r();
      const pg = style.pagdi ?? 0.25, tp = style.topi ?? 0.12, cp = style.cap ?? 0.1;
      head = x < pg ? 'pagdi' : x < pg + tp ? 'topi' : x < pg + tp + cp ? 'cap' : elder && r() < 0.5 ? 'bald' : 'hair';
    }
  }
  let prop = seat.prop;
  if (prop === undefined) {
    const p = style.props ?? {};
    const x = r();
    let acc = 0;
    prop = null;
    for (const [k, v] of Object.entries(p)) {
      acc += v;
      if (x < acc) { prop = k; break; }
    }
    if (kid && prop !== 'sparkler') prop = null;
  }
  return {
    ...seat,
    kid, woman, elder, head, prop,
    skin: pick(r, SKIN),
    hair: elder ? (r() < 0.6 ? '#bdb8ae' : '#8f8a82') : pick(r, HAIR),
    cloth: woman ? pick(r, BRIGHT) : pick(r, KURTA),
    cloth2: pick(r, BRIGHT),
    pants: pick(r, PANTS),
    jacket: !woman && !kid && r() < 0.22,
    mooch: !woman && !kid && r() < 0.6,
    beard: !woman && !kid && (elder ? r() < 0.4 : r() < 0.12),
    temper: kid ? 0.7 + r() * 0.3 : r(), // how expressive they are
    wobble: r() < 0.45, // nods side to side instead of up and down
    phase: r() * TAU,
    clapHz: 2.1 + r() * 1.2,
    delay: 0.15 + r() * 0.6,
    act: 0,
    look: 0,
    lookTarget: 0,
    nextLook: 0,
    sipAt: 3000 + r() * 9000,
    burst: 0,
  };
}

export class Audience {
  constructor(seats = [], { seed = 1, style = {}, light = [255, 190, 120] } = {}) {
    const r = makeRng(seed);
    this.rand = makeRng(seed * 7 + 3);
    this.members = seats.map((s) => makeMember(s, r, style));
    this.light = light;
    this.raw = 0; // excitement, rises with every note
    this.energy = 0; // the same, eased for drawing
    this.peak = 0;
    this.lastHit = -1e9;
    this.applauded = true;
    this.applause = 0; // ms timestamp when the current applause ends
    this.applauseFrom = 0;
    this.lastCheer = -1e9;
    this.lastBubble = -1e9;
    this.bubbles = [];
    this.events = [];
    this.now = 0;
    this.w = 1;
    this.h = 1;
  }

  layout(w, h) {
    this.w = w;
    this.h = h;
    for (const m of this.members) {
      m.px = m.x * w;
      m.py = m.y * h;
      m.ps = m.s * (m.sw ? Math.min(h, w * m.sw) : h) * (m.kid ? 0.72 : 1);
      m.faceSide = Math.sign(w / 2 - m.px) || 1;
    }
  }

  // Someone played a note. velocity 0..1
  hit(v = 0.6, now = this.now) {
    this.raw = Math.min(1.6, this.raw + 0.045 + 0.12 * v);
    this.peak = Math.max(this.peak, this.raw);
    this.applauded = false;
    this.lastHit = now;
    if (v > 0.9 && this.raw > 0.55) {
      const m = this.mostExpressive(0.4);
      if (m) m.burst = now + 900;
    }
  }

  mostExpressive(min = 0) {
    const pool = this.members.filter((m) => !m.dog && m.temper >= min);
    return pool.length ? pool[Math.floor(this.rand() * pool.length)] : null;
  }

  say(now, m = this.mostExpressive(0.3)) {
    if (!m || this.bubbles.length >= 3) return;
    // one bubble per corner of the crowd, so they never pile up
    if (this.bubbles.some((b) => Math.abs(b.m.px - m.px) < this.w * 0.14)) return;
    const text = CHEERS[Math.floor(this.rand() * CHEERS.length)];
    this.bubbles.push({ m, text, born: now, life: 2300 + this.rand() * 700 });
    this.lastBubble = now;
  }

  update(now, dt, { bpm = 92, playing = 0 } = {}) {
    this.now = now;
    this.bpm = bpm;
    const sec = dt / 1000;
    this.raw *= Math.exp(-sec / 3.4);
    if (playing) this.raw = Math.max(this.raw, 0.25); // a running theka keeps heads nodding
    this.energy = ease(this.energy, this.raw, sec, 0.35);

    // a pause after a real passage is the end of a song: applause
    if (!this.applauded && this.peak > 0.3 && now - this.lastHit > 1700 && !playing) {
      const k = clamp(this.peak, 0.3, 1.3);
      this.applauded = true;
      this.applauseFrom = now;
      this.applause = now + 2300 + 1600 * k;
      this.events.push({ type: 'applause', intensity: k });
      if (k > 0.75) this.events.push({ type: 'whistle', delay: 250 + this.rand() * 500 });
      const n = k > 0.8 ? 3 : k > 0.5 ? 2 : 1;
      for (let i = 0; i < n; i++) this.say(now + i * 400);
      this.peak = 0;
    }
    // in the middle of a big run, a cheer and a whistle now and then
    if (this.raw > 1.0 && now - this.lastCheer > 7000) {
      this.lastCheer = now;
      if (this.rand() < 0.65) this.events.push({ type: 'whistle', delay: 0 });
      this.events.push({ type: 'applause', intensity: 0.35, short: true });
      this.say(now);
    } else if (this.raw > 0.6 && now - this.lastBubble > 4200 && this.rand() < sec * 0.5) {
      this.say(now);
    }
    this.bubbles = this.bubbles.filter((b) => now - b.born < b.life);

    const clapping = now < this.applause;
    for (const m of this.members) {
      if (m.dog) {
        m.lift = ease(m.lift, this.energy > 0.7 || clapping ? 1 : 0, sec, 0.6);
        m.wag = ease(m.wag, this.energy > 0.3 ? 1 : 0, sec, 0.8);
        continue;
      }
      const target = clamp(this.energy * (0.55 + 0.9 * m.temper) + (clapping ? 0.75 : 0), 0, 1.5);
      m.act = ease(m.act, target, sec, m.delay);
      if (now > m.nextLook) {
        m.lookTarget = (this.rand() - 0.5) * (m.act > 0.2 ? 0.4 : 1.2);
        m.nextLook = now + 1800 + this.rand() * 4000;
      }
      m.look = ease(m.look, m.lookTarget, sec, 0.5);
    }
  }

  // The pose of one member right now, in unit coordinates.
  pose(m, now) {
    const beat = (now / 60000) * this.bpm;
    const a = m.act;
    const clapping = now < this.applause;
    const sw = m.woman ? 0.17 : 0.2;
    const shL = { x: -sw * 0.92, y: -0.44 };
    const shR = { x: sw * 0.92, y: -0.44 };
    let rest;
    if (m.pose === 'stand') rest = [{ x: -0.25, y: -0.05 }, { x: 0.25, y: -0.05 }];
    else if (m.pose === 'bench') rest = [{ x: -0.15, y: 0.0 }, { x: 0.15, y: 0.0 }];
    else rest = [{ x: -0.25, y: -0.03 }, { x: 0.25, y: -0.03 }];
    let L = { ...rest[0] };
    let R = { ...rest[1] };
    let mode = 'idle';
    const bursting = now < m.burst;
    if (bursting || (a > 0.95 && m.temper > 0.6)) mode = 'cheer';
    else if (clapping || (a > 0.5 && m.temper > 0.35)) mode = 'clap';
    else if (a > 0.12) mode = 'nod';
    if (m.prop === 'phone' && a > 0.55) mode = 'phone';
    if (m.prop === 'sparkler') mode = mode === 'cheer' ? 'cheer' : 'sparkler';

    const hold = { x: 0.11, y: -0.22 };
    if (mode === 'clap' || (mode === 'cheer' && m.temper < 0.8)) {
      const ph = (now / 1000) * m.clapHz * TAU + m.phase;
      const open = 0.012 + 0.07 * (0.5 + 0.5 * Math.cos(ph));
      L = { x: -open, y: -0.27 };
      R = { x: open, y: -0.27 };
    }
    if (mode === 'cheer') {
      const wave = Math.sin((now / 1000) * 7 + m.phase) * 0.06;
      R = { x: 0.3 + wave, y: -0.98 };
      if (m.temper > 0.8) L = { x: -0.3 - wave, y: -0.98 };
    } else if (mode === 'phone') {
      R = { x: 0.12, y: -0.8 };
    } else if (mode === 'sparkler') {
      const ph = (now / 1000) * 3.2 + m.phase;
      R = { x: 0.22 + Math.cos(ph) * 0.08, y: -0.55 + Math.sin(ph) * 0.08 };
    } else if (m.prop === 'chai' || m.prop === 'glass') {
      // sip now and then while just listening
      const cyc = (now + m.phase * 1000) % (m.sipAt + 1600);
      R = cyc > m.sipAt && mode !== 'clap' ? { x: 0.035, y: -0.6 } : mode === 'clap' ? R : hold;
    }

    let headDy = 0;
    let tilt = 0;
    let sway = 0;
    if (mode !== 'idle') {
      const amp = clamp(a, 0, 1.2);
      const p = TAU * (beat + m.phase * 0.08);
      if (m.wobble) tilt = 0.12 * amp * Math.sin(p * 0.5);
      else headDy = 0.028 * amp * Math.pow(Math.max(0, Math.sin(p)), 2);
      sway = 0.025 * amp * Math.sin(p * 0.5 + m.phase);
    } else {
      headDy = 0.004 * Math.sin(now / 900 + m.phase); // breathing
    }
    return { L, R, shL, shR, sw, headDy, tilt, sway, look: m.look, mode, enjoy: a > 0.35 };
  }

  // Draw one layer ('back' sits behind you, 'front' is the people nearest
  // the camera) into ctx. `light` is where the stage light comes from.
  draw(ctx, layer, lx, ly, now) {
    const list = this.members.filter((m) => (m.layer ?? 'back') === layer).sort((a, b) => a.py - b.py);
    for (const m of list) {
      if (m.dog) drawDog(ctx, m, now);
      else drawFigure(ctx, m, this.pose(m, now));
    }
    return list;
  }

  // Warm rim light on heads and shoulders, plus anything that glows.
  drawLights(ctx, layer, lx, ly, now) {
    const lc = this.light;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const m of this.members) {
      if (m.dog || (m.layer ?? 'back') !== layer) continue;
      const p = this.pose(m, now);
      const d = Math.hypot(lx - m.px, ly - m.py) / Math.max(this.w, this.h);
      const k = layer === 'front' ? 0.75 : clamp(1.25 - d * 1.6, 0.15, 1);
      const side = Math.sign(lx - m.px) || 1;
      ctx.save();
      ctx.translate(m.px, m.py);
      ctx.scale(m.ps, m.ps);
      ctx.rotate(p.sway);
      ctx.lineCap = 'round';
      const hx = p.look * 0.02;
      const hy = -0.665 + p.headDy;
      ctx.strokeStyle = rgba(lc, 0.42 * k);
      ctx.lineWidth = 0.016;
      ctx.beginPath();
      const ang = side > 0 ? 0 : Math.PI;
      ctx.arc(hx, hy, 0.112, ang - 1.1, ang + 1.0);
      ctx.stroke();
      ctx.strokeStyle = rgba(lc, 0.28 * k);
      ctx.lineWidth = 0.02;
      ctx.beginPath();
      ctx.moveTo(side * 0.05, -0.5);
      ctx.quadraticCurveTo(side * p.sw * 0.8, -0.5, side * p.sw * 1.02, -0.4);
      ctx.lineTo(side * p.sw * 1.06, -0.2);
      ctx.stroke();
      ctx.restore();
      drawPropLight(ctx, m, p, now);
    }
    ctx.restore();
  }

  drawBubbles(ctx, now) {
    ctx.save();
    for (const b of this.bubbles) {
      if (now < b.born) continue;
      const t = (now - b.born) / b.life;
      const a = t < 0.12 ? t / 0.12 : t > 0.8 ? (1 - t) / 0.2 : 1;
      const m = b.m;
      const size = clamp(m.ps * 0.13, 15, 30);
      ctx.font = `600 ${size}px ${DEVA}`;
      const tw = ctx.measureText(b.text).width;
      const bw = tw + size * 1.1;
      const bh = size * 1.55;
      let x = m.px - bw / 2 + (m.layer === 'front' ? Math.sign(this.w / 2 - m.px) * m.ps * 0.25 : 0);
      let y = m.py - m.ps * (m.pose === 'stand' ? 0.95 : 0.98) - bh - t * size * 0.8;
      x = clamp(x, 8, this.w - bw - 8);
      y = clamp(y, 8, this.h - bh - 8);
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(255,247,232,0.93)';
      ctx.shadowColor = 'rgba(0,0,0,0.35)';
      ctx.shadowBlur = 12;
      roundRect(ctx, x, y, bw, bh, bh / 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.beginPath();
      const tx = clamp(m.px, x + bh * 0.6, x + bw - bh * 0.6);
      ctx.moveTo(tx - size * 0.3, y + bh - 1);
      ctx.lineTo(tx + size * 0.1, y + bh + size * 0.45);
      ctx.lineTo(tx + size * 0.35, y + bh - 1);
      ctx.fill();
      ctx.fillStyle = '#5a2a12';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.fillText(b.text, x + bw / 2, y + bh / 2 + size * 0.06);
    }
    ctx.restore();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Two-bone arm: shoulder to hand with the elbow pointing away from the body.
function armJoint(s, t, L1 = 0.2, L2 = 0.19) {
  let dx = t.x - s.x;
  let dy = t.y - s.y;
  let d = Math.hypot(dx, dy);
  const maxd = L1 + L2 - 1e-3;
  if (d > maxd) { dx *= maxd / d; dy *= maxd / d; d = maxd; }
  if (d < 1e-3) d = 1e-3;
  const a = Math.atan2(dy, dx);
  const b = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
  const side = Math.sign(s.x) || 1;
  const e1 = { x: s.x + L1 * Math.cos(a + b), y: s.y + L1 * Math.sin(a + b) };
  const e2 = { x: s.x + L1 * Math.cos(a - b), y: s.y + L1 * Math.sin(a - b) };
  const elbow = e1.x * side > e2.x * side ? e1 : e2;
  return { elbow, hand: { x: s.x + dx, y: s.y + dy } };
}

function drawArm(ctx, m, s, t, dim) {
  const { elbow, hand } = armJoint(s, t);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = shade(m.woman ? m.cloth : m.jacket ? m.cloth : m.cloth, dim * 0.92);
  ctx.lineWidth = m.woman ? 0.06 : 0.072;
  ctx.beginPath();
  ctx.moveTo(s.x, s.y);
  ctx.lineTo(elbow.x, elbow.y);
  ctx.lineTo(lerp(elbow.x, hand.x, m.woman ? 0.15 : 0.8), lerp(elbow.y, hand.y, m.woman ? 0.15 : 0.8));
  ctx.stroke();
  ctx.strokeStyle = shade(m.skin, dim);
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  ctx.moveTo(lerp(elbow.x, hand.x, m.woman ? 0.1 : 0.75), lerp(elbow.y, hand.y, m.woman ? 0.1 : 0.75));
  ctx.lineTo(hand.x, hand.y);
  ctx.stroke();
  ctx.fillStyle = shade(m.skin, dim);
  ctx.beginPath();
  ctx.arc(hand.x, hand.y, 0.034, 0, TAU);
  ctx.fill();
  return hand;
}

function drawFigure(ctx, m, p) {
  const back = m.view === 'back';
  const dim = m.dim ?? 1;
  ctx.save();
  ctx.translate(m.px, m.py);
  ctx.scale(m.ps, m.ps);
  ctx.rotate(p.sway);

  // legs
  ctx.fillStyle = shade(m.woman ? m.cloth : m.pants, dim * 0.85);
  if (m.pose === 'stand') {
    ctx.beginPath();
    ctx.moveTo(-0.17, -0.02);
    ctx.lineTo(-0.15, 0.84);
    ctx.lineTo(-0.02, 0.84);
    ctx.lineTo(0, 0.12);
    ctx.lineTo(0.02, 0.84);
    ctx.lineTo(0.15, 0.84);
    ctx.lineTo(0.17, -0.02);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#16120f';
    ctx.fillRect(-0.17, 0.82, 0.15, 0.05);
    ctx.fillRect(0.02, 0.82, 0.15, 0.05);
  } else if (m.pose === 'bench') {
    ctx.fillRect(-0.17, -0.02, 0.34, 0.09);
    if (!back) {
      ctx.fillRect(-0.15, 0.05, 0.11, 0.37);
      ctx.fillRect(0.04, 0.05, 0.11, 0.37);
      ctx.fillStyle = shade(m.skin, dim * 0.8);
      ctx.fillRect(-0.16, 0.4, 0.12, 0.04);
      ctx.fillRect(0.04, 0.4, 0.12, 0.04);
    }
  } else {
    ctx.beginPath();
    ctx.moveTo(-0.18, -0.01);
    ctx.quadraticCurveTo(-0.4, 0.0, -0.34, 0.09);
    ctx.quadraticCurveTo(0, 0.17, 0.34, 0.09);
    ctx.quadraticCurveTo(0.4, 0.0, 0.18, -0.01);
    ctx.closePath();
    ctx.fill();
    if (!back) {
      ctx.fillStyle = shade(m.skin, dim * 0.8);
      ctx.beginPath();
      ctx.ellipse(-0.1, 0.1, 0.05, 0.022, 0.2, 0, TAU);
      ctx.ellipse(0.1, 0.1, 0.05, 0.022, -0.2, 0, TAU);
      ctx.fill();
    }
  }

  // arms behind the body when we see their back
  let hands;
  if (back) hands = [drawArm(ctx, m, p.shL, p.L, dim * 0.85), drawArm(ctx, m, p.shR, p.R, dim * 0.85)];

  // torso
  const sw = p.sw;
  ctx.fillStyle = shade(m.cloth, dim);
  ctx.beginPath();
  ctx.moveTo(-sw, -0.45);
  ctx.quadraticCurveTo(-sw - 0.03, -0.2, -0.17, 0.03);
  ctx.lineTo(0.17, 0.03);
  ctx.quadraticCurveTo(sw + 0.03, -0.2, sw, -0.45);
  ctx.quadraticCurveTo(0, -0.53, -sw, -0.45);
  ctx.closePath();
  ctx.fill();
  if (m.jacket) {
    ctx.fillStyle = shade(m.cloth2, dim * 0.55);
    ctx.beginPath();
    ctx.moveTo(-sw + 0.02, -0.45);
    ctx.quadraticCurveTo(-sw - 0.01, -0.2, -0.16, 0.02);
    ctx.lineTo(back ? 0.16 : -0.03, 0.02);
    ctx.lineTo(back ? 0.16 : -0.03, -0.42);
    ctx.closePath();
    ctx.fill();
    if (!back) {
      ctx.beginPath();
      ctx.moveTo(sw - 0.02, -0.45);
      ctx.quadraticCurveTo(sw + 0.01, -0.2, 0.16, 0.02);
      ctx.lineTo(0.03, 0.02);
      ctx.lineTo(0.03, -0.42);
      ctx.closePath();
      ctx.fill();
    }
  }
  if (m.woman) {
    // the pallu of a saree or the dupatta across the chest
    ctx.strokeStyle = shade(m.cloth2, dim * 0.9);
    ctx.lineWidth = 0.07;
    ctx.beginPath();
    ctx.moveTo(sw * 0.7, -0.47);
    ctx.lineTo(-sw * 0.8, -0.05);
    ctx.stroke();
  } else if (!back && !m.jacket) {
    // a kurta placket
    ctx.strokeStyle = shade(m.cloth, dim * 0.7);
    ctx.lineWidth = 0.012;
    ctx.beginPath();
    ctx.moveTo(0, -0.47);
    ctx.lineTo(0, -0.3);
    ctx.stroke();
  }

  if (!back) hands = [drawArm(ctx, m, p.shL, p.L, dim), drawArm(ctx, m, p.shR, p.R, dim)];

  // neck and head
  ctx.save();
  ctx.translate(0, -0.52);
  ctx.rotate(p.tilt);
  ctx.translate(0, 0.52);
  const hx = p.look * 0.02;
  const hy = -0.665 + p.headDy;
  ctx.fillStyle = shade(m.skin, dim * 0.85);
  ctx.fillRect(-0.04, -0.57, 0.08, 0.1);
  drawHead(ctx, m, p, hx, hy, back, dim);
  ctx.restore();

  drawProp(ctx, m, p, hands, back, dim);
  ctx.restore();
}

function drawHead(ctx, m, p, hx, hy, back, dim) {
  const skin = shade(m.skin, dim);
  const hair = shade(m.hair, dim);
  // dupatta drapes behind the head first
  if (m.head === 'dupatta') {
    ctx.fillStyle = shade(m.cloth2, dim * 0.9);
    ctx.beginPath();
    ctx.moveTo(hx - 0.13, hy + 0.12);
    ctx.quadraticCurveTo(hx - 0.15, hy - 0.16, hx, hy - 0.15);
    ctx.quadraticCurveTo(hx + 0.15, hy - 0.16, hx + 0.13, hy + 0.12);
    ctx.lineTo(hx + 0.2, hy + 0.24);
    ctx.lineTo(hx - 0.2, hy + 0.24);
    ctx.closePath();
    ctx.fill();
  }
  if (back) {
    // a sliver of cheek toward where they are looking
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.ellipse(hx + Math.sign(p.look || m.faceSide || 1) * 0.02, hy + 0.01, 0.095, 0.11, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = m.head === 'dupatta' ? shade(m.cloth2, dim * 0.85) : m.head === 'bald' ? skin : hair;
    ctx.beginPath();
    ctx.ellipse(hx - Math.sign(p.look || m.faceSide || 1) * 0.008, hy, 0.097, 0.112, 0, 0, TAU);
    ctx.fill();
    if (m.head === 'bald') {
      ctx.fillStyle = hair;
      ctx.beginPath();
      ctx.ellipse(hx, hy + 0.05, 0.098, 0.05, 0, 0, Math.PI);
      ctx.fill();
    }
    if (m.head === 'bun') {
      ctx.fillStyle = hair;
      ctx.beginPath();
      ctx.arc(hx, hy + 0.07, 0.05, 0, TAU);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.ellipse(hx, hy, 0.092, 0.112, 0, 0, TAU);
    ctx.fill();
    // ears
    ctx.beginPath();
    ctx.ellipse(hx - 0.092, hy + 0.005, 0.018, 0.028, 0, 0, TAU);
    ctx.ellipse(hx + 0.092, hy + 0.005, 0.018, 0.028, 0, 0, TAU);
    ctx.fill();
    // hair
    if (m.head === 'hair' || m.head === 'bun' || m.head === 'cap' || m.head === 'topi') {
      ctx.fillStyle = hair;
      ctx.beginPath();
      ctx.ellipse(hx, hy - 0.04, 0.096, 0.078, 0, Math.PI, TAU);
      ctx.fill();
    } else if (m.head === 'bald') {
      ctx.fillStyle = hair;
      ctx.beginPath();
      ctx.ellipse(hx - 0.085, hy - 0.01, 0.02, 0.05, 0, 0, TAU);
      ctx.ellipse(hx + 0.085, hy - 0.01, 0.02, 0.05, 0, 0, TAU);
      ctx.fill();
    }
    // face: eyes close when they are lost in the music
    const ex = hx + p.look * 0.025;
    ctx.strokeStyle = shade('#1a120e', dim);
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = 0.012;
    ctx.lineCap = 'round';
    for (const sx of [-0.034, 0.034]) {
      ctx.beginPath();
      if (p.enjoy) ctx.arc(ex + sx, hy - 0.005, 0.016, 0.2, Math.PI - 0.2);
      else ctx.arc(ex + sx, hy - 0.01, 0.009, 0, TAU);
      p.enjoy ? ctx.stroke() : ctx.fill();
    }
    if (m.beard) {
      ctx.fillStyle = hair;
      ctx.beginPath();
      ctx.ellipse(hx, hy + 0.07, 0.07, 0.06, 0, 0, Math.PI);
      ctx.fill();
    }
    if (m.mooch) {
      ctx.strokeStyle = hair;
      ctx.lineWidth = 0.018;
      ctx.beginPath();
      ctx.moveTo(ex - 0.035, hy + 0.05);
      ctx.quadraticCurveTo(ex, hy + 0.03, ex + 0.035, hy + 0.05);
      ctx.stroke();
    }
    // a smile once they are into it
    if (p.enjoy || p.mode !== 'idle') {
      ctx.strokeStyle = shade('#5a2a1c', dim);
      ctx.lineWidth = 0.01;
      ctx.beginPath();
      ctx.arc(ex, hy + 0.045, 0.028, 0.35, Math.PI - 0.35);
      ctx.stroke();
    }
    if (m.head === 'dupatta') {
      ctx.strokeStyle = shade(m.cloth2, dim * 0.9);
      ctx.lineWidth = 0.035;
      ctx.beginPath();
      ctx.moveTo(hx - 0.1, hy + 0.1);
      ctx.quadraticCurveTo(hx - 0.12, hy - 0.13, hx, hy - 0.125);
      ctx.quadraticCurveTo(hx + 0.12, hy - 0.13, hx + 0.1, hy + 0.1);
      ctx.stroke();
    }
    if (m.woman) {
      // bindi
      ctx.fillStyle = '#b3121f';
      ctx.beginPath();
      ctx.arc(ex, hy - 0.045, 0.008, 0, TAU);
      ctx.fill();
    }
  }
  // headwear on top
  if (m.head === 'pagdi') {
    const c = shade(m.cloth2, dim);
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.ellipse(hx, hy - 0.07, 0.118, 0.085, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = shade(m.cloth2, dim * 0.7);
    ctx.lineWidth = 0.01;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(hx, hy - 0.04 - i * 0.03, 0.11 - i * 0.01, 0.045, 0, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
    }
  } else if (m.head === 'topi') {
    ctx.fillStyle = shade('#f1eee6', dim);
    ctx.beginPath();
    ctx.moveTo(hx - 0.095, hy - 0.055);
    ctx.lineTo(hx + 0.095, hy - 0.055);
    ctx.lineTo(hx + 0.075, hy - 0.115);
    ctx.quadraticCurveTo(hx, hy - 0.1, hx - 0.075, hy - 0.115);
    ctx.closePath();
    ctx.fill();
  } else if (m.head === 'cap') {
    ctx.fillStyle = shade(m.cloth2, dim);
    ctx.beginPath();
    ctx.ellipse(hx, hy - 0.06, 0.1, 0.07, 0, Math.PI, TAU);
    ctx.fill();
    if (!back) {
      ctx.beginPath();
      ctx.ellipse(hx + 0.02, hy - 0.06, 0.12, 0.02, 0, 0, Math.PI);
      ctx.fill();
    }
  }
}

function drawProp(ctx, m, p, hands, back, dim) {
  if (!m.prop || !hands) return;
  const h = hands[1];
  if ((m.prop === 'chai' || m.prop === 'glass') && back && h.y > -0.5) return; // hidden in front of them
  if (m.prop === 'chai' || m.prop === 'glass') {
    ctx.fillStyle = m.prop === 'chai' ? 'rgba(190,120,60,0.9)' : 'rgba(215,160,70,0.75)';
    ctx.fillRect(h.x - 0.022, h.y - 0.07, 0.044, 0.065);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 0.006;
    ctx.strokeRect(h.x - 0.022, h.y - 0.075, 0.044, 0.07);
  } else if (m.prop === 'phone' && p.mode === 'phone') {
    ctx.fillStyle = '#121418';
    ctx.fillRect(h.x - 0.035, h.y - 0.12, 0.07, 0.12);
  } else if (m.prop === 'sparkler') {
    ctx.strokeStyle = '#555';
    ctx.lineWidth = 0.008;
    ctx.beginPath();
    ctx.moveTo(h.x, h.y);
    ctx.lineTo(h.x + 0.05, h.y - 0.22);
    ctx.stroke();
  }
}

// Light from props, drawn additively: phone screens and torches, chai glints,
// the sparks of a phuljhadi.
function drawPropLight(ctx, m, p, now) {
  if (!m.prop) return;
  const { hand } = armJoint(p.shR, p.R);
  const x = m.px + (hand.x * Math.cos(p.sway) - hand.y * Math.sin(p.sway)) * m.ps;
  const y = m.py + (hand.x * Math.sin(p.sway) + hand.y * Math.cos(p.sway)) * m.ps;
  if (m.prop === 'phone' && p.mode === 'phone') {
    if (m.view === 'back') {
      ctx.fillStyle = 'rgba(170,215,255,0.85)';
      ctx.fillRect(x - 0.03 * m.ps, y - 0.115 * m.ps, 0.06 * m.ps, 0.105 * m.ps);
      glowAt(ctx, x, y - 0.06 * m.ps, m.ps * 0.25, [150, 200, 255], 0.25);
    } else {
      glowAt(ctx, x + 0.015 * m.ps, y - 0.1 * m.ps, m.ps * 0.18, [255, 250, 235], 0.7);
    }
  } else if (m.prop === 'sparkler') {
    const tx = x + 0.05 * m.ps;
    const ty = y - 0.22 * m.ps;
    glowAt(ctx, tx, ty, m.ps * 0.22, [255, 220, 150], 0.55);
    ctx.strokeStyle = 'rgba(255,236,190,0.9)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU + now * 0.013 + i;
      const r = m.ps * (0.03 + 0.09 * ((now * 0.004 + i * 0.37) % 1));
      ctx.beginPath();
      ctx.moveTo(tx + Math.cos(a) * r * 0.4, ty + Math.sin(a) * r * 0.4);
      ctx.lineTo(tx + Math.cos(a) * r, ty + Math.sin(a) * r);
      ctx.stroke();
    }
  } else if ((m.prop === 'chai' || m.prop === 'glass') && m.view !== 'back') {
    glowAt(ctx, x, y - 0.05 * m.ps, m.ps * 0.05, [255, 220, 170], 0.35);
  }
}

function glowAt(ctx, x, y, r, c, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(c, a));
  g.addColorStop(1, rgba(c, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

// A sleeping desi dog who lifts his head when the crowd gets loud.
function drawDog(ctx, m, now) {
  const s = m.ps;
  ctx.save();
  ctx.translate(m.px, m.py);
  ctx.scale(s * (m.flip ? -1 : 1), s);
  const fur = '#a8743f';
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 0.02, 0.42, 0.06, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = fur;
  ctx.beginPath();
  ctx.ellipse(0, -0.1, 0.32, 0.12, 0, 0, TAU);
  ctx.fill();
  // tail
  const wag = m.wag * Math.sin(now / 90) * 0.35;
  ctx.strokeStyle = fur;
  ctx.lineWidth = 0.05;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-0.3, -0.12);
  ctx.quadraticCurveTo(-0.45, -0.1 - wag * 0.3, -0.5, -0.02 - wag);
  ctx.stroke();
  // legs folded
  ctx.fillStyle = '#93622f';
  ctx.beginPath();
  ctx.ellipse(0.18, -0.01, 0.12, 0.035, 0, 0, TAU);
  ctx.fill();
  // head, resting or lifted
  const lift = m.lift;
  const hx = 0.34;
  const hy = lerp(-0.07, -0.25, lift);
  ctx.fillStyle = fur;
  ctx.beginPath();
  ctx.ellipse(hx, hy, 0.11, 0.085, lerp(0.2, -0.1, lift), 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(hx + 0.1, hy + 0.025, 0.07, 0.045, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#1a120c';
  ctx.beginPath();
  ctx.arc(hx + 0.165, hy + 0.02, 0.018, 0, TAU);
  ctx.fill();
  // ears
  ctx.fillStyle = '#7d5128';
  ctx.beginPath();
  ctx.moveTo(hx - 0.06, hy - 0.05);
  ctx.lineTo(hx - 0.02, hy - 0.16 - lift * 0.04);
  ctx.lineTo(hx + 0.03, hy - 0.06);
  ctx.closePath();
  ctx.fill();
  // eye: closed when asleep
  ctx.strokeStyle = '#1a120c';
  ctx.lineWidth = 0.012;
  ctx.beginPath();
  if (lift > 0.5) ctx.arc(hx + 0.03, hy - 0.015, 0.012, 0, TAU);
  else ctx.arc(hx + 0.03, hy - 0.02, 0.016, 0.2, Math.PI - 0.2);
  ctx.stroke();
  ctx.restore();
}
