/* Module 8, Settings: the order claim grace period. */
(function () {
  'use strict';

  var ui = window.QuickieAdmin;
  if (!ui) return;
  var store = window.QuickieAdminStore;
  var $ = function (id) { return document.getElementById(id); };
  var input = $('grace');
  var save = $('grace-save');
  var saved = null;

  function value() { return Number(input.value); }
  function sync() { save.disabled = saved === null || value() === saved; }
  function setError(msg) {
    $('grace-error').textContent = msg || '';
    if (msg) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
  }

  store.getSettings().then(function (s) { saved = s.gracePeriodMinutes; input.value = saved; sync(); })
    .catch(function (e) { ui.toast(e.message || 'Settings could not be loaded.', 'error'); });

  input.addEventListener('input', function () { setError(''); sync(); });
  document.querySelectorAll('[data-step]').forEach(function (b) {
    b.addEventListener('click', function () {
      var next = Math.min(120, Math.max(5, (value() || 0) + Number(b.dataset.step)));
      input.value = next; setError(''); sync();
    });
  });
  $('grace-reset').addEventListener('click', function () { input.value = 30; setError(''); sync(); input.focus(); });

  $('grace-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var v = value();
    if (!/^\d+$/.test(input.value.trim()) || v < 5 || v > 120) {
      setError('Enter a whole number of minutes from 5 to 120.');
      input.focus();
      return;
    }
    save.disabled = true; save.textContent = 'Saving…';
    store.saveSettings({ gracePeriodMinutes: v }).then(function (s) {
      saved = s.gracePeriodMinutes;
      ui.toast('Grace period saved: ' + saved + ' minutes. It applies to orders marked ready from now on.', 'success');
    }).catch(function (err) { setError(err.message || 'The setting could not be saved.'); })
      .then(function () { save.textContent = 'Save setting'; sync(); });
  });
})();
