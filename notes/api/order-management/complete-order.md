# POST complete-order

Deployed v1. Active Stall Client; only orders belonging to their active stall.

Endpoint: `POST /functions/v1/complete-order`

Request JSON (exactly these three fields):

```json
{
  "order_id":"11111111-1111-4111-8111-111111111111",
  "proof":"QUICKIE|Q-1001|22222222-2222-4222-8222-222222222222",
  "cash_received":true
}
```

`proof` is a full QR payload or six-hex-character claim code. `cash_received` must be a boolean; true only when cash has actually been collected for an unpaid order. For Paid Online, send false. The server validates the order, stall, status, deadline, proof and payment state together. For unpaid orders it records `paid_cash`, `payment_mode: cash`, and `paid_at` before returning the completed order (same transaction). For already Paid Online, the payment record is preserved. Replaying a valid proof for an already completed order does not record another payment or consume inventory again.

```js
const order = await QuickieAuth.callFunction('complete-order', 'POST', {
  order_id: orderId, proof: claimProof, cash_received: cashActuallyReceived
});
```

HTTP 200 with completed order object. HTTP 400 `INVALID_REQUEST` / `INVALID_PROOF`; 404 `ORDER_NOT_FOUND`; HTTP 409 `PROOF_MISMATCH`, `AMBIGUOUS_CODE`, `ORDER_VOID`, `ORDER_STATUS_CHANGED`, `CASH_REQUIRED`, or `RETRY_ORDER`. A deadline-expired order cannot be claimed even if a scheduled sweep has not run yet. Refresh the queue after a conflict. See [README](README.md).
