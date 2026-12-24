/* ARISE — Google Health import (steps and workouts).
   Reads from Google's Health API (the successor to the Fitbit Web API): Fitbit and Pixel Watch data, plus phone
   steps that the Google Health app syncs from Health Connect. Browser-only: Google sign-in returns a short-lived
   read-only token to this page (no client secret, no server). Imports today and yesterday.
   Needs a Google OAuth client ID: pasted in the app's setup steps (saved with the progress, so the GitHub backup
   carries it to other devices), or set for everyone as window.ARISE_CONFIG.googleClientId (SETUP.md Part 3). */
(function (A) {
  'use strict';
  const cfg = window.ARISE_CONFIG || {};
  const API = 'https://health.googleapis.com/v4/users/me';
  const SCOPE = 'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly';
  const TOKEN_KEY = 'arise.gh.token', STATE_KEY = 'arise.gh.state';
  const AUTO_EVERY = 15 * 60e3;

  const G = (A.health = { scope: SCOPE, busy: false, error: null, onChange: null, onResult: null });
  const E = () => A.engine, U = () => A.util;
  G.clientId = () => ((E().state && E().state.health.clientId) || cfg.googleClientId || '').trim();
  Object.defineProperty(G, 'configured', { get: () => !!G.clientId() });
  G.validId = id => /^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/i.test(String(id || '').trim());
  // Must match the redirect URI typed into the Google client exactly, so an installed app opened at …/index.html still matches.
  G.redirectUri = () => location.origin + location.pathname.replace(/index\.html$/, '');
  const changed = () => { if (G.onChange) G.onChange(); };

  /* ---------- token ---------- */
  function readToken() { try { const t = JSON.parse(localStorage.getItem(TOKEN_KEY)); return t && t.exp > Date.now() + 60e3 ? t : null; } catch (e) { return null; } }
  function saveToken(t) { try { localStorage.setItem(TOKEN_KEY, JSON.stringify(t)); } catch (e) {} }
  function dropToken() { try { localStorage.removeItem(TOKEN_KEY); } catch (e) {} }
  G.hasToken = () => !!readToken();

  // The Google redirect lands back here with #access_token=… Capture it before anything else reads the URL
  // (so a reload or a shared link never carries it), then clean the address bar.
  let pending = null; // { ok, error, silent }
  (function captureRedirect() {
    const h = location.hash;
    let st = null;
    try { st = JSON.parse(sessionStorage.getItem(STATE_KEY)); sessionStorage.removeItem(STATE_KEY); } catch (e) {}
    if (!/[#&](access_token|error)=/.test(h)) {
      // Left for Google a moment ago but came back without an answer: Google showed an error page (or Back was pressed).
      if (st && !st.silent && Date.now() - (st.at || 0) < 30 * 60e3) pending = { ok: false, error: 'returned' };
      return;
    }
    const q = new URLSearchParams(h.slice(1));
    if (!st || q.get('state') !== st.nonce) return; // not our redirect
    history.replaceState(null, '', location.pathname + location.search);
    const granted = q.get('scope');
    if (q.get('access_token') && granted && !granted.split(' ').includes(SCOPE)) {
      pending = { ok: false, error: 'scope_missing' }; // the activity checkbox was left unticked
    } else if (q.get('access_token')) {
      saveToken({ token: q.get('access_token'), exp: Date.now() + (+q.get('expires_in') || 3600) * 1000 });
      pending = { ok: true, first: st.first };
    } else {
      pending = { ok: false, error: q.get('error'), silent: st.silent, first: st.first };
    }
  })();

  // Full-page redirect to Google. silent=true skips the consent screen when it was already granted.
  // consent=true shows every checkbox again (after one was left unticked).
  G.connect = function (silent, consent) {
    if (!G.configured) return;
    const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    try { sessionStorage.setItem(STATE_KEY, JSON.stringify({ nonce, silent: !!silent, first: !E().state.health.linked, at: Date.now() })); } catch (e) {}
    const p = new URLSearchParams({
      client_id: G.clientId(), redirect_uri: G.redirectUri(), response_type: 'token',
      scope: SCOPE, include_granted_scopes: 'true', state: nonce,
    });
    if (silent) p.set('prompt', 'none');
    else if (consent) p.set('prompt', 'consent');
    location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + p);
  };

  G.disconnect = async function () {
    const t = readToken();
    dropToken();
    E().setHealth({ linked: false });
    if (t) { try { await fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(t.token), { method: 'POST' }); } catch (e) {} }
    changed();
  };

  /* ---------- API ---------- */
  async function api(path, opts = {}) {
    const t = readToken();
    if (!t) { const e = new Error('Google sign-in expired'); e.auth = true; throw e; }
    const res = await fetch(API + path, Object.assign({}, opts, { headers: Object.assign({ Authorization: 'Bearer ' + t.token, 'Content-Type': 'application/json' }, opts.headers || {}) }));
    if (res.status === 401) { dropToken(); const e = new Error('Google sign-in expired'); e.auth = true; throw e; }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const info = body.error || {}, msg = info.message || '', reasons = (info.details || []).map(d => d && d.reason).filter(Boolean);
      const e = new Error(msg || `Google Health error ${res.status}`);
      e.status = res.status;
      e.code = reasons.includes('ACCOUNT_NOT_LINKED') || /not linked to Google Health/i.test(msg) ? 'not_linked'
        : reasons.includes('SERVICE_DISABLED') || /has not been used in project|is disabled/i.test(msg) ? 'api_off'
        : res.status === 403 && /scope/i.test(msg) ? 'scope_missing' : '';
      throw e;
    }
    return body;
  }
  const civil = k => { const [y, m, d] = k.split('-').map(Number); return { date: { year: y, month: m, day: d }, time: { hours: 0, minutes: 0, seconds: 0 } }; };
  const pad = n => String(n).padStart(2, '0');
  // Civil times come back as { date: {year, month, day}, time } (or as an ISO-like string): keep only the day.
  const dayOf = c => (!c ? null : typeof c === 'string' ? c.slice(0, 10) : c.date ? `${c.date.year}-${pad(c.date.month)}-${pad(c.date.day)}` : null);

  async function fetchSteps(from, to) {
    const body = { range: { start: civil(from), end: civil(U().addDays(to, 1)) }, windowSizeDays: 1 };
    const r = await api('/dataTypes/steps/dataPoints:dailyRollUp', { method: 'POST', body: JSON.stringify(body) });
    const out = {};
    for (const p of r.rollupDataPoints || []) {
      const k = dayOf(p.civilStartTime);
      if (k) out[k] = (out[k] || 0) + (+(p.steps && p.steps.countSum) || 0);
    }
    return out;
  }
  async function fetchWorkouts(from) {
    const since = new Date(U().parseDay(from)).getTime(), list = [];
    const page = async (token, filtered) => {
      const q = new URLSearchParams({ pageSize: '25' });
      if (filtered) q.set('filter', `exercise.interval.civil_start_time >= "${from}T00:00:00"`);
      if (token) q.set('pageToken', token);
      return api('/dataTypes/exercise/dataPoints:reconcile?' + q);
    };
    let filtered = true, token = '', pages = 0;
    while (pages < 6) {
      let r;
      try { r = await page(token, filtered); }
      catch (e) { if (filtered && e.status === 400) { filtered = false; token = ''; continue; } throw e; } // filter syntax not accepted: page and filter here
      pages++;
      for (const dp of r.dataPoints || []) {
        const x = dp.exercise;
        if (!x || !x.interval) continue;
        const start = Date.parse(x.interval.startTime), end = Date.parse(x.interval.endTime);
        if (!(start >= since)) continue;
        list.push({ id: dp.name || `${x.interval.startTime}|${x.exerciseType}`, type: String(x.exerciseType || ''), name: x.displayName || '',
          start, end, activeSec: parseFloat(x.activeDuration) || (end - start) / 1000, steps: +(x.metricsSummary && x.metricsSummary.steps) || 0,
          hr: +(x.metricsSummary && x.metricsSummary.averageHeartRateBeatsPerMinute) || 0 });
      }
      token = r.nextPageToken || '';
      if (!token) break;
    }
    return list;
  }

  /* ---------- mapping onto ARISE activities ---------- */
  const MAP = [
    [/TABLE.?TENNIS|PING.?PONG/, 'tabletennis'], [/TENNIS/, 'tennis'], [/BADMINTON/, 'badminton'], [/BASKETBALL/, 'basketball'],
    [/SOCCER|FOOTBALL/, 'football'], [/CRICKET/, 'cricket'], [/VOLLEYBALL/, 'volleyball'], [/BOX|MARTIAL|KARATE|JUDO|KICK/, 'martial'],
    [/WRESTL|KABADDI/, 'kabaddi'], [/DANC|ZUMBA/, 'dance'], [/SKAT/, 'skating'], [/STAIR|STEP.?MILL/, 'stairs'],
    [/ROPE|SKIPPING/, 'jumprope'], [/CLIMB|BOULDER/, 'climbing'], [/HIIT|INTERVAL|CIRCUIT|CROSSFIT|BOOT.?CAMP/, 'hiit'],
    [/WEIGHT|STRENGTH|LIFT|RESISTANCE/, 'weights'], [/CALISTHEN|BODYWEIGHT/, 'calisthenics'], [/PILATES/, 'pilates'],
    [/YOGA/, 'yoga'], [/TAI.?CHI/, 'taichi'], [/MEDITAT|BREATH|MINDFUL/, 'meditation'], [/STRETCH|MOBILITY/, 'stretching'],
    [/HIK|TREK/, 'hiking'], [/RUN|TREADMILL/, 'running'], [/JOG/, 'jogging'], [/WALK/, 'walking'], [/BIK|CYCL|SPIN/, 'cycling'],
    [/SWIM/, 'swimming'], [/ROW/, 'rowing'], [/GARDEN|CHORE|HOUSE/, 'chores'],
  ];
  function toActivity(w) {
    const key = `${w.type} ${w.name}`.toUpperCase().replace(/_/g, ' ');
    const hit = MAP.find(([re]) => re.test(key));
    const pretty = w.name || w.type.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) || 'Workout';
    // Intensity from average heart rate when the watch recorded it.
    const inten = !w.hr ? 'moderate' : w.hr >= 155 ? 'max' : w.hr >= 135 ? 'hard' : w.hr >= 110 ? 'moderate' : 'light';
    return hit ? { actId: hit[1], inten } : { actId: 'custom', customName: pretty, customStat: 'END', inten };
  }

  /* ---------- sync ---------- */
  G.sync = async function (opts = {}) {
    if (!G.configured || G.busy) return null;
    if (!readToken()) { if (opts.interactive) G.connect(true); return null; }
    G.busy = true; G.error = null; changed();
    const Eng = E(), Ut = U(), today = Ut.dayKey(), yest = Ut.addDays(today, -1);
    const coins0 = Eng.state.coins, xp0 = Eng.state.xp;
    let steps = 0, workouts = 0;
    try {
      if (opts.first) await api('/identity'); // says clearly when the Google Health app was never set up
      const [daily, list] = await Promise.all([fetchSteps(yest, today), fetchWorkouts(yest)]);
      const sessionSteps = {};
      for (const w of list.sort((a, b) => a.start - b.start)) {
        const day = Ut.dayKey(new Date(w.start));
        if (day !== today && day !== yest) continue;
        sessionSteps[day] = (sessionSteps[day] || 0) + w.steps;
        const min = Math.round(w.activeSec / 60);
        if (min < 5) continue;
        const e = Eng.importActivity(Object.assign(toActivity(w), { minutes: min, day, ts: w.start, extId: w.id }));
        if (e) workouts++;
      }
      for (const day of [yest, today]) {
        if (daily[day] == null) continue;
        const r = Eng.syncSteps(day, Math.max(0, daily[day] - (sessionSteps[day] || 0))); // workout steps already counted above
        if (r) steps += r.added;
      }
      Eng.setHealth({ linked: true, lastSync: Date.now() });
      const res = { steps, workouts, coins: Eng.state.coins - coins0, xp: Eng.state.xp - xp0 };
      if (G.onResult) G.onResult(res, opts);
      return res;
    } catch (e) {
      G.error = e.auth ? null : e.message;
      if (e.auth && opts.interactive) G.connect(true);
      else if (G.onResult && (opts.interactive || e.code)) G.onResult({ error: e.auth ? 'Google sign-in expired. Tap Sync to sign in again.' : e.message, code: e.code }, opts);
      return null;
    } finally {
      G.busy = false; changed();
    }
  };

  // After boot: finish a redirect, or quietly top up while a token is still valid.
  G.boot = function () {
    if (!G.configured) return;
    if (pending) {
      const p = pending; pending = null;
      if (p.ok) G.sync({ interactive: true, first: p.first });
      else if (p.silent && /interaction_required|login_required|consent_required/.test(p.error || '')) G.connect(false); // needs the consent screen once
      else if (G.onResult) G.onResult({ error: `Google sign-in failed (${p.error}).`, code: p.error }, {});
      return;
    }
    G.auto();
  };
  G.auto = function () {
    const H = E().state.health;
    if (G.configured && H.linked && readToken() && Date.now() - (H.lastSync || 0) > AUTO_EVERY) G.sync({});
  };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && E().state) G.auto(); });
})(window.ARISE);
