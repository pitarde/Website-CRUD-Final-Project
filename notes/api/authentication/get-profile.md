# GET get-profile

Deployed v1, IT412. JWT verification enabled. Active, authenticated non-anonymous buyers, stall clients and administrators may retrieve their own profile only.

Endpoint: `GET https://dnolwqbcfqgfootwjpnz.supabase.co/functions/v1/get-profile`

Headers: bearer user access token, public API key. No body or ID parameter.

```js
const { data, error } = await supabase.functions.invoke('get-profile', {method:'GET'});
if (error) throw error;
const profile = data.data;
```

Illustrative HTTP 200 response:

```json
{"success":true,"message":"Profile retrieved successfully.","data":{"id":"00000000-0000-4000-8000-000000000001","full_name":"Sample Buyer","username":"sample_buyer","role":"buyer","is_active":true,"created_at":"2026-11-29T00:00:00Z"}}
```

Errors: 401 UNAUTHORIZED, 403 ACCOUNT_INACTIVE, 404 PROFILE_NOT_FOUND, 405 METHOD_NOT_ALLOWED, 500 INTERNAL_ERROR, 503 AUTH_UNAVAILABLE. Gateway errors may differ.

Identity is derived from Auth `/user`, role and activation from `profiles`. Server-only credential reads the profile. Sign out if inactive/missing. Use this API in place of the frontend's direct profile SELECT. Deployment verified; authenticated HTTP tests pending.
