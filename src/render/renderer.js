// Canvas 2D renderer. Everything the camera sees, plus light.
//
// Glow is drawn with stacked strokes under additive blending ('lighter')
// instead of shadowBlur, which keeps it smooth at 60 fps on laptops.

import { colorForMidi, rgba, noteName, tensionNewtons } from '../music.js';
import { normal, mid } from '../geometry.js';
import { drawTabla, drawTicker } from './tablaView.js';

const FONT = '"Space Grotesk", "Inter", system-ui, sans-serif';
const MONO = '"JetBrains Mono", ui-monospace, "SFMono-Regular", Menlo, monospace';
const HAND_COLORS = [[255, 190, 110], [120, 210, 255]];
const TAU = Math.PI * 2;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.ripples = [];
    this.trails = new Map();
    this.motes = Array.from({ length: 70 }, () => ({
      x: Math.random(), y: Math.random(), r: 0.4 + Math.random() * 1.4,
      s: 0.002 + Math.random() * 0.006, p: Math.random() * TAU,
    }));
    this.grain = null;
    this.flashes = [];
    this.debris = [];
    this.theme = 'aurora';
  }

  resize(w, h, dpr) {
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // ---------------------------------------------------------------- effects

  burst(x, y, nrm, color, velocity) {
    const n = Math.round(6 + velocity * 18);
    for (let i = 0; i < n; i++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const spread = (Math.random() - 0.5) * 1.6;
      const speed = (60 + Math.random() * 260) * (0.4 + velocity);
      this.particles.push({
        x, y,
        vx: (nrm.x * side + -nrm.y * spread) * speed,
        vy: (nrm.y * side + nrm.x * spread) * speed,
        life: 0, max: 0.45 + Math.random() * 0.6, r: 0.8 + Math.random() * 1.8, color,
      });
    }
    this.ripples.push({ x, y, color, t: 0, max: 0.55 + velocity * 0.35, r0: 4, r1: 16 + velocity * 46 });
    if (this.particles.length > 900) this.particles.splice(0, this.particles.length - 900);
  }

  /**
   * Snap a string: it breaks in the middle and both halves fall away,
   * spinning and fading, with a shower of sparks at the break.
   */
  snap(s, now) {
    const pts = this.stringPath(s, now, 24);
    const c = colorForMidi(s.midi);
    const m = mid(s.a, s.b);
    const halves = [pts.slice(0, 13), pts.slice(12)];
    halves.forEach((half, i) => {
      const cx = half.reduce((a, p) => a + p.x, 0) / half.length;
      const cy = half.reduce((a, p) => a + p.y, 0) / half.length;
      this.debris.push({
        pts: half.map((p) => ({ x: p.x - cx, y: p.y - cy })), x: cx, y: cy,
        vx: (i ? 1 : -1) * (40 + Math.random() * 80), vy: -60 - Math.random() * 80,
        rot: 0, vr: (i ? 1 : -1) * (1.5 + Math.random() * 2.5), t: 0, max: 1.2, color: c, width: s.width ?? 2,
      });
    });
    this.burst(m.x, m.y, normal(s.a, s.b), c, 0.9);
  }

  drawDebris(dt) {
    const { ctx } = this;
    ctx.save();
    ctx.lineCap = 'round';
    for (const d of this.debris) {
      d.t += dt;
      d.vy += 900 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.rot += d.vr * dt;
      const k = d.t / d.max;
      if (k >= 1) continue;
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);
      ctx.globalCompositeOperation = 'lighter';
      this.strokePath(d.pts, d.width * 5, rgba(d.color, 0.12 * (1 - k)));
      this.strokePath(d.pts, d.width * 1.4, rgba(d.color, 0.8 * (1 - k)));
      ctx.restore();
    }
    this.debris = this.debris.filter((d) => d.t < d.max);
    ctx.restore();
  }

  /** Rings that fill around both palms while you hold them up to clear. */
  drawClearProgress(cp) {
    const { ctx } = this;
    ctx.save();
    ctx.lineCap = 'round';
    for (const p of cp.points) {
      ctx.strokeStyle = 'rgba(255,255,255,0.15)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(p.x, p.y, 46, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,120,150,0.95)';
      ctx.beginPath(); ctx.arc(p.x, p.y, 46, -Math.PI / 2, -Math.PI / 2 + TAU * cp.k); ctx.stroke();
    }
    const m = cp.points.length === 2 ? mid(cp.points[0], cp.points[1]) : cp.points[0];
    ctx.font = `600 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('hold to clear all strings', m.x, m.y - 70);
    ctx.restore();
  }

  /** A hard strum: a brief wash of light and a wide shockwave. */
  flash(x, y, color, velocity) {
    this.flashes.push({ x, y, color, t: 0, max: 0.45, a: 0.12 + 0.1 * velocity });
    this.ripples.push({ x, y, color, t: 0, max: 0.9, r0: 20, r1: 260 + velocity * 160 });
    if (this.flashes.length > 6) this.flashes.shift();
  }

  /** Fine sparks shed by a fast-moving fingertip. */
  sparkle(x, y, color, speed) {
    const n = Math.min(3, Math.floor(speed * 1.5));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const v = 20 + Math.random() * 60;
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20, life: 0, max: 0.35 + Math.random() * 0.45, r: 0.5 + Math.random() * 1.1, color });
    }
  }

  trail(key, p, now, color) {
    let t = this.trails.get(key);
    if (!t) { t = { pts: [], color }; this.trails.set(key, t); }
    t.pts.push({ x: p.x, y: p.y, t: now });
    t.color = color;
    while (t.pts.length && now - t.pts[0].t > 340) t.pts.shift();
  }

  // ---------------------------------------------------------------- frame

  draw(scene) {
    const { ctx, w, h } = this;
    const { now, dt } = scene;
    this.theme = scene.blueprint ? 'blueprint' : 'aurora';
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    this.drawBackground(scene);
    this.drawAmbientGlow(scene);
    this.drawFlashes(dt);
    if (scene.guitar) this.drawFretboard(scene);
    this.drawStrings(scene);
    if (scene.preview) this.drawPreview(scene);
    if (scene.tabla) drawTabla(ctx, scene);
    this.drawEffects(dt);
    this.drawDebris(dt);
    this.drawHands(scene);
    if (scene.clearProgress) this.drawClearProgress(scene.clearProgress);
    if (scene.trash) this.drawTrash(scene.trash);
    this.drawScope(scene);
    if (scene.guitar) this.drawChord(scene);
    if (scene.theka) drawTicker(ctx, scene.theka, scene.stage ?? { x: 0, y: 0, w: this.w, h: this.h }, now);
    if (scene.loop) this.drawLoop(scene.loop, scene.stage);
    if (scene.framing) this.drawFraming(scene.framing);
    this.drawGrain();
    ctx.restore();
    // age trails
    for (const [k, t] of this.trails) {
      while (t.pts.length && now - t.pts[0].t > 340) t.pts.shift();
      if (!t.pts.length) this.trails.delete(k);
    }
  }

  drawBackground(scene) {
    const { ctx, w, h } = this;
    const bp = this.theme === 'blueprint';
    const st = scene.sceneStage;
    const id = bp ? 'blueprint' : st?.id ?? 'natural';
    ctx.fillStyle = bp ? '#061a33' : '#05060b';
    ctx.fillRect(0, 0, w, h);

    if (bp) {
      if (scene.video && scene.videoRect) {
        this.drawCamera(scene.video, scene.videoRect, 0.4, 'grayscale(1) contrast(1.2) brightness(0.7)');
        ctx.save();
        ctx.globalCompositeOperation = 'multiply';
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#1b4f8a');
        g.addColorStop(1, '#0b2d57');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    } else if (id === 'natural') {
      // you, as the camera sees you: full colour, a touch of warmth
      if (scene.video && scene.videoRect) {
        this.drawCamera(scene.video, scene.videoRect, 1, 'saturate(1.08) contrast(1.04)');
        ctx.save();
        ctx.globalCompositeOperation = 'soft-light';
        ctx.fillStyle = 'rgba(255,190,140,0.22)';
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      } else this.drawAurora(scene.now);
    } else {
      const info = { now: scene.now, level: scene.level ?? 0 };
      if (id === 'studio' || !st.drawBack(ctx, info)) this.drawAurora(scene.now);
      if (scene.person && scene.videoRect) this.drawCamera(scene.person, scene.videoRect, 1, null);
      else if (scene.video && scene.videoRect) {
        // no cut-out yet: light the camera image like the scene instead
        this.drawCamera(scene.video, scene.videoRect, 1, 'saturate(1.05)');
        st.drawAmbience(ctx, info);
      }
      st.drawFront(ctx, info);
    }

    if (bp) this.drawGrid();

    // floating dust
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const t = scene.now / 1000;
    for (const m of this.motes) {
      const x = ((m.x + Math.sin(t * 0.2 + m.p) * 0.01) % 1) * w;
      const y = ((m.y - t * m.s + 10) % 1) * h;
      const a = 0.08 + 0.12 * (0.5 + 0.5 * Math.sin(t * 1.3 + m.p));
      ctx.fillStyle = bp ? `rgba(160,210,255,${a})` : `rgba(255,236,210,${a})`;
      ctx.beginPath();
      ctx.arc(x, y, m.r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // vignette
    const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.78);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, bp ? 'rgba(2,10,24,0.75)' : id === 'studio' ? 'rgba(0,0,0,0.72)' : 'rgba(0,0,0,0.5)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
    if (!bp && st?.drawn) st.drawBubbles(ctx, scene.now);
  }

  drawCamera(src, r, alpha, filter) {
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha = alpha;
    if (filter && 'filter' in ctx) ctx.filter = filter;
    // mirrored, so it behaves like a mirror
    ctx.translate(r.x + r.w, r.y);
    ctx.scale(-1, 1);
    ctx.drawImage(src, 0, 0, r.w, r.h);
    ctx.restore();
    if ('filter' in ctx) ctx.filter = 'none';
  }

  drawAurora(now) {
    // slow drifting colour fields
    const { ctx, w, h } = this;
    const t = now / 1000;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const blobs = [
      [0.25 + 0.08 * Math.sin(t * 0.11), 0.3 + 0.06 * Math.cos(t * 0.13), [92, 60, 200], 0.55],
      [0.78 + 0.07 * Math.cos(t * 0.09), 0.62 + 0.08 * Math.sin(t * 0.1), [20, 120, 150], 0.5],
      [0.5 + 0.1 * Math.sin(t * 0.07 + 2), 0.95, [170, 50, 130], 0.42],
    ];
    for (const [x, y, c, a] of blobs) {
      const R = Math.max(w, h) * 0.65;
      const g = ctx.createRadialGradient(x * w, y * h, 0, x * w, y * h, R);
      g.addColorStop(0, rgba(c, 0.32 * a));
      g.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
  }

  drawFlashes(dt) {
    const { ctx, w, h } = this;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const f of this.flashes) {
      f.t += dt;
      const k = f.t / f.max;
      if (k >= 1) continue;
      const R = Math.max(w, h) * (0.5 + 0.4 * k);
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, R);
      g.addColorStop(0, rgba(f.color, f.a * (1 - k)));
      g.addColorStop(1, rgba(f.color, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    this.flashes = this.flashes.filter((f) => f.t < f.max);
    ctx.restore();
  }

  /** Looper ring, drawn into the picture so it shows up in recordings too. */
  drawLoop(loop, stage) {
    const { ctx } = this;
    const st = stage ?? { x: 0, y: 0, w: this.w, h: this.h };
    const x = st.x + st.w - 46, y = st.y + 92, r = 18;
    ctx.save();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
    const rec = loop.mode === 'rec';
    ctx.strokeStyle = rec ? 'rgba(255,90,120,0.95)' : 'rgba(120,230,200,0.95)';
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (rec) ctx.arc(x, y, r, 0, TAU);
    else ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * loop.progress);
    ctx.globalAlpha = rec ? 0.5 + 0.5 * Math.sin(loop.progress * TAU) : 1;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.font = `600 10px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText(rec ? 'REC' : 'LOOP', x, y);
    ctx.restore();
  }

  drawGrid() {
    const { ctx, w, h } = this;
    ctx.save();
    ctx.lineWidth = 1;
    for (let x = 0; x <= w; x += 24) {
      ctx.strokeStyle = x % 120 === 0 ? 'rgba(140,200,255,0.16)' : 'rgba(140,200,255,0.06)';
      ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, h); ctx.stroke();
    }
    for (let y = 0; y <= h; y += 24) {
      ctx.strokeStyle = y % 120 === 0 ? 'rgba(140,200,255,0.16)' : 'rgba(140,200,255,0.06)';
      ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(w, y + 0.5); ctx.stroke();
    }
    // title block, like an engineering drawing
    const bw = 230, bh = 58, bx = w - bw - 18, by = h - bh - 96;
    ctx.strokeStyle = 'rgba(170,215,255,0.5)';
    ctx.strokeRect(bx + 0.5, by + 0.5, bw, bh);
    ctx.beginPath(); ctx.moveTo(bx, by + 22.5); ctx.lineTo(bx + bw, by + 22.5); ctx.stroke();
    ctx.fillStyle = 'rgba(190,225,255,0.8)';
    ctx.font = `600 11px ${MONO}`;
    ctx.fillText('TENSILE · STRING SCHEDULE', bx + 10, by + 15);
    ctx.font = `400 10px ${MONO}`;
    ctx.fillText('MATERIAL  STEEL  μ = 1.1 g/m', bx + 10, by + 37);
    ctx.fillText('f = (1/2L)·√(T/μ)   SHEET 1/1', bx + 10, by + 51);
    ctx.restore();
  }

  drawAmbientGlow(scene) {
    const { ctx } = this;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of scene.strings) {
      const e = s.energy(scene.now);
      if (e < 0.02) continue;
      const m = mid(s.a, s.b);
      const R = Math.max(80, s.length * 0.7);
      const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, R);
      const c = colorForMidi(s.midi);
      g.addColorStop(0, rgba(c, 0.16 * e));
      g.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = g;
      ctx.fillRect(m.x - R, m.y - R, R * 2, R * 2);
    }
    ctx.restore();
  }

  stringPath(s, now, segments = 56) {
    const n = normal(s.a, s.b);
    const pts = [];
    // a bent string is two straight runs meeting at the finger
    let split = 0.5;
    if (s.bend) {
      const da = Math.hypot(s.bend.x - s.a.x, s.bend.y - s.a.y);
      const db = Math.hypot(s.b.x - s.bend.x, s.b.y - s.bend.y);
      split = da / (da + db || 1);
    }
    for (let i = 0; i <= segments; i++) {
      const x = i / segments;
      const d = s.displacement(x, now) * (s.bend ? 0.4 : 1);
      let bx, by;
      if (s.bend) {
        if (x <= split) { const k = x / split; bx = s.a.x + (s.bend.x - s.a.x) * k; by = s.a.y + (s.bend.y - s.a.y) * k; }
        else { const k = (x - split) / (1 - split); bx = s.bend.x + (s.b.x - s.bend.x) * k; by = s.bend.y + (s.b.y - s.bend.y) * k; }
      } else {
        bx = s.a.x + (s.b.x - s.a.x) * x;
        by = s.a.y + (s.b.y - s.a.y) * x;
      }
      pts.push({ x: bx + n.x * d, y: by + n.y * d });
    }
    return pts;
  }

  strokePath(pts, width, style) {
    const { ctx } = this;
    ctx.lineWidth = width;
    ctx.strokeStyle = style;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const xc = (pts[i].x + pts[i + 1].x) / 2;
      const yc = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
  }

  drawStrings(scene) {
    const { ctx } = this;
    const { now } = scene;
    const bp = this.theme === 'blueprint';
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const s of scene.strings) {
      const c = bp ? [170, 220, 255] : s.muted ? [120, 120, 135] : colorForMidi(s.midi);
      const e = s.muted ? 0 : s.energy(now);
      const pts = this.stringPath(s, now);
      const hot = s === scene.hoverString;
      const base = s.width ?? 2;
      const born = Math.min(1, (now - s.born) / 420); // strings "draw in" when created
      const shown = born < 1 ? pts.slice(0, Math.max(2, Math.round(pts.length * easeOut(born)))) : pts;
      ctx.globalCompositeOperation = 'lighter';
      this.strokePath(shown, base * 9 + e * 16, rgba(c, 0.035 + 0.06 * e));
      this.strokePath(shown, base * 4 + e * 6, rgba(c, 0.09 + 0.16 * e + (hot ? 0.1 : 0)));
      this.strokePath(shown, base * 1.6, rgba(c, 0.55 + 0.35 * e));
      ctx.globalCompositeOperation = 'source-over';
      this.strokePath(shown, Math.max(0.8, base * 0.55), `rgba(255,255,255,${s.muted ? 0.25 : 0.55 + 0.45 * e})`);
      if (born >= 1 && !bp) this.drawPulses(s, pts, c, now);
      this.drawAnchor(s.a, c, e, bp, s.kind === 'guitar');
      this.drawAnchor(s.b, c, e, bp, s.kind === 'guitar');
      if (bp) this.drawDimension(s, scene);
      else if (s.kind === 'guitar') this.drawNutLabel(s, c, e);
      else this.drawLabel(s, c, e, scene);
    }
    ctx.restore();
  }

  /**
   * A pluck launches two waves that run to the ends and bounce back
   * (d'Alembert's solution of the wave equation). We draw them as glints.
   */
  drawPulses(s, pts, c, now) {
    const { ctx } = this;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const ex of s.excitations) {
      const t = (now - ex.t0) / 1000;
      if (t < 0 || t > 1.4) continue;
      const travel = t * (0.9 + s.visualHz * 0.12); // string lengths per second
      const fade = Math.pow(1 - t / 1.4, 2) * Math.min(1, Math.abs(ex.amp) / 12);
      for (const dir of [-1, 1]) {
        let u = ex.u + dir * travel;
        u = Math.abs(u) % 2; // reflect off the fixed ends
        if (u > 1) u = 2 - u;
        const p = pts[Math.round(u * (pts.length - 1))];
        const r = 10 + 8 * fade;
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        g.addColorStop(0, `rgba(255,255,255,${0.85 * fade})`);
        g.addColorStop(0.35, rgba(c, 0.5 * fade));
        g.addColorStop(1, rgba(c, 0));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
  }

  drawAnchor(p, c, e, bp, small) {
    const { ctx } = this;
    const r = small ? 3 : 5.5;
    ctx.save();
    ctx.translate(p.x, p.y);
    if (bp) {
      ctx.strokeStyle = 'rgba(190,225,255,0.85)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(0, 0, 6, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(10, 0); ctx.moveTo(0, -10); ctx.lineTo(0, 10); ctx.stroke();
    } else {
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 4);
      g.addColorStop(0, rgba(c, 0.5 + e * 0.4));
      g.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, r * 4, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillRect(-r / 2, -r / 2, r, r);
    }
    ctx.restore();
  }

  drawLabel(s, c, e, scene) {
    const { ctx } = this;
    const m = mid(s.a, s.b);
    const n = normal(s.a, s.b);
    const off = 22 + e * 6;
    const side = n.y > 0 ? -1 : 1; // keep labels above the string where we can
    const x = m.x + n.x * off * side;
    const y = m.y + n.y * off * side;
    ctx.save();
    ctx.globalAlpha = 0.5 + 0.5 * e;
    ctx.font = `600 ${13 + Math.round(e * 5)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = rgba(c, 1);
    ctx.fillText(noteName(s.midi), x, y);
    if (s.bend && s.bendFactor > 1.003) {
      ctx.font = `500 11px ${MONO}`;
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillText(`+${(1200 * Math.log2(s.bendFactor)).toFixed(0)} cents`, x, y + 16);
    }
    if (scene.showHz) {
      ctx.font = `400 10px ${MONO}`;
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillText(`${s.freq.toFixed(1)} Hz`, x, y + 15);
    }
    ctx.restore();
  }

  drawNutLabel(s, c, e) {
    const { ctx } = this;
    ctx.save();
    ctx.font = `600 13px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = 0.55 + 0.45 * e;
    ctx.fillStyle = rgba(c, 1);
    ctx.fillText(s.muted ? '×' : noteName(s.midi), s.a.x - 16, s.a.y);
    ctx.restore();
  }

  drawDimension(s, scene) {
    const { ctx } = this;
    const n = normal(s.a, s.b);
    const side = n.y > 0 ? -1 : 1;
    const off = 30;
    const a = { x: s.a.x + n.x * off * side, y: s.a.y + n.y * off * side };
    const b = { x: s.b.x + n.x * off * side, y: s.b.y + n.y * off * side };
    ctx.save();
    ctx.strokeStyle = 'rgba(190,225,255,0.7)';
    ctx.fillStyle = 'rgba(190,225,255,0.9)';
    ctx.lineWidth = 1;
    // extension lines
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(s.a.x + n.x * 6 * side, s.a.y + n.y * 6 * side); ctx.lineTo(a.x + n.x * 6 * side, a.y + n.y * 6 * side);
    ctx.moveTo(s.b.x + n.x * 6 * side, s.b.y + n.y * 6 * side); ctx.lineTo(b.x + n.x * 6 * side, b.y + n.y * 6 * side);
    ctx.stroke();
    ctx.setLineDash([]);
    // dimension line with arrowheads
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    for (const [p, dir] of [[a, 0], [b, Math.PI]]) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(ang + dir);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(9, -3); ctx.lineTo(9, 3); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    const cm = s.length * (scene.cmPerPx || 0.05);
    const T = tensionNewtons(cm / 100, s.freq);
    const m = mid(a, b);
    let rot = ang;
    if (rot > Math.PI / 2) rot -= Math.PI;
    if (rot < -Math.PI / 2) rot += Math.PI;
    ctx.translate(m.x, m.y);
    ctx.rotate(rot);
    ctx.font = `500 11px ${MONO}`;
    ctx.textAlign = 'center';
    const label = `L ${cm.toFixed(1)} cm · ${noteName(s.midi)} ${s.freq.toFixed(1)} Hz · T ${T.toFixed(0)} N`;
    const tw = ctx.measureText(label).width + 12;
    ctx.fillStyle = 'rgba(6,26,51,0.92)';
    ctx.fillRect(-tw / 2, -9, tw, 16);
    ctx.fillStyle = 'rgba(205,232,255,0.95)';
    ctx.fillText(label, 0, 3);
    ctx.restore();
  }

  drawPreview(scene) {
    const { ctx } = this;
    const p = scene.preview;
    const c = colorForMidi(p.midi);
    const t = scene.now / 1000;
    const n = normal(p.a, p.b);
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const x = i / 40;
      const wob = Math.sin(x * Math.PI) * Math.sin(t * 40 + x * 9) * 1.4; // pulled taut, humming
      pts.push({ x: p.a.x + (p.b.x - p.a.x) * x + n.x * wob, y: p.a.y + (p.b.y - p.a.y) * x + n.y * wob });
    }
    ctx.save();
    ctx.lineCap = 'round';
    ctx.globalCompositeOperation = 'lighter';
    this.strokePath(pts, 14, rgba(c, 0.06));
    this.strokePath(pts, 5, rgba(c, 0.22));
    ctx.globalCompositeOperation = 'source-over';
    ctx.setLineDash([2, 7]);
    this.strokePath(pts, 1.6, 'rgba(255,255,255,0.85)');
    ctx.setLineDash([]);
    const m = mid(p.a, p.b);
    ctx.font = `700 30px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = rgba(c, 1);
    ctx.fillText(noteName(p.midi), m.x, m.y - 44);
    ctx.font = `500 11px ${MONO}`;
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillText(`${p.freq.toFixed(1)} Hz · let go to fix it in the air`, m.x, m.y - 20);
    ctx.restore();
  }

  drawEffects(dt) {
    const { ctx } = this;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const r of this.ripples) {
      r.t += dt;
      const k = r.t / r.max;
      if (k >= 1) continue;
      const rad = r.r0 + (r.r1 - r.r0) * easeOut(k);
      ctx.strokeStyle = rgba(r.color, 0.42 * (1 - k) * (1 - k));
      ctx.lineWidth = 1.6 * (1 - k) + 0.4;
      ctx.beginPath(); ctx.arc(r.x, r.y, rad, 0, TAU); ctx.stroke();
    }
    this.ripples = this.ripples.filter((r) => r.t < r.max);
    for (const p of this.particles) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.93;
      p.vy = p.vy * 0.93 + 30 * dt;
      const k = p.life / p.max;
      if (k >= 1) continue;
      ctx.fillStyle = rgba(p.color, 0.9 * (1 - k));
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 - k * 0.5), 0, TAU); ctx.fill();
    }
    this.particles = this.particles.filter((p) => p.life < p.max);
    ctx.restore();
  }

  drawHands(scene) {
    const { ctx } = this;
    ctx.save();
    ctx.lineCap = 'round';
    // fingertip light trails
    ctx.globalCompositeOperation = 'lighter';
    for (const t of this.trails.values()) {
      const pts = t.pts;
      for (let i = 1; i < pts.length; i++) {
        const k = i / pts.length;
        ctx.strokeStyle = rgba(t.color, 0.45 * k);
        ctx.lineWidth = 0.5 + 4.5 * k;
        ctx.beginPath(); ctx.moveTo(pts[i - 1].x, pts[i - 1].y); ctx.lineTo(pts[i].x, pts[i].y); ctx.stroke();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    for (const hand of scene.hands || []) {
      const lm = hand.landmarks;
      const c = HAND_COLORS[hand.colorIndex ?? 0];
      // a soft aura around the palm, so the hand reads as "live"
      const pc = lm[9];
      const pr = Math.hypot(lm[0].x - lm[9].x, lm[0].y - lm[9].y) * 1.5;
      ctx.globalCompositeOperation = 'lighter';
      const ag = ctx.createRadialGradient(pc.x, pc.y, 0, pc.x, pc.y, pr);
      ag.addColorStop(0, rgba(c, 0.14));
      ag.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = ag;
      ctx.beginPath(); ctx.arc(pc.x, pc.y, pr, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (const [i, j] of HAND_BONES) { ctx.moveTo(lm[i].x, lm[i].y); ctx.lineTo(lm[j].x, lm[j].y); }
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      for (let i = 0; i < 21; i++) {
        if (i % 4 === 0 && i > 0) continue;
        ctx.beginPath(); ctx.arc(lm[i].x, lm[i].y, 1.6, 0, TAU); ctx.fill();
      }
      ctx.globalCompositeOperation = 'lighter';
      for (const i of [4, 8, 12, 16, 20]) {
        if (hand.pinch?.pinching && (i === 4 || i === 8)) continue;
        const g = ctx.createRadialGradient(lm[i].x, lm[i].y, 0, lm[i].x, lm[i].y, 14);
        g.addColorStop(0, rgba(c, 0.9));
        g.addColorStop(0.3, rgba(c, 0.35));
        g.addColorStop(1, rgba(c, 0));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(lm[i].x, lm[i].y, 14, 0, TAU); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      if (hand.pinch) this.drawPinch(hand, c, scene.now);
    }
    ctx.restore();
  }

  drawPinch(hand, c, now) {
    const { ctx } = this;
    const p = hand.pinch;
    // ring that closes as the fingers come together
    const close = Math.max(0, Math.min(1, (0.75 - p.ratio) / 0.45));
    const r = 22 - close * 8;
    ctx.save();
    ctx.translate(p.point.x, p.point.y);
    ctx.strokeStyle = rgba(c, 0.25 + close * 0.6);
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + TAU * close); ctx.stroke();
    if (p.pinching) {
      ctx.globalCompositeOperation = 'lighter';
      const pulse = 0.5 + 0.5 * Math.sin(now / 90);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 26);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.25, rgba(c, 0.7));
      g.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, 18 + pulse * 6, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  drawTrash(trash) {
    const { ctx } = this;
    ctx.save();
    const hot = trash.hot;
    ctx.translate(trash.x, trash.y);
    ctx.fillStyle = hot ? 'rgba(255,80,110,0.28)' : 'rgba(255,255,255,0.06)';
    ctx.strokeStyle = hot ? 'rgba(255,120,140,0.9)' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, 0, trash.r, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.font = `600 12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = hot ? '#fff' : 'rgba(255,255,255,0.6)';
    ctx.fillText(hot ? 'let go' : 'remove', 0, 0);
    ctx.restore();
  }

  drawScope(scene) {
    const wave = scene.waveform;
    if (!wave) return;
    const { ctx, w, h } = this;
    const y0 = h - 46;
    const amp = 34;
    const n = 256;
    // find a rising zero crossing so the trace stands still
    let start = 0;
    for (let i = 1; i < wave.length - n; i++) if (wave[i - 1] < 0 && wave[i] >= 0) { start = i; break; }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(255,180,90,0)');
    g.addColorStop(0.2, 'rgba(255,150,120,0.6)');
    g.addColorStop(0.5, 'rgba(200,120,255,0.7)');
    g.addColorStop(0.8, 'rgba(90,200,255,0.6)');
    g.addColorStop(1, 'rgba(90,200,255,0)');
    for (const [lw, a] of [[6, 0.18], [1.4, 0.9]]) {
      ctx.globalAlpha = a * (0.35 + Math.min(1, (scene.level || 0) * 1.5));
      ctx.strokeStyle = g;
      ctx.lineWidth = lw;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const x = (i / (n - 1)) * w;
        const y = y0 - Math.max(-1, Math.min(1, wave[start + i] * 2.2)) * amp;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  drawFretboard(scene) {
    const { ctx } = this;
    const s = scene.strings.filter((x) => x.kind === 'guitar');
    if (s.length < 6) return;
    const top = s[0], bottom = s[5];
    const x0 = Math.min(top.a.x, bottom.a.x) - 6, x1 = Math.max(top.b.x, bottom.b.x) + 6;
    const y0 = Math.min(top.a.y, top.b.y) - 26, y1 = Math.max(bottom.a.y, bottom.b.y) + 26;
    ctx.save();
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, 'rgba(255,255,255,0.03)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.07)');
    g.addColorStop(1, 'rgba(255,255,255,0.03)');
    ctx.fillStyle = g;
    roundRect(ctx, x0, y0, x1 - x0, y1 - y0, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.stroke();
    // a soundhole-like ring behind the strum zone
    const cx = x0 + (x1 - x0) * 0.72, cy = (y0 + y1) / 2, R = (y1 - y0) * 0.55;
    const rg = ctx.createRadialGradient(cx, cy, R * 0.6, cx, cy, R);
    rg.addColorStop(0, 'rgba(0,0,0,0)');
    rg.addColorStop(0.85, 'rgba(255,220,170,0.07)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
    ctx.restore();
  }

  drawChord(scene) {
    const { ctx, w } = this;
    const name = scene.chord;
    const x = 34, y = 92;
    ctx.save();
    ctx.font = `700 64px ${FONT}`;
    ctx.textBaseline = 'alphabetic';
    const grad = ctx.createLinearGradient(x, y - 50, x + 140, y + 10);
    grad.addColorStop(0, '#ffd28a');
    grad.addColorStop(1, '#ff7ab0');
    ctx.fillStyle = name ? grad : 'rgba(255,255,255,0.35)';
    ctx.fillText(name ?? 'mute', x, y + 8);
    if (name && scene.chordFrets) {
      // mini chord box
      const bx = x + 4, by = y + 32, cw = 13, ch = 15;
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(bx + i * cw, by); ctx.lineTo(bx + i * cw, by + ch * 4); ctx.stroke(); }
      for (let j = 0; j <= 4; j++) { ctx.beginPath(); ctx.moveTo(bx, by + j * ch); ctx.lineTo(bx + cw * 5, by + j * ch); ctx.stroke(); }
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + cw * 5, by); ctx.stroke();
      scene.chordFrets.forEach((f, i) => {
        const sx = bx + i * cw;
        ctx.fillStyle = '#ffe2b0';
        if (f < 0) { ctx.font = `500 10px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('×', sx, by - 5); }
        else if (f === 0) { ctx.strokeStyle = '#ffe2b0'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(sx, by - 7, 3, 0, TAU); ctx.stroke(); }
        else { ctx.beginPath(); ctx.arc(sx, by + (f - 0.5) * ch, 4.2, 0, TAU); ctx.fill(); }
      });
    }
    ctx.textAlign = 'left';
    ctx.font = `500 12px ${FONT}`;
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillText('fingers up on your chord hand', x, y + 124);
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fillText('1 G · 2 C · 3 D · 4 Em · 5 Am', x, y + 142);
    ctx.fillText('fist mutes', x, y + 160);
    void w;
    ctx.restore();
  }

  /** Dim everything outside the 9:16 frame so you know what the clip will show. */
  drawFraming(f) {
    const { ctx, w, h } = this;
    ctx.save();
    ctx.fillStyle = 'rgba(3,4,8,0.62)';
    ctx.fillRect(0, 0, f.x, h);
    ctx.fillRect(f.x + f.w, 0, w - f.x - f.w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.setLineDash([6, 6]);
    ctx.strokeRect(f.x + 0.5, f.y + 0.5, f.w - 1, f.h - 1);
    ctx.setLineDash([]);
    ctx.font = `500 11px ${MONO}`;
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillText('9:16 · LinkedIn · Reels', f.x + 12, f.y + f.h - 14);
    ctx.restore();
  }

  drawGrain() {
    const { ctx, w, h } = this;
    if (!this.grain) {
      const size = 160;
      const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(size, size) : Object.assign(document.createElement('canvas'), { width: size, height: size });
      const g = c.getContext('2d');
      const img = g.createImageData(size, size);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.random() * 255;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        img.data[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      this.grain = ctx.createPattern(c, 'repeat');
    }
    ctx.save();
    ctx.globalAlpha = 0.045;
    ctx.globalCompositeOperation = 'overlay';
    ctx.fillStyle = this.grain;
    ctx.translate((Math.random() * 160) | 0, (Math.random() * 160) | 0);
    ctx.fillRect(-160, -160, w + 320, h + 320);
    ctx.restore();
  }
}

export const HAND_BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

function easeOut(t) {
  return 1 - Math.pow(1 - t, 3);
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

export { HAND_COLORS };
