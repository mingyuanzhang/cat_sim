# Cat

First-person cat simulator, grown from an earlier whisker prototype.

The hunt is built so whiskers decide it: the mouse only comes out in the dark, the near
blur hides it once you're close, it shuffles about while nibbling, and a strike only
reaches it (10 cm) if whiskers felt it within the last 0.35 s; a blind strike needs 3.5 cm.

Open `index.html` directly (no server, no network: three.js is bundled into `app.bundle.js`).

## Engine (src/)
- `world.js` — solid boxes; ground/ceiling queries, cylinder push-out, raycasts. Pure math.
- `cat.js` — the body: postures (stand, crouch, sit, loaf), gaits, auto-ducking under low things,
  aimed charged jumps (planned ballistic arc that clears obstacles; charge accuracy decides
  undershoot/overshoot), edge scrambles, falls, hard landings, swats, pounces.
- `whiskers.js` — 8 muzzle whiskers a side + eyebrow whiskers, as short rays; air currents.
- `props.js` — knockable things (cups, mug, vase, ball, pen); fragile ones shatter.
- `mouse.js` — mouse AI: comes out only in the dark, routes, shuffling, hearing (all noises go through one list), sight at floor level, whisker-guided strike reach.
- `level.js` — the apartment as data. `render.js`, `vision.js` (near blur, cat colour),
  `audio.js`, `hud.js`, `main.js` draw and wire it.

## Checks
- `npm test` — physics: walls, jumps and chains, ducking under the bed, the box, cups, mouse routes, whiskers.
- `npm run browser-check` — start headless Chrome yourself first (see the script header).
