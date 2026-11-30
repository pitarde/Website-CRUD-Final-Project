# PATCH set-order-status

Deployed v1. Active Stall Client; only an order belonging to the caller's active stall.

Endpoint: `PATCH /functions/v1/set-order-status`

Request (JSON, exactly these fields):

```json
{"order_id":"11111111-1111-4111-8111-111111111111","status":"preparing"}
```

`status`: `preparing` or `ready`. Only `ongoing → preparing` and `preparing → ready` are allowed. A retry specifying the current permitted status returns the current order. On first transition to Ready, server sets `ready_at` and `claim_deadline`. No client timestamps. The default grace period is 30 minutes after the later of ready and scheduled pickup.

```js
const order = await QuickieAuth.callFunction('set-order-status', 'PATCH', {
  order_id: orderId, status: 'ready'
});
```

HTTP 200 with updated order object. HTTP 400 `INVALID_REQUEST` / `INVALID_STATUS`; 404 `ORDER_NOT_FOUND`; 409 `ORDER_STATUS_CHANGED` or `RETRY_ORDER`. See [README](README.md) for the shared response format. Refresh list after conflicts.
