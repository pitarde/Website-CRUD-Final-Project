# PATCH update-profile

Deployed v1, IT412. JWT verification enabled. Active authenticated non-anonymous users of all three roles may update their own full name only.

Endpoint: `PATCH https://dnolwqbcfqgfootwjpnz.supabase.co/functions/v1/update-profile`

Headers: bearer user access token, public API key, `Content-Type: application/json`.

```json
{"full_name":"Updated Name"}
```

Exactly one field is accepted. Name is trimmed, 1–100 characters, no control characters. Role, username, ID, activation status and other fields are rejected. The database update filters on the verified caller ID and `is_active=true`.

```js
const { data, error } = await supabase.functions.invoke('update-profile', {
  method:'PATCH', body:{full_name:newName}
});
if (error) throw error;
const updatedProfile = data.data;
```

HTTP 200 returns `success:true`, message `Profile updated successfully.`, and the same profile fields as get-profile.

Errors: 400 INVALID_REQUEST or INVALID_FULL_NAME, 401 UNAUTHORIZED, 403 ACCOUNT_INACTIVE, 404 PROFILE_NOT_FOUND, 405 METHOD_NOT_ALLOWED, 500 INTERNAL_ERROR, 503 AUTH_UNAVAILABLE. Gateway errors may differ. Service-role grants permit updating `full_name` only. Deployment and grants verified; HTTP tests pending.
