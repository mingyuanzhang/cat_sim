// All sound is synthesised: whisker brushes panned left/right, paw sounds,
// thumps, clinks and smashes placed in 3D, mouse squeaks and patter.

export function createAudio() {
  let ctx = null, master, noiseBuf;
  const A = {
    get on() { return !!ctx; },
    init() {
      if (ctx) return;
      try { ctx = new AudioContext(); } catch { return; }
      master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    },
    // a sound source at a 3D point (or null = in the cat's own head, with a pan)
    out(pos, pan = 0) {
      if (pos) {
        const p = ctx.createPanner();
        Object.assign(p, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 0.3, rolloffFactor: 1.4 });
        if (p.positionX) { p.positionX.value = pos[0]; p.positionY.value = pos[1]; p.positionZ.value = pos[2]; } else p.setPosition(...pos);
        p.connect(master); return p;
      }
      const s = ctx.createStereoPanner(); s.pan.value = pan; s.connect(master); return s;
    },
    noise(dest, { freq = 1000, q = 1, type = 'bandpass', amp = 0.2, dur = 0.1, attack = 0.004, at = 0 }) {
      const t = ctx.currentTime + at, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(amp, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f).connect(g).connect(dest); src.start(t, Math.random() * 0.8, dur + 0.05);
    },
    tone(dest, { f0, f1, amp, dur, at = 0, type = 'sine' }) {
      const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(amp, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.02);
    },
    listener(cat) {
      if (!ctx) return;
      const L = ctx.listener, fx = -Math.sin(cat.yaw), fz = -Math.cos(cat.yaw), y = cat.y + cat.eye;
      if (L.positionX) { L.positionX.value = cat.x; L.positionY.value = y; L.positionZ.value = cat.z; L.forwardX.value = fx; L.forwardY.value = 0; L.forwardZ.value = fz; L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
      else { L.setPosition(cat.x, y, cat.z); L.setOrientation(fx, 0, fz, 0, 1, 0); }
    },
    // ---- named sounds ----
    brush(w, amp) {
      if (!ctx) return;
      const o = A.out(null, w.brow ? w.side * 0.3 : w.side * (0.45 + w.i * 0.15));
      const soft = w.what === 'mouse';
      A.noise(o, { freq: soft ? 900 + w.i * 120 : 1700 + w.row * 1500 + w.i * 380, q: soft ? 1.2 : 3, amp, dur: soft ? 0.16 : 0.08 });
    },
    cat(ev) {
      if (!ctx) return;
      const o = A.out(null);
      switch (ev.type) {
        case 'step': if (ev.loud > 0.2) A.noise(o, { freq: 300, q: 0.8, amp: 0.12, dur: 0.06 }); break;
        case 'jump': A.noise(o, { freq: 500, q: 0.7, amp: 0.1, dur: 0.12 }); break;
        case 'pounce': A.noise(o, { freq: 400, q: 0.7, amp: 0.2, dur: 0.16 }); break;
        case 'land': A.noise(o, { freq: 180, type: 'lowpass', amp: Math.min(0.5, 0.08 + ev.loud), dur: 0.12 }); break;
        case 'thump': A.noise(o, { freq: 140, type: 'lowpass', amp: 0.7, dur: 0.22 }); break;
        case 'bump': A.noise(o, { freq: 220, type: 'lowpass', amp: 0.35, dur: 0.1 }); break;
        case 'claw': A.noise(o, { freq: 3200 + Math.random() * 1500, q: 4, amp: 0.12, dur: 0.05 }); break;
        case 'swat': A.noise(o, { freq: 1200, q: 0.6, amp: 0.08, dur: 0.1 }); break;
      }
    },
    prop(ev) {
      if (!ctx) return;
      const p = ev.prop, o = A.out([p.x, p.y, p.z]);
      if (ev.type === 'shatter') {
        for (let i = 0; i < 7; i++) A.noise(o, { freq: 2500 + Math.random() * 5000, q: 6, amp: 0.5, dur: 0.08 + Math.random() * 0.25, at: Math.random() * 0.12 });
        A.noise(o, { freq: 300, type: 'lowpass', amp: 0.4, dur: 0.1 });
      } else if (p.kind === 'ball') A.noise(o, { freq: 250, type: 'lowpass', amp: Math.min(0.4, ev.speed * 0.1), dur: 0.08 });
      else if (p.kind === 'pen') A.tone(o, { f0: 2200, f1: 2000, amp: Math.min(0.2, ev.speed * 0.05), dur: 0.05, type: 'triangle' });
      else { A.tone(o, { f0: 1800 + Math.random() * 400, f1: 1700, amp: Math.min(0.3, ev.speed * 0.08), dur: 0.12, type: 'triangle' }); A.noise(o, { freq: 400, type: 'lowpass', amp: 0.15, dur: 0.06 }); }
    },
    mouse(ev, m) {
      if (!ctx) return;
      const o = A.out([m.x, 0.03, m.z]);
      if (ev.type === 'squeak') for (const at of [0, 0.11]) A.tone(o, { f0: 5200, f1: 7200, amp: 0.12, dur: 0.08, at });
      else if (ev.type === 'nibble') A.noise(o, { freq: 3500, q: 2, amp: 0.05, dur: 0.03 });
      else A.noise(o, { freq: 2200, q: 2, amp: ev.type === 'scurry' ? 0.09 : 0.035, dur: 0.03 });
    },
    bird(pos) { if (ctx) { const o = A.out(pos); for (let i = 0; i < 3; i++) A.tone(o, { f0: 3000 + Math.random() * 1500, f1: 4500 + Math.random() * 1000, amp: 0.05, dur: 0.07, at: i * 0.1 }); } },
  };
  return A;
}
