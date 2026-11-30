/* Your account (Module 1): edit your full name (update-profile), change your password (Supabase Auth), sign out. */
(function () {
  'use strict';

  var auth = window.QuickieAuth;
  var cached = auth.requireRole(null, '');
  if (!cached) return;

  var $ = function (id) { return document.getElementById(id); };
  var nameInput = $('full-name');
  var saveName = $('profile-save');
  var pwInput = $('new-password');
  var pwSave = $('password-save');
  var savedName = cached.fullName;

  function setStatus(id, kind, message) {
    var el = $(id);
    el.className = 'form-status' + (kind ? ' is-' + kind : '');
    el.textContent = message || '';
  }
  function setFieldError(input, message) {
    $(input.id + '-error').textContent = message;
    if (message) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
  }
  function paint(profile) {
    savedName = profile.full_name;
    nameInput.value = profile.full_name;
    $('username').value = profile.username;
    $('password-username').value = profile.username;
    $('account-sub').textContent = 'Signed in as @' + profile.username + ' · ' + auth.roleLabel(profile.role);
    var home = auth.homeFor(profile.role, '');
    $('back-link').href = home;
    $('brand-link').href = home;
    saveName.disabled = true;
  }

  // Fill from the cache at once; guardPage replaces it with the server's copy.
  paint({ full_name: cached.fullName, username: cached.username, role: cached.role });
  auth.guardPage(null, '').then(function (profile) { if (profile) paint(profile); });

  /* ---------- Name ---------- */

  function cleanName() { return nameInput.value.trim().replace(/\s+/g, ' '); }
  nameInput.addEventListener('input', function () {
    setFieldError(nameInput, '');
    setStatus('profile-status', '', '');
    saveName.disabled = !cleanName() || cleanName() === savedName;
  });

  var NAME_ERRORS = {
    'invalid-input': 'That name isn’t accepted. Use 1 to 100 letters, spaces and common punctuation.',
    'signed-out': 'Your session has ended. Sign in again to save changes.',
    inactive: 'This account has been deactivated. Contact the Administrator.',
    network: 'Your name couldn’t be saved because Quickie can’t be reached. Check your connection and try again.'
  };

  $('profile-form').addEventListener('submit', function (e) {
    e.preventDefault();
    if (saveName.disabled) return;
    var name = cleanName();
    if (!name) { setFieldError(nameInput, 'Enter your full name.'); nameInput.focus(); return; }
    if (name.length > 100) { setFieldError(nameInput, 'Use 100 characters or fewer.'); nameInput.focus(); return; }
    saveName.disabled = true;
    saveName.setAttribute('aria-busy', 'true');
    saveName.querySelector('.submit-label').textContent = 'Saving…';
    auth.updateProfile(name).then(function (profile) {
      paint(profile);
      setStatus('profile-status', 'success', 'Name saved. It now shows as ' + profile.full_name + '.');
    }).catch(function (err) {
      if (err.code === 'invalid-input') { setFieldError(nameInput, NAME_ERRORS['invalid-input']); nameInput.focus(); }
      else setStatus('profile-status', 'error', NAME_ERRORS[err.code] || NAME_ERRORS.network);
      saveName.disabled = false;
    }).then(function () {
      saveName.removeAttribute('aria-busy');
      saveName.querySelector('.submit-label').textContent = 'Save name';
    });
  });

  /* ---------- Password ---------- */

  var toggle = document.querySelector('.password-toggle');
  toggle.addEventListener('click', function () {
    var showing = pwInput.type === 'text';
    pwInput.type = showing ? 'password' : 'text';
    toggle.textContent = showing ? 'Show' : 'Hide';
    toggle.setAttribute('aria-pressed', String(!showing));
    pwInput.focus();
  });
  function capsLock(e) { if (e.getModifierState) $('new-password-hint').textContent = e.getModifierState('CapsLock') ? 'Caps Lock is on.' : ''; }
  pwInput.addEventListener('keydown', capsLock);
  pwInput.addEventListener('keyup', capsLock);
  pwInput.addEventListener('blur', function () { $('new-password-hint').textContent = ''; });
  pwInput.addEventListener('input', function () { setFieldError(pwInput, ''); setStatus('password-status', '', ''); });

  var PW_ERRORS = {
    'same-password': 'That’s already your password. Choose a different one.',
    'weak-password': 'That password isn’t accepted. Use at least 8 characters and avoid common passwords.',
    reauth: 'For security, sign out and sign in again, then change your password.',
    'signed-out': 'Your session has ended. Sign in again to change your password.',
    network: 'Your password couldn’t be changed because Quickie can’t be reached. Check your connection and try again.'
  };

  $('password-form').addEventListener('submit', function (e) {
    e.preventDefault();
    if (pwSave.disabled) return;
    setStatus('password-status', '', '');
    if (!pwInput.value) { setFieldError(pwInput, 'Enter a new password.'); pwInput.focus(); return; }
    if (pwInput.value.length < auth.PASSWORD_MIN) {
      setFieldError(pwInput, 'Use at least ' + auth.PASSWORD_MIN + ' characters (' + pwInput.value.length + ' so far).');
      pwInput.focus();
      return;
    }
    pwSave.disabled = true;
    pwSave.textContent = 'Changing password…';
    auth.changePassword(pwInput.value).then(function () {
      pwInput.value = '';
      pwInput.type = 'password'; toggle.textContent = 'Show'; toggle.setAttribute('aria-pressed', 'false');
      setStatus('password-status', 'success', 'Password changed. Use the new one next time you sign in.');
    }).catch(function (err) {
      if (err.code === 'same-password' || err.code === 'weak-password') { setFieldError(pwInput, PW_ERRORS[err.code]); pwInput.focus(); }
      else setStatus('password-status', 'error', PW_ERRORS[err.code] || PW_ERRORS.network);
    }).then(function () {
      pwSave.disabled = false;
      pwSave.textContent = 'Change password';
    });
  });

  $('sign-out').addEventListener('click', function (e) {
    e.currentTarget.disabled = true;
    e.currentTarget.textContent = 'Signing out…';
    auth.signOut('');
  });
})();
