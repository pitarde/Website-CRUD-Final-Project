/* Fixed lists shared by stall and buyer pages (window.QuickieCatalog). */
(function () {
  'use strict';

  var CATEGORIES = ['Rice meals', 'Snacks', 'Drinks', 'Desserts', 'Others'];

  // Prep time choices a stall can pick in Stall settings, in minutes.
  var PREP_TIMES = [
    { min: 5, max: 10 },
    { min: 10, max: 15 },
    { min: 15, max: 20 },
    { min: 20, max: 30 }
  ];

  function prepLabel(min, max) {
    if (!min || !max) return '';
    return min + '–' + max + ' min';
  }

  var money = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });

  window.QuickieCatalog = {
    CATEGORIES: CATEGORIES,
    PREP_TIMES: PREP_TIMES,
    prepLabel: prepLabel,
    money: function (value) { return money.format(value); }
  };
})();
