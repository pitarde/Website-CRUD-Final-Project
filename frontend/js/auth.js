/*
 * Quickie authentication (window.QuickieAuth), Module 1.
 *
 * Follows Emmanuel's Cycle 1 API record (notes/api/authentication/):
 * - Supabase Auth for sign-up, sign-in, password change and sign-out (username -> <username>@quickie.local).
 * - The get-profile and update-profile Edge Functions for the account's profile. No direct table access.
 * - The Supabase session is the source of truth. The cached copy in quickie.session only speeds up navigation;
 *   every protected page calls guardPage(), which checks the session and the profile on the server.
 */
(function () {
  'use strict';

  var SESSION_KEY = 'quickie.session';   // cached profile for navigation only
  var REMEMBER_KEY = 'quickie.remember'; // '1' keeps the Supabase session in localStorage
  var SUPABASE_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
  var ROLE_HOME = {
    admin: 'admin/index.html',
    stall: 'stall/index.html',
    buyer: 'buyer/index.html'
  };
  var ROLE_LABEL = { admin: 'Administrator', stall: 'Stall Client', buyer: 'Buyer' };

  // Same rule as the back end's registration trigger: 3 to 32 characters, starts with a letter or number,
  // then letters, numbers, underscores or hyphens.
  var USERNAME_RULE = /^[a-z0-9][a-z0-9_-]{2,31}$/;
  var PASSWORD_MIN = 8;

  var config = window.QUICKIE_CONFIG || {};
  var usesSupabase = Boolean(config.supabaseUrl && config.supabaseAnonKey);
  var clientPromise = null;

  function AuthError(code, message) {
    this.name = 'AuthError';
    // invalid | inactive | no-role | network | taken | not-configured | signed-out | weak-password | reauth
    this.code = code;
    this.message = message || code;
  }
  AuthError.prototype = Object.create(Error.prototype);

  function emailFor(username) { return username + '@' + (config.usernameEmailDomain || 'quickie.local'); }
  function remembered() { return window.localStorage.getItem(REMEMBER_KEY) === '1'; }

  /* ---------- Supabase client ---------- */

  // "Keep me signed in": the Supabase session lives in localStorage when remembered, otherwise in sessionStorage
  // (gone when the browser closes). Reads check both so an existing session is always found.
  var authStorage = {
    getItem: function (key) { return window.sessionStorage.getItem(key) || window.localStorage.getItem(key); },
    setItem: function (key, value) {
      var keep = remembered();
      (keep ? window.localStorage : window.sessionStorage).setItem(key, value);
      (keep ? window.sessionStorage : window.localStorage).removeItem(key);
    },
    removeItem: function (key) { window.sessionStorage.removeItem(key); window.localStorage.removeItem(key); }
  };

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = src;
      script.onload = resolve;
      script.onerror = function () { reject(new AuthError('network', 'Could not load ' + src)); };
      document.head.appendChild(script);
    });
  }

  function getClient() {
    if (!usesSupabase) return Promise.reject(new AuthError('not-configured'));
    if (!clientPromise) {
      clientPromise = (window.supabase ? Promise.resolve() : loadScript(SUPABASE_CDN)).then(function () {
        return window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey, {
          auth: { storage: authStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
        });
      });
      clientPromise.catch(function () { clientPromise = null; });
    }
    return clientPromise;
  }

  function asAuthError(error) {
    return error instanceof AuthError ? error : new AuthError('network', error && error.message);
  }

  /* ---------- Cached profile (navigation only) ---------- */

  function saveSession(session) {
    var keep = remembered();
    (keep ? window.localStorage : window.sessionStorage).setItem(SESSION_KEY, JSON.stringify(session));
    (keep ? window.sessionStorage : window.localStorage).removeItem(SESSION_KEY);
  }

  function getSession() {
    var raw = window.sessionStorage.getItem(SESSION_KEY) || window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    try {
      var session = JSON.parse(raw);
      return ROLE_HOME[session.role] ? session : null;
    } catch (e) {
      return null;
    }
  }

  function clearSession() {
    window.sessionStorage.removeItem(SESSION_KEY);
    window.localStorage.removeItem(SESSION_KEY);
  }

  function sessionFrom(profile) {
    return { username: profile.username, fullName: profile.full_name, role: profile.role, signedInAt: new Date().toISOString() };
  }

  /* ---------- Profile (get-profile / update-profile Edge Functions) ---------- */

  // Maps an Edge Function failure to an AuthError code using its HTTP status (see notes/api/api-standards.md).
  function functionError(res) {
    var status = res.error && res.error.context && res.error.context.status;
    var code = status === 401 ? 'signed-out' : status === 403 ? 'inactive' : status === 404 ? 'no-role' : status === 400 ? 'invalid-input' : 'network';
    return new AuthError(code, res.error && res.error.message);
  }

  function fetchProfile(sb) {
    return sb.functions.invoke('get-profile', { method: 'GET' }).then(function (res) {
      if (!res.error && res.data && res.data.success && res.data.data) return res.data.data;
      throw functionError(res);
    });
  }

  function updateProfile(fullName) {
    return getClient().then(function (sb) {
      return sb.functions.invoke('update-profile', { method: 'PATCH', body: { full_name: fullName } });
    }).then(function (res) {
      if (res.error || !res.data || !res.data.success) throw functionError(res);
      var profile = res.data.data;
      saveSession(sessionFrom(profile));
      return profile;
    }).catch(function (e) { throw asAuthError(e); });
  }

  function getProfile() {
    return getClient().then(fetchProfile).catch(function (e) { throw asAuthError(e); });
  }

  /* ---------- Sign in / sign up ---------- */

  function signIn(username, password, remember) {
    var name = String(username || '').trim().toLowerCase();
    var sb;
    window.localStorage.setItem(REMEMBER_KEY, remember ? '1' : '0');
    return getClient().then(function (client) {
      sb = client;
      return sb.auth.signInWithPassword({ email: emailFor(name), password: password });
    }).then(function (result) {
      if (result.error) {
        var status = result.error.status;
        throw new AuthError(status === 400 || status === 401 ? 'invalid' : 'network', result.error.message);
      }
      return fetchProfile(sb).catch(function (e) {
        // Profile missing or account deactivated: don't leave a half signed-in session behind.
        return sb.auth.signOut().catch(function () {}).then(function () { throw e; });
      });
    }).then(function (profile) {
      if (profile.is_active === false || !ROLE_HOME[profile.role]) {
        var code = profile.is_active === false ? 'inactive' : 'no-role';
        return sb.auth.signOut().catch(function () {}).then(function () { throw new AuthError(code); });
      }
      var session = sessionFrom(profile);
      saveSession(session);
      return session;
    }).catch(function (e) { throw asAuthError(e); });
  }

  /* Buyer self sign-up. The back end always gives a new account the buyer role. */
  function signUp(input) {
    var fullName = String(input.fullName || '').trim().replace(/\s+/g, ' ');
    var username = String(input.username || '').trim().toLowerCase();
    var sb;
    window.localStorage.setItem(REMEMBER_KEY, '0');
    return getClient().then(function (client) {
      sb = client;
      return sb.auth.signUp({
        email: emailFor(username),
        password: input.password,
        options: { data: { full_name: fullName } } // the trigger takes the username from the email and sets role 'buyer'
      });
    }).then(function (result) {
      if (result.error) {
        var msg = String(result.error.message || '').toLowerCase();
        var taken = result.error.code === 'user_already_exists' || msg.indexOf('already') >= 0;
        var weak = result.error.code === 'weak_password' || msg.indexOf('password') >= 0;
        throw new AuthError(taken ? 'taken' : weak ? 'weak-password' : 'network', result.error.message);
      }
      if (!result.data.session) throw new AuthError('network', 'Email confirmation must be turned off for Quickie usernames.');
      return fetchProfile(sb).catch(function () {
        // The account exists; if the profile read fails, still continue as the buyer the trigger created.
        return { username: username, full_name: fullName, role: 'buyer', is_active: true };
      });
    }).then(function (profile) {
      var session = sessionFrom(profile);
      saveSession(session);
      return session;
    }).catch(function (e) { throw asAuthError(e); });
  }

  /* ---------- Password ---------- */

  function changePassword(newPassword) {
    return getClient().then(function (sb) {
      return sb.auth.updateUser({ password: newPassword });
    }).then(function (result) {
      if (!result.error) return;
      var msg = String(result.error.message || '').toLowerCase();
      var code = result.error.code === 'same_password' ? 'same-password' :
        result.error.code === 'weak_password' || msg.indexOf('should be') >= 0 ? 'weak-password' :
        result.error.code === 'reauthentication_needed' || msg.indexOf('reauth') >= 0 ? 'reauth' :
        result.error.status === 401 ? 'signed-out' : 'network';
      throw new AuthError(code, result.error.message);
    }).catch(function (e) { throw asAuthError(e); });
  }

  /* ---------- Sign out and page guards ---------- */

  /* Path from the current page to a role's home page. basePath is '' at the site root, '../' inside a role folder. */
  function homeFor(role, basePath) { return (basePath || '') + ROLE_HOME[role]; }

  function signOut(basePath, reason) {
    clearSession();
    var done = usesSupabase ? getClient().then(function (sb) { return sb.auth.signOut(); }).catch(function () {}) : Promise.resolve();
    return done.then(function () {
      window.localStorage.removeItem(REMEMBER_KEY);
      window.location.replace((basePath || '') + 'index.html' + (reason ? '?reason=' + encodeURIComponent(reason) : ''));
    });
  }

  /*
   * Fast check at the top of a role page, from the cached profile. Sends visitors who are signed out,
   * or signed in with another role, to the right place. guardPage() then confirms it with the server.
   */
  function requireRole(role, basePath) {
    var base = basePath === undefined ? '../' : basePath;
    var session = getSession();
    if (!session) {
      window.location.replace(base + 'index.html');
      return null;
    }
    if (role && session.role !== role) {
      window.location.replace(homeFor(session.role, base));
      return null;
    }
    return session;
  }

  /*
   * Protects a role page (role: 'admin' | 'stall' | 'buyer', or null for pages every role may open).
   *
   * Moving between pages: the account was already checked on an earlier page and its profile is cached,
   * so the page shows at once and the server check runs in the background. If the server says the session
   * has ended, the account is deactivated or the role changed, the visitor is sent away. The page's data is
   * safe either way: every Edge Function checks the token itself.
   * First page after opening the site (no cached profile): the page stays hidden behind
   * "Checking your account…" until the server answers.
   * Resolves with the server's profile; otherwise redirects.
   */
  function guardPage(role, basePath) {
    var base = basePath === undefined ? '../' : basePath;
    var body = document.body;
    var cached = getSession();
    var instant = Boolean(cached && (!role || cached.role === role));
    var check = null;

    if (instant) {
      body.hidden = false;
      showCycleNotice(base);
    } else {
      body.classList.add('is-checking');
      check = document.createElement('p');
      check.className = 'auth-check';
      check.setAttribute('role', 'status');
      check.textContent = 'Checking your account…';
      body.insertBefore(check, body.firstChild);
      body.hidden = false;
    }

    return getClient().then(function (sb) {
      return sb.auth.getSession().then(function (r) {
        if (!r.data || !r.data.session) throw new AuthError('signed-out');
        return fetchProfile(sb);
      });
    }).then(function (profile) {
      if (profile.is_active === false) throw new AuthError('inactive');
      if (!ROLE_HOME[profile.role]) throw new AuthError('no-role');
      var fresh = sessionFrom(profile);
      saveSession(fresh);
      if (role && profile.role !== role) {
        window.location.replace(homeFor(profile.role, base));
        return new Promise(function () {}); // leaving the page
      }
      if (cached && cached.fullName !== fresh.fullName) {
        document.querySelectorAll('[data-account-name]').forEach(function (el) { el.textContent = fresh.fullName; });
      }
      if (check) {
        body.classList.remove('is-checking');
        check.remove();
        showCycleNotice(base);
      }
      return profile;
    }).catch(function (e) {
      var err = asAuthError(e);
      if (err.code === 'network') {
        // Already showing: keep the page; its own data calls report the connection problem.
        if (!check) return null;
        check.className = 'auth-check is-error';
        check.setAttribute('role', 'alert');
        check.innerHTML = 'Your account couldn’t be checked because Quickie can’t be reached. <button type="button">Try again</button>';
        check.querySelector('button').addEventListener('click', function () { window.location.reload(); });
        throw err;
      }
      // signed-out, inactive, no-role, not-configured: back to the login page with the reason.
      signOut(base, err.code);
      return new Promise(function () {});
    });
  }

  /*
   * Calls one of Emmanuel's Edge Functions (notes/api/api-standards.md) and returns its `data`.
   * Failures reject with an Error carrying `status` (HTTP), `code` (e.g. CONFLICT, ITEM_NOT_FOUND) and the server's message.
   * name may include a query string, e.g. 'get-food-items?stall_id=…'. body may be an object (JSON) or FormData.
   */
  function callFunction(name, method, body) {
    var options = { method: method || 'GET' };
    if (body !== undefined) options.body = body;
    return getClient().then(function (sb) {
      return sb.functions.invoke(name, options);
    }).then(function (res) {
      if (!res.error && res.data && res.data.success) return res.data.data;
      var ctx = res.error && res.error.context;
      var read = ctx && typeof ctx.json === 'function' ? ctx.json().catch(function () { return null; }) : Promise.resolve(res.data);
      return read.then(function (detail) {
        var e = new Error((detail && detail.message) || (res.error && res.error.message) || 'Request failed');
        e.status = ctx && ctx.status;
        e.code = (detail && detail.error && detail.error.code) || (e.status === 401 ? 'UNAUTHORIZED' : 'NETWORK');
        throw e;
      });
    }, function (err) {
      var e = new Error((err && err.message) || 'Quickie can’t be reached.');
      e.code = err && err.code === 'not-configured' ? 'NOT_CONFIGURED' : 'NETWORK';
      throw e;
    });
  }

  /* Reads every page of a list endpoint (limit/offset, 1000 per page). */
  function callList(name) {
    var all = [];
    var sep = name.indexOf('?') === -1 ? '?' : '&';
    function page(offset) {
      return callFunction(name + sep + 'limit=1000&offset=' + offset, 'GET').then(function (rows) {
        all = all.concat(rows || []);
        return rows && rows.length === 1000 ? page(offset + 1000) : all;
      });
    }
    return page(0);
  }

  /*
   * Modules 2 to 9 have no back end yet (each comes in a later cycle as Edge Functions in notes/api/).
   * Their stores use this so pages show a clear message instead of sample data or a raw network error.
   */
  var NOT_CONNECTED = 'This part of Quickie isn’t connected to the back end yet. It comes in a later development cycle.';
  function notConnected(methods) {
    var out = {};
    Object.keys(methods).forEach(function (k) {
      out[k] = function () { var e = new Error(NOT_CONNECTED); e.code = 'not-connected'; return Promise.reject(e); };
    });
    return out;
  }

  // Role pages (body[data-role]) say up front that only sign-in and the account page are live.
  // A page sets data-connected="full" when all of it works, or data-notice="…" to say which part is still to come.
  function showCycleNotice(base) {
    var main = document.getElementById('main');
    var body = document.body;
    if (!main || !body.dataset.role || body.dataset.connected === 'full' || main.querySelector('.cycle-notice')) return;
    var p = document.createElement('p');
    p.className = 'cycle-notice';
    p.setAttribute('role', 'note');
    var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    p.innerHTML = body.dataset.notice ? '<strong>Back end in progress.</strong> ' + esc(body.dataset.notice) :
      '<strong>Back end in progress.</strong> Sign-in and <a href="' + base + 'account.html">Your account</a> are connected. ' +
      'This page’s data comes in a later development cycle, so it shows no data yet.';
    main.insertBefore(p, main.firstChild);
  }

  window.QuickieAuth = {
    notConnected: notConnected,
    callFunction: callFunction,
    callList: callList,
    signIn: signIn,
    signUp: signUp,
    signOut: signOut,
    getSession: getSession,
    getProfile: getProfile,
    updateProfile: updateProfile,
    changePassword: changePassword,
    homeFor: homeFor,
    requireRole: requireRole,
    guardPage: guardPage,
    roleLabel: function (role) { return ROLE_LABEL[role] || role; },
    getClient: getClient,
    usesSupabase: usesSupabase,
    USERNAME_RULE: USERNAME_RULE,
    PASSWORD_MIN: PASSWORD_MIN,
    AuthError: AuthError
  };
})();
