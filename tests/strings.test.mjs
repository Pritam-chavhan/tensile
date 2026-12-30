import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AirString, PluckDetector, guitarLayout } from '../src/strings.js';

const pitch = { midi: 48, freq: 130.81 };
const diag = Math.hypot(1280, 720);

test('a fingertip crossing a string plucks it once, not every frame', () => {
  const s = new AirString({ x: 400, y: 100 }, { x: 400, y: 500 }, pitch);
  const d = new PluckDetector();
  const hits1 = d.detect([{ key: 'R8', prev: { x: 300, y: 300 }, curr: { x: 500, y: 300 }, dt: 1 / 30 }], [s], 1000, diag);
  assert.equal(hits1.length, 1);
  assert.ok(Math.abs(hits1[0].u - 0.5) < 1e-9);
  // wobbling back across within the cooldown is ignored
  const hits2 = d.detect([{ key: 'R8', prev: { x: 500, y: 300 }, curr: { x: 395, y: 300 }, dt: 1 / 30 }], [s], 1030, diag);
  assert.equal(hits2.length, 0);
  // after the cooldown a new crossing plays again
  const hits3 = d.detect([{ key: 'R8', prev: { x: 395, y: 300 }, curr: { x: 500, y: 300 }, dt: 1 / 30 }], [s], 1200, diag);
  assert.equal(hits3.length, 1);
});

test('resting a finger on a string does not play it', () => {
  const s = new AirString({ x: 400, y: 100 }, { x: 400, y: 500 }, pitch);
  const d = new PluckDetector();
  const hits = d.detect([{ key: 'R8', prev: { x: 399, y: 300 }, curr: { x: 401, y: 300 }, dt: 1 / 30 }], [s], 1000, diag);
  assert.equal(hits.length, 0, 'tiny drift is below the speed threshold');
});

test('a fast strum across six strings rolls in order, low to high', () => {
  const strings = guitarLayout(1280, 720).map((g) => new AirString(g.a, g.b, pitch, { kind: 'guitar' }));
  const d = new PluckDetector();
  const hits = d.detect([{ key: 'R8', prev: { x: 900, y: 150 }, curr: { x: 900, y: 600 }, dt: 1 / 30 }], strings, 1000, diag);
  assert.equal(hits.length, 6);
  assert.deepEqual(hits.map((h) => h.string.id), strings.map((s) => s.id));
  assert.equal(hits[0].delay, 0);
  for (let i = 1; i < 6; i++) assert.ok(hits[i].delay > hits[i - 1].delay);
  assert.ok(hits[5].delay <= 0.045);
});

test('faster fingers play louder', () => {
  const s = () => new AirString({ x: 400, y: 100 }, { x: 400, y: 500 }, pitch);
  const slow = new PluckDetector().detect([{ key: 'a', prev: { x: 380, y: 300 }, curr: { x: 420, y: 300 }, dt: 1 / 30 }], [s()], 0, diag)[0];
  const fast = new PluckDetector().detect([{ key: 'a', prev: { x: 200, y: 300 }, curr: { x: 600, y: 300 }, dt: 1 / 30 }], [s()], 0, diag)[0];
  assert.ok(fast.velocity > slow.velocity);
});

test('the drawn string starts in the plucked shape and settles', () => {
  const s = new AirString({ x: 0, y: 0 }, { x: 400, y: 0 }, pitch);
  s.pluck(0.25, 1, 0);
  const atPick = Math.abs(s.displacement(0.25, 0));
  const atMiddle = Math.abs(s.displacement(0.75, 0));
  assert.ok(atPick > atMiddle, 'the pluck point is displaced the most');
  assert.equal(s.displacement(0, 0), 0, 'ends are fixed');
  assert.ok(Math.abs(s.displacement(0.25, 20000)) < 1e-3, 'it comes to rest');
});

test('four fingers of one hand strum each string once, like a pick', () => {
  const strings = guitarLayout(1280, 720).map((g) => new AirString(g.a, g.b, pitch, { kind: 'guitar' }));
  const d = new PluckDetector();
  const fingers = [0, 20, 40, 60].map((dx) => ({ key: `R:${dx}`, group: 'R', prev: { x: 900 + dx, y: 150 }, curr: { x: 900 + dx, y: 600 }, dt: 1 / 30 }));
  const hits = d.detect(fingers, strings, 1000, diag);
  assert.equal(hits.length, 6);
});

test('a fingertip that teleports across the screen is ignored', () => {
  const s = new AirString({ x: 400, y: 0 }, { x: 400, y: 720 }, pitch);
  const hits = new PluckDetector().detect([{ key: 'x', prev: { x: 0, y: 300 }, curr: { x: 1200, y: 300 }, dt: 1 / 30 }], [s], 0, diag);
  assert.equal(hits.length, 0);
});
