/*
 * Order QR codes (window.QuickieQR). Draws a real, scannable QR code for an order so the
 * stall can scan it in module 5. Uses the small MIT-licensed "qrcode-generator" library,
 * loaded once from the same CDN as Supabase. If it can't load, the order number is shown instead.
 *
 * QR text format: QUICKIE|<order number>|<qr token>
 */
(function () {
  'use strict';

  var LIB = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
  var loading = null;

  function loadLib() {
    if (window.qrcode) return Promise.resolve(window.qrcode);
    if (!loading) {
      loading = new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.src = LIB;
        s.onload = function () { window.qrcode ? resolve(window.qrcode) : reject(new Error('QR library missing')); };
        s.onerror = function () { loading = null; reject(new Error('QR library could not load')); };
        document.head.appendChild(s);
      });
    }
    return loading;
  }

  function payload(order) { return 'QUICKIE|' + order.number + '|' + order.qrToken; }

  // Puts an SVG QR into `el`. Resolves true when drawn, false when it fell back to text.
  function render(el, order) {
    el.innerHTML = '<span class="qr-loading">Making your QR code…</span>';
    return loadLib().then(function (qrcode) {
      var qr = qrcode(0, 'M');
      qr.addData(payload(order));
      qr.make();
      el.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
      var svg = el.querySelector('svg');
      if (svg) {
        svg.setAttribute('role', 'img');
        svg.setAttribute('aria-label', 'QR code for order ' + order.number);
      }
      return true;
    }).catch(function () {
      el.innerHTML = '<span class="qr-fallback"><strong>' + order.number + '</strong>QR code couldn’t load. Show this order number at the stall.</span>';
      return false;
    });
  }

  window.QuickieQR = { render: render, payload: payload };
})();
