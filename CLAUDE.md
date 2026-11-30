# Quickie: project instructions

Quickie is a web-based food-stall ordering system with CRUD operations for BatStateU JPLPC Malvar (IT412 Platform Technologies). Two developers: Ken (front end, `frontend/`) and Emmanuel (back end, `supabase/`).

## Where things are

- `notes/00-project-hub.md`: start here (links, status, open questions).
- `notes/02-modules-plan.md`: modules, CRUD matrix, data model, statuses, business rules. Mirrors the **Architecture** tab of the Google Doc, which is the source of truth.
- `notes/04-brand-guide.md`: logo, colors, contrast rules.
- `frontend/css/theme.css`: the only place colors are defined. Use its CSS variables; never hard-code a hex value in page CSS.
- Plain HTML, CSS, and JavaScript, no build step. Scripts are classic `<script>` files (not ES modules) so pages also open from disk.

## Working rules

- **Ken's work happens on `ken-branch` only.** Commit and push there. Merge into `main` only after Ken confirms the new feature works.
- **Never change `emman-branch`.** Emmanuel owns it and his back-end work; don't commit to it, fast-forward it, or push it.
- Ken and Emmanuel build different modules at the same time. **The md notes are the only link between front end and back end:** `notes/api/` is Emmanuel's record of the back end (read it before connecting a page to Supabase), and `notes/` holds the plan, the decisions, and what the front end needs from him.
- Record design decisions in `notes/03-decisions-log.md` and update the status table in `notes/00-project-hub.md` after each session.
- Client-side role checks are for navigation only. The back end enforces roles: per `notes/api/`, the browser uses Supabase Auth for accounts and Edge Functions for all data, never direct table access.

## Screen layout check

Every new or changed screen must pass this before it counts as done. The summary after a screen change says which points were checked and at which sizes it was seen in a browser.

1. **Phone to desktop.** Works at 320 px wide with no horizontal scrolling, and looks intended at 360, 768, 1024, and 1440 px. No overlapping or cut-off text at any width.
2. **Fits a small phone.** At 360 x 640 portrait, the screen title, the main content, any status message, and the main button are visible without scrolling. At 640 x 360 landscape the page may scroll, but nothing is cut off or overlapped.
3. **Width caps.** Forms, cards, and dialogs are capped at about 450 px so they don't stretch on wide screens.
4. **One main button,** always in the same place on that screen, in Quickie Coral. Other actions are secondary (navy, outline, or link).
5. **Reading order.** Title first and largest, then content, then status, then actions. The DOM order matches the visual order so keyboard and screen-reader order are the same.
6. **Status always visible.** Loading, success, and error states are shown on screen and announced (`role="status"` or `role="alert"`). Errors say what went wrong and how to fix it, next to the field they belong to.
7. **Prevent errors.** Clear labels (not placeholders alone), input types and `autocomplete` set, the main button disabled while a request is running.
8. **Reuse.** Use `theme.css` variables and existing components and spacing before adding new ones.
9. **Accessibility.** Touch targets at least 44 x 44 px (48 preferred). Visible focus outline on every interactive element. Every input has a `<label>`; icons that carry meaning have text. Text contrast passes WCAG AA (4.5:1, see the brand guide). Status is never shown by color alone. Respect `prefers-reduced-motion`.
10. **Reference pictures.** When Ken sends a reference design, follow it, remove what he marks, and say plainly when something in it can't be done or was changed (and why).
