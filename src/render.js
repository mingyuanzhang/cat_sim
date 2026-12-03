// Builds the three.js scene from the level data: furniture, lights, the view
// out of the window, props, the mouse and the cat's own front paws.
import * as THREE from 'three';
import { ROOM, WINDOW } from './level.js';

let seed = 11;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
const noise = (g, w, h, n, rgba) => { for (let i = 0; i < n; i++) { g.fillStyle = rgba(rand()); g.fillRect(rand() * w, rand() * h, 1 + rand() * 2, 1 + rand() * 2); } };

const TEX = {
  floor: () => canvasTex(512, 512, (g, w, h) => {
    for (let i = 0; i < 8; i++) {
      const v = 120 + rand() * 30; g.fillStyle = `rgb(${v},${v * 0.74},${v * 0.5})`; g.fillRect(0, i * h / 8, w, h / 8);
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, i * h / 8, w, 2); g.fillRect(rand() * w, i * h / 8, 2, h / 8);
      for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(40,20,5,${rand() * 0.15})`; g.fillRect(0, i * h / 8 + rand() * h / 8, w, 1); }
    }
  }),
  wall: () => canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#b9b6a3'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) { g.fillStyle = '#aaa793'; g.fillRect(x, 0, 12, h); }
    for (let y = 16; y < h; y += 64) for (let x = 22; x < w; x += 32) { g.fillStyle = '#8f9a7c'; g.beginPath(); g.arc(x, y + (x % 64 ? 32 : 0), 4, 0, 7); g.fill(); }
  }),
  rug: () => canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#6b2a2a'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d9b46a'; g.lineWidth = 6; g.strokeRect(14, 14, w - 28, h - 28);
    g.strokeStyle = '#2d4a66'; g.lineWidth = 4; g.strokeRect(30, 30, w - 60, h - 60);
    for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#d9b46a' : '#2d4a66'; g.beginPath(); g.moveTo(w / 2, 50 + i * 14); g.lineTo(w - 50 - i * 14, h / 2); g.lineTo(w / 2, h - 50 - i * 14); g.lineTo(50 + i * 14, h / 2); g.closePath(); g.fill(); }
  }),
  cardboard: () => canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#a57b4c'; g.fillRect(0, 0, w, h); noise(g, w, h, 300, a => `rgba(60,35,10,${a * 0.15})`); g.fillStyle = 'rgba(200,170,120,0.6)'; g.fillRect(0, h / 2 - 6, w, 12); }),
  books: () => canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#3a2a1c'; g.fillRect(0, 0, w, h);
    for (let r = 0; r < 5; r++) {
      let x = 6;
      while (x < w - 10) { const bw = 6 + rand() * 12; g.fillStyle = `hsl(${rand() * 360},${30 + rand() * 30}%,${25 + rand() * 25}%)`; g.fillRect(x, r * 102 + 14 + rand() * 14, bw, 80); x += bw + 1; }
      g.fillStyle = '#2a1d12'; g.fillRect(0, r * 102 + 94, w, 8);
    }
  }),
  sisal: () => canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#b89a6a'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 4) { g.fillStyle = 'rgba(80,60,30,0.5)'; g.fillRect(0, y, w, 1); } noise(g, w, h, 200, a => `rgba(230,210,160,${a * 0.4})`); }),
  carpet: () => canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#8a8478'; g.fillRect(0, 0, w, h); noise(g, w, h, 600, a => `rgba(${a > 0.5 ? '255,255,255' : '0,0,0'},0.12)`); }),
  bed: () => canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#5f7fa6'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 3; for (let i = 0; i < w; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); } }),
  fabric: () => canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#4b5f7a'; g.fillRect(0, 0, w, h); noise(g, w, h, 500, a => `rgba(${a > 0.5 ? '255,255,255' : '0,0,0'},0.1)`); }),
};

function makeMaterials() {
  const T = Object.fromEntries(Object.entries(TEX).map(([k, f]) => [k, f()]));
  const std = o => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o });
  return {
    tex: T,
    wall: { mat: std({ map: T.wall }), scale: 0.7 },
    ceiling: { mat: std({ color: 0xd8d4c8 }) },
    glass: { mat: new THREE.MeshStandardMaterial({ color: 0xbfd4ff, transparent: true, opacity: 0.08, roughness: 0.1, depthWrite: false }) },
    trim: { mat: std({ color: 0xe6e0d0 }) },
    sofa: { mat: std({ map: T.fabric }), scale: 0.3 },
    wood: { mat: std({ color: 0x7a5232, roughness: 0.55 }) },
    wood2: { mat: std({ color: 0x9a6e44, roughness: 0.6 }) },
    darkwood: { mat: std({ color: 0x3c2717, roughness: 0.6 }) },
    metal: { mat: std({ color: 0x2c2c2c, roughness: 0.4, metalness: 0.6 }) },
    tv: { mat: std({ color: 0x0c0c0e, roughness: 0.2 }) },
    books: { mat: std({ map: T.books }), scale: 0 },
    bed: { mat: std({ map: T.bed }), scale: 0.5 },
    pillow: { mat: std({ color: 0xeeeeea }) },
    cardboard: { mat: std({ map: T.cardboard }), scale: 0.4 },
    carpet: { mat: std({ map: T.carpet }), scale: 0.3 },
    sisal: { mat: std({ map: T.sisal }), scale: 0.15 },
    counter: { mat: std({ color: 0x9c9c98, roughness: 0.35 }) },
    cabinet: { mat: std({ color: 0xe2dccb }) },
    fridge: { mat: std({ color: 0xf2f2ef, roughness: 0.3 }) },
    rug: { mat: std({ map: T.rug }), scale: 0 },
    shade: { mat: new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffb060, emissiveIntensity: 1.4, side: THREE.DoubleSide }) },
    hole: { mat: new THREE.MeshBasicMaterial({ color: 0x050403 }) },
  };
}

function texturedMat(entry, w, h) {
  if (!entry.scale || !entry.mat.map) return entry.mat;
  const m = entry.mat.clone(); m.map = entry.mat.map.clone(); m.map.needsUpdate = true;
  m.map.repeat.set(Math.max(1, w / entry.scale), Math.max(1, h / entry.scale));
  return m;
}

export function buildScene(level) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0d12);
  const M = makeMaterials();

  // floor
  const floorTex = M.tex.floor; floorTex.repeat.set(7, 6);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.x1 - ROOM.x0, ROOM.z1 - ROOM.z0), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.7 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set((ROOM.x0 + ROOM.x1) / 2, 0, (ROOM.z0 + ROOM.z1) / 2); floor.receiveShadow = true; scene.add(floor);

  for (const s of level.world.solids) {
    const e = M[s.style]; if (!e) continue;
    const w = s.x1 - s.x0, h = s.y1 - s.y0, d = s.z1 - s.z0;
    const geo = s.shape === 'cyl' ? new THREE.CylinderGeometry(w / 2, w / 2, h, 16) : new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, texturedMat(e, Math.max(w, d), h));
    mesh.position.set((s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2, (s.z0 + s.z1) / 2);
    mesh.castShadow = s.style !== 'glass' && s.style !== 'wall' && s.style !== 'ceiling'; mesh.receiveShadow = true;
    scene.add(mesh);
  }
  for (const o of level.decor) {
    const e = M[o.style];
    let geo;
    if (o.shape === 'cyl') geo = new THREE.CylinderGeometry(o.w / 2, o.w / 2, o.h, 20);
    else if (o.shape === 'shade') geo = new THREE.CylinderGeometry(o.w * 0.3, o.w / 2, o.h, 20, 1, true);
    else if (o.shape === 'plane') { geo = new THREE.PlaneGeometry(o.w, o.d); geo.rotateX(-Math.PI / 2); }
    else if (o.shape === 'hole') { geo = new THREE.CircleGeometry(o.w / 2, 16, 0, Math.PI); geo.rotateY(Math.PI); }
    else geo = new THREE.BoxGeometry(o.w, o.h, o.d);
    const mesh = new THREE.Mesh(geo, e.mat);
    mesh.position.set(o.x, o.y, o.z); mesh.receiveShadow = true; mesh.castShadow = o.shape === 'box';
    scene.add(mesh);
  }

  // outside the window: evening sky, a tree, a bird on the ledge
  const sky = canvasTex(256, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#253a6b'); gr.addColorStop(0.6, '#c9775a'); gr.addColorStop(1, '#f2b36d');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1b1a22'; for (let i = 0; i < 14; i++) { g.beginPath(); g.arc(rand() * w, h * 0.85 + rand() * 40, 20 + rand() * 30, 0, 7); g.fill(); }
    g.fillRect(150, 90, 10, h); g.beginPath(); g.arc(160, 90, 60, 0, 7); g.fill();
  });
  const skyMesh = new THREE.Mesh(new THREE.PlaneGeometry(9, 5), new THREE.MeshBasicMaterial({ map: sky }));
  skyMesh.position.set(0.8, 1.6, ROOM.z0 - 3.5); scene.add(skyMesh);
  const ledge = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 0.3), M.trim.mat); ledge.position.set(0.8, WINDOW.y0 - 0.03, ROOM.z0 - 0.35); scene.add(ledge);
  const bird = new THREE.Group();
  { const b = new THREE.MeshStandardMaterial({ color: 0x6a4b33 }), r = new THREE.MeshStandardMaterial({ color: 0xc4532c });
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), b); body.scale.set(0.035, 0.035, 0.05);
    const breast = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), r); breast.scale.set(0.03, 0.03, 0.03); breast.position.set(0, -0.005, 0.025);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), b); head.position.set(0, 0.035, 0.03);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.02, 6), new THREE.MeshStandardMaterial({ color: 0x222222 })); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.035, 0.058);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.006, 0.05), b); tail.position.set(0, 0.005, -0.06); tail.rotation.x = -0.4;
    bird.add(body, breast, head, beak, tail); }
  bird.position.set(0.7, WINDOW.y0 + 0.03, ROOM.z0 - 0.32); scene.add(bird);

  // lights: evening sun through the window, a floor lamp, soft fill
  const hemi = new THREE.HemisphereLight(0x8a9cc0, 0x3a2c20, 0.45); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffb27a, 2.2);
  sun.position.set(1.6, 3.4, ROOM.z0 - 3); sun.target.position.set(0.4, 0, 0.8);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005;
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.5, far: 12 });
  scene.add(sun, sun.target);
  const lamp = new THREE.PointLight(0xffc477, 2.4, 7, 1.4);
  lamp.position.set(-0.7, 1.5, -2.7); lamp.castShadow = true; lamp.shadow.mapSize.set(512, 512); lamp.shadow.bias = -0.002;
  scene.add(lamp);
  const lights = { hemi, sun, lamp, shade: M.shade.mat, on: true };

  // props
  const propMeshes = level.propsState.map(p => { const m = propMesh(p, M); scene.add(m); return m; });

  // mouse
  const mouse = new THREE.Group();
  { const fur = new THREE.MeshStandardMaterial({ color: 0x4c443d, roughness: 1 }), pink = new THREE.MeshStandardMaterial({ color: 0x8a6a64 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), fur); body.scale.set(0.024, 0.02, 0.04); body.position.y = 0.02; body.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), fur); head.scale.set(0.015, 0.014, 0.02); head.position.set(0, 0.022, -0.042);
    const e1 = new THREE.Mesh(new THREE.CircleGeometry(0.009, 12), pink); e1.position.set(-0.012, 0.038, -0.035);
    const e2 = e1.clone(); e2.position.x = 0.012;
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.003, 0.07, 5), pink); tail.rotation.x = Math.PI / 2 - 0.15; tail.position.set(0, 0.012, 0.07);
    mouse.add(body, head, e1, e2, tail); }
  scene.add(mouse);

  // the cat's front paws, hung on the camera (close, so the eyes see them blurred)
  const camera = new THREE.PerspectiveCamera(80, 1, 0.01, 30);
  camera.rotation.order = 'YXZ';
  const pawMat = new THREE.MeshStandardMaterial({ color: 0xd9a066, roughness: 1 });
  const paws = [-1, 1].map(side => {
    const p = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), pawMat); p.scale.set(0.022, 0.016, 0.034);
    p.userData.side = side; camera.add(p); return p;
  });
  scene.add(camera);

  return { scene, camera, lights, propMeshes, mouse, bird, paws, M };
}

function propMesh(p, M) {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xf1efe8, roughness: 0.3 });
  let m;
  if (p.kind === 'cup') { m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.028, 0.08, 16, 1, true), white); m.material.side = THREE.DoubleSide; }
  else if (p.kind === 'mug') { m = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.09, 16), new THREE.MeshStandardMaterial({ color: 0x3f6fa0, roughness: 0.4 })); const hd = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 6, 12), m.material); hd.position.x = 0.045; m.add(hd); }
  else if (p.kind === 'vase') { const pts = [[0.02, 0], [0.05, 0.03], [0.055, 0.07], [0.03, 0.13], [0.025, 0.16], [0.03, 0.17]].map(([x, y]) => new THREE.Vector2(x, y)); m = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), new THREE.MeshStandardMaterial({ color: 0x2f7a72, roughness: 0.25, side: THREE.DoubleSide })); m.position.y = -p.r; const fl = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshStandardMaterial({ color: 0xe8c040 })); fl.position.y = 0.21; m.add(fl); }
  else if (p.kind === 'ball') m = new THREE.Mesh(new THREE.SphereGeometry(p.r, 16, 12), new THREE.MeshStandardMaterial({ color: 0xd33b3b, roughness: 0.6 }));
  else { m = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.14, 8), new THREE.MeshStandardMaterial({ color: 0x1f3fbf })); m.rotation.z = Math.PI / 2; }
  m.castShadow = true;
  g.add(m);
  return g;
}

export function shatterMesh(group, p) {
  group.clear();
  const mat = new THREE.MeshStandardMaterial({ color: p.kind === 'vase' ? 0x2f7a72 : p.kind === 'mug' ? 0x3f6fa0 : 0xf1efe8, roughness: 0.3 });
  for (let i = 0; i < 9; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.01 + rand() * 0.025, 0.004, 0.01 + rand() * 0.02), mat);
    const a = rand() * 7, r = rand() * 0.12;
    s.position.set(Math.cos(a) * r, -p.r + 0.002, Math.sin(a) * r); s.rotation.y = rand() * 3;
    group.add(s);
  }
  group.rotation.set(0, 0, 0);
}

export function setLights(L, on) {
  L.on = on; L.lamp.intensity = on ? 2.4 : 0; L.shade.emissiveIntensity = on ? 1.4 : 0.02;
  L.sun.intensity = on ? 2.2 : 0.5; L.hemi.intensity = on ? 0.45 : 0.08;
}
