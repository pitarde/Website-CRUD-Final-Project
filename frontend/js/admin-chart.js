/*
 * Single-series bar chart (window.QuickieBarChart), same look as the stall sales report:
 * thin bars with 4px rounded tops, recessive grid, only the peak labelled, tooltip on hover and keyboard focus.
 *
 *   QuickieBarChart.render({ chart, axis, tip, buckets: [{ label, long, value, detail }], format, short, name, labelEvery })
 *   labelEvery (optional): label only every Nth bar, for long ranges such as 30 days.
 */
(function () {
  'use strict';

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function niceMax(v) {
    if (v <= 0) return 4;
    var mag = Math.pow(10, Math.floor(Math.log10(v)));
    var steps = [1, 2, 2.5, 5, 10];
    for (var i = 0; i < steps.length; i++) if (steps[i] * mag >= v) return steps[i] * mag;
    return 10 * mag;
  }

  function render(o) {
    var format = o.format || String;
    var short = o.short || format;
    var values = o.buckets.map(function (b) { return b.value; });
    var max = Math.max.apply(null, values.concat([0]));
    var top = niceMax(max);
    o.axis.innerHTML = [top, top / 2, 0].map(function (v) { return '<span>' + esc(short(v)) + '</span>'; }).join('');
    var peak = max > 0 ? values.indexOf(max) : -1;
    o.chart.style.setProperty('--cols', o.buckets.length);
    o.chart.classList.toggle('is-dense', o.buckets.length > 8 && !o.labelEvery);
    o.chart.classList.toggle('is-spaced', !!o.labelEvery);
    o.chart.setAttribute('role', 'group');
    o.chart.setAttribute('aria-label', (o.name || 'Chart') + ': ' + (peak >= 0 ? 'highest ' + format(max) + ' on ' + o.buckets[peak].long : 'no data yet') + '. Use Tab to read each bar.');
    o.chart.innerHTML = o.buckets.map(function (b, i) {
      var h = b.value > 0 ? Math.max(2, (b.value / top) * 100) : 0;
      return '<div class="chart-col" tabindex="0" data-i="' + i + '" aria-label="' + esc(b.long + ': ' + format(b.value) + (b.detail ? ', ' + b.detail : '')) + '">' +
        '<div class="bar-area" style="--h:' + h + '%">' +
          (i === peak ? '<span class="peak-label" aria-hidden="true">' + esc(short(b.value)) + '</span>' : '') +
          '<b class="chart-bar' + (b.value ? '' : ' is-zero') + '" style="height:' + h + '%"></b></div>' +
        '<span class="chart-label" aria-hidden="true">' + (o.labelEvery && i % o.labelEvery ? '' : esc(b.label)) + '</span></div>';
    }).join('');

    o.chart._opts = o; // listeners always read the latest render
    if (!o.chart.dataset.wired) {
      o.chart.dataset.wired = '1';
      var el = o.chart;
      var show = function (col) {
        var opts = el._opts;
        var f = opts.format || String;
        var b = opts.buckets[Number(col.dataset.i)];
        opts.tip.innerHTML = '<strong>' + esc(b.long) + '</strong><span>' + esc(f(b.value)) + '</span>' + (b.detail ? '<small>' + esc(b.detail) + '</small>' : '');
        opts.tip.hidden = false;
        var panel = col.closest('.report-panel').getBoundingClientRect();
        var r = col.getBoundingClientRect();
        opts.tip.style.left = Math.min(Math.max(r.left + r.width / 2 - panel.left, 70), panel.width - 70) + 'px';
        opts.tip.style.top = (r.top - panel.top + 8) + 'px';
      };
      var hide = function () { el._opts.tip.hidden = true; };
      el.addEventListener('mouseover', function (e) { var c = e.target.closest('.chart-col'); if (c) show(c); });
      el.addEventListener('mouseleave', hide);
      el.addEventListener('focusin', function (e) { var c = e.target.closest('.chart-col'); if (c) show(c); });
      el.addEventListener('focusout', hide);
    }
  }

  window.QuickieBarChart = { render: render };
})();
