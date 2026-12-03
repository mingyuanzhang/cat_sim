// The physical world: axis-aligned solid boxes. Every box is something to
// bump into, and its top is something to stand on (unless noStand).
// Plain math, no rendering, so it runs under node --test.

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const EPS = 1e-4;

function circleBox(x, z, r, s) {
  const dx = x - clamp(x, s.x0, s.x1), dz = z - clamp(z, s.z0, s.z1);
  return dx * dx + dz * dz < r * r || (r === 0 && dx === 0 && dz === 0);
}

export class World {
  constructor() { this.solids = []; }
  add(s) { this.solids.push(s); return s; }

  // Highest standable top under the footprint, at or below maxY. Floor is y = 0.
  ground(x, z, rs, maxY) {
    let y = 0, solid = null;
    for (const s of this.solids) {
      if (s.noStand || s.y1 > maxY + EPS || s.y1 <= y) continue;
      if (circleBox(x, z, rs, s)) { y = s.y1; solid = s; }
    }
    return { y, solid };
  }
  groundAt(x, z, rs, maxY) { return this.ground(x, z, rs, maxY).y; }

  // Lowest underside above minY over the footprint.
  ceilingAt(x, z, r, minY) {
    let c = Infinity;
    for (const s of this.solids) if (s.y0 >= minY - EPS && s.y0 < c && circleBox(x, z, r, s)) c = s.y0;
    return c;
  }

  // Push a vertical cylinder (circle r, from yLo to yHi) out of every box it overlaps.
  pushOut(x, z, r, yLo, yHi) {
    let hit = null;
    for (let k = 0; k < 3; k++) {
      let moved = false;
      for (const s of this.solids) {
        if (s.y1 <= yLo + EPS || s.y0 >= yHi - EPS) continue;
        const qx = clamp(x, s.x0, s.x1), qz = clamp(z, s.z0, s.z1);
        const dx = x - qx, dz = z - qz, d = Math.hypot(dx, dz);
        if (d >= r) continue;
        hit = s; moved = true;
        if (d > 1e-6) { x = qx + dx / d * r; z = qz + dz / d * r; }
        else {
          const pen = [x - s.x0, s.x1 - x, z - s.z0, s.z1 - z], i = pen.indexOf(Math.min(...pen));
          if (i === 0) x = s.x0 - r; else if (i === 1) x = s.x1 + r; else if (i === 2) z = s.z0 - r; else z = s.z1 + r;
        }
      }
      if (!moved) break;
    }
    return { x, z, hit };
  }

  // Nearest hit along a ray. accept(solid, normal) can reject a hit (the next one counts).
  raycast(o, d, maxT, { floor = false, accept = null } = {}) {
    let best = null;
    for (const s of this.solids) {
      const h = rayBox(o, d, s);
      if (!h || h.t > maxT || (best && h.t >= best.t)) continue;
      if (accept && !accept(s, h.n)) continue;
      best = { t: h.t, n: h.n, solid: s };
    }
    if (floor && d[1] < 0) {
      const t = -o[1] / d[1];
      if (t >= 0 && t <= maxT && (!best || t < best.t)) best = { t, n: [0, 1, 0], solid: null, floor: true };
    }
    return best;
  }

  // Highest top among boxes the body would sweep over on a straight hop (ignores tall walls).
  maxTopAlong(a, b, r, below) {
    let top = 0;
    const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.05));
    for (const s of this.solids) {
      if (s.y1 <= top || s.y1 > below) continue;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        if (circleBox(a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t, r, s)) { top = s.y1; break; }
      }
    }
    return top;
  }
}

function rayBox(o, d, s) {
  let t0 = -Infinity, t1 = Infinity, n = null;
  const lo = [s.x0, s.y0, s.z0], hi = [s.x1, s.y1, s.z1];
  for (let a = 0; a < 3; a++) {
    if (Math.abs(d[a]) < 1e-9) { if (o[a] < lo[a] || o[a] > hi[a]) return null; continue; }
    let ta = (lo[a] - o[a]) / d[a], tb = (hi[a] - o[a]) / d[a], sign = -1;
    if (ta > tb) { [ta, tb] = [tb, ta]; sign = 1; }
    if (ta > t0) { t0 = ta; n = [0, 0, 0]; n[a] = sign; }
    t1 = Math.min(t1, tb);
    if (t0 > t1) return null;
  }
  if (t0 < 0 || !n) return null;   // starting inside: ignore
  return { t: t0, n };
}
