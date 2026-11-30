# PATCH update-food-item

Deployed v1 in IT412. JWT verification enabled.

Endpoint: `PATCH https://dnolwqbcfqgfootwjpnz.supabase.co/functions/v1/update-food-item`

Access: Active authenticated Stall Client with an assigned active stall; ownership determined server-side.

Headers: `Authorization: Bearer <user-access-token>` and `apikey: <publishable-key>`. For JSON requests use `Content-Type: application/json`.

## Request

JSON required: `id` UUID plus at least one of `name`, `category`, `description`, `price`, `quantity`, `image_url`.

## Frontend example

```js
const {data,error} = await supabase.functions.invoke("update-food-item", {method:"PATCH",body:{id:itemId,price:70,quantity:0}});
if (error) throw error;
const item = data.data;
```

## Response

200: updated food item object. Standard success/error envelopes and common errors are defined in [Cycle 2 API index](README.md).

404 ITEM_NOT_FOUND for missing or another stall’s item. Omit image_url to preserve the photo. Use archive endpoint to change archive status. Timestamp updated automatically.
