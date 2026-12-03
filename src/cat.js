// The cat's body: postures, gaits, jumping, falling, scrambling up edges.
// Feet position (x, y, z); the head sits `eye` above the feet.
import { clamp } from './world.js';

export const CAT = {
  R: 0.09,            // body radius seen from above
  SUPPORT: 0.045,     // how far past an edge the centre can go before falling
  STEP: 0.06,         // what the cat walks up without jumping
  G: 9.8,
  VMAX: 6.2,          // fastest launch: about a 1.5 m vertical leap
  posture: {
    stand: { body: 0.27, eye: 0.22 },
    crouch: { body: 0.16, eye: 0.13 },
    sit: { body: 0.34, eye: 0.31 },
    loaf: { body: 0.18, eye: 0.16 },
    air: { body: 0.2, eye: 0.19 },
  },
  speed: { crouch: 0.25, walk: 0.65, run: 2.8 },
  TAP: 0.18,          // a shorter Space press is a pounce/hop, longer is a charged jump
  CHARGE: 0.9,        // seconds from no charge to full
  SWEET: 0.09,        // how close the charge must be to what the jump needs
};

export function createCat(x, y, z, yaw = 0) {
  return { x, y, z, vx: 0, vy: 0, vz: 0, yaw, pitch: -0.05, posture: 'stand', crouchToggle: false,
    mode: 'ground', eye: CAT.posture.stand.eye, body: CAT.posture.stand.body, peakY: y, airKind: null,
    charging: false, holdT: 0, charge: 0, target: null, scramble: null, staggerT: 0, swatT: 0, landT: 0,
    stillT: 0, speed: 0, stepPhase: 0, bumpCD: 0, groundName: 'floor', jumpK: 1, events: [] };
}

export const forward = c => [-Math.sin(c.yaw), -Math.cos(c.yaw)];
export const lookDir = c => { const cp = Math.cos(c.pitch); return [-Math.sin(c.yaw) * cp, Math.sin(c.pitch), -Math.cos(c.yaw) * cp]; };
export const eyePos = c => [c.x, c.y + c.eye, c.z];

// Ballistic arc from feet to feet that clears whatever is in between.
export function planJump(world, from, to) {
  const { G, VMAX, R } = CAT;
  const dx = to[0] - from[0], dz = to[2] - from[2], dist = Math.hypot(dx, dz), dh = to[1] - from[1];
  const hi = Math.max(from[1], to[1]);
  const obstacle = world.maxTopAlong(from, to, R * 0.8, hi + 0.6);
  let apex = Math.max(hi, obstacle) + 0.12 + 0.1 * Math.min(dist, 1.5);
  const ceil = Math.min(world.ceilingAt(from[0], from[2], R, from[1] + 0.01), world.ceilingAt(to[0], to[2], R, to[1] + 0.01));
  apex = Math.min(apex, ceil - CAT.posture.air.body - 0.01);
  if (apex < hi) apex = hi;
  const vy = Math.sqrt(2 * G * (apex - from[1]));
  const T = vy / G + Math.sqrt(2 * (apex - to[1]) / G);
  const vh = T > 0 ? dist / T : 0;
  const ux = dist > 1e-6 ? dx / dist : 0, uz = dist > 1e-6 ? dz / dist : 0;
  return { vx: ux * vh, vy, vz: uz * vh, T, dist, dh, apex, need: Math.hypot(vh, vy) / VMAX };
}

// Where the cat would land if it jumped at what it is looking at.
export function findJumpTarget(world, cat) {
  const { R, SUPPORT, STEP } = CAT;
  const o = [cat.x, cat.y + (cat.aimEye ?? cat.eye), cat.z], d = lookDir(cat);   // aim from where the eye was before crouching to spring
  const h = world.raycast(o, d, 3.5, { floor: true });
  if (!h) return null;
  const p = [o[0] + d[0] * h.t, 0, o[2] + d[2] * h.t];
  const hitY = o[1] + d[1] * h.t;
  let y;
  if (h.n[1] > 0.5) y = h.floor ? 0 : h.solid.y1;
  else if (h.solid && !h.solid.noStand && h.solid.y1 - hitY < 0.3 && h.n[1] === 0) {
    y = h.solid.y1; p[0] -= h.n[0] * R * 0.75; p[2] -= h.n[2] * R * 0.75;   // looking at the front edge: land just behind it
  } else if (h.solid && h.solid.noStand && h.solid.y1 - hitY < 0.3 && h.n[1] === 0) {
    // a low wall you can't stand on (box side, chair back): looking at its rim
    // means hop over it; looking lower down means land at its foot
    const s = h.solid, thick = h.n[0] ? s.x1 - s.x0 : s.z1 - s.z0;
    const over = [p[0] - h.n[0] * (thick + R * 1.1), p[2] - h.n[2] * (thick + R * 1.1)];
    const overY = world.groundAt(over[0], over[1], SUPPORT, s.y1);
    if (s.y1 - hitY < 0.07 && !world.pushOut(over[0], over[1], R, overY + STEP, overY + CAT.posture.crouch.body).hit) { p[0] = over[0]; p[2] = over[1]; y = overY; }
    else { p[0] += h.n[0] * R * 1.1; p[2] += h.n[2] * R * 1.1; y = world.groundAt(p[0], p[2], SUPPORT, hitY); }
  } else return { ok: false, p: [p[0], hitY, p[2]], reason: 'wall' };
  p[1] = y;
  const g = world.ground(p[0], p[2], SUPPORT, y + 0.01);
  if (Math.abs(g.y - y) > 0.02) return { ok: false, p, reason: 'edge' };
  if (world.ceilingAt(p[0], p[2], R * 0.8, y + 0.01) - y < CAT.posture.crouch.body) return { ok: false, p, reason: 'low' };
  const from = [cat.x, cat.y, cat.z];
  if (Math.hypot(p[0] - cat.x, p[2] - cat.z) < 0.22 && Math.abs(y - cat.y) < 0.08) return null;
  const plan = planJump(world, from, p);
  if (plan.dist > 2.6) return { ok: false, p, plan, reason: 'far', name: g.solid?.name || 'floor' };
  return { ok: plan.need <= 1, p, plan, reason: plan.need <= 1 ? '' : 'high', name: g.solid?.name || 'floor' };
}

function launch(cat, vx, vy, vz, kind) {
  Object.assign(cat, { vx, vy, vz, mode: 'air', airKind: kind, peakY: cat.y, posture: cat.posture === 'crouch' ? 'crouch' : 'stand' });
}

function release(cat, world) {
  const [fx, fz] = forward(cat);
  if (cat.holdT < CAT.TAP) {
    const pounce = cat.posture === 'crouch';
    launch(cat, fx * (pounce ? 2.3 : 1.3), pounce ? 1.5 : 2.0, fz * (pounce ? 2.3 : 1.3), pounce ? 'pounce' : 'hop');
    cat.events.push({ type: pounce ? 'pounce' : 'jump', loud: 0.12 });
    return;
  }
  const t = cat.target, c = cat.charge;
  if (t && t.ok) {
    const k = Math.abs(c - t.plan.need) <= CAT.SWEET ? 1 : clamp(c / t.plan.need, 0.55, 1.35);
    cat.jumpK = k;
    launch(cat, t.plan.vx * k, t.plan.vy * (1 + (k - 1) * 0.5), t.plan.vz * k, 'jump');
  } else {
    cat.jumpK = 1;
    launch(cat, fx * (1 + 2.5 * c), 1.2 + 3 * c, fz * (1 + 2.5 * c), 'jump');
  }
  cat.events.push({ type: 'jump', loud: 0.1 });
}

// One step of simulation. inp: { fwd, strafe, run, stalk, crouchToggle, sit, jump, swat }
export function updateCat(cat, inp, world, dt) {
  const { R, STEP, SUPPORT, G } = CAT;
  cat.events.length = 0;
  if (inp.crouchToggle) cat.crouchToggle = !cat.crouchToggle;
  const moving = !!(inp.fwd || inp.strafe);
  if (cat.mode === 'ground') {
    if (inp.sit) cat.posture = cat.posture === 'sit' ? 'loaf' : cat.posture === 'loaf' ? 'stand' : 'sit';
    if (moving && (cat.posture === 'sit' || cat.posture === 'loaf')) cat.posture = 'stand';
    if (cat.posture === 'stand' || cat.posture === 'crouch') cat.posture = cat.crouchToggle || inp.stalk ? 'crouch' : 'stand';
  }
  if (!cat.charging) cat.aimEye = cat.eye;
  cat.target = cat.mode === 'ground' && cat.posture !== 'sit' && cat.posture !== 'loaf' ? findJumpTarget(world, cat) : null;

  if (cat.mode === 'ground' && cat.staggerT <= 0) {
    if (inp.jump) { if (!cat.charging) { cat.charging = true; cat.holdT = 0; } cat.holdT += dt; cat.charge = clamp((cat.holdT - 0.12) / CAT.CHARGE, 0, 1); }
    else if (cat.charging) { cat.charging = false; release(cat, world); cat.charge = 0; }
  } else { cat.charging = false; cat.charge = 0; }

  cat.swatT = Math.max(0, cat.swatT - dt);
  if (inp.swat && cat.swatT <= 0 && cat.mode !== 'scramble') { cat.swatT = 0.3; cat.events.push({ type: 'swat', loud: 0.05 }); }
  cat.staggerT = Math.max(0, cat.staggerT - dt);
  cat.landT = Math.max(0, cat.landT - dt);
  cat.bumpCD = Math.max(0, cat.bumpCD - dt);
  const px = cat.x, pz = cat.z;

  if (cat.mode === 'ground') {
    const pose = CAT.posture[cat.charging ? 'crouch' : cat.posture];
    let sp = cat.posture === 'crouch' ? CAT.speed.crouch : inp.run ? CAT.speed.run : CAT.speed.walk;
    if (cat.charging || cat.posture === 'sit' || cat.posture === 'loaf' || cat.staggerT > 0) sp = 0;
    const [fx, fz] = forward(cat), rx = -fz, rz = fx;
    let wx = fx * (inp.fwd || 0) + rx * (inp.strafe || 0), wz = fz * (inp.fwd || 0) + rz * (inp.strafe || 0);
    const wl = Math.hypot(wx, wz); if (wl > 0) { wx = wx / wl * sp; wz = wz / wl * sp; }
    const acc = Math.min(1, dt * (inp.run ? 5 : 12));
    cat.vx += (wx - cat.vx) * acc; cat.vz += (wz - cat.vz) * acc;
    const want = [cat.x + cat.vx * dt, cat.z + cat.vz * dt];
    const r = world.pushOut(want[0], want[1], R, cat.y + STEP, cat.y + CAT.posture.crouch.body);
    if (r.hit && Math.hypot(cat.vx, cat.vz) > 1.2 && cat.bumpCD <= 0) { cat.events.push({ type: 'bump', loud: 0.45 }); cat.bumpCD = 0.5; }
    cat.x = r.x; cat.z = r.z;
    const g = world.ground(cat.x, cat.z, SUPPORT, cat.y + STEP);
    if (g.y > cat.y) cat.y = g.y;
    cat.groundName = g.solid?.name || 'floor';
    if (g.y < cat.y - 0.02) { cat.mode = 'air'; cat.vy = 0; cat.peakY = cat.y; cat.airKind = 'fall'; }
    const avail = world.ceilingAt(cat.x, cat.z, R, cat.y + 0.01) - cat.y;
    cat.body = Math.min(pose.body, avail - 0.005);
    cat.eye += (Math.min(pose.eye, avail - 0.04) - cat.eye) * Math.min(1, dt * 10);
    // paw steps make noise depending on gait
    cat.speed = Math.hypot(cat.x - px, cat.z - pz) / Math.max(dt, 1e-5);
    cat.stepPhase += cat.speed * dt / (inp.run ? 0.45 : 0.22);
    if (cat.stepPhase >= 1) { cat.stepPhase -= 1; cat.events.push({ type: 'step', loud: cat.posture === 'crouch' ? 0.015 : inp.run ? 0.5 : 0.08 }); }
    cat.stillT = cat.speed < 0.02 && !cat.charging ? cat.stillT + dt : 0;
  } else if (cat.mode === 'air') {
    cat.body = CAT.posture.air.body;
    cat.eye += (CAT.posture.air.eye - cat.eye) * Math.min(1, dt * 10);
    cat.vy -= G * dt;
    let nx = cat.x + cat.vx * dt, nz = cat.z + cat.vz * dt, ny = cat.y + cat.vy * dt;
    const r = world.pushOut(nx, nz, R, ny + 0.03, ny + cat.body);
    if (r.hit) {
      const s = r.hit, below = s.y1 - ny;
      if (!s.noStand && below > 0 && below < 0.38 && cat.vy < 3) {
        // claws catch the edge: haul up onto the top
        const ix = nx - r.x, iz = nz - r.z, il = Math.hypot(ix, iz) || 1;
        let tx = r.x + ix / il * (R + 0.04), tz = r.z + iz / il * (R + 0.04);
        tx = clamp(tx, s.x0 + 0.01, s.x1 - 0.01); tz = clamp(tz, s.z0 + 0.01, s.z1 - 0.01);
        cat.scramble = { from: [r.x, ny, r.z], to: [tx, s.y1, tz], t: 0, dur: 0.3 + below * 1.2, name: s.name };
        cat.mode = 'scramble'; cat.vx = cat.vy = cat.vz = 0;
        cat.events.push({ type: 'scramble', loud: 0.35 });
        cat.x = r.x; cat.z = r.z; cat.y = ny;
        return;
      }
      cat.vx *= -0.2; cat.vz *= -0.2;
      if (cat.bumpCD <= 0) { cat.events.push({ type: 'bump', loud: 0.3 }); cat.bumpCD = 0.3; }
      nx = r.x; nz = r.z;
    }
    const ceil = world.ceilingAt(nx, nz, R * 0.9, cat.y + 0.02);
    if (ny + cat.body > ceil) { ny = ceil - cat.body; cat.vy = Math.min(cat.vy, 0); }
    cat.peakY = Math.max(cat.peakY, ny);
    const g = world.ground(nx, nz, SUPPORT, Math.max(cat.y, ny) + 0.001);
    cat.x = nx; cat.z = nz; cat.y = ny;
    if (cat.vy <= 0 && ny <= g.y) {
      cat.y = g.y; cat.mode = 'ground'; cat.groundName = g.solid?.name || 'floor';
      const drop = cat.peakY - cat.y, kind = cat.airKind;
      const keep = kind === 'pounce' ? 0.35 : cat.jumpK > 1.05 ? 0.5 : 0.1;
      cat.vx *= keep; cat.vz *= keep; cat.vy = 0; cat.airKind = null; cat.landT = 0.25;
      if (drop > 1.4) { cat.staggerT = 0.35; cat.events.push({ type: 'thump', loud: 0.7, drop }); }
      else cat.events.push({ type: 'land', loud: 0.05 + Math.max(0, drop - 0.3) * 0.25, drop, kind });
    }
  } else if (cat.mode === 'scramble') {
    const s = cat.scramble; s.t += dt;
    const u = clamp(s.t / s.dur, 0, 1), up = clamp(u / 0.7, 0, 1);
    cat.y = s.from[1] + (s.to[1] - s.from[1]) * (1 - (1 - up) ** 2);
    const along = clamp((u - 0.5) / 0.5, 0, 1);
    cat.x = s.from[0] + (s.to[0] - s.from[0]) * along; cat.z = s.from[2] + (s.to[2] - s.from[2]) * along;
    cat.eye += (CAT.posture.crouch.eye - cat.eye) * Math.min(1, dt * 10);
    if (Math.random() < dt * 12) cat.events.push({ type: 'claw', loud: 0.15 });
    if (u >= 1) { cat.mode = 'ground'; cat.y = s.to[1]; cat.groundName = s.name; cat.scramble = null; cat.posture = 'stand'; cat.peakY = cat.y; }
  }
}
