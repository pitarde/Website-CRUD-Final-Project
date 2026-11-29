# Decisions Log

Newest at the bottom. Format: date, decision, reason.

- **2026-11-28**: Final doc follows the template's stated format rules (Letter, 1 in margins, TNR 12, justified, 2.0 body spacing, 1.5 title page). The template doc itself uses ~0.39 in margins; the written rules win.
- **2026-11-28**: Final doc sections are built with real heading styles and real bullets, with `[bracket]` placeholders until the project content is decided.
- **2026-11-28**: Project lives in its own git repo at `C:\Users\pitar\Documents\Final-Project-CRUD-Website`, default branch `main`, remote `origin` = `pitarde/Website-CRUD-Final-Project`.
- **2026-11-28**: `notes/` is the second brain; update `00-project-hub.md` status after each work session.
- **2026-11-29**: One branch per member (`ken-branch`, `emman-branch`); `main` is updated only through pull requests.
- **2026-11-29**: Online payment is **simulated** (mock QR confirm screen, no real money). Keeps scope buildable; listed as a limitation in the paper.
- **2026-11-29**: Item quantities are **reserved at checkout** for both payment modes and returned on Cancelled or Order Void. Prevents overselling cash orders.
- **2026-11-29**: **Buyers sign up themselves; the Administrator creates Stall Client accounts.**
- **2026-11-29**: Added modules beyond the original plan: buyer order history and cancel, Preparing / Ready for Pickup statuses, stall sales report, stall Open/Closed and Sold Out.
- **2026-11-29**: Order status and payment status are separate fields (status: Ongoing, Preparing, Ready for Pickup, Completed, Cancelled, Order Void; payment: Unpaid, Paid Online, Paid Cash).
- **2026-11-29**: A multi-stall cart becomes one order per stall, each with its own QR code.
- **2026-11-29**: Claim deadline = grace period (default 30 min, admin-editable) counted from Ready for Pickup, or from the pickup time if set (whichever is later).
- **2026-11-29**: Buyers are students, faculty, and staff; cancel allowed only while Ongoing; food items are archived, not hard-deleted.
