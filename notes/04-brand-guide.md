# Quickie Brand Guide

Logo, colors, and usage rules for the website. Use these from the login page onward.

## Files in the repo

| File | What it is | Use |
|---|---|---|
| `frontend/assets/images/quickie-logo.svg` | Full logo: icon + QUICKIE wordmark + "CAMPUS ORDERING" (1200 x 360) | Login and sign-up pages, header on desktop |
| `frontend/assets/images/quickie-logo-mark.svg` | Icon only: navy rounded tray with a cream Q and a coral lightning bolt (304 x 304) | Favicon, mobile header, small spaces |
| `frontend/css/theme.css` | CSS variables for every color below, plus `body`, `.button-primary`, `.button-secondary` | Link it first on every page |

Link the theme and favicon in each page's `<head>`:

```html
<link rel="icon" type="image/svg+xml" href="assets/images/quickie-logo-mark.svg">
<link rel="stylesheet" href="css/theme.css">
```

The wordmark is SVG `<text>` set in Inter, falling back to Segoe UI or Arial. On a device without Inter it renders in the fallback font, so it can look slightly different between computers.

## Brand colors

| Name | Variable | Hex | Use |
|---|---|---|---|
| Quickie Navy | `--quickie-navy` | `#102A43` | Primary navigation, headings, buttons, logo background |
| Quickie Coral | `--quickie-coral` | `#D1382A` | Primary action, highlights, active states, price emphasis |
| Coral Bright | `--quickie-coral-bright` | `#F25445` | Original coral, kept for the logo and decoration only; never for text or behind text |
| Coral Light | `--coral-light` | `#FFB09A` | Decorative accents, soft highlights, icon details |
| Warm Cream | `--warm-cream` | `#FFF8F0` | Logo contrast, warm surfaces, empty-state backgrounds |

## Interface colors

| Name | Variable | Hex | Use |
|---|---|---|---|
| Page Background | `--page-background` | `#F7FAFC` | Main app background |
| Surface White | `--surface-white` | `#FFFFFF` | Cards, forms, menus, dialogs |
| Slate Text | `--slate-text` | `#243B53` | Body text and labels |
| Muted Text | `--muted-text` | `#587089` | Supporting text and metadata |
| Border | `--border` | `#D9E2EC` | Inputs, dividers, card borders |
| Soft Navy | `--soft-navy` | `#486581` | Secondary actions and supporting UI |

## Status colors

These map to the order and payment statuses in the Architecture tab.

| Color | Variable | Hex | Statuses |
|---|---|---|---|
| Success Green | `--success-green` | `#16855B` | Completed, Paid Online, Paid Cash, Open, available |
| Warning Amber | `--warning-amber` | `#9A5900` | Ongoing, Preparing, pickup reminders |
| Info Blue | `--info-blue` | `#2563C9` | Ready for Pickup, informational notices |
| Danger Red | `--danger-red` | `#C0392B` | Cancelled, Order Void, errors, Closed, Sold Out |

## Usage rules

- Quickie Navy is the main structural color.
- Quickie Coral is for the primary action only, such as **Add to Cart**, **Checkout**, and **Confirm Order**.
- Keep page backgrounds very light so food images and order cards stand out.
- Show every status with text (and an icon where possible), never color alone.
- White text on Quickie Navy and Quickie Coral buttons.

## Contrast check (WCAG AA)

Normal text needs a ratio of 4.5 or more. On 2026-11-29 four colors failed and were darkened; all text colors now pass on white, the page background, and cream.

| Color | Was | Ratio on white | Now | On white | On page bg | On cream |
|---|---|---|---|---|---|---|
| Quickie Coral (and white text on it) | `#F25445` | 3.43 | `#D1382A` | 4.87 | 4.65 | 4.63 |
| Info Blue | `#2F80ED` | 3.87 | `#2563C9` | 5.67 | 5.40 | 5.38 |
| Warning Amber | `#B86B00` | 4.08 | `#9A5900` | 5.52 | 5.27 | 5.24 |
| Muted Text | `#627D98` | 4.28 | `#587089` | 5.13 | 4.89 | 4.87 |

Already passing, unchanged: White on Quickie Navy 14.64, Slate Text on page 10.97, Soft Navy on white 6.08, Danger Red on white 5.44, Success Green on white 4.63.

The logo SVGs still use the original bright coral gradient (`#FF7A59` to `#F25445`). That is fine because the bolt is a graphic, not text, and it sits on navy.
