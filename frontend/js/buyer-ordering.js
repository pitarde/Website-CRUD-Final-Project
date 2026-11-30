/* Module 3, Ordering: browse stalls, stall menu, cart (several stalls), checkout. */
(function () {
  'use strict';

  var ui = window.QuickieBuyer;
  if (!ui) return; // redirecting to sign-in
  var store = window.QuickieBuyerStore;
  var catalog = window.QuickieCatalog;
  var cart = ui.cart;
  var esc = ui.esc;
  var money = ui.money;

  var state = { stalls: [], items: [], selectedId: null, category: 'all', query: '' };
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var $ = function (id) { return document.getElementById(id); };
  var stallGrid = $('stall-grid');
  var foodGrid = $('food-grid');

  function stallById(id) { return state.stalls.filter(function (s) { return s.id === id; })[0]; }
  function itemById(id) { return state.items.filter(function (i) { return i.id === id; })[0]; }
  function itemsOf(stallId) { return state.items.filter(function (i) { return i.stallId === stallId; }); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  function matches(text) {
    var q = state.query.trim().toLowerCase();
    return !q || String(text).toLowerCase().indexOf(q) !== -1;
  }

  function stallStatus(stall) {
    if (!stall.isOpen) return '<em class="is-closed"><i aria-hidden="true"></i>Closed</em>';
    var prep = catalog.prepLabel(stall.prepMin, stall.prepMax);
    return '<em><i aria-hidden="true"></i>Open' + (prep ? ' · ' + prep : '') + '</em>';
  }

  /* ---------- Stalls ---------- */

  function renderStalls() {
    var visible = state.stalls.filter(function (s) {
      return matches(s.name + ' ' + s.tagline) || itemsOf(s.id).some(function (i) { return matches(i.name + ' ' + i.category); });
    });
    var open = state.stalls.filter(function (s) { return s.isOpen; }).length;
    $('stall-count').textContent = plural(open, 'stall', 'stalls') + ' open now';
    stallGrid.setAttribute('aria-busy', 'false');

    stallGrid.innerHTML = visible.map(function (s) {
      var cover = itemsOf(s.id).filter(function (i) { return i.imageUrl; })[0];
      var selected = s.id === state.selectedId;
      return '<button class="stall-card' + (selected ? ' is-selected' : '') + (s.isOpen ? '' : ' is-closed') +
        '" type="button" data-stall="' + esc(s.id) + '" aria-pressed="' + selected + '">' +
        '<span class="stall-cover">' + (cover ? '<img src="' + esc(cover.imageUrl) + '" alt="">' : esc(s.name.charAt(0))) + '</span>' +
        '<span class="stall-info"><strong>' + esc(s.name) + '</strong>' +
        (s.tagline ? '<small>' + esc(s.tagline) + '</small>' : '') + stallStatus(s) + '</span>' +
        '<span class="selected-check" aria-hidden="true">✓</span></button>';
    }).join('');

    var empty = $('stall-empty');
    empty.hidden = visible.length > 0;
    if (!visible.length) {
      empty.innerHTML = state.stalls.length
        ? '<h3>No stalls or food match “' + esc(state.query.trim()) + '”</h3><p>Try a different word.</p><button class="outline-button" type="button" data-clear-search>Clear search</button>'
        : '<h3>No stalls yet</h3><p>Stalls will appear here once the Administrator adds them.</p>';
    }
  }

  stallGrid.addEventListener('click', function (event) {
    var card = event.target.closest('[data-stall]');
    if (!card) return;
    selectStall(card.dataset.stall, true);
  });

  function selectStall(id, fromClick) {
    state.selectedId = id;
    state.category = 'all';
    renderStalls();
    renderMenu();
    if (fromClick && window.innerWidth < 900) {
      $('menu-section').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    }
  }

  /* ---------- Menu ---------- */

  function stockText(item) {
    if (item.quantity <= 0) return '<span class="food-stock is-out">Sold out</span>';
    if (item.quantity <= 5) return '<span class="food-stock is-low">Only ' + item.quantity + ' left</span>';
    return '<span class="food-stock">' + item.quantity + ' available</span>';
  }

  function addControl(item, stall) {
    var inCart = cart.quantityOf(item.id);
    var label = esc(item.name);
    if (!stall.isOpen) return '<button class="add-button" type="button" disabled>Stall closed</button>';
    if (item.quantity <= 0) return '<button class="add-button" type="button" disabled>Sold out</button>';
    if (!inCart) {
      return '<button class="add-button" type="button" data-add="' + esc(item.id) + '" aria-label="Add ' + label + ' to cart">' +
        '<span aria-hidden="true">＋</span> Add</button>';
    }
    return '<div class="stepper" role="group" aria-label="' + label + ' in cart">' +
      '<button type="button" data-step="-1" data-item="' + esc(item.id) + '" aria-label="Remove one ' + label + '">−</button>' +
      '<span aria-live="polite">' + inCart + '<span class="visually-hidden"> in cart</span></span>' +
      '<button type="button" data-step="1" data-item="' + esc(item.id) + '" aria-label="Add one more ' + label + '"' +
      (inCart >= item.quantity ? ' disabled' : '') + '>＋</button></div>';
  }

  function renderMenu() {
    var section = $('menu-section');
    var stall = stallById(state.selectedId);
    section.hidden = !stall;
    if (!stall) return;

    $('menu-eyebrow').textContent = stall.name.toUpperCase() + ' MENU';
    $('menu-title').textContent = stall.name;
    var prep = catalog.prepLabel(stall.prepMin, stall.prepMax);
    $('menu-subtitle').textContent = [stall.tagline, prep ? 'Usually ready in ' + prep : ''].filter(Boolean).join(' · ');

    var banner = $('closed-banner');
    banner.hidden = stall.isOpen;
    banner.textContent = stall.isOpen ? '' : stall.name + ' is closed right now. You can look at the menu, but ordering opens when the stall does.';

    var all = itemsOf(stall.id);
    var present = catalog.CATEGORIES.filter(function (c) { return all.some(function (i) { return i.category === c; }); });
    if (state.category !== 'all' && present.indexOf(state.category) === -1) state.category = 'all';
    $('category-chips').innerHTML = ['all'].concat(present).map(function (c) {
      var count = c === 'all' ? all.length : all.filter(function (i) { return i.category === c; }).length;
      return '<button class="chip" type="button" data-category="' + esc(c) + '" aria-pressed="' + (state.category === c) + '">' +
        (c === 'all' ? 'All items' : esc(c)) + ' <span class="chip-count">' + count + '</span></button>';
    }).join('');

    var shown = all.filter(function (i) {
      return (state.category === 'all' || i.category === state.category) && matches(i.name + ' ' + i.description + ' ' + i.category);
    }).sort(function (a, b) { return (b.quantity > 0) - (a.quantity > 0) || a.name.localeCompare(b.name); });

    foodGrid.innerHTML = shown.map(function (item) {
      return '<article class="food-card' + (item.quantity <= 0 ? ' is-sold-out' : '') + '" aria-label="' + esc(item.name) + '">' +
        '<div class="food-image">' + (item.imageUrl ? '<img src="' + esc(item.imageUrl) + '" alt="" loading="lazy">' : '') + '</div>' +
        '<div class="food-body">' +
          '<p class="food-category">' + esc(item.category) + '</p>' +
          '<h3 class="food-title">' + esc(item.name) + '</h3>' +
          '<p class="food-desc">' + (esc(item.description) || '&nbsp;') + '</p>' +
          '<div class="food-bottom"><div><strong class="food-price">' + money(item.price) + '</strong>' + stockText(item) + '</div>' +
          '<div class="food-action">' + addControl(item, stall) + '</div></div>' +
        '</div></article>';
    }).join('');

    $('menu-status').textContent = plural(shown.length, 'item', 'items') + ' shown';
    var empty = $('menu-empty');
    empty.hidden = shown.length > 0;
    if (!shown.length) {
      empty.innerHTML = all.length
        ? '<h3>Nothing here matches</h3><p>Try another category, or clear your search.</p><button class="outline-button" type="button" data-clear-search>Show all items</button>'
        : '<h3>' + esc(stall.name) + ' has no items yet</h3><p>Check back later or choose another stall.</p>';
    }
  }

  $('category-chips').addEventListener('click', function (event) {
    var chip = event.target.closest('[data-category]');
    if (!chip) return;
    state.category = chip.dataset.category;
    renderMenu();
    var again = document.querySelector('[data-category="' + chip.dataset.category + '"]');
    if (again) again.focus();
  });

  // Add / step buttons on the menu cards (re-rendered, so keep focus on the same control).
  foodGrid.addEventListener('click', function (event) {
    var add = event.target.closest('[data-add]');
    var step = event.target.closest('[data-step]');
    if (!add && !step) return;
    var id = add ? add.dataset.add : step.dataset.item;
    var item = itemById(id);
    if (!item) return;
    var next = cart.quantityOf(id) + (add ? 1 : Number(step.dataset.step));
    next = Math.max(0, Math.min(next, item.quantity));
    cart.setQuantity(id, next);
    if (add) ui.toast(item.name + ' added to your cart.', 'success');
    var focusSel = next === 0 ? '[data-add="' + id + '"]'
      : (add ? '[data-step="1"][data-item="' + id + '"]' : '[data-step="' + step.dataset.step + '"][data-item="' + id + '"]');
    var target = document.querySelector(focusSel) || document.querySelector('[data-step="-1"][data-item="' + id + '"]');
    if (target) target.focus();
  });

  /* ---------- Search ---------- */

  var search = $('buyer-search');
  search.addEventListener('input', function () { state.query = search.value; renderStalls(); renderMenu(); });
  document.addEventListener('click', function (event) {
    if (!event.target.closest('[data-clear-search]')) return;
    state.query = '';
    state.category = 'all';
    search.value = '';
    renderStalls();
    renderMenu();
    search.focus();
  });

  /* ---------- Cart ---------- */

  // Drops items that left the menu and lowers quantities above the stock left.
  function reconcileCart() {
    if (!state.items.length && !state.stalls.length) return;
    var changed = [];
    var lines = cart.lines().map(function (line) {
      var item = itemById(line.itemId);
      if (!item) { changed.push('an item that is no longer on the menu'); return null; }
      if (line.quantity > item.quantity) {
        changed.push(item.name + (item.quantity ? ' (only ' + item.quantity + ' left)' : ' (sold out)'));
        return { itemId: line.itemId, quantity: item.quantity };
      }
      return line;
    }).filter(Boolean);
    if (changed.length) {
      cart.save(lines);
      ui.toast('Your cart was updated: ' + changed.join(', ') + '.', 'error');
    }
  }

  function cartGroups() {
    var groups = [];
    var byStall = {};
    cart.lines().forEach(function (line) {
      var item = itemById(line.itemId);
      if (!item) return;
      var stall = stallById(item.stallId);
      if (!byStall[item.stallId]) { byStall[item.stallId] = { stall: stall, lines: [], subtotal: 0 }; groups.push(byStall[item.stallId]); }
      byStall[item.stallId].lines.push({ item: item, quantity: line.quantity });
      byStall[item.stallId].subtotal += item.price * line.quantity;
    });
    return groups;
  }

  function cartProblems(groups) {
    var closed = groups.filter(function (g) { return !g.stall || !g.stall.isOpen; });
    if (closed.length) return 'Remove the items from ' + closed.map(function (g) { return g.stall ? g.stall.name : 'a closed stall'; }).join(' and ') + ' (closed) to check out.';
    return '';
  }

  function renderCart() {
    var groups = cartGroups();
    var total = groups.reduce(function (sum, g) { return sum + g.subtotal; }, 0);
    var count = cart.count();
    var body = $('cart-body');

    if (!groups.length) {
      body.innerHTML = '<div class="cart-empty"><span aria-hidden="true">🛒</span><strong>Your cart is empty</strong><p>Choose a stall and add food to start your order.</p></div>';
    } else {
      body.innerHTML = groups.map(function (g) {
        var closed = !g.stall.isOpen;
        return '<section class="cart-group" aria-label="' + esc(g.stall.name) + '">' +
          '<div class="cart-stall"><strong>' + esc(g.stall.name) + '</strong>' +
            (closed ? '<span class="badge is-closed">Closed</span>' : '<span class="muted small">' + money(g.subtotal) + '</span>') + '</div>' +
          g.lines.map(function (l) {
            var name = esc(l.item.name);
            return '<div class="cart-line">' +
              '<span class="cart-thumb">' + (l.item.imageUrl ? '<img src="' + esc(l.item.imageUrl) + '" alt="">' : '') + '</span>' +
              '<div class="cart-line-main"><strong>' + name + '</strong><small>' + money(l.item.price) + ' each</small>' +
                '<div class="stepper small" role="group" aria-label="' + name + ' quantity">' +
                  '<button type="button" data-cart-step="-1" data-item="' + esc(l.item.id) + '" aria-label="Remove one ' + name + '">−</button>' +
                  '<span>' + l.quantity + '</span>' +
                  '<button type="button" data-cart-step="1" data-item="' + esc(l.item.id) + '" aria-label="Add one more ' + name + '"' + (l.quantity >= l.item.quantity ? ' disabled' : '') + '>＋</button>' +
                '</div></div>' +
              '<div class="cart-line-end"><strong>' + money(l.item.price * l.quantity) + '</strong>' +
                '<button class="text-button" type="button" data-remove="' + esc(l.item.id) + '" aria-label="Remove ' + name + ' from cart">Remove</button></div>' +
            '</div>';
          }).join('') + '</section>';
      }).join('');
    }

    $('cart-total').textContent = money(total);
    $('cart-footer').hidden = !groups.length;
    var problem = cartProblems(groups);
    $('cart-note').textContent = problem || (groups.length > 1
      ? 'This becomes ' + groups.length + ' orders, one per stall, each with its own QR code.'
      : 'You choose pickup time and payment at checkout.');
    $('cart-note').classList.toggle('is-error', Boolean(problem));
    $('checkout-button').disabled = !groups.length || Boolean(problem);

    var bar = $('cart-bar');
    bar.hidden = count === 0;
    $('cart-bar-count').textContent = plural(count, 'item', 'items');
    $('cart-bar-total').textContent = money(total);
  }

  var drawer = $('cart-drawer');
  function openCart() { renderCart(); if (!drawer.open) drawer.showModal(); }
  ui.openCart = openCart;
  $('cart-bar').addEventListener('click', openCart);
  drawer.addEventListener('click', function (event) {
    if (event.target === drawer) { drawer.close(); return; }
    var stepBtn = event.target.closest('[data-cart-step]');
    var removeBtn = event.target.closest('[data-remove]');
    if (stepBtn) {
      var item = itemById(stepBtn.dataset.item);
      var next = Math.max(0, Math.min(cart.quantityOf(stepBtn.dataset.item) + Number(stepBtn.dataset.cartStep), item ? item.quantity : 0));
      cart.setQuantity(stepBtn.dataset.item, next);
      var again = drawer.querySelector('[data-cart-step="' + stepBtn.dataset.cartStep + '"][data-item="' + stepBtn.dataset.item + '"]');
      (again && !again.disabled ? again : drawer.querySelector('.icon-close')).focus();
    }
    if (removeBtn) {
      var removed = itemById(removeBtn.dataset.remove);
      cart.setQuantity(removeBtn.dataset.remove, 0);
      if (removed) ui.toast(removed.name + ' removed from your cart.');
      drawer.querySelector('.icon-close').focus();
    }
  });
  drawer.querySelector('[data-close]').addEventListener('click', function () { drawer.close(); });

  cart.onChange(function () { renderCart(); renderMenu(); });

  /* ---------- Checkout ---------- */

  var checkout = $('checkout-dialog');
  var form = $('checkout-form');
  var pickup = $('pickup-time');
  var placeButton = $('place-order');
  checkout.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', function () { checkout.close(); }); });
  checkout.addEventListener('click', function (event) { if (event.target === checkout) checkout.close(); });

  function paintCheckout() {
    var groups = cartGroups();
    var total = groups.reduce(function (sum, g) { return sum + g.subtotal; }, 0);
    $('checkout-summary').innerHTML = groups.map(function (g) {
      var qty = g.lines.reduce(function (s, l) { return s + l.quantity; }, 0);
      return '<div class="summary-row"><span><strong>' + esc(g.stall.name) + '</strong><small>' + plural(qty, 'item', 'items') + '</small></span><span>' + money(g.subtotal) + '</span></div>';
    }).join('') + '<div class="summary-row total"><span>Total</span><strong>' + money(total) + '</strong></div>';
    var qr = store.paymentReady; // QR codes and the payment step arrive with Cycle 4
    $('checkout-note').textContent = groups.length > 1
      ? 'You’ll get ' + groups.length + ' separate orders, one for each stall' + (qr ? ', each with its own QR code.' : '.')
      : (qr ? 'Show your order’s QR code at the stall to claim it.' : 'Give your order number at the stall to claim it.');
    placeButton.textContent = (qr ? 'Continue to payment · ' : 'Place order · ') + money(total);
  }

  $('checkout-button').addEventListener('click', function () {
    if ($('checkout-button').disabled) return;
    $('checkout-error').textContent = '';
    $('pickup-error').textContent = '';
    pickup.removeAttribute('aria-invalid');
    paintCheckout();
    drawer.close();
    checkout.showModal();
  });

  pickup.addEventListener('input', function () { $('pickup-error').textContent = ''; pickup.removeAttribute('aria-invalid'); });

  function readPickup() {
    if (!pickup.value) return { time: null };
    var parts = pickup.value.split(':');
    var when = new Date();
    when.setHours(Number(parts[0]), Number(parts[1]), 0, 0);
    var earliest = new Date(Date.now() + 11 * 60000); // the server needs 10 minutes; 1 more covers the trip there
    if (when < earliest) {
      return { error: 'Choose a time at least 11 minutes from now (' + earliest.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + ' or later). Pickup is for today only.' };
    }
    return { time: when };
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (placeButton.disabled) return;
    $('checkout-error').textContent = '';
    var p = readPickup();
    if (p.error) {
      $('pickup-error').textContent = p.error;
      pickup.setAttribute('aria-invalid', 'true');
      pickup.focus();
      return;
    }
    var label = placeButton.textContent;
    placeButton.disabled = true;
    placeButton.textContent = 'Placing order…';
    // Orders start as Cash on pickup; the buyer can switch to online on the payment page.
    store.placeOrders({ lines: cart.lines(), pickupTime: p.time, paymentMode: 'cash' }).then(function (orders) {
      cart.clear();
      window.location.href = 'payment.html?orders=' + orders.map(function (o) { return encodeURIComponent(o.id); }).join(',');
      return new Promise(function () {}); // leaving the page
    }).catch(function (error) {
      var message = error.message || 'Your order could not be placed. Try again.';
      if (error.code === 'stock') {
        // loadData() below lowers the cart to what's left, so tell the buyer it's already fixed.
        message = message.replace(/ (Lower|Remove) .*$/, '') + ' Your cart was updated to match. Check the total, then place the order again.';
      }
      if (error.code === 'pickup') {
        $('pickup-error').textContent = message;
        pickup.setAttribute('aria-invalid', 'true');
        pickup.focus();
        return;
      }
      $('checkout-error').textContent = message;
      if (error.code === 'network' || error.code === 'auth') return; // nothing changed on the menu; keep the cart as it is
      return loadData().then(paintCheckout);
    }).then(function () {
      placeButton.disabled = false;
      if (checkout.open) paintCheckout(); else placeButton.textContent = label;
    });
  });

  /* ---------- Load ---------- */

  function loadData() {
    return Promise.all([store.listStalls(), store.listItems()]).then(function (results) {
      state.stalls = results[0].slice().sort(function (a, b) { return (b.isOpen - a.isOpen) || a.name.localeCompare(b.name); });
      state.items = results[1];
      if (!stallById(state.selectedId)) {
        var first = state.stalls.filter(function (s) { return s.isOpen; })[0] || state.stalls[0];
        state.selectedId = first ? first.id : null;
      }
      reconcileCart();
      renderStalls();
      renderMenu();
      renderCart();
    });
  }

  loadData().then(function () {
    if (location.hash === '#cart') {
      history.replaceState(null, '', location.pathname);
      openCart();
    }
  }).catch(function (error) {
    stallGrid.setAttribute('aria-busy', 'false');
    stallGrid.innerHTML = '';
    var empty = $('stall-empty');
    empty.hidden = false;
    empty.innerHTML = '<h3>Stalls could not be loaded</h3><p>' + esc(error.message || 'Check your connection and try again.') + '</p>' +
      '<button class="outline-button" type="button" onclick="location.reload()">Try again</button>';
  });
})();
