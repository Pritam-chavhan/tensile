import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeShare, decodeShare } from '../src/share.js';
import { AirString } from '../src/strings.js';

test('strings survive a round trip through a link', () => {
  const p = { midi: 48, freq: 130.8 };
  const strings = [new AirString({ x: 100, y: 50 }, { x: 700, y: 400 }, p), new AirString({ x: 10, y: 10 }, { x: 20, y: 300 }, p)];
  const hash = '#' + encodeShare({ strings, scale: 'yaman', w: 1000, h: 500 });
  const back = decodeShare(hash);
  assert.equal(back.scale, 'yaman');
  assert.deepEqual(back.strings[0], [0.1, 0.1, 0.7, 0.8]);
  assert.equal(back.strings.length, 2);
});

test('rubbish in the hash is ignored safely', () => {
  assert.equal(decodeShare('#t=not-base64!!'), null);
  assert.equal(decodeShare('#nothing'), null);
  assert.equal(decodeShare(''), null);
  const evil = '#t=' + Buffer.from(JSON.stringify({ v: 1, s: [[0, 0, 1e9, 1], 'x', [0.1, 0.2, 0.3, 0.4]] })).toString('base64url');
  assert.deepEqual(decodeShare(evil).strings, [[0.1, 0.2, 0.3, 0.4]]);
});
