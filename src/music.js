// Scales, pitch mapping and the string physics shown in Blueprint view.

export const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

export const SCALES = {
  hirajoshi: { label: 'Hirajoshi', steps: [0, 2, 3, 7, 8] }, // C D E♭ G A♭
  majorPentatonic: { label: 'Major pentatonic · Bhupali', steps: [0, 2, 4, 7, 9] },
  minorPentatonic: { label: 'Minor pentatonic', steps: [0, 3, 5, 7, 10] },
  yaman: { label: 'Raag Yaman', steps: [0, 2, 4, 6, 7, 9, 11] },
  bhairav: { label: 'Raag Bhairav', steps: [0, 1, 4, 5, 7, 8, 11] },
  fretless: { label: 'Fretless · pure physics', steps: null },
};

export const SCALE_ORDER = Object.keys(SCALES);

export const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const freqToMidi = (f) => 69 + 12 * Math.log2(f / 440);

export function noteName(midi) {
  const m = Math.round(midi);
  return `${NOTE_NAMES[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}`;
}

/** `count` ascending notes of a scale starting at `rootMidi`. */
export function buildNotes(scaleKey, rootMidi = 36, count = 24) {
  const steps = SCALES[scaleKey]?.steps ?? SCALES.hirajoshi.steps;
  const notes = [];
  for (let i = 0; i < count; i++) {
    const octave = Math.floor(i / steps.length);
    notes.push(rootMidi + 12 * octave + steps[i % steps.length]);
  }
  return notes;
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * Map a string length to a pitch. Longer strings are lower, like a real
 * string at fixed tension. `range` is the playable [shortest, longest] length.
 *
 * In a scale, lengths are spread on a log axis over the scale's notes (the
 * ear hears pitch logarithmically, so equal length ratios give equal steps).
 * In fretless mode we use Mersenne's law exactly: f = f_low * L_max / L.
 */
export function pitchForLength(length, { scale = 'hirajoshi', rootMidi = 36, count = 24, range = [60, 900] } = {}) {
  const [lo, hi] = range;
  const L = Math.min(hi, Math.max(lo, length));
  if (scale === 'fretless') {
    const fLow = midiToFreq(rootMidi);
    const freq = (fLow * hi) / L;
    return { freq, midi: freqToMidi(freq), index: null, snapped: false };
  }
  const notes = buildNotes(scale, rootMidi, count);
  const t = clamp01((Math.log(L) - Math.log(lo)) / (Math.log(hi) - Math.log(lo)));
  const index = Math.round((1 - t) * (notes.length - 1));
  const midi = notes[index];
  return { freq: midiToFreq(midi), midi, index, snapped: true };
}

/**
 * Tension needed to tune a string (Mersenne's law, f = 1/(2L) · √(T/μ)),
 * so T = 4 μ L² f². L in metres, μ in kg/m, result in newtons.
 * Default μ is a plain steel guitar string (~0.0011 kg/m, about a .016 gauge).
 */
export function tensionNewtons(lengthM, freq, mu = 0.0011) {
  return 4 * mu * lengthM * lengthM * freq * freq;
}

/** Wave speed on the string, v = 2 L f (m/s). */
export const waveSpeed = (lengthM, freq) => 2 * lengthM * freq;

// --- colour -----------------------------------------------------------------

// Pitch classes walk the circle of fifths, so harmonious notes get
// neighbouring colours and a chord reads as one family of hues.
const FIFTHS = [0, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10, 5];
const PALETTE = [
  [255, 196, 92], // amber
  [255, 140, 90], // coral
  [255, 92, 138], // rose
  [226, 92, 230], // orchid
  [150, 110, 255], // violet
  [92, 140, 255], // azure
  [64, 200, 255], // sky
  [70, 232, 200], // aqua
  [120, 240, 140], // mint
  [190, 236, 100], // lime
  [240, 222, 90], // straw
  [255, 214, 120], // honey
];

export function colorForMidi(midi) {
  const pc = ((Math.round(midi) % 12) + 12) % 12;
  return PALETTE[FIFTHS.indexOf(pc)];
}

export const rgba = ([r, g, b], a = 1) => `rgba(${r},${g},${b},${a})`;

// --- guitar mode --------------------------------------------------------------

export const STANDARD_TUNING = [40, 45, 50, 55, 59, 64]; // E2 A2 D3 G3 B3 E4

// Frets per string, low E to high E. -1 = not played (muted).
export const CHORDS = {
  G: [3, 2, 0, 0, 0, 3],
  C: [-1, 3, 2, 0, 1, 0],
  D: [-1, -1, 0, 2, 3, 2],
  Em: [0, 2, 2, 0, 0, 0],
  Am: [-1, 0, 2, 2, 1, 0],
  F: [1, 3, 3, 2, 1, 1],
};

// Fingers held up on the chord hand -> chord. A fist mutes the strings.
export const FINGER_CHORDS = [null, 'G', 'C', 'D', 'Em', 'Am'];

export function chordMidis(chordName) {
  const frets = CHORDS[chordName];
  if (!frets) return STANDARD_TUNING.map(() => null);
  return frets.map((fret, i) => (fret < 0 ? null : STANDARD_TUNING[i] + fret));
}
