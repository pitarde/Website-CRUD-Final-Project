# Modules Plan (final)

Mirror of the **Architecture** tab in the Google Doc, which is the source of truth. If the two differ, update this file from the doc.

## Modules, in development order (one PDCA cycle each)

| # | Module | Users | Main features |
|---|---|---|---|
| 1 | Authentication and Account | All | Buyer sign-up, username + password login, logout, redirect by role, edit own profile and password |
| 2 | Stall and Menu Management | Stall Client | Stall name, Open/Closed toggle; add, view, update, archive food items (image, name, quantity, price); Sold Out at 0 |
| 3 | Ordering | Buyer | Stall Page, stall menu, cart, checkout with optional pickup time and payment mode; one order per stall |
| 4 | Payment | Buyer, Stall Client | Cash on claim; simulated online payment; unique QR code per order |
| 5 | Order Management | Stall Client | Order list with buyer-name search, Preparing / Ready for Pickup, receive cash, scan QR, complete; auto-void |
| 6 | Order Tracking and History | Buyer | Live status and QR, order history, cancel while Ongoing |
| 7 | Stall Sales Report | Stall Client | Daily and weekly totals, completed / cancelled / voided counts, best sellers |
| 8 | Administrator | Administrator | Dashboard, create Stall Client accounts, edit and deactivate accounts, grace period setting |
| 9 | Analytics | Administrator | System-wide sales and order trends, stall and buyer activity, top stalls and items |

Per cycle: Ken builds the pages (front end), Emman builds the tables, RLS policies, and functions (back end). Agree on table and column names before starting.

## CRUD matrix

| Record | Create | Read | Update | Delete |
|---|---|---|---|---|
| User accounts | Buyer signs up; Admin creates Stall Client | Admin (all); user (own) | User (own); Admin (any) | Admin deactivates |
| Stalls | Admin, with the Stall Client account | Everyone | Stall Client (name, Open/Closed) | Admin deactivates |
| Food items | Stall Client | Everyone | Stall Client | Stall Client archives |
| Orders | Buyer at checkout | Buyer (own), Stall (own stall), Admin (all) | Stall (status, payment); system (void) | Buyer cancels while Ongoing (record kept) |
| Settings | Set up once | Admin | Admin (grace period) | Not allowed |

## Data model (Supabase)

- `profiles`: id, full_name, username, role (admin, stall, buyer), is_active, created_at
- `stalls`: id, owner_id → profiles, name, tagline (optional, added for module 3), prep_min, prep_max (minutes, optional, added for module 3), is_open, is_active, created_at
- `food_items`: id, stall_id → stalls, name, category (Rice meals | Snacks | Drinks | Desserts | Others, added for module 3), description (optional, added for module 2), image_url, price, quantity, is_archived, created_at, updated_at
- `orders`: id, order_number (e.g. Q-1001, added for module 3), buyer_id → profiles, stall_id → stalls, status, payment_mode (cash, online), payment_status (unpaid, paid_online, paid_cash), pickup_time, ready_at, claim_deadline, qr_token, total, created_at, completed_at
- `order_items`: id, order_id → orders, food_item_id → food_items, quantity, unit_price
- `settings`: key, value (grace_period_minutes = 30)

## Statuses

- **Order status:** Ongoing → Preparing → Ready for Pickup → Completed; or Cancelled (buyer, while Ongoing); or Order Void (system, after deadline)
- **Payment status:** Unpaid, Paid Online, Paid Cash

## Business rules

- Multi-stall cart → one order per stall, each with its own QR code.
- Quantities reserved at checkout; returned on Cancelled or Order Void.
- Sold Out items can't be added to cart; closed stalls can't receive orders.
- Claim deadline: grace period (default 30 min) after Ready for Pickup, or after pickup time if set, whichever is later. After it, status → Order Void.

## Login and sign-up contract (Module 1, aligned with Emman's Cycle 1 API)

The back end's own record is in `api/` (`api/authentication/supabase-auth.md`, `get-profile.md`, `update-profile.md`). It wins where the two disagree. `frontend/js/auth.js` follows it as of 2026-11-30.

- One login page for all roles. No role picker; the role comes from the account.
- A username maps to the Auth email `<username>@quickie.local` (`usernameEmailDomain` in `config.js`). Usernames are trimmed and lower-cased.
- **Username rule (back end's trigger):** 3 to 32 characters, starts with a letter or number, then letters, numbers, `_` or `-`. No dots. The sign-up page and the admin's Create Stall Client form use the same rule (`QuickieAuth.USERNAME_RULE`). Full name: up to 100 characters. Password: at least 8 characters.
- **Sign-up (buyers only):** `supabase.auth.signUp({ email, password, options: { data: { full_name } } })`. The trigger takes the username from the email and always sets `role = 'buyer'`. Email confirmation must be off, so sign-up returns a session and the buyer is signed in at once. "User already registered" (`user_already_exists`) shows "That username is already taken."
- **After sign-in:** the browser has no direct access to `profiles`. The front end calls the `get-profile` Edge Function (`GET`) and uses `data.data.full_name, role, is_active`. 403 → "This account has been deactivated." 404 → "This account has no role assigned yet." Both sign the user out again.
- `role` decides the redirect: `admin/index.html`, `stall/index.html`, `buyer/index.html`.
- Wrong username or password → one generic message.
- Client-side role checks are only for navigation; the back end enforces role and active status.
- **Protected pages** (`QuickieAuth.guardPage`): every Admin, Stall and Buyer page, and Your account, checks the session and `get-profile` on every load. Moving between pages (profile already cached from sign-in) the page shows at once and the check runs in the background; only a first visit with no cached profile waits behind "Checking your account…". No session or 401 → login with "Your session has ended"; 403 → "deactivated"; wrong role → that role's own dashboard. Data stays protected because every Edge Function checks the token itself.
- **Keep me signed in:** the Supabase session is stored in `localStorage` when ticked, otherwise in `sessionStorage` (ends when the browser closes).
- **Your account** (`frontend/account.html`, opened from the name in each header): edit full name via `update-profile` (`PATCH`, `{ full_name }`), change password via `auth.updateUser({ password })`, sign out via `auth.signOut()`.
- Front end connected on 2026-11-30: `js/config.js` holds the project URL and the publishable key (public by design). The demo accounts and preview hints were removed.

## Module 2 contract (Stall and Menu Management, connected 2026-11-30)

The back end's record is `api/stall-menu/` (Emmanuel, Cycle 2). `frontend/js/stall-store.js` follows it; this section only lists how the front end uses it.

- Stall pages: `get-stall` (own stall), `update-stall` (name, tagline, prep time sent as a pair, Open/Closed), `get-food-items` (own menu, includes archived), `create-food-item`, `update-food-item`, `archive-food-item` (archive and restore), `upload-food-image` (FormData `file`, a JPEG resized to at most 1000 px; the returned `image_url` is then saved on the item). No stall or owner id is sent for writes.
- Buyer browsing (`frontend/js/buyer-store.js`): `get-stalls`, then `get-food-items?stall_id=…` for each stall. Placing orders stays "not connected" until Cycle 3.
- Lists are read page by page (`limit=1000&offset=…`) through `QuickieAuth.callList`. Every call goes through `QuickieAuth.callFunction`, which returns `data` or throws with the HTTP status and the error `code`; the store turns codes into messages (for example CONFLICT → "Another stall already uses that name", shown next to the name field).
- Rules shown in the UI match the API: price ₱1.00 to ₱9,999.99 with at most 2 decimals; quantity a whole number 0 to 999; food name up to 60 characters; description up to 160; stall name 2 to 40 (the tagline field allows 40, the API 120). A photo is required when adding an item (front-end rule; the API allows none).
- **Low stock** = 1 to 5 left, **Sold out** = 0 (derived in the UI, `LOW_STOCK_LIMIT` in `stall-store.js`).
- Stall Overview, Menu and Settings are fully connected (no "Back end in progress" note). Orders and Sales report keep the note until Cycles 5 and 7.

## Module 3 contract (Ordering, connected 2026-11-30)

The back end's record is `api/ordering/` (Emmanuel, Cycle 3). `frontend/js/buyer-store.js` follows it.

- Browse: `get-stalls`, then `get-food-items?stall_id=…` per stall (Cycle 2). Closed stalls and sold-out items stay visible.
- Checkout (`buyer/index.html`): `place-orders` with `request_id`, `lines` (`food_item_id`, `quantity`), `pickup_time` (ISO or null) and `payment_mode: 'cash'`. One order per stall comes back; the cart is cleared only after success.
- **No double orders:** the request id and the exact payload are kept in `sessionStorage` (`quickie.checkout.pending`) until the server answers. After a dropped connection, `INTERNAL_ERROR`, `RETRY_CHECKOUT` or `AUTH_UNAVAILABLE`, pressing Place order again resends the same id; after a clear rejection (stock, closed, gone, pickup time) the next attempt gets a new id.
- Error codes shown to the buyer: `INSUFFICIENT_STOCK`, `STALL_CLOSED`, `ITEM_NOT_FOUND` (cart refreshed from the menu), `INVALID_PICKUP_TIME` (shown under the pickup field), `UNAUTHORIZED`, `FORBIDDEN`, `ACCOUNT_INACTIVE`, `REQUEST_CONFLICT`.
- Pickup time: today, at least **11** minutes from now (the server needs 10; one more covers the trip).
- After checkout, `buyer/payment.html?orders=<ids>` reads `get-orders?ids=…` and shows a read-only **Order placed · pay cash on pickup** page (order numbers, items, totals, "Back to stalls"). The payment choice, simulated online payment, QR codes and claim codes return with Cycle 4 (`QuickieBuyerStore.paymentReady` switches the page back).

## Module 4 contract (Payment): what the front end needs (for Emmanuel's Cycle 4)

Written by Ken's side on 2026-11-30 while Cycle 4 is being built. It lists what `buyer/payment.html` already does in its design, so the Edge Functions can match it. Emmanuel's `api/payment/` docs win where they differ; the front end will follow them.

**The page today:** after checkout, `payment.html?orders=<ids>` shows the orders, lets the buyer pick **Cash upon claiming** or **Pay online (simulated)**, then shows a confirmation with **one QR code per order** and a 6-character **claim code** under it. Until Cycle 4 exists it shows a read-only "Order placed" page (`QuickieBuyerStore.paymentReady = false`).

What the page needs:

1. **Read the orders with their QR token.** Either `get-orders` returns `qr_token` from Cycle 4 on, or a new function does. The page builds the QR text as `QUICKIE|<order_number>|<qr_token>` and the claim code as the first 6 characters of `qr_token` without dashes, upper-cased (module 5's stall scanner accepts either). If Emmanuel prefers the server to return the QR text or the claim code instead, the page can use those.
2. **Choose cash** for orders just placed (they start as cash/unpaid): no server call is needed if nothing changes. Switching an order **from online back to cash** is only needed if an order was set to online and not yet paid.
3. **Pay online (simulated)** for one or more of the buyer's own orders in one step (a multi-stall checkout pays all its orders together). Result: `payment_mode = 'online'`, `payment_status = 'paid_online'`, `paid_at` set. Only the buyer's own orders that are `ongoing` and `unpaid`; no real money moves. It should be safe to press twice (paying an already-paid order returns it unchanged, not an error).
4. **Errors the page shows:** order not found or not yours; already paid; no longer Ongoing (preparing, ready, cancelled, void), so the method can't change; session ended; account deactivated.
5. **Return the updated orders** in the same shape as `get-orders` (with `qr_token`), so the confirmation can draw the QR codes straight away.

Not needed in Cycle 4: refunds, real gateways (GCash, Maya), receipts.

## Module 5 contract (Order Management)

What `frontend/js/stall-orders-store.js` expects. Emman: confirm or tell Ken what to change.

- Stall clients read their own stall's orders (RLS) with `profiles(full_name)` for the buyer name and `order_items(quantity, unit_price, food_items(name))`.
- New `orders` columns: `ready_at`, `claim_deadline`, `voided_at` (plus `paid_at` from module 4, `completed_at` already listed).
- **`set_order_status(p_order_id uuid, p_status text)`**: only `ongoing → preparing` and `preparing → ready`, only for the caller's stall. When moving to `ready`, set `ready_at = now()` and `claim_deadline = greatest(ready_at, pickup_time) + grace period` (grace period from `settings.grace_period_minutes`).
- **`complete_order(p_order_id uuid, p_proof text, p_cash_received boolean)`**: order must be the caller's stall and `ready`; `p_proof` is either the full QR text `QUICKIE|<order_number>|<qr_token>` or the claim code (first 6 characters of `qr_token` without dashes, case-insensitive). If unpaid, `p_cash_received` must be true and the order becomes `paid_cash` with `paid_at`. Then `status = 'completed'`, `completed_at = now()`. Errors should mention `token`, `cash`, `void`, or `status`.
- **`void_expired_orders()`**: for `ready` orders past `claim_deadline`, set `status = 'void'`, `voided_at = now()`, and add their `order_items` quantities back to `food_items.quantity`. Run it on a schedule (pg_cron, every minute); the page also calls it before listing.

## Module 6 contract (Order Tracking and History)

What `frontend/js/buyer-store.js` (`listMyOrders`, `cancelOrder`) expects. Emman: confirm or tell Ken what to change.

- Buyers read their own orders (RLS `buyer_id = auth.uid()`), newest first, with `ready_at, claim_deadline, completed_at, voided_at, qr_token`, `stalls(name, prep_min, prep_max)`, and `order_items(quantity, unit_price, food_items(name))`.
- **`cancel_order(p_order_id uuid)`**: only the order's buyer, only while `status = 'ongoing'`. Sets `status = 'cancelled'`, `voided_at = now()`, and adds the `order_items` quantities back to `food_items.quantity`. If the status is no longer `ongoing`, raise an error mentioning `status`.
- Live updates: the page re-reads every 10 seconds; with Supabase, Realtime on `orders` can replace polling later.

## Module 7 contract (Stall Sales Report)

What `frontend/js/stall-orders-store.js` (`listOrdersSince`) expects.

- Stall clients read their own stall's orders created since a date (`created_at >= since`, oldest first) with the same columns as module 5. The page asks for the last 14 days (this week and the week before) and computes everything in the browser: sales = completed orders by `completed_at`, plus cancelled and voided counts and best sellers.
- Nothing new on the back end beyond the module 5 columns.

## Module 8 contract (Administrator)

What `frontend/js/admin-store.js` expects. Emman: confirm or tell Ken what to change.

- RLS: the admin role can read every `profiles`, `stalls`, and `orders` row and update `settings`.
- `profiles` and `stalls` both need `is_active`. A deactivated account can't sign in (the login page checks `is_active`), and a deactivated stall is hidden from buyers.
- **Edge Function `admin-accounts`** (uses the service role, checks that the caller is an admin):
  - `{ action: 'create_stall_client', full_name, username, password, stall_name }` creates the Auth user (`<username>@quickie.local`), its `profiles` row (role `stall`), and its `stalls` row (closed). Return a `message` when the username or stall name is taken.
  - `{ action: 'update_account', id, full_name, stall_name, password }` updates the name, the stall name, and (when not null) resets the password.
- **`admin_set_account_active(p_profile_id uuid, p_active boolean)`**: sets `profiles.is_active` and, for a stall client, `stalls.is_active`. An admin can't deactivate themself.
- `settings` row `grace_period_minutes` (5 to 120, default 30). Module 5's `set_order_status` reads it when an order becomes ready.

## Module 9 contract (Analytics)

What `frontend/js/admin-analytics.js` expects.

- `listAllOrdersSince(since)` from module 8: all orders for the last 60 days with `stalls(name)` and `order_items(quantity, unit_price, food_items(name))`, plus `listStalls()`. The page computes the last 7 or 30 days and compares each with the period before it.
- Supabase returns at most 1,000 rows per request by default. If a 60-day window grows past that, either page the request or add a view or RPC that returns daily totals per stall.

## Out of scope (matches the paper's limitations)

- Real payment gateway (GCash, Maya) and refunds
- Delivery
- SMS or email notifications
- Native mobile app
- Stalls outside BatStateU JPLPC Malvar

## Repository layout (planned)

- `frontend/`: HTML, CSS, JavaScript (Ken)
- `supabase/`: migrations and functions (Emman)
- `notes/`: project notes
