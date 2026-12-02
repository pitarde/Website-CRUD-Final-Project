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

## Module 4 contract (Payment, connected 2026-11-30)

The back end's record is `api/payment/` (Emmanuel, Cycle 4). `frontend/js/buyer-store.js` and `frontend/js/payment.js` follow it.

- After checkout, `buyer/payment.html?orders=<ids>` reads `get-orders` (v2, now with `qr_token` and `paid_at`) and offers **Cash upon claiming** or **Pay online (simulated)**.
- Cash: `set-payment-mode` with `payment_mode: 'cash'` (method only; stays Unpaid). Online: the practice pay screen calls `simulate-online-payment` with all the checkout's order ids (one step for a multi-stall checkout). "Test a failed payment" never calls the server.
- If the answer to a payment is lost (`NETWORK`, `RETRY_PAYMENT`, `INTERNAL_ERROR`, `AUTH_UNAVAILABLE`), the page re-reads `get-orders`; if the orders are now paid it shows the confirmation, otherwise it asks the buyer to press Pay again (safe to repeat).
- **The confirmation is built from each order's `payment_status`**, never from the page address: badges read Paid Online, Paid Cash, or Unpaid · pay ₱X on pickup; mixed states are shown per order. An order set to online but not paid goes back to the payment step after a reload.
- One QR code per order (`QUICKIE|<order_number>|<qr_token>`) and the 6-character claim code under it. If the QR library can't load, the claim code is shown, not the order number alone.
- Errors shown: `ORDER_NOT_FOUND`, `ALREADY_PAID`, `ORDER_LOCKED`, session ended, account deactivated.
- Checkout's button is "Continue to payment" again (`QuickieBuyerStore.paymentReady = true`).

## Module 5 contract (Order Management, connected 2026-11-30)

The back end's record is `api/order-management/` (Emmanuel, Cycle 5). `frontend/js/stall-orders-store.js` and `frontend/js/stall-orders.js` follow it.

- Queue: `get-stall-orders` (newest first, 200 per page; the server voids expired Ready orders before answering). The page re-reads every 15 seconds, when the tab comes back, on Refresh, and when a countdown reaches zero. Search is by buyer name or order number only: claim codes are secret and never come to the stall's browser.
- Start preparing / Mark ready: `set-order-status` (`ongoing → preparing → ready`). The server sets the claim deadline.
- Claiming: every scanned QR text or typed claim code goes to `find-order-by-token` (POST). Nothing is matched in the browser. Complete stays off until the server has found the order, the order is the one selected (when one was), and it is Ready. A newer scan, a new code or closing the dialog makes older answers stale and ignored. The server's copy of the order replaces the list's copy; "I received ₱X in cash" stays ticked only if it is the same unpaid order.
- Complete: `complete-order` with the original proof and `cash_received` (true only for unpaid orders the stall ticked). If the answer is lost, the page re-reads the queue and treats the order as done if it is now Completed (repeating is safe on the server).
- Errors shown: `INVALID_PROOF`, `AMBIGUOUS_CODE` (scan the full QR instead), `PROOF_MISMATCH`, `ORDER_VOID`, `ORDER_STATUS_CHANGED`, `CASH_REQUIRED`, `INVALID_STATUS`, `ORDER_NOT_FOUND`, `STALL_NOT_FOUND`, session ended, account deactivated.
- The Sales report's `listOrdersSince` stays "not connected" until Cycle 7.

## Module 6 contract (Order Tracking and History, connected 2026-11-30)

The back end's record is `api/tracking/` (Emmanuel, Cycle 6). `frontend/js/buyer-store.js` and `frontend/js/tracking.js` follow it.

- My orders (`buyer/orders.html`): `list-my-orders` returns every active order plus 100 past orders per page. The page re-reads every 10 seconds while visible, when the tab comes back and on Refresh, de-duplicates by order id, and shows **Load older orders** when a full page of history came back. Search looks through the loaded history.
- Active orders show their live status, prep estimate (`prep_min`/`prep_max`), claim countdown, QR code and claim code (`qr_token` is only sent for active orders).
- Cancel: `cancel-order` while the order is Ongoing. Only one request at a time; if the answer is lost the list is re-read and a now-cancelled order counts as done (repeating is safe). If the stall started the order first (`ORDER_LOCKED`), the dialog says so and Cancel stays off. `voided_at` is shown as the cancellation time for cancelled orders and the void time for voided ones.
- "Pay online instead" opens the Module 4 payment page for that order.

## Module 7 contract (Stall Sales Report)

What `frontend/js/stall-orders-store.js` (`listOrdersSince`) expects.

- Stall clients read their own stall's orders created since a date (`created_at >= since`, oldest first) with the same columns as module 5. The page asks for the last 14 days (this week and the week before) and computes everything in the browser: sales = completed orders by `completed_at`, plus cancelled and voided counts and best sellers.
- Nothing new on the back end beyond the module 5 columns.

## Module 8 contract (Administrator, connected 2026-12-02)

The back end record is notes/api/administrator/. All administrator application data uses Edge Functions; the browser never calls Supabase tables or RPCs.

- admin-accounts GET is paginated at 200 rows and returns profiles plus an optional stall object. The front end maps snake_case fields to the existing account shape.
- admin-accounts POST actions are create_stall_client, update_account, set_active, and reset_password. Create and update preserve the existing credential dialog; passwords are never returned by the API and are cleared from the dialog after it closes.
- admin-settings GET/PATCH reads and saves grace_period_minutes, restricted to 5 to 120 minutes.
- admin-stalls GET and admin-orders GET are paginated at 200 rows for the dashboard and future analytics. admin-orders uses a fixed until boundary and may include rows because they were placed, completed, cancelled, or voided during the requested window.
- The dashboard filters placed orders by created_at, sales by completed_at for completed orders, and void events by voided_at. Calendar dates use Asia/Manila.
- Server errors USERNAME_TAKEN and STALL_NAME_TAKEN map to the relevant account fields. Other API error messages are shown to the administrator.

## Module 9 contract (Analytics, connected 2026-12-02)

The back end reuses the Cycle 8 admin-orders and admin-stalls Edge Functions. The analytics page passes one frozen as-of timestamp as the admin-orders until boundary, pages at 200 rows, and deduplicates by ID.

- Analytics covers the current and previous 7-day or 30-day periods using Asia/Manila calendar dates and half-open ranges.
- Placed orders use created_at; completed sales use completed_at and status completed. Buyer activity uses the stable buyer UUID returned as buyer_id.
- Stall and item rankings use historical stall names, item names, quantities, and unit prices from the API response.
- CSV export uses the same report object shown on screen, keeps numeric cells numeric, and neutralizes spreadsheet formula injection in user-controlled names.
- The Analytics page is connected, but integrated HTTP, UI, responsive, and CSV black-box testing remain pending.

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
