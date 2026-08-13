// Geometry helpers: AABBs, ray casting and the visibility polygons that the
// lighting and the guard cones are both built from.

export const TAU = Math.PI * 2;

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a, b) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

/** Shortest signed angular distance from a to b, in (-PI, PI]. */
export function angleDelta(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

/** Rotate `a` toward `b` by at most `max` radians. */
export function angleTowards(a, b, max) {
  const d = angleDelta(a, b);
  return Math.abs(d) <= max ? b : a + Math.sign(d) * max;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

export function dist2(ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  return dx * dx + dy * dy;
}

/** Axis-aligned box overlap, both given as {x, y, w, h} with x/y as top-left. */
export function aabb(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/** Does a circle overlap an [x, y, w, h] rectangle? */
export function circleRect(cx, cy, r, rect) {
  const nx = clamp(cx, rect[0], rect[0] + rect[2]);
  const ny = clamp(cy, rect[1], rect[1] + rect[3]);
  return dist2(cx, cy, nx, ny) <= r * r;
}

export function pointInRect(px, py, rect) {
  return px >= rect[0] && px <= rect[0] + rect[2] &&
         py >= rect[1] && py <= rect[1] + rect[3];
}

/**
 * Turn a list of [x, y, w, h] rectangles into a flat segment soup for the
 * raycaster. Each segment is [x1, y1, x2, y2] plus a cached bounding box so
 * range culling is a couple of compares instead of a distance test.
 */
export function rectsToSegments(rects) {
  const segs = [];
  for (const [x, y, w, h] of rects) {
    const x2 = x + w, y2 = y + h;
    segs.push([x, y, x2, y], [x2, y, x2, y2], [x2, y2, x, y2], [x, y2, x, y]);
  }
  return segs;
}

/**
 * Cast a ray from (ox, oy) along (dx, dy) and return the distance to the
 * nearest segment, or `maxDist` if nothing is hit. `dx, dy` must be a unit
 * vector.
 */
export function rayCast(ox, oy, dx, dy, segs, maxDist) {
  let best = maxDist;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const sx = s[0], sy = s[1];
    const ex = s[2] - sx, ey = s[3] - sy;
    const denom = dx * ey - dy * ex;
    if (denom > -1e-9 && denom < 1e-9) continue; // parallel
    const px = sx - ox, py = sy - oy;
    const t = (px * ey - py * ex) / denom;     // along the ray
    if (t <= 0 || t >= best) continue;
    const u = (px * dy - py * dx) / denom;     // along the segment
    if (u < 0 || u > 1) continue;
    best = t;
  }
  return best;
}

/** True when nothing solid sits between the two points. */
export function lineOfSight(ax, ay, bx, by, segs) {
  const dx = bx - ax, dy = by - ay;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return true;
  return rayCast(ax, ay, dx / len, dy / len, segs, len) >= len - 0.5;
}

const _cull = [];

/** Segments whose rectangle could matter within `r` of (ox, oy). */
export function cullSegments(segs, ox, oy, r) {
  _cull.length = 0;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const minX = Math.min(s[0], s[2]) - r, maxX = Math.max(s[0], s[2]) + r;
    if (ox < minX || ox > maxX) continue;
    const minY = Math.min(s[1], s[3]) - r, maxY = Math.max(s[1], s[3]) + r;
    if (oy < minY || oy > maxY) continue;
    _cull.push(s);
  }
  return _cull.slice();
}

/**
 * Build the visibility polygon for a light at (ox, oy) covering the angular
 * wedge [a0, a1] out to `radius`.
 *
 * Rays are aimed just to either side of every corner in range (that is what
 * produces the hard shadow edges), plus a coarse fan so the outer arc stays
 * round. Returns a flat [x0, y0, x1, y1, ...] fan that starts at the origin.
 */
export function visibilityPolygon(ox, oy, radius, a0, a1, segs, fanSteps = 12) {
  const span = a1 - a0;
  const angles = [];

  for (let i = 0; i <= fanSteps; i++) angles.push(a0 + (span * i) / fanSteps);

  const r2 = (radius + 4) * (radius + 4);
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    for (let k = 0; k < 2; k++) {
      const px = s[k * 2], py = s[k * 2 + 1];
      if (dist2(ox, oy, px, py) > r2) continue;
      const a = Math.atan2(py - oy, px - ox);
      // Normalise into the wedge's own range before testing containment.
      let rel = (a - a0) % TAU;
      if (rel < 0) rel += TAU;
      if (rel > span) continue;
      angles.push(a0 + rel - 0.0004, a0 + rel + 0.0004);
    }
  }

  angles.sort((p, q) => p - q);

  const out = [ox, oy];
  let prev = -Infinity;
  for (let i = 0; i < angles.length; i++) {
    const a = angles[i];
    if (a - prev < 1e-6) continue;
    prev = a;
    const dx = Math.cos(a), dy = Math.sin(a);
    const t = rayCast(ox, oy, dx, dy, segs, radius);
    out.push(ox + dx * t, oy + dy * t);
  }
  return out;
}

/** Is (px, py) inside the wedge and unobstructed? */
export function inCone(px, py, ox, oy, facing, halfFov, radius, segs) {
  const d2 = dist2(ox, oy, px, py);
  if (d2 > radius * radius) return false;
  const a = Math.atan2(py - oy, px - ox);
  if (Math.abs(angleDelta(facing, a)) > halfFov) return false;
  return lineOfSight(ox, oy, px, py, segs);
}

/** Sweep a moving circle against rectangles, one axis at a time. */
export function moveWithCollision(x, y, r, dx, dy, rects) {
  let nx = x + dx;
  for (const rc of rects) {
    if (!circleRect(nx, y, r, rc)) continue;
    nx = dx > 0 ? rc[0] - r - 0.01 : rc[0] + rc[2] + r + 0.01;
  }
  let ny = y + dy;
  for (const rc of rects) {
    if (!circleRect(nx, ny, r, rc)) continue;
    ny = dy > 0 ? rc[1] - r - 0.01 : rc[1] + rc[3] + r + 0.01;
  }
  return [nx, ny];
}

/** Deterministic value noise, used for floor grime and wall grain. */
export function hash2(x, y) {
  let h = x * 374761393 + y * 668265263;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}
