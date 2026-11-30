/*
 * Shared layout for Buyer pages (window.QuickieBuyer).
 * Checks the role, builds the header (brand, Browse / My orders, cart button, sign out),
 * keeps the cart in this browser, and offers toast + escaping helpers.
 * A page sets <body data-role="buyer" data-page="browse|orders">.
 */
(function () {
  'use strict';

  var auth = window.QuickieAuth;
  var session = auth.requireRole('buyer', '../');
  if (!session) { window.QuickieBuyer = null; return; }

  var page = document.body.dataset.page;
  function initials(name) {
    var p = String(name || '').trim().split(/\s+/).filter(Boolean);
    return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
  }
  var CART_KEY = 'quickie.cart.' + session.username;

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- Cart: [{ itemId, quantity }] saved per buyer ---------- */

  var listeners = [];
  var cart = {
    lines: function () {
      try {
        var lines = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
        return Array.isArray(lines) ? lines.filter(function (l) { return l && l.itemId && l.quantity > 0; }) : [];
      } catch (e) { return []; }
    },
    save: function (lines) {
      localStorage.setItem(CART_KEY, JSON.stringify(lines.filter(function (l) { return l.quantity > 0; })));
      listeners.forEach(function (fn) { fn(); });
    },
    quantityOf: function (itemId) {
      var line = cart.lines().filter(function (l) { return l.itemId === itemId; })[0];
      return line ? line.quantity : 0;
    },
    setQuantity: function (itemId, quantity) {
      var lines = cart.lines();
      var line = lines.filter(function (l) { return l.itemId === itemId; })[0];
      if (line) line.quantity = quantity; else lines.push({ itemId: itemId, quantity: quantity });
      cart.save(lines);
    },
    clear: function () { cart.save([]); },
    count: function () { return cart.lines().reduce(function (sum, l) { return sum + l.quantity; }, 0); },
    onChange: function (fn) { listeners.push(fn); }
  };

  // Another tab changed the cart.
  window.addEventListener('storage', function (event) {
    if (event.key === CART_KEY) listeners.forEach(function (fn) { fn(); });
  });

  /* ---------- Header ---------- */

  var header = document.getElementById('buyer-header');
  function navLink(href, key, label) {
    return '<a href="' + href + '"' + (page === key ? ' class="is-active" aria-current="page"' : '') + '>' + label + '</a>';
  }
  // Checkout pages use a quieter header: brand, where you are, and a note that payment is simulated.
  var checkoutHeader =
    '<a class="buyer-brand" href="index.html" aria-label="Quickie: back to stalls">' +
      '<img src="../assets/images/quickie-logo-mark.svg" alt="" width="38" height="38"><span>QUICKIE</span></a>' +
    '<div class="checkout-crumb"><span>Checkout</span><b aria-hidden="true">/</b><strong>Payment</strong></div>' +
    '<p class="sim-label"><span aria-hidden="true">ⓘ</span> Simulated payment · no real money</p>';
  header.innerHTML = header.dataset.variant === 'checkout' ? checkoutHeader :
    '<a class="buyer-brand" href="index.html" aria-label="Quickie: browse stalls">' +
      '<img src="../assets/images/quickie-logo-mark.svg" alt="" width="38" height="38"><span>QUICKIE</span></a>' +
    '<nav class="buyer-nav" aria-label="Buyer pages">' +
      navLink('index.html', 'browse', 'Browse stalls') + navLink('orders.html', 'orders', 'My orders') +
    '</nav>' +
    '<div class="buyer-actions">' +
      '<button class="cart-button" id="cart-button" type="button" aria-haspopup="dialog">' +
        '<span class="cart-icon" aria-hidden="true">🛒</span><span class="cart-label">Cart</span>' +
        '<b id="cart-count" aria-hidden="true">0</b><span class="visually-hidden" id="cart-count-text"></span></button>' +
      '<a class="buyer-account" href="../account.html" aria-label="Your account: ' + esc(session.fullName) + '">' +
        '<span class="buyer-avatar" aria-hidden="true">' + esc(initials(session.fullName)) + '</span>' +
        '<span class="buyer-user-name" data-account-name>' + esc(session.fullName) + '</span></a>' +
      '<button class="button-outline" id="sign-out" type="button">Sign out</button>' +
    '</div>';

  var countEl = document.getElementById('cart-count');
  function paintCount() {
    if (!countEl) return; // checkout header has no cart button
    var n = cart.count();
    countEl.textContent = n;
    countEl.hidden = n === 0;
    document.getElementById('cart-count-text').textContent = n ? ', ' + n + (n === 1 ? ' item' : ' items') : ', empty';
  }
  cart.onChange(paintCount);
  paintCount();

  var cartButton = document.getElementById('cart-button');
  // On pages without the cart drawer, the cart button goes to Browse and opens it there.
  if (cartButton) cartButton.addEventListener('click', function () {
    if (typeof window.QuickieBuyer.openCart === 'function') window.QuickieBuyer.openCart();
    else window.location.href = 'index.html#cart';
  });

  var signOutButton = document.getElementById('sign-out');
  if (signOutButton) signOutButton.addEventListener('click', function (event) {
    event.currentTarget.disabled = true;
    event.currentTarget.textContent = 'Signing out…';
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
    while (toastRegion.children.length > 2) toastRegion.firstChild.remove();
    setTimeout(function () { el.classList.add('is-leaving'); }, 2600);
    setTimeout(function () { el.remove(); }, 3000);
  }

  // Shown only after the server confirms the session, active account and role (Module 1).
  auth.guardPage('buyer', '../');

  window.QuickieBuyer = {
    session: session,
    cart: cart,
    toast: toast,
    esc: esc,
    money: window.QuickieCatalog.money,
    openCart: null // set by the Browse page
  };
})();
