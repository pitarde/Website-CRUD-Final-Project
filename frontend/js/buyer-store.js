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

  // Browsing uses Cycle 2. Ordering, payment and tracking (Cycles 3, 4, 6) are not connected yet; the
  // direct-table code above predates the Edge Functions rule and is replaced when those cycles are documented.
  var store = Object.assign(auth.notConnected(Object.assign({}, preview, supabaseStore)), catalogApi);

  window.QuickieBuyerStore = {
    listStalls: store.listStalls,
    listItems: store.listItems,
    placeOrders: store.placeOrders,
    getOrders: store.getOrders,
    setPaymentMode: store.setPaymentMode,
    payOnline: store.payOnline,
    listMyOrders: store.listMyOrders,
    cancelOrder: store.cancelOrder,
    OrderError: OrderError
  };
})();
