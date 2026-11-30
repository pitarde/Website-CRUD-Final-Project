/* Module 5, Order Management (Stall Client): order queue, status changes, claim with QR or claim code. */
(function () {
  'use strict';

  var ui = window.QuickieStall;
  if (!ui || !ui.esc) return; // redirecting to sign-in
  var store = window.QuickieStallOrders;
  var esc = ui.esc;
  var money = ui.money;
  var $ = function (id) { return document.getElementById(id); };

  var STATUS = {
    ongoing: { label: 'New', cls: 'is-new' },
    preparing: { label: 'Preparing', cls: 'is-preparing' },
    ready: { label: 'Ready for Pickup', cls: 'is-ready' },
    completed: { label: 'Completed', cls: 'is-completed' },
    cancelled: { label: 'Cancelled', cls: 'is-void' },
    void: { label: 'Order Void', cls: 'is-void' }
  };
  var VIEWS = {
    active: { match: ['ongoing', 'preparing'], empty: ['No orders need action', 'New orders from buyers appear here.'] },
    ready: { match: ['ready'], empty: ['Nothing is waiting for pickup', 'Orders you mark ready appear here until the buyer claims them.'] },
    completed: { match: ['completed'], empty: ['No completed orders yet', 'Orders appear here after the buyer claims them.'] },
    closed: { match: ['void', 'cancelled'], empty: ['No voided or cancelled orders', 'Orders not claimed in time, or cancelled by the buyer, appear here.'] }
  };

  var state = { orders: [], view: 'active', query: '', loaded: false, knownIds: {} };

  function time(iso) { return iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''; }
  function isToday(iso) { return iso && new Date(iso).toDateString() === new Date().toDateString(); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function itemsText(o) { return o.items.map(function (i) { return i.name + ' × ' + i.quantity; }).join(' · '); }
  function findOrder(id) { return state.orders.filter(function (o) { return o.id === id; })[0]; }

  function paymentBadge(o) {
    if (o.paymentStatus === 'paid_online') return '<span class="pay-badge is-paid">Paid Online</span>';
    if (o.paymentStatus === 'paid_cash') return '<span class="pay-badge is-paid">Paid Cash</span>';
    return '<span class="pay-badge is-unpaid">Unpaid · Cash</span>';
  }

  function countdownText(ms) {
    if (ms <= 0) return 'Voiding now…';
    var m = Math.floor(ms / 60000);
    var s = Math.floor((ms % 60000) / 1000);
    return 'Auto-void in ' + m + 'm ' + String(s).padStart(2, '0') + 's';
  }

  /* ---------- Rendering ---------- */

  function matchesQuery(o) {
    var q = state.query.trim().toLowerCase();
    if (!q) return true;
    return (o.buyerName + ' ' + o.number).toLowerCase().indexOf(q) !== -1; // claim codes are secret: the server checks them, not the list
  }

  function visibleOrders() {
    var statuses = VIEWS[state.view].match;
    var list = state.orders.filter(function (o) { return statuses.indexOf(o.status) !== -1 && matchesQuery(o); });
    if (state.view === 'active') list.sort(function (a, b) { return a.createdAt.localeCompare(b.createdAt); }); // oldest first
    if (state.view === 'ready') list.sort(function (a, b) { return String(a.claimDeadline).localeCompare(String(b.claimDeadline)); });
    return list;
  }

  function timingHtml(o) {
    if (o.status === 'ready') {
      return '<strong>Waiting for buyer</strong><small>' + (o.pickupTime ? 'Pickup at ' + time(o.pickupTime) : 'Ready at ' + time(o.readyAt)) + '</small>' +
        '<span class="countdown" data-deadline="' + esc(o.claimDeadline) + '"><i aria-hidden="true"></i><span></span></span>';
    }
    if (o.status === 'ongoing' || o.status === 'preparing') {
      var mins = Math.max(0, Math.round((Date.now() - new Date(o.createdAt).getTime()) / 60000));
      return '<strong>' + (o.pickupTime ? 'Pickup at ' + time(o.pickupTime) : 'As soon as ready') + '</strong><small>Waiting ' + plural(mins, 'min', 'mins') + '</small>';
    }
    if (o.status === 'completed') return '<strong>Claimed</strong><small>' + time(o.completedAt) + '</small>';
    return '<strong>' + (o.status === 'void' ? 'Voided' : 'Cancelled') + '</strong><small>' + time(o.voidedAt || o.createdAt) + '</small>';
  }

  function actionHtml(o) {
    var id = esc(o.id);
    if (o.status === 'ongoing') return '<button class="primary-button row-button" type="button" data-act="preparing" data-id="' + id + '">Start preparing</button>';
    if (o.status === 'preparing') return '<button class="primary-button row-button" type="button" data-act="ready" data-id="' + id + '">Mark ready</button>';
    if (o.status === 'ready') return '<button class="primary-button row-button" type="button" data-act="claim" data-id="' + id + '">Claim order</button>';
    return '<button class="ghost-button row-button" type="button" data-act="details" data-id="' + id + '">Details</button>';
  }

  function rowHtml(o) {
    var st = STATUS[o.status];
    return '<article class="order-row" aria-label="Order ' + esc(o.number) + ', ' + esc(o.buyerName) + ', ' + st.label + '">' +
      '<div class="order-primary"><strong class="order-id">' + esc(o.number) + '</strong>' +
        '<span class="order-time">Placed ' + (isToday(o.createdAt) ? 'today' : new Date(o.createdAt).toLocaleDateString()) + ' · ' + time(o.createdAt) + '</span>' +
        '<p class="order-items-preview">' + esc(itemsText(o)) + '</p></div>' +
      '<div class="order-buyer"><span class="status-badge ' + st.cls + '">' + st.label + '</span><strong>' + esc(o.buyerName) + '</strong><small>Buyer</small></div>' +
      '<div class="order-payment">' + paymentBadge(o) + '<strong>' + money(o.total) + '</strong>' +
        '<small>' + (o.paymentStatus === 'unpaid' && ['completed', 'void', 'cancelled'].indexOf(o.status) === -1 ? 'Collect cash at claim' : (o.paymentMode === 'online' ? 'Online payment' : 'Cash payment')) + '</small></div>' +
      '<div class="order-timing">' + timingHtml(o) + '</div>' +
      '<div class="row-actions">' + actionHtml(o) + '</div>' +
    '</article>';
  }

  function render() {
    var counts = {};
    Object.keys(VIEWS).forEach(function (v) {
      counts[v] = state.orders.filter(function (o) { return VIEWS[v].match.indexOf(o.status) !== -1; }).length;
      $('count-' + v).textContent = counts[v];
    });

    var completedToday = state.orders.filter(function (o) { return o.status === 'completed' && isToday(o.completedAt); });
    $('stat-action').textContent = counts.active;
    $('stat-ready').textContent = counts.ready;
    $('stat-completed').textContent = completedToday.length;
    $('stat-sales').textContent = money(completedToday.reduce(function (s, o) { return s + o.total; }, 0)) + ' in sales';
    $('stat-voided').textContent = state.orders.filter(function (o) { return o.status === 'void' && isToday(o.voidedAt); }).length;

    var list = visibleOrders();
    var holder = $('order-list');
    holder.setAttribute('aria-busy', 'false');
    holder.innerHTML = list.map(rowHtml).join('');
    $('results-label').textContent = 'Showing ' + plural(list.length, 'order', 'orders');

    var empty = $('empty-state');
    empty.hidden = list.length > 0;
    if (!list.length) {
      var searching = Boolean(state.query.trim());
      $('empty-title').textContent = searching ? 'No orders match “' + state.query.trim() + '”' : VIEWS[state.view].empty[0];
      $('empty-text').textContent = searching ? 'Try a buyer name, an order number like Q-1001, or a claim code.' : VIEWS[state.view].empty[1];
    }
    tickCountdowns();
  }

  function tickCountdowns() {
    var expired = false;
    document.querySelectorAll('[data-deadline]').forEach(function (el) {
      var left = new Date(el.dataset.deadline).getTime() - Date.now();
      el.querySelector('span').textContent = countdownText(left);
      el.classList.toggle('is-urgent', left < 5 * 60000);
      if (left <= 0) expired = true;
    });
    if (expired) load();
  }
  setInterval(tickCountdowns, 1000);

  /* ---------- Loading and live updates ---------- */

  var loading = null;
  function load(manual) {
    if (loading) return loading;
    loading = store.listOrders().then(function (orders) {
      var fresh = orders.filter(function (o) { return !state.knownIds[o.id]; });
      if (state.loaded && fresh.length) {
        fresh.forEach(function (o) { ui.toast('New order ' + o.number + ' from ' + o.buyerName + '.', 'success'); });
      }
      orders.forEach(function (o) { state.knownIds[o.id] = true; });
      state.orders = orders;
      state.loaded = true;
      $('updated-at').textContent = 'Updated ' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
      render();
      if (manual) ui.toast('Order queue refreshed.');
      return orders;
    }).catch(function (error) {
      $('order-list').setAttribute('aria-busy', 'false');
      ui.toast(error.message || 'Orders could not be loaded.', 'error');
    }).then(function (r) { loading = null; return r; });
    return loading;
  }

  $('refresh').addEventListener('click', function () { load(true); });
  setInterval(function () { if (!document.hidden) load(); }, 15000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) load(); });

  /* ---------- Tabs, search, stats ---------- */

  var tabs = Array.prototype.slice.call(document.querySelectorAll('.tab'));
  function selectTab(view, focus) {
    tabs.forEach(function (t) {
      var on = t.dataset.view === view;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      if (on) { $('order-panel').setAttribute('aria-labelledby', t.id); if (focus) t.focus(); }
    });
    state.view = view;
    render();
  }
  tabs.forEach(function (tab, i) {
    tab.addEventListener('click', function () { selectTab(tab.dataset.view); });
    tab.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      selectTab(tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length].dataset.view, true);
    });
  });
  document.querySelectorAll('[data-jump]').forEach(function (b) {
    b.addEventListener('click', function () { selectTab(b.dataset.jump); $('queue-title').scrollIntoView({ block: 'start' }); });
  });
  $('order-search').addEventListener('input', function (e) { state.query = e.target.value; render(); });

  /* ---------- Row actions ---------- */

  $('order-list').addEventListener('click', function (event) {
    var btn = event.target.closest('[data-act]');
    if (!btn) return;
    var order = findOrder(btn.dataset.id);
    if (!order) return;
    var act = btn.dataset.act;
    if (act === 'claim') { openClaim(order); return; }
    if (act === 'details') { openDetails(order); return; }

    btn.disabled = true;
    btn.textContent = act === 'preparing' ? 'Starting…' : 'Marking ready…';
    store.setStatus(order.id, act).then(function (updated) {
      ui.toast(act === 'preparing'
        ? updated.number + ' is now Preparing.'
        : updated.number + ' is ready. The buyer has until ' + time(updated.claimDeadline) + ' to claim it.', 'success');
      return load();
    }).catch(function (error) {
      ui.toast(error.message || 'The order could not be updated.', 'error');
      return load();
    });
  });

  /* ---------- Details ---------- */

  var details = $('details-dialog');
  details.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', function () { details.close(); }); });
  function openDetails(o) {
    $('details-title').textContent = o.number + ' · ' + o.buyerName;
    var rows = [
      ['Status', STATUS[o.status].label],
      ['Payment', o.paymentStatus === 'paid_online' ? 'Paid Online' : o.paymentStatus === 'paid_cash' ? 'Paid Cash' : 'Unpaid (cash)'],
      ['Placed', new Date(o.createdAt).toLocaleString()],
      ['Pickup time', o.pickupTime ? time(o.pickupTime) : 'As soon as ready']
    ];
    if (o.readyAt) rows.push(['Ready', time(o.readyAt)]);
    if (o.completedAt) rows.push(['Claimed', time(o.completedAt)]);
    if (o.voidedAt) rows.push([o.status === 'void' ? 'Voided' : 'Cancelled', time(o.voidedAt)]);
    $('details-body').innerHTML =
      '<ul class="detail-items">' + o.items.map(function (i) {
        return '<li><span>' + esc(i.name) + ' <b>× ' + i.quantity + '</b></span><strong>' + money(i.unitPrice * i.quantity) + '</strong></li>';
      }).join('') + '<li class="total"><span>Total</span><strong>' + money(o.total) + '</strong></li></ul>' +
      '<dl class="detail-meta">' + rows.map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl>';
    details.showModal();
  }

  /* ---------- Claim ---------- */

  var claim = $('claim-dialog');
  var claimState = { order: null, verified: false, cashOk: false, proof: '', scanner: null };
  var lookupSeq = 0; // a newer scan, a new order or closing the dialog makes older lookups stale
  var completeBtn = $('complete-button');
  var scanStatus = $('scan-status');

  function setScanStatus(kind, text) {
    scanStatus.className = 'scan-status' + (kind ? ' is-' + kind : '');
    scanStatus.textContent = text || '';
    // On small phones the result can sit under the pinned buttons: bring it into view.
    if (kind && scanStatus.scrollIntoView) scanStatus.scrollIntoView({ block: 'nearest' });
  }

  function stopCamera() {
    if (claimState.scanner) { claimState.scanner.stop(); claimState.scanner = null; }
    $('scanner-frame').classList.remove('is-live');
    $('camera-start').hidden = false;
  }

  function syncComplete() {
    completeBtn.disabled = !(claimState.order && claimState.verified && claimState.cashOk);
  }

  function paintClaimOrder(keepCash) {
    var o = claimState.order;
    var hasOrder = Boolean(o);
    $('claim-order').hidden = !hasOrder;
    $('pay-step').hidden = !hasOrder;
    $('claim-eyebrow').textContent = hasOrder ? 'CLAIM ORDER ' + o.number : 'CLAIM ORDER';
    $('claim-title').textContent = hasOrder ? o.buyerName + ' is here' : 'Scan buyer QR code';
    $('claim-subtitle').textContent = hasOrder
      ? 'Check the payment, then confirm with the buyer’s QR code or claim code.'
      : 'Scan the QR code on the buyer’s phone to find their order.';
    $('verify-heading').innerHTML = hasOrder
      ? '<span class="step-no" aria-hidden="true">2</span> Confirm it’s ' + esc(o.buyerName) + '’s order'
      : 'Find the order';
    if (!hasOrder) return;

    $('claim-order').innerHTML = '<p class="claim-items">' + esc(itemsText(o)) + '</p><p class="claim-total">Total <strong>' + money(o.total) + '</strong></p>';
    if (o.paymentStatus !== 'unpaid') {
      claimState.cashOk = true;
      $('pay-box').innerHTML = '<p class="pay-ok">✓ ' + (o.paymentStatus === 'paid_online' ? 'Paid online' : 'Paid in cash') + '. Nothing to collect.</p>';
    } else {
      claimState.cashOk = Boolean(keepCash); // kept only when the same unpaid order is refreshed
      $('pay-box').innerHTML = '<p class="pay-collect">Collect <strong>' + money(o.total) + '</strong> in cash.</p>' +
        '<label class="check-line"><input type="checkbox" id="cash-received"' + (claimState.cashOk ? ' checked' : '') + '><span class="box" aria-hidden="true"></span>I received ' + money(o.total) + ' in cash</label>';
      $('cash-received').addEventListener('change', function (e) { claimState.cashOk = e.target.checked; syncComplete(); });
    }
  }

  function openClaim(order) {
    lookupSeq++;
    claimState = { order: order || null, verified: false, cashOk: false, proof: '', scanner: null };
    $('claim-error').textContent = '';
    $('claim-code').value = '';
    setScanStatus('', order ? 'Turn on the camera, or type the claim code.' : 'Turn on the camera to scan.');
    paintClaimOrder();
    syncComplete();
    claim.showModal();
    (order ? claim.querySelector('#cash-received') || $('camera-start') : $('camera-start')).focus();
  }

  $('scan-any').addEventListener('click', function () { openClaim(null); });
  claim.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', function () { claim.close(); }); });
  claim.addEventListener('close', function () { lookupSeq++; stopCamera(); claimState.proof = ''; });

  // A scanned QR text or typed code arrives here. The server always checks it (find-order-by-token);
  // nothing is matched in the browser, and Complete stays off until the server has found the order.
  function handleProof(text) {
    var selected = claimState.order;
    var seq = ++lookupSeq;
    claimState.verified = false;
    claimState.proof = '';
    syncComplete();
    setScanStatus('', 'Checking the code…');
    store.findByToken(text).then(function (match) {
      if (seq !== lookupSeq) return; // a newer scan started or the dialog closed
      if (!match) {
        setScanStatus('bad', 'This code isn’t for any order at your stall. Ask the buyer to open the right order.');
        return;
      }
      if (selected && match.id !== selected.id) {
        setScanStatus('bad', 'This QR is for ' + match.number + ' (' + match.buyerName + '), not ' + selected.number + '.');
        return;
      }
      if (match.status !== 'ready') {
        var why = { ongoing: 'is new. Start preparing it first.', preparing: 'is still preparing. Mark it ready first.', completed: 'was already claimed.', void: 'was voided after its claim deadline.', cancelled: 'was cancelled by the buyer.' };
        setScanStatus('bad', match.number + ' ' + (why[match.status] || 'can’t be claimed right now.'));
        return;
      }
      stopCamera();
      // Use the server's copy: its status and payment may have changed since the list loaded.
      var sameUnpaid = selected && selected.id === match.id && selected.paymentStatus === 'unpaid' && match.paymentStatus === 'unpaid';
      claimState.order = match;
      claimState.verified = true;
      claimState.proof = text;
      paintClaimOrder(sameUnpaid && claimState.cashOk);
      setScanStatus('ok', selected ? '✓ Verified: this is ' + match.buyerName + '’s order ' + match.number + '.' : '✓ Found and verified ' + match.number + ' for ' + match.buyerName + '.');
      syncComplete();
      (completeBtn.disabled ? (claim.querySelector('#cash-received') || completeBtn) : completeBtn).focus();
    }).catch(function (error) {
      if (seq !== lookupSeq) return;
      setScanStatus('bad', error.message || 'The code couldn’t be checked. Try again.');
    });
  }

  $('camera-start').addEventListener('click', function () {
    $('camera-start').hidden = true;
    $('scanner-frame').classList.add('is-live');
    setScanStatus('', 'Starting camera… Hold the buyer’s QR code inside the frame.');
    claimState.scanner = window.QuickieScanner.start($('scanner-video'), function (text) {
      handleProof(text);
    }, function (message) {
      stopCamera();
      setScanStatus('bad', message);
      $('claim-code').focus();
    });
  });

  $('claim-code').addEventListener('input', function () {
    if (!claimState.verified) return;
    lookupSeq++;
    claimState.verified = false;
    claimState.proof = '';
    setScanStatus('', 'Press Check to verify the new code.');
    syncComplete();
  });

  $('code-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var value = $('claim-code').value.trim();
    if (!value) { setScanStatus('bad', 'Type the 6-character claim code shown under the buyer’s QR.'); $('claim-code').focus(); return; }
    handleProof(value);
  });

  completeBtn.addEventListener('click', function () {
    var o = claimState.order;
    if (!o || completeBtn.disabled) return;
    $('claim-error').textContent = '';
    completeBtn.disabled = true;
    completeBtn.textContent = 'Completing…';
    store.complete(o.id, { token: claimState.proof, cashReceived: claimState.cashOk && o.paymentStatus === 'unpaid' }).then(function () {
      claim.close();
      ui.toast(o.number + ' completed. Give ' + o.buyerName + ' their order.', 'success');
      return load();
    }).catch(function (error) {
      return load().then(function () {
        var now = findOrder(o.id);
        if (error.code === 'uncertain' && now && now.status === 'completed') { // it went through; the answer was lost
          claim.close();
          ui.toast(o.number + ' completed. Give ' + o.buyerName + ' their order.', 'success');
          return;
        }
        $('claim-error').textContent = error.message || 'The order could not be completed. Try again.';
        syncComplete();
      });
    }).then(function () { completeBtn.textContent = 'Complete order'; });
  });

  /* ---------- Start ---------- */

  load();
})();
