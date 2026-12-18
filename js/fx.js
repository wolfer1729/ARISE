/* ARISE — animated background behind the System windows:
   rising light motes, slow drifting light shafts and a faint rotating HUD ring, tinted by the active aura.
   Cheap by design: one canvas, ~30 fps, paused when the app is hidden, a still frame for reduced motion. */
(function (A) {
  'use strict';
  const reduce = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const cv = document.createElement('canvas');
  cv.id = 'fx-bg';
  cv.setAttribute('aria-hidden', 'true');
  document.body.prepend(cv);
  const ctx = cv.getContext('2d');
  if (!ctx) return;

  let W = 0, H = 0, raf = 0, last = 0, rgb = [62, 197, 255];
  let motes = [], shafts = [];
  const TAU = Math.PI * 2;

  function toRgb(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  A.fx = {
    setColor(hex) {
      const c = toRgb(hex);
      if (!c || c.join() === rgb.join()) return;
      rgb = c;
      if (reduce.matches) frame(performance.now(), 0);
    },
  };

  const mote = anywhere => ({
    x: Math.random() * W, y: anywhere ? Math.random() * H : H + 12,
    r: 0.6 + Math.random() * 1.7, vy: -(5 + Math.random() * 16), vx: (Math.random() - 0.5) * 5,
    ph: Math.random() * TAU, tw: 0.4 + Math.random() * 1.4,
  });
  function seed() {
    const n = Math.round(Math.min(70, Math.max(24, (W * H) / 9000)));
    motes = Array.from({ length: n }, () => mote(true));
    shafts = Array.from({ length: 3 }, () => ({ x: Math.random() * W, w: 70 + Math.random() * 140, ph: Math.random() * TAU, sp: 0.00012 + Math.random() * 0.00018, tilt: -0.42 + Math.random() * 0.24 }));
  }
  function resize() {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const widthChanged = Math.abs(innerWidth - W) > 40;
    W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (widthChanged || !motes.length) seed(); // mobile address bars change only the height: keep the motes
  }

  function frame(t, dt) {
    const [r, g, b] = rgb, col = a => `rgba(${r},${g},${b},${a})`;
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';

    // light shafts that slowly breathe
    for (const s of shafts) {
      const a = ((Math.sin(t * s.sp + s.ph) + 1) / 2) * 0.055;
      ctx.save();
      ctx.translate(s.x, -40);
      ctx.rotate(s.tilt);
      const gr = ctx.createLinearGradient(-s.w / 2, 0, s.w / 2, 0);
      gr.addColorStop(0, col(0)); gr.addColorStop(0.5, col(a)); gr.addColorStop(1, col(0));
      ctx.fillStyle = gr;
      ctx.fillRect(-s.w / 2, 0, s.w, H * 1.6);
      ctx.restore();
    }

    // HUD ring: two dashed circles turning in opposite directions
    const cx = W / 2, cy = H * 0.42, R = Math.min(W, H) * 0.44, rot = t / 60000;
    ctx.lineWidth = 1;
    ctx.strokeStyle = col(0.07);
    ctx.setLineDash([2, 10]);
    ctx.beginPath(); ctx.arc(cx, cy, R, rot, rot + TAU); ctx.stroke();
    ctx.setLineDash([28, 14, 4, 14]);
    ctx.strokeStyle = col(0.05);
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.8, -rot * 1.6, -rot * 1.6 + TAU); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = col(0.035);
    ctx.beginPath(); ctx.arc(cx, cy, R * 1.12, 0, TAU); ctx.stroke();

    // rising motes with a soft halo
    for (const m of motes) {
      if (dt) {
        m.x += m.vx * dt; m.y += m.vy * dt;
        if (m.y < -12 || m.x < -12 || m.x > W + 12) Object.assign(m, mote(false));
      }
      const a = 0.2 + 0.6 * ((Math.sin((t / 1000) * m.tw + m.ph) + 1) / 2);
      ctx.fillStyle = col(a * 0.18);
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r * 3.2, 0, TAU); ctx.fill();
      ctx.fillStyle = `rgba(${Math.min(255, r + 110)},${Math.min(255, g + 80)},255,${a})`;
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, TAU); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function loop(t) {
    raf = requestAnimationFrame(loop);
    if (t - last < 33) return; // ~30 fps is plenty for a backdrop
    const dt = last ? Math.min(0.1, (t - last) / 1000) : 0;
    last = t;
    frame(t, dt);
  }
  function start() {
    cancelAnimationFrame(raf);
    last = 0;
    if (reduce.matches || document.hidden) { frame(performance.now(), 0); return; }
    raf = requestAnimationFrame(loop);
  }

  let rz = 0;
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { resize(); start(); }, 120); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancelAnimationFrame(raf); else start(); });
  if (reduce.addEventListener) reduce.addEventListener('change', start);
  resize();
  start();
})(window.ARISE);
