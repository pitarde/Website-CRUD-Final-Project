/* Menu page: list, search, filter, tabs, add, edit, archive, restore. */
(function () {
  'use strict';

  var store = window.QuickieStallStore;
  var ui = window.QuickieStall;
  if (!ui || !ui.esc) return; // redirecting to sign-in

  var state = { items: [], view: 'active', query: '', stock: 'all', editingId: null, archivingId: null };

  var grid = document.getElementById('menu-grid');
  var empty = document.getElementById('empty-state');
  var resultsStatus = document.getElementById('results-status');
  var search = document.getElementById('menu-search');
  var stockFilter = document.getElementById('stock-filter');
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.tab'));
  var panel = document.getElementById('menu-panel');

  var LEVEL_LABEL = { available: 'Available', low: 'Low stock', 'sold-out': 'Sold out' };

  /* ---------- Rendering ---------- */

  function visibleItems() {
    var q = state.query.trim().toLowerCase();
    return state.items.filter(function (item) {
      if (item.isArchived !== (state.view === 'archived')) return false;
      if (state.stock !== 'all' && store.stockLevel(item) !== state.stock) return false;
      if (q && (item.name + ' ' + item.description + ' ' + item.category).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
  }

  function cardHtml(item) {
    var level = store.stockLevel(item);
    var badge = item.isArchived
      ? '<span class="badge is-archived">Archived</span>'
      : '<span class="badge is-' + level + '">' + LEVEL_LABEL[level] + '</span>';
    var image = item.imageUrl
      ? '<img src="' + ui.esc(item.imageUrl) + '" alt="" loading="lazy">'
      : '<span class="no-image">No photo</span>';
    var stockClass = item.isArchived ? '' : (level === 'available' ? '' : ' class="is-' + level + '"');
    var actions = item.isArchived
      ? '<button class="outline-button" type="button" data-action="restore">Restore to menu</button>'
      : '<button class="outline-button" type="button" data-action="edit">Edit item</button>' +
        '<button class="ghost-button" type="button" data-action="archive">Archive</button>';
    return '<article class="food-card' + (item.isArchived ? ' is-archived' : '') + '" data-id="' + ui.esc(item.id) + '" aria-label="' + ui.esc(item.name) + '">' +
      '<div class="food-image">' + image + '</div>' +
      '<div class="food-body">' +
        '<p class="food-category">' + ui.esc(item.category) + '</p>' +
        '<div class="food-title-row"><h3>' + ui.esc(item.name) + '</h3>' + badge + '</div>' +
        '<p class="food-desc">' + (ui.esc(item.description) || '&nbsp;') + '</p>' +
        '<div class="food-meta"><strong>' + ui.money(item.price) + '</strong><span' + stockClass + '>' + item.quantity + ' in stock</span></div>' +
        '<div class="food-actions">' + actions + '</div>' +
      '</div></article>';
  }

  function showEmpty(title, text, actionLabel, action) {
    empty.hidden = false;
    document.getElementById('empty-title').textContent = title;
    document.getElementById('empty-text').textContent = text;
    var button = document.getElementById('empty-action');
    button.hidden = !actionLabel;
    button.textContent = actionLabel || '';
    button.onclick = action || null;
  }

  function render() {
    var active = state.items.filter(function (i) { return !i.isArchived; });
    var archived = state.items.length - active.length;
    document.getElementById('count-active').textContent = active.length;
    document.getElementById('count-archived').textContent = archived;

    var weekAgo = Date.now() - 7 * 86400000;
    var addedThisWeek = active.filter(function (i) { return new Date(i.createdAt).getTime() >= weekAgo; }).length;
    document.getElementById('stat-active').textContent = active.length;
    var note = document.getElementById('stat-active-note');
    note.textContent = addedThisWeek ? '↑ ' + addedThisWeek + ' added this week' : 'On your menu';
    note.classList.toggle('is-positive', addedThisWeek > 0);
    document.getElementById('stat-low').textContent = active.filter(function (i) { return store.stockLevel(i) === 'low'; }).length;
    document.getElementById('stat-sold').textContent = active.filter(function (i) { return store.stockLevel(i) === 'sold-out'; }).length;

    var items = visibleItems();
    grid.setAttribute('aria-busy', 'false');
    grid.innerHTML = items.map(cardHtml).join('');
    empty.hidden = true;

    var filtered = state.query.trim() || state.stock !== 'all';
    if (!items.length) {
      if (filtered) {
        showEmpty('No items match', 'Try a different name or stock filter.', 'Clear search and filter', clearFilters);
      } else if (state.view === 'archived') {
        showEmpty('No archived items', 'Items you archive are kept here, so you can restore them later.');
      } else {
        showEmpty('Your menu is empty', 'Add your first food item so buyers can order from your stall.', 'Add food item', function () { openItemDialog(null); });
      }
    }
    resultsStatus.textContent = items.length + (items.length === 1 ? ' item shown' : ' items shown');
  }

  function clearFilters() {
    state.query = '';
    state.stock = 'all';
    search.value = '';
    stockFilter.value = 'all';
    render();
    search.focus();
  }

  function load() {
    return store.listItems().then(function (items) {
      state.items = items;
      render();
    }).catch(function (error) {
      grid.setAttribute('aria-busy', 'false');
      grid.innerHTML = '';
      showEmpty('Your menu could not be loaded', error.message || 'Check your connection and try again.', 'Try again', function () { load(); });
    });
  }

  function findItem(id) { return state.items.filter(function (i) { return i.id === id; })[0]; }
  function replaceItem(saved) {
    var index = state.items.findIndex(function (i) { return i.id === saved.id; });
    if (index === -1) state.items.unshift(saved); else state.items[index] = saved;
  }

  /* ---------- Tabs, search, filter ---------- */

  function selectTab(tab, focus) {
    tabs.forEach(function (t) {
      var selected = t === tab;
      t.setAttribute('aria-selected', String(selected));
      t.tabIndex = selected ? 0 : -1;
    });
    panel.setAttribute('aria-labelledby', tab.id);
    state.view = tab.dataset.view;
    if (focus) tab.focus();
    render();
  }
  tabs.forEach(function (tab, index) {
    tab.addEventListener('click', function () { selectTab(tab); });
    tab.addEventListener('keydown', function (event) {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      event.preventDefault();
      var next = tabs[(index + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      selectTab(next, true);
    });
  });

  search.addEventListener('input', function () { state.query = search.value; render(); });
  stockFilter.addEventListener('change', function () { state.stock = stockFilter.value; render(); });

  /* ---------- Card actions ---------- */

  grid.addEventListener('click', function (event) {
    var button = event.target.closest('button[data-action]');
    if (!button) return;
    var item = findItem(button.closest('.food-card').dataset.id);
    if (!item) return;
    var action = button.dataset.action;
    if (action === 'edit') openItemDialog(item);
    if (action === 'archive') openArchiveDialog(item);
    if (action === 'restore') {
      button.disabled = true;
      button.textContent = 'Restoring…';
      store.setArchived(item.id, false).then(function (saved) {
        replaceItem(saved);
        render();
        ui.toast(saved.name + ' is back on your menu.', 'success');
      }).catch(function (error) {
        button.disabled = false;
        button.textContent = 'Restore to menu';
        ui.toast(error.message, 'error');
      });
    }
  });

  /* ---------- Dialog helpers ---------- */

  function wireDialog(dialog) {
    dialog.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', function () { dialog.close(); }); });
    dialog.addEventListener('click', function (event) { if (event.target === dialog) dialog.close(); }); // click on the dimmed area
  }

  /* ---------- Add / edit dialog ---------- */

  var itemDialog = document.getElementById('item-dialog');
  var form = document.getElementById('item-form');
  var fields = {
    image: document.getElementById('item-image'),
    name: document.getElementById('item-name'),
    category: document.getElementById('item-category'),
    price: document.getElementById('item-price'),
    quantity: document.getElementById('item-quantity'),
    description: document.getElementById('item-description')
  };
  var errors = {
    image: document.getElementById('image-error'),
    name: document.getElementById('name-error'),
    category: document.getElementById('category-error'),
    price: document.getElementById('price-error'),
    quantity: document.getElementById('quantity-error')
  };
  var uploadBox = document.getElementById('upload-box');
  var uploadPreview = document.getElementById('upload-preview');
  var uploadTitle = document.getElementById('upload-title');
  var uploadButton = document.getElementById('upload-button');
  var formError = document.getElementById('item-form-error');
  var saveButton = document.getElementById('item-save');
  var pendingImage = null;
  var previewUrl = null;
  wireDialog(itemDialog);

  fields.category.innerHTML = '<option value="">Choose a category</option>' +
    window.QuickieCatalog.CATEGORIES.map(function (c) { return '<option>' + ui.esc(c) + '</option>'; }).join('');

  function setError(key, message) {
    errors[key].textContent = message || '';
    var input = fields[key];
    if (message) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
    if (key === 'image') uploadBox.classList.toggle('is-invalid', Boolean(message));
  }

  function showImage(url, title) {
    uploadPreview.innerHTML = url ? '<img src="' + ui.esc(url) + '" alt="">' : '＋';
    uploadTitle.textContent = title;
    uploadButton.textContent = url ? 'Change photo' : 'Choose photo';
  }

  function openItemDialog(item) {
    state.editingId = item ? item.id : null;
    form.reset();
    Object.keys(errors).forEach(function (k) { setError(k, ''); });
    formError.textContent = '';
    pendingImage = null;
    if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = null; }

    document.getElementById('item-dialog-title').textContent = item ? 'Edit food item' : 'Add food item';
    document.getElementById('item-dialog-subtitle').textContent = item
      ? 'Update what buyers see for this item.'
      : 'Add the details buyers need to order this item.';
    saveButton.textContent = item ? 'Save changes' : 'Save item';
    if (item) {
      fields.name.value = item.name;
      fields.category.value = item.category;
      fields.price.value = item.price.toFixed(2);
      fields.quantity.value = item.quantity;
      fields.description.value = item.description;
      showImage(item.imageUrl, item.imageUrl ? 'Current photo' : 'Food photo');
    } else {
      showImage(null, 'Food photo');
    }
    itemDialog.showModal();
    (item ? fields.quantity : fields.name).focus();
  }

  fields.image.addEventListener('change', function () {
    var file = fields.image.files[0];
    if (!file) return;
    var problem = store.checkImage(file);
    if (problem) {
      fields.image.value = '';
      setError('image', problem);
      return;
    }
    setError('image', '');
    pendingImage = file;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(file);
    showImage(previewUrl, file.name);
  });

  ['name', 'category', 'price', 'quantity'].forEach(function (key) {
    fields[key].addEventListener('input', function () { setError(key, ''); });
  });

  function validate() {
    var first = null;
    var editing = state.editingId ? findItem(state.editingId) : null;
    function fail(key, message) { setError(key, message); first = first || fields[key]; }

    if (!pendingImage && !(editing && editing.imageUrl)) fail('image', 'Add a photo so buyers can see the food.');
    if (!fields.name.value.trim()) fail('name', 'Enter the food name.');
    if (!fields.category.value) fail('category', 'Choose a category.');

    var price = fields.price.value.trim();
    var priceNumber = Number(price);
    if (!price) fail('price', 'Enter the price.');
    else if (!isFinite(priceNumber) || priceNumber < 1) fail('price', 'Price must be at least ₱1.00.');
    else if (priceNumber > 9999.99) fail('price', 'Price must be ₱9,999.99 or less.');
    else if (!/^\d+(\.\d{1,2})?$/.test(price)) fail('price', 'Use at most 2 decimal places, like 85.50.');

    var qty = fields.quantity.value.trim();
    var qtyNumber = Number(qty);
    if (qty === '') fail('quantity', 'Enter how many are available.');
    else if (!/^\d+$/.test(qty)) fail('quantity', 'Use a whole number, like 20.');
    else if (qtyNumber > 999) fail('quantity', 'Quantity must be 999 or less.');

    if (first) {
      if (first === fields.image) uploadButton.focus(); else first.focus();
      return false;
    }
    return true;
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    formError.textContent = '';
    if (saveButton.disabled || !validate()) return;

    var label = saveButton.textContent;
    saveButton.disabled = true;
    saveButton.textContent = 'Saving…';
    store.saveItem({
      id: state.editingId,
      name: fields.name.value,
      category: fields.category.value,
      price: fields.price.value,
      quantity: fields.quantity.value,
      description: fields.description.value,
      imageFile: pendingImage
    }).then(function (saved) {
      var isNew = !state.editingId;
      replaceItem(saved);
      itemDialog.close();
      if (isNew && state.view !== 'active') selectTab(tabs[0]); else render();
      ui.toast(isNew ? saved.name + ' was added to your menu.' : saved.name + ' was updated.', 'success');
    }).catch(function (error) {
      formError.textContent = error.message || 'The item could not be saved. Try again.';
    }).then(function () {
      saveButton.disabled = false;
      saveButton.textContent = label;
    });
  });

  /* ---------- Archive dialog ---------- */

  var archiveDialog = document.getElementById('archive-dialog');
  var archiveConfirm = document.getElementById('archive-confirm');
  var archiveError = document.getElementById('archive-error');
  wireDialog(archiveDialog);

  function openArchiveDialog(item) {
    state.archivingId = item.id;
    archiveError.textContent = '';
    document.getElementById('archive-title').textContent = 'Archive ' + item.name + '?';
    document.getElementById('archive-text').textContent =
      'Buyers will no longer see it on your menu. You can restore it anytime from the Archived tab.';
    archiveDialog.showModal();
    archiveDialog.querySelector('.ghost-button').focus();
  }

  archiveConfirm.addEventListener('click', function () {
    archiveConfirm.disabled = true;
    archiveConfirm.textContent = 'Archiving…';
    store.setArchived(state.archivingId, true).then(function (saved) {
      replaceItem(saved);
      archiveDialog.close();
      render();
      ui.toast(saved.name + ' was archived. Find it in the Archived tab.', 'success');
    }).catch(function (error) {
      archiveError.textContent = error.message || 'The item could not be archived. Try again.';
    }).then(function () {
      archiveConfirm.disabled = false;
      archiveConfirm.textContent = 'Archive item';
    });
  });

  /* ---------- Start ---------- */

  document.getElementById('open-add').addEventListener('click', function () { openItemDialog(null); });

  // Links from other pages: menu.html#add, menu.html#edit-<id>, menu.html#filter-low
  function handleHash() {
    var hash = decodeURIComponent(location.hash.slice(1));
    if (!hash) return;
    history.replaceState(null, '', location.pathname);
    if (hash === 'add') openItemDialog(null);
    else if (hash.indexOf('edit-') === 0) { var item = findItem(hash.slice(5)); if (item) openItemDialog(item); }
    else if (hash.indexOf('filter-') === 0) { state.stock = hash.slice(7); stockFilter.value = state.stock; render(); }
  }

  load().then(function () {
    handleHash();
    window.addEventListener('hashchange', handleHash);
  });
})();
