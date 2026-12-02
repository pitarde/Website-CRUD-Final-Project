/* Module 8, Administrator dashboard: today's numbers, 7-day order activity, things needing attention. */
(function () {
  'use strict';

  var ui = window.QuickieAdmin;
  if (!ui) return;
  var store = window.QuickieAdminStore;
  var money = ui.money;
  var esc = ui.esc;
  var $ = function (id) { return document.getElementById(id); };
  var DAY = 86400000;
  var MANILA_TZ = 'Asia/Manila';
  var manilaDate = new Intl.DateTimeFormat(undefined, { timeZone: MANILA_TZ, weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  var manilaShort = new Intl.DateTimeFormat(undefined, { timeZone: MANILA_TZ, weekday: 'short' });
  var manilaLong = new Intl.DateTimeFormat(undefined, { timeZone: MANILA_TZ, weekday: 'long', month: 'short', day: 'numeric' });

  function manilaParts(d) { var out = {}; new Intl.DateTimeFormat('en-CA', { timeZone: MANILA_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(d)).forEach(function (p) { out[p.type] = p.value; }); return out; }
  function startOfManilaDay(d) { var p = manilaParts(d); return new Date(Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day)) - 8 * 60 * 60 * 1000); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function change(now, before, label) {
    if (!before) return { text: 'Nothing ' + label + ' to compare', cls: '' };
    var pct = ((now - before) / before) * 100;
    return { text: (pct >= 0 ? '↑ ' : '↓ ') + Math.abs(pct).toFixed(1) + '% vs. ' + label, cls: pct >= 0 ? 'is-up' : 'is-down' };
  }

  var hour = new Date().getHours();
  $('greeting').textContent = (hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening') + ', ' + ui.session.fullName.split(' ')[0];
  $('date-label').textContent = manilaDate.format(new Date());

  var today = startOfManilaDay(new Date());
  var since = new Date(today - 7 * DAY).toISOString();

  Promise.all([store.listAllOrdersSince(since), store.listAccounts(), store.listStalls(), store.getSettings()]).then(function (r) {
    var orders = r[0], accounts = r[1], stalls = r[2], settings = r[3];
    var now = Date.now();
    var elapsed = now - today.getTime();
    var yStart = today.getTime() - DAY, yEnd = yStart + elapsed;
    function t(iso) { return new Date(iso).getTime(); }

    // Orders and sales today vs. the same time yesterday
    var ordersToday = orders.filter(function (o) { return t(o.createdAt) >= today.getTime(); });
    var ordersYest = orders.filter(function (o) { var x = t(o.createdAt); return x >= yStart && x < yEnd; });
    var salesToday = orders.filter(function (o) { return o.status === 'completed' && o.completedAt && t(o.completedAt) >= today.getTime(); })
      .reduce(function (s, o) { return s + o.total; }, 0);
    var salesYest = orders.filter(function (o) { return o.status === 'completed' && o.completedAt && t(o.completedAt) >= yStart && t(o.completedAt) < yEnd; })
      .reduce(function (s, o) { return s + o.total; }, 0);

    $('m-orders').textContent = ordersToday.length;
    var c1 = change(ordersToday.length, ordersYest.length, 'same time yesterday');
    $('m-orders-note').textContent = c1.text; $('m-orders-note').className = c1.cls;
    $('m-sales').textContent = money(salesToday);
    var c2 = change(salesToday, salesYest, 'same time yesterday');
    $('m-sales-note').textContent = c2.text; $('m-sales-note').className = c2.cls;

    var buyers = accounts.filter(function (a) { return a.role === 'buyer' && a.isActive; });
    var newBuyers = accounts.filter(function (a) { return a.role === 'buyer' && t(a.createdAt) >= now - 7 * DAY; }).length;
    $('m-buyers').textContent = buyers.length;
    $('m-buyers-note').textContent = newBuyers ? plural(newBuyers, 'new buyer', 'new buyers') + ' this week' : 'No new buyers this week';

    var activeStalls = stalls.filter(function (s) { return s.isActive !== false; });
    var open = activeStalls.filter(function (s) { return s.isOpen; }).length;
    $('m-stalls').innerHTML = open + ' <em>of ' + activeStalls.length + '</em>';
    $('m-stalls-note').textContent = activeStalls.length - open ? (activeStalls.length - open) + ' closed right now' : 'All stalls are open';

    // 7-day activity
    var buckets = [];
    for (var d = 6; d >= 0; d--) {
      var dayStart = today.getTime() - d * DAY;
      var dayOrders = orders.filter(function (o) { var x = t(o.createdAt); return x >= dayStart && x < dayStart + DAY; });
      var date = new Date(dayStart);
      buckets.push({
        label: manilaShort.format(date),
        long: manilaLong.format(date),
        value: dayOrders.length,
        detail: plural(dayOrders.filter(function (o) { return o.status === 'completed'; }).length, 'completed', 'completed')
      });
    }
    window.QuickieBarChart.render({
      chart: $('activity-chart'), axis: $('chart-axis'), tip: $('chart-tip'), buckets: buckets, name: 'Order activity',
      format: function (v) { return plural(v, 'order', 'orders'); }, short: function (v) { return String(Math.round(v)); }
    });

    // Needs attention
    var items = [];
    var inactive = accounts.filter(function (a) { return !a.isActive; }).length;
    if (inactive) items.push({ icon: '!', cls: 'amber', title: plural(inactive, 'inactive account', 'inactive accounts'), text: 'They can’t sign in. Reactivate or leave as is.', href: 'accounts.html?status=inactive', action: 'Review' });
    var voided = orders.filter(function (o) { return o.status === 'void' && o.voidedAt && t(o.voidedAt) >= now - 7 * DAY; }).length;
    if (voided) items.push({ icon: '◫', cls: 'coral', title: plural(voided, 'order', 'orders') + ' voided this week', text: 'Not claimed within the grace period.', href: 'analytics.html', action: 'View' });
    var noSetup = stalls.filter(function (s) { return s.isActive !== false && !s.isOpen && !s.prepMin; }).length;
    if (noSetup) items.push({ icon: '▣', cls: 'amber', title: plural(noSetup, 'stall hasn’t', 'stalls haven’t') + ' finished setup', text: 'Closed with no preparation time set yet.', href: 'accounts.html?role=stall', action: 'View' });
    items.push({ icon: '⏱', cls: 'blue', title: 'Grace period is ' + settings.gracePeriodMinutes + ' minutes', text: 'Time buyers have to claim a Ready order.', href: 'settings.html', action: 'Change' });

    var warnings = items.length - 1;
    $('attention-count').hidden = !warnings;
    $('attention-count').textContent = warnings;
    $('attention-count').setAttribute('aria-label', plural(warnings, 'item', 'items') + ' need attention');
    $('attention-list').innerHTML = items.map(function (i) {
      return '<li class="attention-item"><span class="attention-icon ' + i.cls + '" aria-hidden="true">' + i.icon + '</span>' +
        '<div><strong>' + esc(i.title) + '</strong><small>' + esc(i.text) + '</small></div>' +
        '<a class="outline-button small" href="' + i.href + '" aria-label="' + esc(i.action + ': ' + i.title) + '">' + i.action + '</a></li>';
    }).join('');
  }).catch(function (e) {
    ui.toast(e.message || 'The dashboard could not be loaded.', 'error');
  });
})();
