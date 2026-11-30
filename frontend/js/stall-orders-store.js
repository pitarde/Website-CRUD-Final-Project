/*
 * Stall order management data (window.QuickieStallOrders).
 *
 *   listOrders()                 -> this stall's orders, newest first
 *   setStatus(id, 'preparing' | 'ready')
 *   findByToken(token)           -> the stall's order whose QR token matches (or null)
 *   complete(id, { token, cashReceived }) -> completes a Ready order after checking its QR token
 *
 * Order shape: { id, number, buyerName, status, paymentMode, paymentStatus, total, items: [{ name, quantity, unitPrice }],
 *                pickupTime, createdAt, readyAt, claimDeadline, completedAt, voidedAt, qrToken }
 * Status values: ongoing, preparing, ready, completed, cancelled, void.
 */
(function () {
  'use strict';

  var auth = window.QuickieAuth;

  function OrderError(code, message) { this.name = 'OrderError'; this.code = code; this.message = message; }
  OrderError.prototype = Object.create(Error.prototype);

  // Short code printed under the buyer's QR, for typing when the camera can't be used.
  function claimCode(token) { return String(token || '').replace(/-/g, '').slice(0, 6).toUpperCase(); }

  // Accepts a scanned QR text (QUICKIE|Q-1001|token) or a typed claim code.
  function tokenMatches(order, input) {
    var value = String(input || '').trim();
    if (!value) return false;
    var parts = value.split('|');
    if (parts.length === 3 && parts[0] === 'QUICKIE') return parts[2] === order.qrToken;
    return value.toUpperCase().replace(/[^A-Z0-9]/g, '') === claimCode(order.qrToken);
  }

  /* ---------- Preview mode ---------- */

  var pdb = window.QuickiePreviewDB;

  function myStall(db) {
    var session = auth.getSession();
    var stall = db.stalls.filter(function (s) { return session && s.ownerUsername === session.username; })[0];
    if (!stall) throw new OrderError('gone', 'Your stall could not be found. Contact the Administrator.');
    return stall;
  }

  function publicOrder(o) {
    return {
      id: o.id, number: o.number, buyerName: o.buyerName || 'Buyer', status: o.status,
      paymentMode: o.paymentMode, paymentStatus: o.paymentStatus, total: o.total,
      items: (o.items || []).map(function (i) { return { name: i.name, quantity: i.quantity, unitPrice: i.unitPrice }; }),
      pickupTime: o.pickupTime || null, createdAt: o.createdAt, readyAt: o.readyAt || null,
      claimDeadline: o.claimDeadline || null, completedAt: o.completedAt || null, voidedAt: o.voidedAt || null,
      qrToken: o.qrToken
    };
  }

  function findMine(db, id) {
    var stall = myStall(db);
    var order = db.orders.filter(function (o) { return o.id === id && o.stallId === stall.id; })[0];
    if (!order) throw new OrderError('gone', 'This order no longer exists. Refresh the list.');
    return order;
  }

  var preview = {
    listOrders: function () {
      return pdb.later(null, 200).then(function () {
        var db = pdb.read();
        pdb.sweepExpired(db);
        var stall = myStall(db);
        return db.orders.filter(function (o) { return o.stallId === stall.id; })
          .sort(function (a, b) { return b.createdAt.localeCompare(a.createdAt); })
          .map(publicOrder);
      });
    },

    setStatus: function (id, status) {
      return pdb.later(null, 300).then(function () {
        var db = pdb.read();
        pdb.sweepExpired(db);
        var order = findMine(db, id);
        var allowed = { preparing: 'ongoing', ready: 'preparing' };
        if (order.status !== allowed[status]) {
          throw new OrderError('changed', order.number + ' is now ' + order.status + '. Refresh the list.');
        }
        order.status = status;
        if (status === 'ready') {
          order.readyAt = new Date().toISOString();
          order.claimDeadline = pdb.claimDeadline(order, db);
        }
        pdb.write(db);
        return publicOrder(order);
      });
    },

    findByToken: function (input) {
      return pdb.later(null, 150).then(function () {
        var db = pdb.read();
        var stall = myStall(db);
        var match = db.orders.filter(function (o) { return o.stallId === stall.id && tokenMatches(o, input); })[0];
        return match ? publicOrder(match) : null;
      });
    },

    complete: function (id, proof) {
      return pdb.later(null, 400).then(function () {
        var db = pdb.read();
        pdb.sweepExpired(db);
        var order = findMine(db, id);
        if (order.status === 'void') throw new OrderError('void', order.number + ' passed its claim deadline and was voided.');
        if (order.status !== 'ready') throw new OrderError('changed', order.number + ' is not ready for pickup.');
        if (!tokenMatches(order, proof.token)) throw new OrderError('mismatch', 'That QR code or claim code is not for ' + order.number + '.');
        if (order.paymentStatus === 'unpaid' && !proof.cashReceived) throw new OrderError('unpaid', 'Receive the cash payment first.');
        var now = new Date().toISOString();
        if (order.paymentStatus === 'unpaid') { order.paymentStatus = 'paid_cash'; order.paymentMode = 'cash'; order.paidAt = now; }
        order.status = 'completed';
        order.completedAt = now;
        pdb.write(db);
        return publicOrder(order);
      });
    }
  };

  /* ---------- Supabase ---------- */

  var COLUMNS = 'id, order_number, status, payment_mode, payment_status, total, pickup_time, created_at, ready_at, claim_deadline, completed_at, voided_at, qr_token, profiles(full_name), order_items(quantity, unit_price, food_items(name))';

  function fromRow(r) {
    return {
      id: r.id, number: r.order_number, buyerName: r.profiles ? r.profiles.full_name : 'Buyer', status: r.status,
      paymentMode: r.payment_mode, paymentStatus: r.payment_status, total: Number(r.total),
      items: (r.order_items || []).map(function (i) { return { name: i.food_items ? i.food_items.name : 'Item', quantity: i.quantity, unitPrice: Number(i.unit_price) }; }),
      pickupTime: r.pickup_time, createdAt: r.created_at, readyAt: r.ready_at, claimDeadline: r.claim_deadline,
      completedAt: r.completed_at, voidedAt: r.voided_at, qrToken: r.qr_token
    };
  }

  function rpcError(res, fallback) {
    var msg = (res.error && res.error.message) || '';
    var code = /mismatch|token/i.test(msg) ? 'mismatch' : /unpaid|cash/i.test(msg) ? 'unpaid' : /void/i.test(msg) ? 'void' : /status|ready/i.test(msg) ? 'changed' : 'network';
    return new OrderError(code, code === 'network' ? fallback : msg);
  }

  var supabaseStore = {
    // RLS limits stall clients to orders of their own stall. void_expired_orders() is also run by the server on a schedule.
    listOrders: function () {
      return auth.getClient().then(function (sb) {
        return sb.rpc('void_expired_orders').then(function () {
          return sb.from('orders').select(COLUMNS).order('created_at', { ascending: false }).limit(200);
        });
      }).then(function (res) {
        if (res.error) throw new OrderError('network', 'Orders could not be loaded. Check your connection.');
        return res.data.map(fromRow);
      });
    },

    setStatus: function (id, status) {
      return auth.getClient().then(function (sb) {
        return sb.rpc('set_order_status', { p_order_id: id, p_status: status });
      }).then(function (res) {
        if (res.error) throw rpcError(res, 'The order could not be updated. Try again.');
        return supabaseStore.listOrders().then(function (all) { return all.filter(function (o) { return o.id === id; })[0]; });
      });
    },

    findByToken: function (input) {
      return supabaseStore.listOrders().then(function (all) {
        return all.filter(function (o) { return tokenMatches(o, input); })[0] || null;
      });
    },

    complete: function (id, proof) {
      return auth.getClient().then(function (sb) {
        return sb.rpc('complete_order', { p_order_id: id, p_proof: String(proof.token || '').trim(), p_cash_received: Boolean(proof.cashReceived) });
      }).then(function (res) {
        if (res.error) throw rpcError(res, 'The order could not be completed. Try again.');
        return supabaseStore.listOrders().then(function (all) { return all.filter(function (o) { return o.id === id; })[0]; });
      });
    }
  };

  // Orders created on or after `sinceIso` (for the sales report), any status.
  preview.listOrdersSince = function (sinceIso) {
    return preview.listOrders().then(function (all) {
      return all.filter(function (o) { return o.createdAt >= sinceIso; });
    });
  };
  supabaseStore.listOrdersSince = function (sinceIso) {
    return auth.getClient().then(function (sb) {
      return sb.from('orders').select(COLUMNS).gte('created_at', sinceIso).order('created_at', { ascending: true });
    }).then(function (res) {
      if (res.error) throw new OrderError('network', 'Sales data could not be loaded. Check your connection.');
      return res.data.map(fromRow);
    });
  };

  // The direct-table code above predates the Edge Functions rule (notes/api/README.md); it is replaced module by module.
  var store = auth.usesSupabase ? auth.notConnected(Object.assign({}, preview, supabaseStore)) : preview;

  window.QuickieStallOrders = {
    listOrders: store.listOrders,
    listOrdersSince: store.listOrdersSince,
    setStatus: store.setStatus,
    findByToken: store.findByToken,
    complete: store.complete,
    claimCode: claimCode,
    tokenMatches: tokenMatches,
    OrderError: OrderError
  };
})();
