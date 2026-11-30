/*
 * Shared layout for Administrator pages (window.QuickieAdmin). Same structure as the stall pages:
 * sidebar, mobile drawer, top bar, toasts. A page sets <body data-role="admin" data-page="dashboard|accounts|analytics|settings">.
 */
(function () {
  'use strict';

  var auth = window.QuickieAuth;
  var session = auth.requireRole('admin', '../');
  if (!session) { window.QuickieAdmin = null; return; }

  var NAV = [
    { page: 'dashboard', href: 'index.html', icon: '⌂', label: 'Dashboard' },
    { page: 'accounts', href: 'accounts.html', icon: '♙', label: 'Accounts' },
    { page: 'analytics', href: 'analytics.html', icon: '◒', label: 'Analytics' },
    { page: 'settings', href: 'settings.html', icon: '⚙', label: 'Settings' }
  ];
  var TITLE = { dashboard: 'Dashboard', accounts: 'Accounts', analytics: 'Analytics', settings: 'Settings' };
  var current = document.body.dataset.page;
  var money = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function initials(name) {
    var p = String(name || '').trim().split(/\s+/).filter(Boolean);
    return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
  }

  var sidebar = document.getElementById('sidebar');
  sidebar.setAttribute('aria-label', 'Administrator navigation');
  sidebar.innerHTML =
    '<div class="sidebar-head">' +
      '<a class="brand" href="index.html" aria-label="Quickie admin dashboard"><img src="../assets/images/quickie-logo-mark.svg" alt="" width="40" height="40"><span>QUICKIE</span></a>' +
      '<button class="drawer-close" type="button" aria-label="Close navigation">×</button>' +
    '</div>' +
    '<div class="stall-mini"><span class="stall-avatar" aria-hidden="true">' + esc(initials(session.fullName)) + '</span>' +
      '<span class="stall-mini-text"><strong>' + esc(session.fullName) + '</strong><small>Administrator</small></span></div>' +
    '<nav class="nav-list" aria-label="Administrator pages">' + NAV.map(function (n) {
      var on = n.page === current;
      return '<a href="' + n.href + '"' + (on ? ' class="is-active" aria-current="page"' : '') + '><span class="nav-icon" aria-hidden="true">' + n.icon + '</span>' + n.label + '</a>';
    }).join('') + '</nav>' +
    '<div class="sidebar-bottom"><button class="nav-button" type="button" data-sign-out><span class="nav-icon" aria-hidden="true">↪</span>Sign out</button></div>';

  var topbar = document.getElementById('topbar');
  topbar.innerHTML =
    '<button class="menu-button" type="button" aria-label="Open navigation" aria-controls="sidebar" aria-expanded="false">☰</button>' +
    '<div class="breadcrumb"><span>Administrator</span><b aria-hidden="true">/</b><strong>' + TITLE[current] + '</strong></div>' +
    '<a class="profile-chip" href="../account.html" aria-label="Your account: ' + esc(session.fullName) + '"><span class="profile-avatar" aria-hidden="true">' + esc(initials(session.fullName)) + '</span><span class="profile-name" data-account-name>' + esc(session.fullName) + '</span></a>';

  // Mobile drawer
  var menuButton = topbar.querySelector('.menu-button');
  var backdrop = document.createElement('div');
  backdrop.className = 'drawer-backdrop';
  backdrop.hidden = true;
  document.body.appendChild(backdrop);
  function openDrawer() {
    sidebar.classList.add('is-open'); backdrop.hidden = false;
    menuButton.setAttribute('aria-expanded', 'true'); document.body.classList.add('drawer-open');
    sidebar.querySelector('.drawer-close').focus();
  }
  function closeDrawer(returnFocus) {
    if (!sidebar.classList.contains('is-open')) return;
    sidebar.classList.remove('is-open'); backdrop.hidden = true;
    menuButton.setAttribute('aria-expanded', 'false'); document.body.classList.remove('drawer-open');
    if (returnFocus !== false) menuButton.focus();
  }
  menuButton.addEventListener('click', openDrawer);
  sidebar.querySelector('.drawer-close').addEventListener('click', function () { closeDrawer(); });
  backdrop.addEventListener('click', function () { closeDrawer(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && sidebar.classList.contains('is-open')) closeDrawer(); });
  window.matchMedia('(min-width: 901px)').addEventListener('change', function (mq) { if (mq.matches) closeDrawer(false); });

  sidebar.querySelector('[data-sign-out]').addEventListener('click', function (e) {
    e.currentTarget.disabled = true;
    e.currentTarget.lastChild.textContent = 'Signing out…';
    auth.signOut('../');
  });

  // Toasts
  var region = document.createElement('div');
  region.className = 'toast-region';
  region.setAttribute('role', 'status');
  region.setAttribute('aria-live', 'polite');
  document.body.appendChild(region);
  function toast(message, kind) {
    var el = document.createElement('div');
    el.className = 'toast' + (kind ? ' is-' + kind : '');
    el.textContent = message;
    region.appendChild(el);
    while (region.children.length > 3) region.firstChild.remove();
    setTimeout(function () { el.classList.add('is-leaving'); }, 3600);
    setTimeout(function () { el.remove(); }, 4000);
  }

  // Shown only after the server confirms the session, active account and role (Module 1).
  auth.guardPage('admin', '../');

  window.QuickieAdmin = {
    session: session,
    esc: esc,
    initials: initials,
    toast: toast,
    money: function (v) { return money.format(v); }
  };
})();
