import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KSString, makeRng, VOICES } from '../src/audio/ksCore.js';

const SR = 48000;

/** Fundamental via normalised autocorrelation + parabolic interpolation. */
function detectPitch(x, sr, fmin = 50, fmax = 2000) {
  const minLag = Math.floor(sr / fmax);
  const maxLag = Math.ceil(sr / fmin);
  const n = x.length - maxLag;
  const ac = new Float64Array(maxLag + 2);
  for (let lag = minLag - 1; lag <= maxLag + 1; lag++) {
    let s = 0, e1 = 0, e2 = 0;
    for (let i = 0; i < n; i++) {
      s += x[i] * x[i + lag];
      e1 += x[i] * x[i];
      e2 += x[i + lag] * x[i + lag];
    }
    ac[lag] = s / Math.sqrt(e1 * e2 + 1e-12);
  }
  // first strong peak (avoids octave errors on harmonically rich signals)
  let best = -1;
  const top = Math.max(...ac.slice(minLag, maxLag + 1));
  for (let lag = minLag; lag <= maxLag; lag++) {
    if (ac[lag] > ac[lag - 1] && ac[lag] >= ac[lag + 1] && ac[lag] > 0.9 * top) { best = lag; break; }
  }
  const a = ac[best - 1], b = ac[best], c = ac[best + 1];
  const shift = (a - c) / (2 * (a - 2 * b + c));
  return sr / (best + shift);
}

const cents = (f, ref) => 1200 * Math.log2(f / ref);

test('tunes accurately across the guitar range (within 3 cents)', () => {
  for (const f of [65.41, 82.41, 110, 146.83, 196, 261.63, 329.63, 440, 659.25, 987.77]) {
    const s = new KSString(SR, { rng: makeRng(1) });
    s.setFrequency(f);
    s.pluck(0.8, 0.2);
    const y = s.render(SR * 0.6).slice(4000);
    const est = detectPitch(y, SR);
    assert.ok(Math.abs(cents(est, f)) < 3, `${f} Hz came out at ${est.toFixed(2)} Hz (${cents(est, f).toFixed(2)} cents)`);
  }
});

test('decays and goes to sleep instead of ringing forever', () => {
  const s = new KSString(SR, { rng: makeRng(2) });
  s.setFrequency(440);
  s.pluck(1, 0.3);
  const start = s.render(2400);
  const peakStart = Math.max(...start.map(Math.abs));
  s.render(SR * 8);
  assert.ok(peakStart > 0.05, 'pluck should be audible');
  assert.equal(s.active, false, 'string should stop computing once silent');
});

test('never produces NaN or runaway output, even when hammered', () => {
  const s = new KSString(SR, { rng: makeRng(3) });
  for (let k = 0; k < 40; k++) {
    s.setFrequency(60 + k * 37);
    s.pluck(1, 0.5);
    const y = s.render(512);
    for (const v of y) {
      assert.ok(Number.isFinite(v));
      assert.ok(Math.abs(v) < 2.5, `sample ${v} too large`);
    }
  }
});

test('faster plucks are louder and brighter', () => {
  const energyAndBrightness = (vel) => {
    const s = new KSString(SR, { rng: makeRng(4) });
    s.setFrequency(196);
    s.pluck(vel, 0.25);
    const y = s.render(4800);
    let e = 0, d = 0;
    for (let i = 1; i < y.length; i++) { e += y[i] * y[i]; d += (y[i] - y[i - 1]) ** 2; }
    return { e, bright: d / e };
  };
  const soft = energyAndBrightness(0.15);
  const hard = energyAndBrightness(0.95);
  assert.ok(hard.e > soft.e * 4, 'hard pluck should carry much more energy');
  assert.ok(hard.bright > soft.bright, 'hard pluck should have more high-frequency content');
});

test('scheduled plucks start at the requested sample', () => {
  const s = new KSString(SR, { rng: makeRng(5) });
  s.setFrequency(220);
  s.pluck(0.9, 0.25, 480);
  const y = s.render(1200);
  const firstLoud = y.findIndex((v) => Math.abs(v) > 1e-4);
  assert.ok(firstLoud >= 479 && firstLoud <= 482, `started at ${firstLoud}`);
});

test('low strings ring longer than high strings', () => {
  assert.ok(KSString.decayTime(82) > KSString.decayTime(660));
});

test('every instrument voice stays in tune (within 5 cents)', () => {
  for (const voice of Object.keys(VOICES)) {
    for (const f of [98, 196, 392]) {
      const s = new KSString(SR, { rng: makeRng(7) });
      s.setVoice(voice);
      s.setFrequency(f);
      s.pluck(0.6, VOICES[voice].pick);
      const y = s.render(SR * 0.8).slice(SR * 0.3);
      const est = detectPitch(y, SR);
      assert.ok(Math.abs(cents(est, f)) < 5, `${voice} ${f} Hz -> ${est.toFixed(2)} Hz`);
    }
  }
});

test('the harp rings longer than the guitar, and the sitar buzzes', () => {
  const tail = (voice) => {
    const s = new KSString(SR, { rng: makeRng(8) });
    s.setVoice(voice);
    s.setFrequency(220);
    s.pluck(0.9, 0.3);
    s.render(SR * 2);
    const y = s.render(4800);
    return Math.sqrt(y.reduce((a, v) => a + v * v, 0) / y.length);
  };
  assert.ok(tail('harp') > tail('guitar') * 1.5);
  const bright = (voice) => {
    const s = new KSString(SR, { rng: makeRng(9) });
    s.setVoice(voice);
    s.setFrequency(110);
    s.pluck(1, 0.3);
    const y = s.render(SR * 0.5).slice(SR * 0.05, SR * 0.3);
    let e = 0, d = 0;
    for (let i = 1; i < y.length; i++) { e += y[i] * y[i]; d += (y[i] - y[i - 1]) ** 2; }
    return d / e;
  };
  assert.ok(bright('sitar') > bright('guitar'), 'sitar keeps more high harmonics while ringing');
});
