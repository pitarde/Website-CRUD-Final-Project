# Cycle 1 — Supabase Auth

Status: profile schema and registration trigger deployed; Auth configuration and end-to-end tests pending.

Use the IT412 project URL and publishable key from the dashboard. The existing frontend config property is `supabaseAnonKey`; never place a service-role key there.

## Buyer signup

Username is trimmed and lowercased, 3–32 ASCII characters, first character alphanumeric, remainder letters/digits/underscore/hyphen. Full name is trimmed, 1–100 characters, without control characters. Internal email: `username@quickie.local`. Username/email is immutable in Cycle 1. Password rules are enforced by Supabase Auth settings (recommend at least eight characters).

```js
const email = username.trim().toLowerCase() + '@quickie.local';
const { data, error } = await supabase.auth.signUp({
  email, password, options: { data: { full_name: fullName.trim() } }
});
if (error) throw error;
```

The trigger creates a profile with role `buyer`, regardless of submitted role metadata. It derives username from the email. No campus membership verification is provided by this synthetic email scheme.

## Login and session

```js
const { data, error } = await supabase.auth.signInWithPassword({email, password});
if (error) throw error;
const result = await supabase.functions.invoke('get-profile', {method:'GET'});
if (result.error || !result.data?.success) {
  await supabase.auth.signOut();
  throw new Error('Account unavailable');
}
const profile = result.data.data;
```

Redirect according to `profile.role`: admin, stall, or buyer. Replace the current direct `profiles` query in `frontend/js/auth.js`. The SDK session is the authentication source of truth; cached role data is only for navigation. Configure SDK session storage consistently with remember-me behavior. Use generic invalid-login messages.

Logout: `await supabase.auth.signOut()`; clear UI session state. Password change: `await supabase.auth.updateUser({password:newPassword})`, observing reauthentication requirements. Synthetic addresses cannot receive password resets; trusted admin reset is planned later.

## Dashboard settings to verify

Enable email/password and new-user registration; disable email confirmation for synthetic addresses; disable anonymous sign-in and unused providers. Keep rate limits enabled. Set appropriate password rules. No admin/stall accounts have been provisioned. Deactivation blocks profile APIs; full Auth revocation/banning is deferred to administrative account management.

## Database

`profiles`: UUID `id` FK to `auth.users`, `full_name`, unique `username`, `role`, `is_active`, `created_at`. RLS enabled; no browser grants/policies; service_role has SELECT and UPDATE(full_name) only. Trigger functions in `quickie_private`. No plaintext passwords in profiles.

Migration: `20261129152449_cycle_01_profiles_api_only`. SQL permission checks passed; authenticated HTTP testing remains pending.
