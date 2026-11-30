# GET get-orders

Deployed v1 in IT412. JWT verification enabled. Active Buyers only; retrieves their own orders.

Endpoint: `GET https://dnolwqbcfqgfootwjpnz.supabase.co/functions/v1/get-orders?ids=<uuid>,<uuid>`

Headers: `Authorization: Bearer <user-access-token>`, `apikey: <publishable-key>`. No JSON body. Query `ids` is required: 1–100 comma-separated UUIDs. Repeated IDs are deduplicated. If any requested ID is not owned by the caller or does not exist, the entire request fails with 404 `ORDER_NOT_FOUND` (no partial result or disclosure of ownership).

## Frontend example

```js
async function getOrders(ids) {
  const { data, error } = await supabase.functions.invoke(
    'get-orders?ids=' + encodeURIComponent(ids.join(',')),
    { method: 'GET' }
  );
  if (error) throw error;
  if (!data?.success) throw new Error(data?.message || 'Could not load orders');
  return data.data.map(r => ({
    id: r.id, number: r.order_number, stallId: r.stall_id,
    stallName: r.stall_name, total: Number(r.total), status: r.status,
    paymentMode: r.payment_mode, paymentStatus: r.payment_status,
    pickupTime: r.pickup_time, createdAt: r.created_at,
    items: r.items.map(i => ({ foodItemId: i.food_item_id, name: i.name,
      quantity: i.quantity, unitPrice: Number(i.unit_price) }))
  }));
}
```

## Response

200 `{ "success": true, "message": "Orders retrieved successfully.", "data": [...] }`.

Every order uses the same shape as [place-orders](place-orders.md), including its line items and historical names/prices. Results are sorted by order number, not necessarily the submitted ID order. No QR token is returned in Cycle 3. This endpoint supports the read-only order confirmation and the handoff to Cycle 4; payment changes, QR display, cancellation and order history are later modules.

Errors: 400 `INVALID_REQUEST`; 401 `UNAUTHORIZED`; 403 `FORBIDDEN` / `ACCOUNT_INACTIVE`; 404 `PROFILE_NOT_FOUND` / `ORDER_NOT_FOUND`; 405 `METHOD_NOT_ALLOWED`; 500 `INTERNAL_ERROR`; 503 `AUTH_UNAVAILABLE`. Gateway errors may differ from the standard function envelope.
