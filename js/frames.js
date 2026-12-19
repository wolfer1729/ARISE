/* ARISE — angular steel window frames, drawn as SVG and tinted by the active aura.
   The frame is a 9-slice border-image: 240×240 art with 100-unit corners, shown at 50px with a 6px outset.
   Gunmetal plates with a raised outer rail that steps in and out at angles, a glowing channel round the
   window, light traces in the corners. Pieces that must not stretch (raised tabs, vents, status lights)
   are separate SVGs placed along the edges by a background layer list.
   The angles come from a seed (SEED below): another seed gives another set of angles and pieces.
   Exposed as CSS custom properties: --frame, --pieces (panels), --pieces-win (system windows), --circle,
   plus --frame-warn and --pieces-warn for warning panels. */
(function (A) {
  'use strict';
  const reduce = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const url = svg => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  const SEED = 1207;

  /* ---------- geometry ---------- */
  const r2 = n => Math.round(n * 100) / 100;
  const P = ps => 'M' + ps.map(p => r2(p[0]) + ' ' + r2(p[1])).join('L') + 'Z';
  const PL = ps => 'M' + ps.map(p => r2(p[0]) + ' ' + r2(p[1])).join('L');
  const ring = (a, b) => P(a) + P(b);
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  function inN(a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; }
  // inward offset of a clockwise polygon (mitred corners); a negative d grows it
  function inset(ps, d) {
    const n = ps.length;
    return ps.map((p, k) => {
      const a = inN(ps[(k - 1 + n) % n], p), b = inN(p, ps[(k + 1) % n]);
      const f = d / (1 + a[0] * b[0] + a[1] * b[1]);
      return [p[0] + (a[0] + b[0]) * f, p[1] + (a[1] + b[1]) * f];
    });
  }
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  /* ---------- colour + light ---------- */
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const hex = c => '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
  const LIGHT = (() => { const x = -0.42, y = -0.9, l = Math.hypot(x, y); return [x / l, y / l]; })();
  const tone = (st, n, k = 1) => mix(st.dark, st.light, Math.max(0, Math.min(1, 0.5 + 0.5 * k * (n[0] * LIGHT[0] + n[1] * LIGHT[1]))));

  // gunmetal: plate = the recessed band, flat = the top of the raised rail, halo = aura glow around the outside
  const STEEL = { dark: '#16191e', plate: '#2a2f36', flat: '#5f6772', light: '#aeb7c1', hi: '#eef2f6', edge: '#06080a', halo: .28 };

  /* ---------- sizes, in art units (1 unit = 0.5px on screen) ----------
     Levels are distances from the art's outer edge:
     LR raised outer edge, LO normal outer edge, RW rail width, LI the window edge,
     LW the lip down into the window, CH the glowing channel. PT..PB is free plate for vents and lights. */
  const W = 240, K = 100;
  const LR = 5, LO = 14, RW = 6, LI = 34, LW = 3, CH = 2.5;
  const PT = LO + RW + 1.2, PB = LI - LW - CH - 1.2, PM = (LI - LW - CH - LO - RW) / 2;
  const BRUSH = .3; // strength of the brushed streaks

  /* ---------- drawing primitives ---------- */
  const face = (ps, c) => `<path d="${P(ps)}" fill="${c}" stroke="${c}" stroke-width=".4" stroke-linejoin="round"/>`;
  const line = (ps, c, w, op = 1) => `<path d="${P(ps)}" fill="none" stroke="${c}" stroke-width="${w}" stroke-opacity="${op}" stroke-linejoin="round"/>`;
  function slope(a, b, st, dir, k = 1) {
    let s = '';
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length, n = inN(a[i], a[j]);
      s += face([a[i], a[j], b[j], b[i]], tone(st, [n[0] * dir, n[1] * dir], k));
    }
    return s;
  }
  // the raised outer rail: outer bevel, flat top, inner bevel down to the plate
  function rail(o, st) {
    const a = inset(o, 1.6), b = inset(o, RW - 1.4), c = inset(o, RW);
    return slope(o, a, st, -1) + `<path d="${ring(a, b)}" fill-rule="evenodd" fill="${st.flat}"/>` + slope(b, c, st, 1, .8) +
      line(a, st.hi, .45, .45) + line(o, st.edge, .7);
  }
  const glowLine = (d, c, w, op = 1) =>
    `<path d="${d}" fill="none" stroke="${c}" stroke-width="${r2(w * 3.2)}" stroke-opacity="${r2(op * .75)}" filter="url(#gl)" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="${d}" fill="none" stroke="${mix(c, '#ffffff', .35)}" stroke-width="${w}" stroke-opacity="${op}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const cap = ([x, y], c) => `<rect x="${r2(x - 1.3)}" y="${r2(y - 1.3)}" width="2.6" height="2.6" fill="${mix(c, '#ffffff', .45)}"/>`;
  const screw = ([x, y], r, st) => `<circle cx="${r2(x)}" cy="${r2(y)}" r="${r}" fill="${st.dark}"/>` +
    `<circle cx="${r2(x - .25)}" cy="${r2(y - .25)}" r="${r2(r * .78)}" fill="${st.light}"/>` +
    `<path d="M${r2(x - r * .55)} ${r2(y + r * .55)}L${r2(x + r * .55)} ${r2(y - r * .55)}" stroke="${st.edge}" stroke-width=".45"/>`;
  // a groove cut across a face: dark line with a lit far wall
  const groove = (a, b, st) => `<path d="${PL([a, b])}" stroke="#000" stroke-opacity=".75" stroke-width=".9"/>` +
    `<path d="${PL([[a[0] + .7, a[1] + .7], [b[0] + .7, b[1] + .7]])}" stroke="${st.hi}" stroke-opacity=".3" stroke-width=".5"/>`;

  /* ---------- SVG wrapper ---------- */
  const brushFilter = (id, f, w, h) => `<filter id="${id}" filterUnits="userSpaceOnUse" x="0" y="0" width="${r2(w)}" height="${r2(h)}">` +
    `<feTurbulence type="fractalNoise" baseFrequency="${f}" numOctaves="2" seed="4" result="n"/>` +
    `<feColorMatrix in="n" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  1.8 0 0 0 -.92" result="w"/>` +
    `<feColorMatrix in="n" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -1.8 0 0 0 .78" result="k"/>` +
    `<feMerge><feMergeNode in="w"/><feMergeNode in="k"/></feMerge></filter>`;
  const doc = (w, h, body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${r2(w)}" height="${r2(h)}" viewBox="0 0 ${r2(w)} ${r2(h)}"><defs>` +
    `<filter id="gl" filterUnits="userSpaceOnUse" x="-20" y="-20" width="${r2(w + 40)}" height="${r2(h + 40)}"><feGaussianBlur stdDeviation="1.6"/></filter>` +
    `<filter id="sh" filterUnits="userSpaceOnUse" x="-20" y="-20" width="${r2(w + 40)}" height="${r2(h + 40)}"><feGaussianBlur stdDeviation="2.4"/></filter>` +
    brushFilter('bh', '.004 .7', w, h) + brushFilter('bv', '.7 .004', w, h) + defs + `</defs>${body}</svg>`;

  /* ---------- corners ----------
     A corner is drawn as if it were the top-left one, then mirrored into place. Its outline runs from the
     left edge (x = level, y = K) round to the top edge (x = K, y = level), so both edges leave the corner
     at the normal levels; everything with an angle stays at least 12 units inside the corner square. */
  const SG = [[1, 1], [-1, 1], [-1, -1], [1, -1]]; // TL, TR, BR, BL: clockwise
  const pt = ([x, y], [sx, sy]) => [sx < 0 ? W - x : x, sy < 0 ? W - y : y];
  const place = (ps, sg) => { const q = ps.map(p => pt(p, sg)); return sg[0] * sg[1] < 0 ? q.reverse() : q; };

  function cornerShape(R) {
    const ri = (a, b) => a + R() * (b - a);
    // each side near the corner is raised (thicker), flush, or set back a little
    const lvl = () => { const t = R(); return t < .55 ? LR - 1 + R() * 3 : t < .8 ? LO : LO + 3; };
    const Lv = lvl(), Lh = lvl(), cx = ri(12, 40), cy = ri(12, 40);
    // where a raised or set-back stretch ends: past the cut, and at least 12 units short of the corner square's edge
    const jog = from => { const b = ri(Math.max(50, from + 8), 76); return { b, run: ri(3, Math.min(16, 88 - b)) }; };
    const jogV = Lv !== LO ? jog(Lh + cy) : null, jogH = Lh !== LO ? jog(Lv + cx) : null;
    const O = [[LO, K]];
    if (jogV) O.push([LO, jogV.b + jogV.run], [Lv, jogV.b]);
    O.push([Lv, Lh + cy]);
    if (R() < .45) { const m = lerp([Lv, Lh + cy], [Lv + cx, Lh], ri(.35, .65)), k = ri(-4, 3); O.push([m[0] + k, m[1] + k]); }
    O.push([Lv + cx, Lh]);
    if (jogH) O.push([jogH.b, Lh], [jogH.b + jogH.run, LO]);
    O.push([K, LO]);
    // the window edge: its own cut, sometimes stepping in near the corner
    const Iv = R() < .45 ? LI + ri(3, 6) : LI, Ih = R() < .45 ? LI + ri(3, 6) : LI;
    const jv = Iv !== LI ? { b: ri(72, 80), run: ri(2.5, 5) } : null, jh = Ih !== LI ? { b: ri(72, 80), run: ri(2.5, 5) } : null;
    const inner = (icx, icy) => {
      const I = [[LI, K]];
      if (jv) I.push([LI, jv.b + jv.run], [Iv, jv.b]);
      I.push([Iv, Ih + icy], [Iv + icx, Ih]);
      if (jh) I.push([jh.b, Ih], [jh.b + jh.run, LI]);
      I.push([K, LI]);
      return I;
    };
    // the band is thin, so a big outer cut needs a big window cut behind it: grow the window cut until the plate stays open
    let icx = ri(6, 22), icy = ri(6, 22), I = inner(icx, icy);
    for (let n = 0; n < 14 && !plateOpen(O, I); n++) { icx = Math.min(icx + 2, 30); icy = Math.min(icy + 2, 30); I = inner(icx, icy); }
    return { O, I, Lv, Lh, cx, cy, jogV, jogH, deco: R() < .5 ? 'grip' : 'trace' };
  }
  // is there at least 2 units of plate between the rail and the channel all round this corner?
  function inPoly(p, poly) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  function edgeDist(p, poly) {
    let d = 1e9;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], dx = b[0] - a[0], dy = b[1] - a[1];
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      d = Math.min(d, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy));
    }
    return d;
  }
  function plateOpen(O, I) {
    const close = (ps, l) => [...ps, [K + 60, l], [K + 60, K + 60], [l, K + 60]]; // closed far outside the corner square
    const o3 = inset(close(O, LO), RW), c0 = inset(close(I, LI), -(LW + CH));
    return c0.slice(0, I.length).every(p => inPoly(p, o3) && edgeDist(p, o3) >= 2) &&
      o3.slice(0, O.length).every(p => !inPoly(p, c0) && edgeDist(p, c0) >= 2);
  }
  // grip grooves across a raised stretch of rail
  function grips(c, sg, st) {
    let s = '';
    const g = (a, b) => groove(pt(a, sg), pt(b, sg), st);
    if (c.jogH && c.Lh < LO) { const x0 = c.Lv + c.cx + 4; for (let x = c.jogH.b - 2, n = 0; x > x0 && n < 6; x -= 3.4, n++) s += g([x, c.Lh + 1.5], [x - 1.2, c.Lh + RW - 1.4]); }
    if (c.jogV && c.Lv < LO) { const y0 = c.Lh + c.cy + 4; for (let y = c.jogV.b - 2, n = 0; y > y0 && n < 6; y -= 3.4, n++) s += g([c.Lv + 1.5, y], [c.Lv + RW - 1.4, y - 1.2]); }
    return s;
  }

  /* ---------- the frame ---------- */
  function frameArt(st, R, c1, c2) {
    const cs = [0, 1, 2, 3].map(() => cornerShape(R));
    const O = [], I = [], spans = [];
    cs.forEach((c, i) => { const s = O.length; O.push(...place(c.O, SG[i])); spans.push([s, O.length - 1]); I.push(...place(c.I, SG[i])); });
    const O3 = inset(O, RW), C0 = inset(I, -(LW + CH)), Cm = inset(I, -(LW + CH / 2)), C1 = inset(I, -LW), T = inset(O, RW + PM);
    // corner details: grip grooves on raised rail, or a light trace following the outline
    let grip = '', trace = '';
    cs.forEach((c, i) => {
      if (c.deco === 'grip' && (c.Lv < LO || c.Lh < LO)) { grip += grips(c, SG[i], st); return; }
      const [s, e] = spans[i], pts = T.slice(s + 1, e);
      if (pts.length < 2) return;
      const ext = (p, q) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]), t = Math.min(14, d - 10) / d; return t > .05 ? lerp(p, q, t) : null; };
      const a = ext(pts[0], T[s]), b = ext(pts[pts.length - 1], T[e]);
      if (a) pts.unshift(a);
      if (b) pts.push(b);
      trace += glowLine(PL(pts), c1, .6, .75) + cap(pts[0], c1) + cap(pts[pts.length - 1], c1);
    });
    const h = W / 2;
    const body =
      `<clipPath id="ci"><path d="${P(I)}"/></clipPath>` +
      `<clipPath id="mt"><path d="${ring(O, I)}" clip-rule="evenodd"/></clipPath>` +
      `<clipPath id="pl"><path d="${ring(O3, C0)}" clip-rule="evenodd"/></clipPath>` +
      `<clipPath id="tb"><path d="M0 0H${W}L${h} ${h}ZM0 ${W}H${W}L${h} ${h}Z"/></clipPath>` +
      `<clipPath id="lr"><path d="M0 0V${W}L${h} ${h}ZM${W} 0V${W}L${h} ${h}Z"/></clipPath>` +
      // shadow and the aura halo outside, the window inside
      `<path d="${P(O)}" fill="#000" fill-opacity=".55" filter="url(#sh)" transform="translate(1 2)"/>` +
      (st.halo ? `<path d="${P(O)}" fill="none" stroke="${c1}" stroke-width="2.6" stroke-opacity="${st.halo}" filter="url(#gl)"/>` : '') +
      `<path d="${P(I)}" fill="${mix('#070a10', c2, .06)}" fill-opacity=".96"/>` +
      `<path d="${P(I)}" fill="none" stroke="#000" stroke-opacity=".7" stroke-width="9" filter="url(#sh)" clip-path="url(#ci)"/>` +
      // steel: plate, rail, glowing channel, lip down into the window
      `<path d="${ring(O, I)}" fill-rule="evenodd" fill="${st.plate}"/>` + rail(O, st) +
      `<path d="${ring(C0, C1)}" fill-rule="evenodd" fill="#020306"/>` + glowLine(P(Cm), c1, .9, .9) +
      slope(C1, I, st, 1, .9) + line(I, st.edge, .6) + line(C0, st.edge, .5, .8) +
      // brushed streaks: along the bars, so stretching only makes them longer
      `<g clip-path="url(#mt)" opacity="${BRUSH}"><g clip-path="url(#tb)"><rect width="${W}" height="${W}" filter="url(#bh)"/></g>` +
      `<g clip-path="url(#lr)"><rect width="${W}" height="${W}" filter="url(#bv)"/></g></g>` +
      grip + `<g clip-path="url(#pl)">${trace}</g>`;
    return doc(W, W, body);
  }

  /* ---------- edge pieces (not stretched) ----------
     Drawn in bar coordinates: u runs along the edge (0..L), v across it from the art's outer edge. */
  function mapper(side, L, h) {
    const f = { t: ([u, v]) => [u, v], b: ([u, v]) => [u, h - v], l: ([u, v]) => [v, u], r: ([u, v]) => [h - v, u] }[side];
    const flip = side === 'b' || side === 'l', horiz = side === 't' || side === 'b';
    return { f, poly: ps => { const q = ps.map(f); return flip ? q.reverse() : q; }, W: horiz ? L : h, H: horiz ? h : L, horiz };
  }
  function edgePiece(p, st, c1) {
    const R = rng(p.seed), L = p.len, h = LI + 6, m = mapper(p.side, L, h), F = m.f, FP = m.poly, pad = 6;
    const brushed = d => `<clipPath id="bm"><path d="${d}"/></clipPath><g clip-path="url(#bm)" opacity="${BRUSH}"><rect width="${r2(m.W)}" height="${r2(m.H)}" filter="url(#${m.horiz ? 'bh' : 'bv'})"/></g>`;
    // an engraved panel line around a stretch of plate
    const panel = (u0, u1) => { const q = FP([[u0, PT - 1.6], [u1, PT - 1.6], [u1, PB + 1.6], [u0, PB + 1.6]]);
      return line(q.map(([x, y]) => [x + .5, y + .5]), st.hi, .45, .18) + line(q, '#000', .6, .6); };
    let body = '', defs = '';
    if (p.kind === 'tab') {
      // the rail steps outward over a stretch, at random angles; its ends fade into the frame's own rail
      const ra = 3 + R() * 14, rb = 3 + R() * 14, Lt = LR - 1 + R() * 2.5;
      const top = [[-40, LO], [pad, LO], [pad + ra, Lt], [L - pad - rb, Lt], [L - pad, LO], [L + 40, LO]];
      const Q = [...top, [L + 40, 240], [-40, 240]], Q3 = inset(Q, RW);
      const under = [...Q3.slice(0, 6), [L + 40, LO + RW + .8], [-40, LO + RW + .8]], metal = [...top, [L + 40, LO + RW + .8], [-40, LO + RW + .8]];
      const g = m.horiz ? `x2="${L}" y2="0"` : `x2="0" y2="${L}"`;
      defs = `<linearGradient id="fg" gradientUnits="userSpaceOnUse" x1="0" y1="0" ${g}><stop offset="0" stop-color="#fff" stop-opacity="0"/>` +
        `<stop offset="${r2((pad - .5) / L)}" stop-color="#fff"/><stop offset="${r2((L - pad + .5) / L)}" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
        `<mask id="fm" maskUnits="userSpaceOnUse" x="0" y="0" width="${r2(m.W)}" height="${r2(m.H)}"><rect width="${r2(m.W)}" height="${r2(m.H)}" fill="url(#fg)"/></mask>`;
      let gr = '';
      if (R() < .55) for (let u = pad + ra + 4, n = 0; u < L - pad - rb - 4 && n < 8; u += 3.4, n++) gr += groove(F([u, Lt + 1.5]), F([u - 1.2, Lt + RW - 1.4]), st);
      body = `<g mask="url(#fm)">` + (st.halo ? `<path d="${PL(top.map(F))}" fill="none" stroke="${c1}" stroke-width="2.6" stroke-opacity="${st.halo}" filter="url(#gl)"/>` : '') +
        `<path d="${P(FP(under))}" fill="${st.plate}"/>` + rail(FP(Q), st) + brushed(P(FP(metal))) + gr + '</g>';
    } else if (p.kind === 'clamp') {
      // a bracket bolted across the band, every corner cut at its own angle
      const v0 = LO - 3 - R() * 3, v1 = LI - 1.5, u0 = pad, u1 = L - pad, k = () => 1 + R() * 4;
      const o = FP([[u0 + k(), v0], [u1 - k(), v0], [u1, v0 + k()], [u1, v1 - k()], [u1 - k(), v1], [u0 + k(), v1], [u0, v1 - k()], [u0, v0 + k()]]), o1 = inset(o, 1.8);
      const slit = FP([[L / 2 - .9, v0 + 6], [L / 2 + .9, v0 + 6], [L / 2 + .9, v1 - 7.5], [L / 2 - .9, v1 - 7.5]]);
      body = `<path d="${P(o)}" fill="#000" fill-opacity=".6" filter="url(#sh)" transform="translate(.8 1.6)"/>` +
        slope(o, o1, st, -1) + face(o1, mix(st.flat, st.plate, .3)) + line(o1, st.hi, .4, .35) + line(o, st.edge, .7) + brushed(P(o)) +
        `<path d="${P(slit)}" fill="#010204"/>` + glowLine(PL([F([L / 2, v0 + 7]), F([L / 2, v1 - 8.5])]), c1, .7, .9) +
        screw(F([L / 2, v0 + 3.2]), 1.3, st) + screw(F([L / 2, v1 - 3.4]), 1.3, st);
    } else if (p.kind === 'hatch') {
      // slanted vents with aura light leaking out
      const sl = (R() < .5 ? -1 : 1) * (.25 + R() * .6) * (PB - PT), n = Math.max(2, Math.floor((L - 2 * pad - Math.abs(sl) - 2) / 4.4) + 1);
      const span = (n - 1) * 4.4 + 2 + Math.abs(sl), us = (L - span) / 2 + (sl < 0 ? -sl : 0);
      const slots = Array.from({ length: n }, (_, k) => { const x = us + k * 4.4; return [[x, PT], [x + 2, PT], [x + 2 + sl, PB], [x + sl, PB]]; });
      body = panel(pad - 2, L - pad + 2) +
        slots.map(q => `<path d="${P(FP(q))}" fill="${c1}" fill-opacity=".4" filter="url(#gl)"/>`).join('') +
        slots.map(q => `<path d="${P(FP(q))}" fill="#010204" fill-opacity=".9"/><path d="${PL([q[1], q[2]].map(F))}" stroke="${st.light}" stroke-opacity=".35" stroke-width=".5"/>`).join('');
    } else if (p.kind === 'lights') {
      // a row of status lights, one of them dark
      const vm = (PT + PB) / 2, off = Math.floor(R() * p.n);
      body = panel(pad - 2, L - pad + 2) + Array.from({ length: p.n }, (_, i) => {
        const u = pad + 1 + i * 5, q = FP([[u, vm - 1.5], [u + 3, vm - 1.5], [u + 3, vm + 1.5], [u, vm + 1.5]]);
        return i === off ? `<path d="${P(q)}" fill="#0b0e13" stroke="#000" stroke-width=".4"/>`
          : `<path d="${P(q)}" fill="${c1}" fill-opacity=".85" filter="url(#gl)"/><path d="${P(q)}" fill="${mix(c1, '#ffffff', .5)}"/>`;
      }).join('');
    } else {
      // a light trace running along the plate with one jog
      const y1 = PT + .8, y2 = PB - .8, j = pad + (L - 2 * pad) * (.25 + R() * .3), run = (y2 - y1) * (.6 + R() * 1.2);
      const q = R() < .5 ? [[pad, y1], [j, y1], [j + run, y2], [L - pad, y2]] : [[pad, y2], [j, y2], [j + run, y1], [L - pad, y1]];
      body = glowLine(PL(q.map(F)), c1, .6, .8) + cap(F(q[0]), c1) + cap(F(q[3]), c1);
    }
    return { side: p.side, at: p.at, w: m.W, h: m.H, svg: doc(m.W, m.H, body, defs) };
  }
  // where the pieces go: random kinds, sizes and places, kept apart
  function plan(R) {
    const out = [], used = { t: [], b: [], l: [], r: [] }, ri = (a, b) => a + R() * (b - a);
    const add = (side, kind, len, lo, hi, extra = {}) => {
      const half = len / 2 / (side === 't' || side === 'b' ? 640 : 280);
      for (let k = 0; k < 16; k++) {
        const at = ri(lo, hi);
        if (used[side].every(([a, hf]) => Math.abs(a - at) > hf + half + .05)) {
          used[side].push([at, half]); out.push({ side, at: r2(at), kind, len: Math.round(len), seed: Math.floor(R() * 1e6), ...extra }); return;
        }
      }
    };
    const extra = (side, lo, hi, short) => {
      const t = R();
      if (t < .4) add(side, 'hatch', short ? ri(24, 32) : ri(30, 52), lo, hi);
      else if (t < .7) { const n = 3 + Math.floor(R() * 2); add(side, 'lights', 2 * 6 + n * 5, lo, hi, { n }); }
      else if (!short) add(side, 'trace', ri(40, 70), lo, hi);
    };
    add('t', 'tab', ri(80, 170), .2, .8);
    if (R() < .75) extra('t', .15, .85);
    if (R() < .7) add('b', 'tab', ri(56, 120), .2, .8);
    if (R() < .85) extra('b', .15, .85);
    for (const side of ['l', 'r']) {
      if (R() < .5) add(side, 'tab', ri(36, 64), .3, .7); else add(side, 'clamp', ri(24, 30), .3, .7);
      if (R() < .4) extra(side, .25, .75, true);
    }
    return out;
  }

  /* ---------- rune circle behind system-window text (turns slowly unless reduced motion) ---------- */
  function circle(c1) {
    const spin = (dur, dir) => reduce.matches ? '' :
      `<animateTransform attributeName="transform" type="rotate" from="0 100 100" to="${dir * 360} 100 100" dur="${dur}s" repeatCount="indefinite"/>`;
    let ticks = '', runes = '';
    for (let i = 0; i < 48; i++) {
      const a = i / 48 * Math.PI * 2, long = i % 4 === 0, r1 = 88, r0 = long ? 82 : 85;
      ticks += `M${r2(100 + r0 * Math.cos(a))} ${r2(100 + r0 * Math.sin(a))}L${r2(100 + r1 * Math.cos(a))} ${r2(100 + r1 * Math.sin(a))}`;
    }
    // small invented glyphs around the middle ring: each a short vertical stroke with a varying mark
    const marks = ['M0 -4V4M-2.5 -1.5L0 -4L2.5 -1.5', 'M0 -4V4M-2.5 1.5H2.5', 'M-2.5 -4L0 4L2.5 -4', 'M0 -4V4M0 0L2.5 -2.5', 'M-2.5 -3.5H2.5M0 -3.5V4', 'M0 -4V4M-2.5 2.5L0 0L2.5 2.5'];
    for (let i = 0; i < 18; i++) {
      const a = i / 18 * 360;
      runes += `<path transform="rotate(${a} 100 100) translate(100 31)" d="${marks[i % marks.length]}"/>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
      <g fill="none" stroke="${c1}" stroke-width="1">
        <g>${spin(140, 1)}
          <circle cx="100" cy="100" r="94" stroke-width="1.4"/>
          <circle cx="100" cy="100" r="90" stroke-opacity=".6"/>
          <path d="${ticks}" stroke-opacity=".8"/>
        </g>
        <g>${spin(90, -1)}
          <circle cx="100" cy="100" r="75"/>
          <circle cx="100" cy="100" r="62" stroke-opacity=".7"/>
          <g stroke-width="1.1" stroke-linecap="round">${runes}</g>
          <path d="M100 25L153 47L175 100L153 153L100 175L47 153L25 100L47 47Z" stroke-opacity=".55"/>
        </g>
        <g>${spin(60, 1)}
          <path d="M100 38L162 100L100 162L38 100ZM56.2 56.2H143.8V143.8H56.2Z" stroke-opacity=".7"/>
          <circle cx="100" cy="100" r="30"/>
          <circle cx="100" cy="100" r="22" stroke-dasharray="3 4"/>
        </g>
        <path d="M100 86L108 100L100 114L92 100Z" fill="${c1}" fill-opacity=".5"/>
      </g>
    </svg>`;
  }

  /* ---------- pieces as CSS background layers ----------
     Each piece is centred at its fraction of the edge, but kept clear of the 50px corner art.
     A background-position percentage is a share of (box - image), so centring at fraction f is
     f·100% + size·(f − 0.5). The layers paint over a box that covers the frame art exactly. */
  const S = 0.5, M = 52; // px per art unit; distance kept from the box ends
  function layers(pieces) {
    return pieces.map(p => {
      const w = r2(p.w * S), h = r2(p.h * S), f = p.at, len = p.side === 't' || p.side === 'b' ? w : h;
      const along = `clamp(${M}px, calc(${r2(f * 100)}% + ${r2(len * (f - .5))}px), calc(100% - ${M}px))`;
      const pos = p.side === 't' ? `${along} 0` : p.side === 'b' ? `${along} 100%` : p.side === 'l' ? `0 ${along}` : `100% ${along}`;
      return `${url(p.svg)} ${pos} / ${w}px ${h}px no-repeat`;
    }).join(', ');
  }

  const cache = {};
  function art(c1, c2) {
    const key = c1 + c2 + (reduce.matches ? 'r' : '');
    if (cache[key]) return cache[key];
    const plans = plan(rng(SEED + 7919)), pieces = plans.map(p => edgePiece(p, STEEL, c1));
    // panels come in every height, so their sides only get the tabs; system windows get everything
    const forPanel = pieces.filter((p, i) => p.side === 't' || p.side === 'b' || plans[i].kind === 'tab');
    return (cache[key] = { frame: url(frameArt(STEEL, rng(SEED), c1, c2)), pieces: layers(forPanel), win: layers(pieces), circle: url(circle(c1)) });
  }

  let applied = '';
  A.frames = {
    /* set the frame art for an aura on the document root */
    apply(c1, c2) {
      const key = c1 + c2 + (reduce.matches ? 'r' : '');
      if (key === applied) return;
      applied = key;
      const st = document.documentElement.style, a = art(c1, c2), w = art('#ffb547', '#b45309');
      st.setProperty('--frame', a.frame); st.setProperty('--pieces', a.pieces); st.setProperty('--pieces-win', a.win); st.setProperty('--circle', a.circle);
      st.setProperty('--frame-warn', w.frame); st.setProperty('--pieces-warn', w.pieces);
    },
    art,
  };
})(window.ARISE = window.ARISE || {});
