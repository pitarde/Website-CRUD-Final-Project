# Cycle 4 — Payment API

Status: deployed to IT412 on 2026-11-30. Migration `20261130134820_cycle_04_payment`. Database assertions passed in rolled-back test transactions; integrated HTTP/UI tests pending.

Base: `https://dnolwqbcfqgfootwjpnz.supabase.co/functions/v1/`. JWT verification enabled. Use the active Buyer's access token in `Authorization: Bearer <token>` and the project publishable key in `apikey`. Never expose the service role key. All application operations go through Edge Functions; no browser `.from()` or `.rpc()` calls.

| Endpoint | Method | Purpose |
|---|---|---|
| [get-orders](../ordering/get-orders.md) | GET | Read own orders with stable QR tokens and payment timestamps (v2) |
| [set-payment-mode](set-payment-mode.md) | PATCH | Set cash/online method on unpaid ongoing orders |
| [simulate-online-payment](simulate-online-payment.md) | POST | Record simulated online payment on own eligible orders |

## Contract

Success: HTTP 200, `{success:true,message:string,data:Order[]}`. Failure: `{success:false,message:string,error:{code:string}}`; gateway responses can differ. All three endpoints return the same order shape (see get-orders). Each request handles up to 100 order IDs. Writes require distinct IDs and validate the entire batch before changing anything. A missing or foreign ID returns 404 with no partial update.

Cash confirmation changes the method only: `unpaid`, `paid_at:null`. Online success sets `payment_mode:online`, `payment_status:paid_online`, and `paid_at` on the server. No actual money moves. The failure simulator should make no successful payment request. Only unpaid ongoing orders can be newly paid or have their method changed. Repeating a successful online payment for already-paid-online, non-cancelled/non-void orders is safe and preserves the original timestamp. Cash receipt and actual claiming are Cycle 5. Payment does not change inventory or order lifecycle status. No separate cash-confirmation flag exists: cash is the default at checkout.

## Ken's integration checklist

- Keep Cycle 3 checkout using `place-orders`; load payment page using `get-orders` v2.
- In `buyer-store.js` update `fromOrder` to map `qrToken: r.qr_token || null` and `paidAt: r.paid_at || null`. Keep all existing mapping for historical item names and numeric totals.
- Override `setPaymentMode` and `payOnline` with the Edge Function calls below; enable `paymentReady` after integration. Keep Cycle 5 and Cycle 6 features disconnected.
- Use the actual per-order `payment_status` returned from the server; a URL fragment such as `#done` is not proof of payment. Do not label an unpaid online-selected order Paid Online, or treat mixed payment states as a single paid status. On refresh, fetch current data. Do not expose tokens in logs or share them in URLs.
- In `order-qr.js` retain `QUICKIE|<order_number>|<qr_token>`; render one QR per order. The existing six-character fallback is the uppercased first six hexadecimal characters of the UUID without hyphens. Full tokens are unique; short codes are not guaranteed unique. Cycle 5 must reject ambiguous short-code matches and verify stall ownership, status and payment before completing. Order number alone is not claim proof. If the QR library fails, show the existing claim code rather than implying an order number alone is sufficient.
- Keep the no-real-money notice. The simulated failure button must not call the success endpoint. Actual cash receipt and claim-deadline enforcement follow in Cycle 5.

```js
// Within orderApi, using the existing QuickieAuth wrapper that unwraps data.data:
setPaymentMode: function (ids, mode) {
  return auth.callFunction('set-payment-mode', 'PATCH', {
    order_ids: ids, payment_mode: mode
  }).then(rows => rows.map(fromOrder));
},
payOnline: function (ids) {
  return auth.callFunction('simulate-online-payment', 'POST', {
    order_ids: ids
  }).then(rows => rows.map(fromOrder));
}
```

## Errors

400 `INVALID_REQUEST`, 401 `UNAUTHORIZED`, 403 `FORBIDDEN` / `ACCOUNT_INACTIVE`, 404 `PROFILE_NOT_FOUND` / `ORDER_NOT_FOUND`, 405 `METHOD_NOT_ALLOWED`, 409 `ORDER_LOCKED` / `ALREADY_PAID` / `RETRY_PAYMENT`, 500 `INTERNAL_ERROR`, 503 `AUTH_UNAVAILABLE`. For an uncertain response refresh get-orders and retry the same operation if needed. No new checkout is required.

Testing: [Testing → Cycle 4](https://docs.google.com/document/d/1YNug_DiyqDR6LXZYb5krGsk2lctQyKlXJAbbAgK2pQA/edit?tab=t.p501ba6knxdw).
