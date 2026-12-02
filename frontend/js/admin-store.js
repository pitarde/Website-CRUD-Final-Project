/*
 * Administrator data (window.QuickieAdminStore).
 *
 *   listAccounts()  -> [{ id, username, fullName, role, isActive, createdAt, stall: { id, name, isOpen } | null }]
 *   createStallClient({ fullName, username, password, stallName })
 *   updateAccount(id, { fullName, stallName, password })   password optional (reset)
 *   setActive(id, isActive)   deactivating a Stall Client also hides its stall from buyers
 *   getSettings() / saveSettings({ gracePeriodMinutes })
 *   listAllOrdersSince(iso)  -> every stall's orders (for the dashboard and analytics)
 */
(function () {
  'use strict';

  var auth = window.QuickieAuth;

  function AdminError(code, message) { this.name = 'AdminError'; this.code = code; this.message = message; }
  AdminError.prototype = Object.create(Error.prototype);

  var USERNAME_RULE = window.QuickieAuth.USERNAME_RULE; // one rule for sign-up and admin-created accounts

  function cleanName(s) { return String(s || '').trim().replace(/\s+/g, ' '); }

  /* ---------- Preview mode ---------- */

  var pdb = window.QuickiePreviewDB;

  function publicAccount(a, db) {
    var stall = a.role === 'stall' ? db.stalls.filter(function (s) { return s.ownerUsername === a.username; })[0] : null;
    return {
      id: a.id, username: a.username, fullName: a.fullName, role: a.role, isActive: a.isActive,
      createdAt: a.createdAt, stall: stall ? { id: stall.id, name: stall.name, isOpen: stall.isOpen } : null
    };
  }

  function requireAccount(db, id) {
    var a = db.accounts.filter(function (x) { return x.id === id; })[0];
    if (!a) throw new AdminError('gone', 'This account no longer exists. Refresh the list.');
    return a;
  }

  var preview = {
    listAccounts: function () {
      return pdb.later(null, 200).then(function () {
        var db = pdb.read();
        return db.accounts.map(function (a) { return publicAccount(a, db); })
          .sort(function (a, b) { return b.createdAt.localeCompare(a.createdAt); });
      });
    },

    createStallClient: function (input) {
      return pdb.later(null, 400).then(function () {
        var db = pdb.read();
        var username = String(input.username || '').trim().toLowerCase();
        var stallName = cleanName(input.stallName);
        if (db.accounts.some(function (a) { return a.username === username; })) throw new AdminError('username', 'That username is already taken. Choose another.');
        if (db.stalls.some(function (s) { return s.name.toLowerCase() === stallName.toLowerCase(); })) throw new AdminError('stall', 'A stall with that name already exists.');
        var now = new Date().toISOString();
        var account = { id: 'acct-' + username, username: username, password: input.password, fullName: cleanName(input.fullName), role: 'stall', isActive: true, createdAt: now };
        db.accounts.push(account);
        db.stalls.push({ id: 'stall-' + pdb.uid(), ownerUsername: username, name: stallName, tagline: '', prepMin: null, prepMax: null, isOpen: false, isActive: true });
        pdb.write(db);
        return publicAccount(account, db);
      });
    },

    updateAccount: function (id, patch) {
      return pdb.later(null, 300).then(function () {
        var db = pdb.read();
        var a = requireAccount(db, id);
        if (patch.fullName !== undefined) a.fullName = cleanName(patch.fullName);
        if (patch.password) a.password = patch.password;
        if (patch.stallName !== undefined && a.role === 'stall') {
          var name = cleanName(patch.stallName);
          var stall = db.stalls.filter(function (s) { return s.ownerUsername === a.username; })[0];
          if (db.stalls.some(function (s) { return s !== stall && s.name.toLowerCase() === name.toLowerCase(); })) throw new AdminError('stall', 'A stall with that name already exists.');
          if (stall) stall.name = name;
        }
        pdb.write(db);
        return publicAccount(a, db);
      });
    },

    setActive: function (id, isActive) {
      return pdb.later(null, 300).then(function () {
        var db = pdb.read();
        var a = requireAccount(db, id);
        var session = auth.getSession();
        if (session && session.username === a.username) throw new AdminError('self', 'You can’t deactivate the account you’re signed in with.');
        a.isActive = Boolean(isActive);
        if (a.role === 'stall') {
          db.stalls.forEach(function (s) {
            if (s.ownerUsername === a.username) { s.isActive = a.isActive; if (!a.isActive) s.isOpen = false; }
          });
        }
        pdb.write(db);
        return publicAccount(a, db);
      });
    },

    getSettings: function () {
      return pdb.later(null, 150).then(function () { return { gracePeriodMinutes: pdb.gracePeriodMinutes(pdb.read()) }; });
    },

    saveSettings: function (s) {
      return pdb.later(null, 300).then(function () {
        var db = pdb.read();
        db.settings = db.settings || {};
        db.settings.gracePeriodMinutes = s.gracePeriodMinutes;
        pdb.write(db);
        return { gracePeriodMinutes: db.settings.gracePeriodMinutes };
      });
    },

    listAllOrdersSince: function (sinceIso, untilIso) {
      return pdb.later(null, 200).then(function () {
        var db = pdb.read();
        pdb.sweepExpired(db);
        return pdb.copy(db.orders.filter(function (o) { return o.createdAt >= sinceIso; }));
      });
    },

    listStalls: function () {
      return pdb.later(null, 100).then(function () { return pdb.copy(db0().stalls); });
    }
  };
  function db0() { return pdb.read(); }

  /* ---------- Edge Functions ---------- */

  function mapError(err, fallback) {
    if (err instanceof AdminError) return err;
    var code = err && err.code || 'network';
    var message = err && err.message;
    if (code === 'USERNAME_TAKEN') return new AdminError('username', message || 'That username is already taken. Choose another.');
    if (code === 'STALL_NAME_TAKEN') return new AdminError('stall', message || 'A stall with that name already exists.');
    if (code === 'PROTECTED_ACCOUNT') return new AdminError(code, message || 'That administrator account cannot be changed.');
    if (code === 'PASSWORD_RESET_FAILED') return new AdminError(code, message || 'The names were saved, but the password reset was not confirmed. Refresh and try again.');
    if (code === 'INVALID_GRACE') return new AdminError(code, message || 'Enter a whole number of minutes from 5 to 120.');
    return new AdminError(code, message || fallback);
  }

  function withError(promise, fallback) { return promise.catch(function (err) { throw mapError(err, fallback); }); }

  function query(endpoint, params) {
    var qs = Object.keys(params || {}).map(function (key) {
      return encodeURIComponent(key) + '=' + encodeURIComponent(params[key]);
    }).join('&');
    return endpoint + (qs ? '?' + qs : '');
  }

  function paged(endpoint, params) {
    var size = 200;
    var all = [];
    var seen = Object.create(null);
    function next(offset) {
      return auth.callFunction(query(endpoint, Object.assign({}, params || {}, { limit: size, offset: offset })), 'GET')
        .then(function (rows) {
          rows = rows || [];
          rows.forEach(function (row) {
            if (!row.id || !seen[row.id]) {
              if (row.id) seen[row.id] = true;
              all.push(row);
            }
          });
          return rows.length === size ? next(offset + size) : all;
        });
    }
    return next(0);
  }

  function fromAccount(r) {
    return {
      id: r.id, username: r.username, fullName: r.full_name, role: r.role,
      isActive: r.is_active, createdAt: r.created_at,
      stall: r.stall ? { id: r.stall.id, name: r.stall.name, isOpen: r.stall.is_open, isActive: r.stall.is_active } : null
    };
  }

  function fromOrder(r) {
    return {
      id: r.id, number: r.order_number, stallId: r.stall_id, stallName: r.stall_name,
      buyerUsername: r.buyer_id, status: r.status, paymentMode: r.payment_mode,
      paymentStatus: r.payment_status, total: Number(r.total), createdAt: r.created_at,
      completedAt: r.completed_at, voidedAt: r.voided_at, paidAt: r.paid_at,
      items: (r.items || []).map(function (i) {
        return { foodItemId: i.food_item_id, name: i.name, quantity: i.quantity, unitPrice: Number(i.unit_price) };
      })
    };
  }

  var adminApi = {
    listAccounts: function () {
      return withError(paged('admin-accounts').then(function (rows) { return rows.map(fromAccount); }), 'Accounts could not be loaded.');
    },
    createStallClient: function (input) {
      return withError(auth.callFunction('admin-accounts', 'POST', {
        action: 'create_stall_client', full_name: cleanName(input.fullName),
        username: String(input.username).trim().toLowerCase(), password: input.password,
        stall_name: cleanName(input.stallName)
      }).then(fromAccount), 'The account could not be created.');
    },
    updateAccount: function (id, patch) {
      var names = auth.callFunction('admin-accounts', 'POST', {
        action: 'update_account', id: id, full_name: cleanName(patch.fullName),
        stall_name: patch.stallName == null ? null : cleanName(patch.stallName), password: null
      }).then(fromAccount);
      if (!patch.password) return withError(names, 'The account could not be updated.');
      return withError(names.then(function (account) {
        return auth.callFunction('admin-accounts', 'POST', {
          action: 'reset_password', id: id, password: patch.password
        }).then(fromAccount);
      }), 'The account could not be updated.');
    },
    setActive: function (id, isActive) {
      return withError(auth.callFunction('admin-accounts', 'POST', {
        action: 'set_active', id: id, is_active: Boolean(isActive)
      }).then(fromAccount), 'The account status could not be changed.');
    },
    getSettings: function () {
      return withError(auth.callFunction('admin-settings', 'GET').then(function (r) {
        return { gracePeriodMinutes: Number(r.grace_period_minutes) };
      }), 'Settings could not be loaded.');
    },
    saveSettings: function (s) {
      return withError(auth.callFunction('admin-settings', 'PATCH', {
        grace_period_minutes: s.gracePeriodMinutes
      }).then(function (r) { return { gracePeriodMinutes: Number(r.grace_period_minutes) }; }), 'The setting could not be saved.');
    },
    listAllOrdersSince: function (sinceIso, untilIso) {
      return withError(paged('admin-orders', { since: sinceIso, until: untilIso || new Date().toISOString() })
        .then(function (rows) { return rows.map(fromOrder); }), 'Orders could not be loaded.');
    },
    listStalls: function () {
      return withError(paged('admin-stalls').then(function (rows) {
        return rows.map(function (r) {
          return { id: r.id, name: r.name, isOpen: r.is_open, isActive: r.is_active, prepMin: r.prep_min, prepMax: r.prep_max };
        });
      }), 'Stalls could not be loaded.');
    }
  };

  var store = auth.usesSupabase ? adminApi : preview;
  window.QuickieAdminStore = {
    listAccounts: store.listAccounts,
    createStallClient: store.createStallClient,
    updateAccount: store.updateAccount,
    setActive: store.setActive,
    getSettings: store.getSettings,
    saveSettings: store.saveSettings,
    listAllOrdersSince: store.listAllOrdersSince,
    listStalls: store.listStalls,
    USERNAME_RULE: USERNAME_RULE,
    AdminError: AdminError
  };
})();

