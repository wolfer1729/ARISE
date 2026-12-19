# Setup: host from GitHub, then (optionally) turn on GitHub login, friends and push reminders

ARISE works in two modes:

| Mode | What you get | What you need |
|---|---|---|
| **Offline** (default) | Everything except accounts and friends. Data stays on the device. | Nothing. Just host the files. |
| **Cloud** | + "Continue with GitHub", cloud backup and multi-device sync, friends and leaderboards | A free Supabase project + a GitHub OAuth app (about 10 minutes) |
| **Cloud + push** | + reminders that arrive even when the app is closed | Part 3: VAPID keys, one Edge Function and a cron job (about 10 more minutes) |
| **Google Health import** | Steps and workouts imported automatically from your phone, Fitbit or Pixel Watch | Part 4: a free Google Cloud project and one client ID (about 10 minutes). Works with or without Parts 2–3. |

---

## Part 1: Host it on GitHub Pages (offline app)

1. Create a repository on GitHub, e.g. `ARISE` (public, or private with a plan that supports Pages).
2. Push this folder:
   ```bash
   git init
   git add .
   git commit -m "ARISE fitness leveling system"
   git branch -M main
   git remote add origin https://github.com/<your-username>/ARISE.git
   git push -u origin main
   ```
3. On GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / `(root)` → Save**.
4. After about a minute the app is live at `https://<your-username>.github.io/ARISE/`. The path matches the repository name exactly, capital letters included.
5. Open that URL on your phone and **install it**:
   - Android (Chrome): menu ⋮ → **Install app** / **Add to Home screen**
   - iPhone (Safari): Share → **Add to Home Screen**

   After the first visit it works with no internet. Data is stored on the device.

**Updating:** change files, bump `VERSION` in `sw.js` (e.g. `arise-v2` → `arise-v3`), commit and push. Installed apps pick up the new version the next time they're opened online (it applies on the following launch).

---

## Part 2: GitHub login, cloud backup and friends (Supabase)

### 2.1 Create the Supabase project
1. Sign up at <https://supabase.com> (free tier is enough) → **New project**.
2. When it's ready: **SQL Editor → New query**, paste the whole of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**. It creates the tables, row-level security and the friend-request functions, and is safe to run again.
3. **Project Settings → API Keys**: copy the **Project URL** and the **anon / publishable** key.

### 2.2 Create a GitHub OAuth app
1. GitHub → **Settings → Developer settings → OAuth Apps → New OAuth App**.
2. Fill in:
   - **Application name:** ARISE
   - **Homepage URL:** `https://<your-username>.github.io/ARISE/`
   - **Authorization callback URL:** `https://<your-project-ref>.supabase.co/auth/v1/callback`
     (Supabase shows this exact URL on its GitHub provider page.)
3. **Register application → Generate a new client secret.** Keep the Client ID and Client Secret for the next step.

### 2.3 Connect GitHub to Supabase
1. Supabase → **Authentication → Sign In / Providers → GitHub** → enable it, paste the **Client ID** and **Client Secret**, then save.
2. Supabase → **Authentication → URL Configuration**:
   - **Site URL:** `https://<your-username>.github.io/ARISE/`
   - **Redirect URLs:** add `https://<your-username>.github.io/ARISE/` and, for local testing, `http://localhost:8080/`

### 2.4 Point the app at Supabase
Edit [`js/config.js`](js/config.js):

```js
window.ARISE_CONFIG = {
  supabaseUrl: 'https://<your-project-ref>.supabase.co',
  supabaseAnonKey: '<anon or publishable key>',
};
```

Bump `VERSION` in `sw.js`, then commit and push.

> **Is it safe to commit the key?** Yes. The anon/publishable key is meant to be public; every table is protected by row-level security in `schema.sql`. **Never** commit the `service_role` / secret key.

### 2.5 Try it
1. Open the site → **Friends** tab → **Continue with GitHub**.
2. Your existing on-device progress is uploaded. On a second device, signing in restores it. If both devices have progress, the app asks which save to keep.
3. Add a friend by GitHub username (they must have signed in once), or use **Copy invite link** and send it to them. Opening the link pre-fills your username in their Add Friend box.

### What friends can and can't see
| Visible to accepted friends | Private (only you) |
|---|---|
| Name, GitHub avatar, title, level, rank, class, power, stats, streak, weekly minutes, last 7 days, today's minutes and quests left, rifts cleared, gear, last 6 activities | Food/junk log, body metrics and goals, coins, full history, settings, reminder times |

Anyone signed in can look up a GitHub username to send a friend request (that's already public on GitHub). Progress is only readable once the request is accepted.

---

## Part 3: Push reminders when the app is closed (optional)

Reminders already work while ARISE is open (**Journal → Settings → Reminders**). This part adds a server job so they also arrive when the app is closed. It needs Part 2.

| Reminder | When it fires (in each device's own timezone, at most once a day) |
|---|---|
| 🔥 Streak warning | At your chosen hour (default 10 PM) if you trained yesterday but haven't reached 20 minutes today |
| ✦ Daily Quest nudge | At your chosen hour (default 6 PM) if objectives are still open |
| ⚔ Friend passed you | 8 AM–10 PM, when a friend's last-7-days minutes overtake yours (max 2 a day) |

### 3.1 Create Web Push (VAPID) keys
```bash
npx web-push generate-vapid-keys
```
Put the **public** key in [`js/config.js`](js/config.js) as `vapidPublicKey`. Keep the **private** key out of the repository; it only goes into Supabase secrets below.

### 3.2 Update the database
Run [`supabase/schema.sql`](supabase/schema.sql) again in the SQL Editor. It adds the `push_subscriptions` table (no client access except through two functions).

### 3.3 Deploy the Edge Function
Install the [Supabase CLI](https://supabase.com/docs/guides/cli), then from this folder:
```bash
supabase login
supabase link --project-ref <your-project-ref>
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"   # prints a CRON_SECRET
supabase secrets set VAPID_PUBLIC_KEY=<public key> VAPID_PRIVATE_KEY=<private key> VAPID_SUBJECT=https://<your-username>.github.io/ARISE/ CRON_SECRET=<that random string>
supabase functions deploy reminders --no-verify-jwt
```
`--no-verify-jwt` is needed because the scheduler calls the function without a user login. The function checks its own `x-cron-secret` header instead and refuses every other caller. If the CLI asks for a config file, run `supabase init` once. It adds `supabase/config.toml` and keeps the existing files.

### 3.4 Schedule it every 15 minutes
Open [`supabase/reminders.sql`](supabase/reminders.sql), replace `YOUR-PROJECT-REF` and `YOUR-CRON-SECRET`, and run it in the SQL Editor. It turns on `pg_cron` and `pg_net`, stores the secret in Supabase Vault and creates the job. **Don't commit the edited copy.**

### 3.5 Turn it on
1. Bump `VERSION` in `sw.js`, commit and push (with `vapidPublicKey` set).
2. On your phone, open ARISE → sign in with GitHub → **Journal → Settings → Reminders → Turn on reminders** → allow notifications. The status line should read **"On with push"**.
3. iPhone/iPad: Web Push needs iOS 16.4+ and ARISE opened from the home screen (Share → Add to Home Screen).
4. To run the job by hand: `curl -X POST https://<your-project-ref>.supabase.co/functions/v1/reminders -H "x-cron-secret: <secret>"`. It answers with how many devices it checked and how many notifications it sent. It only sends when something is due.

---

## Part 4: Import steps and workouts from Google Health (optional)

ARISE reads activity data from the **Google Health API**, Google's replacement for the Fitbit Web API. That covers:
- Phone step counts that the **Google Health** app syncs from Health Connect
- Fitbit trackers and Pixel Watch
- Workouts logged in those apps

> **Why not Google Fit?** Google is shutting the Google Fit APIs down at the end of 2026 and stopped accepting new apps in 2024, so ARISE uses Google Health instead. If your steps are in Google Fit today, install the Google Health app (or turn on Health Connect) so they keep flowing.

It runs entirely in the browser. Google sign-in gives the page a read-only token, and no server or client secret is involved. Each sync imports **today and yesterday**:
- Every workout is imported once. Its intensity comes from your average heart rate when the watch recorded one.
- Steps outside workouts count as walking. That entry only grows as you walk more, so nothing is counted twice.

### 4.1 Create the Google Cloud project
1. Open <https://console.cloud.google.com/> → project picker → **New project** (e.g. `arise`).
2. **APIs & Services → Library**, search **Google Health API** and click **Enable**.

### 4.2 Consent screen (Google Auth Platform)
1. **Google Auth Platform → Branding**: app name `ARISE`, your support email. Home page `https://<your-username>.github.io/ARISE/`.
2. **Audience**: User type **External**, Publishing status **Testing**. Under **Test users**, add the Google account of everyone who will connect: you and your friends, up to 100.
3. **Data Access → Add or remove scopes**: add `https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly` (read-only activity and fitness).

Google classes all Health scopes as *restricted*. In Testing mode that's fine for up to 100 named test users, and Google shows an "unverified app" notice on sign-in (**Continue**). Opening it to everyone would need Google's verification and security review.

### 4.3 Create the client ID
1. **Google Auth Platform → Clients → Create client → Web application**.
2. **Authorized JavaScript origins:** `https://<your-username>.github.io` (and `http://localhost:8080` for local testing).
3. **Authorized redirect URIs:** `https://<your-username>.github.io/ARISE/`. Include the trailing slash and the exact capitals. Add `http://localhost:8080/` for local testing.
4. Create, and copy the **Client ID** (it ends in `.apps.googleusercontent.com`). You don't need the client secret.

### 4.4 Point the app at it
Put the client ID in [`js/config.js`](js/config.js) as `googleClientId`, bump `VERSION` in `sw.js`, commit and push. The client ID is public by design.

Friends ask for access from the app: **Settings → Google Health → Ask for access** sends you their Gmail in a ready-made message, and you add it under **Audience → Test users**. The message opens the phone's share menu. To have it go to you by email instead, set `ownerEmail` in `js/config.js`; that file is public, so anyone can read the address.

### 4.5 Use it
- **Log → Train → Google Health → Connect**, or **Journal → Settings → Google Health**. Sign in with a *personal* Google account that is on the test-user list. Google Workspace accounts aren't supported by the API.
- ARISE syncs right away, then again whenever you open it while Google's token is fresh (about an hour). After that, tap **⟳ Sync**: Google signs you straight back in without asking again.
- Imported entries are marked *Google Health* in the log. Don't also log the same steps by hand.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| "Continue with GitHub" goes to a Supabase error page | The redirect URL isn't in Supabase **URL Configuration → Redirect URLs**, or the GitHub OAuth callback URL is wrong. |
| Signed in but "No ARISE player with that GitHub username" | Your friend hasn't signed in with GitHub yet. Send them your invite link. |
| Old version keeps loading | Bump `VERSION` in `sw.js`, push, then open the app twice (the update applies on the next launch). |
| Sync error mentioning "row-level security" | Re-run `supabase/schema.sql`. |
| Reminders say "Push failed: …could not find the function…" | Re-run `supabase/schema.sql` (it adds `save_push_subscription`). |
| Reminders on with push, but nothing arrives | Supabase → **Edge Functions → reminders → Logs**, and in SQL: `select * from cron.job_run_details order by start_time desc limit 5;`. A 403 means `CRON_SECRET` and the Vault secret differ. |
| Changed the VAPID keys | Update `vapidPublicKey`, bump `VERSION`, push. Devices re-subscribe the next time ARISE opens. |
| Google sign-in says `redirect_uri_mismatch` | The redirect URI in the Google client must match the app address exactly, e.g. `https://<you>.github.io/ARISE/` with the trailing slash. |
| Google says "access blocked" / "app has not completed verification" | Add that Google account under **Audience → Test users**. |
| Connected, but no steps arrive | Open the Google Health (or Fitbit) app on the phone once so it syncs, then tap **⟳ Sync**. Phone steps reach Google's servers through that app. |
| Lost progress after clearing browser data | Restore from **Journal → Settings → Import backup**, or sign in with GitHub to pull the cloud save. |
