/* Module 8, Accounts: list Stall Clients and Buyers, create Stall Clients, edit, reset password, deactivate / activate. */
(function () {
  'use strict';

  var ui = window.QuickieAdmin;
  if (!ui) return;
  var store = window.QuickieAdminStore;
  var esc = ui.esc;
  var $ = function (id) { return document.getElementById(id); };

  var params = new URLSearchParams(location.search);
  var state = {
    accounts: [],
    role: params.get('role') === 'buyer' ? 'buyer' : 'stall',
    status: ['active', 'inactive'].indexOf(params.get('status')) !== -1 ? params.get('status') : 'all',
    query: '',
    editing: null,
    deactivating: null
  };

  function date(iso) { return new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }); }
  function findAccount(id) { return state.accounts.filter(function (a) { return a.id === id; })[0]; }
  function makePassword() {
    var chars = 'abcdefghjkmnpqrstuvwxyz23456789';
    var out = '';
    var bytes = new Uint32Array(10);
    window.crypto.getRandomValues(bytes);
    for (var i = 0; i < 10; i++) out += chars[bytes[i] % chars.length];
    return out;
  }

  /* ---------- Render ---------- */

  function render() {
    ['stall', 'buyer'].forEach(function (r) {
      $('count-' + r).textContent = state.accounts.filter(function (a) { return a.role === r; }).length;
    });
    $('col-second').textContent = state.role === 'stall' ? 'Stall' : 'Role';
    $('table-caption').textContent = state.role === 'stall' ? 'Stall Client accounts' : 'Buyer accounts';

    var q = state.query.trim().toLowerCase();
    var rows = state.accounts.filter(function (a) {
      if (a.role !== state.role) return false;
      if (state.status === 'active' && !a.isActive) return false;
      if (state.status === 'inactive' && a.isActive) return false;
      return !q || (a.fullName + ' ' + a.username + ' ' + (a.stall ? a.stall.name : '')).toLowerCase().indexOf(q) !== -1;
    });

    $('account-body').innerHTML = rows.map(function (a) {
      var me = a.username === ui.session.username;
      var second = a.role === 'stall'
        ? (a.stall ? '<strong>' + esc(a.stall.name) + '</strong><small>' + (a.isActive ? (a.stall.isOpen ? 'Open now' : 'Closed') : 'Hidden from buyers') + '</small>' : '<small>No stall</small>')
        : '<strong>Buyer</strong><small>Orders food</small>';
      return '<tr>' +
        '<td data-label="Account"><div class="account-cell"><span class="account-avatar" aria-hidden="true">' + esc(ui.initials(a.fullName)) + '</span>' +
          '<span><strong>' + esc(a.fullName) + '</strong><small>@' + esc(a.username) + '</small></span></div></td>' +
        '<td data-label="' + (a.role === 'stall' ? 'Stall' : 'Role') + '">' + second + '</td>' +
        '<td data-label="Created"><small>' + date(a.createdAt) + '</small></td>' +
        '<td data-label="Status"><span class="account-status ' + (a.isActive ? 'is-active' : 'is-inactive') + '">' + (a.isActive ? 'Active' : 'Inactive') + '</span></td>' +
        '<td class="row-actions-cell"><div class="row-actions-group">' +
          '<button class="ghost-button bordered" type="button" data-edit="' + esc(a.id) + '" aria-label="Edit ' + esc(a.fullName) + '">Edit</button>' +
          (me ? '' : a.isActive
            ? '<button class="ghost-button bordered danger-text" type="button" data-deactivate="' + esc(a.id) + '" aria-label="Deactivate ' + esc(a.fullName) + '">Deactivate</button>'
            : '<button class="outline-button" type="button" data-activate="' + esc(a.id) + '" aria-label="Activate ' + esc(a.fullName) + '">Activate</button>') +
        '</div></td></tr>';
    }).join('');

    $('results-status').textContent = rows.length + (rows.length === 1 ? ' account' : ' accounts') + ' shown';
    var empty = $('account-empty');
    empty.hidden = rows.length > 0;
    document.querySelector('.table-wrap').hidden = !rows.length;
    if (!rows.length) {
      var filtered = q || state.status !== 'all';
      $('empty-title').textContent = filtered ? 'No accounts match' : (state.role === 'stall' ? 'No Stall Clients yet' : 'No buyers yet');
      $('empty-text').textContent = filtered ? 'Try another name, or change the status filter.' : (state.role === 'stall' ? 'Create a Stall Client account to add a stall.' : 'Buyers appear here after they sign up.');
    }
  }

  function load() {
    return store.listAccounts().then(function (accounts) { state.accounts = accounts; render(); })
      .catch(function (e) { ui.toast(e.message || 'Accounts could not be loaded.', 'error'); });
  }

  /* ---------- Tabs and filters ---------- */

  var tabs = Array.prototype.slice.call(document.querySelectorAll('[data-role-tab]'));
  function selectTab(role, focus) {
    tabs.forEach(function (t) {
      var on = t.dataset.roleTab === role;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      if (on) { $('account-panel').setAttribute('aria-labelledby', t.id); if (focus) t.focus(); }
    });
    state.role = role;
    render();
  }
  tabs.forEach(function (tab, i) {
    tab.addEventListener('click', function () { selectTab(tab.dataset.roleTab); });
    tab.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      selectTab(tabs[(i + 1) % tabs.length].dataset.roleTab, true);
    });
  });
  $('account-search').addEventListener('input', function (e) { state.query = e.target.value; render(); });
  $('status-filter').value = state.status;
  $('status-filter').addEventListener('change', function (e) { state.status = e.target.value; render(); });

  /* ---------- Dialog helpers ---------- */

  function wire(dialog) {
    dialog.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', function () { dialog.close(); }); });
    dialog.addEventListener('click', function (e) { if (e.target === dialog) dialog.close(); });
  }
  function setErr(id, inputId, msg) {
    $(id).textContent = msg || '';
    if (msg) $(inputId).setAttribute('aria-invalid', 'true'); else $(inputId).removeAttribute('aria-invalid');
  }

  /* ---------- Sign-in details ---------- */

  var credsDialog = $('creds-dialog');
  wire(credsDialog);
  credsDialog.addEventListener('close', function () {
    $('creds-username').textContent = '';
    $('creds-password').textContent = '';
  });
  function showCreds(title, text, username, password) {
    $('creds-title').textContent = title;
    $('creds-text').textContent = text;
    $('creds-username').textContent = username;
    $('creds-password').textContent = password;
    credsDialog.showModal();
    $('creds-copy').focus();
  }
  $('creds-copy').addEventListener('click', function () {
    var text = 'Quickie sign-in\nUsername: ' + $('creds-username').textContent + '\nPassword: ' + $('creds-password').textContent;
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { ui.toast('Sign-in details copied.', 'success'); },
        function () { ui.toast('Copy didn’t work. Write the details down instead.', 'error'); });
    } else ui.toast('Copy isn’t available here. Write the details down instead.', 'error');
  });

  /* ---------- Create ---------- */

  var createDialog = $('create-dialog');
  wire(createDialog);
  $('open-create').addEventListener('click', function () {
    $('create-form').reset();
    ['c-name', 'c-username', 'c-password', 'c-stall'].forEach(function (id) { setErr(id + '-error', id, ''); });
    $('create-error').textContent = '';
    $('c-password').value = makePassword();
    createDialog.showModal();
    $('c-name').focus();
  });
  $('c-generate').addEventListener('click', function () { $('c-password').value = makePassword(); setErr('c-password-error', 'c-password', ''); $('c-password').focus(); });
  // Suggest a username from the full name while the admin hasn't typed one.
  $('c-name').addEventListener('input', function () {
    setErr('c-name-error', 'c-name', '');
    if ($('c-username').dataset.touched) return;
    $('c-username').value = $('c-name').value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 32);
  });
  $('c-username').addEventListener('input', function () { $('c-username').dataset.touched = '1'; setErr('c-username-error', 'c-username', ''); });
  ['c-password', 'c-stall'].forEach(function (id) { $(id).addEventListener('input', function () { setErr(id + '-error', id, ''); }); });

  $('create-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var name = $('c-name').value.trim(), username = $('c-username').value.trim().toLowerCase(),
      password = $('c-password').value, stall = $('c-stall').value.trim();
    var first = null;
    function fail(id, msg) { setErr(id + '-error', id, msg); first = first || $(id); }
    if (name.length < 2) fail('c-name', 'Enter the client’s full name.');
    if (!store.USERNAME_RULE.test(username)) fail('c-username', 'Use 3 to 32 lowercase letters, numbers, underscores (_) or hyphens (-), starting with a letter or number.');
    if (password.length < 8) fail('c-password', 'Use at least 8 characters, or press Generate.');
    if (stall.length < 2) fail('c-stall', 'Enter the stall name (2 to 40 characters).');
    if (first) { first.focus(); return; }

    var btn = $('create-submit');
    btn.disabled = true; btn.textContent = 'Creating…';
    store.createStallClient({ fullName: name, username: username, password: password, stallName: stall }).then(function () {
      createDialog.close();
      delete $('c-username').dataset.touched;
      if (state.role !== 'stall') selectTab('stall');
      showCreds('Account ready for ' + stall, 'Give these sign-in details to ' + name + '. The password won’t be shown again.', username, password);
      return load();
    }).catch(function (err) {
      if (err.code === 'username') { setErr('c-username-error', 'c-username', err.message); $('c-username').focus(); }
      else if (err.code === 'stall') { setErr('c-stall-error', 'c-stall', err.message); $('c-stall').focus(); }
      else $('create-error').textContent = err.message || 'The account could not be created.';
    }).then(function () { btn.disabled = false; btn.textContent = 'Create account'; });
  });

  /* ---------- Edit ---------- */

  var editDialog = $('edit-dialog');
  wire(editDialog);
  $('e-generate').addEventListener('click', function () { $('e-password').value = makePassword(); setErr('e-password-error', 'e-password', ''); $('e-password').focus(); });
  ['e-name', 'e-stall', 'e-password'].forEach(function (id) { $(id).addEventListener('input', function () { setErr(id + '-error', id, ''); }); });

  function openEdit(a) {
    state.editing = a;
    $('edit-form').reset();
    ['e-name', 'e-stall', 'e-password'].forEach(function (id) { setErr(id + '-error', id, ''); });
    $('edit-error').textContent = '';
    $('edit-eyebrow').textContent = (a.role === 'stall' ? 'STALL CLIENT' : 'BUYER') + ' · @' + a.username.toUpperCase();
    $('edit-title').textContent = 'Edit ' + a.fullName;
    $('e-name').value = a.fullName;
    $('e-stall-wrap').hidden = a.role !== 'stall';
    $('e-stall').value = a.stall ? a.stall.name : '';
    editDialog.showModal();
    $('e-name').focus();
  }

  $('edit-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var a = state.editing;
    var name = $('e-name').value.trim(), stall = $('e-stall').value.trim(), password = $('e-password').value;
    var first = null;
    function fail(id, msg) { setErr(id + '-error', id, msg); first = first || $(id); }
    if (name.length < 2) fail('e-name', 'Enter the full name.');
    if (a.role === 'stall' && stall.length < 2) fail('e-stall', 'Enter the stall name (2 to 40 characters).');
    if (password && password.length < 8) fail('e-password', 'Use at least 8 characters, or leave it empty.');
    if (first) { first.focus(); return; }

    var patch = { fullName: name };
    if (a.role === 'stall') patch.stallName = stall;
    if (password) patch.password = password;
    var btn = $('edit-submit');
    btn.disabled = true; btn.textContent = 'Saving…';
    store.updateAccount(a.id, patch).then(function () {
      editDialog.close();
      if (password) showCreds('Password reset', 'Give the new password to ' + name + '. It won’t be shown again.', a.username, password);
      else ui.toast('Saved changes to ' + name + '.', 'success');
      return load();
    }).catch(function (err) {
      if (err.code === 'stall') { setErr('e-stall-error', 'e-stall', err.message); $('e-stall').focus(); }
      else $('edit-error').textContent = err.message || 'The account could not be updated.';
    }).then(function () { btn.disabled = false; btn.textContent = 'Save changes'; });
  });

  /* ---------- Deactivate / activate ---------- */

  var deDialog = $('deactivate-dialog');
  wire(deDialog);
  function openDeactivate(a) {
    state.deactivating = a;
    $('deactivate-title').textContent = 'Deactivate ' + a.fullName + '?';
    $('deactivate-text').textContent = a.role === 'stall'
      ? 'They won’t be able to sign in, and ' + (a.stall ? a.stall.name : 'their stall') + ' will be closed and hidden from buyers. Their menu and past orders are kept. You can activate them again anytime.'
      : 'They won’t be able to sign in or place orders. Their past orders are kept. You can activate them again anytime.';
    $('deactivate-error').textContent = '';
    $('deactivate-confirm').disabled = false;
    $('deactivate-confirm').textContent = 'Deactivate';
    deDialog.showModal();
    deDialog.querySelector('.ghost-button').focus();
  }
  $('deactivate-confirm').addEventListener('click', function () {
    var a = state.deactivating;
    var btn = $('deactivate-confirm');
    btn.disabled = true; btn.textContent = 'Deactivating…';
    store.setActive(a.id, false).then(function () {
      deDialog.close();
      ui.toast(a.fullName + ' was deactivated.', 'success');
      return load();
    }).catch(function (err) {
      $('deactivate-error').textContent = err.message || 'The account could not be deactivated.';
      btn.disabled = false; btn.textContent = 'Deactivate';
    });
  });

  $('account-body').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.edit) openEdit(findAccount(b.dataset.edit));
    if (b.dataset.deactivate) openDeactivate(findAccount(b.dataset.deactivate));
    if (b.dataset.activate) {
      var a = findAccount(b.dataset.activate);
      b.disabled = true; b.textContent = 'Activating…';
      store.setActive(a.id, true).then(function () {
        ui.toast(a.fullName + ' can sign in again.' + (a.role === 'stall' ? ' Their stall stays Closed until they open it.' : ''), 'success');
        return load();
      }).catch(function (err) { ui.toast(err.message, 'error'); b.disabled = false; b.textContent = 'Activate'; });
    }
  });

  selectTab(state.role);
  load();
})();
