/* Shared behavior for role home pages. The page sets <body data-role="admin|stall|buyer">. */
(function () {
  'use strict';

  var auth = window.QuickieAuth;
  var session = auth.requireRole(document.body.dataset.role, '../');
  if (!session) return; // requireRole is already redirecting

  document.querySelectorAll('[data-user-name]').forEach(function (el) { el.textContent = session.fullName; });
  document.querySelectorAll('[data-role-label]').forEach(function (el) { el.textContent = auth.roleLabel(session.role); });
  document.body.hidden = false;

  document.getElementById('sign-out').addEventListener('click', function (event) {
    event.currentTarget.disabled = true;
    event.currentTarget.textContent = 'Signing out…';
    auth.signOut('../');
  });
})();
