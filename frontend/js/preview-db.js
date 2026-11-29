/*
 * PREVIEW MODE ONLY (window.QuickiePreviewDB).
 * One small "database" in this browser's localStorage, shared by the stall and buyer pages,
 * so a buyer's order shows up for the stall and reserved stock goes down on the stall's menu.
 * Not used when Supabase is connected.
 */
(function () {
  'use strict';

  var KEY = 'quickie.preview.db';
  var VERSION = 5; // 3: sample order history; 4: accounts; 5: 60 days of history and 12 sample buyers (for analytics)
  var SAMPLE_BUYERS = 12;

  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function sampleImage(emoji, from, to) {
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + from + '"/>' +
      '<stop offset="1" stop-color="' + to + '"/></linearGradient></defs>' +
      '<rect width="400" height="300" fill="url(#g)"/>' +
      '<text x="200" y="185" font-size="120" text-anchor="middle">' + emoji + '</text></svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  function seed() {
    var now = Date.now();
    var day = 86400000;
    var stalls = [
      { id: 'stall-grill', ownerUsername: 'stall', name: 'Grill Station', tagline: 'Rice meals · Snacks', prepMin: 10, prepMax: 15, isOpen: true, isActive: true },
      { id: 'stall-brew', ownerUsername: 'brew', name: 'Bean & Brew', tagline: 'Coffee · Pastries', prepMin: 5, prepMax: 10, isOpen: true, isActive: true },
      { id: 'stall-canteen', ownerUsername: 'canteen', name: 'South Canteen', tagline: 'Filipino meals · Drinks', prepMin: 15, prepMax: 20, isOpen: true, isActive: true },
      { id: 'stall-sweets', ownerUsername: 'sweets', name: 'Sweet Corner', tagline: 'Desserts · Shakes', prepMin: 5, prepMax: 10, isOpen: false, isActive: true }
    ];
    function item(stallId, category, name, description, price, quantity, emoji, from, to, ageDays, archived) {
      var created = new Date(now - ageDays * day).toISOString();
      return {
        id: uid(), stallId: stallId, category: category, name: name, description: description, price: price,
        quantity: quantity, imageUrl: sampleImage(emoji, from, to), isArchived: Boolean(archived),
        createdAt: created, updatedAt: created
      };
    }
    var items = [
      item('stall-grill', 'Rice meals', 'Chicken Rice Bowl', 'Grilled chicken, garlic rice, egg, and house sauce.', 85, 24, '🍗', '#FFE0B8', '#FFC982', 2),
      item('stall-grill', 'Rice meals', 'Beef Tapa Meal', 'Sweet-savory tapa, garlic rice, fried egg, and atsara.', 95, 8, '🥩', '#FBC9B8', '#ED8F76', 3),
      item('stall-grill', 'Snacks', 'Crispy Fries', 'Golden fries with your choice of cheese or barbecue dip.', 45, 3, '🍟', '#FFEBA5', '#F7CF63', 12),
      item('stall-grill', 'Drinks', 'Iced Calamansi Tea', 'Fresh calamansi tea served chilled over ice.', 35, 0, '🥤', '#D7F2D9', '#A9DDAF', 20),
      item('stall-grill', 'Rice meals', 'Pork Sisig Rice', 'Sizzling pork sisig with egg and garlic rice.', 90, 15, '🍳', '#FFD9C2', '#F4A77E', 25),
      item('stall-grill', 'Snacks', 'Banana Cue', 'Caramelized saba on a stick.', 20, 2, '🍌', '#FFF1B8', '#F2D35B', 30),
      item('stall-grill', 'Desserts', 'Halo-Halo', 'Shaved ice with sweet beans, fruit, leche flan, and ube.', 60, 0, '🍧', '#E8D9FF', '#C3A6F2', 60, true),
      item('stall-grill', 'Rice meals', 'Spaghetti', 'Sweet-style spaghetti with hotdog slices and cheese.', 55, 10, '🍝', '#FFD6CC', '#F29C85', 45, true),

      item('stall-brew', 'Drinks', 'Iced Coffee', 'Cold brew with milk and brown sugar syrup.', 65, 30, '🧋', '#E9D8C4', '#C9A27E', 4),
      item('stall-brew', 'Drinks', 'Hot Chocolate', 'Rich tablea chocolate, served hot.', 50, 18, '☕', '#E3CDB8', '#B98A62', 6),
      item('stall-brew', 'Snacks', 'Ensaymada', 'Soft buttered brioche with sugar and cheese.', 35, 12, '🥐', '#FFF1D2', '#F2CF8C', 8),
      item('stall-brew', 'Snacks', 'Ham & Cheese Sandwich', 'Toasted pandesal with ham and melted cheese.', 55, 4, '🥪', '#FFE7C7', '#F4C27F', 10),

      item('stall-canteen', 'Rice meals', 'Pork Adobo with Rice', 'Classic soy-vinegar adobo with steamed rice.', 75, 20, '🍛', '#F6D9C2', '#DFA57C', 3),
      item('stall-canteen', 'Rice meals', 'Chicken Tinola', 'Ginger chicken soup with papaya and rice.', 70, 9, '🍲', '#E6F0C8', '#BBD47E', 5),
      item('stall-canteen', 'Rice meals', 'Pancit Canton', 'Stir-fried noodles with vegetables and pork.', 50, 14, '🍜', '#FFE3B3', '#F5BD5C', 7),
      item('stall-canteen', 'Drinks', 'Buko Juice', 'Fresh young coconut juice.', 30, 25, '🥥', '#E3F3E4', '#A7D6AA', 9),

      item('stall-sweets', 'Desserts', 'Leche Flan', 'Silky caramel custard.', 40, 10, '🍮', '#FFEAB8', '#F2C661', 6),
      item('stall-sweets', 'Drinks', 'Mango Shake', 'Ripe Guimaras mango blended with ice.', 60, 15, '🥭', '#FFE0A3', '#F7B64C', 6)
    ];
    var history = sampleHistory(stalls, items, now);
    return {
      version: VERSION, accounts: seedAccounts(now), stalls: stalls, items: items, orders: history.orders,
      nextOrderNumber: history.nextNumber, settings: { gracePeriodMinutes: 30 }
    };
  }

  // PREVIEW ONLY: demo logins, all with the password from config.js. Supabase Auth replaces this.
  function seedAccounts(now) {
    var day = 86400000;
    var demo = ((window.QUICKIE_CONFIG || {}).demoAccounts || []).map(function (a, i) {
      return {
        id: 'acct-' + a.username, username: a.username, password: a.password, fullName: a.fullName,
        role: a.role, isActive: a.isActive !== false, createdAt: new Date(now - (30 - i) * day).toISOString()
      };
    });
    var pw = (demo[0] && demo[0].password) || 'quickie123';
    function acct(username, fullName, role, ageDays) {
      return { id: 'acct-' + username, username: username, password: pw, fullName: fullName, role: role, isActive: true, createdAt: new Date(now - ageDays * day).toISOString() };
    }
    var samples = [];
    for (var n = 1; n <= SAMPLE_BUYERS; n++) samples.push(acct('sample' + n, 'Sample buyer ' + n, 'buyer', 3 + n * 3));
    return demo.concat([
      acct('brew', 'Bean & Brew Client', 'stall', 25),
      acct('canteen', 'South Canteen Client', 'stall', 22),
      acct('sweets', 'Sweet Corner Client', 'stall', 12)
    ]).concat(samples);
  }

  // 60 days of finished sample orders (before today) so the sales report and the 30-day analytics comparison have data.
  // Buyers are labelled "Sample buyer", so they never show in a demo buyer's My orders.
  function sampleHistory(stalls, items, now) {
    var seed = 7;
    function rand() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
    var orders = [];
    var number = 1001;
    var startOfToday = new Date(now); startOfToday.setHours(0, 0, 0, 0);
    for (var daysAgo = 60; daysAgo >= 1; daysAgo--) {
      stalls.forEach(function (stall) {
        var menu = items.filter(function (i) { return i.stallId === stall.id && !i.isArchived; });
        if (!menu.length) return;
        var count = 3 + Math.floor(rand() * (stall.id === 'stall-grill' ? 7 : 4));
        for (var n = 0; n < count; n++) {
          var hour = 7 + Math.floor(rand() * 12);
          var created = new Date(startOfToday.getTime() - daysAgo * 86400000 + hour * 3600000 + Math.floor(rand() * 60) * 60000);
          var lines = [];
          var kinds = 1 + Math.floor(rand() * 2);
          for (var k = 0; k < kinds; k++) {
            var it = menu[Math.floor(rand() * menu.length)];
            if (lines.some(function (l) { return l.foodItemId === it.id; })) continue;
            lines.push({ foodItemId: it.id, name: it.name, quantity: 1 + Math.floor(rand() * 2), unitPrice: it.price });
          }
          var total = lines.reduce(function (s, l) { return s + l.unitPrice * l.quantity; }, 0);
          var roll = rand();
          var status = roll < 0.84 ? 'completed' : roll < 0.93 ? 'cancelled' : 'void';
          var online = rand() < 0.35;
          var done = new Date(created.getTime() + (15 + Math.floor(rand() * 20)) * 60000).toISOString();
          var buyerNo = 1 + Math.floor(rand() * SAMPLE_BUYERS);
          orders.push({
            id: uid(), number: 'Q-' + (number++), buyerUsername: 'sample' + buyerNo, buyerName: 'Sample buyer ' + buyerNo,
            stallId: stall.id, stallName: stall.name, status: status,
            paymentMode: online ? 'online' : 'cash',
            paymentStatus: status === 'completed' ? (online ? 'paid_online' : 'paid_cash') : (online ? 'paid_online' : 'unpaid'),
            pickupTime: null, qrToken: uid(), total: total, items: lines, createdAt: created.toISOString(),
            readyAt: status === 'cancelled' ? null : done, completedAt: status === 'completed' ? done : null,
            voidedAt: status === 'completed' ? null : done
          });
        }
      });
    }
    return { orders: orders, nextNumber: number };
  }

  function read() {
    var raw = localStorage.getItem(KEY);
    if (raw) {
      try {
        var db = JSON.parse(raw);
        if (db && db.version === VERSION) return db;
      } catch (e) { /* reseed below */ }
    }
    var fresh = seed();
    write(fresh);
    return fresh;
  }

  function write(db) {
    try {
      localStorage.setItem(KEY, JSON.stringify(db));
    } catch (e) {
      var error = new Error('This browser is out of storage space. Remove some photos and try again.');
      error.name = 'StoreError';
      throw error;
    }
  }

  function reset() { localStorage.removeItem(KEY); }

  function gracePeriodMinutes(db) {
    return (db.settings && db.settings.gracePeriodMinutes) || 30;
  }

  // Claim deadline: grace period after Ready for Pickup, or after the pickup time if that is later.
  function claimDeadline(order, db) {
    if (!order.readyAt) return null;
    var start = new Date(order.readyAt).getTime();
    if (order.pickupTime) start = Math.max(start, new Date(order.pickupTime).getTime());
    return new Date(start + gracePeriodMinutes(db) * 60000).toISOString();
  }

  // Voids Ready orders past their claim deadline and returns their reserved stock.
  // The real system does this on the server; preview mode runs it whenever orders are read.
  function sweepExpired(db) {
    var now = Date.now();
    var changed = false;
    db.orders.forEach(function (o) {
      if (o.status !== 'ready' || !o.claimDeadline || new Date(o.claimDeadline).getTime() > now) return;
      o.status = 'void';
      o.voidedAt = new Date().toISOString();
      (o.items || []).forEach(function (line) {
        var item = db.items.filter(function (i) { return i.id === line.foodItemId; })[0];
        if (item) item.quantity += line.quantity;
      });
      changed = true;
    });
    if (changed) write(db);
    return changed;
  }

  function later(value, ms) { return new Promise(function (resolve) { setTimeout(function () { resolve(value); }, ms || 250); }); }
  function copy(value) { return JSON.parse(JSON.stringify(value)); }

  window.QuickiePreviewDB = {
    read: read, write: write, reset: reset, uid: uid, later: later, copy: copy,
    claimDeadline: claimDeadline, sweepExpired: sweepExpired, gracePeriodMinutes: gracePeriodMinutes
  };
})();
