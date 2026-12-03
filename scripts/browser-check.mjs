// Real-browser check over the DevTools protocol. Start Chrome yourself (Chrome
// spawned from Node does not start in this environment) and pass CHROME_PROFILE:
//   "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --use-angle=swiftshader \
//     --enable-unsafe-swiftshader --remote-debugging-port=0 --user-data-dir=$DIR about:blank &
//   CHROME_PROFILE=$DIR node scripts/browser-check.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const artifacts = join(root, 'artifacts');
mkdirSync(artifacts, { recursive: true });
const profile = process.env.CHROME_PROFILE;
assert.ok(profile, 'set CHROME_PROFILE');
const delay = ms => new Promise(r => setTimeout(r, ms));
const pending = new Map(); const errors = []; let serial = 0, ws;
const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++serial; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
async function run(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
  if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
const shot = async name => { await delay(400); const { data } = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(artifacts, name), Buffer.from(data, 'base64')); };
const where = () => run('({ on: catSim.cat.groundName, y: +catSim.cat.y.toFixed(3), mode: catSim.cat.mode })');
// aim, hold Space until the charge matches what the jump needs, release, wait to land
const jumpAt = (p, shotName) => run(`new Promise(res => {
  const S = catSim; S.aim(${JSON.stringify(p)}); S.keys.add('Space'); let shot = false;
  const chk = () => {
    const t = S.cat.target, c = S.cat.charge;
    if ((t && t.ok && c >= t.plan.need - 0.02) || c >= 1) {
      if (${!!shotName} && !shot) { shot = true; return res('charged'); }
      S.keys.delete('Space');
      let flew = false;
      const land = () => { if (S.cat.mode !== 'ground') flew = true; if (flew && S.cat.mode === 'ground') setTimeout(() => res(t && t.ok ? 'ok' : 'no target: ' + (t && t.reason)), 200); else requestAnimationFrame(land); };
      requestAnimationFrame(land);
    } else requestAnimationFrame(chk);
  };
  requestAnimationFrame(chk);
})`);
const releaseAndLand = () => run(`new Promise(res => { catSim.keys.delete('Space'); let flew = false; const land = () => { if (catSim.cat.mode !== 'ground') flew = true; if (flew && catSim.cat.mode === 'ground') setTimeout(res, 200); else requestAnimationFrame(land); }; requestAnimationFrame(land); })`);

try {
  let port;
  for (let i = 0; i < 100 && !port; i++) { try { port = Number(readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]); } catch {} await delay(100); }
  const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id) { const e = pending.get(m.id); pending.delete(m.id); m.error ? e.reject(Error(m.error.message)) : e.resolve(m.result); }
    else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(m.params.entry.text);
  };
  await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 760, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: pathToFileURL(join(root, 'index.html')).href });
  for (let i = 0; i < 100 && !(await run('!!window.catSim')); i++) await delay(100);
  assert.ok(await run('!!window.catSim'), 'game starts from file://');
  await shot('01-title.png');
  console.log('fps:', await run('new Promise(r => { let n = 0; const t0 = performance.now(); const f = () => (++n < 20 ? requestAnimationFrame(f) : r((n / (performance.now() - t0) * 1000).toFixed(1))); requestAnimationFrame(f); })'));
  await run('catSim.start()');
  await shot('02-start-view.png');

  // floor -> sofa seat, with a screenshot of the charge ring
  await run('catSim.place(-1.9, 0, -1.75, 0)');
  assert.equal(await jumpAt([-1.9, 0.42, -2.45], true), 'charged');
  await shot('03-charging-at-sofa.png');
  await releaseAndLand();
  console.log('sofa:', await where());
  assert.equal((await where()).on, 'sofa seat');

  // floor -> counter -> fridge -> cabinets
  await run('catSim.place(2.3, 0, -0.5, 0)');
  console.log('counter:', await jumpAt([2.9, 0.88, -0.5]), await where());
  console.log('fridge:', await jumpAt([await run('catSim.cat.x') - 0.03, 1.78, 0.5]), await where());
  assert.equal((await where()).on, 'fridge');
  await run('catSim.cat.yaw = 2.2; catSim.cat.pitch = -0.55');
  await shot('04-view-from-fridge.png');
  console.log('cabinets:', await jumpAt([3.3, 2.18, 0.4]), await where());
  assert.equal((await where()).on, 'cabinets');

  // crawl under the bed
  await run('catSim.place(-1.5, 0, 1.5, Math.PI, -0.05); catSim.keys.add("KeyW")');
  for (let i = 0; i < 300 && (await run('catSim.cat.z')) < 2.3; i++) await delay(100);
  await run('catSim.keys.delete("KeyW")');
  const bed = await run('({ z: catSim.cat.z, eye: catSim.cat.eye })');
  console.log('under bed:', bed);
  assert.ok(bed.z > 1.95 && bed.eye < 0.15, 'crawled under the bed');
  await shot('05-under-bed.png');

  // on the dining table, swat a cup off
  await run('catSim.place(1.62, 0.75, 0.9, -Math.PI / 2, -0.5); catSim.props[1].x = 1.79; catSim.props[1].z = 0.9');
  await shot('06-cup-on-table.png');
  await run('catSim.press("KeyE")');
  for (let i = 0; i < 300 && !(await run('catSim.broken')); i++) await delay(100);
  assert.equal(await run('catSim.broken'), 1, 'cup broke');
  await shot('07-cup-broken.png');

  // the mouse at the dining spot: creep up crouched, feel it, pounce
  // (lights off: the mouse only comes out in the dark)
  await run('catSim.setLights(false); catSim.putMouse("dining"); catSim.place(1.3, 0, 0.9 - 0.2, Math.PI, -0.35); catSim.cat.crouchToggle = true; catSim.cat.posture = "crouch"; Object.assign(catSim.mouse, { x: 1.33, z: 0.8, ax: 1.33, az: 0.8 })');
  let felt = 0;
  for (let i = 0; i < 100 && !felt; i++) { await delay(100); felt = await run('catSim.whiskers.filter(w => w.what === "mouse").length'); }
  console.log('whiskers on mouse:', felt);
  assert.ok(felt > 0, 'whiskers feel the mouse');
  await shot('08-mouse-felt.png');
  await run(`new Promise(res => { catSim.keys.add('Space'); requestAnimationFrame(() => requestAnimationFrame(() => { catSim.keys.delete('Space'); res(); })); })`);
  for (let i = 0; i < 300 && !(await run('catSim.caught')); i++) await delay(100);
  assert.equal(await run('catSim.caught'), 1, 'pounce catches the mouse');
  await shot('09-caught.png');

  // up on the windowsill by the bird
  await run('catSim.setLights(true); catSim.cat.crouchToggle = false; catSim.place(0.8, 0.95, -2.85, 0, 0.05)');
  await shot('10-windowsill.png');
  await run('catSim.setLights(false)');
  await run('catSim.place(0.2, 0, 2.4, 0, 0.05)');
  await shot('11-lamp-off.png');

  assert.deepEqual(errors, [], 'no page errors');
  console.log('Browser check passed. Screenshots in artifacts/.');
} catch (e) {
  console.error(e); console.error('Page errors:', errors); process.exitCode = 1;
} finally { ws?.close(); }
