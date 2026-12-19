/* ARISE — optional cloud layer: GitHub sign-in, backup/sync and friends (Supabase).
   The game is local-first: everything works offline from localStorage. The cloud is only
   used when js/config.js is filled in and the player signs in with GitHub. */
(function (A) {
  'use strict';
  const E = A.engine, U = A.util;
  const cfg = window.ARISE_CONFIG || {};
  const META_KEY = 'arise.sync.v1';
  const LEGACY_META_KEY = 'ascend.sync.v1'; // from before the app was renamed
  const ADD_KEY = 'arise.pendingAdd';
  const PUSH_DELAY = 8000;

  const C = (A.cloud = {
    configured: !!(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase && window.supabase.createClient),
    status: 'off',                 // off | loading | signedOut | signedIn
    user: null,                    // { id, login, name, avatar }
    sync: { state: 'idle', at: null, error: null }, // idle | pending | syncing | offline | error | conflict
    conflict: null,
    friends: [], incoming: [], outgoing: [],
    friendsLoaded: false, friendsLoading: false, friendsAt: 0, error: null,
    pendingAdd: null,
  });

  let sb = null, handledUid = null, pushTimer = null, adopting = false;
  const subs = [];
  C.on = fn => subs.push(fn);
  const notify = () => subs.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
  const setSync = (state, error = null) => { C.sync = { state, error, at: state === 'idle' ? Date.now() : C.sync.at }; notify(); };

  const readMeta = () => { try { return JSON.parse(localStorage.getItem(META_KEY) || localStorage.getItem(LEGACY_META_KEY)) || {}; } catch (e) { return {}; } };
  const writeMeta = m => { try { localStorage.setItem(META_KEY, JSON.stringify(m)); } catch (e) {} };

  // Invite links: https://you.github.io/arise/?add=octocat
  (function captureInvite() {
    try {
      const add = new URLSearchParams(location.search).get('add');
      if (add) sessionStorage.setItem(ADD_KEY, add);
      C.pendingAdd = sessionStorage.getItem(ADD_KEY);
    } catch (e) {}
  })();
  C.clearPendingAdd = () => { C.pendingAdd = null; try { sessionStorage.removeItem(ADD_KEY); } catch (e) {} };

  function cleanUrl() {
    if (location.search || location.hash) {
      try { history.replaceState(null, '', location.pathname); } catch (e) {}
    }
  }

  C.init = async function () {
    if (!C.configured) { C.status = 'off'; return; }
    C.status = 'loading'; notify();
    try {
      sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
      });
      // Never await Supabase calls inside this callback: defer them.
      sb.auth.onAuthStateChange((_event, session) => setTimeout(() => handleSession(session), 0));
      const { data } = await sb.auth.getSession();
      await handleSession(data.session);
    } catch (e) {
      console.warn('Cloud init failed', e);
      C.status = 'signedOut'; C.error = 'Could not reach the cloud. Playing offline.';
      notify();
    }
  };

  async function handleSession(session) {
    const u = session && session.user;
    if (!u) {
      if (C.status === 'signedOut' && !handledUid) return;
      handledUid = null; C.user = null; C.status = 'signedOut';
      C.friends = []; C.incoming = []; C.outgoing = []; C.friendsLoaded = false; C.conflict = null;
      setSync('idle');
      return;
    }
    if (handledUid === u.id) return;
    handledUid = u.id;
    const md = u.user_metadata || {};
    C.user = {
      id: u.id,
      login: md.user_name || md.preferred_username || '',
      name: md.full_name || md.name || md.user_name || '',
      avatar: md.avatar_url || '',
    };
    C.status = 'signedIn';
    cleanUrl();
    notify();
    await reconcile();
    C.refreshFriends();
  }

  /* ---------- sync ---------- */
  async function reconcile() {
    const S = E.state, meta = readMeta();
    if (!navigator.onLine) { setSync('offline'); return; }
    setSync('syncing');
    const { data, error } = await sb.from('saves').select('data, updated_at').eq('user_id', C.user.id).maybeSingle();
    if (error) { setSync('error', error.message); return; }
    if (!data || !data.data) { // first time on the cloud
      if (S.profile.onboarded) await C.pushNow(); else setSync('idle');
      return;
    }
    const cloud = data.data;
    const cloudTs = cloud.updatedAt || Date.parse(data.updated_at) || 0;
    const localTs = S.updatedAt || 0;
    const localHasProgress = S.profile.onboarded && (S.log.length > 0 || S.xp > 0);
    if (!localHasProgress) return adopt(cloud);
    if (cloudTs === localTs) { writeMeta({ uid: C.user.id, syncedAt: cloudTs }); setSync('idle'); return; }
    if (meta.uid === C.user.id && meta.syncedAt) {
      const localChanged = localTs > meta.syncedAt;
      const cloudChanged = cloudTs > meta.syncedAt;
      if (!localChanged && cloudChanged) return adopt(cloud);
      if (localChanged && !cloudChanged) { await C.pushNow(); return; }
    }
    // Both sides changed (or this device was never synced with this account): let the player choose.
    C.conflict = {
      cloud, cloudTs, localTs,
      cloudLevel: E.levelInfo(cloud.xp || 0).level, localLevel: E.level(),
      cloudName: (cloud.profile && cloud.profile.name) || '', localName: S.profile.name,
    };
    setSync('conflict');
  }
  function adopt(cloud) {
    adopting = true;
    try { E.replaceState(cloud); }
    catch (e) { adopting = false; setSync('error', e.message); return; }
    adopting = false;
    writeMeta({ uid: C.user.id, syncedAt: E.state.updatedAt || Date.now() });
    setSync('idle');
  }
  C.resolveConflict = async function (choice) {
    const c = C.conflict;
    if (!c) return;
    C.conflict = null;
    if (choice === 'cloud') adopt(c.cloud);
    else await C.pushNow();
    notify();
  };

  C.schedulePush = function () {
    if (C.status !== 'signedIn' || C.conflict || adopting) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => C.pushNow(), PUSH_DELAY);
    if (C.sync.state !== 'syncing') setSync('pending');
  };
  C.pushNow = async function () {
    clearTimeout(pushTimer); pushTimer = null;
    if (C.status !== 'signedIn' || C.conflict || !E.state.profile.onboarded) return;
    if (!navigator.onLine) { setSync('offline'); return; }
    setSync('syncing');
    const S = E.state;
    const ts = S.updatedAt || Date.now();
    const now = new Date().toISOString();
    try {
      const [a, b] = await Promise.all([
        sb.from('saves').upsert({ user_id: C.user.id, data: S, updated_at: new Date(ts).toISOString() }),
        sb.from('progress').upsert({ user_id: C.user.id, snapshot: C.snapshot(), updated_at: now }),
      ]);
      const err = a.error || b.error;
      if (err) { setSync('error', err.message); return; }
      writeMeta({ uid: C.user.id, syncedAt: ts });
      setSync('idle');
    } catch (e) { setSync(navigator.onLine ? 'error' : 'offline', e.message); }
  };
  window.addEventListener('online', () => { if (['offline', 'pending', 'error'].includes(C.sync.state)) C.pushNow(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && pushTimer) C.pushNow(); });

  // The public progress card friends can see. No food log, no weight. Water and movedAt feed the reminders function.
  C.snapshot = function () {
    const S = E.state, d = E.derived(), cls = E.classInfo(), today = U.dayKey();
    const days = [];
    for (let i = 6; i >= 0; i--) { const k = U.addDays(today, -i); days.push({ d: k, m: Math.round(E.day(k).min) }); }
    const recent = S.log.filter(e => e.t === 'act').slice(-6).reverse()
      .map(e => ({ icon: e.icon, name: e.name, min: Math.round(e.min), inten: e.inten, day: e.day, steps: e.steps || 0, ts: e.ts }));
    const item = id => { const it = A.ITEMS[id]; return it ? { id, name: it.name, icon: it.icon, rarity: it.rarity } : null; };
    return {
      v: 1, name: S.profile.name, title: S.profile.title, level: E.level(), rank: E.rank().id,
      cls: { key: cls.key, name: cls.name, icon: cls.icon }, power: d.power,
      streak: E.streak(), best: Math.max(S.bestStreak, E.streak()), week: E.weekMinutes(),
      rifts: S.riftsCleared, clean7: E.cleanDays7(), ach: Object.keys(S.ach).length,
      totalMin: Math.round(S.stats.totalMinutes), stats: d.stats,
      weapon: item(S.equip.weapon), artifacts: S.equip.artifacts.map(item).filter(Boolean),
      days, recent, at: Date.now(),
      // For the reminders function: what is still open today, in the player's own calendar.
      day: today, today: Math.round(E.day(today).min), moveGoal: E.moveGoal(),
      questsLeft: E.quests().list.filter(q => !q.done).length, lastActive: E.lastActiveDay(),
      water: E.rec(today).water || 0, waterAt: E.rec(today).waterAt || 0, movedAt: E.movedAt(),
    };
  };

  /* ---------- push subscriptions (reminders) ---------- */
  C.savePush = async function (sub, tz, prefs) {
    if (!sb || C.status !== 'signedIn') return { ok: false, msg: 'Not signed in.' };
    const p = { streak: !!prefs.streak, streakHour: prefs.streakHour, quest: !!prefs.quest, questHour: prefs.questHour, friends: !!prefs.friends,
      water: !!prefs.water, waterEvery: prefs.waterEvery, move: !!prefs.move, moveEvery: prefs.moveEvery, fromHour: prefs.fromHour, toHour: prefs.toHour,
      waterSince: prefs.waterSince || 0, moveSince: prefs.moveSince || 0 };
    const { error } = await sb.rpc('save_push_subscription', { sub, tz_name: tz, prefs_in: p });
    return error ? { ok: false, msg: error.message } : { ok: true };
  };
  C.deletePush = async function (endpoint) {
    if (!sb || C.status !== 'signedIn') return { ok: false };
    const { error } = await sb.rpc('delete_push_subscription', { endpoint_in: endpoint });
    return error ? { ok: false, msg: error.message } : { ok: true };
  };

  /* ---------- auth ---------- */
  C.signIn = async function () {
    if (!sb) return { ok: false, msg: 'Cloud is not configured.' };
    const redirectTo = location.origin + location.pathname;
    const { error } = await sb.auth.signInWithOAuth({ provider: 'github', options: { redirectTo } });
    return error ? { ok: false, msg: error.message } : { ok: true };
  };
  C.signOut = async function () {
    if (!sb) return;
    if (pushTimer) await C.pushNow();
    await sb.auth.signOut();
    writeMeta({});
    await handleSession(null);
  };

  /* ---------- friends ---------- */
  C.maybeRefresh = function () { if (C.status === 'signedIn' && Date.now() - C.friendsAt > 60000) C.refreshFriends(); };
  C.refreshFriends = async function () {
    if (C.status !== 'signedIn' || C.friendsLoading) return;
    C.friendsLoading = true; notify();
    try {
      const me = C.user.id;
      const fr = await sb.from('friendships').select('id, requester, addressee, status, created_at');
      if (fr.error) throw fr.error;
      const rows = fr.data || [];
      const other = f => (f.requester === me ? f.addressee : f.requester);
      const ids = [...new Set(rows.map(other))];
      let profiles = [], progress = [];
      if (ids.length) {
        const [p, g] = await Promise.all([
          sb.from('profiles').select('id, github_login, display_name, avatar_url').in('id', ids),
          sb.from('progress').select('user_id, snapshot, updated_at').in('user_id', ids),
        ]);
        if (p.error) throw p.error;
        if (g.error) throw g.error;
        profiles = p.data || []; progress = g.data || [];
      }
      const P = Object.fromEntries(profiles.map(x => [x.id, x]));
      const G = Object.fromEntries(progress.map(x => [x.user_id, x]));
      const person = id => {
        const p = P[id] || {};
        return { id, login: p.github_login || 'unknown', name: p.display_name || p.github_login || 'Unknown', avatar: p.avatar_url || '' };
      };
      C.friends = rows.filter(f => f.status === 'accepted').map(f => {
        const o = other(f);
        return Object.assign({ fid: f.id, snap: G[o] ? G[o].snapshot : null, updated: G[o] ? G[o].updated_at : null }, person(o));
      });
      C.incoming = rows.filter(f => f.status === 'pending' && f.addressee === me).map(f => Object.assign({ fid: f.id }, person(f.requester)));
      C.outgoing = rows.filter(f => f.status === 'pending' && f.requester === me).map(f => Object.assign({ fid: f.id }, person(f.addressee)));
      C.friendsLoaded = true; C.friendsAt = Date.now(); C.error = null;
    } catch (e) {
      C.error = e.message || String(e);
    }
    C.friendsLoading = false;
    notify();
  };

  C.normalizeLogin = function (raw) {
    let s = String(raw || '').trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?github\.com\//i, '');
    s = s.split(/[/?#\s]/)[0];
    return /^[a-z\d](?:[a-z\d-]{0,38})$/i.test(s) ? s : null;
  };
  const REQ_MSG = {
    sent: 'Friend request sent.',
    accepted: 'They had already invited you. You are now friends!',
    already_friends: 'You are already friends.',
    already_sent: 'Request already sent. Waiting for them to accept.',
    not_found: 'No ARISE player with that GitHub username yet. Send them your invite link!',
    self: 'That’s you. Find a rival!',
  };
  C.sendRequest = async function (raw) {
    const login = C.normalizeLogin(raw);
    if (!login) return { ok: false, msg: 'That doesn’t look like a GitHub username.' };
    const { data, error } = await sb.rpc('send_friend_request', { target_login: login });
    if (error) return { ok: false, msg: error.message };
    await C.refreshFriends();
    return { ok: data === 'sent' || data === 'accepted', msg: REQ_MSG[data] || String(data) };
  };
  C.accept = async function (fid) {
    const { error } = await sb.rpc('accept_friend_request', { req_id: fid });
    if (error) return { ok: false, msg: error.message };
    await C.refreshFriends();
    return { ok: true };
  };
  C.remove = async function (fid) {
    const { error } = await sb.from('friendships').delete().eq('id', fid);
    if (error) return { ok: false, msg: error.message };
    await C.refreshFriends();
    return { ok: true };
  };
  C.inviteLink = () => (C.user && C.user.login ? `${location.origin}${location.pathname}?add=${encodeURIComponent(C.user.login)}` : '');

  // Push whenever the local save really changes.
  E.on(evt => { if (evt.type === 'saved') C.schedulePush(); });
})(window.ARISE);
