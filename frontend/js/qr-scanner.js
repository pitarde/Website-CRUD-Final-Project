/*
 * Camera QR scanner (window.QuickieScanner).
 *   var scan = QuickieScanner.start(videoElement, onText, onError);  ...  scan.stop();
 * Uses the browser's BarcodeDetector when it can read QR codes, otherwise the MIT-licensed
 * jsQR library (loaded once from jsDelivr). Cameras only work on https:// pages or localhost.
 */
(function () {
  'use strict';

  var JSQR = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js';
  var jsqrLoading = null;

  function loadJsQR() {
    if (window.jsQR) return Promise.resolve(window.jsQR);
    if (!jsqrLoading) {
      jsqrLoading = new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.src = JSQR;
        s.onload = function () { window.jsQR ? resolve(window.jsQR) : reject(new Error('missing')); };
        s.onerror = function () { jsqrLoading = null; reject(new Error('The QR reader could not load. Check your connection, or type the claim code.')); };
        document.head.appendChild(s);
      });
    }
    return jsqrLoading;
  }

  function detector() {
    if (!('BarcodeDetector' in window)) return Promise.resolve(null);
    return window.BarcodeDetector.getSupportedFormats().then(function (formats) {
      return formats.indexOf('qr_code') !== -1 ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null;
    }).catch(function () { return null; });
  }

  function cameraMessage(error) {
    var name = error && error.name;
    if (name === 'NotAllowedError' || name === 'SecurityError') return 'Camera permission was blocked. Allow the camera in your browser, or type the claim code.';
    if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No camera was found on this device. Type the claim code instead.';
    if (name === 'NotReadableError') return 'The camera is being used by another app. Close it, or type the claim code.';
    return (error && error.message) || 'The camera could not start. Type the claim code instead.';
  }

  function start(video, onText, onError) {
    var stopped = false;
    var stream = null;
    var timer = null;
    var canvas = document.createElement('canvas');
    var ctx = canvas.getContext('2d', { willReadFrequently: true });

    function stop() {
      stopped = true;
      clearTimeout(timer);
      if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
      video.srcObject = null;
    }

    if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setTimeout(function () { onError('The camera only works on a secure (https) page or on localhost. Type the claim code instead.'); }, 0);
      return { stop: stop };
    }

    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }).then(function (s) {
      if (stopped) { s.getTracks().forEach(function (t) { t.stop(); }); return null; }
      stream = s;
      video.srcObject = s;
      video.setAttribute('playsinline', '');
      return video.play().then(function () { return Promise.all([detector(), loadJsQR().catch(function () { return null; })]); });
    }).then(function (tools) {
      if (!tools || stopped) return;
      var native = tools[0];
      var jsQR = tools[1];
      if (!native && !jsQR) { onError('The QR reader could not load. Type the claim code instead.'); stop(); return; }

      function tick() {
        if (stopped) return;
        if (video.readyState < 2) { timer = setTimeout(tick, 200); return; }
        var found = native
          ? native.detect(video).then(function (codes) { return codes[0] && codes[0].rawValue; }).catch(function () { return null; })
          : Promise.resolve((function () {
              var w = video.videoWidth, h = video.videoHeight;
              if (!w || !h) return null;
              var scale = Math.min(1, 640 / Math.max(w, h));
              canvas.width = Math.round(w * scale);
              canvas.height = Math.round(h * scale);
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              var img = ctx.getImageData(0, 0, canvas.width, canvas.height);
              var code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
              return code && code.data;
            })());
        found.then(function (text) {
          if (stopped) return;
          if (text) onText(text);
          else timer = setTimeout(tick, 180);
        });
      }
      tick();
    }).catch(function (error) {
      if (!stopped) onError(cameraMessage(error));
      stop();
    });

    return { stop: stop };
  }

  window.QuickieScanner = { start: start };
})();
