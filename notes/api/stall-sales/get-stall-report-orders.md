# GET get-stall-report-orders

**Status:** Active, v1. **Role:** Active Stall Client with an active assigned stall (open or closed). **Auth:** Valid Supabase Auth access token; `verify_jwt=true` and server-side user/profile lookup. No client-supplied stall or Buyer ID.

URL: `https://dnolwqbcfqgfootwjpnz.supabase.co/functions/v1/get-stall-report-orders`

## Query parameters

| Parameter | Required | Rules |
|---|---|---|
| `since` | Yes | ISO 8601 timestamp with seconds and `Z` or UTC offset. |
| `until` | No | ISO 8601 timestamp, defaults to server's current time; must be later than since. Range max 31 days. Supply explicitly for pagination. |
| `limit` | No | Integer 1–200, default 200. |
| `offset` | No | Integer 0–2147483647, default 0. |

The half-open range includes orders whose `created_at` falls within `[since, until)`, OR completed orders whose `completed_at` falls within that range. The second condition preserves sales from orders placed before the reporting period. Each order is returned once, oldest placed first, then UUID ascending. No matching orders returns `data: []`. All statuses can be returned; only completed orders are revenue. Report data is read-only; no payment or inventory updates happen here. Do not send an order ID, stall ID or Buyer ID to select another account's data.

Example:

```js
var rows = await auth.callFunction(
  'get-stall-report-orders?since=' + encodeURIComponent('2026-11-17T00:00:00+08:00') +
  '&until=' + encodeURIComponent('2026-12-01T00:00:00+08:00') + '&limit=200&offset=0',
  'GET'
);
```

`auth.callFunction` unwraps `data`. If using `supabase.functions.invoke` instead, check `error` and the returned envelope. Use an authenticated client. Do not send a service role key.

## Success (200)

Illustrative response (not live order data):

```json
{
  "success": true,
  "message": "Sales report orders retrieved successfully.",
  "data": [
    {
      "id": "11111111-1111-4111-8111-111111111111",
      "order_number": "Q-1001",
      "stall_id": "22222222-2222-4222-8222-222222222222",
      "stall_name": "Test Stall",
      "buyer_name": "Test Buyer",
      "status": "completed",
      "payment_mode": "cash",
      "payment_status": "paid_cash",
      "total": 100.00,
      "pickup_time": null,
      "created_at": "2026-11-30T04:00:00Z",
      "ready_at": "2026-11-30T04:10:00Z",
      "claim_deadline": "2026-11-30T04:40:00Z",
      "paid_at": "2026-11-30T04:15:00Z",
      "completed_at": "2026-11-30T04:15:00Z",
      "voided_at": null,
      "items": [{"food_item_id":"33333333-3333-4333-8333-333333333333","name":"Rice meal","quantity":2,"unit_price":50.00}]
    }
  ]
}
```

Same shape as Cycle 5 stall-order responses. Dates are ISO timestamps, nullable where applicable. `status` is `ongoing`, `preparing`, `ready`, `completed`, `cancelled`, or `void`. `payment_mode` is `cash` or `online`; `payment_status` is `unpaid`, `paid_online`, or `paid_cash`. `voided_at` is also used for cancellation timestamps. Numeric totals are PHP; convert using `Number()` as needed. QR tokens and Buyer IDs are intentionally omitted.

## Errors

Envelope: `{ "success": false, "message": "...", "error": { "code": "..." } }`. Gateway errors may have a different shape.

| HTTP | Code | Meaning |
|---|---|---|
| 400 | INVALID_REQUEST | Invalid date range or pagination |
| 401 | UNAUTHORIZED | Missing, invalid or expired session |
| 403 | FORBIDDEN | Caller is not an active Stall Client |
| 403 | ACCOUNT_INACTIVE | Profile inactive |
| 404 | PROFILE_NOT_FOUND | Profile unavailable |
| 404 | STALL_NOT_FOUND | No active assigned stall |
| 405 | METHOD_NOT_ALLOWED | Use GET (OPTIONS allowed) |
| 500 | INTERNAL_ERROR | Unexpected error |
| 503 | AUTH_UNAVAILABLE | Authentication service unavailable |

On errors, show a clear retry message; do not display a partial report as complete. Refresh after a connection failure. Use an empty state for a successful empty list, not for a failed request.
