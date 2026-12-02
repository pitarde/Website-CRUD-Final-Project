# Cycle 7 — Stall Sales Report

Supabase IT412 (`dnolwqbcfqgfootwjpnz`).

- [GET get-stall-report-orders](get-stall-report-orders.md) — deployed v1, JWT required.
- Migration: `20261130151644_cycle_07_stall_sales_report`.

Only Supabase Auth is called directly from the browser. Report reads use Edge Functions; never call the internal RPC or application tables from the frontend.

## Integration (Ken)

`frontend/js/stall-orders-store.js` already has `fromOrder`, `fail`, `PAGE`, and `QuickieStallOrders`. Replace the disconnected `listOrdersSince` method with the following and export it as `listOrdersSince: listOrdersSince`. Leave the Cycle 5 functions unchanged.

```js
function listOrdersSince(sinceIso) {
  var until = new Date().toISOString(); // fixed boundary for the whole request sequence
  var all = [];
  var seen = new Set();
  function page(offset) {
    var path = 'get-stall-report-orders?since=' + encodeURIComponent(sinceIso)
      + '&until=' + encodeURIComponent(until)
      + '&limit=' + PAGE + '&offset=' + offset;
    return auth.callFunction(path, 'GET').then(function (rows) {
      rows.forEach(function (r) {
        if (!seen.has(r.id)) { seen.add(r.id); all.push(fromOrder(r)); }
      });
      return rows.length === PAGE ? page(offset + PAGE) : all;
    });
  }
  return page(0).catch(fail('Sales data could not be loaded. Check your connection.'));
}
```

A page contains up to 200 orders, sorted by `created_at` ascending, then `id` ascending. The date range is `[since, until)`; use the same bounds across pages. Offset pagination is not a database snapshot across HTTP requests; refresh if orders change during a multi-page load. Deduplication protects against repeated rows, but a concurrent insertion may still cause a row to be missed until refresh.

### Report rules

- Compute the report using Asia/Manila calendar days, even if the device timezone differs. Today's period is midnight to now; Last 7 days is midnight six days ago to now. For weekly comparison, fetch from midnight thirteen days ago (14 calendar days including today). Compare today's sales to yesterday at the same elapsed time, and weekly sales to the preceding seven days. Use half-open time ranges, with no overlapping end boundary.
- Revenue, average completed order value, items sold and trend charts use only `status === 'completed'` and `completed_at` within the selected period. Both cash and simulated online payments count. Paid online orders not completed, including cancelled and voided orders, do not count as sales.
- The API includes orders placed before `since` if they completed inside the range; do not discard them just because `created_at` is earlier. Count placed-order outcomes (completed, cancelled, voided, ongoing/preparing/ready) from the same placed-order cohort using `created_at`, rather than mixing completion-period counts with placed-period counts in the breakdown. Use completed-in-period counts separately in the sales summary. CSV summary and trend use the same sales rules; label the detailed rows as orders placed in the selected period or add a separate completed-sales section for earlier placed orders.
- Use historical `items[].name`, `quantity`, `unit_price`, and `food_item_id`; never read current food prices to calculate historical sales. Use a `Map` or `Object.create(null)` for grouping names; if grouping by item ID, choose a consistent display name when historical names differ. Rank by units, then revenue. Prefer integer centavos for client-side arithmetic; format PHP with two decimals. A zero-order period has zero revenue and no average or best sellers.
- CSV is generated in the frontend. Escape quoted fields and line breaks. Protect user-controlled text from spreadsheet formula injection (e.g. prefix an apostrophe when the first non-whitespace character is `=`, `+`, `-` or `@`, or the value starts with tab/CR/LF). Do not change numeric totals. Use Manila dates in filenames and labels. Do not export QR secrets or payment credentials.
- Cron from Cycle 5 continues automatic voiding. Reports reflect persisted state as of retrieval; a recently expired ready order may remain ready until the next scheduled sweep (or the Cycle 5 queue refresh).

## Verification

SQL assertions executed as `service_role` passed: own-stall retrieval, cross-stall isolation, date-window inclusion of earlier placed completed orders, exact completed totals and historical line totals, pagination, empty range, invalid range, Buyer rejection. Test changes rolled back. Function deployment verified active with JWT verification. Browser table/RPC permissions remain blocked. Authenticated HTTP, frontend charts/CSV, and cross-date UI tests remain pending.

Grace period restored to 30 minutes, with the original 5–120 minute database constraint. Existing claim deadlines were left unchanged.

## Black-box tests

Google Docs → Testing → Cycle 7: https://docs.google.com/document/d/1YNug_DiyqDR6LXZYb5krGsk2lctQyKlXJAbbAgK2pQA/edit?tab=t.qtcc8znqpg
