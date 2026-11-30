/* Stall settings: stall name, tagline, and prep time. (Open/Closed is the shared status card.) */
(function () {
  'use strict';

  var store = window.QuickieStallStore;
  var catalog = window.QuickieCatalog;
  var ui = window.QuickieStall;
  if (!ui || !ui.esc) return;

  var form = document.getElementById('stall-form');
  var nameInput = document.getElementById('stall-name');
  var taglineInput = document.getElementById('stall-tagline');
  var prepSelect = document.getElementById('stall-prep');
  var nameError = document.getElementById('stall-name-error');
  var save = document.getElementById('stall-save');
  var reset = document.getElementById('stall-reset');
  var saved = null;

  prepSelect.innerHTML = '<option value="">Not set</option>' + catalog.PREP_TIMES.map(function (p) {
    return '<option value="' + p.min + '-' + p.max + '">' + catalog.prepLabel(p.min, p.max) + '</option>';
  }).join('');

  function current() {
    var prep = prepSelect.value ? prepSelect.value.split('-') : [null, null];
    return {
      name: nameInput.value.trim().replace(/\s+/g, ' '),
      tagline: taglineInput.value.trim().replace(/\s+/g, ' '),
      prepMin: prep[0] ? Number(prep[0]) : null,
      prepMax: prep[1] ? Number(prep[1]) : null
    };
  }

  function fill(stall) {
    saved = { name: stall.name, tagline: stall.tagline || '', prepMin: stall.prepMin || null, prepMax: stall.prepMax || null };
    nameInput.value = saved.name;
    taglineInput.value = saved.tagline;
    prepSelect.value = saved.prepMin ? saved.prepMin + '-' + saved.prepMax : '';
    syncButtons();
  }

  function changed() {
    if (!saved) return false;
    var now = current();
    return now.name !== saved.name || now.tagline !== saved.tagline || now.prepMin !== saved.prepMin;
  }

  function syncButtons() {
    var dirty = changed();
    save.disabled = !dirty;
    reset.disabled = !dirty;
  }

  function setError(message) {
    nameError.textContent = message || '';
    if (message) nameInput.setAttribute('aria-invalid', 'true'); else nameInput.removeAttribute('aria-invalid');
  }

  ui.ready.then(function (ctx) { fill(ctx.stall); });

  nameInput.addEventListener('input', function () { setError(''); syncButtons(); });
  taglineInput.addEventListener('input', syncButtons);
  prepSelect.addEventListener('change', syncButtons);

  form.addEventListener('reset', function (event) {
    event.preventDefault();
    fill(saved);
    setError('');
    nameInput.focus();
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var values = current();
    if (values.name.length < 2) {
      setError(values.name ? 'Use at least 2 characters.' : 'Enter your stall name.');
      nameInput.focus();
      return;
    }
    save.disabled = true;
    save.textContent = 'Saving…';
    store.updateStall(values).then(function (stall) {
      fill(stall);
      ui.paintStall(stall);
      ui.toast('Stall profile saved.', 'success');
    }).catch(function (err) {
      if (err.code === 'CONFLICT') { setError(err.message); nameInput.focus(); return; } // name taken: show it next to the field
      ui.toast(err.message || 'Your stall could not be updated. Try again.', 'error');
    }).then(function () {
      save.textContent = 'Save changes';
      syncButtons();
    });
  });
})();
