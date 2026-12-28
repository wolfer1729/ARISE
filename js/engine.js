/* ARISE — game engine: state, formulas, actions. No DOM access here. */
(function (A) {
  'use strict';

  const SAVE_KEY = 'arise.save.v1';
  const LEGACY_SAVE_KEY = 'ascend.save.v1'; // saves from before the app was renamed
  const MAX_LEVEL = 100;
  const STREAK_MIN = 20;          // active minutes needed for a day to count toward the streak
  const EP_BANDS = [[80, 1], [160, 0.5], [Infinity, 0.2]]; // daily diminishing returns on effort
  const XP_PER_EP = 6;

  /* ---------- utilities ---------- */
  const U = (A.util = {
    dayKey(d = new Date()) {
      const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), da = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${da}`;
    },
    parseDay(k) { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); },
    addDays(k, n) { const d = U.parseDay(k); d.setDate(d.getDate() + n); return U.dayKey(d); },
    daysBetween(a, b) { return Math.round((U.parseDay(b) - U.parseDay(a)) / 864e5); },
    weekKey(d = new Date()) {
      const x = typeof d === 'string' ? U.parseDay(d) : new Date(d.getFullYear(), d.getMonth(), d.getDate());
      x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); // back to Monday
      return U.dayKey(x);
    },
    uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); },
    clamp(v, a, b) { return Math.max(a, Math.min(b, v)); },
    hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; },
    esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },
    fmt(n) { return Math.round(n).toLocaleString('en-US'); },
    signed(n) { n = Math.round(n); return (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toLocaleString('en-US'); },
    pct(f) { return Math.round(f * 100) + '%'; },
  });

  const E = (A.engine = {});
  let S = null;
  const listeners = [];
  E.on = fn => listeners.push(fn);
  function emit(evt) { listeners.forEach(fn => { try { fn(evt); } catch (e) { console.error(e); } }); }

  /* ---------- state ---------- */
  function fresh() {
    return {
      v: 1,
      createdAt: Date.now(),
      profile: { name: '', weight: 70, hardcore: true, sound: true, aura: 'azure', title: null, epithet: '', onboarded: false, reminders: Object.assign({}, A.REMINDER_DEFAULTS) },
      coins: 0,
      xp: 0,
      rankIdx: 0,
      statXP: { STR: 0, AGI: 0, END: 0, VIT: 0, MND: 0 },
      owned: {},
      equip: { weapon: null, artifacts: [] },
      bag: {},
      effects: { elixir: 0, cheat: 0 },
      auras: { azure: true },
      log: [],
      days: {},
      lastSettled: null,
      movedAt: 0, // when movement was last logged: resets the move reminder
      bestStreak: 0,
      shieldWeek: null,
      rift: null,
      riftsCleared: 0,
      ach: {},
      stats: { totalMinutes: 0, activities: 0, maxHit: 0, longest: 0, cats: {}, early: false, night: false },
      body: [],        // [{ day, ts, weight?, waist?, rhr? }] one entry per day
      goals: {},       // { weight|waist|rhr: { target, start, startDay, done, doneDay } }
      bodyWeeks: {},   // weekKey -> true once the weekly check-in reward is paid
      health: { linked: false, lastSync: 0, done: {}, clientId: '' }, // Google Health import: done = imported workout id -> day; clientId = the player's own Google OAuth client
    };
  }
  // Old saves: stat points used to be handed out by hand. Stats now come only from training, so drop
  // the manual points and give back the coins for any unused Tome of Rebirth (it refunded those points).
  function upgrade(s) {
    delete s.alloc;
    const tomes = s.bag && s.bag.c_reset;
    if (tomes > 0) {
      const coins = tomes * 300;
      s.coins += coins;
      s.log.push({ id: U.uid(), t: 'sys', kind: 'refund', ts: Date.now(), day: U.dayKey(), coins, xp: 0,
        text: `Stats grow on their own now. ${tomes > 1 ? `${tomes} Tomes` : 'Tome'} of Rebirth refunded` });
    }
    if (s.bag) delete s.bag.c_reset;
    return s;
  }
  function fill(target, def) {
    for (const k in def) {
      if (target[k] === undefined || target[k] === null && def[k] !== null) target[k] = def[k];
      else if (def[k] && typeof def[k] === 'object' && !Array.isArray(def[k]) && typeof target[k] === 'object') fill(target[k], def[k]);
    }
    return target;
  }

  // Fingerprint of the state without its timestamp, so updatedAt only moves on real changes
  // (cloud sync compares updatedAt between devices).
  let lastBody = '';
  const bodyOf = s => JSON.stringify(Object.assign({}, s, { updatedAt: 0 }));

  E.load = function () {
    E.storageOk = true;
    try {
      const raw = localStorage.getItem(SAVE_KEY) || localStorage.getItem(LEGACY_SAVE_KEY);
      S = raw ? upgrade(fill(JSON.parse(raw), fresh())) : fresh();
    } catch (e) {
      S = fresh();
      E.storageOk = false;
    }
    E.state = S;
    lastBody = bodyOf(S);
    reindex();
    lastTrained = trainedAll();
    titleQuiet = true;
  };
  E.save = function () {
    const body = bodyOf(S);
    if (body === lastBody) return;
    lastBody = body;
    S.updatedAt = Date.now();
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); E.storageOk = true; }
    catch (e) { E.storageOk = false; }
    emit({ type: 'saved' });
  };
  // Swap in a whole save (cloud restore). Keeps its updatedAt and does not trigger a push.
  E.replaceState = function (obj) {
    if (!obj || obj.v !== 1 || !Array.isArray(obj.log)) throw new Error('Not an ARISE save');
    S = upgrade(fill(JSON.parse(JSON.stringify(obj)), fresh()));
    E.state = S;
    reindex();
    lastBody = bodyOf(S);
    lastTrained = trainedAll();
    titleQuiet = true;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { E.storageOk = false; }
    E.settle();
    emit({ type: 'change' });
  };

  /* ---------- daily index (derived from the log) ---------- */
  let idx = {};
  function blankDay() {
    return { min: 0, raw: 0, ep: 0, kcal: 0, xp: 0, coins: 0, junk: 0, junkPenalty: 0, healthy: 0, healthyCoins: 0, steps: 0, hard: 0, acts: 0, entries: 0,
      meal: { breakfast: 0, lunch: 0, dinner: 0 }, cat: { strength: 0, cardio: 0, sports: 0, mind: 0, life: 0 } };
  }
  function addToIndex(e) {
    const d = idx[e.day] || (idx[e.day] = blankDay());
    if (e.t === 'act') {
      d.min += e.min; d.raw += e.raw; d.ep += e.ep; d.kcal += e.kcal; d.xp += e.xp; d.coins += e.coins;
      d.cat[e.cat] = (d.cat[e.cat] || 0) + e.min; d.acts++; d.entries++;
      if (e.steps) d.steps += e.steps;
      else if (e.actId === 'walking' || e.actId === 'hiking') d.steps += Math.round(e.min * 100);
      if ((e.inten === 'hard' || e.inten === 'max') && e.min >= 20) d.hard++;
    } else if (e.t === 'junk') {
      d.junk++; d.junkPenalty += e.penalty; d.coins -= e.penalty; d.entries++;
      if (e.meal in d.meal) d.meal[e.meal]++; // older entries have no meal and count as snacks
    } else if (e.t === 'food') { // healthy food logged by older versions
      d.healthy++; d.healthyCoins += e.coins; d.coins += e.coins; d.xp += e.xp || 0; d.entries++;
    } else if (e.t === 'sys') {
      d.coins += e.coins || 0; d.xp += e.xp || 0;
    }
  }
  function reindex() { idx = {}; S.log.forEach(addToIndex); }
  E.day = k => idx[k] || blankDay();
  E.rec = k => S.days[k] || (S.days[k] = { water: 0, sleep: null, claimed: {} });
  E.checkedIn = k => E.day(k).entries > 0 || (S.days[k] && (S.days[k].water > 0 || S.days[k].sleep != null));

  /* ---------- meals: three a day, healthy unless junk replaces one ---------- */
  E.mealNow = function (date = new Date()) {
    const h = date.getHours();
    return h < 4 ? 'snack' : h < 11 ? 'breakfast' : h < 16 ? 'lunch' : 'dinner';
  };
  E.meals = function (k = U.dayKey()) {
    const d = E.day(k), today = U.dayKey(), h = new Date().getHours();
    const now = k === today ? E.mealNow() : null;
    return A.MEALS.map(m => ({ ...m, junk: d.meal[m.id], healthy: d.meal[m.id] === 0, past: k < today || h >= m.end, now: now === m.id }));
  };
  // healthy meals that are over: all of a past day's, today's only once their hour has gone
  E.healthyMeals = k => E.meals(k).filter(m => m.healthy && m.past).length;

  /* ---------- levels ---------- */
  E.xpToNext = L => Math.round(60 * Math.pow(L, 1.25));
  E.levelInfo = function (xp = S.xp) {
    let L = 1, rem = xp;
    while (L < MAX_LEVEL && rem >= E.xpToNext(L)) { rem -= E.xpToNext(L); L++; }
    return { level: L, into: rem, need: L >= MAX_LEVEL ? 0 : E.xpToNext(L), max: L >= MAX_LEVEL };
  };
  E.level = () => E.levelInfo().level;

  /* ---------- gear & stats ---------- */
  E.rank = () => A.RANKS[S.rankIdx];
  E.slots = () => E.rank().slots;
  E.bonuses = function () {
    const b = { xp: 0, coin: 0, crit: 0, rift: 0, junk: 0, streakCap: 0, atk: 0, shield: false, noPenalty: false,
      coinCat: {}, xpCat: {}, stats: { STR: 0, AGI: 0, END: 0, VIT: 0, MND: 0 } };
    const gear = [S.equip.weapon, ...S.equip.artifacts].filter(Boolean).map(id => A.ITEMS[id]).filter(Boolean);
    for (const it of gear) {
      if (it.atk) b.atk += it.atk;
      const p = it.perks || {};
      ['xp', 'coin', 'crit', 'rift', 'junk', 'streakCap'].forEach(k => { if (p[k]) b[k] += p[k]; });
      if (p.shield) b.shield = true;
      if (p.noPenalty) b.noPenalty = true;
      for (const c in p.coinCat || {}) b.coinCat[c] = (b.coinCat[c] || 0) + p.coinCat[c];
      for (const c in p.xpCat || {}) b.xpCat[c] = (b.xpCat[c] || 0) + p.xpCat[c];
      for (const s in p.stats || {}) b.stats[s] += p.stats[s];
    }
    return b;
  };
  // Stats come only from training: every activity adds stat XP (split by the activity's stat weights),
  // healthy meals, water and the no-junk vow add VIT, junk takes VIT away. Square root, so early points come fast.
  const STAT_K = 2.5;
  E.trainedStat = (s, add = 0) => Math.floor(STAT_K * Math.sqrt(Math.max(0, S.statXP[s] + add)));
  // Stat XP still needed for the next point.
  E.statToNext = s => { const n = E.trainedStat(s) + 1; return Math.max(0.01, (n / STAT_K) ** 2 - S.statXP[s]); };
  const trainedAll = () => { const o = {}; A.STATS.forEach(s => (o[s] = E.trainedStat(s))); return o; };
  let lastTrained = null;
  // Tell the UI when a stat moved (after logging, deleting, a daily payout…).
  function noteStats() {
    const now = trainedAll(), was = lastTrained, diff = {};
    lastTrained = now;
    if (!was) return;
    A.STATS.forEach(s => { if (now[s] !== was[s]) diff[s] = now[s] - was[s]; });
    if (Object.keys(diff).length) emit({ type: 'stats', diff });
  }
  E.derived = function () {
    const b = E.bonuses();
    const st = {};
    A.STATS.forEach(s => (st[s] = 5 + E.trainedStat(s) + b.stats[s]));
    const d = {
      b, stats: st, atk: b.atk,
      strDmg: st.STR / 100,
      crit: Math.min(0.5, 0.05 + st.AGI / 500 + b.crit),
      endCoin: Math.min(0.25, st.END / 1000),
      junkResist: Math.min(0.6, Math.min(0.3, st.VIT / 600) + b.junk),
      mndXP: Math.min(0.25, st.MND / 1000),
    };
    d.power = A.STATS.reduce((a, s) => a + st[s], 0) + b.atk * 2;
    return d;
  };

  /* ---------- class ---------- */
  const CORE = ['STR', 'AGI', 'END', 'MND'];
  E.classInfo = function () {
    const L = E.level();
    const tier = L >= A.CLASS_TIER_LEVELS[2] ? 2 : L >= A.CLASS_TIER_LEVELS[1] ? 1 : 0;
    const total = CORE.reduce((a, k) => a + S.statXP[k], 0);
    const shares = {};
    CORE.forEach(k => (shares[k] = total > 0 ? S.statXP[k] / total : 0));
    let key = 'novice';
    if (total >= 60) {
      const sorted = CORE.map(k => ({ k, s: shares[k] })).sort((x, y) => y.s - x.s);
      const [a, b] = sorted, last = sorted[3];
      if (a.s < 0.34 && a.s - last.s < 0.16) key = 'balanced';
      else if (b.s >= 0.28 && a.s - b.s < 0.12) key = [a.k, b.k].sort((x, y) => CORE.indexOf(x) - CORE.indexOf(y)).join('+');
      else key = a.k;
    }
    const def = A.CLASSES[key];
    const perk = key === 'novice' ? 0 : key === 'balanced' ? [0.03, 0.06, 0.09][tier] : [0.05, 0.10, 0.15][tier];
    return { key, tier, name: def.names[tier], icon: def.icon, desc: def.desc, stats: def.stats, perk, shares, total,
      nextTierLevel: tier < 2 ? A.CLASS_TIER_LEVELS[tier + 1] : null, nextName: tier < 2 ? def.names[tier + 1] : null };
  };
  function primaryStat(stats) { return Object.keys(stats).sort((a, b) => stats[b] - stats[a])[0]; }

  /* ---------- streak ---------- */
  function activeDay(k) { return E.day(k).min >= STREAK_MIN || !!(S.days[k] && S.days[k].protected); }
  function streakEndingAt(k) { let n = 0, g = 0; while (activeDay(k) && g++ < 5000) { n++; k = U.addDays(k, -1); } return n; }
  E.streak = function () {
    const t = U.dayKey();
    return activeDay(t) ? streakEndingAt(t) : streakEndingAt(U.addDays(t, -1));
  };
  E.todayCounts = () => activeDay(U.dayKey());
  E.streakBonus = function () { return Math.min(E.streak() * 0.01, 0.30 + E.bonuses().streakCap); };
  E.STREAK_MIN = STREAK_MIN;
  E.isRested = k => { const r = S.days[k]; return !!(r && r.sleep != null && r.sleep >= 7 && r.sleep <= 9.5); };
  E.cleanRun = function () { // consecutive finished days with no junk (and a check-in)
    let k = U.addDays(U.dayKey(), -1), n = 0, g = 0;
    while (g++ < 3650 && E.checkedIn(k) && E.day(k).junk === 0) { n++; k = U.addDays(k, -1); }
    return n;
  };

  /* ---------- core formulas ---------- */
  function diminish(before, raw) {
    let ep = 0, x = before, r = raw;
    for (const [cap, f] of EP_BANDS) {
      if (r <= 0) break;
      const take = Math.min(Math.max(0, cap - x), r);
      ep += take * f; x += take; r -= take;
    }
    return ep;
  }

  function resolveActivity(p) {
    const base = A.ACT_BY_ID[p.actId];
    if (!base) return null;
    if (base.kind === 'custom') {
      const stat = CORE.includes(p.customStat) ? p.customStat : 'STR';
      const catByStat = { STR: 'strength', AGI: 'sports', END: 'cardio', MND: 'mind' };
      return Object.assign({}, base, { name: (p.customName || '').trim().slice(0, 40) || 'Custom Activity', stats: { [stat]: 1 }, cat: catByStat[stat] });
    }
    return base;
  }

  // Pure calculation. Used for the live preview and for the real log.
  E.calcActivity = function (p) {
    const def = resolveActivity(p);
    if (!def) return null;
    let min, imult, steps = 0, inten = p.inten || 'moderate';
    if (def.kind === 'steps') {
      steps = U.clamp(Math.round(+p.steps || 0), 0, 60000);
      min = steps / 100; imult = 1; inten = 'moderate';
    } else {
      min = U.clamp(Math.round(+p.minutes || 0), 1, 300);
      imult = (A.INTENSITY_BY_ID[inten] || A.INTENSITY_BY_ID.moderate).mult;
    }
    const today = p.day || U.dayKey(); // imports can land on yesterday
    const raw = (def.met * min * imult) / 10;
    const ep = diminish(Math.max(0, E.day(today).raw - (p.minusRaw || 0)), raw); // minusRaw: the entry being edited
    const d = E.derived(), b = d.b, cls = E.classInfo();
    const classBonus = cls.key === 'balanced' ? cls.perk : cls.stats.includes(primaryStat(def.stats)) ? cls.perk : 0;
    const streakB = E.streakBonus();
    const coinMult = 1 + b.coin + (b.coinCat[def.cat] || 0) + d.endCoin + classBonus + streakB;
    const rested = E.isRested(today) ? 0.10 : 0;
    const elixir = p.keepElixir != null ? !!p.keepElixir : S.effects.elixir > 0 && !p.noElixir; // an edit keeps the original's
    const debt = S.coins < 0;
    const xpMult = (1 + b.xp + (b.xpCat[def.cat] || 0) + d.mndXP + rested) * (debt ? 0.8 : 1) * (elixir ? 2 : 1);
    const riftOpen = S.rift && !S.rift.cleared && U.weekKey(today) === S.rift.week; // last week's workout can't hit this week's Rift
    const dmgBase = riftOpen ? Math.max(1, ep * 2 * (1 + d.strDmg) * (1 + d.atk / 100) * (1 + b.rift)) : 0;
    const gains = {};
    for (const s in def.stats) gains[s] = +(ep * def.stats[s]).toFixed(2);
    return {
      def, min, steps, inten, imult, raw, ep,
      reduced: ep < raw - 0.01,
      coins: Math.round(ep * coinMult), coinMult,
      xp: Math.round(ep * XP_PER_EP * xpMult), xpMult, elixir, debt, rested,
      kcal: Math.round(def.met * imult * (S.profile.weight || 70) * (min / 60)),
      dmg: Math.round(dmgBase), crit: d.crit, gains,
      breakdown: { streak: streakB, cls: classBonus, end: d.endCoin, gear: b.coin + (b.coinCat[def.cat] || 0), mnd: d.mndXP, gearXP: b.xp + (b.xpCat[def.cat] || 0) },
    };
  };

  E.calcJunk = function (p) {
    let def;
    if (p.foodId === 'custom') {
      def = { id: 'custom', name: (p.customName || '').trim().slice(0, 40) || 'Junk food', icon: '🍽️',
        kcal: U.clamp(Math.round(+p.kcal || 0), 10, 3000), u: U.clamp(Math.round(+p.u || 5), 1, 10) };
    } else def = A.JUNK_BY_ID[p.foodId];
    if (!def) return null;
    const portion = A.PORTION_BY_ID[p.portion] || A.PORTION_BY_ID.regular;
    const d = E.derived();
    const count = E.day(U.dayKey()).junk;
    const binge = Math.min(1, count * 0.2);
    const cheat = S.effects.cheat > 0;
    const base = (def.kcal / 12) * (0.5 + def.u / 10) * portion.mult * (1 + binge);
    const penalty = Math.max(1, Math.round(base * (1 - d.junkResist) * (cheat ? 0.5 : 1)));
    const riftOpen = S.rift && !S.rift.cleared;
    return { def, portion, penalty, binge, cheat, resist: d.junkResist, kcal: Math.round(def.kcal * portion.mult),
      heal: riftOpen ? Math.round(penalty * 1.5) : 0, vitLoss: +(penalty * 0.3).toFixed(2) };
  };

  /* ---------- XP / coins ---------- */
  let levelFloor = 0; // during an edit: the level before it, so undoing and redoing an entry doesn't announce a level-up again
  function gainXP(x) {
    if (!x) return;
    const before = Math.max(E.level(), levelFloor);
    S.xp = Math.max(0, S.xp + x);
    const after = E.level();
    if (after > before) {
      emit({ type: 'levelup', from: before, to: after });
      const next = A.RANKS[S.rankIdx + 1];
      if (next && before < next.level && after >= next.level)
        emit({ type: 'system', title: 'Rank Trial unlocked', body: `You have reached the level required for ${next.id}-Rank. Complete the Rank Trial on the Quests screen to ascend.` });
      const cls = E.classInfo();
      if (A.CLASS_TIER_LEVELS.some(t => t > 1 && before < t && after >= t))
        emit({ type: 'system', title: 'Class evolution', body: `Your class has evolved into ${cls.name}. Class bonus is now +${Math.round(cls.perk * 100)}% coins.` });
    }
  }
  function sysLog(kind, text, coins = 0, xp = 0, day = U.dayKey()) {
    const e = { id: U.uid(), t: 'sys', kind, ts: Date.now(), day, text, coins: Math.round(coins), xp: Math.round(xp) };
    S.log.push(e); addToIndex(e);
    S.coins += e.coins; gainXP(e.xp);
    return e;
  }

  /* ---------- rifts ---------- */
  E.ensureRift = function () {
    const wk = U.weekKey(new Date());
    if (S.rift && S.rift.week === wk) return;
    if (S.rift && !S.rift.cleared) {
      const boss = A.BOSS_BY_ID[S.rift.boss];
      sysLog('collapse', `The Rift collapsed. ${boss ? boss.name : 'The boss'} escaped.`, 0, 0, U.addDays(wk, -1));
    }
    const n = A.BOSSES.length;
    const wIdx = Math.round(U.parseDay(wk).getTime() / (7 * 864e5));
    const boss = A.BOSSES[((wIdx % n) + n) % n];
    const hp = Math.round(180 * Math.pow(1 + E.level() / 8, 1.25));
    S.rift = { week: wk, boss: boss.id, hp, max: hp, cleared: false, hits: 0, dealt: 0 };
  };
  E.riftReward = () => { const L = E.level(); return { coins: 80 + 15 * L, xp: 100 + 20 * L }; };
  function damageRift(dmg) {
    if (!S.rift || S.rift.cleared || dmg <= 0) return;
    S.rift.hp = Math.max(0, S.rift.hp - dmg);
    S.rift.hits++; S.rift.dealt += dmg;
    if (S.rift.hp === 0) clearRift();
  }
  function clearRift() {
    S.rift.cleared = true; S.rift.clearedAt = Date.now();
    S.riftsCleared++;
    const boss = A.BOSS_BY_ID[S.rift.boss];
    const r = E.riftReward();
    sysLog('rift', `Defeated ${boss.name}. Rift cleared.`, r.coins, r.xp);
    let drop = null;
    if (Math.random() < 0.35) {
      drop = ['c_elixir', 'c_freeze', 'c_cheat', 'c_bomb'][Math.floor(Math.random() * 4)];
      S.bag[drop] = (S.bag[drop] || 0) + 1;
    }
    emit({ type: 'system', title: 'Rift cleared', big: boss.icon,
      body: `${boss.name} has fallen. Reward: +${U.fmt(r.coins)} coins, +${U.fmt(r.xp)} XP.` + (drop ? ` Loot dropped: ${A.ITEMS[drop].icon} ${A.ITEMS[drop].name}.` : '') });
  }

  /* ---------- actions ---------- */
  function postAction() {
    S.bestStreak = Math.max(S.bestStreak, E.streak());
    checkAchievements();
    noteStats();
    noteTitle();
    E.save();
    emit({ type: 'change' });
  }

  E.logActivity = function (p) {
    E.ensureRift();
    const c = E.calcActivity(p);
    if (!c || (c.def.kind === 'steps' && c.steps < 100)) return null;
    const today = p.day || U.dayKey(), ts = p.ts || Date.now();
    let dmg = S.rift && U.weekKey(today) === S.rift.week ? c.dmg : 0, crit = false; // no damage to this week's Rift from last week's workout
    if (dmg > 0 && (p.crit != null ? p.crit : Math.random() < c.crit)) { dmg *= 2; crit = true; } // an edit keeps its crit: no re-rolling
    if (c.elixir && p.keepElixir == null) S.effects.elixir--;
    for (const s in c.gains) S.statXP[s] += c.gains[s];
    const e = {
      id: U.uid(), t: 'act', ts, day: today, src: p.src || undefined, extId: p.extId || undefined, actId: c.def.id, name: c.def.name, icon: c.def.icon, cat: c.def.cat,
      min: +c.min.toFixed(1), steps: c.steps || undefined, inten: c.inten, raw: +c.raw.toFixed(2), ep: +c.ep.toFixed(2),
      xp: c.xp, coins: c.coins, kcal: c.kcal, gains: c.gains, dmg, crit, riftWeek: S.rift && S.rift.week, elixir: c.elixir,
    };
    const wasActive = E.todayCounts();
    S.log.push(e); addToIndex(e);
    // a step sync that grew means you moved just now; anything else ended when it was logged or when the workout finished
    const moved = p.src === 'gh-steps' ? (today === U.dayKey() ? Date.now() : 0) : Math.min(Date.now(), ts + e.min * 60e3);
    S.movedAt = Math.max(S.movedAt || 0, moved);
    S.coins += e.coins;
    const st = S.stats;
    st.totalMinutes += e.min; st.activities++; st.maxHit = Math.max(st.maxHit, dmg); st.longest = Math.max(st.longest, e.min);
    st.cats[e.cat] = true;
    const h = new Date(ts).getHours();
    if (h < 7 && h >= 3) st.early = true;
    if (h >= 22) st.night = true;
    gainXP(e.xp);
    damageRift(dmg);
    if (!wasActive && E.todayCounts() && !p.quiet) emit({ type: 'toast', tone: 'good', text: `🔥 Streak secured: ${E.streak()} day${E.streak() === 1 ? '' : 's'}` });
    if (today !== U.dayKey()) fixPenalty(today);
    postAction();
    return e;
  };

  E.logJunk = function (p) {
    E.ensureRift();
    const c = E.calcJunk(p);
    if (!c) return null;
    const today = U.dayKey();
    const firstToday = E.day(today).junk === 0;
    if (c.cheat) S.effects.cheat--;
    const meal = A.MEAL_BY_ID[p.meal] ? p.meal : 'snack';
    const e = { id: U.uid(), t: 'junk', ts: Date.now(), day: today, meal, foodId: c.def.id, name: c.def.name, icon: c.def.icon,
      portion: c.portion.id, kcal: c.kcal, u: c.def.u, penalty: c.penalty, heal: c.heal, vitLoss: c.vitLoss, binge: c.binge, cheat: c.cheat, riftWeek: S.rift && S.rift.week };
    S.log.push(e); addToIndex(e);
    S.coins -= c.penalty;
    S.statXP.VIT = Math.max(0, S.statXP.VIT - c.vitLoss);
    if (c.heal && S.rift && !S.rift.cleared) S.rift.hp = Math.min(S.rift.max, S.rift.hp + c.heal);
    if (firstToday) emit({ type: 'toast', tone: 'bad', text: 'Vow of Discipline broken for today' });
    postAction();
    return e;
  };

  E.setWater = function (n) {
    const r = E.rec(U.dayKey()), w = U.clamp(Math.round(n), 0, 30);
    if (w > (r.water || 0)) r.waterAt = Date.now(); // the water reminder counts from the last glass
    r.water = w;
    postAction();
  };
  E.movedAt = () => S.movedAt || 0;
  E.setSleep = function (h) {
    const r = E.rec(U.dayKey());
    r.sleep = h == null ? null : U.clamp(Math.round(h * 2) / 2, 0, 16);
    postAction();
  };

  /* ---------- earlier days: activities can be added, edited and deleted for the last EDIT_DAYS days ---------- */
  const EDIT_DAYS = 7;
  E.EDIT_DAYS = EDIT_DAYS;
  E.editableDay = k => !!k && k <= U.dayKey() && k >= U.addDays(U.dayKey(), -(EDIT_DAYS - 1));
  // Junk and meals stay today-only: earlier days' meals and vow were already settled at midnight.
  E.canDelete = e => !!e && ((e.t === 'act' && e.src !== 'gh-steps' && E.editableDay(e.day)) || ((e.t === 'junk' || e.t === 'food') && e.day === U.dayKey()));
  E.canEdit = e => !!e && e.t === 'act' && !e.src && E.editableDay(e.day); // imports come from Google Health: delete only
  E.deleteEntry = function (id) {
    const e = S.log.find(x => x.id === id);
    if (!E.canDelete(e)) return false; // synced step totals are managed by the import
    removeEntry(e);
    if (e.day !== U.dayKey()) fixPenalty(e.day);
    postAction();
    return true;
  };
  // Change an activity: undo it, then log it again with the new details (same day unless p.day moves it).
  E.editActivity = function (id, p) {
    const e = S.log.find(x => x.id === id);
    const day = (p && p.day) || (e && e.day);
    if (!E.canEdit(e) || !E.editableDay(day)) return null;
    const q = Object.assign({}, p, { day, ts: p.ts || e.ts, keepElixir: !!e.elixir, crit: !!e.crit, quiet: true });
    const c = E.calcActivity(Object.assign({}, q, { minusRaw: day === e.day ? e.raw : 0 }));
    if (!c || (c.def.kind === 'steps' && c.steps < 100)) return null;
    levelFloor = E.level();
    try {
      removeEntry(e);
      const ne = E.logActivity(q);
      if (e.day !== day && e.day !== U.dayKey()) { fixPenalty(e.day); postAction(); }
      return ne;
    } finally { levelFloor = 0; }
  };
  // An earlier, already-settled day gained (or lost) all its training: give back (or charge again) its idle-day penalty.
  function fixPenalty(k) {
    const r = S.days[k];
    if (!r || !r.settled) return;
    const pen = S.log.find(x => x.t === 'sys' && x.kind === 'penalty' && x.day === k);
    const label = U.parseDay(k).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    if (pen && E.day(k).min > 0) {
      S.coins -= pen.coins; // stored as a negative amount
      S.log.splice(S.log.indexOf(pen), 1);
      reindex();
      r.penaltyBack = -pen.coins;
      emit({ type: 'toast', tone: 'good', text: `↩ ${label}: idle-day penalty refunded, +${-pen.coins} coins` });
    } else if (!pen && r.penaltyBack && E.day(k).min === 0) {
      sysLog('penalty', 'Penalty: no training logged', -r.penaltyBack, 0, k);
      emit({ type: 'toast', tone: 'bad', text: `${label} has no training again: idle-day penalty −${r.penaltyBack} coins` });
      delete r.penaltyBack;
    }
  }
  function removeEntry(e) {
    const i = S.log.indexOf(e);
    if (i < 0) return;
    const riftLive = S.rift && !S.rift.cleared && e.riftWeek === S.rift.week;
    if (e.t === 'act') {
      S.coins -= e.coins; S.xp = Math.max(0, S.xp - e.xp);
      for (const s in e.gains || {}) S.statXP[s] = Math.max(0, S.statXP[s] - e.gains[s]);
      if (riftLive) { S.rift.hp = Math.min(S.rift.max, S.rift.hp + (e.dmg || 0)); S.rift.dealt = Math.max(0, S.rift.dealt - (e.dmg || 0)); }
      S.stats.totalMinutes = Math.max(0, S.stats.totalMinutes - e.min);
      S.stats.activities = Math.max(0, S.stats.activities - 1);
    } else if (e.t === 'junk') {
      S.coins += e.penalty; S.statXP.VIT += e.vitLoss || 0;
      if (riftLive && e.heal) S.rift.hp = Math.max(1, S.rift.hp - e.heal);
    } else if (e.t === 'food') {
      S.coins -= e.coins; S.xp = Math.max(0, S.xp - (e.xp || 0)); S.statXP.VIT = Math.max(0, S.statXP.VIT - (e.vit || 0));
    }
    S.log.splice(i, 1);
    reindex();
  }

  /* ---------- imports (Google Health) ---------- */
  const importDays = () => [U.addDays(U.dayKey(), -1), U.dayKey()];
  // A workout from the user's health account. Each one is imported once, even if later deleted here.
  E.importActivity = function (p) {
    const H = S.health;
    if (!p.extId || H.done[p.extId] || !importDays().includes(p.day)) return null;
    H.done[p.extId] = p.day;
    const e = E.logActivity(Object.assign({}, p, { src: 'gh' }));
    if (!e) postAction();
    return e;
  };
  // Daily step total outside workouts. One managed entry per day that only ever grows.
  E.syncSteps = function (day, steps) {
    if (!importDays().includes(day)) return null;
    steps = U.clamp(Math.round(+steps || 0), 0, 60000);
    const old = S.log.find(e => e.src === 'gh-steps' && e.day === day);
    if (steps < 100 || (old && steps < old.steps + 50)) return null;
    const oldSteps = old ? old.steps : 0;
    const ts = old ? old.ts : Date.now();
    if (old) removeEntry(old);
    const e = E.logActivity({ actId: 'steps', steps, day, ts, src: 'gh-steps', noElixir: true });
    if (e) e.name = 'Steps (Google Health)';
    return e ? { entry: e, added: steps - oldSteps } : null;
  };
  E.setHealth = function (patch) {
    Object.assign(S.health, patch);
    const cut = U.addDays(U.dayKey(), -14);
    for (const k in S.health.done) if (S.health.done[k] < cut) delete S.health.done[k];
    postAction();
  };

  /* ---------- daily quests ---------- */
  const POOL = [
    { id: 'str',    name: 'Forge the Body',    desc: 'Strength training, 15+ min',  goal: 15,   unit: 'min',   prog: d => d.cat.strength },
    { id: 'cardio', name: 'Cardio Hunt',       desc: 'Cardio, 25+ min',             goal: 25,   unit: 'min',   prog: d => d.cat.cardio },
    { id: 'sport',  name: 'Arena Call',        desc: 'Sports or active play, 30+ min', goal: 30, unit: 'min',  prog: d => d.cat.sports },
    { id: 'mind',   name: 'Still Mind',        desc: 'Mind & Body, 15+ min',        goal: 15,   unit: 'min',   prog: d => d.cat.mind },
    { id: 'steps',  name: 'Wanderer',          desc: 'Walk 7,000 steps',            goal: 7000, unit: 'steps', prog: d => d.steps },
    { id: 'clean',  name: 'Clean Fuel',        desc: 'Keep 2 meals free of junk',   goal: 2,    unit: 'meals', prog: (d, r, k) => E.healthyMeals(k) },
    { id: 'sleep',  name: 'Recovery Protocol', desc: 'Log 7+ hours of sleep',       goal: 1,    unit: '',      prog: (d, r) => (r.sleep != null && r.sleep >= 7 ? 1 : 0) },
    { id: 'burn',   name: 'Furnace',           desc: 'Burn 350+ kcal',              goal: 350,  unit: 'kcal',  prog: d => d.kcal },
    { id: 'hard',   name: 'Push the Limit',    desc: 'A Hard or Max session of 20+ min', goal: 1, unit: '',    prog: d => d.hard },
  ];
  E.moveGoal = () => Math.min(90, 20 + Math.floor(E.level() * 1.5));
  E.questReward = () => { const L = E.level(); return { coins: 10 + L, xp: 20 + 2 * L }; };
  E.clearReward = () => { const L = E.level(); return { coins: 20 + 2 * L, xp: 40 + 3 * L }; };
  E.vowReward = () => { const L = E.level(); return { coins: 15 + L, xp: 20 + L }; };

  E.quests = function (k = U.dayKey()) {
    const d = E.day(k), r = E.rec(k);
    r.claimed = r.claimed || {};
    if (!r.moveGoal) r.moveGoal = E.moveGoal(); // lock the target for the day
    if (!r.pool) r.pool = POOL[U.hash(k + (S.profile.name || '')) % POOL.length].id;
    const pq = POOL.find(q => q.id === r.pool) || POOL[0];
    const list = [
      { id: 'move', name: 'Daily Training', desc: `${r.moveGoal}+ active minutes`, goal: r.moveGoal, unit: 'min', prog: d.min },
      { id: 'water', name: 'Hydration', desc: `Drink ${A.WATER_GOAL} glasses of water`, goal: A.WATER_GOAL, unit: 'glasses', prog: r.water || 0 },
      { id: pq.id, name: pq.name, desc: pq.desc, goal: pq.goal, unit: pq.unit, prog: pq.prog(d, r, k) },
    ];
    list.forEach(q => { q.done = q.prog >= q.goal; q.claimed = !!r.claimed[q.id]; });
    const allClaimed = list.every(q => q.claimed);
    return {
      list,
      clear: { done: list.every(q => q.done), claimed: !!r.claimed.clear, ready: allClaimed && !r.claimed.clear },
      vow: { broken: d.junk > 0, settled: r.vow || null },
    };
  };
  E.claimQuest = function (id, k = U.dayKey(), silent = false) {
    const q = E.quests(k);
    const r = E.rec(k);
    if (id === 'clear') {
      if (!q.clear.ready) return false;
      const rw = E.clearReward();
      r.claimed.clear = true;
      sysLog('clear', 'Daily Quest complete: all objectives cleared', rw.coins, rw.xp, k);
      if (!silent) emit({ type: 'system', title: 'Daily Quest complete', body: `All objectives cleared. Bonus: +${rw.coins} coins, +${rw.xp} XP.` });
    } else {
      const it = q.list.find(x => x.id === id);
      if (!it || !it.done || it.claimed) return false;
      const rw = E.questReward();
      r.claimed[id] = true;
      if (id === 'water') S.statXP.VIT += 4;
      sysLog('quest', `Quest complete: ${it.name}`, rw.coins, rw.xp, k);
      if (!silent) emit({ type: 'toast', tone: 'good', text: `✔ ${it.name}: +${rw.coins} coins · +${rw.xp} XP` });
    }
    if (!silent) postAction();
    return true;
  };

  /* ---------- rank trials ---------- */
  E.weekMinutes = function () { let m = 0; for (let i = 0; i < 7; i++) m += E.day(U.addDays(U.dayKey(), -i)).min; return Math.round(m); };
  E.cleanDays7 = function () {
    let n = 0;
    for (let i = 0; i < 7; i++) { const k = U.addDays(U.dayKey(), -i); if (E.checkedIn(k) && E.day(k).junk === 0) n++; }
    return n;
  };
  E.trial = function () {
    const next = A.RANKS[S.rankIdx + 1];
    if (!next) return null;
    const t = next.trial;
    const conds = [
      { label: `Reach level ${next.level}`, prog: E.level(), goal: next.level },
      { label: `Best streak of ${t.streak} days`, prog: Math.max(S.bestStreak, E.streak()), goal: t.streak },
      { label: `${t.week} active minutes in the last 7 days`, prog: E.weekMinutes(), goal: t.week },
      { label: `${t.clean} junk-free days in the last 7`, prog: E.cleanDays7(), goal: t.clean },
    ];
    if (t.rifts) conds.push({ label: `Clear ${t.rifts} Rifts`, prog: S.riftsCleared, goal: t.rifts });
    conds.forEach(c => (c.ok = c.prog >= c.goal));
    return { next, conds, ready: conds.every(c => c.ok) };
  };
  E.claimRank = function () {
    const t = E.trial();
    if (!t || !t.ready) return false;
    S.rankIdx++;
    sysLog('rank', `Ascended to ${t.next.id}-Rank`, t.next.reward, 0);
    emit({ type: 'rankup', rank: t.next });
    postAction();
    return true;
  };

  /* ---------- shop ---------- */
  E.canBuy = function (id) {
    const it = A.ITEMS[id] || A.AURAS.find(a => a.id === id);
    if (!it) return { ok: false, reason: 'Unknown item' };
    const isAura = !A.ITEMS[id];
    if (isAura ? S.auras[id] : (it.type !== 'consumable' && S.owned[id])) return { ok: false, reason: 'Owned' };
    if ((it.rank || 0) > S.rankIdx) return { ok: false, reason: `Requires ${A.RANKS[it.rank].id}-Rank` };
    if (S.coins < it.price) return { ok: false, reason: `Need ${U.fmt(it.price - Math.max(0, S.coins))} more` };
    return { ok: true };
  };
  E.buy = function (id) {
    const chk = E.canBuy(id);
    if (!chk.ok) return chk;
    const aura = A.AURAS.find(a => a.id === id);
    if (aura) {
      S.coins -= aura.price; S.auras[id] = true; S.profile.aura = id;
      sysLog('buy', `Purchased aura: ${aura.name}`, 0, 0);
    } else {
      const it = A.ITEMS[id];
      S.coins -= it.price;
      if (it.type === 'consumable') S.bag[id] = (S.bag[id] || 0) + 1;
      else {
        S.owned[id] = Date.now();
        if (it.type === 'weapon' && !S.equip.weapon) S.equip.weapon = id;
        if (it.type === 'artifact' && S.equip.artifacts.length < E.slots()) S.equip.artifacts.push(id);
      }
      sysLog('buy', `Purchased ${it.name}`, 0, 0);
    }
    postAction();
    return { ok: true };
  };
  E.equip = function (id) {
    const it = A.ITEMS[id];
    if (!it || !S.owned[id]) return false;
    if (it.type === 'weapon') S.equip.weapon = id;
    else if (it.type === 'artifact') {
      if (S.equip.artifacts.includes(id)) return false;
      if (S.equip.artifacts.length >= E.slots()) S.equip.artifacts.shift();
      S.equip.artifacts.push(id);
    }
    postAction();
    return true;
  };
  E.unequip = function (id) {
    if (S.equip.weapon === id) S.equip.weapon = null;
    S.equip.artifacts = S.equip.artifacts.filter(x => x !== id);
    postAction();
  };
  E.useItem = function (id) {
    if (!(S.bag[id] > 0)) return false;
    if (id === 'c_elixir') { S.effects.elixir++; emit({ type: 'toast', tone: 'good', text: '🧪 Elixir active: your next activity gives 2× XP' }); }
    else if (id === 'c_cheat') { S.effects.cheat++; emit({ type: 'toast', tone: 'good', text: '📜 Cheat Meal Scroll active: next junk item penalty halved' }); }
    else if (id === 'c_bomb') {
      E.ensureRift();
      if (!S.rift || S.rift.cleared) { emit({ type: 'toast', tone: 'bad', text: 'No open Rift to bomb this week' }); return false; }
      const dmg = Math.ceil(S.rift.max * 0.15);
      S.bag[id]--;
      emit({ type: 'toast', tone: 'good', text: `💣 Rift Bomb hit for ${dmg} damage` });
      damageRift(dmg);
      S.stats.maxHit = Math.max(S.stats.maxHit, dmg);
      postAction();
      return true;
    } else return false;
    S.bag[id]--;
    postAction();
    return true;
  };
  E.setAura = function (id) { if (S.auras[id]) { S.profile.aura = id; postAction(); } };

  /* ---------- body metrics & goals ---------- */
  const METRIC_KEYS = Object.keys(A.METRICS);
  const roundTo = (v, step) => +(Math.round(v / step) * step).toFixed(step < 1 ? 1 : 0);
  const byDay = (a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0);
  E.bodySeries = m => S.body.filter(e => e[m] != null).slice().sort(byDay).map(e => ({ day: e.day, ts: e.ts, v: e[m] }));
  E.bodyLatest = m => { const s = E.bodySeries(m); return s.length ? s[s.length - 1] : null; };
  E.bodyFirst = m => { const s = E.bodySeries(m); return s.length ? s[0] : null; };
  E.goalInfo = function (m) {
    const g = S.goals[m];
    if (!g) return null;
    const cur = E.bodyLatest(m);
    const current = cur ? cur.v : g.start;
    const span = g.target - g.start;
    const moved = (current - g.start) * (span < 0 ? -1 : 1); // positive = toward the goal
    return {
      start: g.start, target: g.target, current, startDay: g.startDay, dirDown: span < 0,
      moved: Math.max(0, +moved.toFixed(1)), pct: span === 0 ? 1 : +U.clamp((current - g.start) / span, 0, 1).toFixed(4), // rounded: 79.8→77.4 of 4.8 is 50%, not 49.99…%
      remaining: +Math.abs(g.target - current).toFixed(1), done: !!g.done, doneDay: g.doneDay || null,
    };
  };
  E.logBody = function (vals) {
    const today = U.dayKey(), clean = {};
    for (const m of METRIC_KEYS) {
      const raw = vals[m];
      if (raw === '' || raw == null) continue;
      const v = +raw, def = A.METRICS[m];
      if (!Number.isFinite(v) || v < def.min || v > def.max) return { ok: false, msg: `${def.name} must be between ${def.min} and ${def.max} ${def.unit}.` };
      clean[m] = roundTo(v, def.step);
    }
    if (!Object.keys(clean).length) return { ok: false, msg: 'Enter at least one measurement.' };
    let e = S.body.find(x => x.day === today);
    if (!e) { e = { day: today, ts: Date.now() }; S.body.push(e); }
    Object.assign(e, clean, { ts: Date.now() });
    if (clean.weight) S.profile.weight = U.clamp(clean.weight, 25, 250); // keeps calorie estimates accurate
    const wk = U.weekKey(today);
    if (!S.bodyWeeks[wk]) { S.bodyWeeks[wk] = true; sysLog('body', 'Weekly body check-in', A.BODY_WEEKLY_REWARD, 0); }
    for (const m of METRIC_KEYS) {
      const g = S.goals[m];
      if (!g || g.done || clean[m] == null) continue;
      if (g.target < g.start ? clean[m] <= g.target : clean[m] >= g.target) {
        const def = A.METRICS[m];
        g.done = true; g.doneDay = today;
        sysLog('goal', `Body goal reached: ${def.name} ${g.target} ${def.unit}`, def.goalReward, 0);
        emit({ type: 'system', title: 'Goal achieved', big: '🎯', body: `You reached your ${def.name.toLowerCase()} goal of ${g.target} ${def.unit}. Reward: +${def.goalReward} coins.` });
      }
    }
    postAction();
    return { ok: true };
  };
  E.deleteBody = function (day) {
    const i = S.body.findIndex(x => x.day === day);
    if (i < 0) return false;
    S.body.splice(i, 1);
    postAction();
    return true;
  };
  E.setGoal = function (m, target) {
    const def = A.METRICS[m], t = +target;
    if (!def) return { ok: false, msg: 'Unknown metric.' };
    if (!Number.isFinite(t) || t < def.min || t > def.max) return { ok: false, msg: `Goal must be between ${def.min} and ${def.max} ${def.unit}.` };
    const cur = E.bodyLatest(m);
    if (!cur) return { ok: false, msg: `Log your ${def.name.toLowerCase()} first, so the goal has a starting point.` };
    if (Math.abs(cur.v - t) < def.step) return { ok: false, msg: 'That’s where you are now. Pick a target you still have to reach.' };
    // Editing an active goal in the same direction keeps its starting point, so progress isn't wiped.
    const old = S.goals[m], dir = Math.sign(t - cur.v);
    const keep = old && !old.done && dir === Math.sign(old.target - old.start) && dir === Math.sign(t - old.start);
    S.goals[m] = { target: roundTo(t, def.step), start: keep ? old.start : cur.v, startDay: keep ? old.startDay : U.dayKey(), done: false };
    postAction();
    return { ok: true };
  };
  E.clearGoal = function (m) { delete S.goals[m]; postAction(); };
  E.bodyCtx = function () {
    const w = E.goalInfo('weight');
    const drop = m => { const f = E.bodyFirst(m), l = E.bodyLatest(m); return f && l ? f.v - l.v : 0; };
    const rhr = E.bodySeries('rhr');
    let goalsDone = 0;
    for (const m in S.goals) if (S.goals[m].done) goalsDone++;
    return { logs: S.body.length, wMoved: w ? w.moved : 0, wProgress: w ? w.pct : 0, waistDrop: drop('waist'), rhrDrop: drop('rhr'),
      rhrLow: rhr.length >= 3 && rhr[rhr.length - 1].v <= 60, goalsDone };
  };

  /* ---------- reminders ---------- */
  E.setReminders = function (patch) {
    const r = S.profile.reminders, was = { enabled: r.enabled, water: r.water, move: r.move };
    ['enabled', 'streak', 'quest', 'water', 'move'].forEach(k => { if (k in patch) r[k] = !!patch[k]; });
    ['waterEvery', 'moveEvery'].forEach(k => { if (k in patch) r[k] = U.clamp(Math.round(+patch[k]) || 60, 15, 240); });
    if ('fromHour' in patch) { const h = Math.round(+patch.fromHour); r.fromHour = Number.isFinite(h) ? U.clamp(h, 0, 22) : 8; }
    if ('toHour' in patch) r.toHour = U.clamp(Math.round(+patch.toHour) || 22, 1, 24);
    if (r.toHour <= r.fromHour) { if ('fromHour' in patch) r.toHour = Math.min(24, r.fromHour + 1); else r.fromHour = r.toHour - 1; }
    // a repeating reminder counts from when it was switched on, so turning it on doesn't fire it at once
    ['water', 'move'].forEach(k => { if (r.enabled && r[k] && !(was.enabled && was[k])) r[k + 'Since'] = Date.now(); });
    if ('streakHour' in patch) r.streakHour = U.clamp(Math.round(+patch.streakHour) || 22, 12, 23);
    if ('questHour' in patch) r.questHour = U.clamp(Math.round(+patch.questHour) || 18, 5, 23);
    postAction();
  };
  E.lastActiveDay = function () {
    let k = U.dayKey();
    for (let i = 0; i < 400; i++) { if (activeDay(k)) return k; k = U.addDays(k, -1); }
    return null;
  };

  /* ---------- title: chosen from what you do (last 30 days) and what you have bought ---------- */
  const TITLE_DAYS = 30;
  E.titleInfo = function () {
    const today = U.dayKey(), cut = U.addDays(today, -(TITLE_DAYS - 1)), cut7 = U.addDays(today, -6), cut14 = U.addDays(today, -13);
    const byAct = {}, byCat = {}, nAct = {}, nCat = {};
    let ep = 0, n = 0, early = 0, night = 0, mins = 0, stepTotal = 0, junk7 = 0, lastAct = null, everActed = false;
    for (const e of S.log) {
      if (e.t === 'act') { everActed = true; if (!lastAct || e.day > lastAct) lastAct = e.day; }
      if (e.day < cut || e.day > today) continue;
      if (e.t === 'junk' && e.day >= cut7) junk7++;
      if (e.t !== 'act') continue;
      if (e.actId === 'steps') { stepTotal += e.steps || 0; continue; } // a daily step count, not a session
      n++; ep += e.ep || 0; mins += e.min || 0;
      byAct[e.actId] = (byAct[e.actId] || 0) + (e.ep || 0); nAct[e.actId] = (nAct[e.actId] || 0) + 1;
      byCat[e.cat] = (byCat[e.cat] || 0) + (e.ep || 0); nCat[e.cat] = (nCat[e.cat] || 0) + 1;
      const h = new Date(e.ts).getHours();
      if (h >= 3 && h < 7) early++;
      if (h >= 21 || h < 3) night++;
    }
    let hydro = 0;
    for (let k = cut14; k <= today; k = U.addDays(k, 1)) if (((S.days[k] || {}).water || 0) >= A.WATER_GOAL) hydro++;
    const streak = E.streak(), clean = E.cleanRun(), level = E.level(), body = E.bodyCtx();
    const idle = lastAct ? U.daysBetween(lastAct, today) : 0;

    const list = [];
    const add = (name, score, why) => { if (name && score > 0) list.push({ name, score, why }); };
    // what you do
    if (S.coins < 0) add('The Fallen', 1, 'You are in coin debt. Train your way back above zero.');
    if (junk7 >= 5) add('Junk Fiend', 0.9, `${junk7} junk-food entries in the last 7 days.`);
    if (everActed && idle >= 10) add('The Dormant', 0.88, `No training for ${idle} days.`);
    if (level >= 100) add('The Pinnacle', 0.97, 'You reached level 100.');
    else if (level >= 50) add('Elite', 0.84, `Level ${level}.`);
    else if (level >= 25) add('Veteran', 0.5, `Level ${level}.`);
    if (streak >= 100) add('Eternal Flame', 0.96, `A ${streak}-day streak.`);
    else if (streak >= 30) add('Unbreakable', 0.8, `A ${streak}-day streak.`);
    else if (streak >= 7) add('Iron Will', 0.56, `A ${streak}-day streak.`);
    if (clean >= 30) add('The Untempted', 0.82, `${clean} junk-free days in a row.`);
    else if (clean >= 14) add('Sugar Slayer', 0.6, `${clean} junk-free days in a row.`);
    if (body.wMoved >= 10) add('Reborn', 0.9, `${body.wMoved.toFixed(1)} kg toward your weight goal.`);
    else if (body.wMoved >= 5) add('Reforged', 0.74, `${body.wMoved.toFixed(1)} kg toward your weight goal.`);
    else if (body.wMoved >= 2) add('Shifting', 0.5, `${body.wMoved.toFixed(1)} kg toward your weight goal.`);
    if (body.waistDrop >= 8) add('Sculpted', 0.76, `Waist ${body.waistDrop.toFixed(1)} cm smaller than when you started.`);
    else if (body.waistDrop >= 3) add('Belt Tightener', 0.5, `Waist ${body.waistDrop.toFixed(1)} cm smaller than when you started.`);
    if (body.rhrDrop >= 8) add('Iron Heart', 0.7, `Resting heart rate ${Math.round(body.rhrDrop)} bpm lower than when you started.`);
    else if (body.rhrLow) add('Athlete’s Pulse', 0.55, 'Resting heart rate of 60 or lower.');
    else if (body.rhrDrop >= 3) add('Steady Heart', 0.45, `Resting heart rate ${Math.round(body.rhrDrop)} bpm lower than when you started.`);
    if (body.goalsDone >= 1) add('Goal Crusher', 0.64, 'You reached a body goal.');
    if (S.riftsCleared >= 10) add('Rift Hunter', 0.62, `${S.riftsCleared} Rifts cleared.`);
    else if (S.riftsCleared >= 1) add('Rift Breaker', 0.3, 'You cleared a Rift.');
    if (hydro >= 10) add('Tidecaller', 0.52, `${A.WATER_GOAL} glasses of water on ${hydro} of the last 14 days.`);
    const avgSteps = stepTotal / TITLE_DAYS;
    if (avgSteps >= 10000) add('Ten-Thousand Strider', 0.62, `${U.fmt(Math.round(avgSteps))} steps a day this month.`);
    else if (avgSteps >= 7000) add('Wayfarer', 0.45, `${U.fmt(Math.round(avgSteps))} steps a day this month.`);
    if (mins >= 1500) add('Unstoppable', 0.74, `${U.fmt(Math.round(mins))} active minutes in the last 30 days.`);
    else if (mins >= 900) add('Grinder', 0.58, `${U.fmt(Math.round(mins))} active minutes in the last 30 days.`);
    if (n >= 4 && mins / n >= 75) add('Marathoner', 0.66, `Your sessions last ${Math.round(mins / n)} minutes on average.`);
    if (n >= 5 && early / n >= 0.5) add('Dawn Hunter', 0.45 + 0.35 * early / n, `${U.pct(early / n)} of your sessions this month were before 7 AM.`);
    if (n >= 5 && night / n >= 0.5) add('Night Stalker', 0.45 + 0.35 * night / n, `${U.pct(night / n)} of your sessions this month were after 9 PM.`);
    if (ep > 0) {
      const top = Object.keys(byAct).sort((a, b) => byAct[b] - byAct[a])[0], p = byAct[top] / ep;
      if (nAct[top] >= 3 && A.ACT_TITLES[top]) add(A.ACT_TITLES[top], 0.35 + 0.45 * p, `${U.pct(p)} of your training in the last 30 days was ${A.ACT_BY_ID[top].name}.`);
      const cats = Object.keys(byCat).sort((a, b) => byCat[b] - byCat[a]), pc = byCat[cats[0]] / ep;
      if (nCat[cats[0]] >= 3) add(A.CAT_TITLES[cats[0]], 0.3 + 0.4 * pc, `${U.pct(pc)} of your training in the last 30 days was ${(A.CATEGORIES.find(c => c.id === cats[0]) || { name: cats[0] }).name.toLowerCase()}.`);
      if (n >= 8 && cats.filter(c => byCat[c] / ep >= 0.15).length >= 3) add('Versatile', 0.64, 'You train across at least three kinds of activity.');
    }
    add(everActed ? 'The Awakened' : 'Newly Awakened', 0.05, everActed ? 'Train more this month to earn a title that fits you.' : 'Log your first activity.');
    list.sort((a, b) => b.score - a.score);
    // Keep the current title unless something clearly fits better, so it doesn't flip back and forth.
    let pick = list[0];
    const cur = list.find(x => x.name === S.profile.title);
    if (cur && cur.score >= pick.score - 0.05) pick = cur;

    // what you have bought: the best weapon or artifact you own (equipped first)
    const ranks = Object.keys(A.RARITY), gear = Object.keys(S.owned).map(id => A.ITEMS[id]).filter(it => it && it.type !== 'consumable');
    const all = A.WEAPONS.length + A.ARTIFACTS.length, eq = id => S.equip.weapon === id || S.equip.artifacts.includes(id);
    let epithet = '', epithetWhy = '';
    if (gear.length >= Math.ceil(all * 0.9)) { epithet = 'Master of the Armory'; epithetWhy = `You own ${gear.length} of the ${all} weapons and artifacts.`; }
    else if (gear.length) {
      const best = gear.slice().sort((a, b) => ranks.indexOf(b.rarity) - ranks.indexOf(a.rarity) || eq(b.id) - eq(a.id) || b.price - a.price)[0];
      epithet = `${best.type === 'weapon' ? 'Wielder' : 'Keeper'} of the ${best.name}`;
      epithetWhy = `Your best gear: ${best.icon} ${best.name} (${A.RARITY[best.rarity].name}).`;
    }
    return { title: pick.name, why: pick.why, epithet, epithetWhy, next: list.filter(x => x !== pick && x.score > 0.1).slice(0, 3) };
  };
  E.fullTitle = () => S.profile.title ? S.profile.title + (S.profile.epithet ? `, ${S.profile.epithet}` : '') : '';
  let titleQuiet = true; // a save was just loaded: set its title without announcing it
  function noteTitle() {
    if (!S.profile.onboarded) return;
    const t = E.titleInfo(), was = E.fullTitle(), loud = !titleQuiet;
    titleQuiet = false;
    S.profile.title = t.title; S.profile.epithet = t.epithet;
    if (loud && E.fullTitle() !== was) emit({ type: 'title', title: t.title, epithet: t.epithet, why: t.why });
  }

  /* ---------- achievements ---------- */
  function achCtx() {
    const rarities = {};
    let weapons = 0;
    for (const id in S.owned) { const it = A.ITEMS[id]; if (!it) continue; rarities[it.rarity] = true; if (it.type === 'weapon') weapons++; }
    let hydroDays = 0;
    for (const k in S.days) if ((S.days[k].water || 0) >= 8) hydroDays++;
    return {
      acts: S.stats.activities, minutes: S.stats.totalMinutes, best: Math.max(S.bestStreak, E.streak()), rifts: S.riftsCleared,
      level: E.level(), coins: S.coins, maxHit: S.stats.maxHit, longest: S.stats.longest, early: S.stats.early, night: S.stats.night,
      cats: Object.keys(S.stats.cats).length, cleanRun: E.cleanRun(), hydroDays, weapons, rarities,
      body: E.bodyCtx(),
    };
  }
  function checkAchievements() {
    const c = achCtx();
    for (const a of A.ACHIEVEMENTS) {
      if (S.ach[a.id] || !a.check(c)) continue;
      S.ach[a.id] = Date.now();
      if (a.reward) { S.coins += a.reward; const e = { id: U.uid(), t: 'sys', kind: 'ach', ts: Date.now(), day: U.dayKey(), text: `Achievement: ${a.name}`, coins: a.reward, xp: 0 }; S.log.push(e); addToIndex(e); }
      emit({ type: 'achievement', ach: a });
    }
  }

  /* ---------- day settlement (runs on open and at midnight) ---------- */
  E.settle = function () {
    if (!S.profile.onboarded) return;
    const today = U.dayKey();
    E.rec(today).seen = 1; // opened today: the default healthy meals count
    const created = U.dayKey(new Date(S.createdAt));
    let k = S.lastSettled ? U.addDays(S.lastSettled, 1) : created;
    const report = [];
    let penalties = 0, guard = 0;
    while (k < today && guard++ < 400) {
      const lines = settleDay(k, k === created, () => penalties < 3, () => penalties++);
      if (lines.length) report.push({ day: k, lines });
      S.lastSettled = k;
      k = U.addDays(k, 1);
    }
    if (guard >= 400) S.lastSettled = U.addDays(today, -1);
    E.ensureRift();
    if (report.length) emit({ type: 'report', report: report.slice(-5) });
    postAction();
  };
  function settleDay(k, isFirstDay, canPenalize, notePenalty) {
    const lines = [];
    const d = E.day(k), r = E.rec(k);
    if (r.settled) return lines;
    // auto-claim finished quests that were never claimed
    const q = E.quests(k);
    for (const it of q.list) if (it.done && !it.claimed) { E.claimQuest(it.id, k, true); lines.push(`Auto-claimed quest: ${it.name}`); }
    if (E.quests(k).clear.ready) { E.claimQuest('clear', k, true); lines.push('Daily Quest bonus claimed'); }
    // healthy meals: every meal not replaced by junk, on days the app was used
    if (E.checkedIn(k) || r.seen) {
      const n = E.healthyMeals(k), m = A.MEAL_REWARD;
      if (n) {
        S.statXP.VIT += n * m.vit;
        sysLog('meals', `Healthy meals: ${n} of ${A.MEALS.length}`, n * m.coins, n * m.xp, k);
        lines.push(`Healthy meals ${n}/${A.MEALS.length}: +${n * m.coins} coins, +${n * m.vit} VIT`);
      }
    }
    // Vow of Discipline
    if (E.checkedIn(k) && d.junk === 0) {
      const rw = E.vowReward();
      r.vow = 'kept'; S.statXP.VIT += 5;
      sysLog('vow', 'Vow of Discipline kept: no junk food', rw.coins, rw.xp, k);
      lines.push(`Vow kept: +${rw.coins} coins, +${rw.xp} XP`);
    } else if (d.junk > 0) r.vow = 'broken';
    if (E.isRested(k)) S.statXP.VIT += 3;
    // missed day: shields first, then penalty
    if (d.min < STREAK_MIN && !r.protected) {
      const b = E.bonuses();
      const prev = streakEndingAt(U.addDays(k, -1));
      if (prev >= 2) {
        const wk = U.weekKey(k);
        if (b.shield && S.shieldWeek !== wk) {
          r.protected = 'hourglass'; S.shieldWeek = wk;
          sysLog('shield', `Hourglass of Discipline saved your ${prev}-day streak`, 0, 0, k);
          lines.push(`⏳ Hourglass saved your ${prev}-day streak`);
        } else if ((S.bag.c_freeze || 0) > 0) {
          S.bag.c_freeze--; r.protected = 'freeze';
          sysLog('shield', `Streak Freeze saved your ${prev}-day streak`, 0, 0, k);
          lines.push(`🧊 Streak Freeze saved your ${prev}-day streak`);
        }
      }
      if (!r.protected && d.min === 0 && !isFirstDay && S.profile.hardcore && !b.noPenalty && canPenalize()) {
        const pen = 10 + 2 * E.level();
        sysLog('penalty', 'Penalty: no training logged', -pen, 0, k);
        lines.push(`Penalty for an idle day: −${pen} coins`);
        notePenalty();
      }
      if (!r.protected && prev > 0) lines.push(`Streak ended at ${prev} day${prev === 1 ? '' : 's'}`);
    }
    r.settled = true;
    return lines;
  }

  /* ---------- profile / data ---------- */
  E.onboard = function ({ name, weight, hardcore }) {
    S.profile.name = (name || '').trim().slice(0, 24) || 'Player';
    S.profile.weight = U.clamp(+weight || 70, 25, 250);
    S.profile.hardcore = !!hardcore;
    S.profile.onboarded = true;
    S.createdAt = Date.now();
    S.lastSettled = U.addDays(U.dayKey(), -1);
    E.ensureRift();
    postAction();
  };
  E.updateProfile = function (patch) {
    if ('name' in patch) S.profile.name = String(patch.name).trim().slice(0, 24) || S.profile.name;
    if ('weight' in patch) S.profile.weight = U.clamp(+patch.weight || S.profile.weight, 25, 250);
    ['hardcore', 'sound'].forEach(k => { if (k in patch) S.profile[k] = !!patch[k]; });
    postAction();
  };
  E.exportJSON = () => JSON.stringify(S, null, 1);
  E.importJSON = function (text) {
    const obj = JSON.parse(text);
    if (!obj || obj.v !== 1 || !Array.isArray(obj.log)) throw new Error('This file is not an ARISE save.');
    S = upgrade(fill(obj, fresh()));
    E.state = S;
    reindex();
    lastBody = '';
    lastTrained = trainedAll();
    titleQuiet = true;
    postAction();
  };
  E.reset = function () {
    try { localStorage.removeItem(SAVE_KEY); localStorage.removeItem(LEGACY_SAVE_KEY); } catch (e) {}
    S = fresh(); E.state = S; lastBody = bodyOf(S); reindex(); lastTrained = trainedAll();
    emit({ type: 'change' });
  };

  E.boot = function () {
    E.load();
    E.settle();
  };
})(window.ARISE);
