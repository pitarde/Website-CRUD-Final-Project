# PATCH archive-food-item

Deployed v1 in IT412. JWT verification enabled.

Endpoint: `PATCH https://dnolwqbcfqgfootwjpnz.supabase.co/functions/v1/archive-food-item`

Access: Active authenticated Stall Client with an assigned active stall; ownership determined server-side.

Headers: `Authorization: Bearer <user-access-token>` and `apikey: <publishable-key>`. For JSON requests use `Content-Type: application/json`.

## Request

JSON required: `id` UUID and `is_archived` boolean; no other fields.

## Frontend example

```js
const {data,error} = await supabase.functions.invoke("archive-food-item", {method:"PATCH",body:{id:itemId,is_archived:true}});
if (error) throw error;
const item = data.data;
```

## Response

200: updated food item object. Standard success/error envelopes and common errors are defined in [Cycle 2 API index](README.md).

Set false to restore. 404 ITEM_NOT_FOUND if missing or owned by another stall. No physical deletion.
