# PATCH set-payment-mode

Deployed v1. Active Buyer only; each order must be owned by the caller. JWT verification enabled. See [Cycle 4 API index](README.md) for headers and standard errors.

Endpoint: `PATCH /functions/v1/set-payment-mode`

## JSON request

```json
{
  "order_ids": ["11111111-1111-4111-8111-111111111111"],
  "payment_mode": "cash"
}
```

1–100 distinct order UUIDs, `payment_mode` exactly `cash` or `online`. Only these two fields are accepted. All orders must be ongoing and unpaid. Cash confirmation is not cash receipt; setting online alone is not a payment. No change to `paid_at`, payment status, stock, QR token, or order status.

## Response

HTTP 200 `{success:true,message:"Payment method saved successfully.",data:[...]}` with the complete updated [order objects](../ordering/get-orders.md), including `qr_token`, `paid_at`, and `items`. Batch atomicity: unknown/foreign ID (404), paid order (409 `ALREADY_PAID`) or locked status (409 `ORDER_LOCKED`) rejects the whole operation. Cancelled/void orders are locked. Repeating an eligible mode selection is safe.

```js
const rows = await auth.callFunction('set-payment-mode', 'PATCH', {
  order_ids: ids, payment_mode: 'cash'
});
```
