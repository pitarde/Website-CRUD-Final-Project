# Cycle 5 — Order Management

## Status

Deployed to Supabase IT412 (`dnolwqbcfqgfootwjpnz`). Database assertions passed using `service_role` and test changes rolled back. The automatic voiding Cron job is active and successful runs were observed. Integrated website testing remains pending; finish Cycle 4 integration and testing first.

Migrations:
- `20261130140315_cycle_05_order_management`
- `20261130140334_cycle_05_auto_void_cron`

Base URL: `https://dnolwqbcfqgfootwjpnz.supabase.co/functions/v1/`

All application access goes through Edge Functions; only authentication uses Supabase Auth directly. Send the signed-in user's access token as `Authorization: Bearer <access_token>` and the project's publishable key as `apikey`. Never expose a service-role key. All four endpoints require an active `stall` profile and an assigned active stall. The server derives the stall from the authenticated account. Never send a stall ID or actor ID from the browser.

## Endpoints

| Method | Function | Result (`data`) |
|---|---|---|
| GET | [get-stall-orders](get-stall-orders.md) | Array of order objects |
| PATCH | [set-order-status](set-order-status.md) | Updated order object |
| POST | [find-order-by-token](find-order-by-token.md) | Order object or `null` |
| POST | [complete-order](complete-order.md) | Completed order object |

All are deployed as v1 with JWT verification enabled.

## Response format

HTTP 200: `{ "success": true, "message": "Order operation successful.", "data": ... }`

Errors: `{ "success": false, "message": "Human-readable message", "error": { "code": "ERROR_CODE" } }` (gateway authentication errors may differ).

Common error codes: `UNAUTHORIZED` (401), `FORBIDDEN` / `ACCOUNT_INACTIVE` (403), `PROFILE_NOT_FOUND` / `STALL_NOT_FOUND` (404), `INVALID_REQUEST` (400), `METHOD_NOT_ALLOWED` (405), `AUTH_UNAVAILABLE` (503), `INTERNAL_ERROR` (500), `RETRY_ORDER` (409). Endpoint-specific codes are listed in each file.

## Stall order object

```json
{
  "id": "11111111-1111-4111-8111-111111111111",
  "order_number": "Q-1001",
  "stall_id": "22222222-2222-4222-8222-222222222222",
  "stall_name": "Grill Station",
  "buyer_name": "Example Buyer",
  "status": "ready",
  "payment_mode": "cash",
  "payment_status": "unpaid",
  "total": 75,
  "pickup_time": null,
  "created_at": "2026-11-30T13:00:00Z",
  "ready_at": "2026-11-30T13:10:00Z",
  "claim_deadline": "2026-11-30T13:40:00Z",
  "paid_at": null,
  "completed_at": null,
  "voided_at": null,
  "items": [{"food_item_id":"33333333-3333-4333-8333-333333333333","name":"Rice meal","quantity":1,"unit_price":75}]
}
```

Example values only. Timestamps are ISO 8601; optional timestamps may be null. Amounts are PHP. `items` use the checkout snapshots. Statuses: `ongoing`, `preparing`, `ready`, `completed`, `cancelled`, `void`. Payment statuses: `unpaid`, `paid_online`, `paid_cash`. Buyer ID and QR token are intentionally absent. The buyer-side Cycle 4 `get-orders` response still supplies the buyer's own token.

## Integration guide for Ken

Use the existing `QuickieAuth.callFunction` helper (returns the unwrapped `data` field). Replace legacy direct-table/RPC methods in `frontend/js/stall-orders-store.js` with Edge Function calls. Example mapping:

```js
function fromOrder(r) {
  if (!r) return null;
  return {
    id: r.id, number: r.order_number, buyerName: r.buyer_name,
    status: r.status, paymentMode: r.payment_mode,
    paymentStatus: r.payment_status, total: Number(r.total),
    items: (r.items || []).map(i => ({
      foodItemId: i.food_item_id, name: i.name,
      quantity: i.quantity, unitPrice: Number(i.unit_price)
    })),
    pickupTime: r.pickup_time, createdAt: r.created_at,
    readyAt: r.ready_at, claimDeadline: r.claim_deadline,
    paidAt: r.paid_at, completedAt: r.completed_at, voidedAt: r.voided_at
  };
}
const auth = window.QuickieAuth;
const ordersApi = {
  async listOrders() {
    const all = [];
    for (let offset = 0; ; offset += 200) {
      const rows = await auth.callFunction(
        'get-stall-orders?limit=200&offset=' + offset, 'GET');
      all.push(...rows.map(fromOrder));
      if (rows.length < 200) return all;
    }
  },
  async setStatus(id, status) {
    return fromOrder(await auth.callFunction('set-order-status', 'PATCH',
      {order_id: id, status}));
  },
  async findByToken(input) {
    return fromOrder(await auth.callFunction('find-order-by-token', 'POST',
      {proof: String(input || '').trim()}));
  },
  async complete(id, proof) {
    return fromOrder(await auth.callFunction('complete-order', 'POST', {
      order_id: id, proof: String(proof.token || '').trim(),
      cash_received: Boolean(proof.cashReceived)
    }));
  }
};
```

Merge these methods into the connected store; do not enable preview writes or direct `.from()` / `.rpc()`. The list is newest first; pagination is offset-based and should be refreshed if results shift. The UI's local buyer-name/order-number search is supported; optionally use `search` on the list endpoint. Remove claim-code search against the list: the secret is not returned. Keep `listOrdersSince` disconnected until Cycle 7 unless implemented through a documented Edge Function.

### Required change in `stall-orders.js`

`handleProof(text)` must always call `store.findByToken(text)`, even when a specific order is already selected. Do not use local `tokenMatches` or derive a code from a stall-side token. If the result is null, reject; if a specific order is selected, require the returned ID to equal that order's ID. Require status `ready` before enabling completion. Use the server-returned order to refresh status and payment information; preserve/reconfirm cash receipt when the selected order changes. Keep `verified` false until the lookup succeeds. Catch errors (including `AMBIGUOUS_CODE`) and display the message, reset proof state, and keep Complete disabled. Send the original proof to `complete-order`; a successful lookup does not itself complete anything. Clear verification when changing orders or proof. Ignore stale async lookup results if the dialog closes or a newer scan starts.

For full QR proof, the server checks both the order number and the UUID in `QUICKIE|Q-1001|<uuid>`. A six-character hexadecimal claim code is case-insensitive, and is rejected if ambiguous within the stall's orders. Ask for the full QR in that case. Do not log proof strings or cache them beyond the claim dialog. Do not expose the buyer's full token in a stall order response.

The server rechecks status, ownership, proof, deadline and cash receipt at completion. Use the returned object or refresh the list on success. For failures use `error.code` and `error.message`. The existing 15-second polling can remain. `get-stall-orders` triggers a scoped expiry sweep; no browser Cron/RPC call is needed. The database Cron runs every minute regardless of the browser. A sweep processes up to 200 due orders; a backlog may take multiple runs. Claims are rejected after the actual deadline even before the scheduled sweep.

## Business rules

- Ongoing → Preparing → Ready → Completed; expired Ready → Order Void. Buyer cancellation belongs to Cycle 6.
- Ready sets `ready_at` and `claim_deadline = max(ready_at, pickup_time if provided) + grace_period_minutes` (default 30). Existing deadlines are not recalculated when the setting changes later.
- Cash receipt and completion are one transaction; unpaid orders require `cash_received: true`. Paid Online remains unchanged. Repeating valid completion on an already completed order returns that record without another payment.
- Automatic voiding restores reserved quantities once, including archived food items (which remain archived). Paid Online voided orders keep their simulated payment record; no refund is made.
- Full QR tokens are unique. Manual six-hex-character codes can collide; the server rejects ambiguous codes. This is a fallback for authorized stall operators, not a substitute for a real payment provider.
- Server-only `settings` holds `grace_period_minutes` (5–120, initially 30). Administrator editing is Cycle 8. No direct table grants to anon/authenticated.

## Verification / limitations

Verified database transitions, payment conditions, correct QR and short-code lookup, wrong proof, ownership, deadline, restoration once, and server-only permissions. Scheduled runs succeeded. Camera scanning, actual authenticated HTTP calls and integrated page behavior still need testing. The six-character collision rejection branch is implemented but has not been separately exercised with a forced collision. Cycle 4 is not assumed passed. Existing orders were preserved. Do not reset the live grace period simply to shorten a test without agreement.
