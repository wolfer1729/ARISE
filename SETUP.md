# Setup: host ARISE from GitHub, then (optionally) connect GitHub backup and Google Health

ARISE uses only GitHub and Google. There is no other server or service.

| What | What you get | What it takes |
|---|---|---|
| **The app** | Everything: logging, coins, quests, shop, stats, meals, reminders. Data stays on the device. | Part 1: host the files on GitHub Pages (about 5 minutes). |
| **GitHub backup** | Your progress saved to a secret gist on your own GitHub account after every change. Restore it on a new phone or use two devices. | Nothing to set up. Each player connects in the app (Part 2, about 1 minute). |
| **Google Health import** | Steps and workouts imported automatically from your phone, Fitbit or Pixel Watch. | Part 3: a free Google Cloud project and one client ID, done once by the app owner (about 15 minutes). |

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

## Part 2: GitHub backup (in the app, no setup)

1. In ARISE open **Journal → Settings → GitHub backup → Connect GitHub**.
2. Tap **Create key on GitHub** and sign in. GitHub opens its new-token form with everything filled in: a name, **no expiration**, and only the **Gists: read and write** permission. Scroll down and tap **Generate token**.
3. Copy the key (it starts with `github_pat_`), go back to ARISE, paste it and tap **Connect**.

That's it. ARISE saves your progress to a secret gist named `arise-save.json` a few seconds after every change. **View on GitHub** in Settings opens it.

- **New phone:** on the first screen tap **Restore from GitHub** and connect the same way. Your progress comes back.
- **Two devices:** each one picks up the other's changes when it opens. If both changed since they last synced, ARISE asks which save to keep.
- **Privacy:** the key can only read and write your gists, and it is stored only on the device that uses it. A secret gist isn't listed on your profile or in search, but anyone who has its exact link can open it, so don't share that link.
- **Stop:** **Disconnect** in Settings forgets the key on that device; the gist stays on GitHub. To revoke the key completely, delete it under GitHub → **Settings → Developer settings → Personal access tokens → Fine-grained tokens**.

---

## Part 3: Import steps and workouts from Google Health (optional)

ARISE reads activity data from the **Google Health API**, Google's replacement for the Fitbit Web API. That covers:
- Phone step counts that the **Google Health** app syncs from Health Connect
- Fitbit trackers and Pixel Watch
- Workouts logged in those apps

> **Why not Google Fit?** Google is shutting the Google Fit APIs down at the end of 2026 and stopped accepting new apps in 2024, so ARISE uses Google Health instead. If your steps are in Google Fit today, install the Google Health app (or turn on Health Connect) so they keep flowing.

It runs entirely in the browser. Google sign-in gives the page a read-only token, and no server or client secret is involved. Each sync imports **today and yesterday**:
- Every workout is imported once. Its intensity comes from your average heart rate when the watch recorded one.
- Steps outside workouts count as walking. That entry only grows as you walk more, so nothing is counted twice.

### 3.1 Create the Google Cloud project
1. Open <https://console.cloud.google.com/> → project picker → **New project** (e.g. `arise`).
2. **APIs & Services → Library**, search **Google Health API** and click **Enable**.

### 3.2 Consent screen (Google Auth Platform)
1. **Google Auth Platform → Branding**: app name `ARISE`, your support email. Home page `https://<your-username>.github.io/ARISE/`.
2. **Audience**: User type **External**, Publishing status **Testing**. Under **Test users**, add the Google account of everyone who will connect (you, and anyone you share the app with), up to 100.
3. **Data Access → Add or remove scopes**: add `https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly` (read-only activity and fitness).

Google classes all Health scopes as *restricted*. In Testing mode that's fine for up to 100 named test users, and Google shows an "unverified app" notice on sign-in (**Continue**). Opening it to everyone would need Google's verification and security review.

### 3.3 Create the client ID
1. **Google Auth Platform → Clients → Create client → Web application**.
2. **Authorized JavaScript origins:** `https://<your-username>.github.io` (and `http://localhost:8080` for local testing).
3. **Authorized redirect URIs:** `https://<your-username>.github.io/ARISE/`. Include the trailing slash and the exact capitals. Add `http://localhost:8080/` for local testing.
4. Create, and copy the **Client ID** (it ends in `.apps.googleusercontent.com`). You don't need the client secret.

### 3.4 Point the app at it
Put the client ID in [`js/config.js`](js/config.js) as `googleClientId`, bump `VERSION` in `sw.js`, commit and push. The client ID is public by design.

Other people ask for access from the app: **Settings → Google Health → Ask for access** sends you their Gmail in a ready-made message, and you add it under **Audience → Test users**. The message opens the phone's share menu. To have it go to you by email instead, set `ownerEmail` in `js/config.js`; that file is public, so anyone can read the address.

### 3.5 Use it
- **Log → Train → Google Health → Connect**, or **Journal → Settings → Google Health**. Sign in with a *personal* Google account that is on the test-user list. Google Workspace accounts aren't supported by the API.
- ARISE syncs right away, then again whenever you open it while Google's token is fresh (about an hour). After that, tap **⟳ Sync**: Google signs you straight back in without asking again.
- Imported entries are marked *Google Health* in the log. Don't also log the same steps by hand.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| "That doesn't look like a GitHub key" | Copy the whole key GitHub showed, starting with `github_pat_`. |
| "This GitHub key can't save gists" | The key was made without the Gists permission. Tap **Create key on GitHub** again and use the new key. |
| "Your GitHub key expired or was deleted" | Tap **Connect again** in Settings and make a new key. Your progress on the device is safe. |
| Old version keeps loading | Bump `VERSION` in `sw.js`, push, then open the app twice (the update applies on the next launch). |
| Google sign-in says `redirect_uri_mismatch` | The redirect URI in the Google client must match the app address exactly, e.g. `https://<you>.github.io/ARISE/` with the trailing slash. |
| Google says "access blocked" / "app has not completed verification" | Add that Google account under **Audience → Test users**. |
| Connected, but no steps arrive | Open the Google Health (or Fitbit) app on the phone once so it syncs, then tap **⟳ Sync**. Phone steps reach Google's servers through that app. |
| Lost progress after clearing browser data | Tap **Restore from GitHub** on the first screen, or **Journal → Settings → Import backup**. |
