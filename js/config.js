/* ARISE cloud settings.
   Leave both values empty and the app runs 100% offline on the device (no GitHub login, no friends).
   Fill them in to turn on "Continue with GitHub", cloud backup and friends. See SETUP.md.
   The anon/publishable key is designed to be public: Row Level Security in supabase/schema.sql protects the data. */
window.ARISE_CONFIG = {
  supabaseUrl: '',      // e.g. 'https://abcdefghijkl.supabase.co'
  supabaseAnonKey: '',  // Supabase → Project Settings → API Keys → anon / publishable key
};
