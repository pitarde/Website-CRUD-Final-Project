# Cycle 3 — Ordering API

Status: deployed to Supabase IT412; database assertions and permission checks passed. Authenticated HTTP and integrated website testing pending.

Base URL: `https://dnolwqbcfqgfootwjpnz.supabase.co/functions/v1/`

Migration: `20261130092846_cycle_03_ordering`.

## Endpoints

| Method | Function | Purpose |
|---|---|---|
| GET | `get-stalls` | Existing Cycle 2: list active stalls |
| GET | `get-stall?stall_id=<uuid>` | Existing Cycle 2: stall details |
| GET | `get-food-items?stall_id=<uuid>` | Existing Cycle 2: menu for a stall |
| POST | [`place-orders`](place-orders.md) | Atomically create orders and reserve stock |
| GET | [`get-orders`](get-orders.md) | Retrieve the buyer's own checkout orders |

Only Auth uses Supabase directly. All application operations use Edge Functions. Never call `.from()` or `.rpc()` from the browser. Both new functions require an active, authenticated Buyer and use the Cycle 1 response envelope. Pass the public project key and the user's access token; never expose a server key.

## Ken's integration checklist

Replace the direct-table and RPC implementations in `frontend/js/buyer-store.js` for `listStalls`, `listItems`, `placeOrders` and `getOrders`. Keep existing camelCase UI shapes by mapping response fields. The cart remains client-side. Buyer and stall UI code is Ken's responsibility.

1. `listStalls()` calls `get-stalls`; each returned stall has `id`, `name`, `tagline`, `prep_min`, `prep_max`, `is_open`, `is_active`, `created_at`.
2. `listItems()` calls `get-food-items?stall_id=<id>` for each active stall and combines the returned rows. Buyer menus exclude archived items; closed stalls and sold-out items remain visible. Apply `limit` and `offset` pagination (default 1000; maximum 1000 per page) as needed for both list endpoints. Do not rely on a direct database query for an all-stall menu.
3. Map `stall_id` to `stallId`, `prep_min`/`prep_max` to `prepMin`/`prepMax`, `is_open` to `isOpen`, `image_url` to `imageUrl`, and numeric prices to `Number(price)`.
4. `placeOrders(request)` maps each `itemId` to `food_item_id`, sends a UUID `request_id` and ISO pickup time or null. Persist the request ID and exact submitted payload until the outcome is known. Reuse it on ambiguous network/server failure; never regenerate it blindly. For a new intentional purchase or changed cart after a definitive rejection, generate a new ID. Prevent duplicate clicks and clear the cart only once the server confirms success.
5. Use the returned order IDs in the existing payment-page navigation. Use `get-orders?ids=...` for read-only order summaries. Map `order_number` to `number`, `stall_name` to `stallName`, `payment_mode` to `paymentMode`, `payment_status` to `paymentStatus`, `pickup_time` to `pickupTime`, and line `food_item_id`/`unit_price` to `foodItemId`/`unitPrice`.
6. Do not enable payment simulation, payment-method changes after checkout, QR display, tracking, cancellation or stall order management until their cycles. Current checkout may default to cash as Ken's UI does; either mode can be stored initially, always unpaid. Use a read-only checkout confirmation if the full payment page is not ready.

## Database behavior

`orders`, `order_items`, and `checkout_requests` have RLS and no browser grants. `quickie_place_orders` is a server-only transactional PostgreSQL function, not a public browser RPC. It checks the buyer role again in the database, locks stalls/items in a consistent order, computes price and totals from current data, stores snapshots of item/stall names and unit prices, splits into one order per stall and reserves stock in the same transaction. The server-generated `qr_token` is reserved for Cycle 4 and is not returned by these APIs. Lifecycle timestamps are reserved for later modules. Order numbers are unique, not gapless (sequences can advance on rolled-back transactions).

## Testing

Seven black-box cases are recorded in Google Docs: https://docs.google.com/document/d/1YNug_DiyqDR6LXZYb5krGsk2lctQyKlXJAbbAgK2pQA/edit?tab=t.w5aqzu2sa1ii . Prepare stocked items in an open stall and a Buyer account. A second active/open stall is needed for the multi-stall website test. Database fixtures used in the implementation verification were rolled back. No existing inventory was consumed. Actual concurrency stress testing and authenticated HTTP tests remain pending.
