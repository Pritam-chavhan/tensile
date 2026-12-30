import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Looper } from '../src/looper.js';

test('records a phrase and plays it back on every pass', () => {
  const l = new Looper();
  l.press(0); // record
  l.record({ id: 'a' }, 100);
  l.record({ id: 'b' }, 900);
  l.press(1000); // play, loop length 1000 ms
  const fired = [];
  for (let t = 1000; t <= 3000; t += 16) fired.push(...l.due(t).map((e) => `${e.id}@${Math.floor((t - 1000) / 1000)}`));
  assert.deepEqual(fired, ['a@0', 'b@0', 'a@1', 'b@1']);
});

test('layers new notes on top while playing', () => {
  const l = new Looper();
  l.press(0);
  l.record({ id: 'a' }, 100);
  l.press(1000);
  l.due(1500);
  l.record({ id: 'c' }, 1500); // half way through the first pass
  const fired = [];
  for (let t = 1516; t <= 3000; t += 16) fired.push(...l.due(t).map((e) => e.id));
  assert.deepEqual(fired, ['a', 'c']);
});

test('third press clears; an empty take does nothing', () => {
  const l = new Looper();
  l.press(0);
  assert.equal(l.press(500), 'idle', 'nothing recorded');
  l.press(0);
  l.record({ id: 'a' }, 10);
  l.press(800);
  assert.equal(l.press(900), 'idle');
  assert.equal(l.events.length, 0);
  assert.deepEqual(l.due(2000), []);
});
