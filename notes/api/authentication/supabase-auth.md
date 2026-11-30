# Cycle 1 — Supabase Auth

**Status:** Profile schema, registration triggers, Auth configuration, Edge Functions, and initial administrator provisioning completed. Frontend integration and black-box testing pending.

## Project configuration

- Project: IT412
- Project URL: `https://dnolwqbcfqgfootwjpnz.supabase.co`
- API key: Use the publishable key from the Supabase dashboard.
- Frontend configuration property: `supabaseAnonKey`

Never expose service-role or secret keys in frontend code.

Only authentication operations interact directly with Supabase Auth. All application data operations must pass through Edge Functions. Direct frontend access to PostgreSQL tables and RPCs is prohibited.

## Buyer signup

Usernames must be trimmed and converted to lowercase, with 3–32 ASCII characters. The first character must be alphanumeric, followed by letters, digits, underscores, or hyphens.

Full names must contain 1–100 characters without control characters.

The internal email format is `username@quickie.local`. Usernames and internal email addresses are immutable in Cycle 1. Password requirements are enforced by Supabase Auth settings.

```js
const email = username.trim().toLowerCase() + '@quickie.local';

const { data, error } = await supabase.auth.signUp({
  email,
  password,
  options: {
    data: {
      full_name: fullName.trim()
    }
  }
});

if (error) throw error;
```

The PostgreSQL registration trigger automatically creates a profile with the `buyer` role, regardless of any submitted role metadata. The username is derived from the internal email address.

Duplicate usernames are prohibited. Display an appropriate registration error when registration fails.

The synthetic email scheme does not provide campus membership verification.

## Login and session

```js
const email = username.trim().toLowerCase() + '@quickie.local';

const { data, error } = await supabase.auth.signInWithPassword({
  email,
  password
});

if (error) throw error;

const result = await supabase.functions.invoke('get-profile', {
  method: 'GET'
});

if (result.error || !result.data?.success) {
  await supabase.auth.signOut();
  throw new Error('Account unavailable');
}

const profile = result.data.data;
```

Redirect users according to `profile.role`.

| Role | Destination |
|---|---|
| `admin` | Administrator dashboard |
| `stall` | Stall Client dashboard |
| `buyer` | Buyer dashboard |

Replace direct `profiles` queries in `frontend/js/auth.js` with the `get-profile` Edge Function.

The Supabase Auth SDK session is the authentication source of truth. Cached role information is only for navigation and must not be treated as authoritative.

Protected pages must validate the session and retrieve the current profile before allowing access. Reject inactive accounts and users attempting to access an inappropriate role dashboard.

Configure SDK session storage consistently with remember-me behavior. Use generic invalid-login messages.

## Profile management

Profile retrieval and modification must use the deployed Edge Functions.

- `GET get-profile` — Retrieve the authenticated user's profile.
- `PATCH update-profile` — Update the authenticated user's full name.

Refer to [get-profile.md](get-profile.md) and [update-profile.md](update-profile.md) for the complete API contracts.

Username, role, account activation status, and user ID cannot be modified through the profile update endpoint.

## Password change

Use Supabase Auth to update the authenticated user's password.

```js
const { data, error } = await supabase.auth.updateUser({
  password: newPassword
});

if (error) throw error;
```

Observe any reauthentication requirements enforced by Supabase Auth.

Synthetic email addresses cannot receive password reset emails. Trusted administrator-assisted password resets are deferred to a later development cycle.

## Logout

```js
const { error } = await supabase.auth.signOut();

if (error) throw error;
```

After successful logout:

- Clear cached profile and UI session information.
- Redirect the user to the login page.
- Prevent access to protected pages without a valid session.

Previously issued access tokens may remain valid until expiration. Immediate server-side session revocation is outside the current Cycle 1 scope.

## Auth configuration

Supabase Auth configuration has been completed as confirmed by the backend developer.

| Setting | Required configuration |
|---|---|
| Email/password provider | Enabled |
| New user registration | Enabled |
| Email confirmation | Disabled |
| Anonymous sign-ins | Disabled |
| Minimum password length | Recommended 8 characters |
| Auth rate limits | Enabled |

## Account provisioning

One active administrator account has been provisioned and verified in the IT412 database.

| Role | Availability |
|---|---|
| Administrator | Provisioned |
| Buyer | Available through public registration |
| Stall Client | Deferred to a later cycle |

Public registration always assigns the `buyer` role. Privileged roles must be assigned through trusted backend operations.

Administrator credentials must be shared securely and must never be committed to GitHub.

Deactivation blocks access to profile Edge Functions. Full Auth revocation and account banning are deferred to administrative account management.

## Database

Table: `public.profiles`

| Column | Type |
|---|---|
| `id` | UUID, foreign key to `auth.users` |
| `full_name` | TEXT |
| `username` | TEXT, unique |
| `role` | TEXT |
| `is_active` | BOOLEAN |
| `created_at` | TIMESTAMPTZ |

Row Level Security is enabled. Anonymous and authenticated browser roles have no direct table access.

The backend service role has SELECT and UPDATE (`full_name`) permissions only for this table.

Registration and username protection triggers are located in the `quickie_private` schema.

No plaintext passwords are stored in profiles.

Migration: `20261129152449_cycle_01_profiles_api_only`

## Verification status

- [x] Database schema implemented
- [x] Automatic profile creation implemented
- [x] Database access restrictions verified
- [x] Profile Edge Functions deployed
- [x] Auth configuration confirmed
- [x] Initial account registration verified
- [x] Administrator role assignment verified
- [x] API documentation prepared
- [ ] Frontend integration
- [ ] Cycle 1 black-box testing

## Testing

Cycle 1 will undergo black-box testing after frontend and backend integration.

Testing covers Buyer registration, duplicate registration, valid login, invalid login, profile updates, password changes, and logout with protected-page access validation.

The test cases are documented in Google Docs under Testing → Cycle 1.

**Backend implementation status:** Ready for frontend integration. Authenticated Edge Function behavior and integrated website functionality remain subject to verification during the CHECK phase.