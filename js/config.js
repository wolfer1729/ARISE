/* ARISE settings.
   Everything works offline without these. GitHub backup needs nothing here: each player connects their own
   GitHub account inside the app (Journal → Settings → GitHub backup).
   The Google client ID is designed to be public. */
window.ARISE_CONFIG = {
  googleClientId: '',   // optional: Google Health Client ID for everyone using this site. Without it, each person pastes theirs in the app (SETUP.md Part 3). Public by design.
  ownerEmail: '',       // optional: where "Ask the owner" requests go by email. This file is public, so anyone can read it. Empty: the phone's share menu opens instead (WhatsApp, Gmail, …).
};
