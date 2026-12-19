/* ARISE — GitHub backup and sync (optional).
   The game is local-first: everything works offline from localStorage. Connecting GitHub keeps a copy of
   the save in a secret gist on the player's own GitHub account, so it can be restored on a new phone and
   two devices stay in step. There is no server: the app calls GitHub's API directly with a personal access
   token that can only read and write gists. The token stays on this device. */
(function (A) {
  'use strict';
  const E = A.engine;
  const API = 'https://api.github.com';
  const KEY = 'arise.github.v1';
  const FILE = 'arise-save.json';
  const DESC = 'ARISE progress, saved by the ARISE app. Keep this gist secret.';
  const PUSH_DELAY = 8000;
  const CHECK_EVERY = 60e3; // look for changes from another device at most once a minute

  const C = (A.cloud = {
    status: 'off',   // off | connected | expired
    user: null,      // { login, name, avatar }
    gistUrl: '',
    sync: { state: 'idle', at: null, error: null }, // idle | pending | syncing | offline | error | conflict
    conflict: null,
  });

  let pushTimer = null, adopting = false, busy = false, lastCheck = 0;
  const subs = [];
  C.on = fn => subs.push(fn);
  const notify = () => subs.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
  const setSync = (state, error = null) => { C.sync = { state, error, at: state === 'idle' ? Date.now() : C.sync.at }; notify(); };

  // { token, login, name, avatar, gistId, version (gist revision last synced), syncedAt (save updatedAt last synced) }
  const readMeta = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const writeMeta = m => { try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (e) {} };
  function load() {
    const m = readMeta();
    C.status = m.token ? (m.expired ? 'expired' : 'connected') : 'off';
    C.user = m.token ? { login: m.login, name: m.name, avatar: m.avatar } : null;
    C.gistUrl = m.gistUrl || '';
  }

  // GitHub's page for a new token, filled in: gists read/write only, no expiry.
  C.tokenUrl = function () {
    const d = new Date(), p = n => String(n).padStart(2, '0');
    return 'https://github.com/settings/personal-access-tokens/new?' + new URLSearchParams({
      name: `ARISE ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}${p(d.getMinutes())}`,
      description: 'Lets the ARISE app save your progress to a secret gist. It can only read and write gists.',
      expires_in: 'none',
      gists: 'write',
    });
  };

  /* ---------- GitHub API ---------- */
  function friendly(status, msg) {
    if (/not accessible by personal access token|resource not accessible/i.test(msg || '')) return 'This GitHub key can’t save gists. Create a new one with the “Create key on GitHub” button.';
    if (status === 403 && /rate limit/i.test(msg || '')) return 'GitHub is busy. Try again in a few minutes.';
    return `GitHub error ${status}${msg ? `: ${msg}` : ''}`;
  }
  async function gh(path, opts = {}) {
    const token = opts.token || readMeta().token;
    const res = await fetch(API + path, {
      method: opts.method || 'GET', cache: 'no-store',
      headers: Object.assign({ Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' }, opts.body ? { 'Content-Type': 'application/json' } : {}),
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    if (res.status === 401) throw Object.assign(new Error('Your GitHub key expired or was deleted. Connect again.'), { auth: true });
    if (!res.ok) {
      let msg = '';
      try { msg = (await res.json()).message || ''; } catch (e) {}
      throw Object.assign(new Error(friendly(res.status, msg)), { status: res.status });
    }
    return res.json();
  }
  // Same save on both sides? The timestamp alone could collide, so compare a few totals too.
  const sameSave = (a, b) => !!a && !!b && a.updatedAt === b.updatedAt && a.xp === b.xp && a.coins === b.coins && a.log.length === b.log.length;
  const versionOf = g => (g && g.history && g.history[0] && g.history[0].version) || null;

  async function findGist() {
    for (let page = 1; page <= 5; page++) {
      const list = await gh(`/gists?per_page=100&page=${page}`);
      const g = list.find(x => x.files && x.files[FILE]);
      if (g) return g.id;
      if (list.length < 100) break;
    }
    return null;
  }
  async function loadRemote(id) {
    let g;
    try { g = await gh(`/gists/${id}`); } catch (e) { if (e.status === 404) return null; throw e; }
    const f = g.files && g.files[FILE];
    if (!f) return null;
    let text = f.content;
    if (f.truncated) text = await (await fetch(f.raw_url, { cache: 'no-store' })).text(); // big saves come separately
    let save = null;
    try { save = JSON.parse(text); } catch (e) {}
    if (!save || save.v !== 1 || !Array.isArray(save.log)) save = null;
    return { id: g.id, url: g.html_url, version: versionOf(g), save };
  }
  async function remoteVersion(id) {
    try { const c = await gh(`/gists/${id}/commits?per_page=1`); return (c[0] && c[0].version) || null; }
    catch (e) { if (e.status === 404) return null; throw e; }
  }

  function fail(e) {
    if (e && e.auth) {
      const m = readMeta(); m.expired = true; writeMeta(m); load();
      setSync('error', e.message);
    } else if (!navigator.onLine) setSync('offline');
    else setSync('error', (e && e.message) || String(e));
  }
  function record(patch) { const m = Object.assign(readMeta(), patch); writeMeta(m); C.gistUrl = m.gistUrl || C.gistUrl; }

  /* ---------- connect ---------- */
  C.connect = async function (raw) {
    const token = String(raw || '').trim();
    if (!/^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/.test(token)) return { ok: false, msg: 'That doesn’t look like a GitHub key. It starts with github_pat_.' };
    if (!navigator.onLine) return { ok: false, msg: 'You’re offline. Connect when you have internet.' };
    const before = readMeta();
    try {
      const u = await gh('/user', { token });
      const same = before.login === u.login; // reconnecting the same account keeps the sync history
      writeMeta({ token, login: u.login, name: u.name || u.login, avatar: u.avatar_url || '',
        gistId: same ? before.gistId : null, gistUrl: same ? before.gistUrl : '', version: same ? before.version : null, syncedAt: same ? before.syncedAt : null });
      if (!readMeta().gistId) record({ gistId: await findGist() });
    } catch (e) {
      writeMeta(before); load();
      return { ok: false, msg: e.auth ? 'GitHub didn’t accept that key. Copy it again, or create a new one.' : (e && e.message) || String(e) };
    }
    load(); notify();
    await reconcile();
    return { ok: true };
  };
  C.disconnect = async function () {
    if (pushTimer && C.status === 'connected') await C.pushNow();
    writeMeta({}); load();
    C.conflict = null;
    setSync('idle');
  };

  /* ---------- sync ---------- */
  // Compare this device with GitHub and do the right thing: restore, upload, or ask.
  async function reconcile() {
    if (C.status !== 'connected' || busy) return;
    if (!navigator.onLine) { setSync('offline'); return; }
    busy = true; lastCheck = Date.now();
    setSync('syncing');
    let next = null;
    try {
      const S = E.state, meta = readMeta();
      const remote = meta.gistId ? await loadRemote(meta.gistId) : null;
      if (!remote) {
        record({ gistId: null, gistUrl: '', version: null });
        next = S.profile.onboarded ? 'push' : 'idle';
      } else {
        record({ gistUrl: remote.url });
        const cloud = remote.save, localTs = S.updatedAt || 0, cloudTs = cloud ? cloud.updatedAt || 0 : -1;
        const hasProgress = S.profile.onboarded && (S.log.length > 0 || S.xp > 0);
        const remoteChanged = remote.version !== meta.version;
        if (cloud && !hasProgress) adopt(cloud, remote.version);
        else if (sameSave(cloud, S)) { record({ version: remote.version, syncedAt: localTs }); next = 'idle'; }
        else if (meta.version && !remoteChanged) next = 'push';                                // only this device changed
        else if (cloud && meta.version && localTs === meta.syncedAt) adopt(cloud, remote.version); // only GitHub changed
        else {                                                                                 // both changed, or first time here
          C.conflict = {
            cloud, version: remote.version, cloudTs, localTs,
            cloudLevel: cloud ? E.levelInfo(cloud.xp || 0).level : 0, localLevel: E.level(),
            cloudName: (cloud && cloud.profile && cloud.profile.name) || '', localName: S.profile.name,
          };
          next = 'conflict';
        }
      }
    } catch (e) { fail(e); }
    busy = false;
    if (next === 'push') await C.pushNow();
    else if (next) setSync(next);
  }
  function adopt(cloud, version) {
    adopting = true;
    try { E.replaceState(cloud); } finally { adopting = false; }
    record({ version, syncedAt: E.state.updatedAt || 0 });
    setSync('idle');
    if ((E.state.updatedAt || 0) !== (cloud.updatedAt || 0)) C.schedulePush(); // closing past days changed it: send that back
  }
  C.resolveConflict = async function (choice) {
    const c = C.conflict;
    if (!c) return;
    C.conflict = null;
    if (choice === 'cloud' && c.cloud) adopt(c.cloud, c.version);
    else { record({ version: c.version }); await C.pushNow(); } // overwrite the GitHub copy
    notify();
  };

  C.schedulePush = function () {
    if (C.status !== 'connected' || C.conflict || adopting) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => C.pushNow(), PUSH_DELAY);
    if (C.sync.state !== 'syncing') setSync('pending');
  };
  C.pushNow = async function () {
    clearTimeout(pushTimer); pushTimer = null;
    if (C.status !== 'connected' || C.conflict || !E.state.profile.onboarded) return;
    if (busy) { C.schedulePush(); return; }
    if (!navigator.onLine) { setSync('offline'); return; }
    busy = true;
    setSync('syncing');
    let recheck = false;
    try {
      const meta = readMeta();
      let id = meta.gistId;
      if (id) {
        const v = await remoteVersion(id);
        if (!v) id = null;                            // the gist was deleted: make a new one
        else if (v !== meta.version) recheck = true;  // another device saved first: compare before overwriting
      }
      if (!recheck) {
        const S = E.state, ts = S.updatedAt || Date.now();
        const files = { [FILE]: { content: JSON.stringify(S) } };
        const g = id ? await gh(`/gists/${id}`, { method: 'PATCH', body: { description: DESC, files } })
          : await gh('/gists', { method: 'POST', body: { description: DESC, public: false, files } });
        record({ gistId: g.id, gistUrl: g.html_url, version: versionOf(g), syncedAt: ts });
        setSync('idle');
      }
    } catch (e) { fail(e); }
    busy = false;
    if (recheck) await reconcile();
  };
  C.syncNow = () => (C.status === 'connected' ? reconcile() : null);

  load();
  C.init = function () { if (C.status === 'connected') reconcile(); };

  // Upload whenever the local save really changes; check for other devices when the app comes back.
  E.on(evt => { if (evt.type === 'saved') C.schedulePush(); });
  window.addEventListener('online', () => { if (['offline', 'pending', 'error'].includes(C.sync.state)) reconcile(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && pushTimer) C.pushNow();
    else if (document.visibilityState === 'visible' && Date.now() - lastCheck > CHECK_EVERY && !pushTimer) reconcile();
  });
})(window.ARISE);
