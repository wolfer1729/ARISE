/* ARISE — UI layer: rendering, input, system windows, sound. */
(function (A) {
  'use strict';
  const E = A.engine, U = A.util, C = A.cloud, esc = U.esc, fmt = U.fmt;
  const $ = (s, r = document) => r.querySelector(s);
  const S = () => E.state;
  const CORE = ['STR', 'AGI', 'END', 'MND'];
  const TIER = ['Tier I', 'Tier II', 'Tier III'];
  const GH = '<svg class="gh-i" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>';

  const UI = (A.ui = {
    tab: 'status', logTab: 'train', cat: 'all', shopTab: 'weapons', jTab: 'overview', friendSort: 'level',
    sheet: null, lastAct: {}, friendMsg: null, bodyM: 'weight', bodyRange: '90',
  });

  /* ================= sound & haptics ================= */
  const Sfx = {
    ctx: null,
    play(kind) {
      if (!S().profile.sound) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = this.ctx || new AC();
        const c = this.ctx;
        const notes = { log: [660, 990], level: [523, 659, 784, 1047, 1319], buy: [880, 1175, 1568], bad: [196, 147], quest: [784, 1047], rank: [392, 523, 659, 784, 1047, 1568] }[kind] || [660];
        notes.forEach((f, i) => {
          const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * 0.085;
          o.type = kind === 'bad' ? 'sawtooth' : 'triangle';
          o.frequency.setValueAtTime(f, t);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(kind === 'bad' ? 0.05 : 0.09, t + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
          o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.3);
        });
      } catch (e) {}
    },
  };
  const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };

  /* ================= small helpers ================= */
  const coinI = '<i class="coin-i" aria-hidden="true"></i>';
  const num = x => (Number.isFinite(+x) ? +x : 0);
  const SWEEP = '<i class="fx-sweep" aria-hidden="true"></i>'; // light running along a window's top edge
  const panel = (title, body, o = {}) =>
    `<section class="panel ${o.cls || ''}"${o.id ? ` id="${o.id}"` : ''}>${SWEEP}<header class="ph"><span class="ph-t">${title}</span>${o.right ? `<span class="ph-r">${o.right}</span>` : ''}</header>${body}</section>`;
  const bar = (pct, cls = '', color) =>
    `<div class="bar ${cls}"><i style="width:${U.clamp(num(pct), 0, 100).toFixed(1)}%${color ? `;background:${color}` : ''}"></i></div>`;
  const tile = (label, value, sub) => `<div class="tile"><small>${label}</small><b>${value}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
  const seg = (items, cur, action, cls = '') =>
    `<div class="seg ${cls}" role="tablist">${items.map(i => `<button role="tab" aria-selected="${i.id === cur}" class="${i.id === cur ? 'on' : ''}" data-a="${action}" data-id="${i.id}">${i.name}</button>`).join('')}</div>`;
  const rankBadge = (id, size = '') => {
    const r = A.RANKS.find(x => x.id === id) || A.RANKS[0];
    return `<span class="rk ${size}" style="--rc:${r.color}">${r.id}</span>`;
  };
  const avatar = (url, fallback, cls = '') =>
    /^https:\/\//.test(url || '') ? `<img class="av ${cls}" src="${esc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="av ${cls}">${esc(fallback)}</span>`;
  const timeOf = ts => new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const dayLabel = k => {
    const t = U.dayKey();
    if (k === t) return 'Today';
    if (k === U.addDays(t, -1)) return 'Yesterday';
    return U.parseDay(k).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  };
  const ago = ts => {
    const s = Math.max(0, (Date.now() - ts) / 1000);
    if (s < 90) return 'just now';
    if (s < 3600) return `${Math.round(s / 60)} min ago`;
    if (s < 86400) return `${Math.round(s / 3600)} h ago`;
    return `${Math.round(s / 86400)} d ago`;
  };
  const untilMidnight = () => {
    const n = new Date(), m = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1), ms = m - n;
    return `${Math.floor(ms / 36e5)}h ${Math.floor((ms % 36e5) / 6e4)}m`;
  };
  const statEffect = (s, d) => ({
    STR: `+${Math.round(d.strDmg * 100)}% Rift dmg`,
    AGI: `${Math.round(d.crit * 100)}% crit`,
    END: `+${U.pct(d.endCoin)} coins`,
    VIT: `−${U.pct(Math.min(0.3, d.stats.VIT / 600))} junk cost`,
    MND: `+${U.pct(d.mndXP)} XP`,
  }[s]);
  const perkText = it => {
    const p = it.perks || {}, out = [];
    if (it.atk) out.push(`ATK ${it.atk}`);
    if (p.coin) out.push(`+${U.pct(p.coin)} coins`);
    if (p.xp) out.push(`+${U.pct(p.xp)} XP`);
    for (const c in p.coinCat || {}) out.push(`+${U.pct(p.coinCat[c])} coins from ${catName(c)}`);
    for (const c in p.xpCat || {}) out.push(`+${U.pct(p.xpCat[c])} XP from ${catName(c)}`);
    if (p.crit) out.push(`+${U.pct(p.crit)} crit`);
    if (p.rift) out.push(`+${U.pct(p.rift)} Rift dmg`);
    if (p.junk) out.push(`−${U.pct(p.junk)} junk penalty`);
    if (p.streakCap) out.push(`streak bonus cap +${U.pct(p.streakCap)}`);
    if (p.shield) out.push('weekly streak shield');
    if (p.noPenalty) out.push('no idle-day penalties');
    const st = p.stats || {};
    const keys = Object.keys(st);
    if (keys.length === 5) out.push(`+${st.STR} all stats`);
    else keys.forEach(k => out.push(`+${st[k]} ${k}`));
    return out.join(' · ') || 'No bonus';
  };
  const catName = id => (A.CATEGORIES.find(c => c.id === id) || { name: id }).name;

  /* ================= theme ================= */
  function applyAura() {
    const a = A.AURAS.find(x => x.id === S().profile.aura) || A.AURAS[0];
    const st = document.documentElement.style;
    st.setProperty('--c1', a.c1); st.setProperty('--c2', a.c2); st.setProperty('--chart', a.chart);
    if (A.fx) A.fx.setColor(a.c1);
    if (A.frames) A.frames.apply(a.c1, a.c2);
  }

  /* ================= render loop ================= */
  let raf = 0, lastViewKey = '', enterT = 0;
  function scheduleRender() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); }); }
  function render() {
    applyAura();
    updateChrome();
    if (!S().profile.onboarded) { $('#view').innerHTML = ''; renderOnboarding(); return; }
    if ($('#ob-root').firstChild) $('#ob-root').innerHTML = '';
    const view = $('#view'), key = [UI.tab, UI.tab === 'journal' ? UI.jTab : UI.tab === 'log' ? UI.logTab : UI.tab === 'shop' ? UI.shopTab : ''].join('/');
    view.innerHTML = (VIEWS[UI.tab] || VIEWS.status)();
    if (key !== lastViewKey) { // a new screen: its windows materialize one after another
      lastViewKey = key;
      view.classList.remove('enter'); void view.offsetWidth; view.classList.add('enter');
      clearTimeout(enterT); enterT = setTimeout(() => view.classList.remove('enter'), 900);
    }
    drawLineCharts();
    if (UI.sheet) renderSheet();
  }
  function updateChrome() {
    const s = S();
    const coins = $('#top-coins');
    coins.innerHTML = `${coinI}${fmt(s.coins)}`;
    coins.classList.toggle('neg', s.coins < 0);
    coins.dataset.tip = s.coins < 0 ? 'In debt: −20% XP until you climb back above 0' : 'Coins';
    const st = E.streak(), counts = E.todayCounts();
    const sc = $('#top-streak');
    sc.textContent = `🔥 ${st}`;
    sc.classList.toggle('cold', !counts);
    sc.dataset.tip = counts ? `${st}-day streak. Today is secured.` : `${st}-day streak. Train ${E.STREAK_MIN}+ min today to keep it.`;
    document.querySelectorAll('.tabbar [data-a="tab"]').forEach(b => b.setAttribute('aria-current', b.dataset.id === UI.tab ? 'page' : 'false'));
    if (s.profile.onboarded) {
      const q = E.quests();
      const t = E.trial();
      $('#quest-dot').hidden = !(q.list.some(x => x.done && !x.claimed) || q.clear.ready || (t && t.ready));
    }
    $('#friend-dot').hidden = !(C.incoming.length || C.conflict);
  }

  /* ================= views ================= */
  const VIEWS = {};

  VIEWS.status = function () {
    const s = S(), li = E.levelInfo(), d = E.derived(), cls = E.classInfo(), rank = E.rank(), pts = E.freePoints();
    const today = E.day(U.dayKey());
    const xpPct = li.max ? 100 : (li.into / li.need) * 100;
    let h = `<section class="panel hero">${SWEEP}
      <header class="ph ph-center"><span class="ph-t">Status</span></header>
      <div class="st-top">
        <div class="st-lv"><b>${li.level}</b><small>Level</small></div>
        <dl class="st-id">
          <div><dt>Name</dt><dd>${C.user && C.user.avatar ? avatar(C.user.avatar, cls.icon, 'xs') : ''}${esc(s.profile.name)}</dd></div>
          <div><dt>Class</dt><dd>${cls.icon} ${esc(cls.name)} <small>${cls.key === 'novice' ? 'Unclassed' : TIER[cls.tier]}</small></dd></div>
          <div><dt>Title</dt><dd class="${s.profile.title ? 'gold-t' : 'muted'}">${s.profile.title ? esc(s.profile.title) : 'None'}</dd></div>
        </dl>
        <div class="rankbadge" style="--rc:${rank.color}"><small>Rank</small><b>${rank.id}</b></div>
      </div>
      <div class="st-gauges">
        <div class="gauge"><span class="g-l">EXP</span>${bar(xpPct, 'xp')}<span class="g-v">${li.max ? 'MAX' : `${fmt(li.into)}<small>/${fmt(li.need)}</small>`}</span></div>
        <div class="gauge-row"><span>⚡ Power <b>${fmt(d.power)}</b></span><span>🔥 Streak <b>${E.streak()}</b></span><span>${coinI}<b>${fmt(s.coins)}</b></span></div>
      </div>
      ${buffs(d)}
    </section>`;

    h += panel('Today', `<div class="tiles">
      ${tile('Active min', fmt(today.min), E.todayCounts() ? 'Streak secured' : `${E.STREAK_MIN} min keeps streak`)}
      ${tile('Burned', `${fmt(today.kcal)}<small> kcal</small>`)}
      ${tile('Coins', `${U.signed(today.coins)}`, today.junkPenalty ? `−${fmt(today.junkPenalty)} from junk` : '')}
      ${tile('XP', `+${fmt(today.xp)}`)}
    </div>`);

    const maxStat = Math.max(40, ...A.STATS.map(k => d.stats[k]));
    h += panel('Stats', `<div class="stats">${A.STATS.map(k => {
      const info = A.STAT_INFO[k];
      return `<div class="stat" data-tip="${esc(`${info.name}: grows from ${info.from}. Effect: ${info.effect}.`)}">
        <span class="sk"><i style="background:${info.color}"></i>${k}</span>
        <b class="sv">${d.stats[k]}</b>
        ${bar((d.stats[k] / maxStat) * 100, 'thin', info.color)}
        <span class="se">${statEffect(k, d)}</span>
        ${pts > 0 ? `<button class="plus" data-a="alloc" data-id="${k}" aria-label="Add a point to ${info.name}">+</button>` : ''}
      </div>`;
    }).join('')}</div>
    ${pts > 0 ? `<p class="hint good-t">You have <b>${pts}</b> stat point${pts > 1 ? 's' : ''} to allocate. Tap + to boost a stat.</p>` : ''}`,
    { right: pts > 0 ? `<span class="pill good">${pts} pts</span>` : '' });

    h += classPanel(cls);
    h += panel('Last 7 days', columnChart(weekPoints(k => E.day(k).min), { goal: E.moveGoal(), unit: 'min', label: 'Active minutes per day, last 7 days' }),
      { right: `${fmt(E.weekMinutes())} min this week` });
    h += bodyStatusPanel();
    h += equipPanel();
    return h;
  };

  function buffs(d) {
    const s = S(), out = [];
    const st = E.streak();
    if (st > 0) out.push(`<span class="buff" data-tip="+1% coins per streak day">🔥 ${st}-day streak · +${U.pct(E.streakBonus())} coins</span>`);
    if (E.isRested(U.dayKey())) out.push('<span class="buff" data-tip="Slept 7–9.5 h">😴 Well Rested · +10% XP</span>');
    if (s.effects.elixir) out.push(`<span class="buff">🧪 Elixir ×${s.effects.elixir} · 2× XP next session</span>`);
    if (s.effects.cheat) out.push(`<span class="buff">📜 Cheat Scroll ×${s.effects.cheat}</span>`);
    if (d.b.shield && s.shieldWeek !== U.weekKey(new Date())) out.push('<span class="buff">⏳ Streak shield ready</span>');
    if (s.bag.c_freeze) out.push(`<span class="buff">🧊 Streak Freeze ×${s.bag.c_freeze}</span>`);
    if (s.coins < 0) out.push('<span class="buff bad">☠ In debt · −20% XP</span>');
    return out.length ? `<div class="buffs">${out.join('')}</div>` : '';
  }

  function classPanel(cls) {
    let body = `<div class="class-card"><div class="cicon">${cls.icon}</div><div>
      <b>${esc(cls.name)}</b><p>${esc(cls.desc)}</p>
      ${cls.key !== 'novice' ? `<small>Class bonus: +${U.pct(cls.perk)} coins from ${cls.key === 'balanced' ? 'every activity' : cls.stats.join('/') + ' training'}${cls.nextTierLevel ? ` · Evolves into <b>${esc(cls.nextName)}</b> at Lv ${cls.nextTierLevel}` : ''}</small>` : ''}
    </div></div>`;
    if (cls.total > 0) {
      body += `<div class="mix-l">Training mix: this decides your class</div>
      <div class="segbar" role="img" aria-label="${CORE.map(k => `${k} ${U.pct(cls.shares[k])}`).join(', ')}">${CORE.filter(k => cls.shares[k] > 0.005)
        .map(k => `<i style="flex:${cls.shares[k]};background:${A.STAT_INFO[k].color}" data-tip="${A.STAT_INFO[k].name}: ${U.pct(cls.shares[k])}"></i>`).join('')}</div>
      <div class="legend">${CORE.map(k => `<span><i style="background:${A.STAT_INFO[k].color}"></i>${k} ${U.pct(cls.shares[k])}</span>`).join('')}</div>`;
    }
    return panel('Class', body);
  }

  function equipPanel() {
    const s = S(), slots = E.slots();
    const slot = (id, label) => {
      const it = id && A.ITEMS[id];
      return it
        ? `<button class="slot filled" style="--rar:${A.RARITY[it.rarity].color}" data-a="tab" data-id="shop" data-tip="${esc(perkText(it))}"><span class="s-ic">${it.icon}</span><span class="s-n">${esc(it.name)}</span><small>${label}</small></button>`
        : `<button class="slot" data-a="tab" data-id="shop"><span class="s-ic muted">＋</span><span class="s-n muted">Empty</span><small>${label}</small></button>`;
    };
    let h = `<div class="slots">${slot(s.equip.weapon, 'Weapon')}`;
    for (let i = 0; i < slots; i++) h += slot(s.equip.artifacts[i], `Artifact ${i + 1}`);
    h += '</div>';
    return panel('Equipment', h, { right: `<span class="muted">${slots} artifact slot${slots > 1 ? 's' : ''} at ${E.rank().id}-Rank</span>` });
  }

  /* ----- column chart (single series, HTML) ----- */
  function weekPoints(valueOf, days = null) {
    const out = [], t = U.dayKey();
    for (let i = 6; i >= 0; i--) {
      const k = U.addDays(t, -i);
      const d = U.parseDay(k);
      out.push({ k, short: d.toLocaleDateString('en-US', { weekday: 'short' }), full: d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }), v: Math.round(days ? num(days[k]) : valueOf(k)) });
    }
    return out;
  }
  function columnChart(points, o) {
    const maxV = Math.max(o.goal || 0, 10, ...points.map(p => p.v));
    const step = maxV > 300 ? 120 : maxV > 120 ? 60 : maxV > 60 ? 30 : 10;
    const top = Math.ceil(maxV / step) * step;
    const ticks = [0, top / 2, top];
    const last = points.length - 1;
    return `<div class="chart">
      <div class="plot" role="img" aria-label="${esc(o.label)}">
        ${ticks.map(t => `<div class="gl" style="bottom:${(t / top) * 100}%"><span>${fmt(t)}</span></div>`).join('')}
        ${o.goal ? `<div class="ref" style="bottom:${(o.goal / top) * 100}%"><span>Goal ${o.goal}</span></div>` : ''}
        <div class="cols">${points.map((p, i) => {
          const hgt = (p.v / top) * 100;
          return `<div class="col" tabindex="0" data-tip="${esc(`${p.full}: ${fmt(p.v)} ${o.unit}`)}"><i style="height:${hgt}%"></i>${i === last && p.v > 0 ? `<b style="bottom:${hgt}%">${fmt(p.v)}</b>` : ''}</div>`;
        }).join('')}</div>
      </div>
      <div class="xl">${points.map((p, i) => `<span class="${i === last ? 'today' : ''}">${i === last ? 'Today' : p.short}</span>`).join('')}</div>
      <details class="tbl"><summary>Table view</summary><table><thead><tr><th>Day</th><th>${o.unit === 'min' ? 'Active min' : esc(o.unit)}</th></tr></thead>
        <tbody>${points.map(p => `<tr><td>${esc(p.full)}</td><td>${fmt(p.v)}</td></tr>`).join('')}</tbody></table></details>
    </div>`;
  }

  /* ----- quests ----- */
  VIEWS.quests = function () {
    const s = S(), q = E.quests(), qr = E.questReward(), cr = E.clearReward(), vr = E.vowReward();
    let h = panel('Daily Quest', `
      <p class="sys-intro">◈ Complete today’s objectives to grow stronger. Unclaimed rewards are auto-claimed at midnight.</p>
      <div class="quests">${q.list.map(it => {
        const pct = (it.prog / it.goal) * 100;
        const prog = it.unit === 'min' || it.unit === 'kcal' || it.unit === 'steps' ? `${fmt(Math.min(it.prog, it.goal))} / ${fmt(it.goal)} ${it.unit}` : `${Math.min(it.prog, it.goal)} / ${it.goal}${it.unit ? ' ' + it.unit : ''}`;
        return `<div class="quest ${it.claimed ? 'claimed' : it.done ? 'done' : ''}">
          <span class="qbox">${it.claimed || it.done ? '✔' : ''}</span>
          <div class="qbody"><b>${it.name}</b><span>${it.desc}</span>${bar(pct, 'thin')}<small>${prog}</small></div>
          ${it.claimed ? '<span class="pill">Claimed</span>' : it.done ? `<button class="btn sm primary" data-a="claim" data-id="${it.id}">Claim</button>` : `<span class="reward">${coinI}${qr.coins} · ${qr.xp} XP</span>`}
        </div>`;
      }).join('')}</div>
      <div class="quest bonus ${q.clear.claimed ? 'claimed' : ''}">
        <span class="qbox">${q.clear.claimed ? '✔' : '★'}</span>
        <div class="qbody"><b>Complete all three</b><span>Bonus reward</span></div>
        ${q.clear.claimed ? '<span class="pill">Claimed</span>' : q.clear.ready ? '<button class="btn sm primary" data-a="claim" data-id="clear">Claim</button>' : `<span class="reward">${coinI}${cr.coins} · ${cr.xp} XP</span>`}
      </div>`, { right: `<span class="muted">Resets in <span id="reset-in">${untilMidnight()}</span></span>` });

    h += panel('Vow of Discipline', `<div class="vow ${q.vow.broken ? 'broken' : ''}">
      <div class="vow-ic">${q.vow.broken ? '✖' : '🛡️'}</div>
      <div><b>${q.vow.broken ? 'Broken today' : 'Holding'}</b>
      <p>${q.vow.broken ? 'You logged junk food today. The vow resets at midnight.' : `Eat no junk food today. Kept at midnight: ${coinI}${vr.coins} · ${vr.xp} XP · +5 VIT (needs at least one check-in today).`}</p>
      <small class="muted">Junk-free streak: ${E.cleanRun()} day${E.cleanRun() === 1 ? '' : 's'}</small></div></div>`);

    h += riftPanel();
    h += trialPanel();
    return h;
  };

  function riftPanel() {
    E.ensureRift();
    const r = S().rift, boss = A.BOSS_BY_ID[r.boss], rw = E.riftReward();
    const end = U.parseDay(U.addDays(r.week, 7)), ms = end - new Date();
    const left = ms > 864e5 ? `${Math.floor(ms / 864e5)}d ${Math.floor((ms % 864e5) / 36e5)}h left` : `${Math.max(0, Math.floor(ms / 36e5))}h left`;
    const bombs = S().bag.c_bomb || 0;
    return panel('Weekly Rift', `<div class="rift ${r.cleared ? 'cleared' : ''}">
      <div class="boss"><span>${boss.icon}</span></div>
      <div class="rift-info">
        <b>${esc(boss.name)}</b><p>${esc(boss.lore)}</p>
        ${r.cleared ? '<p class="good-t"><b>✔ Cleared.</b> A new Rift opens on Monday.</p>' : `
        ${bar((r.hp / r.max) * 100, 'hp')}
        <div class="lvl-meta"><span>HP ${fmt(r.hp)} / ${fmt(r.max)}</span><span>${left}</span></div>
        <small class="muted">Every workout deals damage (EP × 2, boosted by STR, weapon ATK and crits). Junk food heals the boss.</small>`}
        <div class="rift-foot"><span>Dealt <b>${fmt(r.dealt || 0)}</b> in ${r.hits} hit${r.hits === 1 ? '' : 's'}</span><span class="reward">Reward ${coinI}${fmt(rw.coins)} · ${fmt(rw.xp)} XP</span></div>
        ${!r.cleared && bombs ? `<button class="btn sm ghost" data-a="use" data-id="c_bomb">💣 Use Rift Bomb (${bombs})</button>` : ''}
      </div></div>`, { right: `<span class="muted">${S().riftsCleared} cleared</span>` });
  }

  function trialPanel() {
    const t = E.trial();
    if (!t) return panel('Rank', '<p>You stand at the peak: <b>SS-Rank</b>. There is no one left to outrank. Only yourself.</p>');
    const locked = E.level() < t.next.level;
    return panel(`Rank Trial · ${t.next.id}-Rank`, `<div class="trial">
      <div class="trial-rank" style="--rc:${t.next.color}">${t.next.id}</div>
      <ul class="conds">${t.conds.map(c => `<li class="${c.ok ? 'ok' : ''}"><span>${c.ok ? '✔' : '○'}</span>${c.label}<small>${fmt(Math.min(c.prog, c.goal))} / ${fmt(c.goal)}</small></li>`).join('')}</ul></div>
      <p class="muted small">Reward: ${coinI}${fmt(t.next.reward)}, ${t.next.slots} artifact slots, and access to ${t.next.id}-Rank gear.</p>
      <button class="btn primary block" data-a="rankup" ${t.ready ? '' : 'disabled'}>${t.ready ? `Ascend to ${t.next.id}-Rank` : locked ? `Unlocks at level ${t.next.level}` : 'Complete every condition'}</button>`);
  }

  /* ----- log ----- */
  VIEWS.log = function () {
    let h = seg([{ id: 'train', name: '🏃 Train' }, { id: 'eat', name: '🍔 Eat' }, { id: 'recover', name: '😴 Recover' }], UI.logTab, 'logTab', 'big');
    if (UI.logTab === 'train') {
      h += healthStrip();
      const cats = [{ id: 'all', name: 'All' }].concat(A.CATEGORIES.map(c => ({ id: c.id, name: `${c.icon} ${c.name}` })));
      const acts = A.ACTIVITIES.filter(a => UI.cat === 'all' || a.cat === UI.cat || a.kind === 'custom');
      h += `<div class="chips">${cats.map(c => `<button class="chip-btn ${UI.cat === c.id ? 'on' : ''}" data-a="cat" data-id="${c.id}">${c.name}</button>`).join('')}</div>`;
      h += `<div class="tiles-grid">${acts.map(a => `<button class="act-tile" data-a="openAct" data-id="${a.id}">
        <span class="t-ic">${a.icon}</span><span class="t-n">${a.name}</span><small>${a.kind === 'steps' ? 'Pedometer' : a.kind === 'custom' ? 'Your own' : `MET ${a.met.toFixed(1)}`}</small></button>`).join('')}</div>`;
    } else if (UI.logTab === 'eat') {
      h += mealsPanel();
      h += panel('Ate junk? Log it', `<p class="muted small">Pick what you ate and which meal it replaced. Penalty = kcal ÷ 12 × (0.5 + unhealthiness ÷ 10) × portion. Each extra junk item today costs +20% more. Junk also heals the Rift boss and drains VIT.</p>
        <div class="tiles-grid">${A.JUNK.map(f => {
          const c = E.calcJunk({ foodId: f.id, portion: 'regular' });
          return `<button class="act-tile junk" data-a="openJunk" data-id="${f.id}"><span class="t-ic">${f.icon}</span><span class="t-n">${f.name}</span>
            <small class="bad-t">−${c.penalty} ${uMeter(f.u)}</small></button>`;
        }).join('')}
        <button class="act-tile junk" data-a="openJunk" data-id="custom"><span class="t-ic">🍽️</span><span class="t-n">Other junk</span><small>Set kcal & score</small></button></div>`);
    } else {
      const r = E.rec(U.dayKey());
      const w = r.water || 0;
      h += panel('Hydration', `<div class="water">${Array.from({ length: Math.max(8, w) }, (_, i) => `<span class="glass ${i < w ? 'full' : ''}">${i < w ? '💧' : '○'}</span>`).join('')}</div>
        <div class="row-btns"><button class="btn ghost" data-a="water" data-id="-1" aria-label="Remove a glass">− Glass</button><b class="big-n">${w} / 8</b><button class="btn primary" data-a="water" data-id="1" aria-label="Add a glass">+ Glass</button></div>`);
      const hours = [5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 10];
      h += panel('Body check-in', `<p class="muted small">Track weight, waist and resting heart rate. Checking in at least once a week pays ${coinI}${A.BODY_WEEKLY_REWARD}${E.state.bodyWeeks[U.weekKey(U.dayKey())] ? ' (paid this week)' : ''}. Set goals to earn titles.</p>
        <div class="row-btns"><button class="btn ghost" data-a="goBody">Trends & goals</button><button class="btn primary" data-a="openBody">Log measurements</button></div>`);
      h += panel('Sleep last night', `<div class="chips">${hours.map(x => `<button class="chip-btn ${r.sleep === x ? 'on' : ''}" data-a="sleep" data-id="${x}">${x} h</button>`).join('')}
        ${r.sleep != null ? '<button class="chip-btn" data-a="sleep" data-id="clear">Clear</button>' : ''}</div>
        <p class="${E.isRested(U.dayKey()) ? 'good-t' : 'muted'} small">${r.sleep == null ? 'Log 7–9.5 h of sleep for the Well Rested buff: +10% XP all day.' : E.isRested(U.dayKey()) ? `😴 Well Rested: +10% XP today (${r.sleep} h logged).` : `${r.sleep} h logged. Aim for 7–9.5 h for the Well Rested buff.`}</p>`);
    }
    h += todayLog();
    return h;
  };
  // Today's three meals: healthy by default, junk logged for a meal replaces it.
  function mealsPanel() {
    const t = U.dayKey(), m = A.MEAL_REWARD;
    const junkFor = id => S().log.filter(e => e.t === 'junk' && e.day === t && e.meal === id);
    const meals = E.meals(t);
    const healthy = meals.filter(x => x.healthy).length;
    const cards = meals.map(x => {
      const j = junkFor(x.id);
      const state = !x.healthy ? `<small class="bad-t">${j.map(e => esc(e.icon)).join('')} Junk</small>`
        : x.past ? '<small class="good-t">✓ Healthy</small>' : '<small class="muted">Healthy · default</small>';
      return `<div class="meal ${x.healthy ? 'ok' : 'junk'}${x.now ? ' now' : ''}"><span class="t-ic">${x.healthy ? x.icon : esc(j[j.length - 1].icon)}</span>
        <span class="t-n">${x.name}</span>${state}${x.now ? '<i class="m-now">Now</i>' : ''}</div>`;
    }).join('');
    const snacks = S().log.filter(e => e.t === 'junk' && e.day === t && !(e.meal in A.MEAL_BY_ID)).length;
    return panel('Today’s meals', `<div class="meals">${cards}</div>
      <p class="muted small">Every meal counts as healthy unless you log junk for it. Each healthy meal pays ${coinI}${m.coins} · +${m.xp} XP · +${m.vit} VIT when the day closes at midnight${healthy ? ` (${coinI}${healthy * m.coins} if today stays like this)` : ''}.${snacks ? ` Junk snacks today: ${snacks}.` : ''}</p>`,
      { right: `${healthy}/${meals.length} healthy` });
  }
  const uMeter = u => `<span class="umeter" aria-label="Unhealthiness ${u} of 10">${'▮'.repeat(Math.ceil(u / 2))}<span>${'▮'.repeat(5 - Math.ceil(u / 2))}</span></span>`;

  function todayLog() {
    const t = U.dayKey();
    const items = S().log.filter(e => e.day === t && e.t !== 'sys').slice().reverse();
    if (!items.length) return panel('Today’s log', '<p class="muted">Nothing logged yet today. The System is watching…</p>');
    return panel('Today’s log', `<ul class="entries">${items.map(entryRow).join('')}</ul>`);
  }
  function entryRow(e) {
    let detail = '', val = '';
    if (e.t === 'act') {
      detail = e.steps ? `${fmt(e.steps)} steps` : `${fmt(e.min)} min · ${(A.INTENSITY_BY_ID[e.inten] || {}).name || ''}`;
      detail += ` · ${fmt(e.kcal)} kcal${e.dmg ? ` · ⚔ ${fmt(e.dmg)}${e.crit ? ' CRIT' : ''}` : ''}${e.elixir ? ' · 🧪' : ''}${e.src ? ' · <span class="src-gh">Google Health</span>' : ''}`;
      val = `<span class="good-t">+${fmt(e.coins)}</span><small>+${fmt(e.xp)} XP</small>`;
    } else if (e.t === 'junk') {
      detail = `${e.meal ? `${(A.MEAL_BY_ID[e.meal] || { name: 'Snack' }).name} · ` : ''}${(A.PORTION_BY_ID[e.portion] || {}).name || ''} · ${fmt(e.kcal)} kcal${e.heal ? ` · boss +${e.heal} HP` : ''}${e.cheat ? ' · 📜' : ''}`;
      val = `<span class="bad-t">−${fmt(e.penalty)}</span>`;
    } else if (e.t === 'food') {
      detail = `+${e.vit} VIT`;
      val = `<span class="good-t">+${fmt(e.coins)}</span>`;
    } else {
      detail = '';
      val = `${e.coins ? `<span class="${e.coins > 0 ? 'good-t' : 'bad-t'}">${U.signed(e.coins)}</span>` : ''}${e.xp ? `<small>+${fmt(e.xp)} XP</small>` : ''}`;
    }
    return `<li class="entry ${e.t}">
      <span class="e-ic">${e.t === 'sys' ? '◈' : esc(e.icon)}</span>
      <div class="e-b"><b>${esc(e.t === 'sys' ? e.text : e.name)}</b><small>${timeOf(e.ts)}${detail ? ' · ' + detail : ''}</small></div>
      <div class="e-v">${val}</div>
      ${E.canDelete(e) && e.src !== 'gh-steps' ? `<button class="x" data-a="del" data-id="${e.id}" aria-label="Delete entry">✕</button>` : ''}
    </li>`;
  }

  /* ----- shop ----- */
  VIEWS.shop = function () {
    const s = S();
    let h = `<div class="shop-head"><div><small class="muted">Balance</small><b class="${s.coins < 0 ? 'bad-t' : ''}">${coinI}${fmt(s.coins)}</b></div><div><small class="muted">Your rank</small>${rankBadge(E.rank().id)}</div></div>`;
    h += seg([{ id: 'weapons', name: 'Weapons' }, { id: 'artifacts', name: 'Artifacts' }, { id: 'items', name: 'Items' }, { id: 'auras', name: 'Auras' }], UI.shopTab, 'shopTab');
    if (UI.shopTab === 'weapons' || UI.shopTab === 'artifacts') {
      const list = UI.shopTab === 'weapons' ? A.WEAPONS : A.ARTIFACTS;
      if (UI.shopTab === 'artifacts') h += `<p class="muted small pad">Artifact slots: ${s.equip.artifacts.length} / ${E.slots()} used. Rank up for more slots.</p>`;
      h += `<div class="items">${list.map(it => itemCard(A.ITEMS[it.id])).join('')}</div>`;
    } else if (UI.shopTab === 'items') {
      h += `<div class="items">${A.CONSUMABLES.map(it => {
        const have = s.bag[it.id] || 0, chk = E.canBuy(it.id);
        return `<div class="item" style="--rar:${A.RARITY.common.color}">
          <div class="i-ic">${it.icon}</div>
          <div class="i-b"><b>${it.name}</b><p>${it.desc}</p><small class="muted">In bag: ${have}</small></div>
          <div class="i-a"><button class="btn sm primary" data-a="buy" data-id="${it.id}" ${chk.ok ? '' : 'disabled'}>${coinI}${fmt(it.price)}</button>
          ${it.usable && have ? `<button class="btn sm ghost" data-a="use" data-id="${it.id}">Use</button>` : ''}</div></div>`;
      }).join('')}</div>`;
    } else {
      h += `<div class="items">${A.AURAS.map(a => {
        const own = s.auras[a.id], on = s.profile.aura === a.id, chk = E.canBuy(a.id);
        return `<div class="item aura" style="--rar:${a.c1}">
          <div class="i-ic"><span class="aura-sw" style="background:linear-gradient(135deg,${a.c1},${a.c2})"></span></div>
          <div class="i-b"><b>${a.name}</b><p>Recolours your whole System interface.</p>${a.rank ? `<small class="muted">Requires ${A.RANKS[a.rank].id}-Rank</small>` : ''}</div>
          <div class="i-a">${on ? '<span class="pill good">Active</span>' : own ? `<button class="btn sm ghost" data-a="aura" data-id="${a.id}">Apply</button>`
            : `<button class="btn sm primary" data-a="buy" data-id="${a.id}" ${chk.ok ? '' : 'disabled'} ${chk.ok ? '' : `data-tip="${esc(chk.reason)}"`}>${coinI}${fmt(a.price)}</button>`}</div></div>`;
      }).join('')}</div>`;
    }
    return h;
  };
  function itemCard(it) {
    const s = S(), owned = !!s.owned[it.id];
    const equipped = s.equip.weapon === it.id || s.equip.artifacts.includes(it.id);
    const chk = E.canBuy(it.id), r = A.RARITY[it.rarity];
    const lockedRank = it.rank > s.rankIdx;
    let action;
    if (equipped) action = `<button class="btn sm ghost" data-a="unequip" data-id="${it.id}">Unequip</button>`;
    else if (owned) action = `<button class="btn sm primary" data-a="equip" data-id="${it.id}">Equip</button>`;
    else action = `<button class="btn sm primary" data-a="buy" data-id="${it.id}" ${chk.ok ? '' : 'disabled'}>${lockedRank ? '🔒 ' : ''}${coinI}${fmt(it.price)}</button>${chk.ok ? '' : `<small class="muted">${esc(chk.reason)}</small>`}`;
    return `<div class="item ${equipped ? 'eq' : ''} ${lockedRank ? 'locked' : ''}" style="--rar:${r.color}">
      <div class="i-ic">${it.icon}</div>
      <div class="i-b"><b>${esc(it.name)}</b><span class="rar">${r.name} ${it.type} · ${A.RANKS[it.rank].id}-Rank</span>
        <p>${perkText(it)}</p><small class="lore">${esc(it.lore)}</small></div>
      <div class="i-a">${equipped ? '<span class="pill good">Equipped</span>' : ''}${action}</div></div>`;
  }

  /* ----- friends ----- */
  VIEWS.friends = function () {
    if (!C.configured) {
      return panel('Friends & GitHub', `<p>Link your account with <b>GitHub</b> to back up your progress, play on several devices, and compete with friends.</p>
        <ul class="ticks"><li>Add friends by GitHub username or invite link</li><li>Leaderboards: level, weekly minutes, streak, power</li><li>See each friend’s class, rank, stats and recent training</li></ul>
        <button class="btn gh block" data-a="ghSignIn">${GH} Continue with GitHub</button>`);
    }
    if (C.status === 'loading') return panel('Friends', '<p class="muted">Connecting to the cloud…</p>');
    if (C.status !== 'signedIn') {
      return panel('Link with GitHub', `<p>Sign in with GitHub to:</p>
        <ul class="ticks"><li>Back up and sync your progress across devices</li><li>Add friends by GitHub username</li><li>See their level, rank, class, streak and weekly training</li></ul>
        ${C.error ? `<p class="bad-t small">${esc(C.error)}</p>` : ''}
        <button class="btn gh block" data-a="ghSignIn">${GH} Continue with GitHub</button>
        <p class="muted small">Friends see your progress card: name, level, rank, class, stats, streak and recent activities. Your food log and body weight stay private.</p>
        <button class="btn ghost sm" data-a="guide" data-id="github">How it works</button>`);
    }
    let h = '';
    if (C.conflict) h += conflictPanel();
    const me = C.user;
    const sy = C.sync;
    const syncTxt = { idle: sy.at ? `Synced ${ago(sy.at)}` : 'Synced', pending: 'Changes waiting to sync', syncing: 'Syncing…', offline: 'Offline: will sync when you’re back online', error: `Sync error: ${sy.error || ''}`, conflict: 'Choose which save to keep' }[sy.state];
    h += panel('Account', `<div class="me-card">${avatar(me.avatar, '◈', 'md')}
      <div><b>${esc(me.name || me.login)}</b><small>${GH} @${esc(me.login)}</small><small class="${sy.state === 'error' ? 'bad-t' : 'muted'}">${esc(syncTxt)}</small></div>
      <div class="me-btns"><button class="btn sm ghost" data-a="syncNow">Sync</button><button class="btn sm ghost" data-a="ghSignOut">Sign out</button></div></div>`);

    const pending = UI.friendDraft != null ? UI.friendDraft : C.pendingAdd && C.pendingAdd !== me.login ? C.pendingAdd : '';
    h += panel('Add a friend', `<form data-form="addFriend" class="add-form">
        <input name="login" placeholder="GitHub username" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(pending)}" aria-label="Friend's GitHub username">
        <button class="btn primary" type="submit">Send</button></form>
      ${UI.friendMsg ? `<p class="small ${UI.friendMsg.ok ? 'good-t' : 'bad-t'}">${esc(UI.friendMsg.msg)}</p>` : ''}
      <div class="invite"><span class="muted small">Or share your invite link:</span><button class="btn sm ghost" data-a="copyInvite">Copy invite link</button></div>`);

    if (C.incoming.length || C.outgoing.length) {
      h += panel('Requests', `<ul class="people">${C.incoming.map(p => `<li>${avatar(p.avatar, '?', 'sm')}<div><b>${esc(p.name)}</b><small>@${esc(p.login)} wants to be friends</small></div>
          <div class="p-btns"><button class="btn sm primary" data-a="acceptF" data-id="${p.fid}">Accept</button><button class="btn sm ghost" data-a="removeF" data-id="${p.fid}" aria-label="Decline">✕</button></div></li>`).join('')}
        ${C.outgoing.map(p => `<li>${avatar(p.avatar, '?', 'sm')}<div><b>${esc(p.name)}</b><small>@${esc(p.login)} · waiting</small></div>
          <div class="p-btns"><button class="btn sm ghost" data-a="removeF" data-id="${p.fid}">Cancel</button></div></li>`).join('')}</ul>`);
    }

    const rows = C.friends.map(f => friendRow(f)).concat([meRow()]);
    const key = { level: r => r.level * 1e6 + r.xpish, week: r => r.week, streak: r => r.streak, power: r => r.power }[UI.friendSort];
    rows.sort((a, b) => key(b) - key(a));
    const metric = r => ({ level: `Lv ${r.level}`, week: `${fmt(r.week)} min`, streak: `🔥 ${r.streak}`, power: `⚡ ${fmt(r.power)}` }[UI.friendSort]);
    h += panel('Leaderboard', `${seg([{ id: 'level', name: 'Level' }, { id: 'week', name: 'This week' }, { id: 'streak', name: 'Streak' }, { id: 'power', name: 'Power' }], UI.friendSort, 'fsort')}
      ${C.friendsLoading && !C.friendsLoaded ? '<p class="muted">Loading friends…</p>' : ''}
      ${C.error ? `<p class="bad-t small">${esc(C.error)}</p>` : ''}
      <ol class="board">${rows.map((r, i) => `<li class="${r.me ? 'me' : ''}" ${r.me ? '' : `data-a="openFriend" data-id="${esc(r.id)}" tabindex="0" role="button"`}>
        <span class="pos">${i + 1}</span>${avatar(r.avatar, r.icon, 'sm')}
        <div class="b-who"><b>${esc(r.name)}${r.me ? ' (you)' : ''}</b><small>${esc(r.icon)} ${esc(r.cls)} · ${r.stale ? `seen ${ago(r.at)}` : `🔥 ${r.streak}`}</small></div>
        ${rankBadge(r.rank, 'sm')}<span class="b-m">${metric(r)}</span></li>`).join('')}</ol>
      ${!C.friends.length && C.friendsLoaded ? '<p class="muted small">No friends yet. Add someone by GitHub username or send your invite link.</p>' : ''}`,
      { right: `<button class="link" data-a="refreshF">${C.friendsLoading ? 'Refreshing…' : 'Refresh'}</button>` });
    return h;
  };
  function snapWeek(snap) {
    if (!snap || !Array.isArray(snap.days)) return 0;
    const cutoff = U.addDays(U.dayKey(), -6);
    return snap.days.filter(x => x && typeof x.d === 'string' && x.d >= cutoff).reduce((a, x) => a + num(x.m), 0);
  }
  function snapStreak(snap) {
    if (!snap || !Array.isArray(snap.days)) return 0;
    const yest = U.addDays(U.dayKey(), -1);
    const lastActive = snap.days.filter(x => x && num(x.m) >= E.STREAK_MIN && typeof x.d === 'string').map(x => x.d).sort().pop();
    return lastActive && lastActive >= yest ? num(snap.streak) : 0;
  }
  function friendRow(f) {
    const s = f.snap || {};
    return { id: f.id, me: false, name: f.name || f.login, avatar: f.avatar, icon: (s.cls && s.cls.icon) || '◈', cls: (s.cls && s.cls.name) || 'No data yet',
      level: num(s.level) || 1, xpish: 0, rank: s.rank || 'E', week: snapWeek(s), streak: snapStreak(s), power: num(s.power), at: num(s.at), stale: !s.at || Date.now() - num(s.at) > 2 * 864e5 };
  }
  function meRow() {
    const cls = E.classInfo();
    return { id: 'me', me: true, name: S().profile.name, avatar: C.user && C.user.avatar, icon: cls.icon, cls: cls.name, level: E.level(), xpish: E.levelInfo().into,
      rank: E.rank().id, week: E.weekMinutes(), streak: E.streak(), power: E.derived().power, at: Date.now(), stale: false };
  }
  function conflictPanel() {
    const c = C.conflict;
    const when = ts => (ts ? new Date(ts).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'unknown');
    return panel('Choose your save', `<p>This device and your cloud backup both have progress. Which one should be kept? The other will be overwritten.</p>
      <div class="conflict">
        <button class="btn ghost block" data-a="resolve" data-id="cloud"><b>☁ Cloud save</b><small>${esc(c.cloudName)} · Lv ${c.cloudLevel} · ${when(c.cloudTs)}</small></button>
        <button class="btn ghost block" data-a="resolve" data-id="local"><b>📱 This device</b><small>${esc(c.localName)} · Lv ${c.localLevel} · ${when(c.localTs)}</small></button>
      </div><p class="muted small">Tip: export a backup from Journal → Settings first if you’re unsure.</p>`, { cls: 'warn-panel' });
  }

  /* ----- journal ----- */
  VIEWS.journal = function () {
    let h = seg([{ id: 'overview', name: 'Overview' }, { id: 'body', name: 'Body' }, { id: 'history', name: 'History' }, { id: 'settings', name: 'Settings' }], UI.jTab, 'jTab');
    const s = S();
    if (UI.jTab === 'overview') {
      h += panel('Hunter calendar', heatCalendar(), { right: '<span class="muted">last 5 weeks</span>' });
      h += panel('Records', `<div class="tiles">
        ${tile('Total active', `${fmt(s.stats.totalMinutes)}<small> min</small>`)}
        ${tile('Sessions', fmt(s.stats.activities))}
        ${tile('Best streak', `${Math.max(s.bestStreak, E.streak())}<small> days</small>`)}
        ${tile('Rifts cleared', fmt(s.riftsCleared))}
        ${tile('Biggest hit', fmt(s.stats.maxHit))}
        ${tile('Junk-free run', `${E.cleanRun()}<small> days</small>`)}</div>`);
      const got = A.ACHIEVEMENTS.filter(a => s.ach[a.id]).length;
      h += panel('Achievements', `<div class="achs">${A.ACHIEVEMENTS.map(achCard).join('')}</div>`, { right: `<span class="muted">${got} / ${A.ACHIEVEMENTS.length}</span>` });
      const titles = A.ACHIEVEMENTS.filter(a => s.ach[a.id] && a.title);
      h += panel('Title', titles.length ? `<div class="chips"><button class="chip-btn ${!s.profile.title ? 'on' : ''}" data-a="title" data-id="">None</button>${titles.map(a => `<button class="chip-btn ${s.profile.title === a.title ? 'on' : ''}" data-a="title" data-id="${esc(a.title)}">${esc(a.title)}</button>`).join('')}</div>` : '<p class="muted">Unlock achievements to earn titles.</p>');
    } else if (UI.jTab === 'body') {
      h += bodyView();
    } else if (UI.jTab === 'history') {
      const byDay = {};
      s.log.slice(-250).reverse().forEach(e => (byDay[e.day] = byDay[e.day] || []).push(e));
      const days = Object.keys(byDay);
      h += days.length ? days.map(k => {
        const d = E.day(k);
        return panel(dayLabel(k), `<ul class="entries">${byDay[k].map(entryRow).join('')}</ul>`, { right: `<span class="muted">${fmt(d.min)} min · ${U.signed(d.coins)} coins</span>` });
      }).join('') : panel('History', '<p class="muted">No history yet.</p>');
    } else {
      h += panel('Profile', `<form data-form="settings" class="form">
        <label>Player name<input name="name" maxlength="24" value="${esc(s.profile.name)}"></label>
        <label>Body weight (kg)<input name="weight" type="number" min="25" max="250" step="0.5" value="${s.profile.weight}"><small>Used to estimate calories. Never shared.</small></label>
        <label class="check"><input type="checkbox" name="hardcore" ${s.profile.hardcore ? 'checked' : ''}> Hardcore mode: an idle day costs 10 + 2 × level coins</label>
        <label class="check"><input type="checkbox" name="sound" ${s.profile.sound ? 'checked' : ''}> Sound effects</label>
        <button class="btn primary" type="submit">Save</button></form>`);
      const ghGuide = '<button class="btn ghost" data-a="guide" data-id="github">How to connect</button>';
      h += panel('GitHub account', C.configured && C.status === 'signedIn'
        ? `<p>${GH} Linked as <b>@${esc(C.user.login)}</b>. Progress syncs automatically.</p><div class="row-btns wrap"><button class="btn ghost" data-a="tab" data-id="friends">Open Friends</button>${ghGuide}</div>`
        : `<p>Not linked. Sign in to back up your progress and add friends.</p><div class="row-btns wrap"><button class="btn gh" data-a="ghSignIn">${GH} Continue with GitHub</button>${ghGuide}</div>`);
      h += healthPanel();
      h += remindersPanel();
      h += panel('Your data', `<p class="muted small">${E.storageOk ? 'Saved on this device.' : '⚠ This browser is blocking storage. Progress will be lost when you close the tab. Export often.'} ${s.log.length} log entries.</p>
        <div class="row-btns wrap"><button class="btn ghost" data-a="export">Export backup</button><button class="btn ghost" data-a="import">Import backup</button><button class="btn danger" data-a="reset">Reset everything</button></div>`);
      h += panel('About', '<p class="muted small">ARISE: a fitness leveling system. Coin, XP and penalty formulas are in the System Manual (the ? button). Calorie numbers are estimates from MET values and are not medical advice.</p>');
    }
    return h;
  };

  const achCard = a => {
    const got = S().ach[a.id];
    return `<div class="ach ${got ? 'got' : ''}" data-tip="${esc(a.desc + (a.title ? ` · Title: “${a.title}”` : '') + (a.reward ? ` · +${a.reward} coins` : ''))}" tabindex="0">
      <span>${got ? '🏆' : '🔒'}</span><b>${a.name}</b><small>${a.desc}</small></div>`;
  };

  /* ----- body metrics & goals ----- */
  const MKEYS = Object.keys(A.METRICS);
  const mDigits = m => (A.METRICS[m].step < 1 ? 1 : 0);
  const mVal = (m, v) => (+v).toFixed(mDigits(m));
  const shortDay = k => U.parseDay(k).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const longDay = k => U.parseDay(k).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  // Which way is "better" for this metric: the active goal decides, else lower waist / resting HR is better and weight is neutral.
  function goodDir(m) {
    const g = E.goalInfo(m);
    if (g && !g.done) return g.dirDown ? -1 : 1;
    return A.METRICS[m].lower ? -1 : 0;
  }
  function deltaText(m) {
    const ser = E.bodySeries(m);
    if (ser.length < 2) return '';
    const a = ser[ser.length - 2], b = ser[ser.length - 1], d = +(b.v - a.v).toFixed(mDigits(m));
    if (d === 0) return `<span class="delta">→ same as ${shortDay(a.day)}</span>`;
    const dir = goodDir(m), good = dir !== 0 && Math.sign(d) === dir;
    return `<span class="delta ${good ? 'good-t' : ''}">${d < 0 ? '▼' : '▲'} ${mVal(m, Math.abs(d))} ${A.METRICS[m].unit} since ${shortDay(a.day)}</span>`;
  }
  const weeklyPaid = () => !!S().bodyWeeks[U.weekKey(U.dayKey())];

  function bodyStatusPanel() {
    const s = S();
    if (!s.body.length && !Object.keys(s.goals).length) return '';
    const cards = MKEYS.map(m => {
      const def = A.METRICS[m], l = E.bodyLatest(m), g = E.goalInfo(m);
      if (!l) return '';
      return `<div class="bm"><small>${def.name}</small><b>${mVal(m, l.v)}<small> ${def.unit}</small></b>
        ${g ? `${bar(g.pct * 100, g.done ? 'thin done' : 'thin')}<span class="bm-sub">${g.done ? '🎯 Goal reached' : `${U.pct(g.pct)} of the way to ${mVal(m, g.target)}`}</span>`
          : `<span class="bm-sub">${deltaText(m) || `Logged ${shortDay(l.day)}`}</span>`}</div>`;
    }).join('');
    return panel('Body', `<div class="bms">${cards}</div>`, { right: '<button class="link" data-a="goBody">Trends & goals</button>' });
  }

  function bodyView() {
    const s = S(), m = UI.bodyM, def = A.METRICS[m];
    const todayE = s.body.find(x => x.day === U.dayKey());
    let h = panel('Latest', `<div class="tiles t3">${MKEYS.map(k => {
        const l = E.bodyLatest(k), d = A.METRICS[k];
        return tile(d.name, l ? `${mVal(k, l.v)}<small> ${d.unit}</small>` : '—', l ? deltaText(k) || `Logged ${shortDay(l.day)}` : 'No data yet');
      }).join('')}</div>
      <div class="row-btns"><span class="muted small">${todayE ? 'Checked in today. Log again to update it.' : weeklyPaid() ? 'Weekly check-in reward: paid ✔' : `Weekly check-in reward: ${coinI}${A.BODY_WEEKLY_REWARD}`}</span>
      <button class="btn primary" data-a="openBody">${todayE ? 'Update today' : 'Log measurements'}</button></div>`);

    const all = E.bodySeries(m), g = E.goalInfo(m);
    const cut = UI.bodyRange === 'all' ? '' : U.addDays(U.dayKey(), -(+UI.bodyRange - 1));
    const pts = all.filter(p => p.day >= cut);
    let chart;
    if (!all.length) chart = `<p class="muted">No ${def.name.toLowerCase()} readings yet. ${esc(def.tip)}</p>`;
    else if (!pts.length) chart = `<p class="muted">No readings in this range. The last one was on ${longDay(all[all.length - 1].day)}.</p>`;
    else chart = lineChart(`body-${m}`, { pts, m, goal: g && !g.done ? g.target : null })
      + (pts.length === 1 ? '<p class="muted small">Log on another day to draw a trend line.</p>' : '');
    const ranges = [{ id: '30', name: '30 d' }, { id: '90', name: '90 d' }, { id: 'all', name: 'All' }];
    h += panel('Trend', seg(MKEYS.map(k => ({ id: k, name: A.METRICS[k].name })), m, 'bodyM') + chart,
      { right: `<span class="mini-seg">${ranges.map(r => `<button class="${UI.bodyRange === r.id ? 'on' : ''}" data-a="bodyR" data-id="${r.id}" aria-pressed="${UI.bodyRange === r.id}">${r.name}</button>`).join('')}</span>` });

    h += panel('Goals', MKEYS.map(k => {
      const d = A.METRICS[k], gi = E.goalInfo(k), l = E.bodyLatest(k);
      if (!gi) return `<div class="goal"><div class="g-h"><b>${d.name}</b><span class="muted small">${l ? 'No goal set' : `Log your ${d.name.toLowerCase()} first`}</span>
        <button class="btn sm ghost" data-a="openGoal" data-id="${k}" ${l ? '' : 'disabled'}>Set goal</button></div></div>`;
      return `<div class="goal ${gi.done ? 'done' : ''}"><div class="g-h"><b>${d.name}</b><span class="small">${mVal(k, gi.start)} → <b>${mVal(k, gi.target)}</b> ${d.unit}</span>
        <button class="btn sm ghost" data-a="openGoal" data-id="${k}">${gi.done ? 'New goal' : 'Edit'}</button></div>
        ${bar(gi.pct * 100, gi.done ? 'thin done' : 'thin')}
        <small class="muted">${gi.done ? `🎯 Reached on ${shortDay(gi.doneDay)}. +${d.goalReward} coins paid.` : `${U.pct(gi.pct)} done · ${mVal(k, gi.moved)} ${d.unit} moved · ${mVal(k, gi.remaining)} ${d.unit} to go`}</small></div>`;
    }).join('') + '<p class="muted small">Reaching a goal pays coins (weight +300, waist or resting HR +200) and counts toward the “Goal Crusher” title.</p>');

    const ach = A.ACHIEVEMENTS.filter(a => a.cat === 'body');
    h += panel('Milestones', `<div class="achs">${ach.map(achCard).join('')}</div>`, { right: `<span class="muted">${ach.filter(a => s.ach[a.id]).length} / ${ach.length}</span>` });

    const rows = s.body.slice().sort((a, b) => (a.day < b.day ? 1 : -1));
    if (rows.length) h += panel('Check-ins', `<ul class="entries">${rows.slice(0, 12).map(e => `<li class="entry"><span class="e-ic">📏</span>
      <div class="e-b"><b>${esc(longDay(e.day))}</b><small>${MKEYS.filter(k => e[k] != null).map(k => `${A.METRICS[k].name} ${mVal(k, e[k])} ${A.METRICS[k].unit}`).join(' · ')}</small></div>
      <button class="x" data-a="delBody" data-id="${e.day}" aria-label="Delete the check-in from ${esc(longDay(e.day))}">✕</button></li>`).join('')}</ul>`,
      { right: rows.length > 12 ? `<span class="muted">${rows.length} total</span>` : '' });
    h += '<p class="muted small pad">🔒 Body data never appears on your friends’ screens. With GitHub linked, it is part of your private cloud backup that only you can read. Trends are for motivation, not medical advice.</p>';
    return h;
  }

  /* ----- line chart: one series, SVG drawn after render at the real width ----- */
  const LC = {};
  function lineChart(id, o) {
    LC[id] = o;
    const def = A.METRICS[o.m], first = o.pts[0], last = o.pts[o.pts.length - 1];
    const label = `${def.name}: ${mVal(o.m, first.v)} ${def.unit} on ${longDay(first.day)}` + (o.pts.length > 1 ? ` to ${mVal(o.m, last.v)} ${def.unit} on ${longDay(last.day)}` : '')
      + (o.goal != null ? `. Goal: ${mVal(o.m, o.goal)} ${def.unit}.` : '') + ' Use the arrow keys to read each point.';
    return `<div class="lchart" data-lc="${id}" tabindex="0" role="img" aria-label="${esc(label)}"></div>
      <details class="tbl"><summary>Table view</summary><table><thead><tr><th>Date</th><th>${def.name} (${def.unit})</th></tr></thead>
      <tbody>${o.pts.slice().reverse().map(p => `<tr><td>${esc(longDay(p.day))}</td><td>${mVal(o.m, p.v)}</td></tr>`).join('')}</tbody></table></details>`;
  }
  function niceStep(span, n) {
    const raw = span / n, mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * mag; // 1-2-5 steps keep tick labels exact
  }
  function drawLineCharts() {
    document.querySelectorAll('[data-lc]').forEach(el => {
      const o = LC[el.dataset.lc];
      if (!o || !o.pts.length || !el.clientWidth) return;
      const W = el.clientWidth, Ht = 180, padL = 40, padR = 12, padT = 20, padB = 26;
      const def = A.METRICS[o.m], pts = o.pts, n = pts.length, single = n === 1;
      const vals = pts.map(p => p.v).concat(o.goal != null ? [o.goal] : []);
      let lo = Math.min(...vals), hi = Math.max(...vals);
      const minSpan = o.m === 'rhr' ? 6 : 2;
      if (hi - lo < minSpan) { const c = (hi + lo) / 2; lo = c - minSpan / 2; hi = c + minSpan / 2; }
      const step = niceStep(hi - lo, 3);
      lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
      const t = p => U.parseDay(p.day).getTime(), t0 = t(pts[0]), tspan = Math.max(t(pts[n - 1]) - t0, 1);
      const x = p => (single ? (padL + W - padR) / 2 : padL + ((t(p) - t0) / tspan) * (W - padL - padR));
      const y = v => padT + (1 - (v - lo) / (hi - lo)) * (Ht - padT - padB);
      const tl = v => (Number.isInteger(step) ? fmt(Math.round(v)) : v.toFixed(1));
      let svg = `<svg width="${W}" height="${Ht}" viewBox="0 0 ${W} ${Ht}" aria-hidden="true">`;
      for (let v = lo; v <= hi + step / 2; v += step) svg += `<line class="lc-grid" x1="${padL}" x2="${W - padR}" y1="${y(v)}" y2="${y(v)}"/><text class="lc-tick" x="${padL - 6}" y="${y(v) + 4}" text-anchor="end">${tl(v)}</text>`;
      const xl = (p, anchor) => `<text class="lc-tick" x="${x(p)}" y="${Ht - 6}" text-anchor="${anchor}">${shortDay(p.day)}</text>`;
      svg += single ? xl(pts[0], 'middle') : xl(pts[0], 'start') + xl(pts[n - 1], 'end');
      if (o.goal != null) {
        const gy = y(o.goal), above = gy - padT > 16;
        svg += `<line class="lc-goal" x1="${padL}" x2="${W - padR}" y1="${gy}" y2="${gy}"/><text class="lc-goal-t" x="${padL + 4}" y="${above ? gy - 6 : gy + 14}">Goal ${mVal(o.m, o.goal)} ${def.unit}</text>`;
      }
      if (!single) svg += `<path class="lc-line" d="${pts.map((p, i) => `${i ? 'L' : 'M'}${x(p).toFixed(1)},${y(p.v).toFixed(1)}`).join('')}"/>`;
      pts.forEach((p, i) => { if (n <= 24 || i === n - 1) svg += `<circle class="lc-dot" cx="${x(p)}" cy="${y(p.v)}" r="4"/>`; });
      // Latest value: label on the side away from the incoming segment, kept inside the plot.
      const lp = pts[n - 1], lyp = y(lp.v), fromAbove = pts.some((p, i) => i < n - 1 && x(p) > W - padR - 72 && p.v > lp.v);
      let ly = fromAbove ? lyp + 20 : lyp - 10;
      if (ly - 12 < padT - 8) ly = lyp + 20;
      if (ly > Ht - padB - 2) ly = lyp - 10;
      svg += `<text class="lc-last" x="${single ? x(lp) : W - padR}" y="${ly}" text-anchor="${single ? 'middle' : 'end'}">${mVal(o.m, lp.v)} ${def.unit}</text>`;
      svg += `<line class="lc-cross" x1="0" x2="0" y1="${padT - 6}" y2="${Ht - padB}" visibility="hidden"/><circle class="lc-hot" r="6" visibility="hidden"/></svg>`;
      el.innerHTML = svg;
      const cross = el.querySelector('.lc-cross'), hot = el.querySelector('.lc-hot');
      let idx = -1;
      const show = i => {
        idx = i;
        const p = pts[i], px = x(p), py = y(p.v);
        cross.setAttribute('x1', px); cross.setAttribute('x2', px); cross.setAttribute('visibility', 'visible');
        hot.setAttribute('cx', px); hot.setAttribute('cy', py); hot.setAttribute('visibility', 'visible');
        const r = el.getBoundingClientRect();
        placeTip(`${longDay(p.day)}: ${mVal(o.m, p.v)} ${def.unit}`, r.left + px, r.top + py - 6, r.top + py + 6);
      };
      const hide = () => { idx = -1; cross.setAttribute('visibility', 'hidden'); hot.setAttribute('visibility', 'hidden'); tip.hidden = true; };
      const nearest = e => {
        const mx = e.clientX - el.getBoundingClientRect().left;
        let best = 0, bd = Infinity;
        pts.forEach((p, i) => { const dd = Math.abs(x(p) - mx); if (dd < bd) { bd = dd; best = i; } });
        if (best !== idx) show(best);
      };
      el.addEventListener('pointermove', nearest);
      el.addEventListener('pointerdown', nearest);
      el.addEventListener('pointerleave', hide);
      el.addEventListener('blur', hide);
      el.addEventListener('focus', () => show(n - 1));
      el.addEventListener('keydown', e => {
        const k = e.key;
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(k)) return;
        e.preventDefault();
        const cur = idx < 0 ? n - 1 : idx;
        show(k === 'Home' ? 0 : k === 'End' ? n - 1 : U.clamp(cur + (k === 'ArrowLeft' ? -1 : 1), 0, n - 1));
      });
    });
  }
  let resizeT = 0;
  window.addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(drawLineCharts, 150); });

  /* ----- Google Health import ----- */
  const GH_I = '<span class="gh-health" aria-hidden="true">♥</span>';
  function healthStrip() {
    const G = A.health, H = S().health;
    if (!G.configured || !H.linked) return `<div class="sync-strip"><div>${GH_I}<b>Google Health</b><small>Import steps and workouts from your phone, Fitbit or Pixel Watch automatically.</small></div>
      <button class="btn sm primary" data-a="ghConnect">Connect</button></div>`;
    return `<div class="sync-strip"><div>${GH_I}<b>Google Health</b><small>${G.busy ? 'Syncing…' : H.lastSync ? `Synced ${ago(H.lastSync)}` : 'Not synced yet'}${G.error ? ` · <span class="bad-t">${esc(G.error)}</span>` : ''}</small></div>
      <button class="btn sm ghost" data-a="ghSync" ${G.busy ? 'disabled' : ''}>⟳ Sync</button></div>`;
  }
  function healthPanel() {
    const G = A.health, H = S().health;
    const guide = cls => `<button class="btn ${cls}" data-a="guide" data-id="google">How to connect</button>`;
    const body = H.linked
      ? `<p class="small">${GH_I} Connected. ${H.lastSync ? `Last sync ${ago(H.lastSync)}.` : ''} ARISE syncs when you open it while Google’s sign-in is fresh (about an hour); after that, tap Sync and Google signs you straight back in.</p>
         <div class="row-btns wrap"><button class="btn ghost" data-a="ghSync" ${G.busy ? 'disabled' : ''}>⟳ Sync now</button><button class="btn ghost" data-a="ghDisconnect">Disconnect</button>${guide('ghost')}</div>`
      : `<p class="small">Import today’s and yesterday’s steps and workouts from Google Health: your phone’s steps (through the Google Health app and Health Connect), Fitbit and Pixel Watch.</p>
         <div class="row-btns wrap"><button class="btn primary" data-a="ghConnect">Connect Google Health</button>${G.configured ? '<button class="btn ghost" data-a="askGoogle">Ask for access</button>' : ''}${guide('ghost')}</div>
         ${G.configured ? '<p class="muted small">Google says “Access blocked”? Tap <b>Ask for access</b> and the owner adds your Gmail.</p>' : ''}`;
    return panel('Google Health', body + '<p class="muted small">Read-only access to activity data. Steps count as walking outside your workouts; each workout is imported once with its intensity taken from your average heart rate. Don’t also log the same steps by hand.</p>');
  }

  /* ----- reminders settings ----- */
  const hourLabel = h => (h === 24 ? 'midnight' : new Date(2000, 0, 1, h).toLocaleTimeString([], { hour: 'numeric' }));
  const everyText = m => (m < 60 ? `${m} min` : `${m / 60} h`);
  const everyOpts = (cur, pre) => A.REMINDER_EVERY.concat(A.REMINDER_EVERY.includes(cur) ? [] : [cur]).sort((a, b) => a - b)
    .map(m => `<option value="${m}" ${m === cur ? 'selected' : ''}>${pre}${everyText(m)}</option>`).join('');
  function remindersPanel() {
    const R = A.reminders, p = S().profile.reminders, perm = R.permission();
    if (!R.supported) return panel('Reminders', '<p class="muted small">This browser can’t show notifications here. Open ARISE from its https address (your GitHub Pages link). On iPhone or iPad: tap Share → Add to Home Screen, then open ARISE from the home screen (iOS 16.4 or later).</p>');
    const opts = (from, to, cur) => { let o = ''; for (let h = from; h <= to; h++) o += `<option value="${h}" ${h === cur ? 'selected' : ''}>${hourLabel(h)}</option>`; return o; };
    let status;
    if (!p.enabled) status = '<span class="muted">Off.</span>';
    else if (perm !== 'granted') status = '<span class="warn-t">⚠ Notifications are blocked for this site. Allow them in your browser or phone settings.</span>';
    else if (R.pushActive) status = '<span class="good-t">✔ On with push: reminders arrive even when ARISE is closed.</span>';
    else if (R.pushError) status = `<span class="warn-t">On while ARISE is open. Push failed: ${esc(R.pushError)}</span>`;
    else if (R.pushConfigured() && C.status !== 'signedIn') status = 'On while ARISE is open. Link GitHub to also get them when the app is closed.';
    else status = 'On while ARISE is open or recently used. This copy has no push server, so a fully closed app can’t remind you.';
    const dis = p.enabled ? '' : 'disabled';
    return panel('Reminders', `<p class="small">${status}</p>
      <div class="form rem">
        <label class="check"><input type="checkbox" data-rem="streak" ${p.streak ? 'checked' : ''} ${dis}><span>Streak warning if you haven’t trained yet</span><select data-rem="streakHour" ${dis} aria-label="Streak warning time">${opts(12, 23, p.streakHour)}</select></label>
        <label class="check"><input type="checkbox" data-rem="quest" ${p.quest ? 'checked' : ''} ${dis}><span>Daily Quest nudge if objectives are left</span><select data-rem="questHour" ${dis} aria-label="Quest nudge time">${opts(5, 23, p.questHour)}</select></label>
        <label class="check"><input type="checkbox" data-rem="friends" ${p.friends ? 'checked' : ''} ${dis || (C.configured ? '' : 'disabled')}><span>A friend passes you on the weekly leaderboard${C.configured ? '' : ' <small>(needs GitHub link)</small>'}</span></label>
        <label class="check"><input type="checkbox" data-rem="water" ${p.water ? 'checked' : ''} ${dis}><span>💧 Drink water, until ${A.WATER_GOAL} glasses</span><select data-rem="waterEvery" ${dis} aria-label="Water reminder interval">${everyOpts(p.waterEvery, 'every ')}</select></label>
        <label class="check"><input type="checkbox" data-rem="move" ${p.move ? 'checked' : ''} ${dis}><span>🚶 Move, when nothing is logged for</span><select data-rem="moveEvery" ${dis} aria-label="Move reminder interval">${everyOpts(p.moveEvery, '')}</select></label>
        <div class="rem-hours"><span>Water and move reminders only from</span><select data-rem="fromHour" ${dis} aria-label="Start of reminder hours">${opts(4, 14, p.fromHour)}</select><span>to</span><select data-rem="toHour" ${dis} aria-label="End of reminder hours">${opts(15, 24, p.toHour)}</select></div>
        <p class="muted small">Each one repeats after the time you pick. Logging a glass restarts the water timer. ARISE can’t read your phone’s motion sensor, so the move timer restarts when you log an activity or Google Health syncs new steps.</p>
      </div>
      <div class="row-btns wrap">${p.enabled ? `<button class="btn ghost" data-a="remTest" ${perm === 'granted' ? '' : 'disabled'}>Send a test</button><button class="btn ghost" data-a="remOff">Turn off</button>` : '<button class="btn primary" data-a="remOn">Turn on reminders</button>'}</div>
      ${/iPad|iPhone|iPod/.test(navigator.userAgent) && !navigator.standalone ? '<p class="muted small">On iPhone, notifications only work after Share → Add to Home Screen.</p>' : ''}`);
  }

  function heatCalendar() {
    const t = U.dayKey();
    const end = U.addDays(U.weekKey(t), 6); // Sunday of this week
    const start = U.addDays(end, -34);
    const cells = [];
    for (let i = 0; i < 35; i++) {
      const k = U.addDays(start, i);
      const m = Math.round(E.day(k).min), future = k > t, prot = S().days[k] && S().days[k].protected;
      const lvl = future ? -1 : m === 0 ? 0 : m < 20 ? 1 : m < 45 ? 2 : m < 90 ? 3 : 4;
      cells.push(`<span class="hc l${lvl} ${k === t ? 'today' : ''} ${prot ? 'prot' : ''}" ${future ? '' : `tabindex="0" data-tip="${esc(`${U.parseDay(k).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}: ${m} min${prot ? ' (streak saved)' : ''}`)}"`}></span>`);
    }
    return `<div class="heat-wrap"><div class="heat-days">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<span>${d}</span>`).join('')}</div>
      <div class="heat" role="img" aria-label="Active minutes per day for the last five weeks">${cells.join('')}</div></div>
      <div class="heat-legend"><span>Less</span><i class="hc l0"></i><i class="hc l1"></i><i class="hc l2"></i><i class="hc l3"></i><i class="hc l4"></i><span>More</span><span class="muted">· 0 / 1–19 / 20–44 / 45–89 / 90+ min</span></div>`;
  }

  /* ================= sheets ================= */
  const SHEETS = {}, PREVIEWS = {};
  function renderSheet() {
    const root = $('#sheet-root');
    if (!UI.sheet) { root.innerHTML = ''; document.body.classList.remove('locked'); return; }
    const fresh = !root.firstChild;
    root.innerHTML = `<div class="sheet-wrap"><div class="sheet-bg" data-a="closeSheet"></div>
      <div class="sheet" role="dialog" aria-modal="true" tabindex="-1">${SHEETS[UI.sheet.type]()}</div></div>`;
    document.body.classList.add('locked');
    if (fresh) $('.sheet', root).focus({ preventScroll: true });
  }
  function closeSheet() { UI.sheet = null; renderSheet(); }
  function updatePreview() { const p = $('#preview'); if (p && UI.sheet && PREVIEWS[UI.sheet.type]) p.innerHTML = PREVIEWS[UI.sheet.type](); }

  SHEETS.act = function () {
    const sh = UI.sheet, a = A.ACT_BY_ID[sh.actId];
    let h = `<div class="sheet-head"><span class="sh-ic">${a.icon}</span><div><b>${a.kind === 'custom' ? 'Custom activity' : a.name}</b>
      <small>${a.kind === 'custom' ? 'Base MET 5.0' : `MET ${a.met.toFixed(1)}`} · ${catName(a.cat)}${a.note ? ' · ' + a.note : ''}</small></div>
      <button class="x" data-a="closeSheet" aria-label="Close">✕</button></div>`;
    if (a.kind === 'custom') {
      h += `<label class="field">What did you do?<input data-in="customName" maxlength="40" placeholder="e.g. Parkour, Trekking, Gym class" value="${esc(sh.customName)}"></label>
      <div class="field">Main stat it trains${seg(CORE.map(k => ({ id: k, name: k })), sh.customStat, 'setStat')}</div>`;
    }
    if (a.kind === 'steps') {
      h += `<label class="field">Steps walked<input class="big-in" type="number" inputmode="numeric" min="0" max="60000" step="100" data-in="steps" value="${sh.steps}"></label>
      <div class="chips">${[3000, 5000, 8000, 10000, 15000].map(v => `<button class="chip-btn" data-a="setSteps" data-id="${v}">${fmt(v)}</button>`).join('')}</div>`;
    } else {
      h += `<div class="field"><div class="dur"><b id="durv">${sh.minutes}</b> min</div>
        <input type="range" min="5" max="180" step="5" data-in="minutes" value="${sh.minutes}" aria-label="Duration in minutes"></div>
        <div class="chips">${[15, 30, 45, 60, 90, 120].map(v => `<button class="chip-btn ${+sh.minutes === v ? 'on' : ''}" data-a="setMin" data-id="${v}">${v}m</button>`).join('')}</div>
        <div class="field">Intensity${seg(A.INTENSITY.map(i => ({ id: i.id, name: `${i.name} ×${i.mult}` })), sh.inten, 'setInten')}
        <small class="muted">${A.INTENSITY_BY_ID[sh.inten].hint}</small></div>`;
    }
    h += `<div id="preview" class="preview">${PREVIEWS.act()}</div>
      <button class="btn primary block big" data-a="confirmAct">Log activity</button>`;
    return h;
  };
  PREVIEWS.act = function () {
    const sh = UI.sheet;
    const c = E.calcActivity({ actId: sh.actId, minutes: sh.minutes, inten: sh.inten, steps: sh.steps, customName: sh.customName, customStat: sh.customStat });
    if (!c) return '';
    const bd = c.breakdown;
    const parts = [['streak', bd.streak], ['class', bd.cls], ['END', bd.end], ['gear', bd.gear]].filter(x => x[1] > 0).map(x => `${x[0]} +${U.pct(x[1])}`);
    return `<div class="pv-grid">
      <div><small>Coins</small><b class="good-t">+${fmt(c.coins)}</b></div>
      <div><small>XP</small><b>+${fmt(c.xp)}${c.elixir ? ' 🧪' : ''}</b></div>
      <div><small>Rift damage</small><b>${c.dmg ? `⚔ ${fmt(c.dmg)}` : '—'}</b>${c.dmg ? `<small>${U.pct(c.crit)} crit for ×2</small>` : ''}</div>
      <div><small>Burned</small><b>${fmt(c.kcal)}<small> kcal</small></b></div></div>
      <div class="pv-gains">${Object.keys(c.gains).map(k => `<span><i style="background:${A.STAT_INFO[k].color}"></i>${k} +${c.gains[k].toFixed(1)}</span>`).join('')}</div>
      ${c.reduced ? '<p class="warn-t small">⚠ Overtraining protection: you’ve already trained a lot today, so extra effort earns less (50%, then 20%).</p>' : ''}
      ${c.debt ? '<p class="bad-t small">☠ In debt: −20% XP until your coins are positive again.</p>' : ''}
      <details class="why"><summary>How is this calculated?</summary>
        <p>Effort (EP) = MET ${c.def.met} × ${c.def.kind === 'steps' ? `${fmt(c.steps)} steps ÷ 100` : `${fmt(c.min)} min × ${c.imult}`} ÷ 10 = <b>${c.raw.toFixed(1)} EP</b>${c.reduced ? ` → ${c.ep.toFixed(1)} after the daily cap` : ''}.</p>
        <p>Coins = EP × ${c.coinMult.toFixed(2)}${parts.length ? ` (${parts.join(', ')})` : ''}. XP = EP × 6 × ${c.xpMult.toFixed(2)}.</p></details>`;
  };

  SHEETS.junk = function () {
    const sh = UI.sheet, custom = sh.foodId === 'custom';
    const f = custom ? { icon: '🍽️', name: 'Other junk food', kcal: sh.kcal, u: sh.u, note: '' } : A.JUNK_BY_ID[sh.foodId];
    let h = `<div class="sheet-head"><span class="sh-ic">${f.icon}</span><div><b>${esc(f.name)}</b>
      <small>${custom ? 'Set calories and how unhealthy it is' : `${f.kcal} kcal per ${f.note || 'portion'} · Unhealthiness ${f.u}/10`}</small></div>
      <button class="x" data-a="closeSheet" aria-label="Close">✕</button></div>`;
    if (custom) {
      h += `<label class="field">Name<input data-in="customName" maxlength="40" placeholder="e.g. Loaded nachos" value="${esc(sh.customName)}"></label>
        <label class="field">Calories (regular portion)<input type="number" inputmode="numeric" min="10" max="3000" data-in="kcal" value="${sh.kcal}"></label>
        <label class="field">Unhealthiness: <b id="uv">${sh.u}</b>/10 <small class="muted">(1 = mild treat, 10 = pure sugar or deep-fried)</small>
        <input type="range" min="1" max="10" step="1" data-in="u" value="${sh.u}"></label>`;
    }
    h += `<div class="field">Which meal did it replace?${seg(A.MEALS.map(m => ({ id: m.id, name: m.name })).concat({ id: 'snack', name: 'Snack' }), sh.meal, 'setMeal')}</div>
      <div class="field">Portion${seg(A.PORTIONS.map(p => ({ id: p.id, name: `${p.name} ×${p.mult}` })), sh.portion, 'setPortion')}</div>
      <div id="preview" class="preview">${PREVIEWS.junk()}</div>
      <div class="row-btns"><button class="btn ghost" data-a="closeSheet">I resisted 💪</button><button class="btn danger" data-a="confirmJunk">Log it</button></div>`;
    return h;
  };
  PREVIEWS.junk = function () {
    const sh = UI.sheet;
    const c = E.calcJunk({ foodId: sh.foodId, portion: sh.portion, customName: sh.customName, kcal: sh.kcal, u: sh.u });
    if (!c) return '';
    return `<div class="pv-grid">
      <div><small>Coins</small><b class="bad-t">−${fmt(c.penalty)}</b></div>
      <div><small>Boss heals</small><b>${c.heal ? `+${fmt(c.heal)} HP` : '—'}</b></div>
      <div><small>Vitality</small><b>−${c.vitLoss.toFixed(1)}</b></div>
      <div><small>Calories</small><b>${fmt(c.kcal)}<small> kcal</small></b></div></div>
      ${c.binge ? `<p class="warn-t small">Binge penalty: +${U.pct(c.binge)} (junk item #${Math.round(c.binge / 0.2) + 1} today)</p>` : ''}
      ${c.resist ? `<p class="muted small">Your VIT and gear absorb ${U.pct(c.resist)} of the penalty.</p>` : ''}
      ${c.cheat ? '<p class="good-t small">📜 Cheat Meal Scroll active: penalty halved.</p>' : ''}
      <p class="muted small">To earn it back: ≈ ${Math.max(1, Math.round(c.penalty / 0.9))} min of running or ${Math.max(1, Math.round(c.penalty / 0.35))} min of brisk walking.</p>
      ${mealNote(sh.meal)}
      ${!E.quests().vow.broken ? '<p class="bad-t small">This breaks today’s Vow of Discipline.</p>' : ''}`;
  };

  function mealNote(id) {
    const m = A.MEAL_BY_ID[id];
    if (!m) return '<p class="muted small">Snack: your three meals stay healthy.</p>';
    const now = E.meals().find(x => x.id === id);
    return now.healthy
      ? `<p class="bad-t small">Replaces today’s healthy ${m.name.toLowerCase()} (loses its ${coinI}${A.MEAL_REWARD.coins} meal bonus).</p>`
      : `<p class="muted small">Your ${m.name.toLowerCase()} is already junk; this adds to it.</p>`;
  }

  SHEETS.body = function () {
    const sh = UI.sheet;
    let h = `<div class="sheet-head"><span class="sh-ic">📏</span><div><b>Body check-in</b><small>${esc(longDay(U.dayKey()))} · fill in any or all</small></div>
      <button class="x" data-a="closeSheet" aria-label="Close">✕</button></div><form data-form="body" novalidate>`;
    h += MKEYS.map(k => {
      const d = A.METRICS[k], l = E.bodyLatest(k);
      return `<label class="field">${d.name} (${d.unit})<input type="number" inputmode="decimal" name="${k}" data-in="${k}" data-raw min="${d.min}" max="${d.max}" step="any" value="${sh[k] === '' || sh[k] == null ? '' : esc(sh[k])}" placeholder="${l ? `Last: ${mVal(k, l.v)}` : ''}"><small>${esc(d.tip)}</small></label>`;
    }).join('');
    h += `<p class="muted small">${weeklyPaid() ? 'This week’s check-in reward is already paid.' : `First check-in this week: +${A.BODY_WEEKLY_REWARD} coins.`} A weight reading also updates your calorie estimates.</p>
      <button class="btn primary block big" type="submit">Save check-in</button></form>`;
    return h;
  };
  SHEETS.goal = function () {
    const sh = UI.sheet, m = sh.m, d = A.METRICS[m], l = E.bodyLatest(m), gi = E.goalInfo(m);
    return `<div class="sheet-head"><span class="sh-ic">🎯</span><div><b>${d.name} goal</b><small>${l ? `Now ${mVal(m, l.v)} ${d.unit} (${shortDay(l.day)})` : 'No reading yet'}</small></div>
      <button class="x" data-a="closeSheet" aria-label="Close">✕</button></div>
      <form data-form="goal" novalidate><label class="field">Target (${d.unit})<input class="big-in" type="number" inputmode="decimal" name="target" data-in="target" data-raw min="${d.min}" max="${d.max}" step="any" value="${sh.target === '' ? '' : esc(sh.target)}"></label>
      <div id="preview" class="preview">${PREVIEWS.goal()}</div>
      <button class="btn primary block big" type="submit">Save goal</button>
      ${gi ? `<button class="btn ghost block" type="button" data-a="clearGoal" data-id="${m}">Remove goal</button>` : ''}</form>`;
  };
  PREVIEWS.goal = function () {
    const sh = UI.sheet, m = sh.m, d = A.METRICS[m], l = E.bodyLatest(m), tg = parseFloat(sh.target);
    const foot = `<p class="muted small">Reaching it pays +${d.goalReward} coins once and counts toward the “Goal Crusher” title.</p>`;
    if (!l || !Number.isFinite(tg)) return foot;
    const diff = tg - l.v;
    const wk = m === 'weight' && Math.abs(diff) >= 0.5 ? Math.ceil(Math.abs(diff) / 0.5) : 0;
    return `<div class="pv-grid"><div><small>Change needed</small><b>${diff > 0 ? '+' : diff < 0 ? '−' : ''}${mVal(m, Math.abs(diff))}<small> ${d.unit}</small></b></div>
      <div><small>Reward</small><b class="good-t">+${d.goalReward}</b></div></div>
      ${wk ? `<p class="muted small">At a steady 0.5 kg a week, that is about ${wk} week${wk === 1 ? '' : 's'}.</p>` : ''}${foot}`;
  };

  SHEETS.friend = function () {
    const f = C.friends.find(x => x.id === UI.sheet.id);
    if (!f) return '<p class="muted">Friend not found.</p>';
    const s = f.snap || {}, r = friendRow(f);
    const days = {};
    (Array.isArray(s.days) ? s.days : []).forEach(x => { if (x && typeof x.d === 'string') days[x.d] = num(x.m); });
    const st = s.stats || {};
    const maxStat = Math.max(40, ...A.STATS.map(k => num(st[k])));
    const gear = [s.weapon].concat(Array.isArray(s.artifacts) ? s.artifacts : []).filter(x => x && x.name);
    let h = `<div class="sheet-head">${avatar(f.avatar, r.icon, 'md')}<div><b>${esc(f.name)}</b><small>@${esc(f.login)}${s.title ? ` · “${esc(s.title)}”` : ''}</small></div>
      <button class="x" data-a="closeSheet" aria-label="Close">✕</button></div>`;
    if (!f.snap) return h + '<p class="muted">They haven’t synced any progress yet.</p>' + `<button class="btn ghost block" data-a="removeF" data-id="${f.fid}">Remove friend</button>`;
    h += `<div class="f-top">${rankBadge(r.rank, 'lg')}<div><b class="f-lv">Lv ${r.level}</b><span>${esc(r.icon)} ${esc(r.cls)}</span><small class="muted">Updated ${ago(r.at)}</small></div></div>
      <div class="tiles">${tile('Streak', `🔥 ${r.streak}`)}${tile('This week', `${fmt(r.week)}<small> min</small>`)}${tile('Power', fmt(r.power))}${tile('Rifts', fmt(num(s.rifts)))}${tile('Best streak', fmt(num(s.best)))}${tile('Junk-free', `${num(s.clean7)}/7 days`)}</div>
      <h4 class="sub">Last 7 days</h4>${columnChart(weekPoints(null, days), { unit: 'min', label: `${f.name}'s active minutes, last 7 days` })}
      <h4 class="sub">Stats</h4><div class="stats">${A.STATS.map(k => `<div class="stat"><span class="sk"><i style="background:${A.STAT_INFO[k].color}"></i>${k}</span><b class="sv">${num(st[k])}</b>${bar((num(st[k]) / maxStat) * 100, 'thin', A.STAT_INFO[k].color)}</div>`).join('')}</div>
      ${gear.length ? `<h4 class="sub">Gear</h4><div class="chips">${gear.map(g => `<span class="chip" style="--rar:${(A.RARITY[g.rarity] || A.RARITY.common).color}">${esc(g.icon)} ${esc(g.name)}</span>`).join('')}</div>` : ''}
      ${Array.isArray(s.recent) && s.recent.length ? `<h4 class="sub">Recent training</h4><ul class="entries">${s.recent.map(e => `<li class="entry"><span class="e-ic">${esc(e.icon)}</span><div class="e-b"><b>${esc(e.name)}</b><small>${e.steps ? `${fmt(num(e.steps))} steps` : `${fmt(num(e.min))} min`} · ${esc(typeof e.day === 'string' ? dayLabel(e.day) : '')}</small></div></li>`).join('')}</ul>` : ''}
      <button class="btn ghost block" data-a="removeF" data-id="${f.fid}">Remove friend</button>`;
    return h;
  };

  /* ================= system windows & toasts ================= */
  const winQueue = [];
  let winOpen = false, winTag = null;
  function sysWin(o) {
    if (o.tag && (winTag === o.tag || winQueue.some(w => w.tag === o.tag))) return; // one of each reminder at a time
    winQueue.push(o); if (!winOpen) nextWin();
  }
  function nextWin() {
    const o = winQueue.shift();
    const root = $('#win-root');
    if (!o) { winOpen = false; winTag = null; root.innerHTML = ''; return; }
    winOpen = true; winTag = o.tag || null;
    root.innerHTML = `<div class="overlay"><div class="syswin ${o.cls || ''}" role="alertdialog" aria-modal="true" aria-labelledby="sw-t">
      <div class="sys-head">◈ SYSTEM</div>
      ${o.bigHTML || (o.big ? `<div class="sys-big">${esc(o.big)}</div>` : '')}
      <h2 id="sw-t">${esc(o.title)}</h2>
      ${o.html || `<p>${esc(o.body || '')}</p>`}
      <button class="btn ${o.okCls || 'primary'} block" data-a="winOk">${esc(o.ok || 'OK')}</button></div></div>`;
    setTimeout(() => { const b = $('[data-a="winOk"]', root); if (b) b.focus(); }, 50);
  }
  function toast(text, tone = '') {
    const el = document.createElement('div');
    el.className = 'toast ' + tone;
    el.textContent = text;
    const box = $('#toasts');
    box.appendChild(el);
    while (box.children.length > 3) box.firstChild.remove(); // bursts (e.g. several achievements) stay readable
    setTimeout(() => el.classList.add('out'), 2800);
    setTimeout(() => el.remove(), 3300);
  }
  /* ----- "How to connect" guides for GitHub and Google Health, shown as System windows.
     The links in them are this copy's real address, so the owner can paste them straight into
     Supabase / GitHub / Google Cloud. ----- */
  function appLinks() {
    const web = /^https?:$/.test(location.protocol);
    const origin = web ? location.origin : 'https://<your-username>.github.io';
    return { origin, app: web ? origin + location.pathname.replace(/index\.html$/, '') : origin + '/ARISE/', web };
  }
  const urlRow = t => `<span class="url-row"><code>${esc(t)}</code><button class="btn sm ghost" data-a="copyText" data-t="${esc(t)}" aria-label="Copy ${esc(t)}">Copy</button></span>`;
  const guideState = (ok, text) => `<p class="g-state ${ok ? 'good-t' : 'warn-t'}">${ok ? '✔' : '⚠'} ${text}</p>`;
  function connectGuide(kind) {
    const { origin, app, web } = appLinks();
    const where = web && !/\.github\.io$/.test(location.hostname)
      ? `<p class="muted">These links use the address you opened ARISE from (<code>${esc(origin)}</code>). If you and your friends use the GitHub Pages address, use that one instead.</p>` : '';
    let title, html;
    if (kind === 'google') {
      const G = A.health, H = S().health;
      title = 'Connect Google Health';
      html = (!G.configured ? guideState(false, 'Not set up in this copy yet. The app owner does <b>Part B</b> once (about 15 minutes). After that, everyone on the test-user list just does <b>Part A</b>.')
        : H.linked ? guideState(true, 'Connected. Steps and workouts import automatically; tap <b>⟳ Sync</b> any time.')
        : guideState(true, 'This copy is ready. Make sure the owner added your Google account as a test user, then do <b>Part A</b>.')) + `
      <h3>A · Connect your Google account (everyone)</h3>
      <ol class="steps">
        <li>Tap <b>Ask for access</b> (Journal → Settings → Google Health) to send the owner your Gmail. They add it as a <b>test user</b> (Part B, step 4). Without it, Google says “Access blocked”.</li>
        <li>On your phone, install the <b>Google Health</b> app (or use a Fitbit / Pixel Watch) and let it sync once. On Android, turn on <b>Health Connect</b> so the phone’s own step count flows in. (Google Fit’s API shuts down at the end of 2026, so ARISE reads Google Health instead.)</li>
        <li>In ARISE tap <b>Log → Train → Connect</b>, or <b>Journal → Settings → Google Health → Connect Google Health</b>.</li>
        <li>Choose a <b>personal</b> Google account (work and school accounts aren’t supported). If Google says it hasn’t verified the app, tap <b>Continue</b>, then allow read access to activity and fitness data.</li>
        <li>You land back in ARISE and today’s and yesterday’s steps and workouts import straight away. Later it syncs when you open the app, or tap <b>⟳ Sync</b>.</li>
      </ol>
      <p>Read-only: ARISE never changes your Google data and keeps what it imports on this device. Each workout is imported once; steps outside workouts count as walking, so don’t also log them by hand.</p>
      <h3>B · One-time setup (app owner)</h3>
      <ol class="steps">
        <li>Open <b>console.cloud.google.com</b> → project picker → <b>New project</b> (for example “arise”).</li>
        <li><b>APIs &amp; Services → Library</b>: search <b>Google Health API</b> → <b>Enable</b>.</li>
        <li><b>Google Auth Platform → Branding</b>: app name ARISE, your support email, and home page ${urlRow(app)}</li>
        <li><b>Audience</b>: user type <b>External</b>, publishing status <b>Testing</b>. Under <b>Test users</b>, add the Gmail address of everyone who will connect (up to 100).</li>
        <li><b>Data Access → Add or remove scopes</b>: add ${urlRow(G.scope)}</li>
        <li><b>Clients → Create client → Web application</b>.<br>Authorized JavaScript origin: ${urlRow(origin)}Authorized redirect URI (exactly this, with the trailing slash): ${urlRow(app)}</li>
        <li>Copy the <b>Client ID</b> (it ends in <code>.apps.googleusercontent.com</code>) into <code>js/config.js</code> as <code>googleClientId</code>. No client secret is needed; the client ID is safe to publish.</li>
        <li>Bump <code>VERSION</code> in <code>sw.js</code>, commit and push, then open ARISE twice so the update loads.</li>
      </ol>${where}
      <h3>If something goes wrong</h3>
      <table><tbody>
        <tr><td>Google says <code>redirect_uri_mismatch</code></td><td>The redirect URI in the Google client must match the app address exactly, trailing slash and capitals included.</td></tr>
        <tr><td>“Access blocked” or “app has not completed verification”</td><td>Add that Google account under <b>Audience → Test users</b>.</td></tr>
        <tr><td>Connected, but no steps arrive</td><td>Open the Google Health (or Fitbit) app on the phone so it syncs, then tap <b>⟳ Sync</b>.</td></tr>
      </tbody></table>`;
    } else {
      title = 'Connect GitHub';
      html = (!C.configured ? guideState(false, 'Not set up in this copy yet. The app owner does <b>Part B</b> once (about 10 minutes). After that, everyone just does <b>Part A</b>.')
        : C.status === 'signedIn' ? guideState(true, `Linked as <b>@${esc(C.user.login)}</b>. Nothing else to do.`)
        : guideState(true, 'This copy is ready. You only need <b>Part A</b>.')) + `
      <h3>A · Link your account (everyone)</h3>
      <ol class="steps">
        <li>Open the <b>Friends</b> tab (or <b>Journal → Settings → GitHub account</b>) and tap <b>Continue with GitHub</b>.</li>
        <li>Sign in to GitHub (a free account from github.com is fine) and tap <b>Authorize</b>.</li>
        <li>You come back to ARISE signed in. Your progress uploads and keeps syncing. On another device, sign in the same way to restore it; if both devices have progress, ARISE asks which save to keep.</li>
        <li>Add friends in <b>Friends</b> by GitHub username (they must have signed in once), or tap <b>Copy invite link</b> and send it to them.</li>
      </ol>
      <p>Friends see your name, level, rank, class, stats, streak and recent training. Your food log, body metrics, coins and settings stay private.</p>
      <h3>B · One-time setup (app owner)</h3>
      <ol class="steps">
        <li>Sign up at <b>supabase.com</b> (the free plan is enough) → <b>New project</b>.</li>
        <li>Supabase → <b>SQL Editor → New query</b>: paste the whole file <code>supabase/schema.sql</code> from the ARISE repository → <b>Run</b>.</li>
        <li>GitHub → <b>Settings → Developer settings → OAuth Apps → New OAuth App</b>.<br>Homepage URL: ${urlRow(app)}Authorization callback URL: <code>https://&lt;project-ref&gt;.supabase.co/auth/v1/callback</code> (Supabase shows this exact link on its GitHub provider page). Then tap <b>Generate a new client secret</b>.</li>
        <li>Supabase → <b>Authentication → Sign In / Providers → GitHub</b>: turn it on, paste the <b>Client ID</b> and <b>Client Secret</b>, save.</li>
        <li>Supabase → <b>Authentication → URL Configuration</b>: set <b>Site URL</b> and add a <b>Redirect URL</b>, both: ${urlRow(app)}</li>
        <li>Supabase → <b>Project Settings → API Keys</b>: copy the <b>Project URL</b> and the <b>anon / publishable</b> key into <code>js/config.js</code> as <code>supabaseUrl</code> and <code>supabaseAnonKey</code>. Both are safe to publish. Never use the <b>service_role / secret</b> key.</li>
        <li>Bump <code>VERSION</code> in <code>sw.js</code>, commit and push, then open ARISE twice. The Friends tab now shows <b>Continue with GitHub</b>.</li>
      </ol>${where}
      <h3>If something goes wrong</h3>
      <table><tbody>
        <tr><td>Sign-in ends on a Supabase error page</td><td>The app address isn’t in Supabase <b>Redirect URLs</b>, or the GitHub callback URL is wrong.</td></tr>
        <tr><td>“No ARISE player with that GitHub username”</td><td>Your friend hasn’t signed in with GitHub yet. Send them your invite link.</td></tr>
        <tr><td>Sync error mentioning “row-level security”</td><td>Run <code>supabase/schema.sql</code> again.</td></tr>
      </tbody></table>`;
    }
    sysWin({ cls: 'manual guide', title, ok: 'Got it', html: `<div class="manual-body">${html}</div>` });
  }

  function manual() {
    const ex = ['soda', 'chips', 'burger', 'pizza', 'friedchk', 'donut', 'samosa', 'beer'].map(id => {
      const f = A.JUNK_BY_ID[id];
      return `<tr><td>${f.icon} ${f.name}</td><td>${f.kcal}</td><td>${f.u}</td><td>−${Math.round((f.kcal / 12) * (0.5 + f.u / 10))}</td></tr>`;
    }).join('');
    const actEx = [['running', 30, 'moderate'], ['football', 60, 'hard'], ['weights', 45, 'moderate'], ['walking', 30, 'light'], ['yoga', 30, 'moderate']].map(([id, m, i]) => {
      const a = A.ACT_BY_ID[id], ep = (a.met * m * A.INTENSITY_BY_ID[i].mult) / 10;
      return `<tr><td>${a.icon} ${a.name}</td><td>${m} min ${A.INTENSITY_BY_ID[i].name.toLowerCase()}</td><td>${ep.toFixed(1)}</td><td>+${Math.round(ep)}</td><td>+${Math.round(ep * 6)}</td></tr>`;
    }).join('');
    sysWin({
      cls: 'manual', title: 'System Manual', ok: 'Understood',
      html: `<div class="manual-body">
      <h3>1 · Training → Effort Points (EP)</h3>
      <p><b>EP = MET × minutes × intensity ÷ 10.</b> MET is the scientific energy cost of an activity (running 9, football 7, weights 5, yoga 3). Intensity: Light ×0.7, Moderate ×1.0, Hard ×1.3, Max ×1.6. Steps: 1,000 steps = 10 min of walking.</p>
      <p><b>Coins = EP × (1 + bonuses)</b> · <b>XP = EP × 6 × (1 + bonuses)</b>. Bonuses come from your streak (+1%/day, max +30%), class, END stat, gear and the Well Rested buff.</p>
      <table><thead><tr><th>Example</th><th>Session</th><th>EP</th><th>Coins</th><th>XP</th></tr></thead><tbody>${actEx}</tbody></table>
      <p class="muted">Overtraining protection: the first 80 EP each day count fully, the next 80 at 50%, beyond that 20%.</p>
      <h3>2 · Meals & junk food</h3>
      <p><b>Meals are healthy by default.</b> Each day has breakfast, lunch and dinner, and each one counts as a healthy meal unless you log junk for it. When you log junk, pick the meal it replaced (or Snack, which replaces none). At midnight every healthy meal pays +${A.MEAL_REWARD.coins} coins, +${A.MEAL_REWARD.xp} XP and +${A.MEAL_REWARD.vit} VIT, on days you opened the app. So you only ever log the junk, and each junk item also costs coins:</p>
      <p><b>Penalty = kcal ÷ 12 × (0.5 + unhealthiness ÷ 10) × portion.</b> Roughly: you pay back what it takes to burn it off, scaled up by how unhealthy it is. Every extra junk item on the same day costs +20% more (binge penalty, up to +100%). Junk also heals the Rift boss (1.5× the penalty), drains VIT and breaks the daily Vow. You can go into debt (−20% XP until you recover).</p>
      <table><thead><tr><th>Food</th><th>kcal</th><th>Unhealthy</th><th>Coins</th></tr></thead><tbody>${ex}</tbody></table>
      <h3>3 · Stats</h3>
      <p>Stats grow from what you actually do: STR (weights), AGI (sports), END (cardio), VIT (healthy meals, water, sleep), MND (yoga, meditation). Each level-up also gives 3 free points. Effects: STR → Rift damage, AGI → crit chance, END → bonus coins, VIT → junk-penalty resistance, MND → bonus XP.</p>
      <h3>4 · Class</h3>
      <p>The System picks your class from your training mix (STR / AGI / END / MND): one dominant stat → Warrior, Rogue, Ranger or Monk; two close stats → a hybrid (Duelist, Vanguard, Scout…); everything even → Adventurer. Classes evolve at Lv 20 and Lv 50 and give bonus coins for matching training.</p>
      <h3>5 · Streak, quests and penalties</h3>
      <p>A day counts for your streak with ${E.STREAK_MIN}+ active minutes. Daily Quests reset at midnight. In Hardcore mode a day with zero training costs 10 + 2 × level coins. Streak Freezes and the Hourglass artifact protect your streak.</p>
      <h3>6 · Rifts and ranks</h3>
      <p>A Rift boss spawns every Monday. Workouts deal damage = EP × 2 × (1 + STR/100) × (1 + weapon ATK/100). Clear it by Sunday for big rewards. Ranks E → D → C → B → A → S → SS need a level <i>and</i> a Rank Trial (streak, weekly minutes, junk-free days, Rifts). Higher ranks unlock better gear and more artifact slots.</p>
      <h3>7 · Levels</h3>
      <p>XP to the next level = 60 × level<sup>1.25</sup>. Max level 100.</p>
      <h3>8 · Body metrics and goals</h3>
      <p>Log weight, waist and resting heart rate from Log → Recover or Journal → Body. One check-in a week pays ${A.BODY_WEEKLY_REWARD} coins. Set a goal for any metric: reaching it pays ${A.METRICS.weight.goalReward} coins (weight) or ${A.METRICS.waist.goalReward} (waist, resting HR). Milestones on the way (2, 5 and 10 kg moved, half-way, a smaller waist, a calmer heart) grant titles. Body data never appears on friends’ screens.</p>
      <h3>9 · Google Health</h3>
      <p>If this copy has it set up, connect Google Health (Log → Train) to import today’s and yesterday’s steps and workouts from your phone, Fitbit or Pixel Watch. Workouts get their intensity from your average heart rate; steps outside workouts count as walking. Entries are marked “Google Health”. Step-by-step setup: Journal → Settings → Google Health → How to connect.</p>
      <h3>10 · GitHub and friends</h3>
      <p>Sign in with GitHub (Friends tab) to back up your progress, use several devices and add friends. Step-by-step setup: Journal → Settings → GitHub account → How to connect.</p>
      <h3>11 · Reminders</h3>
      <p>Turn them on in Journal → Settings: a streak warning if you haven’t trained by your chosen hour, a Daily Quest nudge, an alert when a friend passes you on the weekly leaderboard, and two repeating ones you can switch on and time yourself: drink water (every 30 min to 3 h until ${A.WATER_GOAL} glasses) and move (when nothing has been logged for that long), only between the hours you choose. Without a push server they work while ARISE is open; with one (set up by the app owner, see SETUP.md Part 3 in the repository) they arrive even when it is closed.</p></div>`,
    });
  }

  /* ================= onboarding ================= */
  function renderOnboarding() {
    const root = $('#ob-root');
    if (!root.firstChild) {
      root.innerHTML = `<div class="overlay ob"><div class="syswin" role="dialog" aria-modal="true" aria-labelledby="ob-t">
        <div class="sys-head">◈ SYSTEM</div>
        <h2 id="ob-t">Your training begins</h2>
        <p>The System will keep your record from today. Every workout makes you stronger, and every junk-food binge costs you.</p>
        <div id="ob-gh"></div>
        <form data-form="onboard" class="form">
          <label>Player name<input name="name" maxlength="24" required autocomplete="nickname"></label>
          <label>Body weight (kg)<input name="weight" type="number" min="25" max="250" step="0.5" value="70"><small>Only used to estimate calories burned. Stays on your device.</small></label>
          <label class="check"><input type="checkbox" name="hardcore" checked> Hardcore mode: idle days cost coins</label>
          <button class="btn primary block big" type="submit">Accept</button>
        </form></div></div>`;
    }
    renderObGh();
  }
  function renderObGh() {
    const el = $('#ob-gh');
    if (!el) return;
    if (!C.configured) { el.innerHTML = ''; return; }
    if (C.status === 'signedIn') {
      el.innerHTML = `<p class="good-t">✔ Linked with GitHub as @${esc(C.user.login)}${C.sync.state === 'syncing' ? ' · checking for a cloud save…' : '. No cloud save yet, so create your Player below.'}</p>`;
      const n = $('#ob-root input[name="name"]');
      if (n && !n.value) n.value = C.user.name || C.user.login;
    } else if (C.status === 'loading') el.innerHTML = '<p class="muted">Connecting…</p>';
    else el.innerHTML = `<button class="btn gh block" data-a="ghSignIn">${GH} Continue with GitHub</button>
      <p class="muted small center">Restores your progress if you’ve played before. Or start offline below.</p><div class="or"><span>or play offline</span></div>`;
  }

  /* ----- not switched on yet, and asking the owner ----- */
  // Shown when someone taps Connect before the owner has done the one-time setup.
  function notReady(kind) {
    const what = kind === 'google' ? 'Google Health' : 'GitHub sign-in';
    sysWin({ tag: 'not-ready', big: kind === 'google' ? '♥' : '◈', title: `${what} isn’t switched on yet`,
      html: `<p>The app owner turns it on once. Send them a quick request, then tap Connect again after they reply.</p>
        <button class="btn primary block" data-a="askOwner" data-id="setup-${kind}">📨 Ask the owner</button>
        <button class="btn ghost block" data-a="ownerGuide" data-id="${kind}">I’m the owner: setup steps</button>`,
      ok: 'Later', okCls: 'ghost' });
  }
  // Google only lets in accounts the owner has added as test users.
  function askGoogle() {
    sysWin({ tag: 'ask-google', big: '♥', title: 'Ask for Google access',
      html: `<p>Google only lets in accounts the owner has approved. Pick or type the Gmail you connect with, then send the request.</p>
        <input id="ask-gmail" class="ask-mail" type="email" inputmode="email" autocomplete="email" placeholder="you@gmail.com" aria-label="Your Gmail address">
        <button class="btn primary block" data-a="askOwner" data-id="google-access">📨 Send request</button>`,
      ok: 'Cancel', okCls: 'ghost' });
    setTimeout(() => { const i = $('#ask-gmail'); if (i) i.focus(); }, 80);
  }
  // Opens a ready-made message: by email when the owner set ownerEmail, otherwise the share menu.
  async function sendToOwner(subject, text) {
    const to = ((window.ARISE_CONFIG || {}).ownerEmail || '').trim();
    const mail = `mailto:${/^[^\s@?&]+@[^\s@?&]+$/.test(to) ? to : ''}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
    if (!to && navigator.share) {
      try { await navigator.share({ title: subject, text }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(text); } catch (e) {}
    location.href = mail;
    toast('Opening your mail app. The message is copied too.', 'good');
  }

  /* ================= actions ================= */
  const H = {};
  H.tab = el => {
    UI.tab = el.dataset.id;
    UI.sheet = null; renderSheet();
    render();
    window.scrollTo(0, 0);
    if (UI.tab === 'friends') C.maybeRefresh();
  };
  H.logTab = el => { UI.logTab = el.dataset.id; render(); };
  H.cat = el => { UI.cat = el.dataset.id; render(); };
  H.shopTab = el => { UI.shopTab = el.dataset.id; render(); };
  H.jTab = el => { UI.jTab = el.dataset.id; render(); window.scrollTo(0, 0); };
  H.fsort = el => { UI.friendSort = el.dataset.id; render(); };
  H.closeSheet = () => closeSheet();
  H.openAct = el => {
    const id = el.dataset.id, last = UI.lastAct[id] || {};
    UI.sheet = { type: 'act', actId: id, minutes: last.minutes || 30, inten: last.inten || 'moderate', steps: last.steps || 5000, customName: last.customName || '', customStat: last.customStat || 'STR' };
    renderSheet();
  };
  H.setInten = el => { UI.sheet.inten = el.dataset.id; renderSheet(); };
  H.setStat = el => { UI.sheet.customStat = el.dataset.id; renderSheet(); };
  H.setMin = el => { UI.sheet.minutes = +el.dataset.id; renderSheet(); };
  H.setSteps = el => { UI.sheet.steps = +el.dataset.id; renderSheet(); };
  H.setPortion = el => { UI.sheet.portion = el.dataset.id; renderSheet(); };
  H.confirmAct = () => {
    const sh = UI.sheet;
    const e = E.logActivity({ actId: sh.actId, minutes: sh.minutes, inten: sh.inten, steps: sh.steps, customName: sh.customName, customStat: sh.customStat });
    if (!e) { toast('Enter at least 100 steps', 'bad'); return; }
    UI.lastAct[sh.actId] = { minutes: sh.minutes, inten: sh.inten, steps: sh.steps, customName: sh.customName, customStat: sh.customStat };
    closeSheet();
    Sfx.play('log'); buzz(20);
    toast(`${e.icon} ${e.name}: +${e.coins} coins · +${e.xp} XP${e.dmg ? ` · ⚔ ${e.dmg}${e.crit ? ' CRIT!' : ''}` : ''}`, e.crit ? 'gold' : 'good');
  };
  H.openJunk = el => { UI.sheet = { type: 'junk', foodId: el.dataset.id, meal: E.mealNow(), portion: 'regular', customName: '', kcal: 300, u: 6 }; renderSheet(); };
  H.setMeal = el => { UI.sheet.meal = el.dataset.id; renderSheet(); };
  H.confirmJunk = () => {
    const sh = UI.sheet;
    const e = E.logJunk({ foodId: sh.foodId, meal: sh.meal, portion: sh.portion, customName: sh.customName, kcal: sh.kcal, u: sh.u });
    closeSheet();
    if (e) { Sfx.play('bad'); buzz([40, 30, 40]); toast(`${e.icon} ${e.name}${A.MEAL_BY_ID[e.meal] ? ` replaced ${A.MEAL_BY_ID[e.meal].name.toLowerCase()}` : ''}: −${e.penalty} coins${e.heal ? ` · boss healed ${e.heal}` : ''}`, 'bad'); }
  };
  H.water = el => { const r = E.rec(U.dayKey()); E.setWater((r.water || 0) + +el.dataset.id); if (+el.dataset.id > 0) Sfx.play('log'); };
  H.sleep = el => E.setSleep(el.dataset.id === 'clear' ? null : +el.dataset.id);
  H.claim = el => { if (E.claimQuest(el.dataset.id)) { Sfx.play('quest'); buzz(25); } };
  H.rankup = () => E.claimRank();
  H.alloc = el => { if (E.allocate(el.dataset.id)) Sfx.play('log'); };
  H.buy = el => {
    const r = E.buy(el.dataset.id);
    if (r.ok) {
      Sfx.play('buy'); buzz(30);
      const it = A.ITEMS[el.dataset.id] || A.AURAS.find(a => a.id === el.dataset.id);
      toast(`Purchased ${it.icon || '✦'} ${it.name}`, 'gold');
    } else toast(r.reason, 'bad');
  };
  H.equip = el => { E.equip(el.dataset.id); Sfx.play('buy'); };
  H.unequip = el => E.unequip(el.dataset.id);
  H.use = el => { if (E.useItem(el.dataset.id)) Sfx.play('quest'); };
  H.aura = el => E.setAura(el.dataset.id);
  H.title = el => E.updateProfile({ title: el.dataset.id || null });
  H.del = el => { if (confirm('Delete this entry? Its coins, XP and stat gains will be reversed.')) E.deleteEntry(el.dataset.id); };
  H.winOk = () => nextWin();
  H.drinkWin = () => {
    const w = (E.rec(U.dayKey()).water || 0) + 1;
    E.setWater(w); Sfx.play('log');
    toast(`💧 +1 glass: ${w} / ${A.WATER_GOAL}`, 'good');
    nextWin();
  };
  H.moveWin = () => { nextWin(); openLink('#train'); H.openAct({ dataset: { id: 'walking' } }); };
  H.manual = () => manual();
  H.export = () => {
    const blob = new Blob([E.exportJSON()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `arise-save-${U.dayKey()}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  H.import = () => $('#import-file').click();
  H.reset = () => {
    if (!confirm('Erase ALL progress on this device? This cannot be undone (export a backup first).')) return;
    if (prompt('Type RESET to confirm') !== 'RESET') return;
    E.reset();
    try { localStorage.removeItem('arise.sync.v1'); localStorage.removeItem('ascend.sync.v1'); } catch (e) {}
    UI.tab = 'status';
    render();
  };
  // cloud
  H.ghSignIn = async () => { if (!C.configured) return notReady('github'); const r = await C.signIn(); if (!r.ok) toast(r.msg, 'bad'); };
  H.askGoogle = () => askGoogle();
  H.ownerGuide = el => { nextWin(); connectGuide(el.dataset.id); };
  H.askOwner = el => {
    const id = el.dataset.id, app = appLinks().app, who = S().profile.name || 'an ARISE player';
    let subject, text;
    if (id === 'google-access') {
      const mail = (($('#ask-gmail') || {}).value || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { toast('Enter the Gmail address you use with Google', 'bad'); return; }
      subject = 'ARISE: please let me connect Google Health';
      text = `Hi! It's ${who}. Please add my Google account ${mail} as a test user for ARISE so I can connect Google Health.\n\nGoogle Cloud console → Google Auth Platform → Audience → Test users → Add users.\n\n${app}`;
    } else {
      const google = id === 'setup-google', what = google ? 'Google Health import' : 'GitHub sign-in and friends';
      subject = `ARISE: please switch on ${what}`;
      text = `Hi! It's ${who}. Can you switch on ${what} in ARISE? It needs your one-time setup: open ARISE → Journal → Settings → ${google ? 'Google Health' : 'GitHub account'} → How to connect → Part B.\n\n${app}`;
    }
    nextWin();
    sendToOwner(subject, text);
  };
  H.ghSignOut = async () => { if (confirm('Sign out of GitHub on this device? Your progress stays on this device.')) await C.signOut(); };
  H.syncNow = () => C.pushNow();
  H.resolve = el => {
    const pick = el.dataset.id;
    if (confirm(pick === 'cloud' ? 'Replace this device’s progress with the cloud save?' : 'Overwrite the cloud save with this device’s progress?')) C.resolveConflict(pick);
  };
  H.refreshF = () => C.refreshFriends();
  H.openFriend = el => { UI.sheet = { type: 'friend', id: el.dataset.id }; renderSheet(); };
  H.acceptF = async el => { const r = await C.accept(+el.dataset.id); if (!r.ok) toast(r.msg, 'bad'); else { toast('Friend added!', 'good'); Sfx.play('quest'); } };
  H.removeF = async el => {
    if (!confirm('Remove this friend or request?')) return;
    const r = await C.remove(+el.dataset.id);
    if (!r.ok) toast(r.msg, 'bad'); else closeSheet();
  };
  H.goBody = () => { UI.tab = 'journal'; UI.jTab = 'body'; UI.sheet = null; renderSheet(); render(); window.scrollTo(0, 0); };
  H.openBody = () => {
    const t = S().body.find(x => x.day === U.dayKey()) || {};
    UI.sheet = { type: 'body' };
    MKEYS.forEach(k => { UI.sheet[k] = t[k] != null ? t[k] : ''; });
    renderSheet();
  };
  H.bodyM = el => { UI.bodyM = el.dataset.id; render(); };
  H.bodyR = el => { UI.bodyRange = el.dataset.id; render(); };
  H.openGoal = el => { const m = el.dataset.id, g = S().goals[m]; UI.sheet = { type: 'goal', m, target: g && !g.done ? g.target : '' }; renderSheet(); };
  H.clearGoal = el => { if (confirm('Remove this goal?')) { E.clearGoal(el.dataset.id); closeSheet(); toast('Goal removed'); } };
  H.delBody = el => { if (confirm('Delete this check-in? Rewards already paid are kept.')) E.deleteBody(el.dataset.id); };
  H.ghConnect = () => (A.health.configured ? A.health.connect(false) : notReady('google'));
  H.ghSync = () => A.health.sync({ interactive: true });
  H.ghDisconnect = async () => { if (confirm('Disconnect Google Health? Entries already imported stay.')) { await A.health.disconnect(); toast('Google Health disconnected'); } };
  H.remOn = async el => {
    el.disabled = true;
    const r = await A.reminders.enable();
    if (!r.ok) { toast(r.msg, 'bad'); render(); } else toast('Reminders are on', 'good');
  };
  H.remOff = async () => { await A.reminders.disable(); toast('Reminders are off'); };
  H.remTest = async () => { if (!(await A.reminders.test())) toast('Could not show a notification. Check your browser settings.', 'bad'); };
  H.guide = el => connectGuide(el.dataset.id);
  H.copyText = async el => {
    const t = el.dataset.t;
    try { await navigator.clipboard.writeText(t); toast('Copied', 'good'); }
    catch (e) { prompt('Copy this:', t); }
  };
  H.copyInvite = async () => {
    const link = C.inviteLink();
    try { await navigator.clipboard.writeText(link); toast('Invite link copied', 'good'); }
    catch (e) { prompt('Copy your invite link:', link); }
  };

  const FORMS = {};
  FORMS.onboard = f => {
    const fd = new FormData(f);
    E.onboard({ name: fd.get('name'), weight: fd.get('weight'), hardcore: fd.get('hardcore') === 'on' });
    $('#ob-root').innerHTML = '';
    Sfx.play('level');
    sysWin({ title: `Welcome, ${S().profile.name}`, big: '✦', body: 'Daily Quests have been issued and a Rift has opened. Tap + to log your first activity. Train, eat clean, and ascend.' });
    if (C.status === 'signedIn') C.pushNow();
    render();
  };
  FORMS.settings = f => {
    const fd = new FormData(f);
    E.updateProfile({ name: fd.get('name'), weight: fd.get('weight'), hardcore: fd.get('hardcore') === 'on', sound: fd.get('sound') === 'on' });
    toast('Settings saved', 'good');
  };
  FORMS.body = f => {
    const fd = new FormData(f), vals = {};
    MKEYS.forEach(k => { vals[k] = String(fd.get(k) || '').trim().replace(',', '.'); });
    const r = E.logBody(vals);
    if (!r.ok) { toast(r.msg, 'bad'); return; }
    closeSheet(); Sfx.play('log'); toast('Body check-in saved', 'good');
  };
  FORMS.goal = f => {
    const m = UI.sheet.m, r = E.setGoal(m, String(new FormData(f).get('target') || '').trim().replace(',', '.'));
    if (!r.ok) { toast(r.msg, 'bad'); return; }
    closeSheet(); Sfx.play('quest'); toast(`${A.METRICS[m].name} goal set`, 'good');
  };
  FORMS.addFriend = async f => {
    const login = new FormData(f).get('login');
    UI.friendDraft = login;
    const btn = $('button[type="submit"]', f);
    if (btn) btn.disabled = true;
    const r = await C.sendRequest(login);
    UI.friendMsg = r;
    if (r.ok) { UI.friendDraft = ''; C.clearPendingAdd(); Sfx.play('quest'); }
    render();
  };

  /* ================= global listeners ================= */
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-a]');
    if (!el || el.disabled) return;
    const fn = H[el.dataset.a];
    if (!fn) return;
    e.preventDefault();
    fn(el, e);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (winOpen) nextWin();
      else if (UI.sheet) closeSheet();
    } else if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role="button"][data-a]')) {
      e.preventDefault();
      e.target.click();
    }
  });
  document.addEventListener('input', e => {
    const el = e.target.closest('[data-in]');
    if (!el || !UI.sheet) return;
    const k = el.dataset.in;
    UI.sheet[k] = 'raw' in el.dataset ? el.value : el.type === 'range' || el.type === 'number' ? +el.value : el.value;
    if (k === 'minutes') { const o = $('#durv'); if (o) o.textContent = el.value; }
    if (k === 'u') { const o = $('#uv'); if (o) o.textContent = el.value; }
    updatePreview();
  });
  document.addEventListener('change', e => {
    const el = e.target.closest('[data-rem]');
    if (!el) return;
    E.setReminders({ [el.dataset.rem]: el.type === 'checkbox' ? el.checked : +el.value });
    A.reminders.sync();
  });
  document.addEventListener('submit', e => {
    const f = e.target.closest('form[data-form]');
    if (!f) return;
    e.preventDefault();
    if (FORMS[f.dataset.form]) FORMS[f.dataset.form](f);
  });
  $('#import-file').addEventListener('change', async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      if (!confirm('Replace your current progress with this backup?')) return;
      E.importJSON(text);
      toast('Backup imported', 'good');
    } catch (err) { toast(err.message || 'Could not read that file', 'bad'); }
  });

  // tooltip (text only, never HTML)
  const tip = $('#tip');
  function placeTip(text, cx, top, bottom) {
    tip.textContent = text;
    tip.hidden = false;
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    let y = top - th - 8;
    if (y < 8) y = bottom + 8;
    tip.style.left = U.clamp(cx - tw / 2, 8, innerWidth - tw - 8) + 'px';
    tip.style.top = y + 'px';
  }
  function showTip(el) {
    const t = el.dataset.tip;
    if (!t) return;
    const r = el.getBoundingClientRect();
    placeTip(t, r.left + r.width / 2, r.top, r.bottom);
  }
  document.addEventListener('pointerover', e => { const el = e.target.closest('[data-tip]'); if (el) showTip(el); });
  document.addEventListener('pointerout', e => { const el = e.target.closest('[data-tip]'); if (el && !el.contains(e.relatedTarget)) tip.hidden = true; });
  document.addEventListener('focusin', e => { const el = e.target.closest('[data-tip]'); if (el) showTip(el); });
  document.addEventListener('focusout', () => { tip.hidden = true; });
  window.addEventListener('scroll', () => { tip.hidden = true; }, { passive: true });

  /* ================= engine & cloud events ================= */
  E.on(evt => {
    switch (evt.type) {
      case 'change': scheduleRender(); break;
      case 'toast': toast(evt.text, evt.tone); break;
      case 'levelup':
        Sfx.play('level'); buzz([30, 40, 80]);
        sysWin({ cls: 'levelup', bigHTML: `<div class="lv-big"><small>LEVEL</small>${evt.to}</div>`, title: evt.to - evt.from > 1 ? `Level up ×${evt.to - evt.from}!` : 'Level up!',
          body: `You reached level ${evt.to}. +${evt.points} stat points to allocate on the Status screen.` });
        break;
      case 'rankup':
        Sfx.play('rank'); buzz([50, 50, 120]);
        sysWin({ cls: 'rankup', bigHTML: `<div class="rank-big" style="--rc:${evt.rank.color}">${evt.rank.id}</div>`, title: `You are now ${evt.rank.id}-Rank`,
          body: `Reward: +${fmt(evt.rank.reward)} coins. Artifact slots: ${evt.rank.slots}. New gear is available in the Shop.` });
        break;
      case 'system': sysWin({ title: evt.title, body: evt.body, big: evt.big }); break;
      case 'achievement':
        toast(`🏆 ${evt.ach.name}${evt.ach.reward ? ` · +${evt.ach.reward} coins` : ''}${evt.ach.title ? ' · new title' : ''}`, 'gold');
        break;
      case 'report':
        sysWin({ title: 'Daily report', html: `<div class="report">${evt.report.map(r => `<h4>${esc(dayLabel(r.day))}</h4><ul>${r.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>`).join('')}</div>` });
        break;
    }
  });
  C.on(() => {
    updateChrome();
    if (!S().profile.onboarded) { renderObGh(); return; }
    if (UI.tab === 'friends' || (UI.tab === 'journal' && UI.jTab === 'settings')) scheduleRender();
    if (UI.sheet && UI.sheet.type === 'friend') renderSheet();
    if (C.conflict && UI.tab !== 'friends' && !UI.conflictShown) {
      UI.conflictShown = true;
      sysWin({ title: 'Two saves found', body: 'Your cloud backup and this device both have progress. Open the Friends tab to choose which one to keep.', ok: 'Choose now' });
      UI.tab = 'friends'; scheduleRender();
    }
  });

  /* ================= clock: midnight rollover ================= */
  let lastDay = U.dayKey();
  function tick() {
    const k = U.dayKey();
    if (k !== lastDay) { lastDay = k; E.settle(); A.reminders.schedule(); }
    const r = $('#reset-in');
    if (r) r.textContent = untilMidnight();
  }
  setInterval(tick, 30000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { tick(); updateChrome(); } });

  /* ================= boot ================= */
  const Rm = A.reminders;
  Rm.onInApp = m => {
    const plain = t => t.replace(/^\S+\s/, ''); // the window shows the emoji large instead
    if (m.tag === 'arise-friend') toast(m.title, 'gold');
    else if (m.tag === 'arise-water') sysWin({ tag: m.tag, big: '💧', title: plain(m.title), html: `<p>${esc(m.body)}</p><button class="btn primary block" data-a="drinkWin">💧 I drank a glass</button>`, ok: 'Later', okCls: 'ghost' });
    else if (m.tag === 'arise-move') sysWin({ tag: m.tag, big: '🚶', title: plain(m.title), html: `<p>${esc(m.body)}</p><button class="btn primary block" data-a="moveWin">Log a walk</button>`, ok: 'Later', okCls: 'ghost' });
    else sysWin({ tag: m.tag, title: m.title, body: m.body, big: '🔔' });
  };
  Rm.onChange = () => { if (UI.tab === 'journal' && UI.jTab === 'settings') scheduleRender(); };
  const Gh = A.health;
  Gh.onChange = () => { if ((UI.tab === 'log' && UI.logTab === 'train') || (UI.tab === 'journal' && UI.jTab === 'settings')) scheduleRender(); };
  Gh.onResult = (r, opts) => {
    if (r.denied) { askGoogle(); return; } // not on the owner's test-user list, or the user said no
    if (r.error) { toast(r.error, 'bad'); return; }
    const parts = [];
    if (r.steps > 0) parts.push(`${fmt(r.steps)} steps`);
    if (r.workouts) parts.push(`${r.workouts} workout${r.workouts === 1 ? '' : 's'}`);
    if (parts.length) { toast(`♥ Google Health: +${parts.join(', +')} · +${fmt(r.coins)} coins`, 'good'); Sfx.play('log'); }
    else if (opts.interactive) toast(opts.first ? 'Google Health connected. Nothing new to import yet.' : 'Google Health: already up to date', 'good');
  };
  // Reminder notifications link to the screen they are about.
  function openLink(hash) {
    const to = { '#recover': 'recover', '#train': 'train' }[hash];
    if (!to) return false;
    UI.tab = 'log'; UI.logTab = to; UI.sheet = null;
    renderSheet(); render(); window.scrollTo(0, 0);
    return true;
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', ev => { if (ev.data && ev.data.type === 'open') openLink(new URL(ev.data.url).hash); });
  E.boot();
  render();
  if (openLink(location.hash)) history.replaceState(null, '', location.pathname + location.search);
  if (!E.storageOk) toast('Storage is blocked in this browser: export backups often', 'bad');
  Gh.boot();
  C.init();
  Rm.sync();
})(window.ARISE);
