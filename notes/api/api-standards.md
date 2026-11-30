# API standards

Base endpoint: `https://dnolwqbcfqgfootwjpnz.supabase.co/functions/v1/`.

Headers: `Authorization: Bearer <user-access-token>`, `apikey: <publishable-or-anon-key>`, and `Content-Type: application/json` for JSON requests. Use the Auth SDK to refresh tokens. Never expose the service-role key or secret keys in frontend code.

Success: `{"success":true,"message":"...","data":{}}`.
Function-generated error: `{"success":false,"message":"...","error":{"code":"..."}}`.
Gateway errors may use different response bodies. Handle all non-2xx responses. With `functions.invoke`, inspect `error.context.json()` when available.

| Status | Meaning |
|---|---|
| 200 | Success |
| 400 | Invalid input |
| 401 | Invalid/missing session |
| 403 | Forbidden or inactive |
| 404 | Missing resource |
| 405 | Wrong method |
| 500 | Internal error |
| 503 | Auth temporarily unavailable |

Derive caller identity from the verified user token, not supplied IDs or editable metadata. Enforce current role and active status server-side. Use PostgreSQL transactions internally when required. Current profile functions allow all origins for development; restrict CORS to known deployment origins when available. Browser roles have no direct profile-table grants.
