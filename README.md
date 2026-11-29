# Quickie: A Web-Based Ordering System with CRUD Operations

Final project for **IT412 Platform Technologies**, Batangas State University – The National Engineering University, JPLPC Malvar Campus.

Quickie lets buyers (students, faculty, and staff) order food from the campus stalls ahead of time, pay in cash on pickup or through a simulated online payment, and claim their order by showing a QR code that the stall scans. Stall clients manage their menus and process orders; the administrator manages accounts, settings, and analytics.

## Team

| Member | Role |
|---|---|
| Pitarde, Ken P. | Front end (HTML, CSS, JavaScript) |
| Quijano, Emmanuel E. | Back end (Supabase) |

## Tech stack

- **Front end:** HTML, CSS, and JavaScript, responsive for desktop and mobile
- **Back end:** Supabase (PostgreSQL with Row Level Security, Auth, Storage for food images, Realtime for order status)
- **Tools:** Visual Studio Code, Git and GitHub, Google Docs, Claude and ChatGPT

## Modules (build order)

1. Authentication and Account
2. Stall and Menu Management
3. Ordering
4. Payment (cash and simulated online)
5. Order Management
6. Order Tracking and History
7. Stall Sales Report
8. Administrator
9. Analytics

Details, CRUD matrix, data model, and business rules: [`notes/02-modules-plan.md`](notes/02-modules-plan.md).

## Repository layout

| Path | Contents | Owner |
|---|---|---|
| `frontend/` | HTML, CSS, and JavaScript pages; `css/theme.css` holds the brand colors and `assets/images/` the logos ([brand guide](notes/04-brand-guide.md)) | Ken |
| `supabase/` | Database migrations and functions (created in module 1) | Emmanuel |
| `notes/` | Project notes: links, documentation requirements, module plan, decisions | Both |

## Workflow

Development follows the PDCA cycle, one module per cycle. In each cycle Ken builds the module's pages while Emmanuel builds its tables, security rules, and functions.

1. Pull the latest `main` into your branch (`ken-branch` or `emman-branch`): `git pull origin main`
2. Agree on the module's pages, table names, and column names.
3. Work and commit on your own branch, then push it.
4. Open a pull request into `main`; after it is merged, the other developer pulls `main`.

## Documentation

The final paper and the design live in one Google Doc with three tabs: **Documentation** (the final paper), **Planning** (PDCA cycle), and **Architecture** (the source of truth for the design). Format rules and paper status: [`notes/01-documentation-requirements.md`](notes/01-documentation-requirements.md). Start with [`notes/00-project-hub.md`](notes/00-project-hub.md) for links and status.
