# POST create-food-item

Deployed v1 in IT412. JWT verification enabled.

Endpoint: `POST https://dnolwqbcfqgfootwjpnz.supabase.co/functions/v1/create-food-item`

Access: Active authenticated Stall Client with an assigned active stall; ownership determined server-side.

Headers: `Authorization: Bearer <user-access-token>` and `apikey: <publishable-key>`. For JSON requests use `Content-Type: application/json`.

## Request

JSON required: `name`, `price`, `quantity`. Optional `category`, `description`, `image_url`. No `stall_id`, `id` or `is_archived`.

## Frontend example

```js
const {data,error} = await supabase.functions.invoke("create-food-item", {method:"POST",body:{name:"Rice Meal",category:"Rice meals",description:"Chicken and rice",price:65,quantity:10,image_url:null}});
if (error) throw error;
const item = data.data;
```

## Response

201: created food item object. Standard success/error envelopes and common errors are defined in [Cycle 2 API index](README.md).

Defaults: category Others, description empty, image null, is_archived false. Upload image separately first if needed.
