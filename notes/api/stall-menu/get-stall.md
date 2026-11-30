# GET get-stall

Deployed v1 in IT412. JWT verification enabled.

Endpoint: `GET https://dnolwqbcfqgfootwjpnz.supabase.co/functions/v1/get-stall`

Access: Any active authenticated non-anonymous Buyer, Stall Client or Administrator.

Headers: `Authorization: Bearer <user-access-token>` and `apikey: <publishable-key>`. For JSON requests use `Content-Type: application/json`.

## Request

No body. Optional `stall_id` UUID query parameter. Omit it to retrieve the signed-in Stall Client’s own stall (other roles must supply it).

## Frontend example

```js
const {data,error} = await supabase.functions.invoke("get-stall", {method:"GET"});
if (error) throw error;
const stall = data.data;
// Buyer: invoke("get-stall?stall_id=" + encodeURIComponent(stallId), {method:"GET"})
```

## Response

200: stall object. Standard success/error envelopes and common errors are defined in [Cycle 2 API index](README.md).

404 STALL_NOT_FOUND if the requested active stall does not exist; 403 if a non-Stall Client requests own stall without ID.
