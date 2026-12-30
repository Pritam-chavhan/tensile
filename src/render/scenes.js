// Places to play in, drawn entirely in code.
//
// Each scene has a static layer (painted once per size, then softened like a
// shallow depth of field so you stay sharp in front of it), an animated layer
// (bulbs, smoke, fireflies, fans, fireworks) and a crowd that sits around you.
// Nothing here is a photo or a download: every wall, bulb and person is a
// handful of paths, so it scales to any screen and costs no bandwidth.

import { Audience, makeRng } from './audience.js';

const TAU = Math.PI * 2;
const DEVA = '"Tiro Devanagari Hindi", "Noto Sans Devanagari", "Space Grotesk", system-ui, sans-serif';
const SANS = '"Space Grotesk", "Inter", system-ui, sans-serif';

export const SCENE_LIST = [
  { id: 'natural', label: 'Camera', deva: '' },
  { id: 'chaupal', label: 'Village chaupal', deva: 'गाँव की चौपाल' },
  { id: 'paan', label: 'Paan shop', deva: 'पान की दुकान' },
  { id: 'dhaba', label: 'Highway dhaba', deva: 'हाईवे ढाबा' },
  { id: 'bar', label: 'Local bar', deva: 'बार' },
  { id: 'diwali', label: 'Diwali rooftop', deva: 'छत पर दिवाली' },
  { id: 'studio', label: 'Neon studio', deva: '' },
];

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, k) => a + (b - a) * k;
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function glow(ctx, x, y, r, c, a) {
  if (r <= 0 || a <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(c, a));
  g.addColorStop(0.35, rgba(c, a * 0.35));
  g.addColorStop(1, rgba(c, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function vgrad(ctx, y0, y1, stops) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  return g;
}

// Points along a hanging wire between two posts.
function wire(p0, p1, sag, n) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    pts.push({ x: lerp(p0.x, p1.x, k), y: lerp(p0.y, p1.y, k) + sag * 4 * k * (1 - k), k });
  }
  return pts;
}

function strokePts(ctx, pts) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.stroke();
}

// A string of bulbs. Brightness breathes with the music.
function bulbString(ctx, pts, t, level, colors, size, seed = 1) {
  ctx.strokeStyle = 'rgba(20,16,14,0.8)';
  ctx.lineWidth = Math.max(1, size * 0.12);
  strokePts(ctx, pts);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  pts.forEach((p, i) => {
    if (i === 0 || i === pts.length - 1) return;
    const c = colors[(i + seed) % colors.length];
    const flick = 0.82 + 0.18 * Math.sin(t * (2.3 + ((i * 7) % 5) * 0.4) + i * 1.7);
    const b = clamp(flick * (0.75 + level * 1.6), 0, 1.6);
    glow(ctx, p.x, p.y + size * 0.6, size * (3.2 + level * 4), c, 0.16 * b);
    glow(ctx, p.x, p.y + size * 0.6, size * 1.2, c, 0.75 * Math.min(1, b));
    ctx.fillStyle = rgba([255, 250, 235], 0.9 * Math.min(1, b));
    ctx.beginPath();
    ctx.arc(p.x, p.y + size * 0.6, size * 0.35, 0, TAU);
    ctx.fill();
  });
  ctx.restore();
}

function text(ctx, str, x, y, size, color, { font = DEVA, weight = 600, align = 'center', base = 'middle', stroke = null, lw = 0 } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = base;
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw || size * 0.12;
    ctx.lineJoin = 'round';
    ctx.strokeText(str, x, y);
  }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function rect(ctx, x, y, w, h, c) {
  ctx.fillStyle = c;
  ctx.fillRect(x, y, w, h);
}

function stars(ctx, w, h, r, n, maxY) {
  for (let i = 0; i < n; i++) {
    const a = 0.25 + r() * 0.6;
    ctx.fillStyle = `rgba(255,248,230,${a})`;
    const s = r() < 0.08 ? 1.6 : 0.9;
    ctx.fillRect(r() * w, r() * maxY * h, s, s);
  }
}

// A charpai: wooden frame, four legs, woven rope bed.
function charpai(ctx, x, y, w, h, dark = 1) {
  const leg = Math.max(2, w * 0.03);
  ctx.fillStyle = `rgba(${74 * dark | 0},${48 * dark | 0},${28 * dark | 0},1)`;
  ctx.fillRect(x, y, leg, h * 2.3);
  ctx.fillRect(x + w - leg, y, leg, h * 2.3);
  // rope weave
  ctx.fillStyle = `rgba(${186 * dark | 0},${160 * dark | 0},${112 * dark | 0},1)`;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = `rgba(${120 * dark | 0},${96 * dark | 0},${60 * dark | 0},0.8)`;
  ctx.lineWidth = 1;
  const step = Math.max(4, h * 0.45);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  for (let i = -h; i < w + h; i += step) {
    ctx.beginPath();
    ctx.moveTo(x + i, y);
    ctx.lineTo(x + i + h, y + h);
    ctx.moveTo(x + i + h, y);
    ctx.lineTo(x + i, y + h);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = `rgba(${96 * dark | 0},${62 * dark | 0},${36 * dark | 0},1)`;
  ctx.fillRect(x, y - h * 0.18, w, h * 0.3);
  ctx.fillRect(x, y + h * 0.85, w, h * 0.3);
}

function windows(ctx, x, y, w, h, r, warm = 0.55) {
  const cols = Math.max(1, Math.floor(w / 16));
  const rows = Math.max(1, Math.floor(h / 22));
  const cw = w / cols;
  const rh = h / rows;
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      if (r() > warm) continue;
      const c = r() < 0.75 ? [255, 196, 120] : r() < 0.5 ? [180, 220, 255] : [255, 150, 210];
      ctx.fillStyle = rgba(c, 0.35 + r() * 0.5);
      ctx.fillRect(x + i * cw + cw * 0.25, y + j * rh + rh * 0.25, cw * 0.5, rh * 0.45);
    }
  }
}

// ─── the scenes ────────────────────────────────────────────────────────────

const SCENES = {
  // A village square at dusk under a banyan tree.
  chaupal: {
    light: [255, 186, 120],
    tint: [255, 168, 104],
    ambient: 0.45,
    style: { pagdi: 0.5, topi: 0.15, cap: 0.02, elder: 0.3, kid: 0.14, props: { chai: 0.2, phone: 0.1 } },
    seats: [
      { x: 0.1, y: 0.655, s: 0.17, pose: 'bench', elder: true, head: 'pagdi', woman: false },
      { x: 0.2, y: 0.655, s: 0.17, pose: 'bench', prop: 'chai' },
      { x: 0.34, y: 0.75, s: 0.16, pose: 'ground' },
      { x: 0.43, y: 0.77, s: 0.13, pose: 'ground', kid: true },
      { x: 0.6, y: 0.75, s: 0.16, pose: 'ground', woman: true },
      { x: 0.69, y: 0.76, s: 0.17, pose: 'ground', prop: 'phone' },
      { x: 0.8, y: 0.74, s: 0.17, pose: 'ground', elder: true },
      { x: 0.9, y: 0.75, s: 0.15, pose: 'ground', kid: true },
      { kind: 'dog', x: 0.27, y: 0.86, s: 0.16, layer: 'back' },
      { x: 0.07, y: 1.06, s: 0.5, sw: 1.8, pose: 'ground', layer: 'front', view: 'back', head: 'pagdi' },
      { x: 0.21, y: 1.1, s: 0.46, sw: 1.8, pose: 'ground', layer: 'front', view: 'back', woman: true },
      { x: 0.8, y: 1.1, s: 0.46, sw: 1.8, pose: 'ground', layer: 'front', view: 'back', kid: false },
      { x: 0.94, y: 1.06, s: 0.5, sw: 1.8, pose: 'ground', layer: 'front', view: 'back', woman: true },
    ],
    build(c, w, h, r) {
      const hz = h * 0.6;
      c.fillStyle = vgrad(c, 0, hz, [[0, '#0b1533'], [0.45, '#2c2d5c'], [0.78, '#a5524a'], [1, '#f0a35c']]);
      c.fillRect(0, 0, w, hz + 2);
      stars(c, w, h, r, 70, 0.3);
      // the moon, a thin crescent
      glow(c, w * 0.84, h * 0.13, h * 0.09, [255, 230, 190], 0.35);
      c.fillStyle = '#fbe9c8';
      c.beginPath();
      c.arc(w * 0.84, h * 0.13, h * 0.028, 0, TAU);
      c.fill();
      c.fillStyle = '#18214a';
      c.beginPath();
      c.arc(w * 0.848, h * 0.122, h * 0.026, 0, TAU);
      c.fill();
      // far trees on the horizon
      c.fillStyle = '#1d1a2b';
      c.beginPath();
      c.moveTo(0, hz);
      for (let x = 0; x <= w; x += w / 40) c.lineTo(x, hz - h * (0.02 + r() * 0.035));
      c.lineTo(w, hz + 4);
      c.lineTo(0, hz + 4);
      c.fill();
      // ground
      c.fillStyle = vgrad(c, hz, h, [[0, '#5d3f28'], [0.5, '#3b2616'], [1, '#22150c']]);
      c.fillRect(0, hz, w, h - hz);
      // mud house with a tiled roof, door lit from inside
      const hx0 = -w * 0.02, hx1 = w * 0.33, hTop = h * 0.42, hBase = h * 0.66;
      c.fillStyle = '#6e4a32';
      c.fillRect(hx0, hTop, hx1 - hx0, hBase - hTop);
      c.fillStyle = 'rgba(255,220,170,0.08)';
      for (let i = 0; i < 40; i++) c.fillRect(hx0 + r() * (hx1 - hx0), hTop + r() * (hBase - hTop), 3 + r() * 10, 2);
      c.fillStyle = '#4a2318';
      c.beginPath();
      c.moveTo(hx0 - w * 0.02, hTop + 4);
      c.lineTo(hx0 + w * 0.06, h * 0.33);
      c.lineTo(hx1 - w * 0.04, h * 0.33);
      c.lineTo(hx1 + w * 0.03, hTop + 4);
      c.closePath();
      c.fill();
      c.strokeStyle = 'rgba(20,8,4,0.6)';
      c.lineWidth = 1;
      for (let x = hx0; x < hx1 + w * 0.02; x += w * 0.012) {
        c.beginPath();
        c.moveTo(x, hTop + 2);
        c.lineTo(x + w * 0.02, h * 0.335);
        c.stroke();
      }
      c.fillStyle = '#2a120a';
      c.fillRect(w * 0.15, h * 0.49, w * 0.07, h * 0.17);
      c.fillStyle = '#20130c';
      c.fillRect(w * 0.04, h * 0.47, w * 0.05, h * 0.06);
      // clay pots by the wall
      for (const [px, py, pr] of [[0.29, 0.645, 0.022], [0.315, 0.65, 0.018], [0.3, 0.615, 0.016]]) {
        c.fillStyle = '#8a4a2c';
        c.beginPath();
        c.ellipse(w * px, h * py, h * pr * 1.1, h * pr, 0, 0, TAU);
        c.fill();
        c.fillStyle = 'rgba(255,200,150,0.15)';
        c.beginPath();
        c.ellipse(w * px - h * pr * 0.4, h * py - h * pr * 0.4, h * pr * 0.35, h * pr * 0.25, 0, 0, TAU);
        c.fill();
      }
      // thatched hut on the right
      c.fillStyle = '#5d3f2a';
      c.fillRect(w * 0.86, h * 0.47, w * 0.16, h * 0.19);
      c.fillStyle = '#6b5530';
      c.beginPath();
      c.moveTo(w * 0.83, h * 0.48);
      c.quadraticCurveTo(w * 0.93, h * 0.33, w * 1.04, h * 0.48);
      c.closePath();
      c.fill();
      c.strokeStyle = 'rgba(40,28,12,0.7)';
      for (let i = 0; i < 40; i++) {
        const x = w * (0.84 + r() * 0.19);
        c.beginPath();
        c.moveTo(x, h * 0.48);
        c.lineTo(x + (r() - 0.5) * 8, h * (0.4 + r() * 0.05));
        c.stroke();
      }
      // a bicycle leaning on the hut
      c.strokeStyle = '#151210';
      c.lineWidth = Math.max(1.5, h * 0.004);
      const bx = w * 0.88, by = h * 0.635, br = h * 0.032;
      c.beginPath();
      c.arc(bx, by, br, 0, TAU);
      c.arc(bx + br * 3.2, by, br, 0, TAU);
      c.stroke();
      c.beginPath();
      c.moveTo(bx, by);
      c.lineTo(bx + br * 1.4, by - br * 1.5);
      c.lineTo(bx + br * 2.6, by - br * 1.5);
      c.lineTo(bx + br * 3.2, by);
      c.moveTo(bx + br * 1.4, by - br * 1.5);
      c.lineTo(bx + br * 1.6, by);
      c.lineTo(bx + br * 2.6, by - br * 1.5);
      c.stroke();
      // the banyan: thick trunk, spreading canopy, hanging roots
      c.fillStyle = '#2a1d14';
      c.beginPath();
      c.moveTo(w * 0.66, h * 0.69);
      c.bezierCurveTo(w * 0.69, h * 0.5, w * 0.66, h * 0.4, w * 0.62, h * 0.24);
      c.lineTo(w * 0.76, h * 0.24);
      c.bezierCurveTo(w * 0.73, h * 0.4, w * 0.72, h * 0.52, w * 0.75, h * 0.69);
      c.closePath();
      c.fill();
      c.strokeStyle = '#2a1d14';
      c.lineWidth = h * 0.025;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(w * 0.69, h * 0.3);
      c.quadraticCurveTo(w * 0.58, h * 0.22, w * 0.46, h * 0.18);
      c.moveTo(w * 0.71, h * 0.28);
      c.quadraticCurveTo(w * 0.85, h * 0.2, w * 0.98, h * 0.2);
      c.stroke();
      c.strokeStyle = 'rgba(44,32,22,0.8)';
      c.lineWidth = 1;
      for (let i = 0; i < 46; i++) {
        const x = w * (0.42 + r() * 0.6);
        const y0 = h * (0.17 + r() * 0.08);
        c.beginPath();
        c.moveTo(x, y0);
        c.quadraticCurveTo(x + (r() - 0.5) * 6, y0 + h * 0.1, x + (r() - 0.5) * 4, y0 + h * (0.1 + r() * 0.3));
        c.stroke();
      }
      // canopy: clusters of small leaves, darker inside, lit at the edges by the sky
      const M = Math.max(w, h);
      for (let i = 0; i < 70; i++) {
        const cx = w * (0.4 + r() * 0.66);
        const cy = h * (-0.06 + r() * 0.29) * (1 - 0.25 * Math.abs(cx / w - 0.7));
        const cr = M * (0.03 + r() * 0.04);
        c.fillStyle = '#0a140d';
        c.beginPath();
        c.arc(cx, cy, cr * 0.8, 0, TAU);
        c.fill();
        for (let j = 0; j < 26; j++) {
          const a = r() * TAU, d = Math.sqrt(r()) * cr;
          const lx = cx + Math.cos(a) * d, ly = cy + Math.sin(a) * d * 0.8;
          const top = ly < cy - cr * 0.3;
          c.fillStyle = top ? (r() < 0.5 ? '#1d3322' : '#243c26') : r() < 0.5 ? '#0e1b11' : '#13241a';
          c.beginPath();
          c.ellipse(lx, ly, M * (0.006 + r() * 0.006), M * (0.004 + r() * 0.004), r() * TAU, 0, TAU);
          c.fill();
        }
      }
      // a durrie on the ground, red and indigo stripes
      c.save();
      c.beginPath();
      c.moveTo(w * 0.16, h * 0.7);
      c.lineTo(w * 0.95, h * 0.7);
      c.lineTo(w * 1.08, h * 0.88);
      c.lineTo(w * 0.04, h * 0.88);
      c.closePath();
      c.clip();
      const bands = ['#7d2230', '#2b2f6b', '#b88a2a', '#7d2230', '#1f5a52'];
      for (let i = 0; i < 18; i++) {
        c.fillStyle = bands[i % bands.length];
        c.fillRect(0, h * (0.7 + i * 0.01), w, h * 0.01);
      }
      c.fillStyle = 'rgba(10,6,12,0.35)';
      c.fillRect(0, h * 0.7, w, h * 0.2);
      c.restore();
      // the charpai with the elders
      charpai(c, w * 0.035, h * 0.655, w * 0.23, h * 0.028, 0.8);
    },
    animate(c, w, h, t, level, st) {
      bulbString(c, wire({ x: w * 0.12, y: h * 0.4 }, { x: w * 0.66, y: h * 0.33 }, h * 0.06, 14), t, level, [[255, 196, 110], [255, 150, 90], [255, 220, 150]], h * 0.008);
      bulbString(c, wire({ x: w * 0.72, y: h * 0.33 }, { x: w * 1.02, y: h * 0.44 }, h * 0.04, 8), t, level, [[255, 196, 110], [255, 120, 140]], h * 0.008, 2);
      c.save();
      c.globalCompositeOperation = 'lighter';
      // doorway firelight
      const f = 0.75 + 0.25 * Math.sin(t * 9.1) * Math.sin(t * 3.7);
      glow(c, w * 0.185, h * 0.6, h * 0.12, [255, 140, 60], 0.35 * f);
      c.fillStyle = rgba([255, 150, 70], 0.55 * f);
      c.fillRect(w * 0.155, h * 0.495, w * 0.06, h * 0.16);
      // the lantern
      const lx = w * 0.345, ly = h * 0.69;
      glow(c, lx, ly, h * (0.16 + level * 0.06), [255, 190, 110], 0.4 * f + level * 0.2);
      c.restore();
      c.fillStyle = '#2b2622';
      c.fillRect(lx - h * 0.014, ly + h * 0.012, h * 0.028, h * 0.008);
      c.fillRect(lx - h * 0.006, ly - h * 0.032, h * 0.012, h * 0.008);
      c.strokeStyle = '#2b2622';
      c.lineWidth = 1.5;
      c.beginPath();
      c.arc(lx, ly - h * 0.034, h * 0.012, Math.PI, TAU);
      c.stroke();
      c.fillStyle = rgba([255, 214, 150], 0.85);
      c.beginPath();
      c.ellipse(lx, ly - h * 0.004, h * 0.012, h * 0.02, 0, 0, TAU);
      c.fill();
      // fireflies
      st.flies ??= Array.from({ length: 28 }, (_, i) => ({ x: Math.random(), y: 0.3 + Math.random() * 0.4, p: Math.random() * TAU, s: 0.5 + Math.random() }));
      c.save();
      c.globalCompositeOperation = 'lighter';
      for (const fl of st.flies) {
        const x = (fl.x + 0.03 * Math.sin(t * 0.4 * fl.s + fl.p)) * w;
        const y = (fl.y + 0.025 * Math.cos(t * 0.5 * fl.s + fl.p * 2)) * h;
        const a = Math.max(0, Math.sin(t * 1.7 * fl.s + fl.p)) * (0.6 + level);
        glow(c, x, y, h * 0.012, [200, 255, 120], 0.5 * a);
      }
      c.restore();
    },
  },

  // A paan shop on a street corner at night.
  paan: {
    light: [255, 214, 160],
    tint: [255, 196, 140],
    ambient: 0.5,
    style: { pagdi: 0.08, topi: 0.2, cap: 0.18, woman: 0.22, elder: 0.2, kid: 0.05, props: { chai: 0.3, phone: 0.15 } },
    seats: [
      { x: 0.33, y: 0.8, s: 0.19, pose: 'stand', woman: false, prop: 'chai' },
      { x: 0.44, y: 0.83, s: 0.2, pose: 'stand' },
      { x: 0.58, y: 0.82, s: 0.2, pose: 'stand', woman: false },
      { x: 0.8, y: 0.71, s: 0.19, pose: 'bench', woman: false, head: 'cap', prop: 'phone' },
      { x: 0.92, y: 0.8, s: 0.2, pose: 'stand', woman: true },
      { kind: 'dog', x: 0.66, y: 0.94, s: 0.15, layer: 'back', flip: true },
      { x: 0.06, y: 1.06, s: 0.5, sw: 1.8, pose: 'ground', layer: 'front', view: 'back', head: 'topi' },
      { x: 0.2, y: 1.1, s: 0.46, sw: 1.8, pose: 'ground', layer: 'front', view: 'back', prop: 'chai' },
      { x: 0.81, y: 1.1, s: 0.46, sw: 1.8, pose: 'ground', layer: 'front', view: 'back', woman: true, prop: 'phone' },
      { x: 0.95, y: 1.06, s: 0.5, sw: 1.8, pose: 'ground', layer: 'front', view: 'back', head: 'cap' },
    ],
    build(c, w, h, r) {
      c.fillStyle = vgrad(c, 0, h, [[0, '#07080f'], [0.6, '#141220'], [1, '#100c10']]);
      c.fillRect(0, 0, w, h);
      // buildings across the road, windows lit
      for (let x = -w * 0.02; x < w; ) {
        const bw = w * (0.08 + r() * 0.1);
        const top = h * (0.04 + r() * 0.16);
        c.fillStyle = r() < 0.5 ? '#141522' : '#181421';
        c.fillRect(x, top, bw, h * 0.66 - top);
        windows(c, x + 4, top + 6, bw - 8, h * 0.6 - top, r, 0.42);
        x += bw + w * 0.005;
      }
      // tangled overhead wires and a pole
      c.strokeStyle = 'rgba(8,8,10,0.9)';
      for (let i = 0; i < 9; i++) {
        c.lineWidth = 1 + r() * 1.5;
        const y0 = h * (0.03 + r() * 0.12);
        strokePts(c, wire({ x: -10, y: y0 }, { x: w + 10, y: y0 + (r() - 0.5) * h * 0.08 }, h * (0.03 + r() * 0.07), 24));
      }
      // pavement and road
      c.fillStyle = '#1b1719';
      c.fillRect(0, h * 0.66, w, h * 0.34);
      c.fillStyle = '#2a2427';
      c.fillRect(0, h * 0.66, w, h * 0.02);
      // the kiosk (gumti)
      const kx = w * 0.05, kw = w * 0.36;
      c.fillStyle = '#1e4d47';
      c.fillRect(kx, h * 0.22, kw, h * 0.64);
      // inside: shelves, jars, packets lit by the tube light
      c.fillStyle = '#cdbb93';
      c.fillRect(kx + kw * 0.04, h * 0.3, kw * 0.92, h * 0.3);
      c.fillStyle = 'rgba(80,60,40,0.55)';
      for (const y of [0.39, 0.48]) c.fillRect(kx + kw * 0.04, h * y, kw * 0.92, h * 0.008);
      const jar = ['#d94a2f', '#e5b42b', '#2f9a62', '#e37bb5', '#f0efe6', '#5b6ad0'];
      for (let row = 0; row < 3; row++) {
        for (let i = 0; i < 9; i++) {
          if (r() < 0.25) continue;
          const jx = kx + kw * (0.08 + i * 0.1), jy = h * (0.385 - 0.002 + row * 0.09);
          c.fillStyle = 'rgba(230,240,240,0.35)';
          c.fillRect(jx, jy - h * 0.05, kw * 0.07, h * 0.05);
          c.fillStyle = jar[(i + row * 2) % jar.length];
          c.fillRect(jx + 2, jy - h * 0.03, kw * 0.07 - 4, h * 0.028);
        }
      }
      // counter painted yellow with a big red पान and a betel leaf
      c.fillStyle = '#e2b52c';
      c.fillRect(kx, h * 0.6, kw, h * 0.2);
      c.fillStyle = 'rgba(120,60,10,0.25)';
      c.fillRect(kx, h * 0.6, kw, h * 0.012);
      const leafAt = (x, y, s) => {
        c.fillStyle = '#2f8a3c';
        c.beginPath();
        c.moveTo(x, y + s);
        c.bezierCurveTo(x - s * 1.2, y + s * 0.1, x - s * 0.7, y - s * 0.8, x, y - s * 0.35);
        c.bezierCurveTo(x + s * 0.7, y - s * 0.8, x + s * 1.2, y + s * 0.1, x, y + s);
        c.fill();
        c.strokeStyle = '#1f6a2a';
        c.lineWidth = 1.2;
        c.beginPath();
        c.moveTo(x, y + s);
        c.lineTo(x, y - s * 0.3);
        c.stroke();
      };
      leafAt(kx + kw * 0.2, h * 0.7, h * 0.045);
      text(c, 'पान', kx + kw * 0.58, h * 0.705, h * 0.085, '#c0221b', { weight: 700 });
      // paan leaves stacked on the counter, a brass lota
      for (let i = 0; i < 5; i++) leafAt(kx + kw * (0.62 + i * 0.03), h * (0.585 - i * 0.003), h * 0.016);
      c.fillStyle = '#b8862e';
      c.beginPath();
      c.ellipse(kx + kw * 0.2, h * 0.58, h * 0.02, h * 0.022, 0, 0, TAU);
      c.fill();
      // signboard
      c.fillStyle = '#a8231c';
      c.fillRect(kx - w * 0.01, h * 0.12, kw + w * 0.02, h * 0.1);
      c.strokeStyle = '#f2d27a';
      c.lineWidth = 2;
      c.strokeRect(kx - w * 0.005, h * 0.128, kw + w * 0.01, h * 0.084);
      text(c, 'बनारसी पान भंडार', kx + kw / 2, h * 0.17, Math.min(h * 0.055, kw * 0.11), '#fff3d6', { weight: 700 });
      c.fillStyle = '#123a5c';
      c.fillRect(kx + kw * 0.18, h * 0.225, kw * 0.64, h * 0.035);
      text(c, 'ठंडा यहाँ मिलता है', kx + kw / 2, h * 0.243, h * 0.022, '#ffffff', { weight: 600 });
      // the wall on the right with old posters
      c.fillStyle = '#2b2326';
      c.fillRect(w * 0.62, h * 0.3, w * 0.4, h * 0.36);
      const poster = ['#8c2f3a', '#2f5d8c', '#c78a2a', '#3d7a4a', '#7a3a8c'];
      for (let i = 0; i < 7; i++) {
        c.fillStyle = poster[i % poster.length];
        c.globalAlpha = 0.6;
        const px = w * (0.64 + r() * 0.3), py = h * (0.33 + r() * 0.2);
        c.fillRect(px, py, w * 0.05, h * 0.08);
        c.globalAlpha = 1;
      }
      // the scooter
      c.fillStyle = '#121116';
      const sx = w * 0.74, sy = h * 0.8;
      c.beginPath();
      c.arc(sx, sy, h * 0.035, 0, TAU);
      c.arc(sx + w * 0.11, sy, h * 0.035, 0, TAU);
      c.fill();
      c.fillStyle = '#3b6f8a';
      c.beginPath();
      c.moveTo(sx - w * 0.02, sy - h * 0.03);
      c.quadraticCurveTo(sx + w * 0.03, sy - h * 0.1, sx + w * 0.08, sy - h * 0.07);
      c.lineTo(sx + w * 0.12, sy - h * 0.16);
      c.lineTo(sx + w * 0.135, sy - h * 0.15);
      c.lineTo(sx + w * 0.13, sy - h * 0.02);
      c.closePath();
      c.fill();
      c.fillStyle = '#1a1a1e';
      c.fillRect(sx - w * 0.01, sy - h * 0.1, w * 0.07, h * 0.02);
      // streetlight pole
      c.fillStyle = '#18161a';
      c.fillRect(w * 0.965, h * 0.12, w * 0.008, h * 0.6);
      c.fillRect(w * 0.9, h * 0.12, w * 0.07, h * 0.01);
    },
    animate(c, w, h, t, level, st) {
      const kx = w * 0.05, kw = w * 0.36;
      // the tube light, with its famous flicker
      st.tube ??= 1;
      st.tube = Math.random() < 0.004 ? 0.2 : Math.min(1, st.tube + 0.08);
      const tb = st.tube * (0.9 + level * 0.5);
      c.save();
      c.globalCompositeOperation = 'lighter';
      glow(c, kx + kw / 2, h * 0.31, kw * 0.75, [210, 255, 235], 0.22 * tb);
      c.fillStyle = rgba([240, 255, 250], 0.9 * Math.min(1, tb));
      c.fillRect(kx + kw * 0.15, h * 0.295, kw * 0.7, h * 0.012);
      // a bare bulb
      glow(c, kx + kw * 0.85, h * 0.36, h * 0.12, [255, 200, 120], 0.4 + level * 0.3);
      // sodium streetlight
      glow(c, w * 0.91, h * 0.14, h * 0.4, [255, 150, 60], 0.18);
      glow(c, w * 0.91, h * 0.14, h * 0.05, [255, 210, 150], 0.8);
      // headlights sweep along the wall now and then
      const cyc = (t % 11) / 11;
      if (cyc < 0.25) glow(c, w * (0.5 + cyc * 3), h * 0.5, h * 0.3, [255, 245, 220], 0.12 * Math.sin((cyc / 0.25) * Math.PI));
      c.restore();
      // strips of sachets swaying from the top of the window
      const cols = ['#e53935', '#fbc02d', '#c0c4cc', '#43a047', '#1e88e5', '#f57c00', '#8e24aa'];
      const n = 11;
      for (let i = 0; i < n; i++) {
        const x0 = kx + kw * (0.06 + (i / (n - 1)) * 0.88);
        const sway = Math.sin(t * 1.3 + i * 0.8) * 2 * (1 + level * 2);
        const len = 6 + ((i * 5) % 4);
        for (let j = 0; j < len; j++) {
          const y = h * 0.31 + j * h * 0.022;
          const x = x0 + sway * (j / len);
          c.fillStyle = cols[(i + j) % cols.length];
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x + kw * 0.022, y + h * 0.01);
          c.lineTo(x, y + h * 0.02);
          c.lineTo(x - kw * 0.022, y + h * 0.01);
          c.closePath();
          c.fill();
        }
      }
    },
  },

  // A highway dhaba at night: charpais, a tandoor, a painted truck.
  dhaba: {
    light: [255, 200, 140],
    tint: [255, 190, 130],
    ambient: 0.5,
    style: { pagdi: 0.55, topi: 0.05, cap: 0.08, woman: 0.15, elder: 0.2, kid: 0.05, props: { chai: 0.35, phone: 0.12 } },
    seats: [
      { x: 0.13, y: 0.735, s: 0.18, pose: 'bench', head: 'pagdi', woman: false, prop: 'chai' },
      { x: 0.24, y: 0.735, s: 0.18, pose: 'bench', woman: false },
      { x: 0.37, y: 0.82, s: 0.19, pose: 'stand', woman: false },
      { x: 0.65, y: 0.725, s: 0.18, pose: 'bench', woman: false, prop: 'phone' },
      { x: 0.76, y: 0.725, s: 0.18, pose: 'bench', head: 'pagdi', woman: false, elder: true },
      { kind: 'dog', x: 0.53, y: 0.93, s: 0.15, layer: 'back' },
      { x: 0.06, y: 1.06, s: 0.5, sw: 1.8, pose: 'ground', layer: 'front', view: 'back', head: 'pagdi' },
      { x: 0.2, y: 1.1, s: 0.46, sw: 1.8, pose: 'ground', layer: 'front', view: 'back', prop: 'chai', woman: false },
      { x: 0.81, y: 1.1, s: 0.46, sw: 1.8, pose: 'ground', layer: 'front', view: 'back', head: 'cap', woman: false },
      { x: 0.95, y: 1.06, s: 0.5, sw: 1.8, pose: 'ground', layer: 'front', view: 'back', head: 'pagdi', woman: false },
    ],
    build(c, w, h, r) {
      const hz = h * 0.56;
      c.fillStyle = vgrad(c, 0, hz, [[0, '#050814'], [1, '#1a2040']]);
      c.fillRect(0, 0, w, hz);
      stars(c, w, h, r, 60, 0.4);
      c.fillStyle = '#0d1020';
      c.beginPath();
      c.moveTo(0, hz);
      for (let x = 0; x <= w; x += w / 12) c.lineTo(x, hz - h * (0.03 + r() * 0.06));
      c.lineTo(w, hz);
      c.fill();
      // highway
      c.fillStyle = '#16161c';
      c.fillRect(0, hz, w, h * 0.05);
      c.fillStyle = 'rgba(240,240,220,0.5)';
      for (let x = 0; x < w; x += w * 0.06) c.fillRect(x, hz + h * 0.024, w * 0.03, 2);
      // yard
      c.fillStyle = vgrad(c, hz + h * 0.05, h, [[0, '#3a2e25'], [1, '#1e1712']]);
      c.fillRect(0, hz + h * 0.05, w, h);
      // the back wall of the dhaba on the right two thirds
      c.fillStyle = vgrad(c, h * 0.2, h * 0.62, [[0, '#6f8f3f'], [1, '#4c6a2a']]);
      c.fillRect(w * 0.34, h * 0.2, w * 0.68, h * 0.42);
      c.fillStyle = 'rgba(0,0,0,0.15)';
      c.fillRect(w * 0.34, h * 0.52, w * 0.68, h * 0.1);
      // menu board
      c.fillStyle = '#163a2a';
      c.fillRect(w * 0.37, h * 0.27, w * 0.18, h * 0.2);
      c.strokeStyle = '#d9c07a';
      c.lineWidth = 2;
      c.strokeRect(w * 0.373, h * 0.274, w * 0.174, h * 0.192);
      ['दाल मखनी', 'तंदूरी रोटी', 'पराठा', 'लस्सी', 'चाय'].forEach((s, i) => text(c, s, w * 0.46, h * (0.305 + i * 0.035), h * 0.024, '#f5eedc', { weight: 500 }));
      // tandoor
      const tx = w * 0.86, ty = h * 0.6;
      c.fillStyle = '#8a4b2e';
      c.beginPath();
      c.moveTo(tx - h * 0.07, ty + h * 0.09);
      c.quadraticCurveTo(tx - h * 0.09, ty, tx - h * 0.05, ty - h * 0.03);
      c.lineTo(tx + h * 0.05, ty - h * 0.03);
      c.quadraticCurveTo(tx + h * 0.09, ty, tx + h * 0.07, ty + h * 0.09);
      c.closePath();
      c.fill();
      c.fillStyle = '#3a1b0e';
      c.beginPath();
      c.ellipse(tx, ty - h * 0.03, h * 0.05, h * 0.014, 0, 0, TAU);
      c.fill();
      // steel table with plates
      c.fillStyle = '#5b6066';
      c.fillRect(w * 0.6, h * 0.57, w * 0.14, h * 0.012);
      c.fillRect(w * 0.605, h * 0.58, w * 0.006, h * 0.06);
      c.fillRect(w * 0.73, h * 0.58, w * 0.006, h * 0.06);
      for (let i = 0; i < 6; i++) {
        c.fillStyle = 'rgba(220,225,230,0.8)';
        c.beginPath();
        c.ellipse(w * 0.64, h * (0.565 - i * 0.004), w * 0.02, h * 0.006, 0, 0, TAU);
        c.fill();
      }
      // the truck, painted the way trucks are
      const T0 = w * -0.02, T1 = w * 0.33, tt = h * 0.26, tb = h * 0.56;
      c.fillStyle = '#d6862a';
      c.fillRect(T0, tt, T1 - T0, tb - tt);
      const band = ['#c62828', '#2e7d32', '#1565c0', '#f9a825'];
      for (let i = 0; i < 4; i++) {
        c.fillStyle = band[i];
        c.fillRect(T0, tt + (tb - tt) * (0.08 + i * 0.06), T1 - T0, (tb - tt) * 0.035);
      }
      for (let x = T0; x < T1; x += w * 0.018) {
        c.fillStyle = band[Math.floor(x / 10) % 4];
        c.beginPath();
        c.moveTo(x, tb - h * 0.03);
        c.lineTo(x + w * 0.009, tb - h * 0.05);
        c.lineTo(x + w * 0.018, tb - h * 0.03);
        c.fill();
      }
      text(c, 'HORN OK PLEASE', (T0 + T1) / 2 + w * 0.01, tt + (tb - tt) * 0.52, Math.min(h * 0.04, (T1 - T0) * 0.085), '#7a1010', { font: SANS, weight: 700 });
      text(c, 'बुरी नज़र वाले तेरा मुँह काला', (T0 + T1) / 2 + w * 0.01, tt + (tb - tt) * 0.7, Math.min(h * 0.026, (T1 - T0) * 0.06), '#1a1a1a', { weight: 700 });
      c.fillStyle = '#141414';
      for (const x of [0.06, 0.25]) {
        c.beginPath();
        c.arc(w * x, tb + h * 0.01, h * 0.04, 0, TAU);
        c.fill();
      }
      // tin roof over everything
      c.fillStyle = '#3a454d';
      c.beginPath();
      c.moveTo(-10, h * 0.1);
      c.lineTo(w + 10, h * 0.13);
      c.lineTo(w + 10, h * 0.2);
      c.lineTo(-10, h * 0.17);
      c.closePath();
      c.fill();
      c.strokeStyle = 'rgba(0,0,0,0.35)';
      c.lineWidth = 1;
      for (let x = 0; x < w; x += w * 0.012) {
        c.beginPath();
        c.moveTo(x, h * (0.1 + (x / w) * 0.03));
        c.lineTo(x, h * (0.17 + (x / w) * 0.03));
        c.stroke();
      }
      c.fillStyle = '#5a3b22';
      for (const x of [0.02, 0.97]) c.fillRect(w * x, h * 0.15, w * 0.012, h * 0.5);
      // the sign
      c.fillStyle = '#f2c230';
      c.fillRect(w * 0.3, h * 0.015, w * 0.4, h * 0.085);
      c.strokeStyle = '#a3261d';
      c.lineWidth = 3;
      c.strokeRect(w * 0.305, h * 0.02, w * 0.39, h * 0.075);
      text(c, 'पाजी दा ढाबा', w * 0.5, h * 0.06, h * 0.05, '#b3261e', { weight: 700 });
      // charpais
      charpai(c, w * 0.08, h * 0.735, w * 0.22, h * 0.03, 0.9);
      charpai(c, w * 0.6, h * 0.725, w * 0.22, h * 0.03, 0.9);
      // a steel jug and glasses
      c.fillStyle = '#9aa1a8';
      c.fillRect(w * 0.27, h * 0.705, h * 0.025, h * 0.03);
      c.fillRect(w * 0.285, h * 0.715, h * 0.015, h * 0.02);
    },
    animate(c, w, h, t, level, st) {
      // fairy lights along the roof edge, chasing
      const pts = wire({ x: -5, y: h * 0.18 }, { x: w + 5, y: h * 0.21 }, h * 0.025, 30);
      c.strokeStyle = 'rgba(10,10,10,0.6)';
      c.lineWidth = 1;
      strokePts(c, pts);
      c.save();
      c.globalCompositeOperation = 'lighter';
      const cols = [[255, 70, 70], [80, 255, 120], [80, 150, 255], [255, 220, 80], [255, 90, 220]];
      pts.forEach((p, i) => {
        const on = (Math.floor(t * 4) + i) % 3 !== 0;
        if (!on) return;
        glow(c, p.x, p.y + 3, h * (0.018 + level * 0.02), cols[i % cols.length], 0.8);
      });
      // sign bulbs chasing round the board
      for (let i = 0; i < 22; i++) {
        const k = i / 22;
        const x = w * (0.3 + 0.4 * k);
        if ((Math.floor(t * 6) + i) % 2) glow(c, x, h * 0.015, h * 0.012, [255, 240, 200], 0.9);
        if ((Math.floor(t * 6) + i + 1) % 2) glow(c, x, h * 0.1, h * 0.012, [255, 240, 200], 0.9);
      }
      // tube lights under the roof
      for (const x of [0.45, 0.72]) {
        glow(c, w * x, h * 0.22, h * 0.25, [215, 255, 230], 0.16);
        c.fillStyle = 'rgba(235,255,245,0.9)';
        c.fillRect(w * x - w * 0.04, h * 0.215, w * 0.08, h * 0.008);
      }
      // tandoor glow and sparks
      const tx = w * 0.86, ty = h * 0.57;
      const f = 0.8 + 0.2 * Math.sin(t * 11) * Math.sin(t * 4.3);
      glow(c, tx, ty, h * (0.18 + level * 0.1), [255, 110, 40], 0.45 * f + level * 0.2);
      st.sparks ??= [];
      if (Math.random() < 0.25 + level) st.sparks.push({ x: tx + (Math.random() - 0.5) * h * 0.06, y: ty, vx: (Math.random() - 0.5) * 20, vy: -40 - Math.random() * 80, life: 1 });
      for (const s of st.sparks) {
        s.x += s.vx * 0.016;
        s.y += s.vy * 0.016;
        s.life -= 0.02;
        c.fillStyle = rgba([255, 170, 80], Math.max(0, s.life));
        c.fillRect(s.x, s.y, 2, 2);
      }
      st.sparks = st.sparks.filter((s) => s.life > 0).slice(-80);
      // headlights on the highway
      for (let i = 0; i < 3; i++) {
        const k = ((t * (0.05 + i * 0.03) + i * 0.37) % 1);
        const x = w * (i % 2 ? 1 - k : k);
        glow(c, x, h * 0.575, h * 0.04, [255, 245, 220], 0.7);
      }
      c.restore();
      // smoke from the tandoor
      st.smoke ??= Array.from({ length: 9 }, (_, i) => ({ p: i / 9 }));
      for (const s of st.smoke) {
        const k = (s.p + t * 0.06) % 1;
        const x = tx + Math.sin(k * 6 + s.p * 10) * h * 0.04 + k * h * 0.05;
        const y = ty - k * h * 0.35;
        c.fillStyle = `rgba(200,190,180,${0.08 * (1 - k)})`;
        c.beginPath();
        c.arc(x, y, h * (0.02 + k * 0.06), 0, TAU);
        c.fill();
      }
    },
  },

  // A local bar, the kind with green walls and a fan.
  bar: {
    light: [255, 170, 150],
    tint: [255, 160, 170],
    ambient: 0.55,
    style: { pagdi: 0.05, topi: 0.03, cap: 0.12, woman: 0.2, elder: 0.15, kid: 0, props: { glass: 0.55, phone: 0.15 } },
    seats: [
      { x: 0.11, y: 0.74, s: 0.19, pose: 'bench', woman: false, prop: 'glass' },
      { x: 0.23, y: 0.74, s: 0.19, pose: 'bench', prop: 'glass' },
      { x: 0.39, y: 0.7, s: 0.17, pose: 'stand', woman: false },
      { x: 0.63, y: 0.7, s: 0.17, pose: 'stand', prop: 'phone' },
      { x: 0.77, y: 0.74, s: 0.19, pose: 'bench', woman: false, prop: 'glass' },
      { x: 0.89, y: 0.74, s: 0.19, pose: 'bench', woman: true },
      { x: 0.06, y: 1.06, s: 0.5, sw: 1.8, pose: 'ground', layer: 'front', view: 'back', prop: 'glass', woman: false },
      { x: 0.2, y: 1.1, s: 0.46, sw: 1.8, pose: 'ground', layer: 'front', view: 'back', woman: true },
      { x: 0.81, y: 1.1, s: 0.46, sw: 1.8, pose: 'ground', layer: 'front', view: 'back', prop: 'glass', woman: false },
      { x: 0.95, y: 1.06, s: 0.5, sw: 1.8, pose: 'ground', layer: 'front', view: 'back', head: 'cap', woman: false },
    ],
    build(c, w, h, r) {
      c.fillStyle = vgrad(c, 0, h, [[0, '#0b2421'], [0.6, '#0e2e2a'], [1, '#071412']]);
      c.fillRect(0, 0, w, h);
      // wooden panelling below
      c.fillStyle = '#3a2418';
      c.fillRect(0, h * 0.62, w, h * 0.38);
      c.strokeStyle = 'rgba(0,0,0,0.3)';
      for (let x = 0; x < w; x += w * 0.06) {
        c.beginPath();
        c.moveTo(x, h * 0.62);
        c.lineTo(x, h);
        c.stroke();
      }
      // the backlit shelf of bottles
      c.fillStyle = vgrad(c, h * 0.24, h * 0.54, [[0, '#f0b45a'], [1, '#a5621f']]);
      c.fillRect(w * 0.16, h * 0.24, w * 0.68, h * 0.3);
      const glass = ['#2e5a2a', '#6b3a12', '#d8d2c0', '#7a2a1a', '#1f3d5c', '#a07a2a'];
      for (const sy of [0.34, 0.44, 0.535]) {
        c.fillStyle = '#2a1a10';
        c.fillRect(w * 0.16, h * sy, w * 0.68, h * 0.008);
        for (let x = w * 0.17; x < w * 0.83; x += w * (0.018 + r() * 0.012)) {
          const bh = h * (0.05 + r() * 0.035);
          const bw = w * (0.009 + r() * 0.006);
          c.fillStyle = glass[Math.floor(r() * glass.length)];
          c.globalAlpha = 0.85;
          c.fillRect(x, h * sy - bh, bw, bh);
          c.fillRect(x + bw * 0.35, h * sy - bh - h * 0.018, bw * 0.3, h * 0.02);
          c.globalAlpha = 1;
        }
      }
      // the bar counter with a brass rail
      c.fillStyle = '#24140c';
      c.fillRect(w * 0.12, h * 0.55, w * 0.76, h * 0.1);
      c.fillStyle = '#b08840';
      c.fillRect(w * 0.12, h * 0.55, w * 0.76, h * 0.006);
      // a wall clock and a framed picture
      c.fillStyle = '#e8e2d0';
      c.beginPath();
      c.arc(w * 0.08, h * 0.32, h * 0.035, 0, TAU);
      c.fill();
      c.strokeStyle = '#222';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(w * 0.08, h * 0.32);
      c.lineTo(w * 0.08, h * 0.295);
      c.moveTo(w * 0.08, h * 0.32);
      c.lineTo(w * 0.095, h * 0.325);
      c.stroke();
      c.fillStyle = '#5a3a1c';
      c.fillRect(w * 0.88, h * 0.3, w * 0.09, h * 0.12);
      c.fillStyle = '#2f5a6a';
      c.fillRect(w * 0.888, h * 0.31, w * 0.074, h * 0.1);
      c.fillStyle = '#3d6a3a';
      c.beginPath();
      c.moveTo(w * 0.888, h * 0.41);
      c.lineTo(w * 0.92, h * 0.35);
      c.lineTo(w * 0.962, h * 0.41);
      c.fill();
      // tables with glass tops, glasses and a plate of chakna
      for (const tx of [0.17, 0.83]) {
        c.fillStyle = '#5a5f66';
        c.fillRect(w * tx - 2, h * 0.79, 4, h * 0.15);
        c.fillStyle = 'rgba(170,200,200,0.45)';
        c.beginPath();
        c.ellipse(w * tx, h * 0.79, w * 0.1, h * 0.03, 0, 0, TAU);
        c.fill();
        c.fillStyle = 'rgba(230,180,80,0.8)';
        c.fillRect(w * tx - w * 0.03, h * 0.765, w * 0.012, h * 0.025);
        c.fillRect(w * tx + w * 0.02, h * 0.765, w * 0.012, h * 0.025);
        c.fillStyle = '#d9d9d9';
        c.beginPath();
        c.ellipse(w * tx, h * 0.785, w * 0.02, h * 0.007, 0, 0, TAU);
        c.fill();
        c.fillStyle = '#c98a3a';
        c.beginPath();
        c.ellipse(w * tx, h * 0.782, w * 0.012, h * 0.004, 0, 0, TAU);
        c.fill();
      }
      // a TV on a bracket
      c.fillStyle = '#0c0c0e';
      c.fillRect(w * 0.72, h * 0.06, w * 0.2, h * 0.14);
      c.fillRect(w * 0.81, h * 0.0, w * 0.01, h * 0.06);
    },
    animate(c, w, h, t, level, st) {
      // TV: a cricket match, the pitch and the players
      const tx = w * 0.727, ty = h * 0.068, tw = w * 0.186, th = h * 0.124;
      c.fillStyle = '#2e7d3a';
      c.fillRect(tx, ty, tw, th);
      c.fillStyle = '#c9b07a';
      c.fillRect(tx + tw * 0.45, ty + th * 0.2, tw * 0.1, th * 0.6);
      c.fillStyle = '#f5f5f5';
      for (let i = 0; i < 5; i++) c.fillRect(tx + tw * ((0.2 + i * 0.17 + Math.sin(t * 0.7 + i) * 0.03) % 1), ty + th * (0.3 + (i % 3) * 0.2), 2, 3);
      c.fillStyle = '#1a237e';
      c.fillRect(tx, ty + th * 0.85, tw, th * 0.15);
      c.save();
      c.globalCompositeOperation = 'lighter';
      glow(c, tx + tw / 2, ty + th / 2, tw * 0.9, [120, 200, 255], 0.12 + 0.04 * Math.sin(t * 13));
      // the neon sign
      st.neon ??= 1;
      st.neon = Math.random() < 0.006 ? 0.15 : Math.min(1, st.neon + 0.1);
      const n = st.neon * (0.85 + level * 0.6);
      const nx = w * 0.06, ny = h * 0.14, ns = Math.min(h * 0.055, w * 0.03);
      c.font = `700 ${ns}px ${SANS}`;
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      for (const [lw, a] of [[ns * 0.5, 0.12], [ns * 0.22, 0.3], [ns * 0.08, 0.9]]) {
        c.strokeStyle = rgba([255, 60, 110], a * n);
        c.lineWidth = lw;
        c.strokeText('BAR & RESTAURANT', nx, ny);
      }
      c.fillStyle = rgba([255, 220, 230], 0.9 * Math.min(1, n));
      c.fillText('BAR & RESTAURANT', nx, ny);
      // coloured party lights sweeping the walls
      const cols = [[255, 50, 80], [60, 120, 255], [60, 255, 140], [255, 200, 60]];
      for (let i = 0; i < 4; i++) {
        const k = Math.sin(t * (0.3 + i * 0.11) + i * 1.9);
        glow(c, w * (0.5 + 0.42 * k), h * (0.3 + 0.1 * Math.cos(t * 0.5 + i)), h * (0.22 + level * 0.15), cols[i], 0.1 + level * 0.25);
      }
      // the shelf backlight shimmers
      glow(c, w * 0.5, h * 0.38, w * 0.4, [255, 180, 90], 0.08 + level * 0.1);
      c.restore();
      // the ceiling fan
      const fx = w * 0.5, fy = h * 0.035;
      st.fan = (st.fan ?? 0) + 0.12 + level * 0.1;
      c.fillStyle = '#1c1a18';
      c.fillRect(fx - 2, 0, 4, fy);
      for (let i = 0; i < 3; i++) {
        const a = st.fan + (i * TAU) / 3;
        c.save();
        c.translate(fx, fy);
        c.scale(1, 0.22);
        c.rotate(a);
        c.fillStyle = 'rgba(40,36,32,0.85)';
        c.beginPath();
        c.ellipse(w * 0.07, 0, w * 0.07, h * 0.03, 0, 0, TAU);
        c.fill();
        c.restore();
      }
      c.fillStyle = '#2a2622';
      c.beginPath();
      c.ellipse(fx, fy, w * 0.012, h * 0.008, 0, 0, TAU);
      c.fill();
    },
  },

  // A rooftop on Diwali night: diyas, a star lantern, fireworks.
  diwali: {
    light: [255, 200, 130],
    tint: [255, 190, 140],
    ambient: 0.5,
    style: { pagdi: 0.08, topi: 0.06, cap: 0.05, woman: 0.45, elder: 0.22, kid: 0.25, props: { sparkler: 0.25, phone: 0.15 } },
    seats: [
      { x: 0.09, y: 0.83, s: 0.17, pose: 'ground', elder: true, woman: true, head: 'dupatta' },
      { x: 0.19, y: 0.84, s: 0.17, pose: 'ground', prop: 'phone', woman: false },
      { x: 0.3, y: 0.86, s: 0.13, pose: 'ground', kid: true, prop: 'sparkler' },
      { x: 0.7, y: 0.86, s: 0.13, pose: 'ground', kid: true, prop: 'sparkler' },
      { x: 0.8, y: 0.84, s: 0.17, pose: 'ground', woman: true },
      { x: 0.91, y: 0.83, s: 0.17, pose: 'ground', woman: false, elder: true },
      { x: 0.06, y: 1.06, s: 0.5, sw: 1.8, pose: 'ground', layer: 'front', view: 'back', woman: true },
      { x: 0.2, y: 1.1, s: 0.46, sw: 1.8, pose: 'ground', layer: 'front', view: 'back', kid: true, prop: 'sparkler' },
      { x: 0.81, y: 1.1, s: 0.46, sw: 1.8, pose: 'ground', layer: 'front', view: 'back', woman: false, prop: 'phone' },
      { x: 0.95, y: 1.06, s: 0.5, sw: 1.8, pose: 'ground', layer: 'front', view: 'back', woman: true },
    ],
    build(c, w, h, r) {
      const hz = h * 0.62;
      c.fillStyle = vgrad(c, 0, hz, [[0, '#070618'], [0.7, '#1e1238'], [1, '#43224a']]);
      c.fillRect(0, 0, w, hz);
      stars(c, w, h, r, 40, 0.35);
      // the city: lit windows and fairy lights down the buildings
      for (let x = -w * 0.02; x < w; ) {
        const bw = w * (0.05 + r() * 0.09);
        const top = h * (0.3 + r() * 0.22);
        c.fillStyle = r() < 0.5 ? '#100c1e' : '#151026';
        c.fillRect(x, top, bw, hz - top + 4);
        windows(c, x + 3, top + 5, bw - 6, hz - top - 8, r, 0.5);
        if (r() < 0.45) {
          const cc = r() < 0.5 ? [255, 200, 90] : [255, 120, 200];
          for (let y = top + 4; y < hz; y += 5) {
            c.fillStyle = rgba(cc, 0.5 + r() * 0.5);
            c.fillRect(x + 2, y, 1.6, 1.6);
            c.fillRect(x + bw - 4, y, 1.6, 1.6);
          }
        }
        x += bw + w * 0.004;
      }
      // a black water tank and a dish antenna, as every rooftop has
      c.fillStyle = '#0b0b0e';
      c.fillRect(w * 0.82, h * 0.44, w * 0.1, h * 0.19);
      c.beginPath();
      c.ellipse(w * 0.87, h * 0.44, w * 0.05, h * 0.02, 0, 0, TAU);
      c.fill();
      c.strokeStyle = '#1d1d22';
      for (let i = 1; i < 5; i++) {
        c.beginPath();
        c.moveTo(w * 0.82, h * (0.44 + i * 0.035));
        c.lineTo(w * 0.92, h * (0.44 + i * 0.035));
        c.stroke();
      }
      // a TV antenna on a pole
      c.strokeStyle = '#121216';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(w * 0.1, h * 0.64);
      c.lineTo(w * 0.1, h * 0.42);
      for (let i = 0; i < 5; i++) {
        c.moveTo(w * 0.1 - h * (0.05 - i * 0.006), h * (0.44 + i * 0.02));
        c.lineTo(w * 0.1 + h * (0.05 - i * 0.006), h * (0.44 + i * 0.02));
      }
      c.stroke();
      // the parapet wall and the terrace floor
      c.fillStyle = '#8f8070';
      c.fillRect(0, h * 0.64, w, h * 0.08);
      c.fillStyle = '#a99886';
      c.fillRect(0, h * 0.635, w, h * 0.012);
      c.fillStyle = vgrad(c, h * 0.72, h, [[0, '#5a4d44'], [1, '#2a221e']]);
      c.fillRect(0, h * 0.72, w, h * 0.28);
      // a rangoli on the floor
      const rx = w * 0.5, ry = h * 0.84;
      const ring = ['#e53935', '#fbc02d', '#43a047', '#1e88e5', '#ffffff', '#ff7043'];
      for (let i = 5; i >= 0; i--) {
        c.fillStyle = ring[i];
        c.beginPath();
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * TAU;
          const rr = h * 0.014 * (i + 1) * (k % 2 ? 0.8 : 1);
          c.lineTo(rx + Math.cos(a) * rr * 2.4, ry + Math.sin(a) * rr * 0.55);
        }
        c.closePath();
        c.fill();
      }
      // marigold toran across the top
      const pts = wire({ x: -10, y: h * 0.02 }, { x: w + 10, y: h * 0.03 }, h * 0.05, 60);
      pts.forEach((p, i) => {
        c.fillStyle = i % 2 ? '#f39c12' : '#f7c21b';
        c.beginPath();
        c.arc(p.x, p.y, h * 0.011, 0, TAU);
        c.fill();
        if (i % 6 === 0) {
          c.fillStyle = '#2e7d32';
          c.beginPath();
          c.ellipse(p.x, p.y + h * 0.03, h * 0.008, h * 0.02, 0, 0, TAU);
          c.fill();
        }
      });
    },
    animate(c, w, h, t, level, st) {
      // diyas along the parapet
      c.save();
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 16; i++) {
        const x = w * (0.03 + i * 0.063);
        const y = h * 0.628;
        const f = 0.8 + 0.2 * Math.sin(t * (8 + (i % 4)) + i * 2.1);
        glow(c, x, y - h * 0.01, h * (0.05 + level * 0.03), [255, 160, 60], 0.45 * f);
        c.fillStyle = rgba([255, 230, 160], 0.95);
        c.beginPath();
        c.ellipse(x, y - h * 0.012, h * 0.0045, h * 0.011 * f, 0, 0, TAU);
        c.fill();
      }
      c.restore();
      for (let i = 0; i < 16; i++) {
        const x = w * (0.03 + i * 0.063);
        c.fillStyle = '#9a4a24';
        c.beginPath();
        c.ellipse(x, h * 0.632, h * 0.012, h * 0.005, 0, 0, Math.PI);
        c.fill();
      }
      // akash kandil, the star lantern
      const kx = w * 0.2, ky = h * 0.17 + Math.sin(t * 0.8) * h * 0.004;
      c.strokeStyle = 'rgba(30,20,20,0.8)';
      c.beginPath();
      c.moveTo(kx, 0);
      c.lineTo(kx, ky - h * 0.05);
      c.stroke();
      c.save();
      c.globalCompositeOperation = 'lighter';
      glow(c, kx, ky, h * (0.15 + level * 0.06), [255, 120, 60], 0.4);
      c.restore();
      c.fillStyle = '#e8502a';
      c.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k / 10) * TAU;
        const rr = k % 2 ? h * 0.022 : h * 0.05;
        c.lineTo(kx + Math.cos(a) * rr, ky + Math.sin(a) * rr);
      }
      c.closePath();
      c.fill();
      c.fillStyle = 'rgba(255,230,150,0.7)';
      c.beginPath();
      c.arc(kx, ky, h * 0.018, 0, TAU);
      c.fill();
      // fireworks: some on their own, more when you hit hard
      st.fw ??= [];
      st.nextFw ??= 0;
      if (t > st.nextFw) {
        st.nextFw = t + 1.2 + Math.random() * 2.2;
        fireworkBurst(st, w * (0.15 + Math.random() * 0.7), h * (0.1 + Math.random() * 0.2), 0.6);
      }
      c.save();
      c.globalCompositeOperation = 'lighter';
      for (const p of st.fw) {
        p.vy += 18 * 0.016;
        p.vx *= 0.985;
        p.vy *= 0.985;
        const ox = p.x, oy = p.y;
        p.x += p.vx * 0.016 * h * 0.01;
        p.y += p.vy * 0.016 * h * 0.01;
        p.life -= 0.011;
        const a = Math.max(0, p.life);
        c.strokeStyle = rgba(p.c, a);
        c.lineWidth = Math.max(1.5, h * 0.003);
        c.beginPath();
        c.moveTo(ox - (p.x - ox) * 2, oy - (p.y - oy) * 2);
        c.lineTo(p.x, p.y);
        c.stroke();
        if (p.life > 0.55) glow(c, p.x, p.y, h * 0.014, p.c, 0.35 * a);
      }
      c.restore();
      st.fw = st.fw.filter((p) => p.life > 0);
    },
    onHit(st, v, w, h) {
      if (v > 0.7 && st.fw && st.fw.length < 600) fireworkBurst(st, w * (0.12 + Math.random() * 0.76), h * (0.08 + Math.random() * 0.22), v);
    },
  },
};

function fireworkBurst(st, x, y, power) {
  const cols = [[255, 90, 90], [255, 210, 90], [120, 255, 160], [120, 180, 255], [255, 120, 255], [255, 255, 255]];
  const c = cols[Math.floor(Math.random() * cols.length)];
  const n = 40 + Math.floor(power * 50);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const sp = (2.5 + Math.random() * 2.5) * (0.7 + power * 0.6);
    st.fw.push({ x, y, vx: Math.cos(a) * sp * 6, vy: Math.sin(a) * sp * 6, life: 1, c });
  }
}

// ─── the stage that holds a scene ──────────────────────────────────────────

export class SceneStage {
  constructor() {
    this.id = 'chaupal';
    this.w = 0;
    this.h = 0;
    this.static = null;
    this.dirty = true;
    this.state = {};
    this.audience = null;
    this.audienceOn = true;
    this.back = null;
    this.front = null;
    if (typeof document !== 'undefined' && document.fonts?.load) {
      Promise.all([
        document.fonts.load(`700 40px "Tiro Devanagari Hindi"`, 'वाह पान ढाबा'),
        document.fonts.load(`700 40px "Space Grotesk"`, 'BAR'),
      ]).then(() => { this.dirty = true; }).catch(() => {});
    }
    this.set(this.id);
  }

  get def() { return SCENES[this.id] ?? null; }
  get drawn() { return !!SCENES[this.id]; } // scenes painted here (not camera or studio)
  get tint() { return this.def?.tint ?? null; }

  set(id) {
    if (!SCENE_LIST.some((s) => s.id === id)) id = 'natural';
    this.id = id;
    this.dirty = true;
    this.state = {};
    const d = this.def;
    this.audience = d ? new Audience(d.seats.map((s) => ({ layer: 'back', view: 'front', ...s })), { seed: id.length * 977 + id.charCodeAt(0), style: d.style, light: d.light }) : null;
    if (this.w) this.audience?.layout(this.w, this.h);
    return id;
  }

  resize(w, h) {
    this.w = Math.round(w);
    this.h = Math.round(h);
    this.dirty = true;
    this.audience?.layout(this.w, this.h);
  }

  hit(v, now) {
    if (!this.def) return;
    this.audience?.hit(v, now);
    this.def.onHit?.(this.state, v, this.w, this.h);
  }

  update(now, dt, opts) {
    this.audience?.update(now, dt, opts);
  }

  // Sound cues for the crowd (applause, whistles), taken once.
  takeEvents() {
    if (!this.audience || !this.audienceOn) return [];
    const e = this.audience.events;
    this.audience.events = [];
    return e;
  }

  build() {
    const d = this.def;
    const { w, h } = this;
    if (!d || !w || !h) return;
    const raw = makeCanvas(w, h);
    const c = raw.getContext('2d');
    d.build(c, w, h, makeRng(this.id.length * 131 + 7));
    // soften it a little, like a lens focused on you
    const soft = makeCanvas(w, h);
    const sc = soft.getContext('2d');
    if ('filter' in sc) {
      sc.filter = `blur(${Math.max(0.6, w / 1100).toFixed(2)}px)`;
      sc.drawImage(raw, 0, 0);
      sc.filter = 'none';
    } else sc.drawImage(raw, 0, 0);
    this.static = soft;
    this.dirty = false;
  }

  // Crowd layers are drawn at half size on big screens: four times less
  // work, and the upscale gives them the softness of being out of focus.
  layer(name) {
    const k = this.w > 900 ? (name === 'front' ? 0.36 : 0.5) : name === 'front' ? 0.6 : 1;
    const lw = Math.max(1, Math.round(this.w * k));
    const lh = Math.max(1, Math.round(this.h * k));
    let c = this[name];
    if (!c || c.width !== lw || c.height !== lh) {
      c = makeCanvas(lw, lh);
      this[name] = c;
    }
    c.k = k;
    return c;
  }

  // Draw the crowd of one layer into its own canvas, light it from the stage,
  // then lay it onto ctx slightly out of focus.
  drawCrowd(ctx, name, info, blurPx) {
    const a = this.audience;
    if (!a || !this.audienceOn) return;
    const { w, h } = this;
    const lc = this.layer(name);
    // people move slowly: repaint them on every other frame and reuse the
    // picture in between
    if (lc.drawnAt === this.frame - 1 && lc.fresh) {
      lc.fresh = false;
      ctx.drawImage(lc, 0, 0, w, h);
      return;
    }
    lc.drawnAt = this.frame;
    lc.fresh = true;
    const c = lc.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, lc.width, lc.height);
    c.setTransform(lc.k, 0, 0, lc.k, 0, 0);
    const lx = w / 2;
    const ly = h * 0.42;
    const list = a.draw(c, name, lx, ly, info.now);
    if (!list.length) return;
    c.globalCompositeOperation = 'source-atop';
    const g = c.createRadialGradient(lx, ly, 0, lx, ly, Math.max(w, h) * 0.8);
    const L = this.def.light;
    const dark = name === 'front' ? 0.28 : 0; // nearest the camera, furthest from the light
    g.addColorStop(0, rgba(L, 0.18 + info.level * 0.25));
    g.addColorStop(0.45, `rgba(0,0,0,${0.12 + dark + this.def.ambient * 0.2})`);
    g.addColorStop(1, `rgba(0,0,0,${Math.min(0.92, 0.35 + dark + this.def.ambient * 0.35)})`);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'source-over';
    a.drawLights(c, name, lx, ly, info.now);
    ctx.drawImage(lc, 0, 0, w, h);
  }

  // Everything behind you.
  drawBack(ctx, info) {
    const d = this.def;
    if (!d) return false;
    if (this.dirty || !this.static) this.build();
    this.frame = (this.frame ?? 0) + 1;
    ctx.drawImage(this.static, 0, 0, this.w, this.h);
    d.animate(ctx, this.w, this.h, info.now / 1000, info.level ?? 0, this.state);
    this.drawCrowd(ctx, 'back', info, 0);
    return true;
  }

  // The people between you and the camera, and what they say.
  drawFront(ctx, info) {
    if (!this.def) return;
    this.drawCrowd(ctx, 'front', info, Math.max(1, this.w / 800));
  }

  drawBubbles(ctx, now) {
    if (this.audienceOn) this.audience?.drawBubbles(ctx, now);
  }

  // Until the cut-out is ready, the scene's light falls over the camera image.
  drawAmbience(ctx, info) {
    const d = this.def;
    if (!d) return;
    const { w, h } = this;
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = rgba(d.tint, 0.55);
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = vgrad(ctx, 0, h, [[0, 'rgba(0,0,0,0.35)'], [0.5, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.4)']]);
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    bulbString(ctx, wire({ x: -10, y: h * 0.05 }, { x: w + 10, y: h * 0.06 }, h * 0.07, 18), info.now / 1000, info.level ?? 0, [[255, 196, 110], [255, 150, 90], [255, 220, 150]], h * 0.009);
  }
}
