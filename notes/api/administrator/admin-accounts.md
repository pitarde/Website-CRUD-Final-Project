# admin-accounts — v1

GET `/functions/v1/admin-accounts?limit=200&offset=0` returns all profiles, newest first (stable ID tie-break), including buyers, stall clients and administrators. `limit` 1–200, default 200; `offset` nonnegative integer, default 0. The UI may filter by role/status/name. No passwords or email addresses returned.

Account shape (illustrative):
```json
{"id":"<profile UUID>","username":"teststall","full_name":"Test Client","role":"stall","is_active":true,"created_at":"2026-12-02T12:00:00Z","stall":{"id":"<stall UUID>","name":"Test Stall","is_open":false,"is_active":true}}
```
`stall` is null for accounts without a stall.

POST `/functions/v1/admin-accounts` accepts one action. All actions require an active administrator. The response data is the account shape above.

## Create stall client (201)
```json
{"action":"create_stall_client","full_name":"Test Client","username":"teststall","password":"<new password>","stall_name":"Test Stall"}
```
Username matches `^[a-z0-9][a-z0-9_-]{2,31}$`; full name 2–100 characters; stall name 2–40; names trimmed, control characters disallowed. Password at least 8 characters and at most 72 UTF-8 bytes; Auth may impose additional requirements. Duplicate usernames and case-insensitive stall names rejected. Auth Admin API creates confirmed synthetic email `<username>@quickie.local`; server-controlled app metadata authorizes the trigger to create the profile and stall in the same database transaction. Public signup metadata cannot assign a role. New stall is active, closed. The caller remains signed in as admin. Never return or log the password. On uncertainty, refresh before retrying.

## Edit account (200)
```json
{"action":"update_account","id":"<profile UUID>","full_name":"Updated Client","stall_name":"Updated Stall","password":null}
```
For a buyer, omit `stall_name` or send null. Full name required; stall name required for stall clients. Optional password may be omitted/null; if supplied, reset is attempted after name updates. The two operations cannot be one transaction across Auth and application DB. If `PASSWORD_RESET_FAILED`, the names were saved but reset was not confirmed; refresh and use reset-only action. A network failure may also leave an uncertain outcome. No username/role changes allowed.

## Reset password only (200)
```json
{"action":"reset_password","id":"<profile UUID>","password":"<new password>"}
```
Same password constraints. Uses server-side Auth Admin API; no password in response. Do not assume existing access tokens are immediately revoked.

## Activate or deactivate (200)
```json
{"action":"set_active","id":"<profile UUID>","is_active":false}
```
Buyer or stall targets only. Sets profile status and stall active status atomically. Deactivation closes stall; reactivation leaves it closed. No order or menu deletion. Existing active orders are not automatically cancelled. Application access is blocked by active-profile checks; Auth itself is not banned. Resolve ongoing orders first. All admin targets protected.

## Errors
400 `INVALID_REQUEST`, `INVALID_PASSWORD`; 401 `UNAUTHORIZED`; 403 `FORBIDDEN`, `ACCOUNT_INACTIVE`, `PROTECTED_ACCOUNT`; 404 `PROFILE_NOT_FOUND`, `ACCOUNT_NOT_FOUND`, `STALL_NOT_FOUND`; 409 `USERNAME_TAKEN`, `STALL_NAME_TAKEN`, `RETRY_ADMIN`; 405 `METHOD_NOT_ALLOWED`; 500 `CREATE_FAILED`, `CREATE_UNCONFIRMED`, `INTERNAL_ERROR`; 502 `PASSWORD_RESET_FAILED`; 503 `AUTH_UNAVAILABLE`. Gateway errors may differ. Refresh after uncertain writes.
