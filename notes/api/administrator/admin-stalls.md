# admin-stalls — v1

GET `/functions/v1/admin-stalls?limit=200&offset=0` returns all stalls including inactive, sorted by name and ID. Active admin only. Pagination limit 1–200 (default 200), nonnegative offset (default 0).

Each row: `{ "id": "<stall UUID>", "name": "Test Stall", "is_open": false, "is_active": true, "prep_min": null, "prep_max": null }`.

For dashboard, count open stalls only among active stalls. No direct table access. Errors follow common API contract.
