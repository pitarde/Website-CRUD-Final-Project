/* Login page behavior: validation, password visibility, Caps Lock hint, sign-in and role redirect. */
(function () {
  'use strict';

  var auth = window.QuickieAuth;

  // Already signed in: skip the form and go straight to that role's page.
  var existing = auth.getSession();
  if (existing) {
    window.location.replace(auth.homeFor(existing.role));
    return;
  }

  var form = document.getElementById('login-form');
  var username = document.getElementById('username');
  var password = document.getElementById('password');
  var remember = document.getElementById('remember');
  var usernameError = document.getElementById('username-error');
  var passwordError = document.getElementById('password-error');
  var passwordHint = document.getElementById('password-hint');
  var status = document.getElementById('form-status');
  var submit = document.getElementById('submit-button');
  var submitLabel = submit.querySelector('.submit-label');
  var toggle = document.querySelector('.password-toggle');

  var MESSAGES = {
    invalid: 'The username or password is incorrect. Check them and try again.',
    inactive: 'This account has been deactivated. Contact the Administrator.',
    'no-role': 'This account has no role assigned yet. Contact the Administrator.',
    network: 'Quickie can’t be reached right now. Check your internet connection and try again.',
    'not-configured': 'Quickie isn’t connected to its back end yet (the Supabase key is missing in js/config.js). Ask the developers.'
  };

  // Why the visitor was sent back here (set by QuickieAuth.signOut / guardPage).
  var REASONS = {
    'signed-out': ['info', 'Your session has ended. Sign in again to continue.'],
    inactive: ['error', MESSAGES.inactive],
    'no-role': ['error', MESSAGES['no-role']],
    'not-configured': ['error', MESSAGES['not-configured']]
  };

  function setFieldError(input, element, message) {
    element.textContent = message;
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }

  function setStatus(kind, message) {
    status.className = 'form-status' + (kind ? ' is-' + kind : '');
    status.textContent = message || '';
  }

  var reason = REASONS[new URLSearchParams(window.location.search).get('reason')];
  if (reason) setStatus(reason[0], reason[1]);
  if (!auth.usesSupabase) setStatus('error', MESSAGES['not-configured']);

  function setBusy(busy) {
    submit.disabled = busy;
    submit.setAttribute('aria-busy', String(busy));
    submitLabel.textContent = busy ? 'Signing in…' : 'Sign in';
    username.readOnly = busy;
    password.readOnly = busy;
  }

  // Clear a field's error as soon as the user starts fixing it.
  username.addEventListener('input', function () { setFieldError(username, usernameError, ''); });
  password.addEventListener('input', function () { setFieldError(password, passwordError, ''); });

  toggle.addEventListener('click', function () {
    var showing = password.type === 'text';
    password.type = showing ? 'password' : 'text';
    toggle.textContent = showing ? 'Show' : 'Hide';
    toggle.setAttribute('aria-pressed', String(!showing));
    password.focus();
  });

  function updateCapsLock(event) {
    if (!event.getModifierState) return;
    passwordHint.textContent = event.getModifierState('CapsLock') ? 'Caps Lock is on.' : '';
  }
  password.addEventListener('keydown', updateCapsLock);
  password.addEventListener('keyup', updateCapsLock);
  password.addEventListener('blur', function () { passwordHint.textContent = ''; });

  document.getElementById('forgot-password').addEventListener('click', function () {
    setStatus('info', 'Quickie can’t email you a reset link. Ask the Administrator to help you get back into your account.');
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (submit.disabled) return;
    setStatus('', '');

    var firstInvalid = null;
    if (!username.value.trim()) {
      setFieldError(username, usernameError, 'Enter your username.');
      firstInvalid = username;
    }
    if (!password.value) {
      setFieldError(password, passwordError, 'Enter your password.');
      firstInvalid = firstInvalid || password;
    }
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    setBusy(true);
    auth.signIn(username.value, password.value, remember.checked)
      .then(function (session) {
        setStatus('success', 'Signed in as ' + auth.roleLabel(session.role) + '. Opening your page…');
        window.location.replace(auth.homeFor(session.role));
      })
      .catch(function (error) {
        setBusy(false);
        var code = error && error.code;
        setStatus('error', MESSAGES[code] || MESSAGES.network);
        if (code === 'invalid') {
          password.value = '';
          password.focus();
        }
      });
  });
})();
