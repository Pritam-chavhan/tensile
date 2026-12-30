import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNotes, pitchForLength, noteName, midiToFreq, freqToMidi,
  tensionNewtons, chordMidis, colorForMidi, SCALES,
} from '../src/music.js';

test('24 notes of the C D E♭ G A♭ scale, starting at C2', () => {
  const notes = buildNotes('hirajoshi', 36, 24);
  assert.equal(notes.length, 24);
  assert.deepEqual(notes.slice(0, 6).map(noteName), ['C2', 'D2', 'E♭2', 'G2', 'A♭2', 'C3']);
  for (let i = 1; i < notes.length; i++) assert.ok(notes[i] > notes[i - 1]);
});

test('longer strings are lower, in every scale', () => {
  for (const scale of Object.keys(SCALES)) {
    let prev = Infinity;
    for (let L = 60; L <= 900; L += 20) {
      const { freq } = pitchForLength(L, { scale });
      assert.ok(freq <= prev + 1e-9, `${scale}: pitch went up as length grew at ${L}`);
      prev = freq;
    }
  }
});

test('the length range covers the whole scale', () => {
  assert.equal(pitchForLength(900).index, 0);
  assert.equal(pitchForLength(60).index, 23);
  assert.equal(pitchForLength(5000).index, 0, 'clamps very long strings');
});

test('fretless mode follows Mersenne: half the length, double the pitch', () => {
  const a = pitchForLength(800, { scale: 'fretless' }).freq;
  const b = pitchForLength(400, { scale: 'fretless' }).freq;
  assert.ok(Math.abs(b / a - 2) < 1e-9);
});

test('pitch helpers round-trip', () => {
  assert.equal(midiToFreq(69), 440);
  assert.ok(Math.abs(freqToMidi(261.6256) - 60) < 1e-3);
  assert.equal(noteName(60), 'C4');
});

test('tension for a real guitar string is in the right ballpark', () => {
  // a 648 mm scale high E (329.6 Hz) on ~0.0004 kg/m steel is roughly 70 N
  const T = tensionNewtons(0.648, 329.63, 0.0004);
  assert.ok(T > 60 && T < 80, `got ${T.toFixed(1)} N`);
});

test('chords map to the right notes', () => {
  assert.deepEqual(chordMidis('Em').map((m) => m && noteName(m)), ['E2', 'B2', 'E3', 'G3', 'B3', 'E4']);
  assert.equal(chordMidis('C')[0], null, 'low E is not played in C');
});

test('every pitch class has a colour', () => {
  for (let m = 0; m < 12; m++) assert.equal(colorForMidi(m).length, 3);
});
