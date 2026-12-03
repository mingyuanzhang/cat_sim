// The mouse: lives in the wall and only comes out in the dark. Runs out to
// crumbs, nibbles (shuffling about a little), runs back. It hears noises, sees
// a cat moving at floor level in front of it, and feels whiskers that rest on
// it too long. It does not look up.
import { forward } from './cat.js';

export const MOUSE_R = 0.03;

export function createMouse(spec) {
  return { x: spec.HOME[0], z: spec.HOME[1], heading: 0, state: 'home', timer: 3, route: [], trail: [], speed: 0,
    visible: false, dark: false, ax: 0, az: 0, shuffle: null, startleT: 0, touchT: 0, soundT: 0, spot: null, why: '', spec, events: [] };
}

function startle(m, why) {
  if (m.state !== 'out' && m.state !== 'nibble' && m.state !== 'back') return;
  m.state = 'startled'; m.startleT = 0.35; m.why = why;
  m.events.push({ type: 'squeak' });
}

// noises: [{x, y, z, loud}] heard this frame; touched: a whisker is on the mouse
export function updateMouse(m, cat, dt, noises, touched, rnd = Math.random) {
  m.events.length = 0;
  const { HOME, EXIT, spots } = m.spec;
  m.visible = m.state !== 'home' && m.state !== 'caught';
  if (m.state === 'caught') { m.timer -= dt; if (m.timer <= 0) Object.assign(m, { state: 'home', timer: 5, x: HOME[0], z: HOME[1] }); return; }
  if (m.state === 'home') {
    m.speed = 0; m.timer -= dt;
    if (m.timer <= 0) {
      // won't come out with a cat sitting right by the hole
      if (Math.hypot(cat.x - EXIT[0], cat.z - EXIT[1]) < 1.0 && cat.y < 0.3) { m.timer = 1; return; }
      if (!m.dark) { m.timer = 1; return; }   // waits for the lights to go out
      const names = Object.keys(spots);
      m.spot = names[Math.floor(rnd() * names.length)];
      m.trail = [HOME]; m.route = spots[m.spot].slice(); m.state = 'out';
    }
    return;
  }
  if (m.state === 'startled') {
    m.speed = 0; m.startleT -= dt;
    if (m.startleT <= 0) { m.route = [...m.trail].reverse(); m.state = 'flee'; }
    return;
  }
  if (m.state === 'nibble') {
    m.speed = 0; m.timer -= dt; m.soundT -= dt;
    if (m.soundT <= 0 && !m.shuffle) { m.events.push({ type: 'nibble' }); m.soundT = 0.12 + rnd() * 0.35; }
    if (rnd() < dt * 0.4) m.heading += (rnd() - 0.5) * 1.5;
    // shuffles a few centimetres between crumbs, so where you last saw it is not where it is
    if (!m.shuffle && rnd() < dt * 0.5) { const a = rnd() * 6.2832, r = 0.02 + rnd() * 0.04; m.shuffle = [m.ax + Math.cos(a) * r, m.az + Math.sin(a) * r]; }
    if (m.shuffle) {
      const dx = m.shuffle[0] - m.x, dz = m.shuffle[1] - m.z, d = Math.hypot(dx, dz), st = Math.min(d, 0.18 * dt);
      if (d > 1e-4) { m.x += dx / d * st; m.z += dz / d * st; m.heading = Math.atan2(-dx, -dz); m.speed = 0.18; }
      if (d < 0.003) m.shuffle = null;
    }
    if (m.timer <= 0) { m.route = [...m.trail].reverse(); m.state = 'back'; }
  } else {
    const sp = m.state === 'flee' ? 1.1 : 0.32, tgt = m.route[0];
    if (!tgt) {
      if (m.state === 'out') { m.state = 'nibble'; m.timer = 8 + rnd() * 10; m.ax = m.x; m.az = m.z; m.shuffle = null; }
      else { m.timer = m.state === 'flee' ? 9 : 4 + rnd() * 5; m.state = 'home'; m.trail = []; m.visible = false; }
    } else {
      const dx = tgt[0] - m.x, dz = tgt[1] - m.z, d = Math.hypot(dx, dz), step = Math.min(d, sp * dt);
      m.speed = sp;
      if (d > 1e-4) { m.x += dx / d * step; m.z += dz / d * step; m.heading = Math.atan2(-dx, -dz); }
      if (d < 0.01) { if (m.state === 'out') m.trail.push(tgt); else m.trail.pop(); m.route.shift(); }
      m.soundT -= dt;
      if (m.soundT <= 0) { m.events.push({ type: m.state === 'flee' ? 'scurry' : 'patter' }); m.soundT = m.state === 'flee' ? 0.04 : 0.09; }
    }
  }
  if (m.state === 'out' || m.state === 'nibble' || m.state === 'back') {
    if (!m.dark) startle(m, 'The light scared it.');
    for (const n of noises) if (Math.hypot(n.x - m.x, n.y, n.z - m.z) < n.loud * 3) { startle(m, 'It heard you.'); break; }
    const dx = cat.x - m.x, dz = cat.z - m.z, dist = Math.hypot(dx, dz);
    if (dist < (m.dark ? 0.6 : 1.0) && cat.y < 0.3 && cat.speed > 0.05) {
      const fx = -Math.sin(m.heading), fz = -Math.cos(m.heading);
      if ((fx * dx + fz * dz) / dist > 0.4) startle(m, 'It saw you move.');
    }
    if (touched) { m.touchT += dt; if (m.touchT > 0.45) startle(m, 'It felt your whiskers.'); } else m.touchT = Math.max(0, m.touchT - dt);
  }
}

// Paws land on the mouse? (during a swat, pounce or jump). Up close the cat
// can't see it, so the strike only finds it if the whiskers had just felt it
// (they swing forward and steer the paws); otherwise it's a blind guess that
// must be almost dead on.
export const REACH = { guided: 0.1, blind: 0.035 };
export function strikeMiss(m, cat) {
  const [fx, fz] = forward(cat);
  return Math.hypot(m.x - (cat.x + fx * 0.14), m.z - (cat.z + fz * 0.14));
}
export function pawsOnMouse(m, cat, guided = false) {
  if (!m.visible || m.state === 'caught' || cat.y >= 0.12) return false;
  return strikeMiss(m, cat) < (guided ? REACH.guided : REACH.blind);
}
