import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Audience, CHEERS } from '../src/render/audience.js';

const seats = [
  { x: 0.2, y: 0.7, s: 0.2, pose: 'ground' },
  { x: 0.5, y: 0.7, s: 0.2, pose: 'bench' },
  { x: 0.8, y: 0.7, s: 0.2, pose: 'stand' },
  { kind: 'dog', x: 0.4, y: 0.9, s: 0.1 },
];

function run(a, from, to, step = 33, opts) {
  for (let t = from; t < to; t += step) a.update(t, step, opts);
}

test('the same seed seats the same people', () => {
  const a = new Audience(seats, { seed: 7 });
  const b = new Audience(seats, { seed: 7 });
  assert.deepEqual(a.members.map((m) => [m.skin, m.head, m.cloth]), b.members.map((m) => [m.skin, m.head, m.cloth]));
});

test('a crowd that hears nothing stays quiet', () => {
  const a = new Audience(seats, { seed: 1 });
  a.layout(1280, 720);
  run(a, 0, 5000);
  assert.equal(a.events.length, 0);
  assert.ok(a.members.every((m) => m.dog || m.act < 0.05));
});

test('playing a passage and stopping gets applause', () => {
  const a = new Audience(seats, { seed: 3 });
  a.layout(1280, 720);
  let t = 0;
  for (let i = 0; i < 16; i++) { a.hit(0.7, t); run(a, t, t + 250); t += 250; }
  assert.ok(a.energy > 0.3, 'excited while you play');
  assert.ok(!a.events.some((e) => e.type === 'applause' && !e.short), 'no applause mid-song');
  run(a, t, t + 2500);
  const ap = a.events.find((e) => e.type === 'applause' && !e.short);
  assert.ok(ap, 'applause after the pause');
  assert.ok(ap.intensity >= 0.3 && ap.intensity <= 1.3);
  assert.ok(a.bubbles.length >= 1 && CHEERS.includes(a.bubbles[0].text), 'someone says वाह');
});

test('one applause per song, and a new song can earn another', () => {
  const a = new Audience(seats, { seed: 4 });
  a.layout(1280, 720);
  let t = 0;
  const song = () => { for (let i = 0; i < 12; i++) { a.hit(0.6, t); run(a, t, t + 250); t += 250; } run(a, t, t + 3000); t += 3000; };
  song();
  run(a, t, t + 4000); t += 4000;
  assert.equal(a.events.filter((e) => e.type === 'applause' && !e.short).length, 1);
  song();
  assert.equal(a.events.filter((e) => e.type === 'applause' && !e.short).length, 2);
});

test('a running theka keeps heads nodding without applause', () => {
  const a = new Audience(seats, { seed: 5 });
  a.layout(1280, 720);
  run(a, 0, 6000, 33, { bpm: 96, playing: 1 });
  assert.equal(a.events.length, 0);
  assert.ok(a.members.some((m) => !m.dog && m.act > 0.12));
});
