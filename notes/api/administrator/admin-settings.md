# admin-settings — v1

GET `/functions/v1/admin-settings` → `{ "grace_period_minutes": 30 }` in `data`.

PATCH `/functions/v1/admin-settings` with JSON:
```json
{"grace_period_minutes":45}
```
Returns saved setting in `data`. Integer 5–120 inclusive. Default 30. Applies only to newly marked Ready orders; existing deadlines remain unchanged. No arbitrary settings keys accepted. Active administrator required. Invalid value: 400 `INVALID_GRACE`; other errors follow common API contract. Restore 30 after testing.
