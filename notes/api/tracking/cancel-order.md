# POST cancel-order

Deployed v1 in IT412. Active authenticated Buyer only.

`POST /functions/v1/cancel-order`

## Request

```json
{"order_id":"11111111-1111-4111-8111-111111111111"}
```

Only `order_id` (UUID) is accepted. Buyer identity is derived from authentication. The order must belong to the Buyer and be `ongoing`. A retry on an already cancelled order returns its current cancelled record without restoring stock again. Preparing, ready, completed, and void orders cannot be cancelled.

## Response

HTTP 200, standard success envelope; `data` is a single order object matching [list-my-orders](list-my-orders.md), with `status: "cancelled"`, cancellation timestamp in `voided_at`, and `qr_token: null`. The cancellation and stock restoration occur in a single database transaction. Original item/price snapshots, payment method and payment status are retained. Simulated paid-online orders can be cancelled while ongoing; no real refund. No order is deleted.

## Errors

| HTTP | Code | Meaning |
|---|---|---|
| 400 | INVALID_REQUEST | Malformed body or order ID |
| 401 | UNAUTHORIZED | Missing or invalid session |
| 403 | FORBIDDEN / ACCOUNT_INACTIVE | Wrong role or deactivated account |
| 404 | ORDER_NOT_FOUND | Missing order or belongs to another Buyer |
| 404 | PROFILE_NOT_FOUND | No profile |
| 405 | METHOD_NOT_ALLOWED | Incorrect HTTP method |
| 409 | ORDER_LOCKED | Order has left Ongoing |
| 409 | RETRY_ORDER | Temporary database contention |
| 500 | INTERNAL_ERROR | Operation could not be confirmed; refresh or retry |
| 503 | AUTH_UNAVAILABLE | Authentication unavailable |

```js
const cancelled = await auth.callFunction('cancel-order', 'POST', { order_id: id });
```

Refresh the Buyer order list and stall menu after success. If the connection drops, retry the same order ID safely. A conflict with the stall starting preparation is resolved by row locking: only one valid state transition can win. If preparation wins, cancellation is rejected; if cancellation wins, preparation is rejected.
