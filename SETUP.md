# Setup: host from GitHub, then (optionally) turn on GitHub login and friends

ARISE works in two modes:

| Mode | What you get | What you need |
|---|---|---|
| **Offline** (default) | Everything except accounts and friends. Data stays on the device. | Nothing. Just host the files. |
| **Cloud** | + "Continue with GitHub", cloud backup and multi-device sync, friends and leaderboards | A free Supabase project + a GitHub OAuth app (about 10 minutes) |

---

## Part 1: Host it on GitHub Pages (offline app)

1. Create a repository on GitHub, e.g. `arise` (public, or private with a plan that supports Pages).
2. Push this folder:
   ```bash
   git init
   git add .
   git commit -m "ARISE fitness leveling system"
   git branch -M main
   git remote add origin https://github.com/<your-username>/arise.git
   git push -u origin main
   ```
3. On GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / `(root)` → Save**.
4. After about a minute the app is live at `https://<your-username>.github.io/arise/`.
5. Open that URL on your phone and **install it**:
   - Android (Chrome): menu ⋮ → **Install app** / **Add to Home screen**
   - iPhone (Safari): Share → **Add to Home Screen**

   After the first visit it works with no internet. Data is stored on the device.

**Updating:** change files, bump `VERSION` in `sw.js` (e.g. `arise-v2`), commit and push. Installed apps pick up the new version the next time they're opened online (it applies on the following launch).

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
   - **Homepage URL:** `https://<your-username>.github.io/arise/`
   - **Authorization callback URL:** `https://<your-project-ref>.supabase.co/auth/v1/callback`
     (Supabase shows this exact URL on its GitHub provider page.)
3. **Register application → Generate a new client secret.** Keep the Client ID and Client Secret for the next step.

### 2.3 Connect GitHub to Supabase
1. Supabase → **Authentication → Sign In / Providers → GitHub** → enable it, paste the **Client ID** and **Client Secret**, then save.
2. Supabase → **Authentication → URL Configuration**:
   - **Site URL:** `https://<your-username>.github.io/arise/`
   - **Redirect URLs:** add `https://<your-username>.github.io/arise/` and, for local testing, `http://localhost:8080/`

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
| Name, GitHub avatar, title, level, rank, class, power, stats, streak, weekly minutes, last 7 days, rifts cleared, gear, last 6 activities | Food/junk log, body weight, coins, full history, settings |

Anyone signed in can look up a GitHub username to send a friend request (that's already public on GitHub). Progress is only readable once the request is accepted.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| "Continue with GitHub" goes to a Supabase error page | The redirect URL isn't in Supabase **URL Configuration → Redirect URLs**, or the GitHub OAuth callback URL is wrong. |
| Signed in but "No ARISE player with that GitHub username" | Your friend hasn't signed in with GitHub yet. Send them your invite link. |
| Old version keeps loading | Bump `VERSION` in `sw.js`, push, then open the app twice (the update applies on the next launch). |
| Sync error mentioning "row-level security" | Re-run `supabase/schema.sql`. |
| Lost progress after clearing browser data | Restore from **Journal → Settings → Import backup**, or sign in with GitHub to pull the cloud save. |
