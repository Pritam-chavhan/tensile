import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tablaLayout, headPoint, bolFor, combinedBol, StrikeDetector, TEENTAAL, BOL_PARTS, BOLS } from '../src/tabla.js';

const stage = { x: 0, y: 0, w: 1280, h: 720 };
const drums = tablaLayout(stage);
const diag = Math.hypot(1280, 720);

test('the bayan is bigger than the dayan and sits on the left', () => {
  assert.ok(drums.bayan.rx > drums.dayan.rx);
  assert.ok(drums.bayan.x < drums.dayan.x);
});

test('zones on the heads give the right bols', () => {
  const d = drums.dayan;
  assert.equal(bolFor('dayan', headPoint(d, { x: d.x + d.rx * 0.9, y: d.y }).r), 'na');
  assert.equal(bolFor('dayan', headPoint(d, { x: d.x + d.rx * 0.5, y: d.y }).r), 'tin');
  assert.equal(bolFor('dayan', headPoint(d, { x: d.x, y: d.y }).r), 'tun');
  assert.equal(bolFor('dayan', 0.5, true), 'te');
  assert.equal(bolFor('bayan', 0.5), 'ge');
  assert.equal(bolFor('bayan', 0.5, true), 'ke');
  assert.equal(headPoint(d, { x: d.x + d.rx * 1.2, y: d.y }), null);
});

test('Na with Ge is Dha, Tin with Ge is Dhin', () => {
  assert.equal(combinedBol('na', 'ge'), 'dha');
  assert.equal(combinedBol('tin', 'ge'), 'dhin');
  assert.equal(combinedBol('te', 'ke'), null);
});

// move a pointer through a list of positions, one video frame apart
function play(det, key, group, path, t0 = 1000, extra = {}) {
  const hits = [];
  for (let i = 1; i < path.length; i++) {
    hits.push(...det.detect([{ key, group, prev: path[i - 1], curr: path[i], dt: 1 / 30, ...extra }], drums, t0 + i * 33, diag));
  }
  return hits;
}

test('a quick tap that stops on the dayan rim plays Na once', () => {
  const d = drums.dayan;
  const x = d.x + d.rx * 0.86;
  const det = new StrikeDetector();
  const hits = play(det, 'R:8', 'R', [{ x, y: d.y - 90 }, { x, y: d.y - 45 }, { x, y: d.y }, { x, y: d.y + 2 }, { x, y: d.y - 30 }]);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].bol, 'na');
});

test('a small tap inside the head still counts (no need to come from outside)', () => {
  const d = drums.dayan;
  const det = new StrikeDetector();
  const hits = play(det, 'R:8', 'R', [{ x: d.x + d.rx * 0.5, y: d.y - 25 }, { x: d.x + d.rx * 0.5, y: d.y + 5 }, { x: d.x + d.rx * 0.5, y: d.y + 6 }]);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].bol, 'tin');
});

test('lifting off the head or drifting slowly does nothing', () => {
  const d = drums.dayan;
  const det = new StrikeDetector();
  const up = play(det, 'a', 'A', [{ x: d.x, y: d.y }, { x: d.x, y: d.y - 60 }, { x: d.x, y: d.y - 120 }]);
  const slow = play(det, 'b', 'B', [{ x: d.x, y: d.y - 6 }, { x: d.x, y: d.y - 3 }, { x: d.x, y: d.y }, { x: d.x, y: d.y }]);
  assert.equal(up.length + slow.length, 0);
});

test('several fingers of one hand make one stroke, and a flat hand slap makes it Ke', () => {
  const b = drums.bayan;
  const det = new StrikeDetector();
  const frame = (y1, y2, t) => det.detect(
    [0, 1, 2].map((i) => ({ key: `L:${i}`, group: 'L', prev: { x: b.x - 20 + i * 20, y: y1 }, curr: { x: b.x - 20 + i * 20, y: y2 }, dt: 1 / 30 }))
      .concat([{ key: 'L:palm', group: 'L', palm: true, flat: true, prev: { x: b.x, y: y1 + 30 }, curr: { x: b.x, y: y2 + 10 }, dt: 1 / 30 }]),
    drums, t, diag);
  const hits = [...frame(b.y - 100, b.y - 50, 1000), ...frame(b.y - 50, b.y, 1033), ...frame(b.y, b.y + 1, 1066)];
  assert.equal(hits.length, 1);
  assert.equal(hits[0].bol, 'ke');
});

test('fingers alone on the bayan play Ge', () => {
  const b = drums.bayan;
  const det = new StrikeDetector();
  const hits = play(det, 'L:8', 'L', [{ x: b.x, y: b.y - 80 }, { x: b.x, y: b.y - 30 }, { x: b.x, y: b.y + 4 }, { x: b.x, y: b.y + 5 }]);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].bol, 'ge');
});

test('teentaal has 16 beats and every bol is playable and named', () => {
  assert.equal(TEENTAAL.length, 16);
  for (const b of TEENTAAL) {
    assert.ok(BOL_PARTS[b], b);
    assert.ok(BOLS[b].deva, b);
  }
});
