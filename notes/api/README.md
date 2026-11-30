# Quickie backend API record

Supabase IT412 (`dnolwqbcfqgfootwjpnz`)
Base URL: `https://dnolwqbcfqgfootwjpnz.supabase.co`

Only authentication uses Supabase Auth directly. All application CRUD passes through Edge Functions. No direct frontend application-table or PostgreSQL RPC access. Server credentials remain inside Supabase.

## Cycle 1 — Authentication and Account

- [API standards](api-standards.md)
- [Supabase Auth](authentication/supabase-auth.md)
- [GET get-profile](authentication/get-profile.md) — deployed v1
- [PATCH update-profile](authentication/update-profile.md) — deployed v1

Migration: `20261129152449_cycle_01_profiles_api_only`.

Verified: database schema, SQL permissions, Edge Function deployment, initial administrator provisioning, and successful initial account registration.

Auth configuration: completed.

Pending: frontend integration and Cycle 1 black-box testing.