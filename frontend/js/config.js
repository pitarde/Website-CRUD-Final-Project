/*
 * Quickie front-end settings.
 *
 * Supabase project IT412 (see notes/api/README.md). supabaseAnonKey is the PUBLISHABLE key from the
 * Supabase dashboard (Project Settings → API Keys). It is meant to be public.
 * Never put the service_role key or any secret key here.
 */
window.QUICKIE_CONFIG = {
  supabaseUrl: 'https://dnolwqbcfqgfootwjpnz.supabase.co',
  supabaseAnonKey: 'sb_publishable_lMG0sHG6xfgF54J9HMyMXg_uW2yBhA4',

  // Supabase Auth signs in by email. Usernames are turned into "<username>@<domain>" (notes/api/authentication/supabase-auth.md).
  usernameEmailDomain: 'quickie.local'
};
