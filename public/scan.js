// Reads the label on a box with the camera. The square code holds the address of the shipment, the striped one its number.
// Only a number is taken from what was read, never an address, so a stranger's code can not lead anywhere else.
(function () {
  var box = document.querySelector('[data-scan]');
  if (!box) return;
  var video = box.querySelector('video'), msg = box.querySelector('[data-scan-msg]'), start = box.querySelector('[data-scan-start]'), file = box.querySelector('input[type=file]');
  var canvas = document.createElement('canvas'), pen = canvas.getContext('2d', { willReadFrequently: true }), stream = null, done = false, reader = null, wait = null;
  var say = function (t) { msg.textContent = t; };

  function numberIn(text) {
    text = String(text || '').trim();
    var m = /\/s\/([A-Za-z0-9-]{2,24})\/?$/.exec(text) || /^\*?([A-Za-z]{1,6}-?\d{1,8})\*?$/.exec(text);
    return m ? m[1].toUpperCase() : '';
  }
  function found(text) {
    if (done) return true;
    var no = numberIn(text);
    if (!no) { say('That is another code. Point at the square code on our label.'); return false; }
    done = true; stop(); say('Found ' + no + '. Opening it.');
    if (navigator.vibrate) navigator.vibrate(60);
    location.href = '/s/' + encodeURIComponent(no);
    return true;
  }
  if ('BarcodeDetector' in window) {
    window.BarcodeDetector.getSupportedFormats().then(function (f) {
      var ok = ['qr_code', 'code_39'].filter(function (x) { return f.indexOf(x) !== -1; });
      if (ok.length) reader = new window.BarcodeDetector({ formats: ok });
    }).catch(function () {});
  }
  // The phone's own reader where it has one (it also knows the striped code), else the one that comes with the board.
  function read(src, w, h) {
    var k = Math.min(1, 1000 / Math.max(w, h));
    canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
    pen.drawImage(src, 0, 0, canvas.width, canvas.height);
    var own = function () {
      if (!window.jsQR) return '';
      var im = pen.getImageData(0, 0, canvas.width, canvas.height), c = window.jsQR(im.data, im.width, im.height);
      return c ? c.data : '';
    };
    return reader ? reader.detect(canvas).then(function (r) { return r.length ? r[0].rawValue : own(); }, own) : Promise.resolve(own());
  }
  function look() {
    if (done || !stream) return;
    if (video.readyState < 2) { wait = setTimeout(look, 200); return; }
    read(video, video.videoWidth, video.videoHeight).then(function (t) { if (!t || !found(t)) wait = setTimeout(look, 180); });
  }
  function stop() {
    clearTimeout(wait);
    if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
    stream = null; video.hidden = true; if (!done) start.hidden = false; box.classList.remove('on');
  }
  function open() {
    if (stream) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { say('This device has no camera we can use. Take a picture or type the number.'); return; }
    say('Starting the camera');
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }).then(function (s) {
      stream = s; video.srcObject = s; video.hidden = false; start.hidden = true; box.classList.add('on');
      say('Hold the square code inside the frame'); return video.play();
    }).then(look, function () { stop(); say('The camera did not open. Allow it for this page, take a picture, or type the number.'); });
  }
  start.addEventListener('click', open);
  file.addEventListener('change', function () {
    var f = file.files[0]; if (!f) return;
    say('Reading the picture');
    var im = new Image();
    im.onload = function () { read(im, im.naturalWidth, im.naturalHeight).then(function (t) { URL.revokeObjectURL(im.src); if (!t) say('No code found in that picture. Go closer, or type the number.'); else found(t); }); };
    im.onerror = function () { say('That picture did not open.'); };
    im.src = URL.createObjectURL(f);
  });
  document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); });
  window.addEventListener('pagehide', stop);
  // Coming back with the Back button, the page starts afresh.
  window.addEventListener('pageshow', function (e) { if (e.persisted) { done = false; start.hidden = false; say(''); } });
})();
