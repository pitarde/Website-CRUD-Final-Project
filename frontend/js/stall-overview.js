/* Stall Overview: greeting, menu counts, and items that need restocking. */
(function () {
  'use strict';

  var store = window.QuickieStallStore;
  var ui = window.QuickieStall;
  if (!ui || !ui.esc) return;

  var hour = new Date().getHours();
  var part = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  document.getElementById('greeting').textContent = part + ', ' + ui.session.fullName.split(' ')[0];

  var list = document.getElementById('attention-list');

  store.listItems().then(function (items) {
    var active = items.filter(function (i) { return !i.isArchived; });
    var low = active.filter(function (i) { return store.stockLevel(i) === 'low'; });
    var sold = active.filter(function (i) { return store.stockLevel(i) === 'sold-out'; });
    document.getElementById('stat-active').textContent = active.length;
    document.getElementById('stat-low').textContent = low.length;
    document.getElementById('stat-sold').textContent = sold.length;

    var needs = sold.concat(low.sort(function (a, b) { return a.quantity - b.quantity; }));
    list.setAttribute('aria-busy', 'false');
    if (!needs.length) {
      list.innerHTML = '<li><span class="muted">✓ Everything on your menu is well stocked.</span></li>';
      return;
    }
    list.innerHTML = needs.slice(0, 5).map(function (item) {
      var level = store.stockLevel(item);
      var stock = level === 'sold-out' ? 'Sold out' : item.quantity + ' left';
      return '<li>' +
        (item.imageUrl ? '<img src="' + ui.esc(item.imageUrl) + '" alt="">' : '<img alt="">') +
        '<span class="info"><strong>' + ui.esc(item.name) + '</strong>' +
        '<span class="badge is-' + level + '">' + stock + '</span></span>' +
        '<a class="outline-button" href="menu.html#edit-' + encodeURIComponent(item.id) + '" aria-label="Update stock for ' + ui.esc(item.name) + '">Restock</a>' +
        '</li>';
    }).join('');
  }).catch(function (error) {
    list.setAttribute('aria-busy', 'false');
    list.innerHTML = '<li><span class="muted">' + ui.esc(error.message || 'Your menu could not be loaded.') + '</span></li>';
  });
})();
