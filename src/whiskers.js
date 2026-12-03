// Whiskers: 8 on each side of the muzzle (2 rows of 4) and one above each eye.
// Each is a short ray from the head. Result per whisker: d (how bent, 0..1),
// t (where along it the contact is, 0..1), what it touched, and air (tremble
// from a moving mouse nearby).

export function makeWhiskers() {
  const ws = [];
  for (const side of [-1, 1]) {
    for (let row = 0; row < 2; row++) for (let i = 0; i < 4; i++) ws.push({ side, row, i, brow: false, len: [0.12, 0.14, 0.15, 0.14][i],
      relax: { yaw: 40 + i * 18, pitch: row ? -8 : 4 }, fwd: { yaw: 16 + i * 10, pitch: row ? -32 : -16 }, d: 0, t: 1, what: null, air: 0, was: 0, rub: 0 });
    ws.push({ side, row: 0, i: 0, brow: true, len: 0.06, relax: { yaw: 30, pitch: 55 }, fwd: { yaw: 30, pitch: 55 }, d: 0, t: 1, what: null, air: 0, was: 0, rub: 0 });
  }
  return ws;
}

const rad = d => d * Math.PI / 180;

// headBasis: right, up, forward unit vectors from yaw/pitch
export function headBasis(yaw, pitch) {
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const f = [-Math.sin(yaw) * cp, sp, -Math.cos(yaw) * cp];
  const r = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  return { r, u, f };
}

// forwardness: 0 relaxed .. 1 swept forward (stalking). spheres: [{x,y,z,r,what}]
export function senseWhiskers(ws, cat, world, spheres, forwardness, mouse) {
  const { r, u, f } = headBasis(cat.yaw, cat.pitch);
  const eye = [cat.x, cat.y + cat.eye, cat.z];
  const toWorld = (l, add) => [0, 1, 2].map(k => (add ? add[k] : 0) + r[k] * l[0] + u[k] * l[1] - f[k] * l[2]);
  // the surface the cat stands on is not felt by whiskers
  const accept = (s, n) => !(n[1] > 0.5 && s.y1 <= cat.y + 0.03);
  for (const w of ws) {
    const yaw = rad(w.relax.yaw + (w.fwd.yaw - w.relax.yaw) * forwardness);
    const pit = rad(w.relax.pitch + (w.fwd.pitch - w.relax.pitch) * forwardness);
    const lo = w.brow ? [w.side * 0.022, 0.012, -0.012] : [w.side * 0.012, -0.045, -0.05];
    const ld = [w.side * Math.sin(yaw) * Math.cos(pit), Math.sin(pit), -Math.cos(yaw) * Math.cos(pit)];
    const o = toWorld(lo, eye), d = toWorld(ld);
    let t = 1, what = null;
    const h = world.raycast(o, d, w.len, { accept });
    if (h) { t = h.t / w.len; what = 'solid'; }
    for (const s of spheres) {
      const m = [s.x - o[0], s.y - o[1], s.z - o[2]];
      const b = m[0] * d[0] + m[1] * d[1] + m[2] * d[2], c = m[0] * m[0] + m[1] * m[1] + m[2] * m[2] - s.r * s.r, disc = b * b - c;
      if (disc <= 0) continue;
      const hitT = (b - Math.sqrt(disc)) / w.len;
      if (hitT > 0 && hitT < t) { t = hitT; what = s.what; }
    }
    w.t = t; w.what = what;
    w.d = what ? Math.min(1, (1 - t) * 1.6 + 0.15) : 0;
    w.air = 0;
    if (mouse && mouse.visible && mouse.speed > 0.05 && !w.brow && cat.y < 0.3) {
      const dx = mouse.x - cat.x, dz = mouse.z - cat.z, dist = Math.hypot(dx, dz);
      const localX = dx * r[0] + dz * r[2];
      if (dist < 0.7) w.air = (1 - dist / 0.7) ** 2 * (localX * w.side > -0.03 ? 1 : 0.25) * Math.min(1, mouse.speed / 0.4);
    }
  }
}
