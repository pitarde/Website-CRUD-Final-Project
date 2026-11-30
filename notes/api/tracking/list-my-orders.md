# GET list-my-orders

Deployed v1 in IT412. Active authenticated Buyer only.

`GET /functions/v1/list-my-orders?limit=100&offset=0`

No request body. `limit` (default 100, 1–200) and `offset` (default 0, nonnegative integer up to 2147483647) apply only to terminal history (`completed`, `cancelled`, `void`). All active orders (`ongoing`, `preparing`, `ready`) are included regardless of the history page. Results sorted by `created_at` descending, then `id` descending. An account with no orders receives `data: []`.

## Response

200 with `data` an array of order objects. Example (illustrative identifiers):

```json
{
  "success": true,
  "message": "Orders retrieved successfully.",
  "data": [{
    "id": "11111111-1111-4111-8111-111111111111",
    "order_number": "Q-1001",
    "stall_id": "22222222-2222-4222-8222-222222222222",
    "stall_name": "Test Stall",
    "total": 70,
    "status": "ready",
    "payment_mode": "cash",
    "payment_status": "unpaid",
    "pickup_time": null,
    "created_at": "2026-11-30T04:00:00Z",
    "ready_at": "2026-11-30T04:10:00Z",
    "claim_deadline": "2026-11-30T04:40:00Z",
    "completed_at": null,
    "voided_at": null,
    "paid_at": null,
    "prep_min": 5,
    "prep_max": 10,
    "qr_token": "33333333-3333-4333-8333-333333333333",
    "items": [{"food_item_id":"44444444-4444-4444-8444-444444444444","name":"Rice meal","quantity":2,"unit_price":35}]
  }]
}
```

`stall_name`, item `name`, and `unit_price` are historical snapshots. Prep estimates reflect current stall settings and may be null. Timestamps are ISO 8601 or null. QR token is null for terminal orders. QR payload for active orders: `QUICKIE|<order_number>|<qr_token>`. Use existing `order-qr.js` to render. Do not log the token. No other Buyer's order is returned, and no caller-supplied buyer_id is needed.

## Errors

400 INVALID_REQUEST (invalid pagination); 401 UNAUTHORIZED; 403 FORBIDDEN or ACCOUNT_INACTIVE; 404 PROFILE_NOT_FOUND; 405 METHOD_NOT_ALLOWED; 409 RETRY_ORDER (transient database contention); 500 INTERNAL_ERROR; 503 AUTH_UNAVAILABLE. See common API standards for authentication and envelopes.

```js
const rows = await auth.callFunction('list-my-orders', 'GET');
```
