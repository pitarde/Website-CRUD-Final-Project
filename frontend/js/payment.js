/* Module 4, Payment: choose cash or simulated online payment for the orders just placed, then show each order's QR code. */
(function () {
  'use strict';

  var ui = window.QuickieBuyer;
  if (!ui) return; // redirecting to sign-in
  var store = window.QuickieBuyerStore;
  var esc = ui.esc;
  var money = ui.money;
  var $ = function (id) { return document.getElementById(id); };

  var ids = (new URLSearchParams(location.search).get('orders') || '').split(',').map(decodeURIComponent).filter(Boolean);
  var orders = [];
  var busy = false;

  // Same rule as the stall's scanner: first 6 characters of the QR token, for typing if a camera can't be used.
  var claimCode = window.QuickieQR.claimCode;
  function paidOnline(o) { return o.paymentStatus === 'paid_online'; }

  function total() { return orders.reduce(function (s, o) { return s + o.total; }, 0); }
  function method() { return document.querySelector('input[name="method"]:checked').value; }
  function timeText(iso) { return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }

  function showError(message) {
    $('page-loading').hidden = true;
    $('pay-view').hidden = true;
    $('page-error').hidden = false;
    $('page-error-text').textContent = message;
  }

  /* ---------- Payment step ---------- */

  function renderSummary() {
    var stalls = orders.map(function (o) { return o.stallName; });
    $('pay-eyebrow').textContent = orders.length === 1
      ? (orders[0].stallName + ' · Order ' + orders[0].number).toUpperCase()
      : (orders.length + ' ORDERS · ' + orders.map(function (o) { return o.number; }).join(', '));
    $('method-help').textContent = orders.length === 1 ? 'Select one option for this order.' : 'This choice applies to all ' + orders.length + ' orders.';
    $('cash-text').innerHTML = 'Bring <strong>' + money(total()) + '</strong>' +
      (orders.length > 1 ? ' in total (' + orders.map(function (o) { return money(o.total) + ' at ' + esc(o.stallName); }).join(', ') + ')' : '') +
      ' and show your QR code to the stall client. The order is marked Paid Cash when the stall receives it.';
    $('qr-preview-text').textContent = orders.length === 1 ? 'It’s unique to this order.' : 'You’ll get one for each stall: ' + stalls.join(', ') + '.';

    $('summary-orders').innerHTML = orders.map(function (o) {
      return '<div class="summary-order">' +
        '<div class="stall-row"><span class="stall-avatar" aria-hidden="true">' + esc(o.stallName.charAt(0)) + '</span>' +
          '<span><strong>' + esc(o.stallName) + '</strong><small>Order ' + esc(o.number) + '</small></span></div>' +
        '<div class="order-items">' + o.items.map(function (i) {
          return '<div><span>' + esc(i.name) + ' <b>× ' + i.quantity + '</b></span><strong>' + money(i.unitPrice * i.quantity) + '</strong></div>';
        }).join('') +
        '<div><span>Pickup time</span><strong>' + (o.pickupTime ? timeText(o.pickupTime) : 'As soon as ready') + '</strong></div></div>' +
        '</div>';
    }).join('');
    $('summary-total').textContent = money(total());
  }

  function renderMethod() {
    var m = method();
    $('cash-panel').hidden = m !== 'cash';
    $('online-panel').hidden = m !== 'online';
    $('status-title').textContent = 'Payment status: Unpaid';
    $('status-text').textContent = m === 'cash'
      ? 'Payment is recorded when the stall receives your cash.'
      : 'Payment is recorded after you confirm the simulated payment.';
    $('pay-button').innerHTML = m === 'cash'
      ? 'Confirm cash on pickup <span aria-hidden="true">→</span>'
      : 'Pay ' + money(total()) + ' online (simulated) <span aria-hidden="true">→</span>';
    $('pay-error').textContent = '';
  }

  document.querySelectorAll('input[name="method"]').forEach(function (input) {
    input.addEventListener('change', renderMethod);
  });

  function setBusy(on, label) {
    busy = on;
    $('pay-button').disabled = on;
    document.querySelectorAll('input[name="method"]').forEach(function (i) { i.disabled = on; });
    if (on) $('pay-button').textContent = label;
  }

  $('pay-button').addEventListener('click', function () {
    if (busy) return;
    $('pay-error').textContent = '';
    if (method() === 'online') { openSim(); return; }
    setBusy(true, 'Confirming…');
    store.setPaymentMode(ids, 'cash').then(function (updated) {
      orders = updated;
      showConfirmation();
    }).catch(function (error) {
      setBusy(false);
      renderMethod();
      $('pay-error').textContent = error.message || 'Your choice could not be saved. Try again.';
    });
  });

  /* ---------- Simulated payment screen ---------- */

  var sim = $('sim-dialog');
  var simConfirm = $('sim-confirm');
  var simFail = $('sim-fail');
  sim.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', function () { if (!busy) sim.close(); }); });
  sim.addEventListener('cancel', function (event) { if (busy) event.preventDefault(); });

  function openSim() {
    $('sim-amount').textContent = money(total());
    $('sim-to').textContent = 'To ' + orders.map(function (o) { return o.stallName + ' (' + o.number + ')'; }).join(', ');
    $('sim-error').textContent = '';
    simConfirm.textContent = 'Pay ' + money(total());
    simConfirm.disabled = false;
    simFail.disabled = false;
    sim.showModal();
    simConfirm.focus();
  }

  function simBusy(on) {
    busy = on;
    simConfirm.disabled = on;
    simFail.disabled = on;
    sim.querySelectorAll('[data-close]').forEach(function (b) { b.disabled = on; });
    simConfirm.textContent = on ? 'Processing payment…' : 'Pay ' + money(total());
  }

  simConfirm.addEventListener('click', function () {
    simBusy(true);
    store.payOnline(ids).then(function (updated) {
      orders = updated;
      simBusy(false);
      sim.close();
      showConfirmation();
    }).catch(function (error) {
      if (error.code !== 'uncertain') {
        simBusy(false);
        $('sim-error').textContent = error.message || 'The payment did not go through. Try again.';
        return;
      }
      // The answer was lost: check what the server recorded before asking the buyer to press again.
      return store.getOrders(ids).then(function (fresh) {
        simBusy(false);
        if (fresh.every(paidOnline)) { orders = fresh; sim.close(); showConfirmation(); return; }
        $('sim-error').textContent = error.message;
      }, function () {
        simBusy(false);
        $('sim-error').textContent = error.message;
      });
    });
  });

  // Lets the group show what a failed payment looks like, without saving anything.
  simFail.addEventListener('click', function () {
    simBusy(true);
    setTimeout(function () {
      simBusy(false);
      $('sim-error').textContent = 'Payment didn’t go through. No money was taken. Try again, or close this and choose Cash upon claiming.';
      simConfirm.focus();
    }, 1200);
  });

  /* ---------- Confirmation ---------- */

  // Wording and badges come from each order's payment_status on the server, never from the URL (#done).
  function showConfirmation(reopened) {
    $('pay-view').hidden = true;
    $('confirm-view').hidden = false;
    var stepPay = $('step-payment');
    stepPay.classList.remove('is-active');
    stepPay.classList.add('is-complete');
    stepPay.removeAttribute('aria-current');
    stepPay.querySelector('span').textContent = '✓';
    var stepConfirm = $('step-confirm');
    stepConfirm.classList.add('is-active');
    stepConfirm.setAttribute('aria-current', 'step');

    var paid = orders.every(paidOnline);
    var unpaid = orders.filter(function (o) { return o.paymentStatus === 'unpaid'; });
    var due = unpaid.reduce(function (s, o) { return s + o.total; }, 0);
    $('confirm-eyebrow').textContent = paid ? 'PAID ONLINE (SIMULATED)' : unpaid.length === orders.length ? 'ORDER CONFIRMED · PAY ON PICKUP' : 'ORDER CONFIRMED';
    $('confirm-title').textContent = orders.length > 1 ? 'Your orders are on their way to the stalls' : 'Your order is on its way to the stall';
    $('confirm-text').textContent = paid
      ? 'Your simulated payment is recorded. No real money was charged. Show ' + (orders.length > 1 ? 'each QR code at its stall' : 'this QR code') + ' when you claim your food.'
      : 'Pay ' + money(due) + ' in cash when you claim your food. Show ' + (orders.length > 1 ? 'each QR code at its stall' : 'this QR code') + ' so the stall can find your order.';

    $('qr-list').innerHTML = orders.map(function (o, index) {
      return '<article class="qr-card" aria-label="Order ' + esc(o.number) + ' at ' + esc(o.stallName) + '">' +
        '<div class="qr-box" id="qr-' + index + '"></div>' +
        '<div class="qr-info">' +
          '<p class="eyebrow">' + esc(o.stallName.toUpperCase()) + '</p>' +
          '<p class="qr-number">Order <strong>' + esc(o.number) + '</strong></p>' +
          '<p class="claim-code">Claim code <strong>' + esc(claimCode(o.qrToken)) + '</strong></p>' +
          '<p><span class="badge ' + (o.paymentStatus === 'unpaid' ? 'is-unpaid' : 'is-paid') + '">' +
            (o.paymentStatus === 'paid_online' ? 'Paid Online' : o.paymentStatus === 'paid_cash' ? 'Paid Cash' : 'Unpaid · pay ' + money(o.total) + ' on pickup') + '</span></p>' +
          '<p class="muted small">' + (o.pickupTime ? 'Pickup at ' + timeText(o.pickupTime) : 'Pick up when it’s ready') + ' · claim within 30 minutes</p>' +
          '<button class="copy-button" type="button" data-copy="' + esc(o.number) + '">Copy order number</button>' +
        '</div></article>';
    }).join('');
    orders.forEach(function (o, index) { window.QuickieQR.render($('qr-' + index), o); });

    history.replaceState(null, '', location.pathname + location.search + '#done');
    $('confirm-title').focus();
    if (!reopened) ui.toast(paid ? 'Payment recorded. No real money was charged.' : 'Order confirmed. Pay cash on pickup.', 'success');
  }

  document.addEventListener('click', function (event) {
    var btn = event.target.closest('[data-copy]');
    if (!btn) return;
    var number = btn.dataset.copy;
    var done = function () { ui.toast('Order number ' + number + ' copied.', 'success'); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(number).then(done, function () { ui.toast('Copy didn’t work. The order number is ' + number + '.'); });
    else ui.toast('The order number is ' + number + '.');
  });

  /* ---------- Load ---------- */

  if (!ids.length) {
    showError('There’s no order to pay for here. Your placed orders are in My orders.');
    return;
  }

  /*
   * Cycle 3 only: the orders exist, but choosing a payment method, the simulated online payment and QR codes
   * come with Cycle 4. Until then this page is a read-only "order placed" confirmation (notes/api/ordering/README.md).
   */
  function showPlaced() {
    document.querySelector('.progress-steps').hidden = true;
    $('confirm-view').hidden = false;
    $('confirm-eyebrow').textContent = 'ORDER PLACED · PAY CASH ON PICKUP';
    $('confirm-title').textContent = orders.length > 1 ? 'Your orders were sent to the stalls' : 'Your order was sent to the stall';
    $('confirm-text').textContent = 'Pay ' + money(total()) + ' in cash when you claim your food, and give the order number at the stall. ' +
      'Online payment and QR codes come in the next development cycle (Payment).';
    $('qr-list').innerHTML = orders.map(function (o) {
      return '<article class="qr-card placed-card" aria-label="Order ' + esc(o.number) + ' at ' + esc(o.stallName) + '">' +
        '<div class="qr-info">' +
          '<p class="eyebrow">' + esc(o.stallName.toUpperCase()) + '</p>' +
          '<p class="qr-number">Order <strong>' + esc(o.number) + '</strong></p>' +
          '<div class="order-items">' + o.items.map(function (i) {
            return '<div><span>' + esc(i.name) + ' <b>× ' + i.quantity + '</b></span><strong>' + money(i.unitPrice * i.quantity) + '</strong></div>';
          }).join('') + '</div>' +
          '<p><span class="badge is-unpaid">Unpaid · pay ' + money(o.total) + ' on pickup</span></p>' +
          '<p class="muted small">' + (o.pickupTime ? 'Pickup at ' + timeText(o.pickupTime) : 'Pick up when it’s ready') + '</p>' +
          '<button class="copy-button" type="button" data-copy="' + esc(o.number) + '">Copy order number</button>' +
        '</div></article>';
    }).join('');
    // My orders (Cycle 6) isn't connected yet, so "Back to stalls" is the way on.
    var actions = document.querySelector('.confirm-actions');
    actions.innerHTML = '<a class="primary-button" href="index.html">Back to stalls</a>';
    actions.classList.add('is-pinned');
    var sim = document.querySelector('.sim-label'); // no payment happens on this page yet
    if (sim) sim.hidden = true;
    document.title = 'Order placed · Quickie';
    $('confirm-title').focus();
  }

  store.getOrders(ids).then(function (found) {
    orders = found;
    ids = found.map(function (o) { return o.id; });
    $('page-loading').hidden = true;
    if (!store.paymentReady) { showPlaced(); return; }

    var closed = orders.filter(function (o) { return o.status === 'cancelled' || o.status === 'void'; });
    if (closed.length) {
      showError('Order ' + closed.map(function (o) { return o.number; }).join(', ') + ' was ' + (closed[0].status === 'void' ? 'voided' : 'cancelled') + ', so it can’t be paid.');
      return;
    }
    // Paid, or cash already confirmed (#done after a reload): show the QR codes. An order set to online
    // but not yet paid goes back to the payment step, so it is never shown as paid.
    var settled = orders.every(function (o) { return o.paymentStatus !== 'unpaid' || o.paymentMode === 'cash'; });
    if (orders.every(paidOnline) || (location.hash === '#done' && settled) || orders.some(function (o) { return o.status !== 'ongoing'; })) {
      $('pay-view').hidden = true;
      showConfirmation(true);
      return;
    }
    $('pay-view').hidden = false;
    var mode = orders[0].paymentMode === 'online' ? 'online' : 'cash';
    document.querySelector('input[name="method"][value="' + mode + '"]').checked = true;
    renderSummary();
    renderMethod();
    $('pay-title').focus();
  }).catch(function (error) {
    showError(error.message || 'Your order could not be loaded. Check your connection and try again.');
  });
})();
