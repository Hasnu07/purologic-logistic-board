// The client's New shipment page: shows the questions that match collection or delivery,
// and keeps the total declared value in step with the watches on the form.
(function () {
  var form = document.getElementById('reqform');
  if (!form) return;

  function showKind() {
    var picked = form.querySelector('[data-kind]:checked');
    var kind = picked ? picked.value : 'collection';
    document.querySelectorAll('[data-when]').forEach(function (el) {
      var on = el.dataset.when === kind;
      el.hidden = !on;
      // A hidden question must not block the form or be sent.
      el.querySelectorAll('input, textarea, select').forEach(function (f) { f.disabled = !on; });
    });
  }

  function total() {
    var sum = 0, n = 0, any = false;
    form.querySelectorAll('[data-value]').forEach(function (el) {
      n++;
      var v = parseFloat(el.value);
      if (!isNaN(v) && v >= 0) { sum += v; any = true; }
    });
    var box = document.querySelector('[data-total]');
    var count = document.querySelector('[data-count]');
    if (count) count.textContent = String(n);
    if (!box) return;
    box.textContent = any
      ? new Intl.NumberFormat('en-US', { style: 'currency', currency: box.dataset.cur || 'USD', maximumFractionDigits: 0 }).format(sum)
      : '—';
    quote(n, sum);
  }

  // The quotation, worked out the same way the server does it, so it moves as the client types.
  function quote(watches, declared) {
    var card = document.querySelector('[data-quote]');
    if (!card) return;
    var d = card.dataset;
    var num = function (v) { var x = parseFloat(v); return isNaN(x) || x < 0 ? 0 : x; };
    var raw = num(d.base) + num(d.per) * Math.max(0, watches) + (num(d.pct) / 100) * Math.max(0, declared);
    var total = Math.max(num(d.min), Math.round(raw * 100) / 100);
    var out = card.querySelector('[data-quote-total]');
    var sub = card.querySelector('[data-quote-sub]');
    if (out) {
      out.textContent = new Intl.NumberFormat('en-US', {
        style: 'currency', currency: d.cur || 'USD',
        maximumFractionDigits: Math.abs(total - Math.round(total)) < 0.005 ? 0 : 2
      }).format(total);
    }
    if (sub) {
      sub.textContent = window.__T ? watches + ' ' + window.__T[watches === 1 ? 'watch' : 'watches'] + (declared > 0 ? ' · ' + new Intl.NumberFormat('en-US', { style: 'currency', currency: d.cur || 'USD', maximumFractionDigits: 0 }).format(declared) : '') : 'For ' + watches + ' watch' + (watches === 1 ? '' : 'es')
        + (declared > 0 ? ' worth ' + new Intl.NumberFormat('en-US', { style: 'currency', currency: d.cur || 'USD', maximumFractionDigits: 0 }).format(declared) : '');
    }
  }

  // The "what are you sending" ticks follow the brand, keeping anything already ticked that the new list also has.
  function sending(select) {
    var block = select.closest('[data-block]');
    var box = block && block.querySelector('[data-sending]');
    var MAP = window.__BRAND_ACC || {};
    if (!box) return;
    var ticked = {};
    box.querySelectorAll('input').forEach(function (c) { if (c.checked) ticked[c.value] = true; });
    box.textContent = '';
    (MAP[select.value] || MAP[''] || []).forEach(function (label) {
      var l = document.createElement('label');
      var c = document.createElement('input');
      c.type = 'checkbox'; c.name = 'sending_' + (block.dataset.i || '0'); c.value = label; c.checked = !!ticked[label];
      l.appendChild(c); l.appendChild(document.createTextNode((window.__T && window.__T[label]) || label));
      box.appendChild(l);
    });
  }

  form.addEventListener('change', function (e) {
    if (e.target.matches('[data-kind]')) showKind();
    if (e.target.matches('[data-brand]')) sending(e.target);
    total();
  });
  form.addEventListener('input', total);
  // form.js may add or remove a watch block after this runs.
  new MutationObserver(total).observe(form, { childList: true, subtree: true });

  showKind();
  total();
})();
