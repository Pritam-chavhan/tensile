// Draws the tabla pair: a rosewood dayan and a brass bayan in perspective,
// with real anatomy (gajra braid, kinar, maidan, syahi, leather straps and
// tuning blocks) and a holographic layer for hits, zones and the theka.

import { BOLS, TEENTAAL, TEENTAAL_MARKS } from '../tabla.js';

const TAU = Math.PI * 2;
const FONT = '"Space Grotesk", "Inter", system-ui, sans-serif';
const DEVA = '"Tiro Devanagari Hindi", "Noto Sans Devanagari", "Space Grotesk", system-ui, sans-serif';
const MONO = '"JetBrains Mono", ui-monospace, Menlo, monospace';
export const DAYAN_COLOR = [255, 196, 110];
export const BAYAN_COLOR = [150, 140, 255];
const rgba = ([r, g, b], a) => `rgba(${r},${g},${b},${a})`;

export function drawTabla(ctx, scene) {
  const t = scene.tabla;
  if (!t) return;
  const now = scene.now;
  const { bayan, dayan } = t.drums;
  // drums further back (smaller y) first
  for (const d of [bayan, dayan].sort((a, b) => a.y - b.y)) {
    drawShadow(ctx, d);
    if (d.name === 'bayan') drawBayanBody(ctx, d, now); else drawDayanBody(ctx, d, now);
    drawHead(ctx, d, t.hits.filter((h) => h.drum === d.name), now, t.showZones);
  }
  drawPopups(ctx, t.popups, now);
}

function drawShadow(ctx, d) {
  ctx.save();
  const g = ctx.createRadialGradient(d.x, d.y + d.depth, 0, d.x, d.y + d.depth, d.rx * 1.3);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(d.x, d.y + d.depth + d.ry * 0.2, d.rx * 1.25, d.ry * 0.9, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** Bowl-shaped metal body, wide at the top, rounded at the bottom. */
function drawBayanBody(ctx, d, now) {
  const { x, y, rx, ry, depth } = d;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x - rx, y);
  ctx.bezierCurveTo(x - rx * 1.08, y + depth * 0.55, x - rx * 0.72, y + depth * 1.02, x, y + depth * 1.04);
  ctx.bezierCurveTo(x + rx * 0.72, y + depth * 1.02, x + rx * 1.08, y + depth * 0.55, x + rx, y);
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI, false);
  ctx.closePath();
  const g = ctx.createLinearGradient(x - rx, 0, x + rx, 0);
  g.addColorStop(0, '#2a1708');
  g.addColorStop(0.18, '#7a4a22');
  g.addColorStop(0.34, '#e0a868');
  g.addColorStop(0.42, '#fff0cc');
  g.addColorStop(0.5, '#c88a4c');
  g.addColorStop(0.78, '#6b3f1c');
  g.addColorStop(1, '#1e1006');
  ctx.fillStyle = g;
  ctx.fill();
  // hammered-metal texture: soft dimples
  ctx.clip();
  ctx.globalCompositeOperation = 'overlay';
  for (let i = 0; i < 46; i++) {
    const a = (i * 2.399) % TAU;
    const rr = (i % 7) / 7;
    const px = x + Math.cos(a) * rx * 0.85 * rr;
    const py = y + depth * (0.2 + 0.75 * ((i * 0.618) % 1));
    const dg = ctx.createRadialGradient(px - 3, py - 3, 0, px, py, 14);
    dg.addColorStop(0, 'rgba(255,255,255,0.25)');
    dg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = dg;
    ctx.fillRect(px - 14, py - 14, 28, 28);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.restore();
  holoEdge(ctx, d, now, BAYAN_COLOR);
}

/** Tall wooden shell with leather straps (baddhi) and tuning blocks (gatte). */
function drawDayanBody(ctx, d, now) {
  const { x, y, rx, ry, depth } = d;
  const bx = rx * 0.86; // slight taper to the base
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x - rx, y);
  ctx.bezierCurveTo(x - rx * 1.04, y + depth * 0.45, x - bx * 1.02, y + depth * 0.8, x - bx, y + depth);
  ctx.ellipse(x, y + depth, bx, ry * 0.86, 0, Math.PI, 0, true);
  ctx.bezierCurveTo(x + bx * 1.02, y + depth * 0.8, x + rx * 1.04, y + depth * 0.45, x + rx, y);
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI, false);
  ctx.closePath();
  const g = ctx.createLinearGradient(x - rx, 0, x + rx, 0);
  g.addColorStop(0, '#170a05');
  g.addColorStop(0.25, '#4a2313');
  g.addColorStop(0.4, '#8a4a2a');
  g.addColorStop(0.47, '#c47a4c');
  g.addColorStop(0.6, '#5a2c17');
  g.addColorStop(1, '#120804');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.clip();
  // wood grain
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 1;
  for (let i = -8; i <= 8; i++) {
    const gx = x + (i / 8) * rx * 0.95;
    ctx.beginPath();
    ctx.moveTo(gx, y);
    ctx.bezierCurveTo(gx + 3, y + depth * 0.3, gx - 3, y + depth * 0.7, gx + (i / 8) * (bx - rx), y + depth * 1.1);
    ctx.stroke();
  }
  // straps and tuning blocks on the visible front half
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (i + 0.5) / n; // 0..π across the front
    const sx = x - Math.cos(a) * rx * 0.98;
    const sy = y + Math.sin(a) * ry * 0.98;
    const ex = x - Math.cos(a) * bx * 0.98;
    const ey = y + depth + Math.sin(a) * ry * 0.84;
    const shade = 0.35 + 0.65 * Math.sin(a);
    ctx.strokeStyle = `rgba(${Math.round(70 * shade)},${Math.round(40 * shade)},${Math.round(25 * shade)},0.95)`;
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
    // gatta: a little wooden cylinder squeezing the straps
    const mx = sx + (ex - sx) * 0.55, my = sy + (ey - sy) * 0.55;
    const bw = 7 * (0.6 + 0.4 * Math.sin(a)), bh = depth * 0.14;
    const bg = ctx.createLinearGradient(mx - bw, 0, mx + bw, 0);
    bg.addColorStop(0, '#3a1c0c');
    bg.addColorStop(0.5, `rgba(${Math.round(190 * shade)},${Math.round(120 * shade)},${Math.round(70 * shade)},1)`);
    bg.addColorStop(1, '#2a1208');
    ctx.fillStyle = bg;
    roundRect(ctx, mx - bw, my - bh / 2, bw * 2, bh, 3);
    ctx.fill();
  }
  ctx.restore();
  holoEdge(ctx, d, now, DAYAN_COLOR);
}

/** Thin holographic rim light so the drums feel like part of the scene. */
function holoEdge(ctx, d, now, color) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const pulse = 0.5 + 0.5 * Math.sin(now / 700 + d.x);
  ctx.strokeStyle = rgba(color, 0.16 + 0.1 * pulse);
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.ellipse(d.x, d.y, d.rx * 1.03, d.ry * 1.06, 0, 0, TAU); ctx.stroke();
  ctx.strokeStyle = rgba(color, 0.5);
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.ellipse(d.x, d.y, d.rx * 1.03, d.ry * 1.06, 0, 0, TAU); ctx.stroke();
  ctx.restore();
}

function drawHead(ctx, d, hits, now, showZones) {
  const { x, y, rx, ry } = d;
  const bayan = d.name === 'bayan';
  // recent hit makes the head dip a little
  let dip = 0;
  for (const h of hits) {
    const k = (now - h.t0) / 1000;
    if (k >= 0 && k < 0.25) dip = Math.max(dip, (1 - k / 0.25) * h.velocity);
  }
  ctx.save();
  // gajra: the braided leather ring
  ctx.fillStyle = '#2b160b';
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(140,90,50,0.9)';
  ctx.lineWidth = Math.max(2, rx * 0.035);
  ctx.setLineDash([3, 4]);
  ctx.beginPath(); ctx.ellipse(x, y, rx * 0.975, ry * 0.95, 0, 0, TAU); ctx.stroke();
  ctx.setLineDash([]);
  // skin (maidan) with kinar edge
  const sx = rx * 0.92, sy = ry * 0.9;
  const skin = ctx.createRadialGradient(x - sx * 0.3, y - sy * 0.5, 0, x, y, sx * 1.1);
  skin.addColorStop(0, '#f6ead0');
  skin.addColorStop(0.7, '#dcc79e');
  skin.addColorStop(1, '#b79c6e');
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.ellipse(x, y + dip * 2, sx, sy, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,248,230,0.7)';
  ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.ellipse(x, y + dip * 2, sx * 0.9, sy * 0.9, 0, 0, TAU); ctx.stroke();
  // syahi: the black loading paste (off-centre toward the player on the bayan)
  const kx = x, ky = y + dip * 3 + (bayan ? sy * 0.18 : 0);
  const srx = sx * (bayan ? 0.34 : 0.38), sry = sy * (bayan ? 0.34 : 0.38);
  const sg = ctx.createRadialGradient(kx - srx * 0.35, ky - sry * 0.45, 0, kx, ky, srx * 1.05);
  sg.addColorStop(0, '#4a4a52');
  sg.addColorStop(0.35, '#141418');
  sg.addColorStop(1, '#050507');
  ctx.fillStyle = sg;
  ctx.beginPath(); ctx.ellipse(kx, ky, srx, sry, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(kx, ky, srx * 1.12, sry * 1.12, 0, 0, TAU); ctx.stroke();
  // clip to the skin for the light effects
  ctx.beginPath(); ctx.ellipse(x, y, sx, sy, 0, 0, TAU); ctx.clip();
  const color = bayan ? BAYAN_COLOR : DAYAN_COLOR;
  if (showZones && !bayan) {
    ctx.strokeStyle = rgba(color, 0.35);
    ctx.setLineDash([2, 5]);
    ctx.lineWidth = 1;
    for (const r of [0.36, 0.76]) { ctx.beginPath(); ctx.ellipse(x, y, rx * r, ry * r, 0, 0, TAU); ctx.stroke(); }
    ctx.setLineDash([]);
  }
  ctx.globalCompositeOperation = 'lighter';
  for (const h of hits) {
    const k = (now - h.t0) / 1000;
    if (k < 0 || k > 1.1) continue;
    // membrane ripples running out from the strike
    for (let j = 0; j < 3; j++) {
      const kk = k - j * 0.08;
      if (kk <= 0) continue;
      const R = kk * rx * 1.6;
      const a = Math.max(0, 1 - kk / 0.9) * h.velocity;
      ctx.strokeStyle = rgba(color, 0.55 * a);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(h.p.x, h.p.y, R, R * (ry / rx), 0, 0, TAU); ctx.stroke();
    }
    // the ringing head glows, fading with the note
    const glow = Math.exp(-k * (h.bol === 'te' || h.bol === 'ke' ? 9 : 2.6)) * h.velocity;
    const gg = ctx.createRadialGradient(h.p.x, h.p.y, 0, x, y, rx);
    gg.addColorStop(0, rgba(color, 0.5 * glow));
    gg.addColorStop(1, rgba(color, 0.08 * glow));
    ctx.fillStyle = gg;
    ctx.fillRect(x - rx, y - ry, rx * 2, ry * 2);
    // Raman's harmonic modes: show the nodal circles that ring for this bol
    if (h.bol === 'na' || h.bol === 'tin') {
      const modes = h.bol === 'na' ? [0.42, 0.64, 0.82] : [0.55];
      ctx.strokeStyle = rgba([255, 255, 255], 0.35 * glow);
      ctx.lineWidth = 1;
      for (const m of modes) { ctx.beginPath(); ctx.ellipse(x, y, rx * m, ry * m, 0, 0, TAU); ctx.stroke(); }
      if (h.bol === 'na') { ctx.beginPath(); ctx.moveTo(x - rx, y); ctx.lineTo(x + rx, y); ctx.stroke(); }
    }
  }
  ctx.restore();
  // halo above the drum after a hit
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const h of hits) {
    const k = (now - h.t0) / 1000;
    if (k < 0 || k > 0.6) continue;
    const a = (1 - k / 0.6) * h.velocity;
    const g = ctx.createRadialGradient(x, y - ry * 0.5, 0, x, y - ry * 0.5, rx * 1.6);
    g.addColorStop(0, rgba(color, 0.22 * a));
    g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - rx * 1.6, y - ry * 0.5 - rx * 1.6, rx * 3.2, rx * 3.2);
  }
  ctx.restore();
}

function drawPopups(ctx, popups, now) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  for (const p of popups) {
    const k = (now - p.t0) / 1000;
    if (k < 0 || k > 1.1) continue;
    const a = k < 0.08 ? k / 0.08 : Math.max(0, 1 - (k - 0.08) / 1.0);
    const y = p.y - 30 - k * 60;
    const scale = 1 + 0.25 * Math.max(0, 1 - k * 6);
    ctx.globalAlpha = a;
    ctx.font = `600 ${Math.round(46 * scale)}px ${DEVA}`;
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = rgba(p.color, 0.35);
    ctx.fillText(p.deva, p.x, y + 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = rgba(p.color, 1);
    ctx.fillText(p.deva, p.x, y);
    ctx.font = `600 14px ${FONT}`;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText(p.text, p.x, y + 22);
  }
  ctx.restore();
}

/** The 16 beats of Teentaal, grouped in four, with sam and khali marked. */
export function drawTicker(ctx, theka, stage, now) {
  const cell = Math.min(46, (stage.w - 80) / 17.5);
  const gap = cell * 0.5;
  const width = cell * 16 + gap * 3;
  const x0 = stage.x + (stage.w - width) / 2;
  const y0 = stage.y + 74;
  ctx.save();
  ctx.fillStyle = 'rgba(10,10,18,0.45)';
  roundRect(ctx, x0 - 14, y0 - 22, width + 28, cell + 46, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.stroke();
  ctx.textAlign = 'center';
  for (let i = 0; i < 16; i++) {
    const cx = x0 + i * cell + Math.floor(i / 4) * gap + cell / 2;
    const active = theka.beat === i;
    const age = (now - theka.at) / 1000;
    const glow = active ? Math.max(0, 1 - age / 0.6) : 0;
    if (TEENTAAL_MARKS[i]) {
      ctx.font = `600 10px ${MONO}`;
      ctx.fillStyle = TEENTAAL_MARKS[i] === 'X' ? '#ffc45c' : TEENTAAL_MARKS[i] === '0' ? '#8fb0ff' : 'rgba(255,255,255,0.5)';
      ctx.fillText(TEENTAAL_MARKS[i], cx, y0 - 8);
    }
    if (active) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(cx, y0 + cell / 2, 0, cx, y0 + cell / 2, cell);
      g.addColorStop(0, `rgba(255,196,110,${0.35 + 0.4 * glow})`);
      g.addColorStop(1, 'rgba(255,196,110,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - cell, y0 - cell / 2, cell * 2, cell * 2);
      ctx.restore();
    }
    const b = BOLS[TEENTAAL[i]];
    ctx.font = `600 ${Math.round(cell * 0.46)}px ${DEVA}`;
    ctx.fillStyle = active ? '#fff' : 'rgba(255,255,255,0.55)';
    ctx.fillText(b.deva, cx, y0 + cell * 0.55);
    ctx.font = `500 ${Math.round(cell * 0.22)}px ${FONT}`;
    ctx.fillStyle = active ? 'rgba(255,230,190,0.95)' : 'rgba(255,255,255,0.35)';
    ctx.fillText(b.label, cx, y0 + cell * 0.95);
  }
  ctx.font = `500 10px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fillText(`TEENTAAL · ${theka.bpm} BPM`, x0, y0 + cell + 16);
  ctx.restore();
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
