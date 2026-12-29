// Signing with a finger. What is drawn goes into a hidden field as a small picture when the form is sent.
(function () {
  document.querySelectorAll('[data-ink]').forEach(function (box) {
    var c = box.querySelector('canvas'), out = box.querySelector('input[type=hidden]'), clear = box.querySelector('[data-ink-clear]'), pen = c.getContext('2d'), down = false, last = null, drawn = false;
    // The page may give the box its size late (folded, or on a hidden step), so it is measured at the first touch.
    function fit() {
      var r = c.getBoundingClientRect(), k = Math.min(2, window.devicePixelRatio || 1);
      if (drawn || !r.width) return;
      c.width = Math.round(r.width * k); c.height = Math.round(r.height * k);
      pen.lineWidth = 2.6 * k; pen.lineCap = pen.lineJoin = 'round'; pen.strokeStyle = pen.fillStyle = '#111';
    }
    function at(e) { var r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; }
    c.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      e.preventDefault(); fit(); down = true; last = at(e); try { c.setPointerCapture(e.pointerId); } catch (x) { /* a mouse that already left */ }
      pen.beginPath(); pen.arc(last[0], last[1], pen.lineWidth / 2, 0, 7); pen.fill();
    });
    c.addEventListener('pointermove', function (e) {
      if (!down) return;
      (e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]).forEach(function (m) {
        var p = at(m); pen.beginPath(); pen.moveTo(last[0], last[1]); pen.lineTo(p[0], p[1]); pen.stroke(); last = p; drawn = true;
      });
    });
    function up() { if (!down) return; down = false; if (drawn) { out.value = c.toDataURL('image/png'); box.classList.add('signed'); } }
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    clear.addEventListener('click', function () { pen.clearRect(0, 0, c.width, c.height); drawn = false; out.value = ''; box.classList.remove('signed'); fit(); });
  });
  // On the update page these belong to one status only.
  var part = document.querySelector('[data-when-delivered]');
  if (part) {
    var show = function () { var on = document.querySelector('input[name=status]:checked'); part.hidden = !on || on.value !== 'Delivered'; };
    document.querySelectorAll('input[name=status]').forEach(function (i) { i.addEventListener('change', show); });
    show();
  }
})();
