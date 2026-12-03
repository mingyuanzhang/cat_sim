// Small loose things: cups, a ball, a pen. Treated as balls of radius r
// (y is the centre). Paws swat them, bodies shove them, fragile ones break.
import { CAT, forward } from './cat.js';

const KINDS = {
  cup: { r: 0.04, mass: 0.25, bounce: 0.2, fric: 7, fragile: true },
  mug: { r: 0.045, mass: 0.35, bounce: 0.2, fric: 7, fragile: true },
  vase: { r: 0.055, mass: 0.5, bounce: 0.15, fric: 8, fragile: true },
  ball: { r: 0.035, mass: 0.05, bounce: 0.55, fric: 0.5, fragile: false },
  pen: { r: 0.015, mass: 0.02, bounce: 0.3, fric: 3, fragile: false },
};

export function createProps(specs) {
  return specs.map((s, id) => ({ id, ...KINDS[s.kind], kind: s.kind, x: s.x, y: s.y + KINDS[s.kind].r, z: s.z, vx: 0, vy: 0, vz: 0, resting: true, broken: false, spin: 0 }));
}

// Paw strike in front of the cat. Returns props hit.
export function swatProps(props, cat) {
  const [fx, fz] = forward(cat), rx = -fz, rz = fx;
  const px = cat.x + fx * 0.17, pz = cat.z + fz * 0.17, lo = cat.y - 0.02, hi = cat.y + 0.28;
  const hit = [];
  for (const p of props) {
    if (p.broken || p.y + p.r < lo || p.y - p.r > hi) continue;
    if (Math.hypot(p.x - px, p.z - pz) > 0.12 + p.r) continue;
    const push = 1.6 / Math.sqrt(p.mass / 0.25);
    p.vx += fx * push + rx * push * 0.3; p.vz += fz * push + rz * push * 0.3; p.vy += 0.6;
    p.resting = false; p.spin = 8; hit.push(p);
  }
  return hit;
}

export function updateProps(props, world, cat, dt, events) {
  for (const p of props) {
    if (p.broken) continue;
    // the cat's body shoves things it walks into
    const dx = p.x - cat.x, dz = p.z - cat.z, d = Math.hypot(dx, dz), m = CAT.R + p.r;
    if (d < m && d > 1e-6 && p.y - p.r < cat.y + cat.body && p.y + p.r > cat.y + 0.01) {
      p.x = cat.x + dx / d * m; p.z = cat.z + dz / d * m;
      p.vx += dx / d * 0.5 + cat.vx * 0.5; p.vz += dz / d * 0.5 + cat.vz * 0.5; p.resting = false;
    }
    if (p.resting) {
      if (world.groundAt(p.x, p.z, p.r * 0.4, p.y - p.r + 0.01) < p.y - p.r - 0.005) p.resting = false;
      else continue;
    }
    const bottom = p.y - p.r;
    p.vy -= CAT.G * dt;
    let nx = p.x + p.vx * dt, nz = p.z + p.vz * dt, ny = p.y + p.vy * dt;
    const r = world.pushOut(nx, nz, p.r, ny - p.r + 0.01, ny + p.r);
    if (r.hit) {
      let n0 = r.x - nx, n1 = r.z - nz; const nl = Math.hypot(n0, n1) || 1; n0 /= nl; n1 /= nl;
      const vn = p.vx * n0 + p.vz * n1;
      if (vn < 0) { p.vx -= 1.4 * vn * n0; p.vz -= 1.4 * vn * n1; if (-vn > 1) events.push({ type: 'impact', prop: p, speed: -vn, loud: 0.15 }); }
      nx = r.x; nz = r.z;
    }
    const g = world.groundAt(nx, nz, p.r * 0.4, bottom + 0.001);
    p.x = nx; p.z = nz; p.y = ny;
    if (ny - p.r <= g) {
      p.y = g + p.r;
      const impact = -p.vy;
      if (p.fragile && impact > 2.6) { p.broken = true; p.vx = p.vz = p.vy = 0; events.push({ type: 'shatter', prop: p, loud: 1.4 }); continue; }
      if (impact > 1.2) events.push({ type: 'impact', prop: p, speed: impact, loud: Math.min(0.6, impact * 0.12) });
      p.vy = impact > 0.8 ? impact * p.bounce : 0;
      const f = Math.exp(-p.fric * dt);
      p.vx *= f; p.vz *= f;
      if (Math.hypot(p.vx, p.vz) < 0.02 && p.vy === 0) { p.vx = p.vz = 0; p.resting = true; }
    }
    p.spin *= Math.exp(-2 * dt);
  }
}
