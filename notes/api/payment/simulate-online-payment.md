# POST simulate-online-payment

Deployed v1. Active Buyer only; each order must be owned by the caller. JWT verification enabled. This is a simulation; no real funds are charged. See [Cycle 4 API index](README.md) for headers and standard errors.

Endpoint: `POST /functions/v1/simulate-online-payment`

## JSON request

```json
{"order_ids":["11111111-1111-4111-8111-111111111111"]}
```

1–100 distinct order UUIDs. No additional fields. Do not submit totals, timestamps, payment status, or card details. The backend uses existing order totals. Unpaid ongoing orders become `payment_mode:online`, `payment_status:paid_online`, with server `paid_at`. Already-paid-online orders may be replayed (unless cancelled/void), retaining their original timestamp. Paid cash or locked unpaid orders cannot be paid online. The complete batch is validated before mutation. The simulated-failure UI does not invoke this success endpoint.

## Response

HTTP 200 `{success:true,message:"Simulated online payment recorded. No real money was charged.",data:[...]}` with complete updated [order objects](../ordering/get-orders.md). QR tokens stay stable. Unknown/foreign order returns 404 `ORDER_NOT_FOUND`; locked order returns 409 `ORDER_LOCKED`; paid cash returns 409 `ALREADY_PAID`. No partial batch update, no inventory adjustment, no lifecycle status change.

```js
const rows = await auth.callFunction('simulate-online-payment', 'POST', {
  order_ids: ids
});
```
