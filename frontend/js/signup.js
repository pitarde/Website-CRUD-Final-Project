/* Sign-up page (Module 1): buyers create their own account, then go straight to the buyer page. */
(function () {
  'use strict';

  var auth = window.QuickieAuth;

  var existing = auth.getSession();
  if (existing) {
    window.location.replace(auth.homeFor(existing.role));
    return;
  }

  var $ = function (id) { return document.getElementById(id); };
  var form = $('signup-form');
  var fullName = $('full-name');
  var username = $('username');
  var password = $('password');
  var status = $('form-status');
  var submit = $('submit-button');
  var submitLabel = submit.querySelector('.submit-label');
  var toggle = document.querySelector('.password-toggle');
  var fields = [fullName, username, password];

  var MESSAGES = {
    taken: 'That username is already taken. Try another one, for example by adding a number.',
    network: 'Your account couldn’t be created because Quickie can’t be reached. Check your internet connection and try again.',
    'weak-password': 'That password isn’t accepted. Use at least 8 characters and avoid common passwords.',
    'not-configured': 'Quickie isn’t connected to its back end yet (the Supabase key is missing in js/config.js). Ask the developers.'
  };


  function setFieldError(input, message) {
    $(input.id + '-error').textContent = message;
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }
  function setStatus(kind, message) {
    status.className = 'form-status' + (kind ? ' is-' + kind : '');
    status.textContent = message || '';
  }
  function setBusy(busy) {
    submit.disabled = busy;
    submit.setAttribute('aria-busy', String(busy));
    submitLabel.textContent = busy ? 'Creating account…' : 'Create account';
    fields.forEach(function (f) { f.readOnly = busy; });
  }

  function check(input) {
    var v = input.value.trim();
    if (input === fullName) {
      if (!v) return 'Enter your full name.';
      if (v.length < 2) return 'Enter at least 2 characters.';
    }
    if (input === username) {
      if (!v) return 'Choose a username.';
      if (!auth.USERNAME_RULE.test(v.toLowerCase())) {
        if (v.length < 3 || v.length > 32) return 'Use 3 to 32 characters.';
        if (!/^[a-z0-9]/i.test(v)) return 'Start with a letter or number.';
        return 'Use only letters, numbers, underscores (_) or hyphens (-). No spaces or dots.';
      }
    }
    if (input === password) {
      if (!input.value) return 'Create a password.';
      if (input.value.length < 8) return 'Use at least 8 characters (' + input.value.length + ' so far).';
    }
    return '';
  }

  fields.forEach(function (f) {
    f.addEventListener('input', function () { if (f.getAttribute('aria-invalid')) setFieldError(f, ''); setStatus('', ''); });
    // Check a field once the user leaves it, but only if they typed something (don't scold empty fields while tabbing).
    f.addEventListener('blur', function () { if (f.value && !f.readOnly) setFieldError(f, check(f)); });
  });

  // Suggest a username from the full name while the user hasn't typed one.
  var usernameTouched = false;
  username.addEventListener('input', function () { usernameTouched = true; });
  fullName.addEventListener('input', function () {
    if (usernameTouched) return;
    var parts = fullName.value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, '').trim().split(/\s+/).filter(Boolean);
    username.value = parts.length > 1 ? (parts[0] + '_' + parts.slice(1).join('')).slice(0, 32) : (parts[0] || '').slice(0, 32);
  });

  toggle.addEventListener('click', function () {
    var showing = password.type === 'text';
    password.type = showing ? 'password' : 'text';
    toggle.textContent = showing ? 'Show' : 'Hide';
    toggle.setAttribute('aria-pressed', String(!showing));
    password.focus();
  });
  function updateCapsLock(e) {
    if (e.getModifierState) $('password-hint').textContent = e.getModifierState('CapsLock') ? 'Caps Lock is on.' : '';
  }
  password.addEventListener('keydown', updateCapsLock);
  password.addEventListener('keyup', updateCapsLock);
  password.addEventListener('blur', function () { $('password-hint').textContent = ''; });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (submit.disabled) return;
    setStatus('', '');
    var firstInvalid = null;
    fields.forEach(function (f) {
      var msg = check(f);
      setFieldError(f, msg);
      if (msg && !firstInvalid) firstInvalid = f;
    });
    if (firstInvalid) { firstInvalid.focus(); return; }

    setBusy(true);
    auth.signUp({ fullName: fullName.value, username: username.value, password: password.value })
      .then(function () {
        setStatus('success', 'Account created. Opening the stalls…');
        window.location.replace(auth.homeFor('buyer'));
      })
      .catch(function (error) {
        setBusy(false);
        var code = error && error.code;
        if (code === 'taken') {
          setFieldError(username, MESSAGES.taken);
          username.focus();
          return;
        }
        if (code === 'weak-password') {
          setFieldError(password, MESSAGES['weak-password']);
          password.focus();
          return;
        }
        setStatus('error', MESSAGES[code] || MESSAGES.network);
      });
  });
})();
