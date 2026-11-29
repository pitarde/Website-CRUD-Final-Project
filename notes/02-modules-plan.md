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
- `stalls`: id, owner_id → profiles, name, is_open, created_at
- `food_items`: id, stall_id → stalls, name, image_url, price, quantity, is_archived, created_at
- `orders`: id, buyer_id → profiles, stall_id → stalls, status, payment_mode (cash, online), payment_status (unpaid, paid_online, paid_cash), pickup_time, ready_at, claim_deadline, qr_token, total, created_at, completed_at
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

## Repository layout (planned)

- `frontend/`: HTML, CSS, JavaScript (Ken)
- `supabase/`: migrations and functions (Emman)
- `notes/`: project notes
