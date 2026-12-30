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

test('a finger coming down onto the dayan rim plays Na once', () => {
  const d = drums.dayan;
  const det = new StrikeDetector();
  const above = { x: d.x + d.rx * 0.85, y: d.y - d.ry * 3 };
  const on = { x: d.x + d.rx * 0.85, y: d.y };
  const hits = det.detect([{ key: 'R:8', group: 'R', prev: above, curr: on, dt: 1 / 30 }], drums, 1000, diag);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].bol, 'na');
  assert.equal(det.detect([{ key: 'R:8', group: 'R', prev: above, curr: on, dt: 1 / 30 }], drums, 1030, diag).length, 0, 'cooldown');
});

test('lifting off the head or moving slowly does nothing', () => {
  const d = drums.dayan;
  const det = new StrikeDetector();
  const up = det.detect([{ key: 'a', prev: { x: d.x, y: d.y }, curr: { x: d.x, y: d.y - 200 }, dt: 1 / 30 }], drums, 0, diag);
  const slow = det.detect([{ key: 'b', prev: { x: d.x, y: d.y - d.ry * 1.05 }, curr: { x: d.x, y: d.y - d.ry * 0.9 }, dt: 1 / 30 }], drums, 0, diag);
  assert.equal(up.length + slow.length, 0);
});

test('a flat hand on the bayan is Ke', () => {
  const b = drums.bayan;
  const det = new StrikeDetector();
  const fingers = [-30, -10, 10, 30].map((dx, i) => ({ key: `L:${i}`, group: 'L', prev: { x: b.x + dx, y: b.y - 200 }, curr: { x: b.x + dx, y: b.y }, dt: 1 / 30 }));
  const hits = det.detect(fingers, drums, 0, diag);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].bol, 'ke');
});

test('teentaal has 16 beats and every bol is playable and named', () => {
  assert.equal(TEENTAAL.length, 16);
  for (const b of TEENTAAL) {
    assert.ok(BOL_PARTS[b], b);
    assert.ok(BOLS[b].deva, b);
  }
});
