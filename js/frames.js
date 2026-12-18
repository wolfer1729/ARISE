/* ARISE — ornate "arcane" window frames, drawn as SVG and tinted by the active aura.
   The frame is a 9-slice border-image (200×200 art, 64-unit corners): a double line with concave
   corners, a rune sigil set in each corner notch and studs on the band between the lines.
   A gem crest sits on the top line, a small clasp on the bottom line, and system windows get a
   slowly turning rune circle behind their text. Everything is exposed as CSS custom properties:
   --frame, --crest, --pend, --side, --circle (+ the -warn variants for warning panels). */
(function (A) {
  'use strict';
  const reduce = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const url = svg => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  const r2 = n => Math.round(n * 100) / 100;
  const GLASS = '#050c1d';

  /* ---------- the 9-slice frame ----------
     The SVG needs a fixed width/height: without an intrinsic size the browser scales it to the whole
     window before slicing, and the corners stretch on tall windows. */
  function frame(c1, c2) {
    const o = x => r2(200 - x);
    const I = 14, R = 24;             // outer line: inset, concave corner radius (centred on the corner point)
    const J = 26, Q = R + (J - I);    // inner line: parallel to the outer one
    const k = r2(I + Math.sqrt(Q * Q - (J - I) * (J - I)));
    const path = (a, r, s) => `M${s} ${a}H${o(s)}A${r} ${r} 0 0 0 ${o(a)} ${s}V${o(s)}A${r} ${r} 0 0 0 ${o(s)} ${o(a)}` +
      `H${s}A${r} ${r} 0 0 0 ${a} ${o(s)}V${s}A${r} ${r} 0 0 0 ${s} ${a}Z`;
    const outer = path(I, R, I + R), inner = path(J, Q, k);
    // one corner (top-left), mirrored into the other three
    const sigil = `<g id="s">
      <path d="M38 14H25.5M14 38V25.5" stroke="${c1}" stroke-opacity=".7" stroke-width="1.1"/>
      <path d="M33 14A19 19 0 0 1 14 33" fill="none" stroke="${c1}" stroke-opacity=".45" stroke-width="1" stroke-dasharray="1.6 2.6"/>
      <circle cx="14" cy="14" r="10.5" fill="${GLASS}" stroke="${c1}" stroke-width="1.6"/>
      <circle cx="14" cy="14" r="7" fill="none" stroke="${c1}" stroke-opacity=".45" stroke-width=".8"/>
      <path d="M14 .8V3.4M.8 14H3.4" stroke="${c1}" stroke-width="1.2"/>
      <path d="M14 7.2L19 14L14 20.8L9 14Z" fill="${c1}" filter="url(#b)"/>
      <path d="M14 7.2L19 14L14 20.8L9 14Z" fill="url(#g)"/>
      <path d="M14 10.4L15.8 14L14 17.6L12.2 14Z" fill="#fff" fill-opacity=".85"/>
      <path d="M56 16.4L59.6 20L56 23.6L52.4 20ZM20 52.4L23.6 56L20 59.6L16.4 56Z" fill="${c1}" fill-opacity=".8"/>
    </g>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
      <defs>
        <filter id="b" filterUnits="userSpaceOnUse" x="-10" y="-10" width="220" height="220"><feGaussianBlur stdDeviation="2.4"/></filter>
        <clipPath id="c"><path d="${outer}"/></clipPath>
        <linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>
      </defs>
      <path d="${outer}" fill="${GLASS}" fill-opacity=".9"/>
      <path d="${outer}${inner}" fill-rule="evenodd" fill="${c1}" fill-opacity=".07"/>
      <path d="${outer}" fill="none" stroke="${c1}" stroke-opacity=".28" stroke-width="12" filter="url(#b)" clip-path="url(#c)"/>
      <path d="${outer}" fill="none" stroke="${c1}" stroke-opacity=".6" stroke-width="4" filter="url(#b)"/>
      <path d="${outer}" fill="none" stroke="${c1}" stroke-width="2.2"/>
      <path d="${outer}" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width=".7"/>
      <path d="${inner}" fill="none" stroke="${c1}" stroke-opacity=".5" stroke-width="1.3"/>
      ${sigil}
      <use href="#s" transform="matrix(-1 0 0 1 200 0)"/>
      <use href="#s" transform="matrix(1 0 0 -1 0 200)"/>
      <use href="#s" transform="matrix(-1 0 0 -1 200 200)"/>
    </svg>`;
  }

  /* ---------- gem crest on the top line (300×48 art, centre line y = 24) ---------- */
  function crest(c1, c2) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="48" viewBox="0 0 300 48">
      <defs>
        <filter id="b" filterUnits="userSpaceOnUse" x="-10" y="-10" width="320" height="68"><feGaussianBlur stdDeviation="2.4"/></filter>
        <linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>
      </defs>
      <g fill="none" stroke="${c1}" stroke-linecap="round">
        <path d="M128 18C106 8 76 9 50 17M172 18C194 8 224 9 250 17" stroke-opacity=".8" stroke-width="1.4"/>
        <path d="M129 31C114 38 94 38 78 32M171 31C186 38 206 38 222 32" stroke-opacity=".5" stroke-width="1.1"/>
        <path d="M134 14A18 18 0 0 1 166 14" stroke-width="1.4"/>
      </g>
      <path d="M121 22L16 24L121 26ZM179 22L284 24L179 26Z" fill="${c1}" fill-opacity=".9"/>
      <g fill="${c1}"><circle cx="50" cy="17" r="1.9"/><circle cx="250" cy="17" r="1.9"/><circle cx="78" cy="32" r="1.5"/><circle cx="222" cy="32" r="1.5"/></g>
      <path d="M128 17L133 24L128 31L123 24ZM172 17L177 24L172 31L167 24Z" fill="${GLASS}" stroke="${c1}" stroke-width="1.2"/>
      <path d="M128 20.5L130.5 24L128 27.5L125.5 24ZM172 20.5L174.5 24L172 27.5L169.5 24Z" fill="${c1}"/>
      <path d="M150 3.5L164 24L150 44.5L136 24Z" fill="${GLASS}" stroke="${c1}" stroke-width="1.3"/>
      <path d="M150 8.5L159.5 24L150 39.5L140.5 24Z" fill="${c1}" filter="url(#b)"/>
      <path d="M150 8.5L159.5 24L150 39.5L140.5 24Z" fill="url(#g)"/>
      <path d="M150 8.5V39.5M140.5 24H159.5" stroke="#fff" stroke-opacity=".35" stroke-width=".7"/>
      <circle cx="150" cy="3.5" r="1.6" fill="#fff"/>
    </svg>`;
  }

  /* ---------- clasp on the bottom line (160×28 art, centre line y = 14) ---------- */
  function pend(c1, c2) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="28" viewBox="0 0 160 28">
      <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
      <path d="M68 12.6L10 14L68 15.4ZM92 12.6L150 14L92 15.4Z" fill="${c1}" fill-opacity=".85"/>
      <g fill="${c1}"><circle cx="64" cy="14" r="2"/><circle cx="96" cy="14" r="2"/></g>
      <path d="M80 2.5L89 14L80 25.5L71 14Z" fill="${GLASS}" stroke="${c1}" stroke-width="1.2"/>
      <path d="M80 6.5L85.5 14L80 21.5L74.5 14Z" fill="url(#g)"/>
    </svg>`;
  }

  /* ---------- side clasp, halfway down each side line (32×96 art, centre line x = 16): a lens around a gem ---------- */
  function side(c1, c2) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="96" viewBox="0 0 32 96">
      <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
      <path d="M16 14Q3 48 16 82Q29 48 16 14Z" fill="${GLASS}" fill-opacity=".85" stroke="${c1}" stroke-width="1.6"/>
      <path d="M16 24Q9 48 16 72Q23 48 16 24Z" fill="none" stroke="${c1}" stroke-opacity=".5" stroke-width="1"/>
      <g fill="${c1}"><circle cx="16" cy="8" r="2.2"/><circle cx="16" cy="88" r="2.2"/></g>
      <path d="M16 38L22 48L16 58L10 48Z" fill="url(#g)"/>
      <path d="M16 42.5L18.4 48L16 53.5L13.6 48Z" fill="#fff" fill-opacity=".85"/>
    </svg>`;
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

  const cache = {};
  function art(c1, c2) {
    const key = c1 + c2 + (reduce.matches ? 'r' : '');
    return cache[key] || (cache[key] = {
      frame: url(frame(c1, c2)), crest: url(crest(c1, c2)), pend: url(pend(c1, c2)), side: url(side(c1, c2)), circle: url(circle(c1)),
    });
  }

  let applied = '';
  A.frames = {
    /* set the frame art for an aura on the document root */
    apply(c1, c2) {
      const key = c1 + c2 + (reduce.matches ? 'r' : '');
      if (key === applied) return;
      applied = key;
      const st = document.documentElement.style, a = art(c1, c2), w = art('#ffb547', '#b45309');
      st.setProperty('--frame', a.frame); st.setProperty('--crest', a.crest);
      st.setProperty('--pend', a.pend); st.setProperty('--side', a.side); st.setProperty('--circle', a.circle);
      st.setProperty('--frame-warn', w.frame); st.setProperty('--crest-warn', w.crest); st.setProperty('--pend-warn', w.pend); st.setProperty('--side-warn', w.side);
    },
    art,
  };
})(window.ARISE = window.ARISE || {});
