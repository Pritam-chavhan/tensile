// Turning 21 hand landmarks into intentions: pinch, finger count, fingertips.
//
// Landmark indices (MediaPipe Hands):
//   0 wrist · 1-4 thumb · 5-8 index · 9-12 middle · 13-16 ring · 17-20 pinky
//   tips are 4, 8, 12, 16, 20; PIP joints 6, 10, 14, 18; MCP joints 5, 9, 13, 17.

import { dist, mid } from '../geometry.js';

export const TIPS = [4, 8, 12, 16, 20];
export const FINGER_NAMES = ['thumb', 'index', 'middle', 'ring', 'pinky'];

/** A size for the hand that does not depend on how far it is from the camera. */
export function handScale(lm) {
  return (dist(lm[0], lm[9]) + dist(lm[5], lm[17])) / 2 || 1;
}

/**
 * Pinch detector with hysteresis: it takes a firm pinch to start and a clear
 * release to stop, so a string does not flicker in and out of existence.
 */
export class PinchDetector {
  constructor({ on = 0.32, off = 0.46 } = {}) {
    this.on = on;
    this.off = off;
    this.pinching = false;
  }
  update(lm) {
    const ratio = dist(lm[4], lm[8]) / handScale(lm);
    if (this.pinching) this.pinching = ratio < this.off;
    else this.pinching = ratio < this.on;
    return { pinching: this.pinching, ratio, point: mid(lm[4], lm[8]) };
  }
}

/**
 * Which fingers are held up. A finger counts as extended when its tip is
 * clearly farther from the wrist than its middle joint; the thumb counts when
 * its tip is far from the base of the little finger.
 */
export function extendedFingers(lm) {
  const s = handScale(lm);
  const fingers = [];
  fingers.push(dist(lm[4], lm[17]) > dist(lm[3], lm[17]) * 1.12 && dist(lm[4], lm[5]) > s * 0.42);
  for (const [tip, pip] of [[8, 6], [12, 10], [16, 14], [20, 18]]) {
    fingers.push(dist(lm[tip], lm[0]) > dist(lm[pip], lm[0]) * 1.12);
  }
  return fingers;
}

export const countFingers = (lm) => extendedFingers(lm).filter(Boolean).length;

/**
 * Debounces a value that comes from noisy frames: it only changes after the
 * new value has been seen steadily for `holdMs`.
 */
export class Stable {
  constructor(holdMs = 140, initial = null) {
    this.holdMs = holdMs;
    this.value = initial;
    this.candidate = initial;
    this.since = 0;
  }
  update(v, nowMs) {
    if (v !== this.candidate) {
      this.candidate = v;
      this.since = nowMs;
    } else if (v !== this.value && nowMs - this.since >= this.holdMs) {
      this.value = v;
    }
    return this.value;
  }
}
