/*
 * Buyer ordering data (window.QuickieBuyerStore).
 *
 *   listStalls()  -> [{ id, name, tagline, prepMin, prepMax, isOpen }]   (active stalls)
 *   listItems()   -> [{ id, stallId, name, category, description, price, quantity, imageUrl }]   (not archived)
 *   placeOrders({ lines: [{ itemId, quantity }], pickupTime: Date|null, paymentMode: 'cash'|'online' })
 *                 -> [{ id, number, stallId, stallName, total, status, paymentMode, paymentStatus, pickupTime, items }]
 *
 * placeOrders splits the cart into one order per stall and reserves the quantities.
 * It fails with an OrderError (code: stock | closed | gone | network) if anything changed.
 */
(function () {
  'use strict';

  var auth = window.QuickieAuth;

  function OrderError(code, message) { this.name = 'OrderError'; this.code = code; this.message = message; }
  OrderError.prototype = Object.create(Error.prototype);

  function round2(n) { return Math.round(n * 100) / 100; }

  /* ---------- Preview mode ---------- */

  var pdb = window.QuickiePreviewDB;

  function publicStall(s) {
    return { id: s.id, name: s.name, tagline: s.tagline || '', prepMin: s.prepMin || null, prepMax: s.prepMax || null, isOpen: s.isOpen };
  }
  function publicItem(i) {
    return {
      id: i.id, stallId: i.stallId, name: i.name, category: i.category, description: i.description,
      price: i.price, quantity: i.quantity, imageUrl: i.imageUrl
    };
  }

  var preview = {
    listStalls: function () {
      var db = pdb.read();
      return pdb.later(db.stalls.filter(function (s) { return s.isActive; }).map(publicStall), 200);
    },

    listItems: function () {
      var db = pdb.read();
      var active = {};
      db.stalls.forEach(function (s) { if (s.isActive) active[s.id] = true; });
      return pdb.later(db.items.filter(function (i) { return !i.isArchived && active[i.stallId]; }).map(publicItem), 200);
    },

    placeOrders: function (request) {
      return pdb.later(null, 600).then(function () {
        var db = pdb.read();
        var session = auth.getSession();
        var groups = {};
        var order = [];

        request.lines.forEach(function (line) {
          var item = db.items.filter(function (i) { return i.id === line.itemId; })[0];
          if (!item || item.isArchived) throw new OrderError('gone', 'An item in your cart is no longer on the menu. Remove it and try again.');
          var stall = db.stalls.filter(function (s) { return s.id === item.stallId; })[0];
          if (!stall || !stall.isActive) throw new OrderError('gone', item.name + ' is no longer available. Remove it and try again.');
          if (!stall.isOpen) throw new OrderError('closed', stall.name + ' is closed right now. Remove its items to order from the other stalls.');
          if (line.quantity > item.quantity) {
            throw new OrderError('stock', item.quantity
              ? 'Only ' + item.quantity + ' ' + item.name + ' left. Lower the quantity in your cart.'
              : item.name + ' just sold out. Remove it from your cart.');
          }
          if (!groups[stall.id]) { groups[stall.id] = { stall: stall, lines: [] }; order.push(stall.id); }
          groups[stall.id].lines.push({ item: item, quantity: line.quantity });
        });

        var now = new Date().toISOString();
        var created = order.map(function (stallId) {
          var g = groups[stallId];
          var items = g.lines.map(function (l) {
            l.item.quantity -= l.quantity;          // reserve stock
            l.item.updatedAt = now;
            return { foodItemId: l.item.id, name: l.item.name, quantity: l.quantity, unitPrice: l.item.price };
          });
          var total = round2(items.reduce(function (sum, i) { return sum + i.unitPrice * i.quantity; }, 0));
          var record = {
            id: pdb.uid(),
            number: 'Q-' + (db.nextOrderNumber++),
            buyerUsername: session ? session.username : null,
            buyerName: session ? session.fullName : null,
            stallId: g.stall.id,
            stallName: g.stall.name,
            status: 'ongoing',
            paymentMode: request.paymentMode,
            paymentStatus: 'unpaid',
            pickupTime: request.pickupTime ? request.pickupTime.toISOString() : null,
            qrToken: pdb.uid(),
            total: total,
            items: items,
            createdAt: now
          };
          db.orders.push(record);
          return record;
        });
        pdb.write(db);
        return pdb.copy(created);
      });
    },

    getOrders: function (ids) {
      return pdb.later(null, 200).then(function () {
        var session = auth.getSession();
        var db = pdb.read();
        pdb.sweepExpired(db);
        var found = db.orders.filter(function (o) {
          return ids.indexOf(o.id) !== -1 && session && o.buyerUsername === session.username;
        });
        if (!found.length) throw new OrderError('gone', 'These orders could not be found. Open My orders to see your orders.');
        return pdb.copy(found);
      });
    },

    setPaymentMode: function (ids, mode) {
      return pdb.later(null, 300).then(function () {
        var db = pdb.read();
        var session = auth.getSession();
        var mine = db.orders.filter(function (o) { return ids.indexOf(o.id) !== -1 && session && o.buyerUsername === session.username; });
        mine.forEach(function (o) {
          if (o.paymentStatus !== 'unpaid') throw new OrderError('paid', o.number + ' is already paid. Its payment method can’t change.');
          if (o.status !== 'ongoing') throw new OrderError('locked', o.number + ' is already being prepared. Its payment method can’t change.');
        });
        mine.forEach(function (o) { o.paymentMode = mode; });
        pdb.write(db);
        return pdb.copy(mine);
      });
    },

    listMyOrders: function () {
      return pdb.later(null, 200).then(function () {
        var session = auth.getSession();
        var db = pdb.read();
        pdb.sweepExpired(db);
        return pdb.copy(db.orders.filter(function (o) { return session && o.buyerUsername === session.username; })
          .map(function (o) {
            var stall = db.stalls.filter(function (s) { return s.id === o.stallId; })[0] || {};
            return Object.assign({}, o, { prepMin: stall.prepMin || null, prepMax: stall.prepMax || null });
          })
          .sort(function (a, b) { return b.createdAt.localeCompare(a.createdAt); }));
      });
    },

    // Buyers can cancel only while the order is Ongoing. Reserved stock goes back to the menu.
    cancelOrder: function (id) {
      return pdb.later(null, 500).then(function () {
        var session = auth.getSession();
        var db = pdb.read();
        var o = db.orders.filter(function (x) { return x.id === id && session && x.buyerUsername === session.username; })[0];
        if (!o) throw new OrderError('gone', 'This order could not be found.');
        if (o.status !== 'ongoing') {
          var where = { preparing: 'being prepared', ready: 'ready for pickup', completed: 'claimed', cancelled: 'cancelled', void: 'voided' }[o.status] || o.status;
          throw new OrderError('locked', o.number + ' is already ' + where + ', so it can’t be cancelled. Ask the stall for help.');
        }
        o.status = 'cancelled';
        o.voidedAt = new Date().toISOString();
        (o.items || []).forEach(function (line) {
          var item = db.items.filter(function (i) { return i.id === line.foodItemId; })[0];
          if (item) item.quantity += line.quantity;
        });
        pdb.write(db);
        return pdb.copy(o);
      });
    },

    // Simulated online payment: no money moves; the orders are marked Paid Online.
    payOnline: function (ids) {
      return pdb.later(null, 1400).then(function () {
        var db = pdb.read();
        var session = auth.getSession();
        var now = new Date().toISOString();
        var mine = db.orders.filter(function (o) { return ids.indexOf(o.id) !== -1 && session && o.buyerUsername === session.username; });
        mine.forEach(function (o) {
          if (o.status === 'cancelled' || o.status === 'void') throw new OrderError('locked', o.number + ' is ' + o.status + ' and can’t be paid.');
        });
        mine.forEach(function (o) {
          if (o.paymentStatus === 'unpaid') { o.paymentMode = 'online'; o.paymentStatus = 'paid_online'; o.paidAt = now; }
        });
        pdb.write(db);
        return pdb.copy(mine);
      });
    }
  };

  /* ---------- Supabase ---------- */

  function checked(res, code, message) {
    if (res.error) throw new OrderError(code, message);
    return res.data;
  }

  var supabaseStore = {
    listStalls: function () {
      return auth.getClient().then(function (sb) {
        return sb.from('stalls').select('id, name, tagline, prep_min, prep_max, is_open').eq('is_active', true).order('name');
      }).then(function (res) {
        return checked(res, 'network', 'Stalls could not be loaded. Check your connection.').map(function (r) {
          return { id: r.id, name: r.name, tagline: r.tagline || '', prepMin: r.prep_min, prepMax: r.prep_max, isOpen: r.is_open };
        });
      });
    },

    listItems: function () {
      return auth.getClient().then(function (sb) {
        return sb.from('food_items')
          .select('id, stall_id, name, category, description, price, quantity, image_url')
          .eq('is_archived', false)
          .order('name');
      }).then(function (res) {
        return checked(res, 'network', 'Menus could not be loaded. Check your connection.').map(function (r) {
          return {
            id: r.id, stallId: r.stall_id, name: r.name, category: r.category || 'Others', description: r.description || '',
            price: Number(r.price), quantity: r.quantity, imageUrl: r.image_url
          };
        });
      });
    },

    // Needs the Postgres function place_orders (see notes/02-modules-plan.md, Module 3 contract).
    placeOrders: function (request) {
      return auth.getClient().then(function (sb) {
        return sb.rpc('place_orders', {
          p_lines: request.lines.map(function (l) { return { food_item_id: l.itemId, quantity: l.quantity }; }),
          p_pickup_time: request.pickupTime ? request.pickupTime.toISOString() : null,
          p_payment_mode: request.paymentMode
        });
      }).then(function (res) {
        if (res.error) {
          var msg = res.error.message || '';
          var code = /stock/i.test(msg) ? 'stock' : /closed/i.test(msg) ? 'closed' : /archiv|not found/i.test(msg) ? 'gone' : 'network';
          throw new OrderError(code, code === 'network' ? 'Your order could not be placed. Check your connection and try again.' : msg);
        }
        return res.data.map(function (r) {
          return {
            id: r.id, number: r.order_number, stallId: r.stall_id, stallName: r.stall_name, total: Number(r.total),
            status: r.status, paymentMode: r.payment_mode, paymentStatus: r.payment_status, pickupTime: r.pickup_time, items: []
          };
        });
      });
    },

    getOrders: function (ids) {
      return auth.getClient().then(function (sb) {
        return sb.from('orders')
          .select('id, order_number, stall_id, status, payment_mode, payment_status, pickup_time, qr_token, total, created_at, stalls(name), order_items(quantity, unit_price, food_items(name))')
          .in('id', ids);
      }).then(function (res) {
        var rows = checked(res, 'network', 'Your orders could not be loaded. Check your connection.');
        if (!rows.length) throw new OrderError('gone', 'These orders could not be found. Open My orders to see your orders.');
        return rows.map(orderFromRow);
      });
    },

    setPaymentMode: function (ids, mode) {
      return auth.getClient().then(function (sb) {
        return sb.from('orders').update({ payment_mode: mode })
          .in('id', ids).eq('payment_status', 'unpaid').eq('status', 'ongoing')
          .select('id, order_number, stall_id, status, payment_mode, payment_status, pickup_time, qr_token, total, created_at, stalls(name), order_items(quantity, unit_price, food_items(name))');
      }).then(function (res) {
        var rows = checked(res, 'network', 'The payment method could not be saved. Try again.');
        if (rows.length < ids.length) throw new OrderError('locked', 'Some orders are already paid or being prepared, so their payment method can’t change.');
        return rows.map(orderFromRow);
      });
    },

    listMyOrders: function () {
      return auth.getClient().then(function (sb) {
        return sb.from('orders')
          .select('id, order_number, stall_id, status, payment_mode, payment_status, pickup_time, qr_token, total, created_at, ready_at, claim_deadline, completed_at, voided_at, stalls(name, prep_min, prep_max), order_items(quantity, unit_price, food_items(name))')
          .order('created_at', { ascending: false })
          .limit(100);
      }).then(function (res) {
        var rows = checked(res, 'network', 'Your orders could not be loaded. Check your connection.');
        return rows.map(function (r) {
          var o = orderFromRow(r);
          o.readyAt = r.ready_at; o.claimDeadline = r.claim_deadline; o.completedAt = r.completed_at; o.voidedAt = r.voided_at;
          o.prepMin = r.stalls ? r.stalls.prep_min : null; o.prepMax = r.stalls ? r.stalls.prep_max : null;
          return o;
        });
      });
    },

    // Needs the Postgres function cancel_order (see notes/02-modules-plan.md, Module 6 contract).
    cancelOrder: function (id) {
      return auth.getClient().then(function (sb) {
        return sb.rpc('cancel_order', { p_order_id: id });
      }).then(function (res) {
        if (res.error) {
          var msg = res.error.message || '';
          throw new OrderError(/status|ongoing/i.test(msg) ? 'locked' : 'network',
            /status|ongoing/i.test(msg) ? 'This order is already being prepared, so it can’t be cancelled. Ask the stall for help.' : 'The order could not be cancelled. Try again.');
        }
        return res.data;
      });
    },

    // Needs the Postgres function simulate_online_payment (see notes/02-modules-plan.md, Module 4 contract).
    payOnline: function (ids) {
      return auth.getClient().then(function (sb) {
        return sb.rpc('simulate_online_payment', { p_order_ids: ids }).then(function (res) {
          if (res.error) throw new OrderError('network', 'The simulated payment did not go through. Try again.');
          return supabaseStore.getOrders(ids);
        });
      });
    }
  };

  function orderFromRow(r) {
    return {
      id: r.id, number: r.order_number, stallId: r.stall_id, stallName: r.stalls ? r.stalls.name : '',
      status: r.status, paymentMode: r.payment_mode, paymentStatus: r.payment_status, pickupTime: r.pickup_time,
      qrToken: r.qr_token, total: Number(r.total), createdAt: r.created_at,
      items: (r.order_items || []).map(function (i) {
        return { name: i.food_items ? i.food_items.name : 'Item', quantity: i.quantity, unitPrice: Number(i.unit_price) };
      })
    };
  }

  /* ---------- Cycle 2 Edge Functions: browsing stalls and menus (notes/api/stall-menu/) ---------- */

  function catalogError(message) {
    return function (err) {
      throw new OrderError('network', err && err.code === 'UNAUTHORIZED' ? 'Your session has ended. Sign in again.' : message);
    };
  }

  var catalogApi = {
    listStalls: function () {
      return auth.callList('get-stalls').then(function (rows) {
        return rows.map(function (r) {
          return { id: r.id, name: r.name, tagline: r.tagline || '', prepMin: r.prep_min, prepMax: r.prep_max, isOpen: r.is_open };
        });
      }, catalogError('Stalls could not be loaded. Check your connection and try again.'));
    },

    // Every active stall's menu (archived items are already left out by the server).
    listItems: function () {
      return auth.callList('get-stalls').then(function (stalls) {
        return Promise.all(stalls.map(function (s) {
          return auth.callList('get-food-items?stall_id=' + encodeURIComponent(s.id));
        }));
      }).then(function (menus) {
        return [].concat.apply([], menus).filter(function (r) { return !r.is_archived; }).map(function (r) {
          return {
            id: r.id, stallId: r.stall_id, name: r.name, category: r.category || 'Others', description: r.description || '',
            price: Number(r.price), quantity: r.quantity, imageUrl: r.image_url
          };
        });
      }, catalogError('Menus could not be loaded. Check your connection and try again.'));
    }
  };

  /* ---------- Cycle 3 Edge Functions: placing orders (notes/api/ordering/) ---------- */

  // A checkout attempt keeps its request_id until the server gives a clear answer, so pressing
  // "Place order" again after a dropped connection replays the same request instead of ordering twice.
  var PENDING_KEY = 'quickie.checkout.pending';
  var AMBIGUOUS = ['NETWORK', 'INTERNAL_ERROR', 'RETRY_CHECKOUT', 'AUTH_UNAVAILABLE'];

  function newRequestId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var h = Array.prototype.map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }

  function fromOrder(r) {
    return {
      id: r.id, number: r.order_number, stallId: r.stall_id, stallName: r.stall_name, total: Number(r.total),
      status: r.status, paymentMode: r.payment_mode, paymentStatus: r.payment_status, pickupTime: r.pickup_time,
      createdAt: r.created_at, qrToken: r.qr_token || null, paidAt: r.paid_at || null, // qr_token and paid_at: get-orders v2 (Cycle 4)
      readyAt: r.ready_at || null, claimDeadline: r.claim_deadline || null, completedAt: r.completed_at || null,
      voidedAt: r.voided_at || null, // for cancelled orders this is the cancellation time
      prepMin: r.prep_min == null ? null : r.prep_min, prepMax: r.prep_max == null ? null : r.prep_max, // list-my-orders (Cycle 6)
      items: (r.items || []).map(function (i) {
        return { foodItemId: i.food_item_id, name: i.name, quantity: i.quantity, unitPrice: Number(i.unit_price) };
      })
    };
  }

  var CHECKOUT_ERRORS = {
    INSUFFICIENT_STOCK: ['stock', 'One of your items doesn’t have enough left.'],
    STALL_CLOSED: ['closed', 'A stall in your cart has just closed. Remove its items to order from the other stalls.'],
    ITEM_NOT_FOUND: ['gone', 'An item in your cart is no longer on the menu. Remove it and try again.'],
    INVALID_PICKUP_TIME: ['pickup', 'That pickup time can’t be used. Choose a time today, at least 11 minutes from now, or leave it empty.'],
    UNAUTHORIZED: ['auth', 'Your session has ended. Sign in again, then place your order.'],
    FORBIDDEN: ['auth', 'Only buyer accounts can place orders.'],
    ACCOUNT_INACTIVE: ['auth', 'This account has been deactivated. Contact the Administrator.'],
    REQUEST_CONFLICT: ['network', 'Your cart changed while an order was being placed. Check your cart and place the order again.']
  };
  var UNCERTAIN = 'We couldn’t confirm your order because the connection dropped. Press Place order again: it won’t order twice.';

  var orderApi = {
    placeOrders: function (request) {
      var payload = {
        lines: request.lines.map(function (l) { return { food_item_id: l.itemId, quantity: l.quantity }; })
          .sort(function (a, b) { return a.food_item_id < b.food_item_id ? -1 : 1; }),
        pickup_time: request.pickupTime ? request.pickupTime.toISOString() : null,
        payment_mode: request.paymentMode === 'online' ? 'online' : 'cash'
      };
      var key = JSON.stringify(payload);
      var pending = null;
      try { pending = JSON.parse(sessionStorage.getItem(PENDING_KEY) || 'null'); } catch (e) { pending = null; }
      var requestId = pending && pending.key === key ? pending.requestId : newRequestId();
      sessionStorage.setItem(PENDING_KEY, JSON.stringify({ key: key, requestId: requestId }));

      return auth.callFunction('place-orders', 'POST', Object.assign({ request_id: requestId }, payload)).then(function (rows) {
        sessionStorage.removeItem(PENDING_KEY);
        return rows.map(fromOrder);
      }, function (err) {
        var code = err && err.code;
        if (AMBIGUOUS.indexOf(code) !== -1) throw new OrderError('network', UNCERTAIN); // keep the request_id for the retry
        sessionStorage.removeItem(PENDING_KEY); // a clear "no": the next attempt is a new checkout
        var known = CHECKOUT_ERRORS[code];
        throw new OrderError(known ? known[0] : 'network', known ? known[1] : (err && err.message) || 'Your order could not be placed. Try again.');
      });
    },

    getOrders: function (ids) {
      return auth.callFunction('get-orders?ids=' + encodeURIComponent(ids.join(',')), 'GET').then(function (rows) {
        return rows.map(fromOrder);
      }, function (err) {
        if (err && err.code === 'ORDER_NOT_FOUND') throw new OrderError('gone', 'These orders could not be found. They may belong to another account.');
        throw new OrderError('network', err && err.code === 'UNAUTHORIZED' ? 'Your session has ended. Sign in again.' : 'Your order could not be loaded. Check your connection and try again.');
      });
    }
  };

  /* ---------- Cycle 4 Edge Functions: payment (notes/api/payment/) ---------- */

  var PAYMENT_ERRORS = {
    ORDER_NOT_FOUND: ['gone', 'These orders could not be found. They may belong to another account.'],
    ALREADY_PAID: ['paid', 'This order is already paid, so its payment method can’t change.'],
    ORDER_LOCKED: ['locked', 'This order is no longer waiting for payment (it’s being prepared, ready, cancelled or voided), so it can’t be changed or paid here.'],
    UNAUTHORIZED: ['auth', 'Your session has ended. Sign in again, then open My orders.'],
    FORBIDDEN: ['auth', 'Only buyer accounts can pay for orders.'],
    ACCOUNT_INACTIVE: ['auth', 'This account has been deactivated. Contact the Administrator.']
  };
  var PAYMENT_UNCERTAIN = ['NETWORK', 'RETRY_PAYMENT', 'INTERNAL_ERROR', 'AUTH_UNAVAILABLE'];

  function paymentError(fallback) {
    return function (err) {
      var code = err && err.code;
      if (PAYMENT_UNCERTAIN.indexOf(code) !== -1) throw new OrderError('uncertain', fallback);
      var known = PAYMENT_ERRORS[code];
      throw new OrderError(known ? known[0] : 'network', known ? known[1] : fallback);
    };
  }

  var paymentApi = {
    setPaymentMode: function (ids, mode) {
      return auth.callFunction('set-payment-mode', 'PATCH', { order_ids: ids, payment_mode: mode === 'online' ? 'online' : 'cash' })
        .then(function (rows) { return rows.map(fromOrder); },
          paymentError('Your choice couldn’t be confirmed because the connection dropped. Press the button again; it’s safe to repeat.'));
    },
    // Repeating it is safe: orders already paid online come back unchanged.
    payOnline: function (ids) {
      return auth.callFunction('simulate-online-payment', 'POST', { order_ids: ids })
        .then(function (rows) { return rows.map(fromOrder); },
          paymentError('The payment couldn’t be confirmed because the connection dropped. Press Pay again; you won’t be charged twice (no real money is used).'));
    }
  };

  /* ---------- Cycle 6 Edge Functions: My orders, tracking and cancelling (notes/api/tracking/) ---------- */

  var HISTORY_PAGE = 100;

  var trackingApi = {
    // Every active order plus `historyPages` × 100 of the newest past orders. Active orders come back on every
    // page, so results are de-duplicated by id. The array gets `hasMoreHistory` when an older page may exist.
    listMyOrders: function (historyPages) {
      var pages = Math.max(1, historyPages || 1);
      var calls = [];
      for (var p = 0; p < pages; p++) calls.push(auth.callFunction('list-my-orders?limit=' + HISTORY_PAGE + '&offset=' + (p * HISTORY_PAGE), 'GET'));
      return Promise.all(calls).then(function (results) {
        var seen = {};
        var out = [];
        results.forEach(function (rows) {
          (rows || []).forEach(function (r) { if (!seen[r.id]) { seen[r.id] = true; out.push(fromOrder(r)); } });
        });
        var lastPast = (results[results.length - 1] || []).filter(function (r) { return ['completed', 'cancelled', 'void'].indexOf(r.status) !== -1; });
        out.sort(function (a, b) { return b.createdAt.localeCompare(a.createdAt) || (b.id < a.id ? -1 : 1); });
        out.hasMoreHistory = lastPast.length === HISTORY_PAGE;
        return out;
      }, function (err) {
        throw new OrderError('network', err && err.code === 'UNAUTHORIZED' ? 'Your session has ended. Sign in again.' : 'Your orders could not be loaded. Check your connection.');
      });
    },

    // Repeating it is safe: an order that is already cancelled comes back unchanged and its stock is not returned twice.
    cancelOrder: function (id) {
      return auth.callFunction('cancel-order', 'POST', { order_id: id }).then(fromOrder, function (err) {
        var code = err && err.code;
        if (['NETWORK', 'RETRY_ORDER', 'INTERNAL_ERROR', 'AUTH_UNAVAILABLE'].indexOf(code) !== -1) {
          throw new OrderError('uncertain', 'The cancellation couldn’t be confirmed. Press Cancel order again; it’s safe to repeat.');
        }
        throw new OrderError(code === 'ORDER_LOCKED' ? 'locked' : code === 'ORDER_NOT_FOUND' ? 'gone' : 'network',
          code === 'ORDER_LOCKED' ? 'The stall has already started this order, so it can’t be cancelled any more.' :
          code === 'ORDER_NOT_FOUND' ? 'This order could not be found. The list was refreshed.' :
          code === 'UNAUTHORIZED' ? 'Your session has ended. Sign in again.' :
          code === 'ACCOUNT_INACTIVE' ? 'This account has been deactivated. Contact the Administrator.' :
          'The order could not be cancelled. Try again.');
      });
    }
  };

  // Every buyer feature is connected (Cycles 2, 3, 4 and 6). The direct-table code above predates the
  // Edge Functions rule and is never used; it can be deleted.
  var store = Object.assign(auth.notConnected(Object.assign({}, preview, supabaseStore)), catalogApi, orderApi, paymentApi, trackingApi);

  window.QuickieBuyerStore = {
    listStalls: store.listStalls,
    listItems: store.listItems,
    placeOrders: store.placeOrders,
    getOrders: store.getOrders,
    setPaymentMode: store.setPaymentMode,
    payOnline: store.payOnline,
    listMyOrders: store.listMyOrders,
    cancelOrder: store.cancelOrder,
    paymentReady: true, // Cycle 4 connected: payment choice, simulated online payment and QR codes
    OrderError: OrderError
  };
})();
