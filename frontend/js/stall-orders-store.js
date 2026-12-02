/*
 * Stall order management data (window.QuickieStallOrders), Module 5.
 *
 * Calls Emmanuel's Cycle 5 Edge Functions (notes/api/order-management/). The server works out the stall
 * from the signed-in Stall Client and checks every claim proof itself; the browser never sees QR tokens.
 *
 *   listOrders()                          -> this stall's orders, newest first (expired Ready orders are voided first)
 *   setStatus(id, 'preparing' | 'ready')  -> updated order
 *   findByToken(proof)                    -> the stall's order for a scanned QR text or typed claim code, or null
 *   complete(id, { token, cashReceived }) -> completed order (cash recorded in the same step for unpaid orders)
 *   listOrdersSince(iso)                  -> this stall's report orders, oldest first
 *
 * Order shape: { id, number, buyerName, status, paymentMode, paymentStatus, total, items: [{ foodItemId, name, quantity, unitPrice }],
 *                pickupTime, createdAt, readyAt, claimDeadline, paidAt, completedAt, voidedAt }
 * Status values: ongoing, preparing, ready, completed, cancelled, void.
 */
(function () {
  'use strict';

  var auth = window.QuickieAuth;
  var PAGE = 200; // get-stall-orders allows up to 200 per request

  function OrderError(code, message) { this.name = 'OrderError'; this.code = code; this.message = message; }
  OrderError.prototype = Object.create(Error.prototype);

  function fromOrder(r) {
    if (!r) return null;
    return {
      id: r.id, number: r.order_number, buyerName: r.buyer_name || 'Buyer',
      status: r.status, paymentMode: r.payment_mode, paymentStatus: r.payment_status, total: Number(r.total),
      items: (r.items || []).map(function (i) {
        return { foodItemId: i.food_item_id, name: i.name, quantity: i.quantity, unitPrice: Number(i.unit_price) };
      }),
      pickupTime: r.pickup_time, createdAt: r.created_at, readyAt: r.ready_at, claimDeadline: r.claim_deadline,
      paidAt: r.paid_at, completedAt: r.completed_at, voidedAt: r.voided_at
    };
  }

  // What a stall client sees for each server error code (codes from notes/api/order-management/).
  var MESSAGES = {
    INVALID_PROOF: 'That isn’t a Quickie QR code or a 6-character claim code. Scan the buyer’s QR again, or type the code under it.',
    AMBIGUOUS_CODE: 'That claim code matches more than one order at your stall. Scan the buyer’s QR code instead.',
    PROOF_MISMATCH: 'This QR code or claim code doesn’t belong to this order. Check that the buyer opened the right order.',
    ORDER_VOID: 'This order was voided because its claim time ran out. Its food went back on your menu.',
    ORDER_STATUS_CHANGED: 'This order changed in the meantime (for example the buyer cancelled it or it was already claimed). The list was refreshed.',
    CASH_REQUIRED: 'This order is unpaid. Collect the cash and tick “I received … in cash” before completing.',
    INVALID_STATUS: 'That status change isn’t allowed. Orders go New → Preparing → Ready.',
    ORDER_NOT_FOUND: 'This order isn’t at your stall any more. The list was refreshed.',
    STALL_NOT_FOUND: 'Your stall could not be found. Ask the Administrator to set it up.',
    FORBIDDEN: 'Only a Stall Client with an active stall can manage orders.',
    ACCOUNT_INACTIVE: 'This account has been deactivated. Contact the Administrator.',
    UNAUTHORIZED: 'Your session has ended. Sign in again.'
  };
  // The answer was lost or the server asked for a retry: repeating the same step is safe.
  var UNCERTAIN = ['NETWORK', 'RETRY_ORDER', 'INTERNAL_ERROR', 'AUTH_UNAVAILABLE'];

  function fail(fallback) {
    return function (err) {
      var code = err && err.code;
      if (UNCERTAIN.indexOf(code) !== -1) throw new OrderError('uncertain', fallback);
      throw new OrderError(code || 'network', MESSAGES[code] || fallback);
    };
  }

  function listOrders() {
    var all = [];
    function page(offset) {
      return auth.callFunction('get-stall-orders?limit=' + PAGE + '&offset=' + offset, 'GET').then(function (rows) {
        all = all.concat((rows || []).map(fromOrder));
        return rows && rows.length === PAGE ? page(offset + PAGE) : all;
      });
    }
    return page(0).catch(fail('Orders could not be loaded. Check your connection.'));
  }

  function setStatus(id, status) {
    return auth.callFunction('set-order-status', 'PATCH', { order_id: id, status: status })
      .then(fromOrder, fail('The order status couldn’t be confirmed. Refresh and try again; it’s safe to repeat.'));
  }

  // POST keeps the proof out of the address. Never log or store the proof.
  function findByToken(proof) {
    return auth.callFunction('find-order-by-token', 'POST', { proof: String(proof || '').trim() })
      .then(fromOrder, fail('The code couldn’t be checked because Quickie can’t be reached. Try again.'));
  }

  function complete(id, proof) {
    return auth.callFunction('complete-order', 'POST', {
      order_id: id, proof: String(proof.token || '').trim(), cash_received: Boolean(proof.cashReceived)
    }).then(fromOrder, fail('Completing the order couldn’t be confirmed. Press Complete again; it won’t record the payment twice.'));
  }

  // Report reads use a separate endpoint so the server can include orders placed before the
  // reporting window when they were completed inside it. Keep one `until` boundary across
  // every page and de-duplicate defensively if rows shift during pagination.
  function listOrdersSince(sinceIso) {
    var until = new Date().toISOString();
    var all = [];
    var seen = new Set();
    function page(offset) {
      var path = 'get-stall-report-orders?since=' + encodeURIComponent(sinceIso) +
        '&until=' + encodeURIComponent(until) + '&limit=' + PAGE + '&offset=' + offset;
      return auth.callFunction(path, 'GET').then(function (rows) {
        (rows || []).forEach(function (r) {
          if (!seen.has(r.id)) { seen.add(r.id); all.push(fromOrder(r)); }
        });
        return rows && rows.length === PAGE ? page(offset + PAGE) : all;
      });
    }
    return page(0).catch(fail('Sales data could not be loaded. Check your connection.'));
  }

  window.QuickieStallOrders = {
    listOrders: listOrders,
    listOrdersSince: listOrdersSince,
    setStatus: setStatus,
    findByToken: findByToken,
    complete: complete,
    OrderError: OrderError
  };
})();
