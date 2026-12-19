/* ARISE — reminders.
   Two layers:
   1. Local (offline): timers fire a notification at your chosen times while the app is open or in
      the background. When you open the app after a reminder time, you get an in-app notice instead.
      Water and move reminders repeat every few minutes (your choice) inside your active hours.
   2. Cloud push (optional): with Supabase + VAPID configured and GitHub sign-in, the device subscribes
      to Web Push and a scheduled Edge Function sends reminders even when the app is closed. */
(function (A) {
  'use strict';
  const E = A.engine, U = A.util, C = A.cloud;
  const cfg = window.ARISE_CONFIG || {};
  const SENT_KEY = 'arise.notified', AHEAD_KEY = 'arise.ahead';
  const ICON = 'icons/icon-192.png', BADGE = 'icons/badge-72.png';

  const R = (A.reminders = {
    supported: 'Notification' in window && 'serviceWorker' in navigator && window.isSecureContext,
    pushActive: false,
    pushError: null,
    onInApp: null,   // UI hook: show an in-app notice instead of a system notification
    onChange: null,  // UI hook: re-render settings
  });
  R.pushConfigured = () => !!(C.configured && cfg.vapidPublicKey && 'PushManager' in window);
  R.permission = () => (R.supported ? Notification.permission : 'unsupported');
  const prefs = () => E.state.profile.reminders;
  const changed = () => { if (R.onChange) R.onChange(); };

  const readSent = () => { try { return JSON.parse(localStorage.getItem(SENT_KEY)) || {}; } catch (e) { return {}; } };
  const writeSent = s => { try { localStorage.setItem(SENT_KEY, JSON.stringify(s)); } catch (e) {} };

  const durText = ms => { const m = Math.max(1, Math.round(ms / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; };
  // Today's active hours for the repeating reminders, as timestamps.
  function activeHours(p, now = new Date()) {
    const d0 = () => new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return { start: d0().setHours(p.fromHour), end: d0().setHours(p.toHour) };
  }

  function untilMidnightText() {
    const n = new Date(), mins = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1) - n) / 60000);
    if (mins < 90) return `${mins} minutes`;
    const h = Math.round(mins / 60);
    return `${h} hour${h === 1 ? '' : 's'}`;
  }

  // What to say right now, or null when the reminder isn't needed any more.
  R.message = function (kind) {
    const S = E.state;
    if (!S.profile.onboarded) return null;
    if (kind === 'streak') {
      const st = E.streak();
      if (E.todayCounts() || st < 1) return null;
      return { title: `🔥 Your ${st}-day streak ends in ${untilMidnightText()}`, body: `Train ${E.STREAK_MIN} minutes before midnight to keep it alive.`, tag: 'arise-streak' };
    }
    if (kind === 'quest') {
      const left = E.quests().list.filter(q => !q.done);
      if (!left.length) return null;
      return { title: '✦ Daily Quest awaits', body: `${left.length} objective${left.length === 1 ? '' : 's'} left: ${left.map(q => q.name).join(', ')}. They reset at midnight.`, tag: 'arise-quest' };
    }
    if (kind === 'water') {
      const w = E.rec(U.dayKey()).water || 0;
      if (w >= A.WATER_GOAL) return null;
      return { title: '💧 Hydration check', body: `${w} of ${A.WATER_GOAL} glasses today. Drink a glass of water and log it.`, tag: 'arise-water', url: './#recover' };
    }
    if (kind === 'move') {
      const moved = E.movedAt(), start = activeHours(prefs()).start;
      const body = moved >= start
        ? `Nothing logged for ${durText(Date.now() - moved)}. Stand up and walk or stretch for a few minutes, then log it.`
        : 'Stand up and walk or stretch for a few minutes. Log it to reset this timer.';
      return { title: '🚶 Time to move', body, tag: 'arise-move', url: './#train' };
    }
    return null;
  };

  const swReady = () => Promise.race([navigator.serviceWorker.ready, new Promise((_, rej) => setTimeout(() => rej(new Error('Service worker not ready')), 4000))]);
  async function show(m) {
    try {
      const reg = await swReady();
      await reg.showNotification(m.title, { body: m.body, tag: m.tag, icon: ICON, badge: BADGE, data: { url: m.url || './' } });
      return true;
    } catch (e) {
      try { new Notification(m.title, { body: m.body, icon: ICON }); return true; } catch (e2) { return false; }
    }
  }

  // Fire a reminder once per day. In-app notice if the app is on screen, system notification otherwise.
  R.check = function (kind) {
    const day = U.dayKey(), sent = readSent();
    if (sent[kind] === day) return;
    const m = R.message(kind);
    if (!m) return;
    sent[kind] = day;
    writeSent(sent);
    if (document.visibilityState === 'visible' && R.onInApp) R.onInApp(m);
    else if (R.permission() === 'granted') show(m);
  };

  // When the next water or move reminder is due: the interval after the last glass / movement /
  // reminder, but not before your active hours start. null when none is due today.
  R.nextDue = function (kind, now = Date.now()) {
    const p = prefs();
    if (!p.enabled || !p[kind] || !E.state.profile.onboarded) return null;
    const rec = E.rec(U.dayKey());
    if (kind === 'water' && (rec.water || 0) >= A.WATER_GOAL) return null;
    const { start, end } = activeHours(p, new Date(now));
    const last = kind === 'water' ? rec.waterAt || 0 : E.movedAt();
    const due = Math.max(last, readSent()[kind + 'At'] || 0, p[kind + 'Since'] || 0, start) + p[kind + 'Every'] * 60e3;
    return due < end ? due : null;
  };
  R.fire = function (kind) {
    const sent = readSent();
    sent[kind + 'At'] = Date.now();
    writeSent(sent);
    const m = R.message(kind);
    if (!m) return;
    if (document.visibilityState === 'visible' && R.onInApp) R.onInApp(m);
    else if (R.permission() === 'granted') show(m);
  };

  let timers = [];
  R.schedule = function () {
    timers.forEach(clearTimeout);
    timers = [];
    const p = prefs();
    if (!p.enabled || !E.state.profile.onboarded) return;
    const now = new Date();
    const at = h => new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, 0, 0) - now;
    [['streak', p.streak, p.streakHour], ['quest', p.quest, p.questHour]].forEach(([kind, on, hour]) => {
      if (!on) return;
      const ms = at(hour);
      if (ms > 0) {
        // The cloud sends these when push is active; the local timer then only covers the app-open case.
        timers.push(setTimeout(() => { if (!R.pushActive || document.visibilityState === 'visible') R.check(kind); }, ms));
      } else if (ms > -3 * 3600e3 && document.visibilityState === 'visible') {
        R.check(kind); // opened the app after the reminder time: in-app notice
      }
    });
    // With push active the server sends these, so the app doesn't repeat them.
    if (!R.pushActive) ['water', 'move'].forEach(kind => {
      const due = R.nextDue(kind);
      if (due != null) timers.push(setTimeout(() => { R.fire(kind); R.schedule(); }, Math.max(1000, due - Date.now())));
    });
  };
  // A glass of water or a workout moves the next reminder back.
  let again = 0;
  E.on(ev => { if (ev.type === 'change') { clearTimeout(again); again = setTimeout(R.schedule, 500); } });

  /* ---------- permission & push ---------- */
  function b64ToU8(b64) {
    const pad = '='.repeat((4 - (b64.length % 4)) % 4);
    const s = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(s, c => c.charCodeAt(0));
  }
  const sameKey = (buf, u8) => { if (!buf) return false; const a = new Uint8Array(buf); return a.length === u8.length && a.every((v, i) => v === u8[i]); };

  R.enable = async function () {
    if (!R.supported) return { ok: false, msg: 'Notifications need the installed app opened over https (for example your GitHub Pages link). On iPhone, Add to Home Screen first (iOS 16.4+).' };
    let p = Notification.permission;
    if (p === 'default') p = await Notification.requestPermission();
    if (p !== 'granted') return { ok: false, msg: p === 'denied' ? 'Notifications are blocked. Allow them for this site in your browser or phone settings, then try again.' : 'Permission was not granted.' };
    E.setReminders({ enabled: true });
    await R.sync();
    return { ok: true };
  };
  R.disable = async function () {
    E.setReminders({ enabled: false });
    await R.unsubscribePush();
    R.schedule();
  };
  R.test = () => show({ title: 'ARISE', body: 'Notifications are working. The System will remind you.', tag: 'arise-test' });

  R.subscribePush = async function () {
    R.pushError = null;
    const p = prefs();
    if (!(R.pushConfigured() && C.status === 'signedIn' && R.permission() === 'granted' && p.enabled)) { R.pushActive = false; changed(); return; }
    try {
      const reg = await swReady();
      const key = b64ToU8(cfg.vapidPublicKey);
      let sub = await reg.pushManager.getSubscription();
      if (sub && !sameKey(sub.options && sub.options.applicationServerKey, key)) { await sub.unsubscribe(); sub = null; }
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      const tz = (Intl.DateTimeFormat().resolvedOptions().timeZone) || 'UTC';
      const r = await C.savePush(sub.toJSON(), tz, p);
      R.pushActive = r.ok;
      if (!r.ok) R.pushError = r.msg;
    } catch (e) {
      R.pushActive = false;
      R.pushError = e.message || String(e);
    }
    R.schedule();
    changed();
  };
  R.unsubscribePush = async function () {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg && (await reg.pushManager.getSubscription());
      if (sub) {
        if (C.status === 'signedIn') await C.deletePush(sub.endpoint);
        await sub.unsubscribe();
      }
    } catch (e) {}
    R.pushActive = false;
    R.schedule();
    changed();
  };

  // Re-apply everything after a settings change, sign-in, or app start.
  R.sync = async function () {
    R.schedule();
    if (prefs().enabled) await R.subscribePush();
    else changed();
  };

  // Drop this device's push subscription from the server before the session ends.
  const signOut = C.signOut;
  C.signOut = async function () { await R.unsubscribePush(); return signOut.apply(C, arguments); };

  /* ---------- "a friend passed you" while the app is open (the server does it when push is active) ---------- */
  function weekOf(snap) {
    if (!snap || !Array.isArray(snap.days)) return 0;
    const cutoff = U.addDays(U.dayKey(), -6);
    return snap.days.filter(x => x && typeof x.d === 'string' && x.d >= cutoff).reduce((a, x) => a + (Number.isFinite(+x.m) ? +x.m : 0), 0);
  }
  function checkFriends() {
    const p = prefs();
    if (!C.friendsLoaded || !E.state.profile.onboarded) return;
    const mine = E.weekMinutes(), today = U.dayKey();
    const ahead = C.friends.filter(f => f.snap && weekOf(f.snap) > mine);
    let prev = null;
    try { prev = JSON.parse(localStorage.getItem(AHEAD_KEY)); } catch (e) {}
    try { localStorage.setItem(AHEAD_KEY, JSON.stringify({ day: today, ids: ahead.map(f => f.id) })); } catch (e) {}
    if (!prev || !Array.isArray(prev.ids) || prev.day < U.addDays(today, -1)) return; // first look, or too old to compare
    if (!p.enabled || !p.friends || R.pushActive) return;
    const passed = ahead.filter(f => !prev.ids.includes(f.id));
    if (!passed.length || !R.onInApp) return;
    const f = passed[0], more = passed.length - 1;
    R.onInApp({ tag: 'arise-friend', title: `⚔ ${f.name}${more ? ` and ${more} other${more > 1 ? 's' : ''}` : ''} passed you this week (${weekOf(f.snap)} vs your ${mine} min)` });
  }

  let lastStatus = null, lastFriendsAt = 0;
  C.on(() => {
    if (C.status !== lastStatus) { lastStatus = C.status; if (C.status === 'signedIn' || C.status === 'signedOut') R.sync(); }
    if (C.friendsAt && C.friendsAt !== lastFriendsAt) { lastFriendsAt = C.friendsAt; checkFriends(); }
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') R.schedule(); });
})(window.ARISE);
