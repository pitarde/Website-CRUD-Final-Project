# Analytics frontend integration

## Store methods
`frontend/js/admin-store.js` must expose `listAllOrdersSince` and `listStalls` through Edge Functions rather than the old direct-table implementation. The dashboard and Analytics share these methods. If Cycle 8 already implements equivalent pagination/mapping, reuse it.

```js
var PAGE = 200;
async function readAll(endpoint, params) {
  var all = [], seen = new Set();
  for (var offset = 0; ; offset += PAGE) {
    var query = new URLSearchParams(Object.assign({}, params, {
      limit: String(PAGE), offset: String(offset)
    }));
    var rows = await auth.callFunction(endpoint + '?' + query, 'GET');
    if (!Array.isArray(rows)) throw new Error('Invalid API response');
    rows.forEach(function (r) {
      if (!seen.has(r.id)) { seen.add(r.id); all.push(r); }
    });
    if (rows.length < PAGE) return all;
  }
}
function listAllOrdersSince(sinceIso, untilIso) {
  return readAll('admin-orders', {
    since: sinceIso, until: untilIso || new Date().toISOString()
  }).then(function (rows) {
    return rows.map(function (r) {
      return {
        id: r.id, number: r.order_number, stallId: r.stall_id,
        stallName: r.stall_name, buyerUsername: r.buyer_id,
        status: r.status, paymentMode: r.payment_mode,
        paymentStatus: r.payment_status, total: Number(r.total),
        createdAt: r.created_at, completedAt: r.completed_at,
        voidedAt: r.voided_at,
        items: (r.items || []).map(function (i) {
          return { foodItemId: i.food_item_id, name: i.name,
            quantity: i.quantity, unitPrice: Number(i.unit_price) };
        })
      };
    });
  });
}
function listStalls() {
  return readAll('admin-stalls', {}).then(function (rows) {
    return rows.map(function (r) {
      return { id: r.id, name: r.name, isOpen: r.is_open,
        isActive: r.is_active, prepMin: r.prep_min, prepMax: r.prep_max };
    });
  });
}
```

The field `buyerUsername` in the existing analytics screen is a stable Buyer UUID, not a display username. No buyer names, QR secrets or credentials are returned. Preserve snapshot `stall_name`, item `name` and `unit_price`. API data is the `data` field of the standard success envelope; `auth.callFunction` already unwraps it. Errors include `UNAUTHORIZED`, `FORBIDDEN`, `ACCOUNT_INACTIVE`, `INVALID_REQUEST`, `INTERNAL_ERROR`, `AUTH_UNAVAILABLE`, and `RETRY_ADMIN`; show errors without replacing failed loads with zero totals.

## Time window and calculations
Use Philippine time (Asia/Manila, UTC+08:00) consistently; avoid device timezone dependence. For the existing 7/30-day screen, freeze a common as-of instant at load, then use it for query and rendering. The current period is today and the preceding N−1 local calendar days, up to the as-of instant; previous period is both boundaries shifted back N days, so the comparison uses the same elapsed time of day. Fetch the earliest start of the 30-day previous period (local midnight 59 days before today).

```js
var DAY = 86400000, PH = 8 * 3600000;
var asOf = Date.now();
var today = Math.floor((asOf + PH) / DAY) * DAY - PH;
var since = new Date(today - 59 * DAY).toISOString();
var until = new Date(asOf).toISOString();
// Pass until into listAllOrdersSince and use asOf for build().
// Use Intl.DateTimeFormat with timeZone: 'Asia/Manila' for labels.
```

Use half-open ranges `[from, to)`, and avoid adding one millisecond to the end (adjacent periods must not overlap). For each period:
- Placed orders: `createdAt` in range, every status.
- Completed sales: status `completed` and `completedAt` in range, regardless of placement date; sum totals.
- Active buyers: distinct Buyer UUIDs among placed orders. Repeat buyers: those with more than one stall-level order. Average orders per Buyer = placed count / distinct buyers; show no average if zero.
- Daily buckets: completed sales by completion timestamp; placed counts by creation timestamp. Include zero days.
- Stall ranking: group completed sales by stall ID. Keep inactive stalls with historical sales. Selling active stalls are the active subset with completed orders.
- Top items: sum historical quantities and `quantity * unitPrice` from completed orders, grouped by stall ID and historical item name as in Ken's current screen. Ties by revenue, then stable label. If product-identity ranking is desired later, group by `foodItemId` instead.
- Use integer centavos or round only at the display boundary to avoid floating point display errors. A previous period with zero revenue has no valid percentage change.

## CSV safeguards
Export the same report object used on screen. Preserve UTF-8 BOM and CSV quoting. Neutralize spreadsheet-formula injection in user-entered stall/item names (including strings with leading whitespace followed by `=`, `+`, `-`, or `@`, and leading tab/CR/LF) by prefixing an apostrophe before escaping quotes. Keep numeric cells numeric. Do not export buyer UUIDs, tokens, or credentials. Confirm totals, day labels, units and period match the screen.

## Black-box testing
See Testing → Cycle 9 in the project Google Doc. The backend tests passed; do not mark the integrated tests passed until the UI and CSV have been checked.
