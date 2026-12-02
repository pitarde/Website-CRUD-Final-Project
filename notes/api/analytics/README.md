# Cycle 9 — Analytics

## Status
Backend contract verified on IT412 (2026-12-02). Reuses Cycle 8 `admin-orders` and `admin-stalls` v1, both JWT protected. No new migrations or endpoints are required. Integrated HTTP, UI and CSV testing remain pending.

## Integration
See [data contract and examples](integration.md). Use `QuickieAuth.callFunction` for all data requests. Do not use browser `.from()` or `.rpc()`. Do not expose service-role credentials. Both methods require an active Administrator.

- `GET admin-orders?since=<ISO>&until=<ISO>&limit=200&offset=0`: all system orders placed, completed, or cancelled/voided in the half-open window `[since, until)`. Window maximum 93 days. Default limit 200, maximum 200. Use explicit fixed `until` across pages. Results ordered by creation time and ID ascending.
- `GET admin-stalls?limit=200&offset=0`: all stalls, including inactive stalls; ordered by name and ID. Page until fewer than 200 rows are returned.

Existing contracts: [admin-orders](../administrator/admin-orders.md), [admin-stalls](../administrator/admin-stalls.md).

## Verification
Database service-role tests compared 7- and 30-day current and prior-period totals, completed revenue, distinct and repeat Buyer counts, per-stall totals and item quantities/revenue to independent SQL queries. Pagination using three rows per page matched the full result; empty windows, oversized windows and unauthorized roles were checked. An older order completed within the reporting window was included; temporary timestamps were rolled back. Direct authenticated/anonymous RPC execution is blocked.

## Known limitations
Offset pages are not a transaction-wide snapshot. Keep the same window across pages, deduplicate by ID and refresh if data changes while loading. Buyer activity counts stall-level orders, not checkout sessions (a multi-stall checkout can count as multiple orders). All online payments are simulated. Browser charts and CSV require integrated testing.
