// Tensile: wires camera, gestures, strings, sound and pictures together.

import { AudioEngine } from './audio/engine.js';
import { Renderer } from './render/renderer.js';
import { AirString, PluckDetector, guitarLayout } from './strings.js';
import { HandTracker } from './tracking/handTracker.js';
import { PinchDetector, countFingers, Stable, TIPS } from './tracking/gestures.js';
import { dist, mid, normal, pointToSegment } from './geometry.js';
import {
  SCALES, SCALE_ORDER, pitchForLength, colorForMidi, chordMidis, midiToFreq,
  CHORDS, FINGER_CHORDS, STANDARD_TUNING, noteName,
} from './music.js';
import { Recorder, download } from './recorder.js';
import { encodeShare, decodeShare } from './share.js';
import { Looper } from './looper.js';
import { tablaLayout, StrikeDetector, combinedBol, headPoint, hitPoint, BOLS, TEENTAAL, BOL_PARTS } from './tabla.js';
import { ThekaPlayer } from './audio/drums.js';
import { DAYAN_COLOR, BAYAN_COLOR } from './render/tablaView.js';
import { SceneStage, SCENE_LIST } from './render/scenes.js';
import { PersonSegmenter } from './tracking/segmenter.js';

const $ = (id) => document.getElementById(id);
const canvas = $('stage');
const renderer = new Renderer(canvas);
const audio = new AudioEngine();
const tracker = new HandTracker();
const plucks = new PluckDetector();
const looper = new Looper();
const strikes = new StrikeDetector();
const place = new SceneStage(); // the scene you play in, and the crowd
const segmenter = new PersonSegmenter();
const tabla = { drums: null, hits: [], popups: [], last: { dayan: null, bayan: null }, meend: null, showZones: true };
let theka = null; // ThekaPlayer, made once audio is running
let thekaView = null; // { beat, at, bpm } for the ticker

const state = {
  mode: 'free', // 'free' | 'guitar'
  scale: 'hirajoshi',
  voice: 'guitar',
  blueprint: false,
  input: null, // 'camera' | 'pointer'
  strings: [],
  guitar: [],
  chord: 'G',
  format: 'landscape',
  hands: [],
  w: 0, h: 0, dpr: 1,
  stage: null, // where the instrument lives (narrower when framing a 9:16 clip)
  cmPerPx: 0.05,
  scene: 'chaupal',
};

// per-hand gesture memory, keyed by tracker slot id
const pinchers = new Map();
const tips = new Map(); // pointer key -> { p, t }
const grabs = new Map(); // hand id -> { string, end }
const bends = new Map(); // hand id -> { string } while a string is pulled sideways
let creating = null; // { since, a, b, midi, freq, lastMidi }
const chordStable = new Stable(130, 'G');
const recorder = new Recorder(canvas, null);
let last = performance.now();
let fps = 60;

// ---------------------------------------------------------------- layout

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (state.w) {
    // keep free strings where they were, relative to the screen
    const sx = w / state.w, sy = h / state.h;
    for (const s of state.strings) {
      s.a.x *= sx; s.b.x *= sx; s.a.y *= sy; s.b.y *= sy;
    }
  }
  state.w = w; state.h = h; state.dpr = dpr;
  renderer.resize(w, h, dpr);
  place.resize(w, h);
  updateStage();
}

function updateStage() {
  const { w, h } = state;
  if (state.format === 'vertical' && w > h) {
    const sw = Math.round(h * 9 / 16);
    state.stage = { x: Math.round((w - sw) / 2), y: 0, w: sw, h };
  } else if (state.format === 'landscape' && h > w) {
    const sh = Math.round(w * 9 / 16);
    state.stage = { x: 0, y: Math.round((h - sh) / 2), w, h: sh };
  } else {
    state.stage = { x: 0, y: 0, w, h };
  }
  buildGuitar();
  tabla.drums = tablaLayout(state.stage);
}

function lengthRange() {
  const d = Math.hypot(state.stage.w, state.stage.h);
  return [d * 0.05, d * 0.75];
}

function pitchFor(len) {
  return pitchForLength(len, { scale: state.scale, range: lengthRange() });
}

function buildGuitar() {
  const { x, y, w, h } = state.stage;
  const old = new Map(state.guitar.map((s, i) => [i, s]));
  state.guitar = guitarLayout(w, h).map((g, i) => {
    const a = { x: g.a.x + x, y: g.a.y + y };
    const b = { x: g.b.x + x, y: g.b.y + y };
    const prev = old.get(i);
    if (prev) { prev.a = a; prev.b = b; return prev; }
    const s = new AirString(a, b, { midi: STANDARD_TUNING[i], freq: midiToFreq(STANDARD_TUNING[i]) }, { kind: 'guitar', width: g.width });
    s.id = `g${i}`;
    return s;
  });
  applyChord(state.chord, false);
}

function applyChord(name, sound = true) {
  state.chord = name;
  const midis = chordMidis(name);
  state.guitar.forEach((s, i) => {
    const m = midis[i];
    if (m === null) {
      s.muted = true;
      if (sound) { audio.damp(s.id, 80); s.mute(performance.now()); }
    } else {
      s.muted = false;
      s.setPitch({ midi: m, freq: midiToFreq(m) });
      if (sound) audio.tune(s.id, s.freq);
    }
  });
  if (name === null && sound) audio.dampAll(70);
}

const activeStrings = () => (state.mode === 'guitar' ? state.guitar : state.mode === 'tabla' ? [] : state.strings);

// ---------------------------------------------------------------- sound + light

function play(s, u, velocity, delay = 0, dir = 1, point = null, fromLoop = false) {
  const now = performance.now();
  if (!fromLoop) looper.record({ id: s.id, u, velocity, dir }, now + delay * 1000);
  const pos = Math.min(0.5, Math.max(0.06, u < 0.5 ? u : 1 - u));
  const m = mid(s.a, s.b);
  const pan = ((m.x / state.w) * 2 - 1) * 0.8;
  audio.pluck(s.id, s.freq, { velocity, position: pos, pan, delay });
  place.hit(velocity, now);
  s.pluck(u, velocity, now + delay * 1000, dir);
  const p = point ?? { x: s.a.x + (s.b.x - s.a.x) * u, y: s.a.y + (s.b.y - s.a.y) * u };
  setTimeout(() => {
    renderer.burst(p.x, p.y, normal(s.a, s.b), colorForMidi(s.midi), velocity);
    if (velocity > 0.86) renderer.flash(p.x, p.y, colorForMidi(s.midi), velocity); // a hard strum lights the room
  }, delay * 1000);
}

function playLoop(now) {
  for (const e of looper.due(now)) {
    if (e.kind === 'tabla') { strike(e.drum, e.bol, e.velocity, e.p, true); continue; }
    const s = activeStrings().find((x) => x.id === e.id);
    if (s && !s.muted) play(s, e.u, e.velocity, 0, e.dir, null, true);
  }
}

function pressLoop() {
  const mode = looper.press(performance.now());
  const b = $('loopBtn');
  b.classList.toggle('rec', mode === 'rec');
  b.classList.toggle('play', mode === 'play');
  $('loopLabel').textContent = mode === 'rec' ? 'Recording' : mode === 'play' ? 'Looping' : 'Loop';
  toast(mode === 'rec' ? 'Looper recording: play a phrase, then press Loop again'
    : mode === 'play' ? 'Looping. Play over it, everything you add is layered'
    : 'Loop cleared');
}

// ---------------------------------------------------------------- tabla

/** Sound and show one stroke on one drum. */
function defaultSpot(drumName, bol) {
  const d = tabla.drums[drumName];
  const off = drumName === 'dayan' ? ({ na: 0.84, tin: 0.55 }[bol] ?? 0) : 0;
  return { x: d.x + d.rx * off, y: d.y };
}

function strike(drumName, bol, velocity, p = null, fromLoop = false, quiet = false) {
  const now = performance.now();
  const drum = tabla.drums[drumName];
  const at = p ?? defaultSpot(drumName, bol);
  if (!fromLoop) looper.record({ kind: 'tabla', drum: drumName, bol, velocity, p: at }, now);
  const pan = ((drum.x / state.w) * 2 - 1) * 0.7;
  place.hit(velocity, now);
  if (drumName === 'dayan') audio.tabla?.dayan(bol, velocity, audio.ctx.currentTime, pan);
  else audio.tabla?.bayan(bol, velocity, audio.ctx.currentTime, pan);
  showStrike(drumName, bol, velocity, at, quiet);
}

function showStrike(drumName, bol, velocity, at, quiet = false) {
  const now = performance.now();
  at = at ?? defaultSpot(drumName, bol);
  const color = drumName === 'dayan' ? DAYAN_COLOR : BAYAN_COLOR;
  tabla.hits.push({ drum: drumName, bol, velocity, p: at, t0: now });
  if (tabla.hits.length > 24) tabla.hits.shift();
  if (state.mode === 'tabla') {
    renderer.burst(at.x, at.y, { x: 0, y: -1 }, color, velocity * 0.8);
    if (velocity > 0.9) renderer.flash(at.x, at.y, color, velocity);
  }
  if (quiet) return;
  // Na + Ge within a moment of each other is heard as one bol: Dha
  const other = tabla.last[drumName === 'dayan' ? 'bayan' : 'dayan'];
  tabla.last[drumName] = { bol, t: now };
  const combo = other && now - other.t < 70
    ? combinedBol(drumName === 'dayan' ? bol : other.bol, drumName === 'bayan' ? bol : other.bol)
    : null;
  if (combo && tabla.popups.length) {
    const p = tabla.popups[tabla.popups.length - 1];
    Object.assign(p, { text: BOLS[combo].label, deva: BOLS[combo].deva, x: (tabla.drums.bayan.x + tabla.drums.dayan.x) / 2, color: [255, 160, 200] });
  } else {
    const d = tabla.drums[drumName];
    tabla.popups.push({ text: BOLS[bol].label, deva: BOLS[bol].deva, x: d.x, y: d.y - d.ry - 20, t0: now, color });
    if (tabla.popups.length > 10) tabla.popups.shift();
  }
}

function playBol(name, velocity = 0.8) {
  const [d, b] = BOL_PARTS[name] ?? [];
  if (b) strike('bayan', b, velocity);
  if (d) strike('dayan', d, velocity);
}

function toggleTheka() {
  if (!audio.ready) return;
  if (!theka) {
    theka = new ThekaPlayer(audio.tabla, TEENTAAL, (i, bol, accent) => {
      thekaView = { beat: i, at: performance.now(), bpm: theka.bpm };
      const [d, b] = BOL_PARTS[bol];
      if (b) showStrike('bayan', b, accent * 0.8, null, true);
      if (d) showStrike('dayan', d, accent * 0.8, null, true);
    });
  }
  if (theka.playing) { theka.stop(); thekaView = null; $('thekaBtn').setAttribute('aria-pressed', 'false'); toast('Theka stopped'); }
  else { theka.start(); $('thekaBtn').setAttribute('aria-pressed', 'true'); toast(`Teentaal theka at ${theka.bpm} BPM · [ and ] change the tempo`); }
}

function tablaGestures(hands, pointers, now) {
  const hits = strikes.detect(pointers, tabla.drums, now, Math.hypot(state.w, state.h));
  for (const h of hits) {
    strike(h.drum, h.bol, h.velocity, h.p);
    if (h.bol === 'ge') tabla.meend = { group: h.group, x0: h.p.x, until: now + 1500 };
  }
  // meend: after a Ge, slide the same hand across the bayan to bend it up
  const m = tabla.meend;
  if (m && now < m.until) {
    const hand = hands.find((x) => x.id === m.group);
    const tip = hand?.landmarks[8];
    if (tip && hitPoint(tabla.drums.bayan, tip)) {
      const k = Math.max(0, Math.min(1, (tip.x - m.x0) / (tabla.drums.bayan.rx * 0.8)));
      audio.tabla?.meend(1 + 0.45 * k);
    }
  }
}

function setVoice(name) {
  state.voice = name;
  $('voice').value = name;
  audio.setVoice(name);
  strumAll();
}

function handleHits(hits) {
  for (const h of hits) {
    const s = h.string;
    const p = { x: s.a.x + (s.b.x - s.a.x) * h.u, y: s.a.y + (s.b.y - s.a.y) * h.u };
    play(s, h.u, h.velocity, h.delay, h.dir, p);
  }
}

function addString(a, b, { silent = false } = {}) {
  const p = pitchFor(dist(a, b));
  const s = new AirString(a, b, p);
  state.strings.push(s);
  if (!silent) setTimeout(() => play(s, 0.5, 0.42), 120); // it sings as it settles
  return s;
}

function removeString(s) {
  state.strings = state.strings.filter((x) => x !== s);
  audio.remove(s.id);
}

function retune(s) {
  const p = pitchFor(s.length);
  if (p.midi !== s.midi || state.scale === 'fretless') {
    const changed = Math.round(p.midi) !== Math.round(s.midi);
    s.setPitch(p);
    audio.tune(s.id, s.freq);
    if (changed) play(s, 0.5, 0.16);
  }
}

function retuneAll() {
  for (const s of state.strings) {
    const p = pitchFor(s.length);
    s.setPitch(p);
    audio.tune(s.id, s.freq);
  }
}

// ---------------------------------------------------------------- camera input

function toScreenFactory() {
  const { w: vw, h: vh } = tracker.size;
  const scale = Math.max(state.w / vw, state.h / vh);
  const dw = vw * scale, dh = vh * scale;
  const ox = (state.w - dw) / 2, oy = (state.h - dh) / 2;
  state.videoRect = { x: ox, y: oy, w: dw, h: dh };
  // mirrored: the screen behaves like a mirror
  return (p) => ({ x: ox + (1 - p.x) * dw, y: oy + p.y * dh });
}

function updateScale(hands) {
  // real-world size of a pixel, from the hand: MediaPipe's world landmarks are in metres
  for (const h of hands) {
    if (!h.world) continue;
    const wm = Math.hypot(h.world[0].x - h.world[9].x, h.world[0].y - h.world[9].y, h.world[0].z - h.world[9].z);
    const px = dist(h.landmarks[0], h.landmarks[9]);
    if (px > 20 && wm > 0.04) {
      const cmPerPx = (wm * 100) / px;
      state.cmPerPx = state.cmPerPx * 0.9 + cmPerPx * 0.1;
    }
  }
}

function processHands(hands, now) {
  // left-most hand on screen is "hand 0" (warm), the other "hand 1" (cool)
  hands.sort((a, b) => a.wrist.x - b.wrist.x);
  hands.forEach((h, i) => { h.colorIndex = hands.length === 1 ? (h.wrist.x < state.w / 2 ? 0 : 1) : i; });
  updateScale(hands);

  for (const h of hands) {
    if (!pinchers.has(h.id)) pinchers.set(h.id, new PinchDetector());
    const was = pinchers.get(h.id).pinching;
    h.pinch = pinchers.get(h.id).update(h.landmarks);
    h.pinchStarted = h.pinch.pinching && !was;
    h.pinchEnded = !h.pinch.pinching && was;
  }
  for (const id of pinchers.keys()) if (!hands.some((h) => h.id === id)) { pinchers.delete(id); grabs.delete(id); endBend(id); }

  if (state.mode === 'free') { freeGestures(hands, now); clearGesture(hands, now); }
  else if (state.mode === 'guitar') guitarGestures(hands, now);

  // fingertips -> plucks
  const pointers = [];
  for (const h of hands) {
    if (state.mode === 'guitar' && h.role === 'chord') continue;
    const tabla = state.mode === 'tabla';
    // on the tabla, index, middle and ring fingers strike, and the palm marks flat-hand slaps
    const keys = tabla ? [8, 12, 16, 9] : TIPS;
    const flat = tabla && !h.pinch.pinching && countFingers(h.landmarks) >= 4;
    for (const t of keys) {
      if (!tabla && h.pinch.pinching && (t === 4 || t === 8)) continue;
      if (!tabla && (grabs.has(h.id) || bends.has(h.id))) continue;
      const key = `${h.id}:${t}`;
      const p = h.landmarks[t];
      const prev = tips.get(key);
      if (prev) pointers.push({ key, group: h.id, palm: t === 9, flat, prev: prev.p, curr: p, dt: (now - prev.t) / 1000 });
      tips.set(key, { p: { x: p.x, y: p.y }, t: now });
      if (t === 9) continue;
      const tc = h.colorIndex ? [120, 210, 255] : [255, 190, 110];
      renderer.trail(key, p, now, tc);
      if (prev && t !== 4) {
        const sp = dist(prev.p, p) / Math.max(1e-3, (now - prev.t) / 1000) / Math.hypot(state.w, state.h);
        if (sp > 0.8) renderer.sparkle(p.x, p.y, tc, sp);
      }
    }
  }
  // forget fingertips of hands that have left the picture
  for (const key of tips.keys()) {
    const hid = key.split(':')[0];
    if (key.includes(':') && !hands.some((h) => h.id === hid)) tips.delete(key);
  }
  if (creating?.source === 'hands') return; // no accidental plucks while pulling a new string
  const diag = Math.hypot(state.w, state.h);
  if (state.mode === 'tabla') tablaGestures(hands, pointers, now);
  else handleHits(plucks.detect(pointers, activeStrings(), now, diag));
}

function nearestEnd(p, radius) {
  let best = null;
  for (const s of state.strings) {
    for (const end of ['a', 'b']) {
      const d = dist(p, s[end]);
      if (d < radius && (!best || d < best.d)) best = { s, end, d };
    }
  }
  return best;
}

function nearestBody(p, radius) {
  let best = null;
  for (const s of activeStrings()) {
    const r = pointToSegment(p, s.a, s.b);
    if (r.d < radius && r.u > 0.12 && r.u < 0.88 && (!best || r.d < best.d)) best = { s, d: r.d, u: r.u };
  }
  return best;
}

/**
 * Pinch a string in the middle and pull it sideways: it sounds, and the pitch
 * rises as you stretch it, like bending a guitar string. Stretching raises
 * the tension and f grows with √T (Mersenne again); we cap it at a fourth.
 */
function startBend(id, s, p) {
  bends.set(id, { string: s });
  s.bend = { ...p };
  s.bendFactor = 1;
  play(s, pointToSegment(p, s.a, s.b).u, 0.62);
}

function bendFactor(s) {
  if (!s.bend) return 1;
  const L0 = dist(s.a, s.b);
  const L1 = dist(s.a, s.bend) + dist(s.bend, s.b);
  return Math.min(1.335, Math.sqrt(1 + 9 * Math.max(0, L1 / L0 - 1)));
}

function updateBend(id, p) {
  const b = bends.get(id);
  if (!b) return;
  const s = b.string;
  s.bend = { ...p };
  const f = bendFactor(s);
  if (Math.abs(1200 * Math.log2(f / s.bendFactor)) > 0.5) {
    s.bendFactor = f;
    audio.tune(s.id, s.freq * f);
  }
}

function endBend(id) {
  const b = bends.get(id);
  if (!b) return;
  const s = b.string;
  bends.delete(id);
  s.bend = null;
  s.bendFactor = 1;
  audio.tune(s.id, s.freq); // the string springs back to pitch
}

function trashZone() {
  const { x, y, w, h } = state.stage;
  return { x: x + w - 70, y: y + h - 150, r: 42 };
}

function freeGestures(hands, now) {
  // grab an existing end with a single pinch
  for (const h of hands) {
    if (h.pinchStarted && !creating) {
      const hit = nearestEnd(h.pinch.point, 40);
      if (hit) grabs.set(h.id, { string: hit.s, end: hit.end });
      else {
        const body = nearestBody(h.pinch.point, 28);
        if (body) startBend(h.id, body.s, h.pinch.point);
      }
    }
    if (bends.has(h.id)) {
      if (h.pinch.pinching) updateBend(h.id, h.pinch.point);
      else endBend(h.id);
    }
    const g = grabs.get(h.id);
    if (g) {
      if (h.pinch.pinching) {
        g.string[g.end] = { ...h.pinch.point };
        retune(g.string);
      } else {
        const t = trashZone();
        if (dist(g.string[g.end], t) < t.r) removeString(g.string);
        grabs.delete(h.id);
      }
    }
  }

  // both hands pinching (and neither holding an end) -> pull a new string
  const free = hands.filter((h) => h.pinch.pinching && !grabs.has(h.id) && !bends.has(h.id));
  if (free.length >= 2) {
    const [l, r] = free;
    const a = { ...l.pinch.point }, b = { ...r.pinch.point };
    const len = dist(a, b);
    const p = pitchFor(len);
    if (!creating || creating.source !== 'hands') creating = { since: now, lastMidi: null, source: 'hands' };
    Object.assign(creating, { a, b, ...p });
    if (now - creating.since > 90 && creating.lastMidi !== Math.round(p.midi)) {
      // a soft tick at each new note while you stretch it
      creating.lastMidi = Math.round(p.midi);
      audio.pluck('preview', p.freq, { velocity: 0.12, position: 0.3, pan: ((mid(a, b).x / state.w) * 2 - 1) * 0.6 });
    }
  } else if (creating?.source === 'hands') {
    if (now - creating.since > 90 && dist(creating.a, creating.b) >= lengthRange()[0]) {
      addString(creating.a, creating.b);
      audio.damp('preview', 40);
    }
    creating = null;
  }
}

function guitarGestures(hands, now) {
  let chordHand = null;
  if (hands.length >= 2) chordHand = hands[0];
  else if (hands.length === 1 && hands[0].wrist.x < state.stage.x + state.stage.w * 0.3) chordHand = hands[0];
  // (no camera bends here: people often air-strum holding an imaginary pick,
  // which looks exactly like a pinch)
  for (const h of hands) h.role = h === chordHand ? 'chord' : 'strum';
  if (chordHand) {
    const n = countFingers(chordHand.landmarks);
    const name = FINGER_CHORDS[n] ?? null;
    const stable = chordStable.update(name, now);
    if (stable !== state.chord) applyChord(stable);
  }
}

// ---------------------------------------------------------------- pointer input (mouse / touch)

const pointerState = new Map(); // pointerId -> { start, p, t, mode, holdTimer }

canvas.addEventListener('pointerdown', (e) => {
  if (!state.input) return;
  canvas.setPointerCapture(e.pointerId);
  const p = { x: e.clientX, y: e.clientY };
  const st = { start: p, p, t: performance.now(), mode: 'pending', type: e.pointerType };
  if (state.mode === 'free') {
    const hit = nearestEnd(p, e.pointerType === 'mouse' ? 18 : 30);
    const body = hit ? null : nearestBody(p, e.pointerType === 'mouse' ? 10 : 22);
    if (hit) { st.mode = 'grab'; st.grab = hit; }
    else if (body) { st.mode = 'bend'; startBend(`ptr${e.pointerId}`, body.s, p); }
    else if (e.pointerType === 'mouse') st.mode = 'create';
    else st.holdTimer = setTimeout(() => { if (st.mode === 'pending') st.mode = 'create'; }, 230);
  } else if (state.mode === 'tabla') {
    st.mode = 'tabla';
    for (const name of ['dayan', 'bayan']) {
      const hp = headPoint(tabla.drums[name], p);
      if (!hp) continue;
      const closed = e.shiftKey || e.button === 2;
      const bol = name === 'bayan' ? (closed ? 'ke' : 'ge') : closed ? 'te' : hp.r > 0.76 ? 'na' : hp.r > 0.36 ? 'tin' : 'tun';
      strike(name, bol, 0.78, p);
      if (bol === 'ge') st.meend = { x0: p.x };
      break;
    }
  } else {
    st.mode = 'strum';
  }
  tips.set(`ptr${e.pointerId}`, { p, t: performance.now() });
  pointerState.set(e.pointerId, st);
});

canvas.addEventListener('pointermove', (e) => {
  if (!state.input) return;
  const p = { x: e.clientX, y: e.clientY };
  const now = performance.now();
  const st = pointerState.get(e.pointerId);
  if (!st) {
    // mouse hovering with no button pressed: play like a fingertip
    if (e.pointerType === 'mouse') strumPointer(`mouse`, p, now, [255, 210, 150]);
    return;
  }
  st.p = p;
  if (st.mode === 'pending' && dist(p, st.start) > 10) { clearTimeout(st.holdTimer); st.mode = 'strum'; }
  if (st.mode === 'strum') strumPointer(`ptr${e.pointerId}`, p, now, [150, 220, 255]);
  else if (st.mode === 'create') {
    const len = dist(st.start, p);
    const pitch = pitchFor(len);
    if (!creating) creating = { since: now, lastMidi: null, source: 'pointer' };
    Object.assign(creating, { a: st.start, b: p, ...pitch });
    if (len > lengthRange()[0] && creating.lastMidi !== Math.round(pitch.midi)) {
      creating.lastMidi = Math.round(pitch.midi);
      audio.pluck('preview', pitch.freq, { velocity: 0.12, position: 0.3 });
    }
  } else if (st.mode === 'grab') {
    st.grab.s[st.grab.end] = { ...p };
    retune(st.grab.s);
  } else if (st.mode === 'bend') {
    updateBend(`ptr${e.pointerId}`, p);
  } else if (st.mode === 'tabla' && st.meend) {
    const k = Math.max(0, Math.min(1, (p.x - st.meend.x0) / (tabla.drums.bayan.rx * 0.8)));
    audio.tabla?.meend(1 + 0.45 * k);
  }
});

function endPointer(e) {
  const st = pointerState.get(e.pointerId);
  if (!st) return;
  clearTimeout(st.holdTimer);
  if (st.mode === 'create' && creating) {
    if (dist(creating.a, creating.b) >= lengthRange()[0]) addString(creating.a, creating.b);
    audio.damp('preview', 40);
    creating = null;
  } else if (st.mode === 'grab') {
    const t = trashZone();
    if (dist(st.grab.s[st.grab.end], t) < t.r) removeString(st.grab.s);
  }
  if (st.mode === 'bend') endBend(`ptr${e.pointerId}`);
  pointerState.delete(e.pointerId);
  tips.delete(`ptr${e.pointerId}`);
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('pointerleave', () => tips.delete('mouse'));

function strumPointer(key, p, now, color) {
  const prev = tips.get(key);
  tips.set(key, { p, t: now });
  renderer.trail(key, p, now, color);
  if (!prev) return;
  const dt = Math.max(1 / 240, (now - prev.t) / 1000);
  handleHits(plucks.detect([{ key, prev: prev.p, curr: p, dt }], activeStrings(), now, Math.hypot(state.w, state.h)));
}

// ---------------------------------------------------------------- main loop

function frame() {
  const now = performance.now();
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  fps = fps * 0.95 + (1 / Math.max(dt, 1e-3)) * 0.05;

  if (state.input === 'camera' && tracker.ready) {
    const hands = tracker.detect(toScreenFactory(), now);
    if (hands) {
      state.hands = hands;
      processHands(hands, now);
    }
  }

  playLoop(now);
  if (looper.mode !== 'idle') $('loopBtn').style.setProperty('--p', looper.progress(now).toFixed(3));

  const dragging = [...grabs.values()].length > 0 || [...pointerState.values()].some((p) => p.mode === 'grab');
  let trash = null;
  if (dragging) {
    const t = trashZone();
    const ends = [...grabs.values()].map((g) => g.string[g.end]).concat([...pointerState.values()].filter((p) => p.mode === 'grab').map((p) => p.grab.s[p.grab.end]));
    trash = { ...t, hot: ends.some((e) => dist(e, t) < t.r) };
  }

  // the scene and its crowd
  place.update(now, dt * 1000, { bpm: theka?.playing ? theka.bpm : 92, playing: !!theka?.playing });
  for (const ev of place.takeEvents()) {
    if (!audio.ready || !audio.crowd) break;
    if (ev.type === 'applause') audio.crowd.applause(ev.intensity, ev);
    else if (ev.type === 'whistle') audio.crowd.whistle((ev.delay ?? 0) / 1000);
  }
  const cam = state.input === 'camera' && tracker.ready;
  const person = cam && place.id !== 'natural' && !state.blueprint ? segmenter.update(tracker.video, now, place.tint) : null;

  renderer.draw({
    now, dt,
    sceneStage: place,
    person: person && segmenter.coverage > 0.005 ? person : null,
    strings: activeStrings(),
    hands: state.input === 'camera' ? state.hands : [],
    video: state.input === 'camera' && tracker.ready ? tracker.video : null,
    videoRect: state.videoRect,
    preview: creating && creating.a && dist(creating.a, creating.b) > 8 ? creating : null,
    waveform: audio.waveform(),
    level: audio.ready ? audio.level() : 0,
    blueprint: state.blueprint,
    guitar: state.mode === 'guitar',
    chord: state.chord,
    chordFrets: CHORDS[state.chord],
    cmPerPx: state.cmPerPx,
    showHz: false,
    trash,
    stage: state.stage,
    tabla: state.mode === 'tabla' ? tabla : null,
    theka: thekaView,
    framing: state.format === 'vertical' && state.w > state.h ? state.stage : null,
    loop: looper.mode === 'idle' ? null : { mode: looper.mode, progress: looper.progress(now) },
    clearProgress: clearHold.k > 0.04 && state.input === 'camera' ? clearHold : null,
  });
  recorder.frame();
  updateHud(now);
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- HUD + controls

let hudAt = 0;
function updateHud(now) {
  if (now - hudAt < 250) return;
  hudAt = now;
  const parts = [`${Math.round(fps)} fps`];
  if (state.input === 'camera' && tracker.ready) parts.push(`hands ${tracker.inferMs.toFixed(1)} ms ${tracker.delegate}`);
  if (segmenter.ready && place.id !== 'natural') parts.push(`cut-out ${segmenter.ms.toFixed(1)} ms`);
  if (audio.ready) parts.push(`audio ${audio.latencyMs().toFixed(0)} ms`);
  if (state.mode === 'free') parts.push(`${state.strings.length} string${state.strings.length === 1 ? '' : 's'}`);
  $('stats').textContent = parts.join('  ·  ');
  if (recorder.recording) {
    const s = Math.floor(recorder.elapsed());
    $('recLabel').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
  // a hint shows for a while, then gets out of the way of the picture
  const h = hintText();
  if (h !== hintShown.text) { hintShown.text = h; hintShown.since = now; }
  $('hint').textContent = now - hintShown.since < 9000 ? h : '';
}
const hintShown = { text: '', since: 0 };

function hintText() {
  if (!state.input) return '';
  if (state.mode === 'tabla') {
    return state.input === 'camera'
      ? 'Tap down onto the drums · right drum: rim Na, middle Tin, centre Tun · flat hand Te or Ke · T for a groove'
      : 'Click the drums · rim Na, middle Tin, centre Tun · shift-click for Te or Ke · T for a groove';
  }
  if (state.mode === 'guitar') {
    return state.input === 'camera'
      ? 'Left hand: hold up fingers for a chord · right hand: strum through the strings'
      : 'Move across the strings to strum · keys 1–5 change chord, 0 mutes';
  }
  if (creating) return `${noteName(creating.midi)} · longer is lower · let go to keep it`;
  if (state.strings.length === 0) {
    return state.input === 'camera'
      ? 'Pinch with both hands, then pull them apart to make a string'
      : 'Drag on empty space to make a string';
  }
  if (state.strings.length < 3) return 'Swipe a fingertip through a string to play it · make a few more';
  return '';
}

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 2200);
}

function setMode(mode) {
  state.mode = mode;
  document.querySelectorAll('.seg button').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
  $('scaleWrap').style.display = mode === 'free' ? '' : 'none';
  $('voice').parentElement.style.display = mode === 'tabla' ? 'none' : '';
  creating = null;
  grabs.clear();
}

function setScale(key) {
  state.scale = key;
  $('scale').value = key;
  retuneAll();
  const top = [...state.strings].sort((a, b) => b.length - a.length);
  top.forEach((s, i) => setTimeout(() => play(s, 0.5, 0.35), i * 70)); // let them hear the new scale
}

function setScene(id, announce = true) {
  id = place.set(id);
  state.scene = id;
  $('scene').value = id;
  try { localStorage.setItem('tensile.scene', id); } catch {}
  const s = SCENE_LIST.find((x) => x.id === id);
  if (announce && s) toast(s.deva ? `${s.label} · ${s.deva}` : s.label);
  if (id !== 'natural' && state.input === 'camera' && !segmenter.ready && !segmenter.loading && !segmenter.failed) segmenter.load(tracker.version);
}

function setBlueprint(on) {
  state.blueprint = on;
  $('bpBtn').setAttribute('aria-pressed', String(on));
}

function setFormat(fmt) {
  if (recorder.recording) return;
  state.format = fmt;
  document.querySelectorAll('.recfmt button').forEach((b) => b.classList.toggle('on', b.dataset.fmt === fmt));
  updateStage();
  if (fmt === 'vertical' && state.w > state.h) toast('Play inside the bright 9:16 frame');
}

async function toggleRecord() {
  if (!state.input) return;
  if (recorder.recording) {
    const res = await recorder.stop();
    $('recBtn').classList.remove('live');
    $('recLabel').textContent = 'Record';
    if (res) { download(res.blob, res.filename); toast(`Saved ${res.filename}`); }
    return;
  }
  if (!recorder.supported) { toast('Recording is not supported in this browser'); return; }
  recorder.audioStream = audio.recordStream;
  for (const n of [3, 2, 1]) {
    $('countdown').textContent = n;
    await new Promise((r) => setTimeout(r, 700));
  }
  $('countdown').textContent = '';
  recorder.start(state.format, state.stage, state.dpr);
  $('recBtn').classList.add('live');
}

async function share() {
  const url = `${location.origin}${location.pathname}#${encodeShare(state)}`;
  history.replaceState(null, '', url);
  try {
    await navigator.clipboard.writeText(url);
    toast('Link copied: anyone who opens it gets your strings');
  } catch {
    toast('Link is in the address bar');
  }
}

/** Snap every string you made, whatever mode you are in. */
function clearAll() {
  const now = performance.now();
  if (state.mode === 'guitar') audio.dampAll(60);
  if (!state.strings.length) { if (state.mode !== 'guitar') toast('No strings to clear'); return; }
  state.strings.forEach((s, i) => {
    setTimeout(() => {
      audio.pluck(s.id, s.freq * 1.02, { velocity: 0.5, position: 0.5 });
      audio.damp(s.id, 260);
      if (state.mode === 'free') renderer.snap(s, performance.now());
      setTimeout(() => audio.remove(s.id), 500);
    }, i * 45);
  });
  state.strings = [];
  grabs.clear();
  for (const id of [...bends.keys()]) bends.delete(id);
  toast('All strings cleared');
  void now;
}

/**
 * Hold both hands up, open and still, for a moment to clear all strings.
 * Returns progress 0..1 for the rings drawn around the palms.
 */
const clearHold = { since: 0, points: null, k: 0 };
function clearGesture(hands, now) {
  const ok = state.mode === 'free' && state.strings.length > 0 && hands.length === 2 &&
    hands.every((h) => !h.pinch.pinching && countFingers(h.landmarks) >= 5) &&
    hands.every((h) => {
      const prev = tips.get(`${h.id}:palm`);
      const still = !prev || dist(prev.p, h.landmarks[9]) / Math.max(1e-3, (now - prev.t) / 1000) < Math.hypot(state.w, state.h) * 0.25;
      tips.set(`${h.id}:palm`, { p: { ...h.landmarks[9] }, t: now });
      return still;
    });
  if (!ok) { clearHold.since = 0; clearHold.k = 0; return; }
  if (!clearHold.since) clearHold.since = now;
  clearHold.k = Math.min(1, (now - clearHold.since) / 1300);
  clearHold.points = hands.map((h) => h.landmarks[9]);
  if (clearHold.k >= 1) { clearAll(); clearHold.since = 0; clearHold.k = 0; }
}

function strumAll() {
  const list = [...activeStrings()].sort((a, b) => mid(a.a, a.b).y - mid(b.a, b.b).y);
  list.forEach((s, i) => play(s, 0.3, 0.7, i * 0.022));
}

function bindUi() {
  const sel = $('scale');
  for (const key of SCALE_ORDER) {
    const o = document.createElement('option');
    o.value = key;
    o.textContent = SCALES[key].label;
    sel.appendChild(o);
  }
  sel.value = state.scale;
  sel.addEventListener('change', () => setScale(sel.value));
  $('voice').addEventListener('change', () => setVoice($('voice').value));
  for (const sc of SCENE_LIST) {
    const o = document.createElement('option');
    o.value = sc.id;
    o.textContent = sc.label;
    $('scene').appendChild(o);
  }
  $('scene').addEventListener('change', () => setScene($('scene').value));
  $('loopBtn').addEventListener('click', () => state.input && pressLoop());
  $('thekaBtn').addEventListener('click', () => state.input && toggleTheka());
  canvas.addEventListener('contextmenu', (e) => state.mode === 'tabla' && e.preventDefault());
  document.querySelectorAll('.seg button').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  document.querySelectorAll('.recfmt button').forEach((b) => b.addEventListener('click', () => setFormat(b.dataset.fmt)));
  $('bpBtn').addEventListener('click', () => setBlueprint(!state.blueprint));
  $('shareBtn').addEventListener('click', share);
  $('clearBtn').addEventListener('click', clearAll);
  $('recBtn').addEventListener('click', toggleRecord);
  $('helpBtn').addEventListener('click', () => ($('help').hidden = false));
  $('helpClose').addEventListener('click', () => ($('help').hidden = true));
  $('help').addEventListener('click', (e) => { if (e.target === $('help')) $('help').hidden = true; });
  $('startCam').addEventListener('click', () => start('camera'));
  $('startPointer').addEventListener('click', () => start('pointer'));

  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'SELECT') return;
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    if (k === 'escape') $('help').hidden = true;
    if (!state.input) return;
    const tablaKeys = { d: 'ge', f: 'ke', j: 'na', k: 'tin', u: 'tun', n: 'te' };
    if (state.mode === 'tabla' && tablaKeys[k]) { playBol(tablaKeys[k]); return; }
    if (state.mode === 'tabla' && k === ' ') { e.preventDefault(); playBol('dha'); return; }
    if (k === 'g') setMode({ free: 'guitar', guitar: 'tabla', tabla: 'free' }[state.mode]);
    else if (k === 't') toggleTheka();
    else if ((k === '[' || k === ']') && theka) { theka.bpm = Math.max(50, Math.min(180, theka.bpm + (k === ']' ? 6 : -6))); toast(`${theka.bpm} BPM`); }
    else if (k === 'b') setBlueprint(!state.blueprint);
    else if (k === 'v') { const ids = SCENE_LIST.map((x) => x.id); setScene(ids[(ids.indexOf(state.scene) + 1) % ids.length]); }
    else if (k === 'a') { place.audienceOn = !place.audienceOn; toast(place.audienceOn ? 'The crowd is back' : 'Crowd hidden'); }
    else if (k === 's') setScale(SCALE_ORDER[(SCALE_ORDER.indexOf(state.scale) + 1) % SCALE_ORDER.length]);
    else if (k === 'r') toggleRecord();
    else if (k === 'l') pressLoop();
    else if (k === 'i') { const v = ['guitar', 'harp', 'sitar']; setVoice(v[(v.indexOf(state.voice) + 1) % v.length]); }
    else if (k === 'c') clearAll();
    else if (k === 'z' || k === 'backspace') { const s = state.strings.at(-1); if (s) removeString(s); }
    else if (k === ' ') { e.preventDefault(); strumAll(); }
    else if (k === 'h' || k === '?') $('help').hidden = !$('help').hidden;
    else if (k === 'f') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
    else if (/^[0-5]$/.test(k)) { chordStable.value = FINGER_CHORDS[+k] ?? null; applyChord(chordStable.value); if (state.mode !== 'guitar') setMode('guitar'); }
  });
  window.addEventListener('resize', resize);
}

async function start(input) {
  const status = (m) => ($('status').textContent = m);
  try {
    await audio.init();
  } catch (err) {
    console.error(err);
    status('Could not start audio in this browser.');
    return;
  }
  if (input === 'camera') {
    try {
      await tracker.start(status);
    } catch (err) {
      console.error(err);
      status(err?.name === 'NotAllowedError'
        ? 'Camera permission was declined. You can still play with the mouse.'
        : !hasWebGL()
          ? 'Hand tracking needs WebGL: turn on hardware acceleration in your browser settings. You can still play with the mouse.'
          : 'Could not start the camera. You can still play with the mouse.');
      return;
    }
  }
  state.input = input;
  if (input === 'camera' && place.id !== 'natural') segmenter.load(tracker.version);
  document.body.classList.remove('splashing');
  $('splash').classList.add('gone');
  if (state.strings.length) strumAll();
}

// ---------------------------------------------------------------- boot

function boot() {
  document.body.classList.add('splashing');
  bindUi();
  resize();
  let saved = null;
  try { saved = localStorage.getItem('tensile.scene'); } catch {}
  const asked = /[?&]scene=([a-z]+)/.exec(location.search || '')?.[1];
  setScene(asked || saved || state.scene, false);
  const shared = decodeShare(location.hash);
  if (shared) {
    if (SCALES[shared.scale]) { state.scale = shared.scale; $('scale').value = shared.scale; }
    for (const [ax, ay, bx, by] of shared.strings) {
      addString({ x: ax * state.w, y: ay * state.h }, { x: bx * state.w, y: by * state.h }, { silent: true });
    }
  } else {
    seedDemoStrings();
  }
  requestAnimationFrame(frame);
  if (/[?&]selftest\b/.test(location.search || '')) selfTest();
}

/**
 * Open the page with ?selftest to check that hand tracking loads on this
 * machine without needing a camera: it runs the model once on a blank frame.
 */
function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

async function selfTest() {
  const status = (m) => ($('status').textContent = m);
  if (!hasWebGL()) {
    status('Self-test: this browser has WebGL turned off, and MediaPipe needs it to read camera frames. Turn on hardware acceleration and reload.');
    return;
  }
  status('Self-test: loading hand tracking…');
  try {
    const t0 = performance.now();
    let lm = await tracker.load('1.5.0').catch(() => tracker.load('1.4.0'));
    const loadMs = performance.now() - t0;
    const c = Object.assign(document.createElement('canvas'), { width: 640, height: 480 });
    c.getContext('2d').fillRect(0, 0, 640, 480);
    let res;
    let t1 = performance.now();
    try {
      res = lm.detectForVideo(c, performance.now());
    } catch {
      // same fallback the live tracker uses when the GPU path fails
      lm = await tracker.load('1.5.0', 'CPU');
      t1 = performance.now();
      res = lm.detectForVideo(c, performance.now() + 1);
    }
    status(`Self-test passed · model loaded in ${loadMs.toFixed(0)} ms on ${tracker.delegate} · one frame took ${(performance.now() - t1).toFixed(1)} ms · hands found: ${res.landmarks.length}`);
  } catch (err) {
    console.error(err);
    status(`Self-test failed: ${err?.message || err}`);
  }
}

/** A few strings behind the splash screen so the first thing you see is the instrument. */
function seedDemoStrings() {
  const { w, h } = state;
  // five lengths that land on five different notes of the scale
  const defs = [
    [0.1, 0.22, 0.44, 0.82], [0.26, 0.14, 0.52, 0.62], [0.57, 0.22, 0.9, 0.33], [0.64, 0.6, 0.9, 0.72], [0.72, 0.1, 0.76, 0.46],
  ];
  for (const [ax, ay, bx, by] of defs) addString({ x: ax * w, y: ay * h }, { x: bx * w, y: by * h }, { silent: true });
  // gentle idle shimmer
  let i = 0;
  const idle = setInterval(() => {
    if (state.input) { clearInterval(idle); return; }
    const s = state.strings[i++ % state.strings.length];
    if (s) s.pluck(0.3 + Math.random() * 0.4, 0.35, performance.now());
  }, 900);
}

boot();
