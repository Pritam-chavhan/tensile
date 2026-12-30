// 2D helpers. Points are plain {x, y} objects in canvas pixels.

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
export const lerpPt = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/**
 * Intersection of segments p1→p2 and q1→q2.
 * Returns { t, u } (positions along each segment, 0..1) or null.
 *
 * Plucks use this "swept" test: a fingertip's path between two video frames
 * is a segment, so a fast strum that jumps clean over a string between
 * frames still registers. Checking only where the finger *is* misses those.
 */
export function segmentIntersection(p1, p2, q1, q2) {
  const rx = p2.x - p1.x, ry = p2.y - p1.y;
  const sx = q2.x - q1.x, sy = q2.y - q1.y;
  const denom = rx * sy - ry * sx;
  if (Math.abs(denom) < 1e-9) return null; // parallel
  const qpx = q1.x - p1.x, qpy = q1.y - p1.y;
  const t = (qpx * sy - qpy * sx) / denom;
  const u = (qpx * ry - qpy * rx) / denom;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { t, u };
}

/** Distance from point p to segment a→b, and where along it (0..1). */
export function pointToSegment(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len2 = dx * dx + dy * dy || 1e-9;
  let u = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  u = Math.max(0, Math.min(1, u));
  const cx = a.x + dx * u, cy = a.y + dy * u;
  return { d: Math.hypot(p.x - cx, p.y - cy), u };
}

/** Which side of line a→b the point is on (+1, -1 or 0). */
export function side(p, a, b) {
  const c = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  return c > 0 ? 1 : c < 0 ? -1 : 0;
}

/** Unit normal of a→b. */
export function normal(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l = Math.hypot(dx, dy) || 1;
  return { x: -dy / l, y: dx / l };
}
