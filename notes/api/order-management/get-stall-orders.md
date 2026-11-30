# GET get-stall-orders

Deployed v1. Active Stall Client; server determines own active stall.

Endpoint: `GET /functions/v1/get-stall-orders`

Optional query parameters:

| Parameter | Type | Default | Rule |
|---|---|---|---|
| `limit` | integer | 200 | 1–200 |
| `offset` | integer | 0 | 0–2147483647 |
| `search` | text | empty | Up to 100 characters; case-insensitive substring of buyer name or order number |

Returns all statuses for the stall, newest first (created_at descending, ID descending). The server sweeps expired Ready orders for this stall before reading. No QR token/claim code is returned. See [README](README.md) for the order schema and common errors.

```js
const rows = await QuickieAuth.callFunction(
  'get-stall-orders?limit=200&offset=0&search=' + encodeURIComponent('Example'), 'GET');
```

HTTP 200 with `data: []` if no matches. HTTP 400 `INVALID_REQUEST` for invalid pagination/search. HTTP 404 `STALL_NOT_FOUND` if no active assigned stall. Use polling/refresh; no direct RPC invocation.
