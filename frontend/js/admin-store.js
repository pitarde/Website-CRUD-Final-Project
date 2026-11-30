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

    listAllOrdersSince: function (sinceIso) {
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

  /* ---------- Supabase ---------- */
  // Creating users and resetting passwords need the service role, so they go through an Edge Function
  // named "admin-accounts" (see notes/02-modules-plan.md, Module 8 contract). Reads and simple updates use RLS for the admin role.

  function check(res, message) { if (res.error) throw new AdminError('network', message); return res.data; }

  var supabaseStore = {
    listAccounts: function () {
      return auth.getClient().then(function (sb) {
        return sb.from('profiles').select('id, username, full_name, role, is_active, created_at, stalls(id, name, is_open)').order('created_at', { ascending: false });
      }).then(function (res) {
        return check(res, 'Accounts could not be loaded.').map(function (r) {
          var s = Array.isArray(r.stalls) ? r.stalls[0] : r.stalls;
          return { id: r.id, username: r.username, fullName: r.full_name, role: r.role, isActive: r.is_active, createdAt: r.created_at, stall: s ? { id: s.id, name: s.name, isOpen: s.is_open } : null };
        });
      });
    },
    createStallClient: function (input) {
      return auth.getClient().then(function (sb) {
        return sb.functions.invoke('admin-accounts', { body: { action: 'create_stall_client', full_name: cleanName(input.fullName), username: String(input.username).trim().toLowerCase(), password: input.password, stall_name: cleanName(input.stallName) } });
      }).then(function (res) {
        if (res.error) throw new AdminError('network', (res.data && res.data.message) || 'The account could not be created. The username or stall name may already be taken.');
        return res.data;
      });
    },
    updateAccount: function (id, patch) {
      return auth.getClient().then(function (sb) {
        return sb.functions.invoke('admin-accounts', { body: { action: 'update_account', id: id, full_name: patch.fullName, stall_name: patch.stallName, password: patch.password || null } });
      }).then(function (res) {
        if (res.error) throw new AdminError('network', 'The account could not be updated.');
        return res.data;
      });
    },
    setActive: function (id, isActive) {
      return auth.getClient().then(function (sb) {
        return sb.rpc('admin_set_account_active', { p_profile_id: id, p_active: Boolean(isActive) });
      }).then(function (res) { check(res, 'The account status could not be changed.'); });
    },
    getSettings: function () {
      return auth.getClient().then(function (sb) { return sb.from('settings').select('key, value').eq('key', 'grace_period_minutes').single(); })
        .then(function (res) { var r = check(res, 'Settings could not be loaded.'); return { gracePeriodMinutes: Number(r.value) }; });
    },
    saveSettings: function (s) {
      return auth.getClient().then(function (sb) { return sb.from('settings').update({ value: String(s.gracePeriodMinutes) }).eq('key', 'grace_period_minutes'); })
        .then(function (res) { check(res, 'The setting could not be saved.'); return s; });
    },
    listAllOrdersSince: function (sinceIso) {
      return auth.getClient().then(function (sb) {
        return sb.from('orders').select('id, order_number, stall_id, buyer_id, status, payment_mode, payment_status, total, created_at, completed_at, voided_at, stalls(name), order_items(quantity, unit_price, food_items(name))').gte('created_at', sinceIso);
      }).then(function (res) {
        return check(res, 'Orders could not be loaded.').map(function (r) {
          return {
            id: r.id, number: r.order_number, stallId: r.stall_id, stallName: r.stalls ? r.stalls.name : '', buyerUsername: r.buyer_id,
            status: r.status, paymentMode: r.payment_mode, paymentStatus: r.payment_status, total: Number(r.total),
            createdAt: r.created_at, completedAt: r.completed_at, voidedAt: r.voided_at,
            items: (r.order_items || []).map(function (i) { return { name: i.food_items ? i.food_items.name : 'Item', quantity: i.quantity, unitPrice: Number(i.unit_price) }; })
          };
        });
      });
    },
    listStalls: function () {
      return auth.getClient().then(function (sb) { return sb.from('stalls').select('id, name, is_open, is_active, prep_min'); })
        .then(function (res) { return check(res, 'Stalls could not be loaded.').map(function (r) { return { id: r.id, name: r.name, isOpen: r.is_open, isActive: r.is_active, prepMin: r.prep_min }; }); });
    }
  };

  // The direct-table code above predates the Edge Functions rule (notes/api/README.md); it is replaced module by module.
  var store = auth.usesSupabase ? auth.notConnected(Object.assign({}, preview, supabaseStore)) : preview;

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
