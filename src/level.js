// The apartment: one open room with living area, kitchen, dining table and bed.
// Pure data (no rendering): solids for physics and whiskers, decor for looks,
// small props that can be knocked about, and the mouse's routes.
import { World } from './world.js';

export const ROOM = { x0: -3.5, x1: 3.5, z0: -3.0, z1: 3.0, h: 2.6 };
export const WINDOW = { x0: 0.2, x1: 1.4, y0: 0.95, y1: 2.0 };

export function buildLevel() {
  const world = new World();
  const decor = [];
  const S = (name, x0, x1, y0, y1, z0, z1, style, extra = {}) => world.add({ name, x0, x1, y0, y1, z0, z1, style, ...extra });
  const legs = (name, x0, x1, z0, z1, h, t, style, extra) => {
    for (const [x, z] of [[x0, z0], [x1 - t, z0], [x0, z1 - t], [x1 - t, z1 - t]]) S(name, x, x + t, 0, h, z, z + t, style, { noStand: true, ...extra });
  };
  const { x0, x1, z0, z1, h } = ROOM, W = 0.2;

  // walls, with a window hole in the back wall
  S('wall', x0 - W, WINDOW.x0, 0, h, z0 - W, z0, 'wall', { noStand: true });
  S('wall', WINDOW.x1, x1 + W, 0, h, z0 - W, z0, 'wall', { noStand: true });
  S('wall', WINDOW.x0, WINDOW.x1, 0, WINDOW.y0, z0 - W, z0, 'wall', { noStand: true });
  S('wall', WINDOW.x0, WINDOW.x1, WINDOW.y1, h, z0 - W, z0, 'wall', { noStand: true });
  S('window glass', WINDOW.x0, WINDOW.x1, WINDOW.y0, WINDOW.y1, z0 - 0.12, z0 - 0.08, 'glass', { noStand: true });
  S('wall', x0 - W, x1 + W, 0, h, z1, z1 + W, 'wall', { noStand: true });
  S('wall', x0 - W, x0, 0, h, z0, z1, 'wall', { noStand: true });
  S('wall', x1, x1 + W, 0, h, z0, z1, 'wall', { noStand: true });
  S('ceiling', x0 - W, x1 + W, h, h + 0.2, z0 - W, z1 + W, 'ceiling', { noStand: true });
  S('windowsill', WINDOW.x0 - 0.05, WINDOW.x1 + 0.05, 0.89, 0.95, z0, z0 + 0.28, 'trim');

  // living area
  S('sofa seat', -3.0, -1.0, 0.1, 0.42, -2.85, -2.1, 'sofa');
  S('sofa back', -3.0, -1.0, 0.1, 0.85, -3.0, -2.85, 'sofa');
  S('sofa arm', -3.0, -2.82, 0.42, 0.62, -2.85, -2.1, 'sofa');
  S('sofa arm', -1.18, -1.0, 0.42, 0.62, -2.85, -2.1, 'sofa');
  for (const [x, z] of [[-2.97, -2.88], [-1.07, -2.88], [-2.97, -2.17], [-1.07, -2.17]]) decor.push({ shape: 'box', x, y: 0.05, z, w: 0.05, h: 0.1, d: 0.05, style: 'darkwood' });
  S('coffee table', -2.5, -1.5, 0.38, 0.42, -1.5, -0.95, 'wood');
  legs('coffee table leg', -2.5, -1.5, -1.5, -0.95, 0.38, 0.04, 'wood');
  S('lamp pole', -0.73, -0.67, 0, 1.5, -2.73, -2.67, 'metal', { noStand: true });
  decor.push({ shape: 'cyl', x: -0.7, y: 0.015, z: -2.7, w: 0.3, h: 0.03, d: 0.3, style: 'metal' });
  decor.push({ shape: 'shade', x: -0.7, y: 1.55, z: -2.7, w: 0.36, h: 0.25, d: 0.36, style: 'shade' });
  decor.push({ shape: 'plane', x: -1.6, y: 0.004, z: -1.2, w: 2.2, h: 0, d: 1.6, style: 'rug' });
  S('TV stand', -3.5, -3.05, 0, 0.5, -1.6, -0.4, 'darkwood');
  S('TV', -3.42, -3.36, 0.5, 1.12, -1.42, -0.58, 'tv', { noStand: true });
  S('bookshelf', -3.5, -3.15, 0, 2.0, 0.0, 0.9, 'books');
  S('dresser', -3.5, -3.05, 0, 0.8, 1.0, 1.8, 'wood2');
  S('wall shelf', -3.5, -3.25, 1.37, 1.4, 1.0, 1.35, 'trim');

  // bed in the front-left corner: a cat can crawl underneath, crouched
  S('bed', -2.9, -1.0, 0.17, 0.55, 1.9, 2.92, 'bed');
  S('headboard', -2.9, -1.0, 0, 1.0, 2.92, 3.0, 'darkwood', { noStand: true });
  legs('bed leg', -2.9, -1.0, 1.9, 2.92, 0.17, 0.05, 'darkwood');
  decor.push({ shape: 'box', x: -1.95, y: 0.6, z: 2.7, w: 1.4, h: 0.1, d: 0.3, style: 'pillow' });

  // cardboard box, open on top ("if I fits")
  S('box wall', -0.48, -0.14, 0, 0.2, 1.35, 1.37, 'cardboard', { noStand: true });
  S('box wall', -0.48, -0.14, 0, 0.2, 1.83, 1.85, 'cardboard', { noStand: true });
  S('box wall', -0.48, -0.46, 0, 0.2, 1.37, 1.83, 'cardboard', { noStand: true });
  S('box wall', -0.16, -0.14, 0, 0.2, 1.37, 1.83, 'cardboard', { noStand: true });

  // cat tree by the window
  S('cat tree base', 1.8, 2.4, 0, 0.06, -2.7, -2.1, 'carpet');
  S('cat tree post', 2.05, 2.15, 0, 1.62, -2.45, -2.35, 'sisal', { noStand: true, shape: 'cyl' });
  S('cat tree, low', 1.7, 2.2, 0.47, 0.5, -2.8, -2.3, 'carpet');
  S('cat tree, middle', 2.0, 2.5, 0.97, 1.0, -2.55, -2.05, 'carpet');
  S('cat tree, top', 1.75, 2.25, 1.47, 1.5, -2.85, -2.4, 'carpet');

  // kitchen along the right wall
  S('counter', 2.9, 3.5, 0, 0.9, -3.0, 0.4, 'counter');
  S('cabinets', 3.15, 3.5, 1.45, 2.2, -3.0, 0.4, 'cabinet');
  S('fridge', 2.8, 3.5, 0, 1.8, 0.5, 1.25, 'fridge');

  // dining table and two chairs
  S('dining table', 0.8, 2.0, 0.71, 0.75, 0.5, 1.3, 'wood');
  legs('table leg', 0.8, 2.0, 0.5, 1.3, 0.71, 0.05, 'wood');
  for (const [cz, back] of [[-0.05, -0.05], [1.45, 1.82]]) {
    S('chair', 1.2, 1.6, 0.42, 0.45, cz, cz + 0.4, 'wood');
    legs('chair leg', 1.2, 1.6, cz, cz + 0.4, 0.42, 0.03, 'wood');
    S('chair back', 1.2, 1.6, 0.45, 0.95, back, back + 0.03, 'wood', { noStand: true });
  }
  decor.push({ shape: 'hole', x: 0.8, y: 0.002, z: ROOM.z1 - 0.001, w: 0.08, h: 0.04, d: 0, style: 'hole' });

  // small things a paw can move
  const props = [
    { kind: 'cup', x: 1.0, y: 0.75, z: 0.65 }, { kind: 'cup', x: 1.75, y: 0.75, z: 1.15 },
    { kind: 'mug', x: -1.8, y: 0.42, z: -1.2 }, { kind: 'vase', x: 1.2, y: 0.95, z: -2.88 },
    { kind: 'ball', x: -0.5, y: 0, z: 0.0 }, { kind: 'pen', x: -3.25, y: 0.8, z: 1.45 },
    { kind: 'cup', x: 3.02, y: 0.9, z: -1.5 },
  ];

  // the mouse lives in the front wall and comes out along fixed runs
  const HOME = [0.8, 3.1], EXIT = [0.8, 2.85];
  const spots = {
    kitchen: [EXIT, [2.5, 2.2], [2.6, 0.2], [2.75, -0.8]],
    dining: [EXIT, [0.5, 1.9], [0.5, 0.9], [1.3, 0.9]],
    coffee: [EXIT, [0.5, 1.9], [-0.9, -0.2], [-2.0, -1.2]],
    sofa: [EXIT, [0.5, 1.9], [-0.9, -0.2], [-0.85, -1.95]],
    bed: [EXIT, [-0.8, 2.6], [-1.9, 2.4]],
  };

  return { world, decor, props, mouse: { HOME, EXIT, spots }, start: { x: 0.2, y: 0, z: 0.6, yaw: 0 } };
}
