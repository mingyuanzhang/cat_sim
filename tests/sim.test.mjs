import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLevel } from '../src/level.js';
import { CAT, createCat, updateCat, findJumpTarget } from '../src/cat.js';
import { createProps, swatProps, updateProps } from '../src/props.js';
import { MOUSE_R, createMouse, updateMouse, pawsOnMouse } from '../src/mouse.js';
import { makeWhiskers, senseWhiskers } from '../src/whiskers.js';

const DT = 1 / 60;
function sim(cat, world, inp, secs) { for (let t = 0; t < secs; t += DT) updateCat(cat, inp, world, DT); }
function aimAt(cat, p) {
  const dx = p[0] - cat.x, dy = p[1] - (cat.y + cat.eye), dz = p[2] - cat.z;
  cat.yaw = Math.atan2(-dx, -dz); cat.pitch = Math.atan2(dy, Math.hypot(dx, dz));
}
// Look at a spot, hold Space for exactly the charge the jump needs, release, wait.
function jumpTo(cat, world, p, { chargeError = 0, aim = p } = {}) {
  aimAt(cat, aim);
  updateCat(cat, {}, world, DT);
  const t = findJumpTarget(world, cat);
  assert.ok(t && t.ok, `target ok (${t && t.reason})`);
  const hold = 0.12 + (t.plan.need + chargeError) * CAT.CHARGE;
  sim(cat, world, { jump: true }, hold);
  sim(cat, world, {}, 2.5);
  return t;
}
const fresh = (x, y, z) => { const { world } = buildLevel(); const cat = createCat(x, y, z); updateCat(cat, {}, world, DT); return { world, cat }; };

test('walking into the wall under the window stops at the wall', () => {
  const { world, cat } = fresh(0.6, 0, 0.6);
  sim(cat, world, { fwd: 1 }, 6);
  assert.ok(Math.abs(cat.z - (-3.0 + CAT.R)) < 0.01, `z=${cat.z}`);
  assert.equal(cat.y, 0);
});

test('jumps onto the sofa seat from the floor', () => {
  const { world, cat } = fresh(-1.9, 0, -1.75);
  jumpTo(cat, world, [-1.9, 0.42, -2.45]);
  assert.equal(cat.mode, 'ground'); assert.ok(Math.abs(cat.y - 0.42) < 1e-6, `y=${cat.y}`); assert.equal(cat.groundName, 'sofa seat');
});

test('chains counter -> fridge -> cabinets', () => {
  const { world, cat } = fresh(2.3, 0, -0.5);
  jumpTo(cat, world, null, { aim: [2.9, 0.88, -0.5] });   // taller than the cat's eye: look at the top edge
  assert.equal(cat.groundName, 'counter');
  jumpTo(cat, world, null, { aim: [cat.x - 0.03, 1.78, 0.5] });
  assert.equal(cat.groundName, 'fridge');
  jumpTo(cat, world, null, { aim: [3.3, 2.18, 0.4] });
  assert.equal(cat.groundName, 'cabinets'); assert.ok(Math.abs(cat.y - 2.2) < 1e-6);
});

test('a weak jump falls short: scrambles up the edge or drops back', () => {
  const { world, cat } = fresh(2.3, 0, -0.5);
  let scrambled = false;
  aimAt(cat, [3.0, 0.9, -0.5]); updateCat(cat, {}, world, DT);
  const t = findJumpTarget(world, cat);
  sim(cat, world, { jump: true }, 0.12 + (t.plan.need - 0.2) * CAT.CHARGE);
  for (let i = 0; i < 150; i++) { updateCat(cat, {}, world, DT); if (cat.mode === 'scramble') scrambled = true; }
  assert.ok(scrambled || cat.y === 0, 'short jump does not land cleanly in mid-air');
});

test('cannot leap from the floor to the top of the bookshelf', () => {
  const { world, cat } = fresh(-2.6, 0, 0.45);
  aimAt(cat, [-3.3, 2.0, 0.45]); updateCat(cat, {}, world, DT);
  const t = findJumpTarget(world, cat);
  assert.ok(!t || !t.ok);
});

test('dresser -> wall shelf -> bookshelf top (the cat highway)', () => {
  const { world, cat } = fresh(-2.6, 0, 1.6);
  jumpTo(cat, world, null, { aim: [-3.05, 0.78, 1.6] });
  assert.equal(cat.groundName, 'dresser');
  jumpTo(cat, world, null, { aim: [-3.3, 1.38, 1.35] });
  assert.equal(cat.groundName, 'wall shelf');
  jumpTo(cat, world, null, { aim: [-3.3, 1.98, 0.9] });
  assert.equal(cat.groundName, 'bookshelf');
});

test('ducks under the bed automatically', () => {
  const { world, cat } = fresh(-1.5, 0, 1.5);
  cat.yaw = Math.PI;
  sim(cat, world, { fwd: 1 }, 1.5);
  assert.ok(cat.z > 2.0, `z=${cat.z}`);
  assert.ok(cat.eye < 0.14, `eye=${cat.eye}`);
  assert.ok(cat.body <= 0.17);
});

test('walking off the sofa seat falls to the floor', () => {
  const { world, cat } = fresh(-2.0, 0.42, -2.4);
  cat.yaw = Math.PI;
  sim(cat, world, { fwd: 1 }, 1.5);
  assert.equal(cat.y, 0); assert.equal(cat.mode, 'ground');
});

test('jumping into the open cardboard box', () => {
  const { world, cat } = fresh(-0.31, 0, 0.8);
  jumpTo(cat, world, null, { aim: [-0.31, 0.12, 1.83] });   // the far wall's inside
  assert.equal(cat.y, 0);
  assert.ok(cat.z > 1.37 + CAT.R - 0.01 && cat.z < 1.83 - CAT.R + 0.01, `z=${cat.z}`);
});

test('swatting a cup off the dining table breaks it', () => {
  const { world, cat } = fresh(1.62, 0.75, 0.9);
  cat.yaw = -Math.PI / 2;          // facing +x
  const props = createProps([{ kind: 'cup', x: 1.79, y: 0.75, z: 0.9 }]);
  assert.equal(swatProps(props, cat).length, 1);
  const events = [];
  for (let i = 0; i < 120; i++) updateProps(props, world, cat, DT, events);
  assert.ok(props[0].broken, `cup at ${props[0].x.toFixed(2)},${props[0].y.toFixed(2)}`);
  assert.ok(events.some(e => e.type === 'shatter'));
});

test('a cup left alone stays on the table', () => {
  const { world, cat } = fresh(0, 0, 0);
  const props = createProps([{ kind: 'cup', x: 1.0, y: 0.75, z: 0.65 }]);
  const events = [];
  for (let i = 0; i < 120; i++) updateProps(props, world, cat, DT, events);
  assert.ok(Math.abs(props[0].y - (0.75 + props[0].r)) < 1e-6 && !props[0].broken);
});

test('mouse runs never pass through furniture', () => {
  const { world, mouse } = buildLevel();
  for (const [name, path] of Object.entries(mouse.spots)) {
    for (let i = 0; i + 1 < path.length; i++) {
      const [a, b] = [path[i], path[i + 1]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.01);
      for (let k = 0; k <= n; k++) {
        const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n;
        const r = world.pushOut(x, z, MOUSE_R, 0, 0.05);
        assert.equal(r.hit, null, `${name} run blocked by ${r.hit?.name} at ${x.toFixed(2)},${z.toFixed(2)}`);
      }
    }
  }
});

test('whiskers touch both walls inside the box but not the floor', () => {
  const { world, cat } = fresh(-0.31, 0, 1.6);
  const ws = makeWhiskers();
  senseWhiskers(ws, cat, world, [], 0, null);
  const touched = ws.filter(w => w.d > 0);
  assert.ok(touched.some(w => w.side < 0) && touched.some(w => w.side > 0), 'both sides');
  cat.yaw = 0; cat.x = 0.5; cat.z = 0.0; cat.pitch = -0.8;
  senseWhiskers(ws, cat, world, [], 1, null);
  assert.equal(ws.filter(w => w.d > 0).length, 0, 'open floor feels like nothing');
});

test('the mouse stays home while the lamp is on, comes out in the dark', () => {
  const { mouse: spec } = buildLevel();
  const far = createCat(-2.5, 0, -2, 0), m = createMouse(spec);
  for (let t = 0; t < 20; t += DT) updateMouse(m, far, DT, [], false);
  assert.equal(m.state, 'home');
  m.dark = true;
  for (let t = 0; t < 5 && m.state === 'home'; t += DT) updateMouse(m, far, DT, [], false);
  assert.equal(m.state, 'out');
});

test('a strike without whiskers must be dead on; whiskers widen the reach', () => {
  const cat = createCat(0, 0, 0, 0);                // faces -z; paws land at z = -0.14
  const m = { visible: true, state: 'nibble', x: 0.06, z: -0.14 };   // 6 cm to the side
  assert.equal(pawsOnMouse(m, cat, false), false);
  assert.equal(pawsOnMouse(m, cat, true), true);
  m.x = 0.02;
  assert.equal(pawsOnMouse(m, cat, false), true);
});
