# GET get-stalls

Deployed v1 in IT412. JWT verification enabled.

Endpoint: `GET https://dnolwqbcfqgfootwjpnz.supabase.co/functions/v1/get-stalls`

Access: Any active authenticated non-anonymous Buyer, Stall Client or Administrator.

Headers: `Authorization: Bearer <user-access-token>` and `apikey: <publishable-key>`. For JSON requests use `Content-Type: application/json`.

## Request

No body. Optional query parameters `limit`, `offset`.

## Frontend example

```js
const { data, error } = await supabase.functions.invoke("get-stalls", {method:"GET"});
if (error) throw error;
const stalls = data.data;
```

## Response

200: array of stall objects, sorted by name then ID. Standard success/error envelopes and common errors are defined in [Cycle 2 API index](README.md).

Only active stalls, including closed stalls. Empty array when none exist.
