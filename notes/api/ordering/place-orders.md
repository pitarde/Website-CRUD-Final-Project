# POST place-orders

Deployed v1 in IT412. JWT verification enabled. Active Buyers only.

Endpoint: `POST https://dnolwqbcfqgfootwjpnz.supabase.co/functions/v1/place-orders`

Headers: `Authorization: Bearer <user-access-token>`, `apikey: <publishable-key>`, `Content-Type: application/json`.

## Request

```json
{
  "request_id": "00000000-0000-4000-8000-000000000001",
  "lines": [
    {"food_item_id": "00000000-0000-4000-8000-000000000002", "quantity": 2}
  ],
  "pickup_time": null,
  "payment_mode": "cash"
}
```

All IDs in examples are illustrative. Required: UUID `request_id`, array `lines` (1–100 distinct item IDs), and `payment_mode` (`cash` or `online`). Each line must contain only UUID `food_item_id` and whole-number `quantity` (1–999). `pickup_time` may be omitted or null; otherwise use an ISO 8601 date-time with offset or Z, today in Asia/Manila, at least ten minutes from server time. Allow enough time for network delay, e.g. choose 11 minutes or later. No caller-supplied user ID, price, total, stall ID or order status is accepted.

## Frontend example

```js
// Allocate ONCE per checkout attempt; store alongside the submitted payload.
// If the network fails and the result is uncertain, retry this exact payload.
const payload = {
  request_id: crypto.randomUUID(),
  lines: request.lines.map(l => ({ food_item_id: l.itemId, quantity: l.quantity })),
  pickup_time: request.pickupTime ? request.pickupTime.toISOString() : null,
  payment_mode: request.paymentMode || 'cash'
};
// Persist payload before sending if a reload could otherwise lose it.
async function submitCheckout(payload) {
  const { data, error } = await supabase.functions.invoke('place-orders', {
    method: 'POST', body: payload
  });
  if (error) {
    const body = await error.context?.json?.().catch(() => null);
    const e = new Error(body?.message || error.message);
    e.code = body?.error?.code || 'NETWORK_ERROR';
    throw e;
  }
  if (!data?.success) throw new Error(data?.message || 'Checkout failed');
  return data.data;
}
const orders = await submitCheckout(payload);
// Clear the cart only after confirmed success. Navigate using returned order IDs.
```

## Response

200 for successful creation and successful replay. The array contains one order per distinct stall. Example:

```json
{
  "success": true,
  "message": "Orders retrieved or placed successfully.",
  "data": [
    {
      "id": "00000000-0000-4000-8000-000000000003",
      "order_number": "Q-1001",
      "stall_id": "00000000-0000-4000-8000-000000000004",
      "stall_name": "Test Stall",
      "total": 70.50,
      "status": "ongoing",
      "payment_mode": "cash",
      "payment_status": "unpaid",
      "pickup_time": null,
      "created_at": "2026-11-30T09:30:00Z",
      "items": [{"food_item_id":"00000000-0000-4000-8000-000000000002","name":"Sample Rice Meal","quantity":2,"unit_price":35.25}]
    }
  ]
}
```

The server derives buyer identity from the verified access token. Order totals use current database prices and quantities. All cart lines are validated, stock is locked and reserved, and all orders are created in one transaction. No partial success. A sold-out, insufficient-stock, archived or closed-stall line rejects the whole request. Initial payment status is unpaid regardless of mode. QR token and payment actions are not exposed yet.

A request ID is scoped to its Buyer. Repeating the same normalized payload with the same ID returns the original order IDs/current order state without another deduction; changing the payload under the same ID fails. Line order does not matter. After an ambiguous failure retain the exact request and retry; a new ID is for a genuinely new checkout.

## Errors

Function-generated errors use `{success:false,message,error:{code}}`; gateway errors may differ.

| HTTP | Code | Frontend handling |
|---|---|---|
| 400 | `INVALID_REQUEST`, `INVALID_PAYMENT_MODE`, `DUPLICATE_ITEM` | Validate cart/form |
| 400 | `INVALID_PICKUP_TIME` | Choose a valid pickup time |
| 401 | `UNAUTHORIZED` | Sign in again |
| 403 | `FORBIDDEN`, `ACCOUNT_INACTIVE` | Deny access |
| 404 | `PROFILE_NOT_FOUND` | Account unavailable |
| 404 | `ITEM_NOT_FOUND` | Map to existing `gone` error; refresh cart/menu |
| 409 | `STALL_CLOSED` | Map to `closed`; refresh cart/menu |
| 409 | `INSUFFICIENT_STOCK` | Map to `stock`; refresh cart/menu |
| 409 | `REQUEST_CONFLICT` | Do not resubmit a different payload under this ID |
| 409 | `RETRY_CHECKOUT` | Retry exact payload with same ID |
| 405 | `METHOD_NOT_ALLOWED` | Use POST |
| 500 | `INTERNAL_ERROR` | Retry same payload if outcome uncertain |
| 503 | `AUTH_UNAVAILABLE` | Retry when service recovers |

Do not map all errors to generic network errors. Use `error.code` for the cart UI and handle non-2xx responses. No direct frontend RPC or database calls.
