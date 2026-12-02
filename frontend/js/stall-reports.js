/* Module 7, Stall Sales Report: today / last 7 days, trend chart, outcomes, best sellers, CSV export. */
(function () {
  'use strict';

  var ui = window.QuickieStall;
  if (!ui || !ui.esc) return; // redirecting to sign-in
  var store = window.QuickieStallOrders;
  var esc = ui.esc;
  var money = ui.money;
  var $ = function (id) { return document.getElementById(id); };
  var DAY = 86400000;
  var MANILA_TZ = 'Asia/Manila';
  var MANILA_OFFSET = 8 * 60 * 60 * 1000;
  var dateParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: MANILA_TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', hourCycle: 'h23'
  });
  var dayFormatter = new Intl.DateTimeFormat(undefined, { timeZone: MANILA_TZ, weekday: 'short' });
  var longDayFormatter = new Intl.DateTimeFormat(undefined, {
    timeZone: MANILA_TZ, weekday: 'long', month: 'short', day: 'numeric'
  });

  var state = { orders: [], period: 'daily', report: null, stallName: '' };

  function manilaParts(d) {
    var parts = {};
    dateParts.formatToParts(new Date(d)).forEach(function (p) { parts[p.type] = p.value; });
    return parts;
  }
  function startOfManilaDay(d) {
    var p = manilaParts(d);
    // Manila has no DST; midnight in Asia/Manila is UTC midnight minus eight hours.
    return new Date(Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day)) - MANILA_OFFSET);
  }
  function manilaHour(d) { return Number(manilaParts(d).hour); }
  function manilaDateKey(d) {
    var p = manilaParts(d);
    return p.year + '-' + p.month + '-' + p.day;
  }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function hourLabel(h) { return (h % 12 || 12) + (h < 12 ? ' AM' : ' PM'); }
  function shortMoney(v) { return v >= 1000 ? '₱' + (v / 1000).toFixed(v >= 10000 ? 0 : 1) + 'k' : '₱' + Math.round(v); }

  /* ---------- Calculations ---------- */

  function ranges(period) {
    var now = new Date();
    var today = startOfManilaDay(now);
    if (period === 'daily') {
      var elapsed = now - today;
      return { from: today, to: now, prevFrom: new Date(today - DAY), prevTo: new Date(today - DAY + elapsed), label: 'Today', prevLabel: 'same time yesterday' };
    }
    var from = new Date(today - 6 * DAY);
    return { from: from, to: now, prevFrom: new Date(from - 7 * DAY), prevTo: from, label: 'Last 7 days', prevLabel: 'the 7 days before' };
  }

  function inRange(iso, from, to) { var t = new Date(iso).getTime(); return t >= from.getTime() && t < to.getTime(); }

  function buildReport(period) {
    var r = ranges(period);
    var placed = state.orders.filter(function (o) { return inRange(o.createdAt, r.from, r.to); });
    var completed = state.orders.filter(function (o) { return o.status === 'completed' && o.completedAt && inRange(o.completedAt, r.from, r.to); });
    var prevCompleted = state.orders.filter(function (o) { return o.status === 'completed' && o.completedAt && inRange(o.completedAt, r.prevFrom, r.prevTo); });
    var sales = completed.reduce(function (s, o) { return s + o.total; }, 0);
    var prevSales = prevCompleted.reduce(function (s, o) { return s + o.total; }, 0);

    var items = {};
    completed.forEach(function (o) {
      o.items.forEach(function (i) {
        if (!items[i.name]) items[i.name] = { name: i.name, units: 0, sales: 0 };
        items[i.name].units += i.quantity;
        items[i.name].sales += i.unitPrice * i.quantity;
      });
    });
    var best = Object.keys(items).map(function (k) { return items[k]; })
      .sort(function (a, b) { return b.units - a.units || b.sales - a.sales; });

    // Trend buckets: hours of today, or each of the last 7 days.
    var buckets = [];
    if (period === 'daily') {
      var hours = completed.map(function (o) { return manilaHour(o.completedAt); });
      var first = Math.min.apply(null, [7].concat(hours));
      var last = Math.max.apply(null, [18].concat(hours));
      for (var h = first; h <= last; h++) buckets.push({ key: h, label: hourLabel(h), long: hourLabel(h) + '–' + hourLabel(h + 1), sales: 0, orders: 0 });
      completed.forEach(function (o) {
        var b = buckets.filter(function (x) { return x.key === manilaHour(o.completedAt); })[0];
        b.sales += o.total; b.orders += 1;
      });
    } else {
      for (var d = 0; d < 7; d++) {
        var day = new Date(r.from.getTime() + d * DAY);
        buckets.push({
          key: day.toDateString(),
          label: dayFormatter.format(day),
          long: longDayFormatter.format(day),
          sales: 0, orders: 0
        });
      }
      completed.forEach(function (o) {
        var b = buckets.filter(function (x) { return x.key === manilaDateKey(o.completedAt); })[0];
        if (b) { b.sales += o.total; b.orders += 1; }
      });
    }

    return {
      period: period, ranges: r, sales: sales, prevSales: prevSales, completed: completed, placed: placed,
      unitsSold: best.reduce(function (s, i) { return s + i.units; }, 0), best: best, buckets: buckets,
      cancelled: placed.filter(function (o) { return o.status === 'cancelled'; }).length,
      voided: placed.filter(function (o) { return o.status === 'void'; }).length,
      inProgress: placed.filter(function (o) { return ['ongoing', 'preparing', 'ready'].indexOf(o.status) !== -1; }).length
    };
  }

  /* ---------- Rendering ---------- */

  function renderSummary(rep) {
    $('total-label').textContent = 'Total sales · ' + rep.ranges.label;
    $('total-sales').textContent = money(rep.sales);
    var change = $('total-change');
    change.className = 'summary-change';
    if (rep.prevSales > 0) {
      var pct = ((rep.sales - rep.prevSales) / rep.prevSales) * 100;
      var up = pct >= 0;
      change.classList.add(up ? 'is-up' : 'is-down');
      change.innerHTML = '<span aria-hidden="true">' + (up ? '↑' : '↓') + '</span> ' + Math.abs(pct).toFixed(1) + '% ' +
        '<span class="visually-hidden">' + (up ? 'higher' : 'lower') + ' </span><small>vs. ' + rep.ranges.prevLabel + ' (' + money(rep.prevSales) + ')</small>';
    } else {
      change.innerHTML = '<small>No sales in ' + rep.ranges.prevLabel + ' to compare</small>';
    }
    $('completed-count').textContent = rep.completed.length;
    $('average-order').textContent = rep.completed.length ? money(rep.sales / rep.completed.length) : '–';
    $('items-sold').textContent = rep.unitsSold;
    $('items-note').textContent = rep.best.length ? 'Across ' + plural(rep.best.length, 'menu item', 'menu items') : 'Nothing sold yet';
  }

  function niceMax(v) {
    if (v <= 0) return 100;
    var mag = Math.pow(10, Math.floor(Math.log10(v)));
    var steps = [1, 2, 2.5, 5, 10];
    for (var i = 0; i < steps.length; i++) if (steps[i] * mag >= v) return steps[i] * mag;
    return 10 * mag;
  }

  function renderChart(rep) {
    var max = Math.max.apply(null, rep.buckets.map(function (b) { return b.sales; }));
    var top = niceMax(max);
    $('trend-subtitle').textContent = rep.period === 'daily' ? 'Completed sales by hour · Today' : 'Completed sales by day · Last 7 days';
    $('chart-axis').innerHTML = [top, top / 2, 0].map(function (v) { return '<span>' + shortMoney(v) + '</span>'; }).join('');

    var peakIndex = max > 0 ? rep.buckets.map(function (b) { return b.sales; }).indexOf(max) : -1;
    var chart = $('sales-chart');
    chart.style.setProperty('--cols', rep.buckets.length);
    chart.classList.toggle('is-dense', rep.buckets.length > 8);
    chart.innerHTML = rep.buckets.map(function (b, i) {
      var h = b.sales > 0 ? Math.max(2, (b.sales / top) * 100) : 0;
      var label = b.long + ': ' + money(b.sales) + ', ' + plural(b.orders, 'order', 'orders');
      return '<div class="chart-col" tabindex="0" data-i="' + i + '" aria-label="' + esc(label) + '">' +
        '<div class="bar-area" style="--h:' + h + '%">' +
          (i === peakIndex ? '<span class="peak-label" aria-hidden="true">' + shortMoney(b.sales) + '</span>' : '') +
          '<b class="chart-bar' + (b.sales ? '' : ' is-zero') + '" style="height:' + h + '%"></b>' +
        '</div>' +
        '<span class="chart-label" aria-hidden="true">' + esc(b.label) + '</span></div>';
    }).join('');
    chart.setAttribute('role', 'group');
    chart.setAttribute('aria-label', 'Sales trend: ' + (max > 0 ? 'highest ' + money(max) + ' at ' + rep.buckets[peakIndex].long : 'no completed sales yet') + '. Use Tab to read each bar.');

    $('trend-table').querySelector('tbody').innerHTML = rep.buckets.map(function (b) {
      return '<tr><th scope="row">' + esc(b.long) + '</th><td>' + money(b.sales) + '</td><td>' + b.orders + '</td></tr>';
    }).join('');
  }

  // Tooltip on hover or keyboard focus.
  var tip = $('chart-tip');
  function showTip(col) {
    var b = state.report.buckets[Number(col.dataset.i)];
    tip.innerHTML = '<strong>' + esc(b.long) + '</strong><span>' + money(b.sales) + '</span><small>' + plural(b.orders, 'order', 'orders') + '</small>';
    tip.hidden = false;
    var panel = col.closest('.report-panel').getBoundingClientRect();
    var r = col.getBoundingClientRect();
    var x = r.left + r.width / 2 - panel.left;
    tip.style.left = Math.min(Math.max(x, 70), panel.width - 70) + 'px';
    tip.style.top = (r.top - panel.top + 8) + 'px';
  }
  function hideTip() { tip.hidden = true; }
  $('sales-chart').addEventListener('mouseover', function (e) { var c = e.target.closest('.chart-col'); if (c) showTip(c); });
  $('sales-chart').addEventListener('mouseleave', hideTip);
  $('sales-chart').addEventListener('focusin', function (e) { var c = e.target.closest('.chart-col'); if (c) showTip(c); });
  $('sales-chart').addEventListener('focusout', hideTip);

  function renderBreakdown(rep) {
    var rows = [
      { label: 'Completed', count: rep.completed.length, cls: 'is-complete' },
      { label: 'Cancelled by buyer', count: rep.cancelled, cls: 'is-cancelled' },
      { label: 'Order void', count: rep.voided, cls: 'is-voided' }
    ];
    if (rep.inProgress) rows.push({ label: 'Still in progress', count: rep.inProgress, cls: 'is-progress' });
    var total = rows.reduce(function (s, r) { return s + r.count; }, 0);
    $('breakdown-list').innerHTML = rows.map(function (r) {
      var pct = total ? Math.round((r.count / total) * 100) : 0;
      return '<div class="breakdown-row">' +
        '<span class="breakdown-label"><i class="dot ' + r.cls + '" aria-hidden="true"></i>' + r.label + '</span>' +
        '<strong>' + r.count + ' <small>(' + pct + '%)</small></strong>' +
        '<span class="bar" aria-hidden="true"><b class="' + r.cls + '" style="width:' + pct + '%"></b></span></div>';
    }).join('');
    $('total-orders').textContent = total;
  }

  function renderBest(rep) {
    $('best-period').textContent = rep.ranges.label;
    var top = rep.best.slice(0, 8);
    $('best-body').innerHTML = top.map(function (i, n) {
      var share = rep.sales ? Math.round((i.sales / rep.sales) * 100) : 0;
      return '<tr><td><span class="rank" aria-hidden="true">' + (n + 1) + '</span>' + esc(i.name) + '</td>' +
        '<td>' + i.units + '</td><td>' + money(i.sales) + '</td>' +
        '<td><span class="item-progress" aria-hidden="true"><b style="width:' + share + '%"></b></span>' + share + '%</td></tr>';
    }).join('');
    $('best-empty').hidden = top.length > 0;
    document.querySelector('.best-table').hidden = !top.length;
  }

  function render() {
    var rep = buildReport(state.period);
    state.report = rep;
    renderSummary(rep);
    renderChart(rep);
    renderBreakdown(rep);
    renderBest(rep);
    $('export-report').disabled = false;
    $('last-updated').textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    $('report-status').textContent = rep.ranges.label + ': ' + money(rep.sales) + ' in sales from ' + plural(rep.completed.length, 'completed order', 'completed orders') + '.';
  }

  /* ---------- Period switch ---------- */

  var tabs = Array.prototype.slice.call(document.querySelectorAll('.period-tab'));
  tabs.forEach(function (tab, i) {
    tab.addEventListener('click', function () { selectPeriod(tab); });
    tab.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      var next = tabs[(i + 1) % tabs.length];
      selectPeriod(next);
      next.focus();
    });
  });
  function selectPeriod(tab) {
    tabs.forEach(function (t) { var on = t === tab; t.setAttribute('aria-checked', String(on)); t.tabIndex = on ? 0 : -1; });
    state.period = tab.dataset.period;
    hideTip();
    if (state.loaded) render();
  }
  tabs[1].tabIndex = -1;

  /* ---------- CSV export ---------- */

  function csvCell(v) {
    var s = String(v == null ? '' : v);
    if (typeof v === 'string' && /^[\s]*[=+\-@]/.test(s)) s = "'" + s;
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  $('export-report').addEventListener('click', function () {
    var rep = state.report;
    if (!rep) return;
    var rows = [
      ['Quickie sales report'],
      ['Stall', state.stallName],
      ['Period', rep.ranges.label + ' (' + rep.ranges.from.toLocaleString() + ' to ' + rep.ranges.to.toLocaleString() + ')'],
      ['Total sales (PHP)', rep.sales.toFixed(2)],
      ['Completed orders', rep.completed.length],
      ['Average order (PHP)', rep.completed.length ? (rep.sales / rep.completed.length).toFixed(2) : '0.00'],
      ['Items sold', rep.unitsSold],
      ['Cancelled orders', rep.cancelled],
      ['Voided orders', rep.voided],
      [],
      ['Best-selling items'],
      ['Item', 'Units sold', 'Sales (PHP)', 'Share of sales (%)']
    ].concat(rep.best.map(function (i) {
      return [i.name, i.units, i.sales.toFixed(2), rep.sales ? Math.round((i.sales / rep.sales) * 100) : 0];
    })).concat([[], ['Orders in this period'], ['Order', 'Placed', 'Status', 'Payment', 'Total (PHP)']])
      .concat(rep.placed.map(function (o) {
        return [o.number, new Date(o.createdAt).toLocaleString(), o.status, o.paymentStatus, o.total.toFixed(2)];
      }));
    var csv = '﻿' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n'); // BOM so Excel reads ₱ and names correctly
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    var slug = state.stallName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'stall';
    a.href = URL.createObjectURL(blob);
    a.download = 'quickie-' + slug + '-' + (rep.period === 'daily' ? 'today' : 'last-7-days') + '-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    ui.toast('Report downloaded as ' + a.download + '.', 'success');
  });

  /* ---------- Load ---------- */

  function load() {
    var since = new Date(startOfManilaDay(new Date()) - 13 * DAY).toISOString(); // this week and the week before
    return store.listOrdersSince(since).then(function (orders) {
      state.orders = orders;
      state.loaded = true;
      render();
    }).catch(function (error) {
      ui.toast(error.message || 'Sales data could not be loaded.', 'error');
    });
  }

  ui.ready.then(function (ctx) { state.stallName = ctx.stall.name; });
  load();
  document.addEventListener('visibilitychange', function () { if (!document.hidden) load(); });
})();
