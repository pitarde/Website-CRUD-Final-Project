# Cycle 8 — Administrator APIs

Project: IT412 (`dnolwqbcfqgfootwjpnz`)
Base URL: `https://dnolwqbcfqgfootwjpnz.supabase.co/functions/v1/`

Migrations: `20261202124922_cycle_08_administrator`, `20261202124940_cycle_08_provisioning_preflight`.

All endpoints are ACTIVE v1, JWT verification enabled. Use the existing `QuickieAuth.callFunction` helper (Bearer access token and public apikey). All application CRUD goes through Edge Functions. Never expose the service role or call database RPCs from the browser. Only the active administrator role is allowed. Browser registration still creates buyers; new stall clients are provisioned by server-only Auth Admin API. No passwords are returned or stored in application tables.

- [admin-accounts](admin-accounts.md): GET / POST
- [admin-settings](admin-settings.md): GET / PATCH
- [admin-stalls](admin-stalls.md): GET
- [admin-orders](admin-orders.md): GET

Success envelope: `{ "success": true, "message": "...", "data": ... }`. Errors: `{ "success": false, "message": "...", "error": { "code": "..." } }`. Gateway auth errors may have a different shape. `auth.callFunction` should unwrap the data and throw the error code. All responses use `Cache-Control: no-store`. Requests with a JSON body require `Content-Type: application/json`.

## Integration — Ken's admin-store.js

Replace the legacy direct table/RPC implementations. Keep the existing UI contracts and export `listAccounts`, `createStallClient`, `updateAccount`, `setActive`, `getSettings`, `saveSettings`, `listStalls`, `listAllOrdersSince`, `USERNAME_RULE` and `AdminError`. Use pagination for lists. For example (adapt to the existing helper; it returns the data array/object):

```js
function paged(endpoint, params = {}) {
  const size = 200;
  const all = [];
  async function next(offset) {
    const qs = new URLSearchParams({ ...params, limit: String(size), offset: String(offset) });
    const rows = await auth.callFunction(endpoint + '?' + qs, 'GET');
    all.push(...rows);
    return rows.length === size ? next(offset + size) : all;
  }
  return next(0);
}
function fromAccount(r) {
  return { id: r.id, username: r.username, fullName: r.full_name,
    role: r.role, isActive: r.is_active, createdAt: r.created_at,
    stall: r.stall ? { id: r.stall.id, name: r.stall.name,
      isOpen: r.stall.is_open, isActive: r.stall.is_active } : null };
}
function fromOrder(r) {
  return { id:r.id, number:r.order_number, stallId:r.stall_id, stallName:r.stall_name,
    buyerUsername:r.buyer_id, status:r.status, paymentMode:r.payment_mode,
    paymentStatus:r.payment_status, total:Number(r.total), createdAt:r.created_at,
    completedAt:r.completed_at, voidedAt:r.voided_at, paidAt:r.paid_at,
    items:(r.items||[]).map(i=>({foodItemId:i.food_item_id,name:i.name,
      quantity:i.quantity,unitPrice:Number(i.unit_price)})) };
}
const adminApi = {
  listAccounts: () => paged('admin-accounts').then(a => a.map(fromAccount)),
  createStallClient: x => auth.callFunction('admin-accounts','POST',{
    action:'create_stall_client',full_name:x.fullName.trim(),username:x.username.trim().toLowerCase(),
    password:x.password,stall_name:x.stallName.trim()}).then(fromAccount),
  updateAccount: (id,x) => auth.callFunction('admin-accounts','POST',{
    action:'update_account',id,full_name:x.fullName.trim(),stall_name:x.stallName ?? null,
    password:x.password || null}).then(fromAccount),
  setActive: (id,isActive) => auth.callFunction('admin-accounts','POST',{
    action:'set_active',id,is_active:isActive}).then(fromAccount),
  getSettings: () => auth.callFunction('admin-settings','GET').then(r=>({gracePeriodMinutes:r.grace_period_minutes})),
  saveSettings: x => auth.callFunction('admin-settings','PATCH',{
    grace_period_minutes:x.gracePeriodMinutes}).then(r=>({gracePeriodMinutes:r.grace_period_minutes})),
  listStalls: () => paged('admin-stalls').then(a=>a.map(r=>({id:r.id,name:r.name,
    isOpen:r.is_open,isActive:r.is_active,prepMin:r.prep_min,prepMax:r.prep_max}))),
  listAllOrdersSince: since => paged('admin-orders',{since,until:new Date().toISOString()}).then(a=>a.map(fromOrder))
};
```

Use these methods for the Supabase branch, preserving preview mode only if intentionally supported. Map `USERNAME_TAKEN` to UI `AdminError('username', ...)` and `STALL_NAME_TAKEN` to `AdminError('stall', ...)`. Display other server messages appropriately. On uncertain create responses, refresh accounts before retrying. On password-reset failure after an account edit, refresh to see saved names and use the reset-only action. Never log passwords, persist credentials in local storage, or send them to analytics. The credential dialog may show the password supplied by the admin once; clear it on close.

Dashboard uses Philippine local calendar dates (Asia/Manila); filter placed order counts by `created_at`, realized sales by `completed_at` for completed orders, and void events by `voided_at`. `admin-orders` includes rows by any of these events within the requested window, so do not assume every returned row was placed within it. Freeze `until` when paginating; deduplicate by ID if data changes. Offset pagination is not a cross-request snapshot.

Deactivation blocks Quickie application access through profile status and hides/closes the stall; it is not an Auth-level ban or immediate global JWT revocation. Sign-in must fetch profile and reject inactive accounts. Existing order records are kept; resolve active orders before deactivating a stall or buyer to avoid interrupting fulfillment. Ready orders still expire through Cron. Reactivated stalls remain closed until manually opened. Administrator targets are protected. Password resets use Supabase Auth Admin API, and editing database names and resetting Auth password are separate operations (partial success is possible). Existing sessions are not guaranteed revoked immediately.

SQL verification passed with rollback-only fixtures, including trigger provisioning, duplicate names, protected admin, status changes and settings validation. Actual Auth create/reset and authenticated HTTP requests, UI and session behavior still require integrated tests. Default grace remains 30 minutes. No frontend files changed.
