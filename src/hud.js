// The 2D overlay: what the whiskers feel, and where the cat means to jump.
export const HUD_MODES = ['faint whiskers + felt pressure', 'felt pressure only', 'sound only'];

export function drawWhiskers(g, W, H, ws, forwardness, time, mode) {
  if (mode === 2) return;
  for (const w of ws) {
    const s = w.side;
    let base, phi, L;
    if (w.brow) { base = [W / 2 + s * W * 0.12, H * 0.05]; phi = 62; L = H * 0.09; }
    else { base = [W / 2 + s * W * 0.03, H * (0.9 + w.row * 0.018)]; phi = (w.row ? 2 : 14) - w.i * 5 + forwardness * 26; L = W * (0.4 - forwardness * 0.12) * (w.len / 0.14); }
    const mouse = w.what === 'mouse';
    const tremble = w.air * Math.sin(time * 45 + w.i * 2 + w.row) * 4 + (mouse ? Math.sin(time * 70 + w.i) * 3 * w.d : 0);
    const a0 = (phi + tremble * 0.6) * Math.PI / 180, bend = w.d * 0.75;
    const dir = a => [s * Math.cos(a), -Math.sin(a)];
    const t = w.d > 0 ? w.t : 1;
    const c = [base[0] + dir(a0)[0] * L * t, base[1] + dir(a0)[1] * L * t];
    const tip = [c[0] + dir(a0 + bend)[0] * L * (1 - t), c[1] + dir(a0 + bend)[1] * L * (1 - t)];
    if (mode === 0) {
      g.save(); g.lineCap = 'round'; g.shadowColor = 'rgba(255,255,255,0.5)'; g.shadowBlur = 8;
      g.strokeStyle = `rgba(240,236,224,${0.09 + 0.3 * w.d + w.air * 0.3})`; g.lineWidth = w.brow ? 1.5 : 2.4 - w.i * 0.3;
      g.beginPath(); g.moveTo(...base); g.quadraticCurveTo(...c, ...tip); g.stroke(); g.restore();
    }
    if (w.d > 0.02) {
      const col = mouse ? '255,190,110' : w.what === 'prop' ? '200,255,220' : '220,235,255';
      glow(g, c, 6 + 26 * w.d, `rgba(${col},${0.35 + 0.55 * w.d})`, `rgba(${col},0)`);
      glow(g, base, 4 + 14 * w.d, `rgba(${col},${0.25 + 0.4 * w.d})`, `rgba(${col},0)`);
    } else if (w.air > 0.05) {
      glow(g, [base[0] + dir(a0)[0] * L * 0.6, base[1] + dir(a0)[1] * L * 0.6], 30, `rgba(255,210,150,${w.air * 0.25})`, 'rgba(255,210,150,0)');
    }
  }
}

function glow(g, p, r, c0, c1) {
  const gr = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], r);
  gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill();
}

// target: { sx, sy, dist, ok, reason, charge, need, charging }
export function drawTarget(g, T, time) {
  if (!T) return;
  const r = Math.max(10, Math.min(40, 30 / Math.max(0.3, T.dist)));
  g.save(); g.translate(T.sx, T.sy); g.scale(1, 0.45);
  if (!T.ok) {
    if (T.charging) { g.strokeStyle = 'rgba(255,120,100,0.55)'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
    g.restore();
    if (T.charging && T.reason) { g.fillStyle = 'rgba(255,150,130,0.8)'; g.font = '13px system-ui'; g.textAlign = 'center'; g.fillText({ high: 'too high', far: 'too far', wall: 'nothing to land on', edge: 'no footing', low: 'no room' }[T.reason] || '', T.sx, T.sy - r * 0.6); }
    return;
  }
  const sweet = T.charging && Math.abs(T.charge - T.need) <= 0.09;
  g.strokeStyle = T.charging ? (sweet ? 'rgba(255,214,120,0.95)' : 'rgba(255,255,255,0.6)') : 'rgba(255,255,255,0.22)';
  g.lineWidth = T.charging ? 2.5 : 1.5;
  g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke();
  if (T.charging) {
    // charge fills clockwise; the tick shows what this jump needs
    g.strokeStyle = sweet ? 'rgba(255,214,120,0.95)' : 'rgba(170,210,255,0.85)'; g.lineWidth = 5;
    g.beginPath(); g.arc(0, 0, r + 7, -Math.PI / 2, -Math.PI / 2 + T.charge * Math.PI * 2); g.stroke();
    const a = -Math.PI / 2 + T.need * Math.PI * 2;
    g.strokeStyle = 'rgba(255,214,120,0.9)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(Math.cos(a) * (r + 1), Math.sin(a) * (r + 1)); g.lineTo(Math.cos(a) * (r + 14), Math.sin(a) * (r + 14)); g.stroke();
  }
  g.restore();
}
