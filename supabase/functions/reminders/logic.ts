// ARISE reminders: pure decision logic (no I/O), so it can be tested on its own.
// Given the time, one device's timezone and settings, the player's progress card and their
// friends' cards, it returns the notifications to send now and the updated "already sent" state.

export const STREAK_MIN = 20;          // minutes that keep a streak alive (js/engine.js STREAK_MIN)
export const DAILY_QUESTS = 3;         // objectives issued each day
const FRIEND_ALERTS_PER_DAY = 2;
const QUIET_BEFORE = 8, QUIET_AFTER = 22; // friend alerts only between 08:00 and 21:59 local time
export const WATER_GOAL = 8;           // glasses a day (js/data.js WATER_GOAL): water reminders stop there
const SLACK = 3 * 60e3;                // the job runs every 15 minutes: send if due within 3 minutes

export type Prefs = {
  streak?: boolean; streakHour?: number; quest?: boolean; questHour?: number; friends?: boolean;
  water?: boolean; waterEvery?: number; move?: boolean; moveEvery?: number; fromHour?: number; toHour?: number;
  waterSince?: number; moveSince?: number; // when each was switched on (ms): the first reminder counts from then
};
export type DayMin = { d: string; m: number };
export type Snapshot = {
  day?: string; today?: number; questsLeft?: number; lastActive?: string | null;
  streak?: number; days?: DayMin[]; at?: number;
  water?: number; waterAt?: number; movedAt?: number; // glasses today, last glass, last logged movement (ms)
};
export type State = { streak?: string; quest?: string; ahead?: string[]; aheadDay?: string; fDay?: string; fCount?: number; waterAt?: number; moveAt?: number };
export type Friend = { id: string; name: string; snap?: Snapshot | null };
export type Message = { title: string; body: string; tag: string; url: string };
export type Input = { now: Date; tz: string; prefs: Prefs; state: State | null; snap: Snapshot | null; friends: Friend[] };

const num = (x: unknown): number => (Number.isFinite(Number(x)) ? Number(x) : 0);
const clampHour = (h: unknown, def: number, lo: number, hi: number): number => {
  const v = Math.round(Number(h));
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def;
};

// The local calendar day, hour and minute in an IANA timezone.
export function localParts(now: Date, tz: string): { day: string; hour: number; minute: number } {
  let f: Intl.DateTimeFormat;
  try {
    f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  } catch {
    f = new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  }
  const p: Record<string, string> = {};
  for (const part of f.formatToParts(now)) p[part.type] = part.value;
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) % 24, minute: Number(p.minute) };
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

// Active minutes over the last 7 days ending today: the same window as the in-app leaderboard.
export function weekMinutes(snap: Snapshot | null | undefined, today: string): number {
  if (!snap || !Array.isArray(snap.days)) return 0;
  const from = addDays(today, -6);
  return snap.days.filter(x => x && typeof x.d === 'string' && x.d >= from && x.d <= today).reduce((a, x) => a + num(x.m), 0);
}

function duration(ms: number): string {
  const m = Math.max(1, Math.round(ms / 60000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
}

function timeLeft(hour: number, minute: number): string {
  const mins = (24 - hour) * 60 - minute;
  if (mins < 90) return `${mins} minutes`;
  const h = Math.round(mins / 60);
  return `${h} hour${h === 1 ? '' : 's'}`;
}

export function decide(input: Input): { messages: Message[]; state: State } {
  const { now, tz, snap } = input;
  const prefs = input.prefs || {};
  const state: State = { ...(input.state || {}) };
  const messages: Message[] = [];
  if (!snap) return { messages, state };

  const { day, hour, minute } = localParts(now, tz);
  const yest = addDays(day, -1);
  const fresh = snap.day === day;                 // card written today (local time)
  const todayMin = fresh ? num(snap.today) : 0;
  const seenRecently = !snap.at || now.getTime() - num(snap.at) < 14 * 864e5;

  // 1. Streak about to end: active yesterday, not enough today, past the chosen hour.
  const sHour = clampHour(prefs.streakHour, 22, 12, 23);
  if (prefs.streak !== false && state.streak !== day && hour >= sHour) {
    state.streak = day;
    // lastActive is today once today counts (or a freeze covered it); yesterday means the streak is at risk.
    if (snap.lastActive === yest && todayMin < STREAK_MIN) {
      const n = Math.max(1, num(snap.streak));
      messages.push({
        title: `🔥 Your ${n}-day streak ends in ${timeLeft(hour, minute)}`,
        body: `Train ${STREAK_MIN - todayMin} more minutes before midnight to keep it alive.`,
        tag: 'arise-streak', url: './',
      });
    }
  }

  // 2. Daily Quest nudge: objectives left after the chosen hour (skip players gone for 2+ weeks).
  const qHour = clampHour(prefs.questHour, 18, 5, 23);
  if (prefs.quest !== false && state.quest !== day && hour >= qHour) {
    state.quest = day;
    const left = fresh ? Math.max(0, Math.round(num(snap.questsLeft))) : DAILY_QUESTS;
    if (left > 0 && seenRecently) {
      messages.push({
        title: '✦ Daily Quest awaits',
        body: `${left} objective${left === 1 ? '' : 's'} left today. They reset at midnight.`,
        tag: 'arise-quest', url: './',
      });
    }
  }

  // 3. A friend passed you on the weekly leaderboard.
  if (prefs.friends !== false && hour >= QUIET_BEFORE && hour < QUIET_AFTER) {
    const mine = weekMinutes(snap, day);
    const active = input.friends.filter(f => f.snap && (!f.snap.at || now.getTime() - num(f.snap.at) < 3 * 864e5));
    const ahead = active.filter(f => weekMinutes(f.snap, day) > mine).map(f => f.id).sort();
    const known = Array.isArray(state.ahead) && state.aheadDay && state.aheadDay >= yest;
    const passed = known ? active.filter(f => ahead.includes(f.id) && !state.ahead!.includes(f.id)) : [];
    if (state.fDay !== day) { state.fDay = day; state.fCount = 0; }
    if (passed.length && num(state.fCount) < FRIEND_ALERTS_PER_DAY) {
      const f = passed[0], more = passed.length - 1, theirs = weekMinutes(f.snap, day);
      state.fCount = num(state.fCount) + 1;
      messages.push({
        title: `⚔ ${f.name}${more ? ` and ${more} other${more > 1 ? 's' : ''}` : ''} passed you`,
        body: `${f.name}: ${theirs} min this week. You: ${mine} min. Time to train.`,
        tag: 'arise-friend', url: './',
      });
    }
    state.ahead = ahead;
    state.aheadDay = day;
  }

  // 4 and 5. Repeating reminders inside the player's active hours: drink water (until the daily goal)
  // and move. Each repeats every N minutes after the last glass / logged movement / reminder.
  const from = clampHour(prefs.fromHour, 8, 0, 22), to = clampHour(prefs.toHour, 22, from + 1, 24);
  if (hour >= from && hour < to && seenRecently) {
    const nowMs = now.getTime();
    const start = nowMs - ((hour - from) * 60 + minute) * 60e3; // when today's active hours began
    const every = (v: unknown) => clampHour(v, 60, 15, 240) * 60e3;
    const due = (last: number, gap: number) => nowMs - Math.max(last, start) >= gap - SLACK;
    const waterLast = Math.max(fresh ? num(snap.waterAt) : 0, num(state.waterAt), num(prefs.waterSince));

    const glasses = fresh ? num(snap.water) : 0;
    if (prefs.water === true && glasses < WATER_GOAL && due(waterLast, every(prefs.waterEvery))) {
      state.waterAt = nowMs;
      messages.push({
        title: '💧 Hydration check',
        body: `${glasses} of ${WATER_GOAL} glasses today. Drink a glass of water and log it.`,
        tag: 'arise-water', url: './#recover',
      });
    }
    const moved = num(snap.movedAt);
    if (prefs.move === true && due(Math.max(moved, num(state.moveAt), num(prefs.moveSince)), every(prefs.moveEvery))) {
      state.moveAt = nowMs;
      messages.push({
        title: '🚶 Time to move',
        body: moved >= start
          ? `Nothing logged for ${duration(nowMs - moved)}. Stand up and walk or stretch for a few minutes, then log it.`
          : 'Stand up and walk or stretch for a few minutes. Log it to reset this timer.',
        tag: 'arise-move', url: './#train',
      });
    }
  }

  return { messages, state };
}
