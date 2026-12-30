import { test } from 'node:test';
import assert from 'node:assert/strict';
import { segmentIntersection, pointToSegment, side } from '../src/geometry.js';
import { OneEuro } from '../src/tracking/oneEuro.js';
import { PinchDetector, countFingers, Stable } from '../src/tracking/gestures.js';

test('swept segments catch a finger that jumps over a string between frames', () => {
  const string = [{ x: 100, y: 0 }, { x: 100, y: 200 }];
  // finger moved from x=40 to x=160 in one frame: never "on" the string
  const hit = segmentIntersection({ x: 40, y: 100 }, { x: 160, y: 100 }, ...string);
  assert.ok(hit);
  assert.ok(Math.abs(hit.t - 0.5) < 1e-9);
  assert.ok(Math.abs(hit.u - 0.5) < 1e-9);
  assert.equal(segmentIntersection({ x: 40, y: 300 }, { x: 160, y: 300 }, ...string), null);
  assert.equal(segmentIntersection({ x: 0, y: 0 }, { x: 0, y: 10 }, { x: 5, y: 0 }, { x: 5, y: 10 }), null);
});

test('point to segment distance and side', () => {
  const r = pointToSegment({ x: 5, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 });
  assert.equal(r.d, 3);
  assert.equal(r.u, 0.5);
  assert.equal(side({ x: 5, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 }), -side({ x: 5, y: -3 }, { x: 0, y: 0 }, { x: 10, y: 0 }));
});

test('One Euro filter calms jitter but keeps up with fast motion', () => {
  const f = new OneEuro({ minCutoff: 1.2, beta: 0.03 });
  let t = 0;
  let maxDev = 0;
  for (let i = 0; i < 120; i++) {
    t += 1 / 30;
    const y = f.filter(100 + (i % 2 ? 1.5 : -1.5), t); // ±1.5 px jitter
    if (i > 20) maxDev = Math.max(maxDev, Math.abs(y - 100));
  }
  assert.ok(maxDev < 1.0, `jitter left: ${maxDev}`);
  // now a fast sweep of 40 px per frame
  let y = 100;
  for (let i = 0; i < 10; i++) { t += 1 / 30; y = f.filter(100 + 40 * (i + 1), t); }
  assert.ok(500 - y < 60, `lag after fast sweep: ${500 - y}px`);
});

// a right hand facing the camera, fingers up, in arbitrary units
function hand({ up = [true, true, true, true, true], pinch = false } = {}) {
  const lm = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));
  const xs = [-0.3, 0, 0.3, 0.6];
  const bases = [5, 9, 13, 17];
  xs.forEach((x, f) => {
    const b = bases[f];
    lm[b] = { x, y: -1 + (f === 3 ? 0.1 : 0), z: 0 };
    lm[b + 1] = { x, y: lm[b].y - 0.5, z: 0 };
    if (up[f + 1]) {
      lm[b + 2] = { x, y: lm[b].y - 0.8, z: 0 };
      lm[b + 3] = { x, y: lm[b].y - 1.1, z: 0 };
    } else {
      lm[b + 2] = { x, y: lm[b].y - 0.3, z: 0 };
      lm[b + 3] = { x, y: lm[b].y - 0.05, z: 0 };
    }
  });
  lm[1] = { x: -0.5, y: -0.3, z: 0 };
  lm[2] = { x: -0.8, y: -0.6, z: 0 };
  lm[3] = { x: -1.0, y: -0.9, z: 0 };
  lm[4] = up[0] ? { x: -1.35, y: -1.25, z: 0 } : { x: 0.1, y: -0.85, z: 0 };
  if (pinch) lm[4] = { ...lm[8], x: lm[8].x - 0.05 };
  return lm;
}

test('counts the fingers that are held up', () => {
  assert.equal(countFingers(hand()), 5);
  assert.equal(countFingers(hand({ up: [false, false, false, false, false] })), 0);
  assert.equal(countFingers(hand({ up: [false, true, false, false, false] })), 1);
  assert.equal(countFingers(hand({ up: [false, true, true, false, false] })), 2);
  assert.equal(countFingers(hand({ up: [false, true, true, true, true] })), 4);
});

test('pinch has hysteresis', () => {
  const p = new PinchDetector();
  assert.equal(p.update(hand()).pinching, false);
  assert.equal(p.update(hand({ pinch: true })).pinching, true);
  // slightly open: still held because of hysteresis
  const ajar = hand({ pinch: true });
  ajar[4] = { x: ajar[8].x - 0.38, y: ajar[8].y, z: 0 };
  assert.equal(p.update(ajar).pinching, true);
  assert.equal(p.update(hand()).pinching, false);
});

test('Stable only switches after the value holds', () => {
  const s = new Stable(100, 'G');
  assert.equal(s.update('C', 0), 'G');
  assert.equal(s.update('C', 60), 'G');
  assert.equal(s.update('C', 120), 'C');
  assert.equal(s.update('D', 130), 'C'); // a one-frame blip
  assert.equal(s.update('C', 160), 'C');
});
