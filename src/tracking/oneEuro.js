// One Euro filter (Casiez, Roussel & Vogel, CHI 2012).
//
// Hand landmarks jitter by a pixel or two even when the hand is still. A
// plain low-pass hides the jitter but makes fast strums lag. The One Euro
// filter adapts: heavy smoothing when the hand is slow, almost none when it
// moves fast, so you get steady strings and snappy plucks at the same time.

class LowPass {
  constructor() { this.y = null; }
  filter(x, alpha) {
    this.y = this.y === null ? x : alpha * x + (1 - alpha) * this.y;
    return this.y;
  }
}

const alphaFor = (cutoff, dt) => {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
};

export class OneEuro {
  constructor({ minCutoff = 1.4, beta = 0.02, dCutoff = 1.0 } = {}) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.x = new LowPass();
    this.dx = new LowPass();
    this.last = null;
    this.lastT = null;
  }

  /** @param {number} value  @param {number} t seconds */
  filter(value, t) {
    if (this.lastT === null) {
      this.lastT = t;
      this.last = value;
      this.dx.filter(0, 1);
      return this.x.filter(value, 1);
    }
    const dt = Math.max(1e-4, t - this.lastT);
    this.lastT = t;
    const rawDx = (value - this.last) / dt;
    this.last = value;
    const edx = this.dx.filter(rawDx, alphaFor(this.dCutoff, dt));
    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    return this.x.filter(value, alphaFor(cutoff, dt));
  }

  reset() {
    this.x = new LowPass();
    this.dx = new LowPass();
    this.last = this.lastT = null;
  }
}

/** Smooths a whole 21-point hand (x and y of each landmark). */
export class HandSmoother {
  constructor(opts) {
    this.opts = opts;
    this.filters = Array.from({ length: 21 }, () => [new OneEuro(opts), new OneEuro(opts)]);
  }
  apply(points, t) {
    return points.map((p, i) => ({
      x: this.filters[i][0].filter(p.x, t),
      y: this.filters[i][1].filter(p.y, t),
      z: p.z,
    }));
  }
}
