# admin-orders — v1

GET `/functions/v1/admin-orders?since=<ISO timestamp>&until=<ISO timestamp>&limit=200&offset=0`.

Active administrator only. `since` required, `until` defaults to request time. Explicit offset or Z required; maximum window 93 days, until > since. Inclusive start, exclusive end. Limit 1–200, offset nonnegative. Freeze `until` across pages. Sorted by creation time then ID ascending. Returns orders from all stalls (including inactive) if created in the interval, completed in the interval, or cancelled/voided in the interval; each order appears once per result set. No QR tokens or buyer names. Buyer ID for unique buyer counts. Use `buyer_id` as identifier, not a username or display name.

Response row fields: `id`, `order_number`, `stall_id`, `stall_name`, `buyer_id`, `status`, `payment_mode`, `payment_status`, `total`, `pickup_time`, `created_at`, `ready_at`, `claim_deadline`, `paid_at`, `completed_at`, `voided_at`, `items` (array of `{food_item_id,name,quantity,unit_price}`). Historical snapshot prices/names used. Time fields may be null when not reached. `total` and `unit_price` are numeric PHP amounts.

For dashboard placed counts filter `created_at`; sales only completed orders by `completed_at`; cancelled and voided event counts by `voided_at`. Use Asia/Manila reporting dates. No actual online charges. Paginate before computing totals; do not mix different time windows. No direct frontend database reads. Invalid range/pagination: 400 `INVALID_REQUEST`; other errors follow common API contract. Cycle 9 can reuse this endpoint for its analytics, subject to agreed period requirements.
