# Cycle 6 — Order Tracking and History

IT412: `https://dnolwqbcfqgfootwjpnz.supabase.co/functions/v1/`

Deployed: `list-my-orders` v1 and `cancel-order` v1, JWT verification enabled. Migrations: `20261130142101_cycle_06_order_tracking_history`, `20261130142157_cycle_06_cancel_alias_fix`.

- [GET list-my-orders](list-my-orders.md)
- [POST cancel-order](cancel-order.md)

Both APIs require an active Buyer and derive identity from the validated access token. All application data operations use Edge Functions, never browser `.from()` or `.rpc()`. Send `Authorization: Bearer <user-access-token>` and `apikey: <publishable-key>`, plus `Content-Type: application/json` for POST. Success: `{success:true,message,data}`; function errors: `{success:false,message,error:{code}}`. Gateway errors may differ. Existing payment and checkout contracts are unchanged.

## Ken's integration checklist

In `frontend/js/buyer-store.js`, extend `fromOrder(r)` with:

```js
readyAt: r.ready_at || null,
claimDeadline: r.claim_deadline || null,
completedAt: r.completed_at || null,
voidedAt: r.voided_at || null,
prepMin: r.prep_min ?? null,
prepMax: r.prep_max ?? null,
```

Keep existing `qrToken: r.qr_token || null`, `paidAt`, numeric conversion for `total` and `unitPrice`, and `items` mapping. Add this object in the same scope as `fromOrder`, `auth`, and `OrderError`:

```js
var trackingApi = {
  listMyOrders: function () {
    return auth.callFunction('list-my-orders', 'GET').then(function (rows) {
      return rows.map(fromOrder);
    });
  },
  cancelOrder: function (id) {
    return auth.callFunction('cancel-order', 'POST', { order_id: id })
      .then(fromOrder, function (err) {
        var code = err && err.code;
        throw new OrderError(code === 'ORDER_LOCKED' ? 'locked' :
          code === 'ORDER_NOT_FOUND' ? 'gone' : 'network',
          (err && err.message) || 'Could not confirm cancellation. Refresh and retry.');
      });
  }
};
```

Add `trackingApi` after `paymentApi` in the existing `Object.assign(...)` store composition. Enable the My orders navigation/route and replace preview-only gates for tracking. Keep other future modules disconnected. Existing `tracking.js` polls every 10 seconds while visible; do not subscribe directly to database tables. On cancellation error refresh the list, re-enable the confirmation button if still ongoing, and prevent double submission while pending. QR is available only for active orders on the tracking endpoint. Render `voided_at` as cancellation time for cancelled orders and void time for voided orders.

History pagination: the default returns every active order plus 100 newest historical orders. To load older history use `?limit=100&offset=100`, then deduplicate by order ID (active orders recur on each page). Existing search works over loaded history; add Load more if supporting histories larger than 100. The status is authoritative; expiry is persisted by Cycle 5's minute-based Cron, so polling can briefly show ready after deadline; claiming is still rejected by the server at the deadline.

## Verification

Database assertions using service_role passed (buyer isolation, cancellation and stock restoration, repeated cancellation, preparing lock, simulated payment history, pagination). SQL alias issue corrected and retested. All 12 existing orders preserved. Authenticated HTTP / integrated black-box tests pending. No real refund or payment gateway. Cycle 5 must pass before Cycle 6 CHECK.
