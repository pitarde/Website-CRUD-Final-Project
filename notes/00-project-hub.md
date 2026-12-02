# Project Hub: Website with CRUD (Final Project)

Start here. This folder (`notes/`) is the project's second brain: links, requirements, decisions and status live here so any session can pick up where the last one stopped.

## Links

| What                                                           | Link                                                                                 |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Documentation template (example from another group, read-only) | https://docs.google.com/document/d/12PUDnGIfSi5Jx3VQBAXaGJo3Wu3N0Es94MEBBn750vw/edit |
| **Final documentation (we edit this one in place)**            | https://docs.google.com/document/d/1YNug_DiyqDR6LXZYb5krGsk2lctQyKlXJAbbAgK2pQA/edit |
| GitHub repository                                              | https://github.com/pitarde/Website-CRUD-Final-Project                                |
| Local folder                                                   | `C:\Users\pitar\Documents\Final-Project-CRUD-Website`                                |

## Branches

| Branch | Owner | Purpose |
|---|---|---|
| `main` | shared | Confirmed working version only |
| `ken-branch` | Ken | Front end. Ken works here only |
| `emman-branch` | Emmanuel | Back end. Only Emmanuel changes it |

Workflow (agreed 2026-11-30):

1. Each of us works only on our own branch, on different modules at the same time. Nobody commits to the other person's branch.
2. Before starting, pull `main` into your branch (`git pull origin main`).
3. A feature goes into `main` only after it is tested and confirmed working.
4. **The md notes are our only link.** Emmanuel documents each back-end API in `notes/api/` (endpoints, inputs, errors). Ken records what the front end needs from the back end, and open questions, in `02-modules-plan.md` and `03-decisions-log.md`. Read the other person's notes before starting a module. Emmanuel needs to be invited as a repo collaborator before he can push.

## Project at a glance

- **Title:** QUICKIE: A Web-Based Ordering System with CRUD Operations for Batangas State University: JPLPC Malvar
- **Subject:** IT412 Platform Technologies
- **Group (duo):** Pitarde, Ken P. (front end) and Quijano, Emmanuel E. (back end)
- **Stack:** HTML/CSS/JavaScript front end, Supabase back end (Postgres, Auth, Storage, Realtime)
- **Roles:** Administrator, Stall Client, Buyer
- **Google Doc tabs:** Documentation (the final paper), Planning (PDCA), Architecture (child of Planning, the source of truth for the design)

## Notes index

- [01-documentation-requirements.md](01-documentation-requirements.md): format rules, final paper section status, key paper content and limitations
- [02-modules-plan.md](02-modules-plan.md): final modules, CRUD matrix, data model, statuses, rules (mirror of the Architecture tab)
- [03-decisions-log.md](03-decisions-log.md): dated decisions
- [04-brand-guide.md](04-brand-guide.md): logo files, color palette, usage rules, contrast check

## Status

| Date | Item | State |
|---|---|---|
| 2026-11-28 | Final doc skeleton built from template (title page, 6 sections, placeholders in `[brackets]`) | Done |
| 2026-11-28 | Local git repo initialized, remote `origin` set to GitHub repo | Done |
| 2026-11-28 | Notes folder created | Done |
| 2026-11-29 | `ken-branch` and `emman-branch` pushed to GitHub, tracking origin | Done |
| 2026-11-29 | Architecture tab rewritten in English and finalized (9 modules, CRUD matrix, data model, statuses, rules) | Done |
| 2026-11-29 | Final paper written: Overview, Objectives, Statement of the Problem, System Features, Scope and Limitation | Done, needs group review |
| 2026-11-29 | README and notes updated to match the final paper and Architecture tab | Done |
| 2026-11-29 | Logo, logo mark, and theme colors saved in `frontend/` | Done |
| 2026-11-29 | `CLAUDE.md` added with the Screen layout check | Done |
| 2026-11-29 | Login page (one page for all roles, auto-redirect by role) and placeholder Admin, Stall, Buyer pages; preview mode with demo accounts | Done, front end |
| 2026-11-29 | Module 2 front end: Stall Overview, Menu (add, edit, archive, restore, search, filter), Settings, Open/Closed; Orders and Sales report placeholders | Done, preview mode |
| 2026-11-29 | Module 3 front end (`frontend/buyer/`): browse stalls, stall menu with category chips, multi-stall cart, checkout (pickup time, cash / simulated online), one order per stall with stock reserved; My orders placeholder | Done, preview mode |
| 2026-11-29 | Module 2 additions for module 3: item category, stall tagline and prep time | Done, preview mode |
| 2026-11-29 | Module 4 front end (`frontend/buyer/payment.html`): choose Cash upon claiming or simulated online payment for the orders just placed; simulated pay screen; confirmation with a real QR code per order | Done, preview mode |
| 2026-11-29 | Module 5 front end (`frontend/stall/orders.html`): order queue with tabs, search, Start preparing → Mark ready → Claim (payment check, QR camera scan or claim code, Complete), auto-void countdown with stock returned, details | Done, preview mode |
| 2026-11-29 | Module 6 front end (`frontend/buyer/orders.html`): active order cards with progress, live updates, QR + claim code, claim countdown, cancel while Ongoing (stock returned), "Pay online instead"; searchable history with details | Done, preview mode |
| 2026-11-29 | Module 7 front end (`frontend/stall/reports.html`): Today vs. same time yesterday and Last 7 days vs. the 7 before, sales chart, order breakdown, best sellers, CSV export | Done, preview mode |
| 2026-11-29 | Module 8 front end (`frontend/admin/`): dashboard (today's numbers, 7-day activity, needs attention), Accounts (stall clients and buyers: search, filter, create stall client, edit, reset password, deactivate/reactivate), Settings (grace period 5–120 min) | Done, preview mode |
| 2026-11-29 | Module 9 front end (`frontend/admin/analytics.html`): Last 7 / 30 days with comparison, sales and order trend charts, stall activity, buyer activity, top stalls and items, CSV export | Done, preview mode |
| — | Module 8 back end: `admin-accounts` Edge Function, `admin_set_account_active`, `is_active` on `profiles` and `stalls`, admin RLS, `settings` (see `02-modules-plan.md`, Module 8 contract) | Emman |
| — | Before hosting: add a version tag to script and CSS links (for example `app.js?v=2`) so browsers don't keep old cached files | Ken |
| 2026-11-30 | Module 6 back end: `list-my-orders`, `cancel-order` (`api/tracking/`) | Done (Emman) |
| 2026-11-30 | Module 6 front end connected: My orders with live status, QR codes, history with Load older orders, safe cancel | Done, needs black-box testing |
| 2026-12-02 | Module 7 back end: `get-stall-report-orders` Edge Function (`api/stall-sales/`) | Done (Emman) |
| 2026-12-02 | Module 7 front end connected: sales report loads paginated stall orders, uses Manila date ranges, charts outcomes and best sellers, exports CSV | Done, needs black-box testing |
| — | Cycle 6 black-box tests (Google Doc → Testing → Cycle 6) | **Ken and Emman** |
| — | Test the QR camera scan on a real device (pane blocks cameras; needs `localhost` or an `https://` host) | **Ken to do** |
| 2026-11-30 | Module 5 back end: `get-stall-orders`, `set-order-status`, `find-order-by-token`, `complete-order`, auto-void every minute (`api/order-management/`) | Done (Emman) |
| 2026-11-30 | Module 5 front end connected: stall order queue, Start preparing → Mark ready → Claim (server-checked QR or claim code, cash collected, Complete) | Done, needs black-box testing (camera on a real phone) |
| — | Cycle 5 black-box tests (Google Doc → Testing → Cycle 5) | **Ken and Emman** |
| 2026-11-30 | Module 4 back end: `set-payment-mode`, `simulate-online-payment`, `get-orders` v2 (`api/payment/`) | Done (Emman) |
| 2026-11-30 | Module 4 front end connected: payment choice, simulated online payment (safe retry), confirmation with real QR codes and claim codes per order | Done, needs black-box testing |
| — | Cycle 4 black-box tests (Google Doc → Testing → Cycle 4) | **Ken and Emman** |
| 2026-11-30 | Module 3 back end: `place-orders`, `get-orders` (`api/ordering/`) | Done (Emman) |
| 2026-11-30 | Module 3 front end connected: checkout places real orders (one per stall, stock reserved, safe retry), read-only "Order placed" page | Done, needs black-box testing |
| 2026-11-30 | Cycle 3 (Ordering) tested and done by Ken and Emman | Done |
| 2026-11-29 | Google Doc updated for category, tagline, prep time: Architecture tab (modules, CRUD matrix, data model, a business rule) and paper (a specific objective, System Features) | Done |
| 2026-11-30 | Sign-up page (`frontend/signup.html`): buyers create an account (full name, username, password) and go straight to the buyer page; username suggested from the name; taken usernames refused | Done, preview mode |
| 2026-11-30 | Front end aligned with Emman's Cycle 1 auth API: username rule (3–32, `_` `-`, no dots), login reads the profile via `get-profile` | Done, tested in preview and against a mock Supabase client |
| 2026-11-30 | Cycle 1 back end: profiles, registration trigger, `get-profile`, `update-profile`, Auth settings, first administrator account | Done (Emman) |
| 2026-11-30 | Cycle 1 front end connected to Supabase IT412: login, sign-up, page guard on every protected page, Your account (edit name, change password), sign out. Demo accounts and preview hints removed; modules 2–9 show "Back end in progress" instead of sample data | Done, needs black-box testing |
| — | Cycle 1 black-box tests with real accounts (Google Doc → Testing → Cycle 1): buyer sign-up, duplicate sign-up, valid and invalid login, profile update, password change, logout and protected-page access | **Ken and Emman** |
| — | Decide: Edge Functions for all data (Emman's API record) or direct reads + RLS (Module 2–9 contracts). See `03-decisions-log.md`, 2026-11-30 | **Ken and Emman** |
| 2026-11-30 | Module 2 back end: 8 Edge Functions (`api/stall-menu/`) | Done (Emman) |
| 2026-11-30 | Module 2 front end connected: Stall Overview, Menu (add with photo, edit, archive, restore), Settings, Open/Closed; buyer stall and menu browsing | Done, needs black-box testing with a Stall Client account |
| — | Cycle 2 black-box tests (Google Doc → Testing → Cycle 2). Needs one Stall Client account with an active stall, made by Emman (no admin endpoint yet) | **Ken and Emman** |
| — | Invite Emmanuel as a GitHub collaborator | **User to do** |
| — | Screenshot of Website section | After development |

## Running the front end locally

Use the **Live Server** extension in VS Code: open the project folder, click **Go Live** in the status bar, and http://127.0.0.1:5500/ opens the login page. This needs `.vscode/settings.json` with `"liveServer.settings.root": "/frontend"` (the `.vscode` folder is not in Git, so each of us adds it once). Without it, Live Server shows a file list; then open http://127.0.0.1:5500/frontend/index.html instead. Live Server asks the browser to check for new files on every load, so a reload shows the latest version. Run only one server on port 5500; if a page still looks old, press Ctrl+Shift+R once.

The site is connected to Supabase IT412 (`frontend/js/config.js`). There are no demo accounts; sign in with a real account.

## Open questions

- Hosting for the demo (GitHub Pages or Netlify for the static front end)
- Planning tab still has one Taglish line under DO (Step 2)
