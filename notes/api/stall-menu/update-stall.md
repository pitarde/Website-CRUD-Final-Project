# PATCH update-stall

Deployed v1 in IT412. JWT verification enabled.

Endpoint: `PATCH https://dnolwqbcfqgfootwjpnz.supabase.co/functions/v1/update-stall`

Access: Active authenticated Stall Client with an assigned active stall; ownership determined server-side.

Headers: `Authorization: Bearer <user-access-token>` and `apikey: <publishable-key>`. For JSON requests use `Content-Type: application/json`.

## Request

JSON: one or more of `name`, `tagline`, `prep_min`, `prep_max`, `is_open`. Prep fields must be sent together; use null for both to clear. No ID or owner fields.

## Frontend example

```js
const {data,error} = await supabase.functions.invoke("update-stall", {method:"PATCH",body:{name:"Campus Meals",is_open:true}});
if (error) throw error;
const stall = data.data;
```

## Response

200: updated stall object. Standard success/error envelopes and common errors are defined in [Cycle 2 API index](README.md).

409 CONFLICT for a duplicate stall name. No deactivation or reassignment via this API.
