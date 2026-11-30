# GET get-food-items

Deployed v1 in IT412. JWT verification enabled.

Endpoint: `GET https://dnolwqbcfqgfootwjpnz.supabase.co/functions/v1/get-food-items`

Access: Any active authenticated non-anonymous Buyer, Stall Client or Administrator.

Headers: `Authorization: Bearer <user-access-token>` and `apikey: <publishable-key>`. For JSON requests use `Content-Type: application/json`.

## Request

No body. `stall_id` UUID query parameter required for non-Stall Clients; omitted means own stall. Optional `limit`, `offset`.

## Frontend example

```js
const {data,error} = await supabase.functions.invoke("get-food-items", {method:"GET"});
if (error) throw error;
const items = data.data;
// Buyer: invoke("get-food-items?stall_id=" + encodeURIComponent(stallId), {method:"GET"})
```

## Response

200: food item array, newest first (ID tie-breaker). Standard success/error envelopes and common errors are defined in [Cycle 2 API index](README.md).

Own menu includes archived items. Other active stall menus exclude archived items. Quantity 0 is included for Sold Out display.
