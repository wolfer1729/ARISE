# Setup: host ARISE from GitHub, then (optionally) connect GitHub backup and Google Health

ARISE uses only GitHub and Google. There is no other server or service.

| What | What you get | What it takes |
|---|---|---|
| **The app** | Everything: logging, coins, quests, shop, stats, meals, reminders. Data stays on the device. | Part 1: host the files on GitHub Pages (about 5 minutes). |
| **GitHub backup** | Your progress saved to a secret gist on your own GitHub account after every change. Restore it on a new phone or use two devices. | Nothing to set up. Each player connects in the app (Part 2, about 1 minute). |
| **Google Health import** | Steps and workouts imported automatically from your phone, Fitbit or Pixel Watch. | Part 3: a free Google Cloud project and one Client ID, once (about 10 minutes). The app walks you through it step by step. |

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

### 3.1 Let the app walk you through it
Open ARISE from its GitHub Pages address, then **Journal → Settings → Google Health → Set up Google Health**. It shows one step per screen, with a button that opens the right Google page and copy buttons for the exact values. Leave at any step: it remembers where you were.

1. **Google Health app:** install it on your phone and **Sign in with Google** using a personal Gmail. The API only works for accounts linked there, and phone steps reach Google through it (on Android, allow Health Connect).
2. **Project:** [create a Google Cloud project](https://console.cloud.google.com/projectcreate) named `ARISE`.
3. **API:** [enable the Google Health API](https://console.cloud.google.com/apis/library/health.googleapis.com).
4. **Sign-in screen:** [Google Auth Platform](https://console.cloud.google.com/auth/overview) → **Get started**: app name `ARISE`, your Gmail, audience **External**.
5. **Testers:** [Audience](https://console.cloud.google.com/auth/audience) → **Test users** → add your Gmail (and anyone else who will connect, up to 100). Leave the status on **Testing**.
6. **Activity data:** [Data Access](https://console.cloud.google.com/auth/scopes) → **Add or remove scopes** → **Manually add scopes**: `https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly`.
7. **Key:** [Create client](https://console.cloud.google.com/auth/clients/create) → **Web application**.
   - Authorized JavaScript origin: `https://<your-username>.github.io`
   - Authorized redirect URI: `https://<your-username>.github.io/ARISE/` (trailing slash and capitals exactly)
   - Copy the **Client ID**. You don't need the secret.
8. **Paste it** in the app and tap **Save and connect**. Pick the Gmail you added as a tester. Google says it hasn't verified ARISE: that's normal for your own app, so tap **Continue** and keep the activity box ticked.

Steps 2 to 7 are easier on a computer. The Client ID is saved with your progress, so with GitHub backup on, pasting it on one device sets up the others too.

Google classes all Health scopes as *restricted*. Testing mode is fine for up to 100 named testers; opening it to everyone would need Google's verification and security review.

### 3.2 For everyone using your site (optional)
Instead of each person pasting the Client ID, put it in [`js/config.js`](js/config.js) as `googleClientId`, bump `VERSION` in `sw.js`, commit and push. The Client ID is public by design. Each person still has to be on your test-user list. If Google turns someone away, they can tap **Ask the owner instead** to send you their Gmail (set `ownerEmail` in `js/config.js` to get it by email; that file is public).

### 3.3 Use it
- **Log → Train → Google Health**, or **Journal → Settings → Google Health**. ARISE syncs right away, then again whenever you open it while Google's token is fresh (about an hour). After that, tap **⟳ Sync**: Google signs you straight back in.
- Imported entries are marked *Google Health* in the log. Don't also log the same steps by hand.
- Something wrong? **Settings → Google Health → Help** explains Google's error messages and opens the step that fixes each one. ARISE also opens it by itself when it recognises the problem.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| "That doesn't look like a GitHub key" | Copy the whole key GitHub showed, starting with `github_pat_`. |
| "This GitHub key can't save gists" | The key was made without the Gists permission. Tap **Create key on GitHub** again and use the new key. |
| "Your GitHub key expired or was deleted" | Tap **Connect again** in Settings and make a new key. Your progress on the device is safe. |
| Old version keeps loading | Bump `VERSION` in `sw.js`, push, then open the app twice (the update applies on the next launch). |
| Google says `redirect_uri_mismatch` | The two addresses in the Google client (step 7) must match the app address exactly, e.g. `https://<you>.github.io/ARISE/` with the trailing slash. |
| Google says "Access blocked" or `access_denied` | Add that Google account under **Audience → Test users** (step 5). |
| Google says `invalid_client` | The Client ID is wrong: paste it again (step 8). |
| "This Google account isn't linked to Google Health yet" | Open the Google Health app on the phone and sign in with the same Gmail (step 1). |
| Connected, but no steps arrive | Open the Google Health (or Fitbit) app on the phone once so it syncs, then tap **⟳ Sync**. Phone steps reach Google's servers through that app. |
| Lost progress after clearing browser data | Tap **Restore from GitHub** on the first screen, or **Journal → Settings → Import backup**. |
