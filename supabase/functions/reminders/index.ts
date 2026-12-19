// ARISE reminders Edge Function (Supabase, Deno).
// Called every 15 minutes by pg_cron (supabase/reminders.sql). For every push subscription it reads the
// player's progress card and their friends' cards, decides what to send (logic.ts) and sends Web Push.
// Deploy: supabase functions deploy reminders --no-verify-jwt   (it checks its own x-cron-secret header)
// Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, CRON_SECRET (see SETUP.md Part 3).
import { createClient } from 'jsr:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';
import { decide } from './logic.ts';
import type { Friend, Snapshot, State } from './logic.ts';

const env = (k: string): string => Deno.env.get(k) ?? '';
const CRON_SECRET = env('CRON_SECRET');
webpush.setVapidDetails(env('VAPID_SUBJECT') || 'mailto:admin@example.com', env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'));

type SubRow = { endpoint: string; user_id: string; subscription: { endpoint: string; keys: { p256dh: string; auth: string } }; tz: string; prefs: Record<string, unknown>; state: State };

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

function chunks<T>(arr: T[], n = 150): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

Deno.serve(async req => {
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  if (!CRON_SECRET || !safeEqual(req.headers.get('x-cron-secret') ?? '', CRON_SECRET)) return json({ error: 'forbidden' }, 403);

  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const { data: subRows, error } = await db.from('push_subscriptions').select('endpoint, user_id, subscription, tz, prefs, state');
  if (error) return json({ error: error.message }, 500);
  const subs = (subRows ?? []) as SubRow[];
  if (!subs.length) return json({ subs: 0, sent: 0, removed: 0 });

  // Accepted friendships of everyone with a subscription.
  const owners = [...new Set(subs.map(s => s.user_id))];
  const friendsOf = new Map<string, Set<string>>();
  const link = (a: string, b: string) => { if (!friendsOf.has(a)) friendsOf.set(a, new Set()); friendsOf.get(a)!.add(b); };
  for (const part of chunks(owners)) {
    const list = part.join(',');
    const { data, error: e } = await db.from('friendships').select('requester, addressee')
      .eq('status', 'accepted').or(`requester.in.(${list}),addressee.in.(${list})`);
    if (e) return json({ error: e.message }, 500);
    for (const f of data ?? []) { link(f.requester, f.addressee); link(f.addressee, f.requester); }
  }

  // Progress cards and names for owners and their friends.
  const people = [...new Set([...owners, ...[...friendsOf.values()].flatMap(s => [...s])])];
  const snaps = new Map<string, Snapshot>(), names = new Map<string, string>();
  for (const part of chunks(people)) {
    const [g, p] = await Promise.all([
      db.from('progress').select('user_id, snapshot').in('user_id', part),
      db.from('profiles').select('id, github_login, display_name').in('id', part),
    ]);
    if (g.error) return json({ error: g.error.message }, 500);
    if (p.error) return json({ error: p.error.message }, 500);
    for (const r of g.data ?? []) snaps.set(r.user_id, r.snapshot as Snapshot);
    for (const r of p.data ?? []) names.set(r.id, r.display_name || r.github_login || 'A friend');
  }

  const now = new Date();
  let sent = 0, removed = 0, failed = 0;
  for (const s of subs) {
    const friends: Friend[] = [...(friendsOf.get(s.user_id) ?? [])].map(id => ({ id, name: names.get(id) ?? 'A friend', snap: snaps.get(id) ?? null }));
    const { messages, state } = decide({ now, tz: s.tz, prefs: s.prefs ?? {}, state: s.state ?? {}, snap: snaps.get(s.user_id) ?? null, friends });
    let gone = false;
    for (const m of messages) {
      try {
        await webpush.sendNotification(s.subscription, JSON.stringify(m), { TTL: 4 * 3600, urgency: 'normal', topic: m.tag });
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) { gone = true; break; } // the browser dropped this subscription
        failed++;
        console.error('push failed', code, (e as Error).message);
      }
    }
    if (gone) {
      await db.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
      removed++;
    } else if (JSON.stringify(state) !== JSON.stringify(s.state ?? {})) {
      await db.from('push_subscriptions').update({ state }).eq('endpoint', s.endpoint);
    }
  }
  return json({ subs: subs.length, sent, removed, failed });
});
