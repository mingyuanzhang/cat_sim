import * as THREE from 'three';
import { buildLevel, WINDOW, ROOM } from './level.js';
import { createCat, updateCat } from './cat.js';
import { createProps, swatProps, updateProps } from './props.js';
import { createMouse, updateMouse, pawsOnMouse, strikeMiss, MOUSE_R } from './mouse.js';
import { makeWhiskers, senseWhiskers } from './whiskers.js';
import { buildScene, shatterMesh, setLights } from './render.js';
import { createVision } from './vision.js';
import { createAudio } from './audio.js';
import { drawWhiskers, drawTarget, HUD_MODES } from './hud.js';

const level = buildLevel();
const world = level.world;
const props = level.propsState = createProps(level.props);
const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
const R3 = buildScene(level), camera = R3.camera;
const vision = createVision(renderer, camera);
const audio = createAudio();
const cat = createCat(level.start.x, level.start.y, level.start.z, level.start.yaw);
const mouse = createMouse(level.mouse);
const whiskers = makeWhiskers();
const hud = document.getElementById('hud'), g = hud.getContext('2d');
const statusEl = document.getElementById('status'), msgEl = document.getElementById('msg'), startEl = document.getElementById('start');

let forwardness = 0, feltT = 9, missCD = 0, time = 0, hudMode = 0, caught = 0, broken = 0, msgT = 0, started = false;
const bird = { state: 'ledge', t: 2, home: R3.bird.position.clone(), vy: 0, chirpT: 3 };

// ---------- input ----------
const keys = new Set(), pressed = new Set();
let rmb = false, lmbPressed = false;
document.addEventListener('keydown', e => {
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  if (!keys.has(e.code)) pressed.add(e.code);
  keys.add(e.code);
  if (e.code === 'KeyH') { hudMode = (hudMode + 1) % 3; flash('Whiskers: ' + HUD_MODES[hudMode], 1.2); }
  if (e.code === 'KeyL') setLights(R3.lights, !R3.lights.on);
  if (e.code === 'KeyB') { const u = vision.uniforms.blurOn; u.value = u.value ? 0 : 1; flash(u.value ? 'Cat eyes' : 'Near blur off (human eyes)', 1.2); }
});
document.addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
const canvas = renderer.domElement;
document.addEventListener('mousemove', e => {
  if (document.pointerLockElement !== canvas) return;
  cat.yaw -= e.movementX * 0.0022; cat.pitch = Math.max(-1.25, Math.min(0.95, cat.pitch - e.movementY * 0.0022));
});
document.addEventListener('mousedown', e => { if (e.button === 2) rmb = true; if (e.button === 0 && document.pointerLockElement === canvas) lmbPressed = true; });
document.addEventListener('mouseup', e => { if (e.button === 2) rmb = false; });
document.addEventListener('contextmenu', e => e.preventDefault());
startEl.addEventListener('click', () => { startEl.style.display = 'none'; started = true; audio.init(); canvas.requestPointerLock?.(); });
canvas.addEventListener('click', () => { if (started && document.pointerLockElement !== canvas) canvas.requestPointerLock?.(); });

function readInput() {
  const k = c => keys.has(c), once = c => pressed.has(c);
  const inp = {
    fwd: (k('KeyW') ? 1 : 0) - (k('KeyS') ? 1 : 0), strafe: (k('KeyD') ? 1 : 0) - (k('KeyA') ? 1 : 0),
    run: k('ShiftLeft') || k('ShiftRight'), stalk: rmb || k('KeyF'), crouchToggle: once('KeyC'), sit: once('KeyX'),
    jump: k('Space'), swat: once('KeyE') || lmbPressed,
  };
  pressed.clear(); lmbPressed = false;
  return inp;
}

function flash(text, secs = 2) { msgEl.textContent = text; msgEl.style.opacity = 1; msgT = secs; }

// ---------- simulation ----------
// whiskers felt the mouse within the last moment -> they steer the strike
function catchMouse(how, quiet = false) {
  const guided = feltT < 0.35;
  if (!pawsOnMouse(mouse, cat, guided)) {
    if (!quiet && mouse.visible && mouse.state !== 'caught' && missCD <= 0 && cat.y < 0.12 && strikeMiss(mouse, cat) < 0.16) {
      flash(guided ? 'Just missed.' : 'Missed: too close to see. Feel for it first.', 1.6); missCD = 0.6;
    }
    return false;
  }
  caught++; mouse.state = 'caught'; mouse.timer = 3; mouse.visible = false;
  flash(`${how} Caught it! (${caught})${guided ? ' Your whiskers found it.' : ' A lucky blind strike.'}`, 2.5);
  return true;
}

function step(dt, inp) {
  time += dt; feltT += dt; missCD -= dt;
  mouse.dark = !R3.lights.on;
  const turn = (keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0);
  const look = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);
  cat.yaw += turn * dt * 1.8; cat.pitch = Math.max(-1.25, Math.min(0.95, cat.pitch + look * dt * 1.2));
  updateCat(cat, inp, world, dt);
  const noises = [];
  for (const ev of cat.events) {
    if (ev.loud > 0) noises.push({ x: cat.x, y: cat.y, z: cat.z, loud: ev.loud });
    audio.cat(ev);
    if (ev.type === 'swat') { swatProps(props, cat); catchMouse('Swat!'); }
    if (ev.type === 'land') catchMouse(ev.kind === 'pounce' ? 'Pounce!' : 'Landed on it!');
  }
  if (cat.mode === 'air' && cat.airKind !== 'fall') catchMouse('Pounce!', true);
  const pe = [];
  updateProps(props, world, cat, dt, pe);
  for (const e of pe) {
    audio.prop(e);
    noises.push({ x: e.prop.x, y: e.prop.y, z: e.prop.z, loud: e.loud });
    if (e.type === 'shatter') { shatterMesh(R3.propMeshes[e.prop.id], e.prop); broken++; flash(`Crash! The ${e.prop.kind} is in pieces.`, 2); }
  }
  forwardness += ((cat.posture === 'crouch' || cat.charging ? 1 : 0) - forwardness) * Math.min(1, dt * 6);
  const spheres = props.filter(p => !p.broken).map(p => ({ x: p.x, y: p.y, z: p.z, r: p.r, what: 'prop' }));
  if (mouse.visible) spheres.push({ x: mouse.x, y: 0.025, z: mouse.z, r: MOUSE_R + 0.002, what: 'mouse' });
  senseWhiskers(whiskers, cat, world, spheres, forwardness, mouse);
  const felt = whiskers.some(w => w.what === 'mouse');
  if (felt) feltT = 0;
  updateMouse(mouse, cat, dt, noises, felt);
  for (const ev of mouse.events) audio.mouse(ev, mouse);
  if (mouse.state === 'startled' && mouse.why) { flash(mouse.why, 1.2); mouse.why = ''; }
  // eyebrow whiskers make the cat blink
  cat.blinkCD = Math.max(0, (cat.blinkCD || 0) - dt);
  if (cat.blinkCD <= 0 && whiskers.some(w => w.brow && w.d > 0.35 && w.was <= 0.05)) { cat.blinkT = 0.28; cat.blinkCD = 0.9; }   // on first touch only
  cat.blinkT = Math.max(0, (cat.blinkT || 0) - dt);
  for (const w of whiskers) {
    if (w.d > 0.05 && w.was <= 0.05) audio.brush(w, 0.08 + 0.22 * w.d);
    else if (w.d > 0.05 && (cat.speed > 0.02 || w.what === 'mouse')) { w.rub -= dt; if (w.rub <= 0) { audio.brush(w, 0.03 + 0.05 * w.d); w.rub = 0.09 + Math.random() * 0.06; } }
    w.was = w.d;
  }
  updateBird(dt);
  audio.listener(cat);
  if (msgT > 0) { msgT -= dt; if (msgT <= 0) msgEl.style.opacity = 0; }
}

function updateBird(dt) {
  const b = R3.bird;
  if (bird.state === 'ledge') {
    bird.t -= dt; bird.chirpT -= dt;
    if (bird.t <= 0) { bird.vy = 0.9; bird.t = 1 + Math.random() * 3; b.rotation.y = (Math.random() - 0.5) * 2.4; b.position.x = Math.max(WINDOW.x0 + 0.1, Math.min(WINDOW.x1 - 0.1, b.position.x + (Math.random() - 0.5) * 0.15)); }
    if (bird.chirpT <= 0) { audio.bird([b.position.x, b.position.y, b.position.z]); bird.chirpT = 3 + Math.random() * 6; }
    bird.vy -= 9.8 * dt; b.position.y = Math.max(bird.home.y, b.position.y + bird.vy * dt);
    const near = cat.z < ROOM.z0 + 0.6 && cat.x > WINDOW.x0 - 0.3 && cat.x < WINDOW.x1 + 0.3 && cat.y > 0.5;
    if (near && (cat.speed > 0.3 || cat.mode === 'air' || cat.swatT > 0.2)) { bird.state = 'away'; bird.t = 18; audio.bird([b.position.x, b.position.y, b.position.z]); flash('The bird flew off.', 1.5); }
  } else {
    bird.t -= dt;
    if (bird.t > 16) { b.position.y += dt * 1.5; b.position.z -= dt * 2; }
    else b.visible = false;
    if (bird.t <= 0) { bird.state = 'ledge'; b.visible = true; b.position.copy(bird.home); }
  }
}

// ---------- drawing ----------
const _v = new THREE.Vector3();
function place(dt) {
  for (let i = 0; i < props.length; i++) {
    const p = props[i], m = R3.propMeshes[i];
    m.position.set(p.x, p.y, p.z);
    if (!p.broken && p.spin > 0.05) { m.rotation.x += p.spin * dt; m.rotation.z += p.spin * dt * 0.6; }
    if (p.kind === 'ball' && !p.broken) { m.rotation.x += p.vz * dt / p.r; m.rotation.z -= p.vx * dt / p.r; }
  }
  R3.mouse.visible = mouse.visible;
  R3.mouse.position.set(mouse.x, mouse.speed > 0 ? Math.abs(Math.sin(time * 30)) * 0.004 : 0, mouse.z);
  R3.mouse.rotation.y = mouse.heading;
  // camera: head bob, landing dip, the butt-wiggle before a jump, scrambling
  const moving = cat.mode === 'ground' && cat.speed > 0.05;
  const bobAmp = cat.posture === 'crouch' ? 0.002 : cat.speed > 1.5 ? 0.012 : 0.004;
  const bob = moving ? Math.sin(cat.stepPhase * Math.PI * 2) * bobAmp : 0;
  const dip = -0.035 * (cat.landT / 0.25);
  camera.position.set(cat.x, cat.y + cat.eye + bob + dip, cat.z);
  const wiggle = cat.charging ? Math.sin(time * 22) * 0.012 * (0.3 + cat.charge) : 0;
  const roll = cat.mode === 'scramble' ? Math.sin(time * 25) * 0.05 : 0;
  camera.rotation.set(cat.pitch, cat.yaw + wiggle, roll);
  // front paws
  const swat = cat.swatT > 0 ? Math.sin((1 - cat.swatT / 0.3) * Math.PI) : 0;
  for (const p of R3.paws) {
    const s = p.userData.side;
    let pos = [s * 0.035, -0.115, -0.1];
    if (cat.posture === 'sit') pos = [s * 0.025, -0.22, -0.07];
    if (cat.posture === 'loaf') pos = [s * 0.03, -0.2, -0.05];
    if (cat.mode === 'air') pos = [s * 0.03, -0.07, -0.16];
    if (cat.mode === 'scramble') pos = [s * 0.04, -0.03 + Math.sin(time * 25 + s) * 0.02, -0.13];
    if (s === 1 && swat > 0) pos = [0.015, -0.115 + swat * 0.06, -0.1 - swat * 0.1];
    p.position.set(...pos);
  }
  vision.uniforms.blink.value = cat.blinkT > 0 ? Math.sin(cat.blinkT / 0.28 * Math.PI) : 0;
  vision.uniforms.time.value = time;
}

function drawOverlay() {
  const W = hud.width, H = hud.height;
  g.clearRect(0, 0, W, H);
  drawWhiskers(g, W, H, whiskers, forwardness, time, hudMode);
  const t = cat.target;
  if (t && t.p && (t.ok || cat.charging)) {
    _v.set(t.p[0], t.p[1] + 0.01, t.p[2]).project(camera);
    if (_v.z < 1 && Math.abs(_v.x) < 1.2 && Math.abs(_v.y) < 1.2)
      drawTarget(g, { sx: (_v.x + 1) / 2 * W, sy: (1 - _v.y) / 2 * H, dist: Math.hypot(t.p[0] - cat.x, t.p[1] - cat.y - cat.eye, t.p[2] - cat.z),
        ok: t.ok, reason: t.reason, charge: cat.charge, need: t.plan?.need ?? 1, charging: cat.charging }, time);
  }
  const where = cat.mode === 'air' ? 'in the air' : cat.mode === 'scramble' ? 'scrambling up' : `on the ${cat.groundName}${cat.y > 0.01 ? ` (${cat.y.toFixed(2)} m)` : ''}`;
  const pose = cat.charging ? 'gathering to jump' : cat.mode !== 'ground' ? '' : cat.posture === 'crouch' ? (cat.speed > 0.02 ? 'stalking' : 'crouched') : cat.posture === 'sit' ? 'sitting' : cat.posture === 'loaf' ? 'loafing' : cat.speed > 1.5 ? 'running' : cat.speed > 0.05 ? 'walking' : 'standing';
  const hint = R3.lights.on ? ' (the mouse waits for dark: L)' : '';
  statusEl.innerHTML = `${pose}${pose ? ' · ' : ''}${where}<br>mice caught: ${caught} · things broken: ${broken}<br><span class="dim">lamp ${R3.lights.on ? 'on' : 'off'}${hint} · ${HUD_MODES[hudMode]}</span>`;
}

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h); vision.resize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  hud.width = w; hud.height = h;
}
addEventListener('resize', resize); resize();

const FIXED = 1 / 120;
let last = performance.now(), acc = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  acc += dt;
  let inp = readInput();
  while (acc >= FIXED) {
    step(FIXED, inp);
    inp = { ...inp, crouchToggle: false, sit: false, swat: false };   // one-shot presses act once
    acc -= FIXED;
  }
  place(dt);
  vision.render(R3.scene);
  drawOverlay();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// for scripted checks
window.catSim = {
  cat, mouse, props, whiskers, world, keys, R3,
  get caught() { return caught; }, get broken() { return broken; },
  start() { startEl.style.display = 'none'; started = true; },
  place(x, y, z, yaw, pitch = cat.pitch) { Object.assign(cat, { x, y, z, yaw, pitch, vx: 0, vy: 0, vz: 0, mode: 'ground' }); },
  aim(p) { const dx = p[0] - cat.x, dy = p[1] - (cat.y + cat.eye), dz = p[2] - cat.z; cat.yaw = Math.atan2(-dx, -dz); cat.pitch = Math.atan2(dy, Math.hypot(dx, dz)); },
  putMouse(spot) { const path = level.mouse.spots[spot], at = path[path.length - 1]; Object.assign(mouse, { x: at[0], z: at[1], ax: at[0], az: at[1], shuffle: null, state: 'nibble', timer: 999, spot, trail: [level.mouse.HOME, ...path.slice(0, -1)], route: [], visible: true }); },
  press(code) { pressed.add(code); }, setLights: on => setLights(R3.lights, on),
};
