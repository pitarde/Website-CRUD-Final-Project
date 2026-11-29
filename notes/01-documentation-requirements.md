# Documentation Requirements and Final Paper Status

The final paper is the **Documentation** tab of the Google Doc. Format rules come from the last page of the template doc (Mineros Ultima example); the rest of the template is another group's content and was used only for structure.

## Format rules (from the template)

| Setting | Value |
|---|---|
| Paper size | Letter / Short (8.5 x 11 in) |
| Margins | 1 inch, all sides |
| Line spacing, title page | 1.5 |
| Line spacing, Overview to Scope and Limitation | 2.0 |
| Font | Times New Roman, 12 pt |
| Alignment | Justified (body) |
| Submission | 1 printed copy, handed to the instructor on the last day of examination |

All of these are applied in the final doc (checked 2026-11-29: every paragraph is Times New Roman 12, body text justified at 2.0 spacing). The printed page layout has not been checked visually yet.

## Section status

| # | Section | Content in the final paper | Status |
|---|---|---|---|
| 1 | Title page | QUICKIE title, IT412 Platform Technologies, BatStateU line, Pitarde Ken P. and Quijano Emmanuel E., DECEMBER 2026 | Done |
| 2 | OVERVIEW | 3 paragraphs: what Quickie is, the problem it replaces, the three user types | Done |
| 3 | OBJECTIVES | 1 general objective, 7 specific objectives | Done |
| 4 | STATEMENT OF THE PROBLEM | 1 general problem (question), 6 specific problems | Done |
| 5 | SYSTEM FEATURES | 9 module headings, each with its features | Done |
| 6 | SCOPE AND LIMITATION | Scope: Users and Roles, System Functions, Platform and Technology. Limitations: Payment, Functional, Technical | Done |
| 7 | SCREENSHOT OF WEBSITE | Placeholder | After development |

Group review of sections 2 to 6 is still pending.

## Key content, for quick reference

**General objective:** develop Quickie, a web-based ordering system with CRUD operations that lets buyers at BatStateU JPLPC Malvar order food from the campus stalls in advance, and lets stall clients and the administrator manage menus, orders, and accounts.

**General problem:** how can a web-based ordering system with CRUD operations improve the way buyers order, pay for, and claim food from the stalls of BatStateU JPLPC Malvar?

**Limitations stated in the paper:**

- Online payment is simulated; no real money and no GCash or Maya connection.
- No refunds for cancelled or voided orders.
- No delivery; buyers claim orders at the stall.
- In-app notifications only; no SMS or email.
- Covers only the food stalls of BatStateU JPLPC Malvar.
- Needs an internet connection; QR scanning needs a device camera.
- Browser-based web app, not a native Android or iOS app.
- Depends on the Supabase cloud service and its usage limits.

If the build changes any of these, update the paper's System Features and Scope and Limitation sections to match.

## How the final doc is built

- Headings use Heading 1 (major sections, centered) and Heading 2 (sub-sections), both Times New Roman 12 bold, so the Docs outline works.
- Lists are real Google Docs bullets, not typed "•" characters; Scope and Limitation use two bullet levels.
- OVERVIEW and SCREENSHOT OF WEBSITE start on a new page (page break before).
- Content comes from the group's own plan (Architecture tab); no facts or data are invented.
