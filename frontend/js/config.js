/*
 * Quickie front-end settings.
 *
 * Supabase: Emmanuel fills in the project URL and the anon (public) key. While both are
 * empty, the site runs in PREVIEW MODE and signs in with the demo accounts below, so the
 * login screen and the role redirect can be tested before the back end is ready.
 * Never put the service_role key here.
 */
window.QUICKIE_CONFIG = {
  supabaseUrl: '',
  supabaseAnonKey: '',

  // Supabase Auth signs in by email. Usernames are turned into "<username>@<domain>".
  // Agree this with the back end before connecting (see notes/02-modules-plan.md).
  usernameEmailDomain: 'quickie.local',

  // PREVIEW MODE ONLY. Delete these accounts once Supabase is connected.
  demoAccounts: [
    { username: 'admin', password: 'quickie123', role: 'admin', fullName: 'Demo Administrator' },
    { username: 'stall', password: 'quickie123', role: 'stall', fullName: 'Demo Stall Client' },
    { username: 'buyer', password: 'quickie123', role: 'buyer', fullName: 'Demo Buyer' },
    { username: 'inactive', password: 'quickie123', role: 'buyer', fullName: 'Deactivated Buyer', isActive: false }
  ]
};
