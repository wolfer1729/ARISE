# ARISE: Fitness Leveling System

A leveling-system RPG for real life. Every workout, sport or walk earns **coins and XP**. Junk food **costs coins**. Spend coins on **weapons, artifacts, items and auras**. The System decides your **class**, **level** and **rank** from what you actually do.

- **100% offline on your device.** It's an installable PWA: no build step, no server, no tracking. Your save lives in the browser's local storage.
- **Optional GitHub login** for cloud backup, multi-device sync and **friends with leaderboards** (free Supabase backend). Step-by-step setup guides for GitHub and Google Health are built into the app: **Journal → Settings → How to connect** (full details in [SETUP.md](SETUP.md)).
- **Hosted from git.** Push to GitHub and turn on GitHub Pages. That's the whole deployment.
- **System window interface:** angular gunmetal frames with raised tabs, vents and a glowing channel, a turning rune circle behind pop-ups and an animated background, all tinted by your aura colour.

## Features

| | |
|---|---|
| **Activity logging** | 33 activities across Strength, Cardio, Sports & Play, Mind & Body and Outdoor, plus steps and custom activities. Duration slider, 4 intensity levels, and a live preview of coins, XP, Rift damage and kcal before you log. |
| **Junk-food penalties** | 22 common junk foods (soda, burgers, pizza, samosa, mithai, beer…) plus a custom option. The penalty scales with calories, unhealthiness (1–10), portion size and bingeing. It shows how many minutes of running would earn the coins back. |
| **Meals & recovery** | Breakfast, lunch and dinner count as healthy by default; you only log junk, and it replaces the meal you pick. Each healthy meal pays coins, XP and VIT at midnight. Water tracking. Logging 7–9.5 h of sleep gives a "Well Rested" +10% XP buff. |
| **Stats** | STR, AGI, END, VIT, MND grow from what you do, each with a real effect: Rift damage, crit chance, bonus coins, junk resistance, bonus XP. Plus 3 free points per level. |
| **Classes (decided by the System)** | 12 class lines picked from your training mix (Warrior, Rogue, Ranger, Monk, Duelist, Vanguard, Spellblade, Scout, Acrobat, Wanderer, Adventurer…). Each evolves at Lv 20 and Lv 50 and gives bonus coins for matching training. |
| **Levels & ranks** | Levels 1–100. Ranks E → D → C → B → A → S → SS each need a level **and** a Rank Trial (streak, weekly minutes, junk-free days, Rifts cleared). |
| **Daily Quests** | Three daily objectives (training minutes scale with level, hydration, and a rotating bonus quest) plus a completion bonus. Unclaimed rewards are auto-claimed at midnight. |
| **Vow of Discipline** | A no-junk day pays out at midnight. |
| **Weekly Rifts** | A boss themed on a bad habit (Couch Behemoth, Sugar Wraith, Doomscroll Lich…) spawns every Monday. Workouts deal damage and junk food heals it. Clear it by Sunday for coins, XP and loot. |
| **Shop** | 16 weapons and 15 artifacts across Common → Mythic, gated by rank, with real perks. Consumables: Elixir (2× XP), Streak Freeze, Cheat Meal Scroll, Rift Bomb, Tome of Rebirth. 6 auras re-theme the UI. |
| **Streaks & penalties** | 20+ active minutes keeps your streak (+1% coins per day, up to +30%). Hardcore mode charges coins for idle days. Streak Freeze and the Hourglass artifact protect a streak. |
| **Body metrics & goals** | Log weight, waist and resting heart rate. Trend charts (30 d / 90 d / all, with a goal line and table view), a goal per metric with a progress bar, a weekly check-in reward, and 12 milestones that grant titles (first 2/5/10 kg moved, half-way, waist −3/−8 cm, resting HR −3/−8 bpm, under 60 bpm, goal reached…). Never shared with friends. |
| **Google Health import** | Optional: connect Google Health to pull in today's and yesterday's steps and workouts (phone steps through Health Connect, Fitbit, Pixel Watch) automatically. Intensity comes from heart rate, and nothing is double-counted. Runs in the browser with a read-only token. |
| **Reminders** | Streak warning ("Your 6-day streak ends in 2 hours") at a time you pick, a Daily Quest nudge, "a friend passed you" on the weekly leaderboard, and optional repeating water and move reminders (every 30 min to 3 h, within the hours you choose). They work while the app is open, and with the optional push server (Supabase Edge Function + cron) even when it's closed. |
| **Achievements & titles** | 41 achievements. Many unlock titles shown under your name. |
| **Journal** | 5-week activity heat calendar, records, body trends, full history, undo for today's entries, JSON export and import. |
| **Friends (optional)** | Sign in with GitHub, add friends by GitHub username or invite link, and see level/week/streak/power leaderboards and each friend's progress card (rank, class, stats, gear, last 7 days, recent training). Food logs stay private. |
| **Anti-cheese** | Daily diminishing returns on effort (overtraining protection), a 300 min cap per entry, a fixed three meals a day, and binge escalation for junk. |

## How earning works (the ratios)

**Effort Points:** `EP = MET × minutes × intensity ÷ 10`

MET is the standard energy cost of an activity (Compendium of Physical Activities), so the ratio between activities is scientific, not arbitrary. Intensity: Light ×0.7 · Moderate ×1.0 · Hard ×1.3 · Max ×1.6. Steps: 1,000 steps = 10 min of walking.

- **Coins = EP × (1 + bonuses)**, where bonuses are streak, class, END and gear.
- **XP = EP × 6 × (1 + bonuses)**, where bonuses are gear, MND, Well Rested, ×2 Elixir, and −20% while in coin debt.
- Daily effort: the first 80 EP count fully, the next 80 at 50%, anything beyond at 20%.

| Example | EP | Coins | XP |
|---|---|---|---|
| Running, 30 min, moderate | 27 | ~27 | ~162 |
| Football, 60 min, hard | 54.6 | ~55 | ~328 |
| Weights, 45 min, moderate | 22.5 | ~23 | ~135 |
| Brisk walk, 30 min, light | 7.3 | ~7 | ~44 |

**Junk penalty:** `kcal ÷ 12 × (0.5 + unhealthiness ÷ 10) × portion × (1 + 20% per earlier junk item today)`

That's roughly "pay back what it takes to burn it off, scaled up by how unhealthy it is": a can of soda ≈ −15, a burger ≈ −54, 3 pieces of fried chicken ≈ −70. VIT and some artifacts reduce it. Junk also heals the weekly Rift boss and breaks the daily Vow.

All numbers live in [`js/data.js`](js/data.js) and [`js/engine.js`](js/engine.js) if you want to rebalance.

## Run it

**On your computer:**

```bash
# from this folder
python -m http.server 8080
# then open http://localhost:8080
```

Opening `index.html` directly also works, but offline caching and GitHub login need `http(s)://`.

**On your phone (offline app):** host it on GitHub Pages (see [SETUP.md](SETUP.md)), open the URL once, then use **Add to Home Screen** (Android Chrome: menu → *Install app*; iPhone Safari: Share → *Add to Home Screen*). After that it launches full-screen and works with no internet.

> Your progress is stored on the device. Use **Journal → Settings → Export backup** now and then, or sign in with GitHub for automatic cloud backup.

## Project layout

```
index.html            App shell
styles.css            Theme (System-window look, aura colours)
js/data.js            Activities (MET), foods, items, classes, ranks, bosses, achievements
js/engine.js          Game rules: formulas, quests, streaks, rifts, shop, day settlement
js/cloud.js           Optional GitHub login, cloud sync, friends (Supabase)
js/reminders.js       Reminders: local timers + optional Web Push subscription
js/health.js          Optional Google Health import (steps and workouts)
js/fx.js              Animated background (light motes, light shafts, HUD ring)
js/frames.js          Steel window frames (SVG border art, edge pieces, rune circle) tinted per aura
js/config.js          Cloud settings (leave empty for offline-only)
js/ui.js              Screens, sheets, charts, system windows, sound
sw.js                 Service worker: offline cache, push notifications
manifest.webmanifest  Install-as-app metadata
icons/                PNG app icons, maskable icon and notification badge
vendor/supabase.js    Supabase client 2.120.1 (bundled so nothing loads from a CDN)
fonts/                New Rocker (headings) + Rajdhani + Inter (OFL), bundled for offline use
supabase/schema.sql   Database tables + row-level security for the cloud features
supabase/functions/reminders/   Edge Function that sends push reminders (logic.ts holds the rules)
supabase/reminders.sql          Cron job that runs it every 15 minutes
```

When you change any file, bump `VERSION` in `sw.js` so installed apps pick up the update.

## Ideas to make it even more "ultimate"

These aren't built yet. Rough order of impact:

1. **More activity sources:** Apple Health (via a Shortcut or companion app) and Strava, alongside the Google Health import.
2. **Guild raids:** friends team up against a shared weekly boss with combined HP, plus weekly head-to-head duels ("most minutes this week wins 200 coins").
3. **Kudos & reactions:** cheer a friend's workout. A daily kudos limit could grant small XP.
4. **Photo food logging:** snap a meal and let an AI vision model estimate kcal and unhealthiness instead of picking from a list.
5. **Heart-rate based intensity:** read average HR from a watch and set intensity automatically, which is harder to cheat.
6. **Skill trees per class:** spend "skill points" on passive perks unique to your class line.
7. **Seasonal events:** monsoon or summer events, limited-time gear, and season passes with free reward tracks.
8. **Dungeon runs:** multi-day challenges (e.g. "5 workouts in 5 days") with escalating loot chests.
9. **Accountability partner mode:** a friend gets notified when you log junk or skip, if you opt in. This would build on the push reminders.
10. **Native app wrapper:** the same code via Capacitor for Play Store and App Store builds with background step counting.
