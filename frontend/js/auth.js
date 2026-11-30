/*
 * Quickie authentication helper (window.QuickieAuth).
 *
 * One login page for every role. signIn() checks the username and password, reads the
 * account's role, and the caller sends the user to that role's home page.
 * Role checks here only control navigation; Supabase Row Level Security protects the data.
 */
(function () {
  'use strict';

  var SESSION_KEY = 'quickie.session';
  var SUPABASE_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
  var ROLE_HOME = {
    admin: 'admin/index.html',
    stall: 'stall/index.html',
    buyer: 'buyer/index.html'
  };
  var ROLE_LABEL = { admin: 'Administrator', stall: 'Stall Client', buyer: 'Buyer' };

  var config = window.QUICKIE_CONFIG || {};
  var usesSupabase = Boolean(config.supabaseUrl && config.supabaseAnonKey);
  var clientPromise = null;

  function AuthError(code, message) {
    this.name = 'AuthError';
    this.code = code; // invalid | inactive | no-role | network | taken (sign-up)
    this.message = message || code;
  }
  AuthError.prototype = Object.create(Error.prototype);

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
    if (!clientPromise) {
      clientPromise = (window.supabase ? Promise.resolve() : loadScript(SUPABASE_CDN)).then(function () {
        return window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey);
      });
      clientPromise.catch(function () { clientPromise = null; });
    }
    return clientPromise;
  }

  function storage(remember) { return remember ? window.localStorage : window.sessionStorage; }

  function saveSession(session, remember) {
    storage(remember).setItem(SESSION_KEY, JSON.stringify(session));
    storage(!remember).removeItem(SESSION_KEY);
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

  function wait(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }

  function signInWithSupabase(username, password) {
    var sb;
    return getClient().then(function (client) {
      sb = client;
      return sb.auth.signInWithPassword({
        email: username + '@' + (config.usernameEmailDomain || 'quickie.local'),
        password: password
      });
    }).then(function (result) {
      if (result.error) {
        var status = result.error.status;
        throw new AuthError(status === 400 || status === 401 ? 'invalid' : 'network', result.error.message);
      }
      // The browser has no direct access to profiles; the get-profile Edge Function returns the caller's own row.
      // See notes/api/authentication/get-profile.md.
      return sb.functions.invoke('get-profile', { method: 'GET' }).then(function (res) {
        if (!res.error && res.data && res.data.success) return res.data.data;
        var status = res.error && res.error.context && res.error.context.status;
        var code = status === 403 ? 'inactive' : status === 404 ? 'no-role' : 'network';
        return sb.auth.signOut().then(function () { throw new AuthError(code, res.error && res.error.message); });
      });
    }).then(function (profile) {
      return { fullName: profile.full_name, role: profile.role, isActive: profile.is_active !== false };
    }).catch(function (error) {
      if (error instanceof AuthError) throw error;
      throw new AuthError('network', error && error.message);
    });
  }

  function signInWithDemo(username, password) {
    return wait(450).then(function () {
      // Accounts the Administrator manages live in the preview database when the page loads it.
      var list = window.QuickiePreviewDB ? window.QuickiePreviewDB.read().accounts : (config.demoAccounts || []);
      var account = list.filter(function (a) {
        return a.username === username && a.password === password;
      })[0];
      if (!account) throw new AuthError('invalid');
      return { fullName: account.fullName, role: account.role, isActive: account.isActive !== false };
    });
  }

  function signIn(username, password, remember) {
    var name = String(username || '').trim().toLowerCase();
    var attempt = usesSupabase ? signInWithSupabase(name, password) : signInWithDemo(name, password);
    return attempt.then(function (profile) {
      if (!profile.isActive || !ROLE_HOME[profile.role]) {
        var code = profile.isActive ? 'no-role' : 'inactive';
        var done = usesSupabase ? getClient().then(function (sb) { return sb.auth.signOut(); }) : Promise.resolve();
        return done.then(function () { throw new AuthError(code); });
      }
      var session = {
        username: name,
        fullName: profile.fullName,
        role: profile.role,
        signedInAt: new Date().toISOString(),
        preview: !usesSupabase
      };
      saveSession(session, Boolean(remember));
      return session;
    });
  }

  /*
   * Buyer self sign-up. Administrators create Stall Client accounts; nobody can sign up as admin or stall.
   * Resolves with the new session (the buyer is signed in). Errors: AuthError code 'taken' | 'network'.
   */
  // Same rule as the back end's registration trigger (notes/api/authentication/supabase-auth.md):
  // 3 to 32 characters, starts with a letter or number, then letters, numbers, underscores or hyphens.
  var USERNAME_RULE = /^[a-z0-9][a-z0-9_-]{2,31}$/;

  function signUpWithSupabase(fullName, username, password) {
    return getClient().then(function (sb) {
      return sb.auth.signUp({
        email: username + '@' + (config.usernameEmailDomain || 'quickie.local'),
        password: password,
        options: { data: { full_name: fullName } } // the trigger takes the username from the email and always sets role 'buyer'
      }).then(function (result) {
        if (result.error) {
          var msg = String(result.error.message || '').toLowerCase();
          var taken = result.error.code === 'user_already_exists' || msg.indexOf('already') >= 0 || msg.indexOf('exists') >= 0;
          throw new AuthError(taken ? 'taken' : 'network', result.error.message);
        }
        if (!result.data.session) throw new AuthError('network', 'Email confirmation must be turned off for Quickie usernames.');
      });
    }).catch(function (error) {
      if (error instanceof AuthError) throw error;
      throw new AuthError('network', error && error.message);
    });
  }

  function signUpWithDemo(fullName, username, password) {
    return wait(500).then(function () {
      var pdb = window.QuickiePreviewDB;
      var db = pdb.read();
      if (db.accounts.some(function (a) { return a.username === username; })) throw new AuthError('taken');
      db.accounts.push({ id: 'acct-' + username, username: username, password: password, fullName: fullName, role: 'buyer', isActive: true, createdAt: new Date().toISOString() });
      pdb.write(db);
    });
  }

  function signUp(input) {
    var fullName = String(input.fullName || '').trim().replace(/\s+/g, ' ');
    var username = String(input.username || '').trim().toLowerCase();
    var attempt = usesSupabase ? signUpWithSupabase(fullName, username, input.password) : signUpWithDemo(fullName, username, input.password);
    return attempt.then(function () {
      var session = { username: username, fullName: fullName, role: 'buyer', signedInAt: new Date().toISOString(), preview: !usesSupabase };
      saveSession(session, Boolean(input.remember));
      return session;
    });
  }

  /* Path from the current page to a role's home page. basePath is '' on the login page, '../' inside a role folder. */
  function homeFor(role, basePath) { return (basePath || '') + ROLE_HOME[role]; }

  function signOut(basePath) {
    clearSession();
    var done = usesSupabase ? getClient().then(function (sb) { return sb.auth.signOut(); }).catch(function () {}) : Promise.resolve();
    return done.then(function () { window.location.replace((basePath || '') + 'index.html'); });
  }

  /* Use at the top of a role page. Sends visitors who are signed out, or signed in with another role, to the right place. */
  function requireRole(role, basePath) {
    var base = basePath === undefined ? '../' : basePath;
    var session = getSession();
    if (!session) {
      window.location.replace(base + 'index.html');
      return null;
    }
    if (session.role !== role) {
      window.location.replace(homeFor(session.role, base));
      return null;
    }
    return session;
  }

  window.QuickieAuth = {
    signIn: signIn,
    signUp: signUp,
    USERNAME_RULE: USERNAME_RULE,
    signOut: signOut,
    getSession: getSession,
    homeFor: homeFor,
    requireRole: requireRole,
    roleLabel: function (role) { return ROLE_LABEL[role] || role; },
    getClient: getClient, // Supabase client (Promise); only use when usesSupabase is true
    usesSupabase: usesSupabase,
    AuthError: AuthError
  };
})();
