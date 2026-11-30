/* Module 6, Order Tracking and History (Buyer): live status, QR to claim, cancel while Ongoing, history. */
(function () {
  'use strict';

  var ui = window.QuickieBuyer;
  if (!ui) return; // redirecting to sign-in
  var store = window.QuickieBuyerStore;
  var catalog = window.QuickieCatalog;
  var esc = ui.esc;
  var money = ui.money;
  var $ = function (id) { return document.getElementById(id); };

  var ACTIVE = ['ongoing', 'preparing', 'ready'];
  var STEP = { ongoing: 0, preparing: 1, ready: 2, completed: 3 };
  var LABEL = { ongoing: 'Ongoing', preparing: 'Preparing', ready: 'Ready for Pickup', completed: 'Completed', cancelled: 'Cancelled', void: 'Order Void' };
  var BADGE = { ongoing: 'is-ongoing', preparing: 'is-ongoing', ready: 'is-ready', completed: 'is-complete', cancelled: 'is-cancelled', void: 'is-cancelled' };

  var state = { orders: [], lastStatus: {}, loaded: false, query: '', drawnQr: {}, historyPages: 1, hasMore: false };

  function time(iso) { return iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''; }
  function dateTime(iso) {
    var d = new Date(iso);
    var today = d.toDateString() === new Date().toDateString();
    return (today ? 'Today' : d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })) + ' · ' + time(iso);
  }
  function itemsText(o) { return o.items.map(function (i) { return i.name + ' × ' + i.quantity; }).join(' · '); }
  var claimCode = window.QuickieQR.claimCode;
  function findOrder(id) { return state.orders.filter(function (o) { return o.id === id; })[0]; }

  function headline(o) {
    if (o.status === 'ongoing') return 'Sent to ' + o.stallName + '. Waiting for the stall to start.';
    if (o.status === 'preparing') return 'Your order is being prepared';
    return 'Ready! Pick it up at ' + o.stallName;
  }

  function paymentText(o) {
    if (o.paymentStatus === 'paid_online') return '<strong class="ok-text">Paid online</strong>';
    if (o.paymentStatus === 'paid_cash') return '<strong class="ok-text">Paid in cash</strong>';
    return '<strong class="cash-text">Cash upon claiming · bring ' + money(o.total) + '</strong>';
  }

  /* ---------- Active orders ---------- */

  function progressHtml(o) {
    var at = STEP[o.status];
    var steps = ['Placed', 'Preparing', 'Ready', 'Completed'];
    var pct = (at / 3) * 100;
    return '<ol class="progress-track" aria-label="Order progress: ' + LABEL[o.status] + '">' +
      '<li class="progress-line" aria-hidden="true"><span style="width:' + pct + '%"></span></li>' +
      steps.map(function (name, i) {
        // "Placed" is always done; earlier steps are done; the current step (after Placed) is highlighted.
        var cls = (i < at || i === 0) ? 'is-complete' : i === at ? 'is-active' : '';
        var current = i === at ? ' aria-current="step"' : '';
        return '<li class="progress-step ' + cls + '"' + current + '><span aria-hidden="true">' + (cls === 'is-complete' ? '✓' : i + 1) + '</span><small>' + name + '</small></li>';
      }).join('') + '</ol>';
  }

  function etaRow(o) {
    if (o.status === 'ready') {
      return '<div class="detail-row"><span>Claim before</span><strong>' + time(o.claimDeadline) + '</strong></div>';
    }
    var prep = catalog.prepLabel(o.prepMin, o.prepMax);
    return '<div class="detail-row"><span>' + (o.pickupTime ? 'Pickup time' : 'Usually ready in') + '</span><strong>' +
      (o.pickupTime ? time(o.pickupTime) : (prep || 'A few minutes')) + '</strong></div>';
  }

  function cardHtml(o) {
    var canCancel = o.status === 'ongoing';
    var canSwitchPay = o.status === 'ongoing' && o.paymentStatus === 'unpaid';
    return '<article class="tracking-card' + (o.status === 'ready' ? ' is-ready' : '') + '" aria-labelledby="t-' + esc(o.id) + '">' +
      '<div class="tracking-head"><div>' +
        '<p class="eyebrow">ORDER ' + esc(o.number) + '</p>' +
        '<h2 id="t-' + esc(o.id) + '">' + esc(headline(o)) + '</h2>' +
        '<p class="tracking-subtitle">' + esc(o.stallName) + ' · Placed ' + time(o.createdAt) + '</p>' +
      '</div><span class="status-badge ' + BADGE[o.status] + '">' + LABEL[o.status] + '</span></div>' +
      // Ready orders lead with what to do now, before the progress steps.
      (o.status === 'ready' ? '<div class="ready-callout"><p><strong>Show the QR code at ' + esc(o.stallName) + '.</strong> <span data-countdown="' + esc(o.claimDeadline) + '"></span></p>' +
        '<a class="show-qr" href="#qr-' + esc(o.id) + '">Show QR code</a></div>' : '') +
      progressHtml(o) +
      '<div class="tracking-body">' +
        '<div class="order-detail">' +
          '<div class="detail-row"><span>Items</span><strong>' + esc(itemsText(o)) + '</strong></div>' +
          '<div class="detail-row"><span>Total</span><strong>' + money(o.total) + '</strong></div>' +
          '<div class="detail-row"><span>Payment</span>' + paymentText(o) + '</div>' +
          etaRow(o) +
          '<div class="card-actions">' +
            (canSwitchPay ? '<a class="text-link" href="payment.html?orders=' + encodeURIComponent(o.id) + '">Pay online instead</a>' : '') +
            (canCancel ? '<button class="cancel-link" type="button" data-cancel="' + esc(o.id) + '">Cancel order</button>' : '') +
          '</div>' +
        '</div>' +
        '<div class="claim-card" id="qr-' + esc(o.id) + '" tabindex="-1">' +
          '<div class="claim-header"><span class="claim-icon" aria-hidden="true">▦</span><span><strong>Claim with this QR code</strong><small>Show it to the stall client</small></span></div>' +
          '<div class="qr-box" data-qr="' + esc(o.id) + '"></div>' +
          '<p class="claim-line">Order <strong>' + esc(o.number) + '</strong> · Claim code <strong class="mono">' + esc(claimCode(o.qrToken)) + '</strong></p>' +
        '</div>' +
      '</div>' +
    '</article>';
  }

  function renderActive() {
    var active = state.orders.filter(function (o) { return ACTIVE.indexOf(o.status) !== -1; })
      .sort(function (a, b) { return STEP[b.status] - STEP[a.status] || a.createdAt.localeCompare(b.createdAt); }); // ready first
    var list = $('active-list');
    list.setAttribute('aria-busy', 'false');
    list.innerHTML = active.map(cardHtml).join('');
    $('active-empty').hidden = active.length > 0;
    $('active-note').hidden = !active.some(function (o) { return o.status === 'ongoing'; });
    state.drawnQr = {};
    active.forEach(function (o) {
      var box = list.querySelector('[data-qr="' + o.id + '"]');
      if (box) window.QuickieQR.render(box, o);
    });
    tick();
  }

  function tick() {
    document.querySelectorAll('[data-countdown]').forEach(function (el) {
      var left = new Date(el.dataset.countdown).getTime() - Date.now();
      if (left <= 0) { el.textContent = 'The claim time is over.'; return; }
      var m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
      el.textContent = 'You have ' + m + 'm ' + String(s).padStart(2, '0') + 's left to claim it.';
      el.closest('.ready-callout').classList.toggle('is-urgent', left < 5 * 60000);
    });
  }
  setInterval(tick, 1000);

  /* ---------- History ---------- */

  function renderHistory() {
    var q = state.query.trim().toLowerCase();
    var past = state.orders.filter(function (o) { return ACTIVE.indexOf(o.status) === -1; });
    var shown = past.filter(function (o) { return !q || (o.number + ' ' + o.stallName + ' ' + itemsText(o)).toLowerCase().indexOf(q) !== -1; });
    $('history-list').innerHTML = shown.map(function (o) {
      return '<article class="history-row" aria-label="' + esc(o.number + ', ' + o.stallName + ', ' + LABEL[o.status]) + '">' +
        '<div><strong>' + esc(o.number) + ' · ' + esc(o.stallName) + '</strong><small>' + dateTime(o.createdAt) + '</small></div>' +
        '<div><strong class="history-items">' + esc(itemsText(o)) + '</strong><small>' + (o.paymentStatus === 'paid_online' ? 'Paid online' : o.paymentStatus === 'paid_cash' ? 'Paid in cash' : 'Not paid') + '</small></div>' +
        '<span class="history-total">' + money(o.total) + '</span>' +
        '<span class="status-badge ' + BADGE[o.status] + '">' + LABEL[o.status] + '</span>' +
        '<button class="history-action" type="button" data-view="' + esc(o.id) + '" aria-label="View details of ' + esc(o.number) + '">View</button>' +
      '</article>';
    }).join('');
    $('history-status').textContent = shown.length + (shown.length === 1 ? ' order' : ' orders') + ' shown';
    $('load-more').hidden = !state.hasMore;
    var empty = $('history-empty');
    empty.hidden = shown.length > 0;
    if (!shown.length) {
      $('history-empty-title').textContent = q ? 'No orders match “' + state.query.trim() + '”' : 'No past orders yet';
      $('history-empty-text').textContent = q ? 'Try a stall name, a food, or an order number like Q-1001.' : 'Orders appear here after you claim them, or if they are cancelled or voided.';
    }
  }

  $('history-search').addEventListener('input', function (e) { state.query = e.target.value; renderHistory(); });

  // History comes 100 past orders at a time (list-my-orders); search only looks through what is loaded.
  $('load-more').addEventListener('click', function () {
    var btn = $('load-more');
    btn.disabled = true;
    btn.textContent = 'Loading older orders…';
    state.historyPages++;
    load().then(function () {
      btn.disabled = false;
      btn.textContent = 'Load older orders';
    });
  });

  /* ---------- Loading and live updates ---------- */

  function announceChanges(orders) {
    if (!state.loaded) return;
    orders.forEach(function (o) {
      var before = state.lastStatus[o.id];
      if (!before || before === o.status) return;
      var msg = {
        preparing: o.number + ' is being prepared at ' + o.stallName + '.',
        ready: o.number + ' is ready! Go to ' + o.stallName + ' and show your QR code.',
        completed: o.number + ' was claimed. Enjoy your food!',
        void: o.number + ' was voided because it wasn’t claimed in time.'
      }[o.status];
      if (msg) ui.toast(msg, o.status === 'void' ? 'error' : 'success');
      // Phones only allow vibration after the buyer has tapped the page.
      var tapped = navigator.userActivation ? navigator.userActivation.hasBeenActive : false;
      if (o.status === 'ready' && tapped && navigator.vibrate) navigator.vibrate([120, 60, 120]);
    });
  }

  var loading = null;
  function load(manual) {
    if (loading) return loading;
    loading = store.listMyOrders(state.historyPages).then(function (orders) {
      state.hasMore = Boolean(orders.hasMoreHistory);
      announceChanges(orders);
      var changed = !state.loaded || orders.length !== state.orders.length ||
        orders.some(function (o) { return state.lastStatus[o.id] !== o.status || (findOrder(o.id) || {}).paymentStatus !== o.paymentStatus; });
      state.orders = orders;
      state.lastStatus = {};
      orders.forEach(function (o) { state.lastStatus[o.id] = o.status; });
      state.loaded = true;
      var active = orders.filter(function (o) { return ACTIVE.indexOf(o.status) !== -1; }).length;
      $('count-active').textContent = active;
      $('count-history').textContent = orders.length - active;
      $('updated-at').textContent = 'Last updated ' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
      if (changed) { renderActive(); renderHistory(); } // keep QR codes steady when nothing changed
      else $('load-more').hidden = !state.hasMore;
      if (manual) ui.toast('Order status refreshed.');
    }).catch(function (error) {
      $('active-list').setAttribute('aria-busy', 'false');
      ui.toast(error.message || 'Your orders could not be loaded.', 'error');
    }).then(function () { loading = null; });
    return loading;
  }

  $('refresh').addEventListener('click', function () { load(true); });
  setInterval(function () { if (!document.hidden) load(); }, 10000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) load(); });

  /* ---------- Tabs ---------- */

  var tabs = Array.prototype.slice.call(document.querySelectorAll('.order-tabs .tab'));
  function selectTab(view, focus) {
    tabs.forEach(function (t) {
      var on = t.dataset.view === view;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      if (on && focus) t.focus();
    });
    $('active-view').hidden = view !== 'active';
    $('history-view').hidden = view !== 'history';
  }
  tabs.forEach(function (tab, i) {
    tab.addEventListener('click', function () { selectTab(tab.dataset.view); });
    tab.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      selectTab(tabs[(i + 1) % tabs.length].dataset.view, true);
    });
  });

  /* ---------- Cancel ---------- */

  var cancelDialog = $('cancel-dialog');
  var cancelConfirm = $('cancel-confirm');
  var cancelling = null;
  cancelDialog.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', function () { cancelDialog.close(); }); });

  $('active-list').addEventListener('click', function (event) {
    var btn = event.target.closest('[data-cancel]');
    if (!btn) return;
    var o = findOrder(btn.dataset.cancel);
    if (!o) return;
    cancelling = o;
    $('cancel-title').textContent = 'Cancel ' + o.number + '?';
    $('cancel-text').textContent = 'This releases the food reserved at ' + o.stallName + '. The order stays in your history as Cancelled.' +
      (o.paymentStatus === 'paid_online' ? ' This was a simulated online payment, so there is no refund to process.' : '');
    $('cancel-error').textContent = '';
    cancelConfirm.disabled = false;
    cancelConfirm.textContent = 'Cancel order';
    cancelDialog.showModal();
    cancelDialog.querySelector('.ghost-button').focus();
  });

  cancelConfirm.addEventListener('click', function () {
    if (!cancelling || cancelConfirm.disabled) return; // no double submission while pending
    var target = cancelling;
    cancelConfirm.disabled = true;
    cancelConfirm.textContent = 'Cancelling…';
    $('cancel-error').textContent = '';
    store.cancelOrder(target.id).then(function () {
      cancelDialog.close();
      ui.toast(target.number + ' was cancelled. Its food went back on the menu.', 'success');
      return load();
    }).catch(function (error) {
      return load().then(function () {
        var now = findOrder(target.id);
        if (error.code === 'uncertain' && now && now.status === 'cancelled') { // it went through; the answer was lost
          cancelDialog.close();
          ui.toast(target.number + ' was cancelled. Its food went back on the menu.', 'success');
          return;
        }
        $('cancel-error').textContent = error.message || 'The order could not be cancelled. Try again.';
        cancelConfirm.textContent = 'Cancel order';
        cancelConfirm.disabled = !(now && now.status === 'ongoing'); // only an Ongoing order can still be cancelled
      });
    });
  });

  /* ---------- Details ---------- */

  var details = $('details-dialog');
  details.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', function () { details.close(); }); });
  $('history-list').addEventListener('click', function (event) {
    var btn = event.target.closest('[data-view]');
    if (!btn) return;
    var o = findOrder(btn.dataset.view);
    if (!o) return;
    $('details-eyebrow').textContent = 'ORDER ' + o.number;
    $('details-title').textContent = o.stallName + ' · ' + LABEL[o.status];
    var rows = [['Placed', dateTime(o.createdAt)]];
    if (o.completedAt) rows.push(['Claimed', dateTime(o.completedAt)]);
    if (o.voidedAt) rows.push([o.status === 'void' ? 'Voided' : 'Cancelled', dateTime(o.voidedAt)]);
    rows.push(['Payment', o.paymentStatus === 'paid_online' ? 'Paid online (simulated)' : o.paymentStatus === 'paid_cash' ? 'Paid in cash' : 'Not paid']);
    var note = o.status === 'void' ? 'This order wasn’t claimed before the claim deadline, so it was voided and the food went back on the menu.' :
      o.status === 'cancelled' ? 'You cancelled this order before the stall started preparing it.' : '';
    $('details-body').innerHTML =
      '<ul class="detail-items">' + o.items.map(function (i) {
        return '<li><span>' + esc(i.name) + ' <b>× ' + i.quantity + '</b></span><strong>' + money(i.unitPrice * i.quantity) + '</strong></li>';
      }).join('') + '<li class="total"><span>Total</span><strong>' + money(o.total) + '</strong></li></ul>' +
      '<dl class="detail-meta">' + rows.map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl>' +
      (note ? '<p class="info-note">' + esc(note) + '</p>' : '');
    details.showModal();
  });

  load();
})();
