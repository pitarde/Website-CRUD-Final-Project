# Cycle 2 — Stall and Menu Management

Status: database and eight Edge Functions deployed (v1); SQL permission checks passed. Stall Client provisioning, integration and black-box tests pending. Migration: `20261130083212_cycle_02_stalls_and_menu`.

Base URL: `https://dnolwqbcfqgfootwjpnz.supabase.co/functions/v1/`. Follow [API standards](../api-standards.md). All requests require a signed-in active user; only a Stall Client can write to their own active stall. No frontend `.from()`, `.rpc()` or direct Storage upload calls. Public photo URLs may be used in `<img>` tags. Keep the publishable key in the browser, not the service-role key.

| Endpoint | Method | Success | Data |
|---|---|---|---|
| [get-stalls](get-stalls.md) | GET | 200 | Stall array |
| [get-stall](get-stall.md) | GET | 200 | Stall object |
| [update-stall](update-stall.md) | PATCH | 200 | Stall object |
| [get-food-items](get-food-items.md) | GET | 200 | Food item array |
| [create-food-item](create-food-item.md) | POST | 201 | Food item object |
| [update-food-item](update-food-item.md) | PATCH | 200 | Food item object |
| [archive-food-item](archive-food-item.md) | PATCH | 200 | Food item object |
| [upload-food-image](upload-food-image.md) | POST | 201 | Image URL and path |

## Response contracts

Success envelope: `{ "success": true, "message": "...", "data": ... }`. Errors: `{ "success": false, "message": "...", "error": { "code": "..." } }`. JWT gateway errors may have a different shape. Treat non-2xx as errors. Common status/code pairs: 400 INVALID_REQUEST / INVALID_IMAGE, 401 UNAUTHORIZED, 403 FORBIDDEN / ACCOUNT_INACTIVE, 404 PROFILE_NOT_FOUND / STALL_NOT_FOUND / ITEM_NOT_FOUND, 405 METHOD_NOT_ALLOWED, 409 CONFLICT (duplicate stall name), 500 INTERNAL_ERROR / UPLOAD_FAILED, 503 AUTH_UNAVAILABLE.

Illustrative stall data object:

```json
{"id":"00000000-0000-4000-8000-000000000001","name":"Test Stall","tagline":"Fresh meals","prep_min":5,"prep_max":10,"is_open":false,"is_active":true,"created_at":"2026-11-30T00:00:00Z"}
```

Illustrative food item data object:

```json
{"id":"00000000-0000-4000-8000-000000000002","stall_id":"00000000-0000-4000-8000-000000000001","name":"Rice Meal","category":"Rice meals","description":"Chicken and rice","image_url":null,"price":65.5,"quantity":10,"is_archived":false,"created_at":"2026-11-30T00:00:00Z","updated_at":"2026-11-30T00:00:00Z"}
```

## Validation and display rules

- Stall name: trimmed, 2–40 characters, case-insensitive unique; tagline: 0–120 characters. Preparation times must be supplied together as `(null,null)`, `(5,10)`, `(10,15)`, `(15,20)` or `(20,30)`.
- Food name: trimmed, 1–60 characters. Description: 0–160 characters. Category: `Rice meals`, `Snacks`, `Drinks`, `Desserts`, `Others` (default). Price must be a JSON number, PHP 1–9999.99, at most two decimal places; entered quantity must be an integer 0–999. Database quantity permits higher values for future order restoration, while the Cycle 2 write APIs cap manual input at 999. Zero means Sold Out; 1–5 Low stock, >5 available. These are derived in UI; no separate status field.
- Only non-archived items visible to non-owners; own menu includes archived. Archive/restore is a flag update, never a hard delete. Closed stalls stay visible, inactive stalls are hidden. Ordering enforcement belongs to Cycle 3.
- `image_url` can be omitted or null; when supplied it must be an existing URL returned by `upload-food-image` for the same stall. Sending null removes the item image reference. Upload before saving; if saving fails, an unreferenced photo may remain. Old photo cleanup is not implemented yet. Do not store secrets or private images in this public bucket; archived photos remain accessible by a known URL.
- List APIs support `limit` (1–1000, default 1000) and `offset` (default 0). Request further pages when a page is full.

## Integration with Ken’s frontend

Replace the direct Supabase store branch in `frontend/js/stall-store.js` and catalogue reads in `frontend/js/buyer-store.js`. Preserve the existing public store methods and map snake_case response fields to the UI’s camelCase shape. Use `Number(row.price)` and `row.image_url`. Do not pass owner_id or stall_id for writes; the server resolves ownership. Keep Cycle 3+ operations in preview/disabled as appropriate.

```js
async function call(name, method = 'GET', body) {
  const options = { method };
  if (body !== undefined) options.body = body;
  const { data, error } = await supabase.functions.invoke(name, options);
  if (error) {
    let detail;
    try { detail = await error.context?.json(); } catch (_) {}
    throw new Error(detail?.message || error.message || 'Request failed');
  }
  if (!data?.success) throw new Error(data?.message || 'Request failed');
  return data.data;
}
const myStall = await call('get-stall');
const menu = await call('get-food-items');
const stalls = await call('get-stalls');
const buyerMenu = await call('get-food-items?stall_id=' + encodeURIComponent(stallId));
```

Upload example (use existing frontend resize helper to generate a JPEG Blob):

```js
const form = new FormData();
form.append('file', resizedBlob, 'food.jpg');
const uploaded = await call('upload-food-image', 'POST', form);
const item = await call('create-food-item', 'POST', {
  name: 'Rice Meal', category: 'Rice meals', description: 'Chicken and rice',
  price: 65, quantity: 10, image_url: uploaded.image_url
});
```

Do not set `Content-Type` manually for FormData; browser supplies boundary. Use the authenticated Supabase client so the SDK supplies user token and public API key.

## Test prerequisites

One active Stall Client with an assigned active stall and an active Buyer. Create a test account through Supabase Auth; backend developer must promote it to stall and create its stall in a trusted DB operation. No public stall-registration or admin provisioning endpoint in Cycle 2. Black-box tests are in Google Docs Testing → Cycle 2. Runtime behavior, including upload and authorization, remains unverified until integration.
