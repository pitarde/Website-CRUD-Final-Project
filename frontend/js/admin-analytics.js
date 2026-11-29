/* Module 9, Analytics: system-wide sales, orders, stall and buyer activity for the last 7 or 30 days. */
(function () {
  'use strict';

  var ui = window.QuickieAdmin;
  if (!ui) return;
  var store = window.QuickieAdminStore;
  var money = ui.money;
  var esc = ui.esc;
  var $ = function (id) { return document.getElementById(id); };
  var DAY = 86400000;
  var state = { days: 7, orders: null, stalls: [], report: null };

  function startOfDay(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
  function t(iso) { return iso ? new Date(iso).getTime() : NaN; }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function change(now, before) {
    if (!before) return { text: 'Nothing in the previous ' + state.days + ' days to compare', cls: '' };
    var pct = ((now - before) / before) * 100;
    if (Math.abs(pct) < 0.05) return { text: 'Same as previous ' + state.days + ' days', cls: '' };
    return { text: (pct >= 0 ? '↑ ' : '↓ ') + Math.abs(pct).toFixed(1) + '% vs. previous ' + state.days + ' days', cls: pct >= 0 ? 'is-up' : 'is-down' };
  }
  function setNote(id, c) { $(id).textContent = c.text; $(id).className = c.cls; }

  /* ---------- Numbers ---------- */

  function summarize(orders, from, to) {
    var placed = orders.filter(function (o) { var x = t(o.createdAt); return x >= from && x < to; });
    var done = orders.filter(function (o) { var x = t(o.completedAt); return o.status === 'completed' && x >= from && x < to; });
    var perBuyer = {};
    placed.forEach(function (o) { perBuyer[o.buyerUsername] = (perBuyer[o.buyerUsername] || 0) + 1; });
    var buyers = Object.keys(perBuyer);
    return {
      placed: placed, done: done,
      sales: done.reduce(function (s, o) { return s + o.total; }, 0),
      buyers: buyers.length,
      repeat: buyers.filter(function (b) { return perBuyer[b] > 1; }).length
    };
  }

  function build() {
    var now = Date.now();
    var today = startOfDay(new Date()).getTime();
    var from = today - (state.days - 1) * DAY;
    var cur = summarize(state.orders, from, now + 1);
    var prev = summarize(state.orders, from - state.days * DAY, now + 1 - state.days * DAY);

    var days = [];
    for (var d = from; d <= today; d += DAY) {
      var date = new Date(d);
      var sold = cur.done.filter(function (o) { var x = t(o.completedAt); return x >= d && x < d + DAY; });
      var placed = cur.placed.filter(function (o) { var x = t(o.createdAt); return x >= d && x < d + DAY; });
      days.push({
        label: state.days > 7 ? String(date.getDate()) : date.toLocaleDateString([], { weekday: 'short' }),
        long: date.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' }),
        sales: sold.reduce(function (s, o) { return s + o.total; }, 0), completed: sold.length, placed: placed.length
      });
    }

    var byStall = {};
    state.stalls.forEach(function (s) { byStall[s.id] = { name: s.name, sales: 0, orders: 0, active: s.isActive !== false }; });
    cur.done.forEach(function (o) {
      var s = byStall[o.stallId] || (byStall[o.stallId] = { name: o.stallName || 'Unknown stall', sales: 0, orders: 0, active: false });
      s.sales += o.total; s.orders += 1;
    });
    var stalls = Object.keys(byStall).map(function (k) { return byStall[k]; })
      .filter(function (s) { return s.active || s.orders; })
      .sort(function (a, b) { return b.sales - a.sales || a.name.localeCompare(b.name); });

    var byItem = {};
    cur.done.forEach(function (o) {
      o.items.forEach(function (l) {
        var key = o.stallId + '|' + l.name;
        var it = byItem[key] || (byItem[key] = { name: l.name, stall: o.stallName, units: 0, sales: 0 });
        it.units += l.quantity; it.sales += l.quantity * l.unitPrice;
      });
    });
    var items = Object.keys(byItem).map(function (k) { return byItem[k]; })
      .sort(function (a, b) { return b.units - a.units || b.sales - a.sales; });

    return { from: from, to: now, cur: cur, prev: prev, days: days, stalls: stalls, items: items };
  }

  /* ---------- Render ---------- */

  function render() {
    var rep = state.report = build();
    var cur = rep.cur, prev = rep.prev;
    var label = 'Last ' + state.days + ' days';
    document.querySelectorAll('[data-period-label]').forEach(function (el) { el.textContent = label; });

    $('m-sales').textContent = money(cur.sales);
    setNote('m-sales-note', change(cur.sales, prev.sales));
    $('m-orders').textContent = cur.placed.length;
    setNote('m-orders-note', change(cur.placed.length, prev.placed.length));
    $('m-buyers').textContent = cur.buyers;
    setNote('m-buyers-note', change(cur.buyers, prev.buyers));
    var activeStalls = rep.stalls.filter(function (s) { return s.active; });
    var selling = activeStalls.filter(function (s) { return s.orders; }).length;
    $('m-stalls').innerHTML = selling + ' <em>of ' + activeStalls.length + '</em>';
    $('m-stalls-note').textContent = activeStalls.length - selling ? plural(activeStalls.length - selling, 'active stall', 'active stalls') + ' with no sales' : 'Every active stall made a sale';
    $('m-stalls-note').className = '';

    var dense = state.days > 7 ? 5 : 0;
    window.QuickieBarChart.render({
      chart: $('sales-chart'), axis: $('sales-axis'), tip: $('sales-tip'), name: 'Completed sales per day', labelEvery: dense,
      buckets: rep.days.map(function (d) { return { label: d.label, long: d.long, value: d.sales, detail: plural(d.completed, 'completed order', 'completed orders') }; }),
      format: money, short: function (v) { return v >= 1000 ? '₱' + (v / 1000).toFixed(v % 1000 ? 1 : 0) + 'k' : '₱' + Math.round(v); }
    });
    window.QuickieBarChart.render({
      chart: $('orders-chart'), axis: $('orders-axis'), tip: $('orders-tip'), name: 'Orders placed per day', labelEvery: dense,
      buckets: rep.days.map(function (d) { return { label: d.label, long: d.long, value: d.placed, detail: plural(d.completed, 'completed', 'completed') + ' that day' }; }),
      format: function (v) { return plural(v, 'order', 'orders'); }, short: function (v) { return String(Math.round(v)); }
    });
    $('trend-table').tBodies[0].innerHTML = rep.days.map(function (d) {
      return '<tr><td>' + esc(d.long) + '</td><td>' + money(d.sales) + '</td><td>' + d.placed + '</td></tr>';
    }).join('');

    // Stall activity: share of completed sales
    $('stall-activity').innerHTML = rep.stalls.length ? rep.stalls.map(function (s) {
      var pct = cur.sales ? Math.round((s.sales / cur.sales) * 100) : 0;
      return '<div class="breakdown-row">' +
        '<span class="breakdown-label">' + esc(s.name) + (s.active ? '' : ' <small class="muted">(inactive)</small>') + '</span>' +
        '<strong>' + money(s.sales) + ' <small>(' + pct + '%)</small></strong>' +
        '<span class="bar" aria-hidden="true"><b class="is-complete" style="width:' + pct + '%"></b></span></div>';
    }).join('') : '<p class="muted">No stalls yet.</p>';

    // Buyer activity
    $('b-active').textContent = cur.buyers;
    $('b-repeat').textContent = cur.buyers ? Math.round((cur.repeat / cur.buyers) * 100) + '%' : '–';
    $('b-average').textContent = cur.buyers ? (cur.placed.length / cur.buyers).toFixed(1) : '–';
    $('b-note').textContent = !cur.buyers ? 'No buyer placed an order in this period.' :
      plural(cur.repeat, 'buyer', 'buyers') + ' ordered more than once. ' +
      (prev.buyers ? 'The previous ' + state.days + ' days had ' + plural(prev.buyers, 'active buyer', 'active buyers') + '.' : '');

    // Top stalls and items
    var topStalls = rep.stalls.filter(function (s) { return s.orders; }).slice(0, 5);
    $('top-stalls').innerHTML = topStalls.length ? topStalls.map(function (s, n) {
      return '<tr><td><span class="rank" aria-hidden="true">' + (n + 1) + '</span>' + esc(s.name) + '</td><td>' + s.orders + '</td><td>' + money(s.sales) + '</td></tr>';
    }).join('') : '<tr><td colspan="3" class="muted">No completed sales in this period.</td></tr>';
    var topItems = rep.items.slice(0, 5);
    $('top-items').innerHTML = topItems.length ? topItems.map(function (i, n) {
      return '<tr><td><span class="rank" aria-hidden="true">' + (n + 1) + '</span>' + esc(i.name) + '<small class="item-stall">' + esc(i.stall) + '</small></td><td>' + i.units + '</td><td>' + money(i.sales) + '</td></tr>';
    }).join('') : '<tr><td colspan="3" class="muted">No items sold in this period.</td></tr>';

    $('last-updated').textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    $('export-data').disabled = false;
    $('analytics-status').textContent = label + ': ' + money(cur.sales) + ' in sales from ' + plural(cur.placed.length, 'order', 'orders') + '.';
    $('analytics-status').classList.add('visually-hidden'); // loaded: the cards show it, screen readers still hear it
  }

  /* ---------- Period tabs (radio group with arrow keys) ---------- */

  var tabs = Array.prototype.slice.call(document.querySelectorAll('.period-tab'));
  function select(tab, focus) {
    tabs.forEach(function (b) { var on = b === tab; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
    if (focus) tab.focus();
    state.days = Number(tab.dataset.period);
    $('sales-tip').hidden = true; $('orders-tip').hidden = true;
    if (state.orders) render();
  }
  tabs.forEach(function (tab, i) {
    tab.addEventListener('click', function () { select(tab); });
    tab.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      select(tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length], true);
    });
  });

  /* ---------- CSV export ---------- */

  function csvCell(v) {
    var s = String(v == null ? '' : v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  $('export-data').addEventListener('click', function () {
    var rep = state.report;
    if (!rep) return;
    var c = rep.cur;
    var rows = [
      ['Quickie system analytics'],
      ['Period', 'Last ' + state.days + ' days (' + new Date(rep.from).toLocaleString() + ' to ' + new Date(rep.to).toLocaleString() + ')'],
      ['System sales (PHP)', c.sales.toFixed(2)],
      ['Orders placed', c.placed.length],
      ['Completed orders', c.done.length],
      ['Active buyers', c.buyers],
      ['Repeat buyers', c.repeat],
      [],
      ['Per day'], ['Date', 'Sales (PHP)', 'Completed orders', 'Orders placed']
    ].concat(rep.days.map(function (d) { return [d.long, d.sales.toFixed(2), d.completed, d.placed]; }))
      .concat([[], ['Stalls'], ['Stall', 'Completed orders', 'Sales (PHP)', 'Share of sales (%)']])
      .concat(rep.stalls.map(function (s) { return [s.name, s.orders, s.sales.toFixed(2), c.sales ? Math.round((s.sales / c.sales) * 100) : 0]; }))
      .concat([[], ['Items'], ['Item', 'Stall', 'Units sold', 'Sales (PHP)']])
      .concat(rep.items.map(function (i) { return [i.name, i.stall, i.units, i.sales.toFixed(2)]; }));
    var csv = '﻿' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n'); // BOM so Excel reads ₱ and names
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'quickie-analytics-last-' + state.days + '-days-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    ui.toast('Analytics downloaded as ' + a.download + '.', 'success');
  });

  /* ---------- Load: 60 days covers the 30-day period and the one before it ---------- */

  var since = new Date(startOfDay(new Date()).getTime() - 59 * DAY).toISOString();
  Promise.all([store.listAllOrdersSince(since), store.listStalls()]).then(function (r) {
    state.orders = r[0];
    state.stalls = r[1];
    render();
  }).catch(function (e) {
    $('analytics-status').textContent = 'Analytics could not be loaded. Reload the page to try again.';
    $('analytics-status').classList.add('is-error');
    ui.toast((e && e.message) || 'Analytics could not be loaded. Check your connection and reload the page.', 'error');
  });
})();
