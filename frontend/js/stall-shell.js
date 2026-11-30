/*
 * Shared layout for every Stall Client page (window.QuickieStall).
 * Builds the sidebar, mobile drawer, and top bar; checks the role; loads the stall;
 * and offers small helpers (money, escaping, toasts, the Open/Closed card).
 *
 * A page sets <body data-role="stall" data-page="overview|menu|orders|reports|settings">
 * and calls QuickieStall.ready.then(function (ctx) { ... }) where ctx = { session, stall }.
 */
(function () {
  'use strict';

  var auth = window.QuickieAuth;
  var store = window.QuickieStallStore;
  var session = auth.requireRole('stall', '../');
  if (!session) {
    window.QuickieStall = { ready: new Promise(function () {}) }; // redirecting
    return;
  }

  var NAV = [
    { page: 'overview', href: 'index.html', icon: '⌂', label: 'Overview' },
    { page: 'menu', href: 'menu.html', icon: '▦', label: 'Menu' },
    { page: 'orders', href: 'orders.html', icon: '◫', label: 'Orders' },
    { page: 'reports', href: 'reports.html', icon: '◒', label: 'Sales report' }
  ];
  var PAGE_TITLE = { overview: 'Overview', menu: 'Menu management', orders: 'Orders', reports: 'Sales report', settings: 'Stall settings' };

  var currentPage = document.body.dataset.page;
  var money = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function initials(name) {
    var parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    return ((parts[0] || '?')[0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
  }

  function navLink(item) {
    var active = item.page === currentPage;
    return '<a href="' + item.href + '"' + (active ? ' class="is-active" aria-current="page"' : '') + '>' +
      '<span class="nav-icon" aria-hidden="true">' + item.icon + '</span>' + item.label + '</a>';
  }

  /* ---------- Build the layout ---------- */

  var sidebar = document.getElementById('sidebar');
  sidebar.setAttribute('aria-label', 'Stall navigation');
  sidebar.innerHTML =
    '<div class="sidebar-head">' +
      '<a class="brand" href="index.html" aria-label="Quickie stall overview">' +
        '<img src="../assets/images/quickie-logo-mark.svg" alt="" width="40" height="40"><span>QUICKIE</span></a>' +
      '<button class="drawer-close" type="button" aria-label="Close navigation">×</button>' +
    '</div>' +
    '<div class="stall-mini">' +
      '<span class="stall-avatar" aria-hidden="true" data-stall-initials>··</span>' +
      '<span class="stall-mini-text"><strong data-stall-name>Loading…</strong><small>Stall Client</small></span>' +
      '<span class="stall-dot" data-stall-dot></span>' +
    '</div>' +
    '<nav class="nav-list" aria-label="Stall pages">' + NAV.map(navLink).join('') + '</nav>' +
    '<div class="sidebar-bottom">' +
      navLink({ page: 'settings', href: 'settings.html', icon: '⚙', label: 'Settings' }) +
      '<button class="nav-button" type="button" data-sign-out><span class="nav-icon" aria-hidden="true">↪</span>Sign out</button>' +
    '</div>';

  var topbar = document.getElementById('topbar');
  topbar.innerHTML =
    '<button class="menu-button" type="button" aria-label="Open navigation" aria-controls="sidebar" aria-expanded="false">☰</button>' +
    '<div class="breadcrumb"><span>Stall client</span><b aria-hidden="true">/</b><strong>' + PAGE_TITLE[currentPage] + '</strong></div>' +
    '<a class="profile-chip" href="../account.html" aria-label="Your account: ' + esc(session.fullName) + '">' +
      '<span class="profile-avatar" aria-hidden="true">' + esc(initials(session.fullName)) + '</span>' +
      '<span class="profile-name" data-account-name>' + esc(session.fullName) + '</span></a>';

  /* ---------- Mobile drawer ---------- */

  var menuButton = topbar.querySelector('.menu-button');
  var backdrop = document.createElement('div');
  backdrop.className = 'drawer-backdrop';
  backdrop.hidden = true;
  document.body.appendChild(backdrop);

  function openDrawer() {
    sidebar.classList.add('is-open');
    backdrop.hidden = false;
    menuButton.setAttribute('aria-expanded', 'true');
    document.body.classList.add('drawer-open');
    sidebar.querySelector('.drawer-close').focus();
  }
  function closeDrawer(returnFocus) {
    if (!sidebar.classList.contains('is-open')) return;
    sidebar.classList.remove('is-open');
    backdrop.hidden = true;
    menuButton.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('drawer-open');
    if (returnFocus !== false) menuButton.focus();
  }
  menuButton.addEventListener('click', openDrawer);
  sidebar.querySelector('.drawer-close').addEventListener('click', function () { closeDrawer(); });
  backdrop.addEventListener('click', function () { closeDrawer(); });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && sidebar.classList.contains('is-open')) closeDrawer();
  });
  window.matchMedia('(min-width: 901px)').addEventListener('change', function (mq) { if (mq.matches) closeDrawer(false); });

  sidebar.querySelector('[data-sign-out]').addEventListener('click', function (event) {
    event.currentTarget.disabled = true;
    event.currentTarget.lastChild.textContent = 'Signing out…';
    auth.signOut('../');
  });

  /* ---------- Toasts ---------- */

  var toastRegion = document.createElement('div');
  toastRegion.className = 'toast-region';
  toastRegion.setAttribute('role', 'status');
  toastRegion.setAttribute('aria-live', 'polite');
  document.body.appendChild(toastRegion);

  function toast(message, kind) {
    var el = document.createElement('div');
    el.className = 'toast' + (kind ? ' is-' + kind : '');
    el.textContent = message;
    toastRegion.appendChild(el);
    setTimeout(function () { el.classList.add('is-leaving'); }, 3600);
    setTimeout(function () { el.remove(); }, 4000);
  }

  /* ---------- Stall name and Open/Closed everywhere ---------- */

  var currentStall = null;

  function paintStall(stall) {
    currentStall = stall;
    document.querySelectorAll('[data-stall-name]').forEach(function (el) { el.textContent = stall.name; });
    document.querySelectorAll('[data-stall-initials]').forEach(function (el) { el.textContent = initials(stall.name); });
    document.querySelectorAll('[data-stall-dot]').forEach(function (el) {
      el.classList.toggle('is-closed', !stall.isOpen);
      el.setAttribute('aria-label', stall.isOpen ? 'Open' : 'Closed');
      el.setAttribute('role', 'img');
    });
    document.querySelectorAll('[data-status-card]').forEach(function (card) { paintStatusCard(card, stall); });
  }

  function paintStatusCard(card, stall) {
    card.classList.toggle('is-closed', !stall.isOpen);
    card.querySelector('.status-mark').textContent = stall.isOpen ? '✓' : '❚❚';
    card.querySelector('.status-title').textContent = stall.name + (stall.isOpen ? ' is open' : ' is closed');
    card.querySelector('.status-text').textContent = stall.isOpen
      ? 'Buyers can browse your menu and place orders.'
      : 'Buyers can still see your menu, but they can’t place new orders.';
    var input = card.querySelector('input[type="checkbox"]');
    input.checked = stall.isOpen;
    // First paint without the slide animation, so the switch doesn't flicker when the page loads.
    if (card.classList.contains('is-static')) {
      requestAnimationFrame(function () { requestAnimationFrame(function () { card.classList.remove('is-static'); }); });
    }
  }

  // Turns <section data-status-card></section> into the Open/Closed card with a working switch.
  function mountStatusCard(card) {
    card.classList.add('stall-status', 'is-static');
    card.setAttribute('aria-live', 'polite');
    card.innerHTML =
      '<div class="status-copy"><span class="status-mark" aria-hidden="true"></span>' +
      '<div><h2 class="status-title"></h2><p class="status-text"></p></div></div>' +
      '<label class="switch-row"><input type="checkbox" role="switch"><span class="switch" aria-hidden="true"></span>' +
      '<span>Accepting orders</span></label>';
    var input = card.querySelector('input');
    input.addEventListener('change', function () {
      var wanted = input.checked;
      input.disabled = true;
      store.updateStall({ isOpen: wanted }).then(function (stall) {
        paintStall(stall);
        toast(wanted ? 'Your stall is open. Buyers can order again.' : 'Your stall is closed. New orders are paused.', 'success');
      }).catch(function (error) {
        input.checked = !wanted;
        toast(error.message || 'Your stall could not be updated. Try again.', 'error');
      }).then(function () { input.disabled = false; });
    });
    if (currentStall) paintStatusCard(card, currentStall);
  }

  document.querySelectorAll('[data-status-card]').forEach(mountStatusCard);
  // Shown only after the server confirms the session, active account and role (Module 1).
  auth.guardPage('stall', '../');

  var ready = store.getStall().then(function (stall) {
    paintStall(stall);
    return { session: session, stall: stall };
  }).catch(function (error) {
    toast(error.message || 'Your stall could not be loaded. Refresh the page.', 'error');
    throw error;
  });

  window.QuickieStall = {
    ready: ready,
    session: session,
    toast: toast,
    esc: esc,
    money: function (value) { return money.format(value); },
    paintStall: paintStall,
    getStall: function () { return currentStall; }
  };
})();
