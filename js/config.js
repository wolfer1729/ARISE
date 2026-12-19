/* ARISE cloud settings.
   Leave the values empty and the app runs 100% offline on the device (no GitHub login, no friends).
   Fill them in to turn on "Continue with GitHub", cloud backup and friends. See SETUP.md.
   The anon/publishable key is designed to be public: Row Level Security in supabase/schema.sql protects the data. */
window.ARISE_CONFIG = {
  supabaseUrl: '',      // e.g. 'https://abcdefghijkl.supabase.co'
  supabaseAnonKey: '',  // Supabase → Project Settings → API Keys → anon / publishable key
  vapidPublicKey: '',   // optional: Web Push public key for reminders when the app is closed (SETUP.md Part 3). Public by design.
  googleClientId: '',
  ownerEmail: '',       // optional: where "Ask the owner" requests go by email. This file is public, so anyone can read it. Empty: the phone's share menu opens instead (WhatsApp, Gmail, …).   // optional: Google OAuth "Web application" client ID for the Google Health import (SETUP.md Part 4). Public by design.
};
