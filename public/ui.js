// Small interactions shared by every page. Nothing here is needed for the app to work:
// with scripts off, every form and link still does its job.
(function () {
  // The words this script says by itself, in the language of the page (src/i18n.js puts the list in the page).
  var T = function (s) { return (window.__T && window.__T[s]) || s; };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  // ---- light / dark: the choice is kept on this device ----
  var root = document.documentElement;
  function setTheme(light) {
    root.classList.add('theming');
    setTimeout(function () { root.classList.remove('theming'); }, 450);
    root.classList.toggle('light', light);
    var tint = document.querySelector('meta[name=theme-color]'); if (tint) tint.content = light ? '#F6F5F8' : '#0E0D10';
    try { localStorage.setItem('theme', light ? 'light' : 'dark'); } catch (e) {}
    $$('[data-theme-toggle]').forEach(function (b) { b.setAttribute('aria-pressed', light ? 'true' : 'false'); });
  }
  $$('[data-theme-toggle]').forEach(function (b) {
    b.setAttribute('aria-pressed', root.classList.contains('light') ? 'true' : 'false');
    b.addEventListener('click', function () { setTheme(!root.classList.contains('light')); });
  });

  // ---- the side menu on a computer: folded away or open, kept on this device ----
  $$('[data-side]').forEach(function (b) {
    b.setAttribute('aria-expanded', root.classList.contains('sideoff') ? 'false' : 'true');
    b.addEventListener('click', function () {
      var off = root.classList.toggle('sideoff');
      b.setAttribute('aria-expanded', off ? 'false' : 'true');
      try { localStorage.setItem('side', off ? 'off' : 'on'); } catch (e) {}
    });
  });

  // ---- one press ticks every box in the same form ----
  $$('[data-tickall]').forEach(function (b) {
    b.addEventListener('click', function () { b.form.querySelectorAll('input[type=checkbox]').forEach(function (c) { c.checked = true; }); });
  });

  // ---- the menu on a small screen ----
  $$('[data-menu]').forEach(function (b) {
    b.addEventListener('click', function () {
      var on = root.classList.toggle('menu');
      $$('[data-menu][aria-expanded]').forEach(function (x) { x.setAttribute('aria-expanded', on ? 'true' : 'false'); });
      if (on) { var a = $$('.side a').filter(function (x) { return x.getClientRects().length; })[0]; if (a) a.focus({ preventScroll: true }); }
    });
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') root.classList.remove('menu'); });

  // ---- the bar on top of a phone: back, the name of the page once it scrolled away, and search ----
  var bar = document.querySelector('.topbar'), head1 = document.querySelector('.left h1'), barTitle = document.querySelector('[data-bar-title]');
  if (bar && head1 && barTitle) {
    barTitle.textContent = [].filter.call(head1.childNodes, function (n) { return !(n.classList && n.classList.contains('live')); }).map(function (n) { return n.textContent; }).join('').trim();
    if (window.IntersectionObserver) new IntersectionObserver(function (e) {
      var last = e[e.length - 1]; root.classList.toggle('scrolled', !last.isIntersecting && last.boundingClientRect.top < 100);
    }, { rootMargin: '-60px 0px 0px 0px' }).observe(head1);
  }
  var back = document.querySelector('[data-back]'), parents = $$('.left .crumbs a'), parent = parents[parents.length - 1];
  if (back && parent) {
    back.href = parent.href; back.querySelector('[data-from]').textContent = parent.textContent.trim();
    // Coming from that very page, go back to it as it was, so a long list stays where it was scrolled to.
    back.addEventListener('click', function (e) {
      if (e.ctrlKey || e.metaKey || e.shiftKey || history.length < 2 || !document.referrer) return;
      var from = new URL(document.referrer);
      if (from.origin === location.origin && from.pathname === new URL(back.href).pathname) { e.preventDefault(); history.back(); }
    });
  }
  $$('[data-search]').forEach(function (b) {
    b.addEventListener('click', function () {
      var on = root.classList.toggle('searching'), q = document.getElementById('q');
      if (on && q) q.focus(); else document.querySelector('.bar-search').focus();
    });
  });
  // The keyboard is up: the bar at the bottom makes room for what is being typed.
  var seen = window.visualViewport;
  if (seen) seen.addEventListener('resize', function () { root.classList.toggle('typing', seen.scale < 1.05 && window.innerHeight - seen.height > 140); });

  // ---- pull the menu down to close it ----
  var sheet = document.getElementById('side'), pullY = null, pulled = 0;
  var closeMenu = function () { root.classList.remove('menu'); $$('[data-menu][aria-expanded]').forEach(function (x) { x.setAttribute('aria-expanded', 'false'); }); };
  if (sheet) {
    sheet.addEventListener('touchstart', function (e) { pullY = sheet.scrollTop <= 0 && matchMedia('(max-width:640px)').matches ? e.touches[0].clientY : null; pulled = 0; }, { passive: true });
    sheet.addEventListener('touchmove', function (e) {
      if (pullY === null) return;
      pulled = Math.max(0, e.touches[0].clientY - pullY);
      if (sheet.scrollTop > 0) pulled = 0;
      sheet.style.transition = 'none'; sheet.style.transform = pulled ? 'translateY(' + pulled + 'px)' : '';
    }, { passive: true });
    var letGo = function () { if (pullY === null) return; sheet.style.transition = ''; sheet.style.transform = ''; if (pulled > 90) closeMenu(); pullY = null; };
    sheet.addEventListener('touchend', letGo); sheet.addEventListener('touchcancel', letGo);
  }

  // ---- the parts of a shipment, one at a time (without scripts they simply follow each other) ----
  var tabs = document.querySelector('[data-tabs]');
  function showTab(key) {
    if (!tabs || !document.querySelector('[data-tab="' + key + '"]')) return;
    $$('[data-tab]').forEach(function (p) { p.classList.toggle('tab-on', p.getAttribute('data-tab') === key); });
    $$('[data-show]', tabs).forEach(function (a) { var on = a.getAttribute('data-show') === key; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
  }
  if (tabs) tabs.addEventListener('click', function (e) {
    var a = e.target.closest('[data-show]');
    if (!a) return;
    e.preventDefault();
    showTab(a.getAttribute('data-show'));
    history.replaceState(null, '', a.getAttribute('href'));
    if (tabs.getBoundingClientRect().top <= 72) window.scrollTo(0, tabs.nextElementSibling ? window.scrollY + document.querySelector('.tab-on').getBoundingClientRect().top - 140 : 0);
  });

  // ---- quick jump: Ctrl+K (or the button in the search box) opens a box that goes anywhere ----
  (function () {
    var side = $$('.side a:not(.brand)');
    if (!side.length) return;
    var q = document.getElementById('q');
    var items = side.map(function (a) { return { text: a.textContent.trim(), hint: T('Go to'), href: a.getAttribute('href') }; });
    var main = document.querySelector('[data-main]');
    if (main) items.unshift({ text: main.textContent.trim(), hint: T('Start'), href: main.getAttribute('href') });
    items.push({ text: T('Switch between light and dark'), hint: T('Look'), run: function () { setTheme(!root.classList.contains('light')); } });
    var out = document.querySelector('.side-out');
    if (out) items.push({ text: T('Sign out'), hint: T('Account'), run: function () { out.form.submit(); } });
    var box, input, list, shown = [], at = 0;
    function build() {
      box = document.createElement('div'); box.className = 'jump'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', T('Quick jump'));
      box.innerHTML = '<div class="jump-box"><input type="text" placeholder="' + T('Go to a page, or type to search') + '" aria-label="' + T('Go to a page, or type to search') + '" autocomplete="off"><ul role="listbox"></ul><div class="jump-foot"><span>' + T('↑ ↓ to move') + '</span><span>' + T('Enter to open') + '</span><span>' + T('Esc to close') + '</span></div></div>';
      document.body.appendChild(box);
      input = box.querySelector('input'); list = box.querySelector('ul');
      box.addEventListener('click', function (e) {
        var li = e.target.closest('li[data-i]');
        if (li) { at = Number(li.getAttribute('data-i')); go(); } else if (e.target === box) close();
      });
      input.addEventListener('input', function () { at = 0; draw(); });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown') { e.preventDefault(); at = Math.min(shown.length - 1, at + 1); draw(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); at = Math.max(0, at - 1); draw(); }
        else if (e.key === 'Enter') { e.preventDefault(); go(); }
        else if (e.key === 'Escape') { e.preventDefault(); close(); }
      });
    }
    function draw() {
      var words = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      shown = items.filter(function (it) { var t = it.text.toLowerCase(); return words.every(function (w) { return t.indexOf(w) !== -1; }); });
      // Whatever was typed can also be sent to the page's own search.
      if (q && input.value.trim()) shown.push({ text: T('Search for “{0}”').replace('{0}', function () { return input.value.trim(); }), hint: q.getAttribute('placeholder') || T('Search'), search: input.value.trim() });
      list.textContent = '';
      if (!shown.length) { var e = document.createElement('li'); e.className = 'jump-empty'; e.textContent = T('Nothing matches.'); list.appendChild(e); return; }
      at = Math.min(at, shown.length - 1);
      shown.forEach(function (it, i) {
        var li = document.createElement('li'); li.setAttribute('data-i', i); li.setAttribute('role', 'option'); if (i === at) li.className = 'on';
        li.appendChild(document.createTextNode(it.text));
        var s = document.createElement('small'); s.textContent = it.hint; li.appendChild(s);
        list.appendChild(li);
      });
      var cur = list.querySelector('.on'); if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
    }
    function go() {
      var it = shown[at]; if (!it) return;
      close();
      if (it.search) { q.value = it.search; q.form.submit(); }
      else if (it.run) it.run();
      else location.href = it.href;
    }
    function open() { if (!box) build(); input.value = ''; at = 0; draw(); box.classList.add('on'); input.focus(); }
    function close() { if (box) box.classList.remove('on'); }
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); if (box && box.classList.contains('on')) close(); else open(); }
    });
    $$('[data-jump]').forEach(function (b) { b.addEventListener('click', open); });
  })();

  // ---- live pages: the list refreshes by itself while nobody is typing or reading a dialog ----
  $$('[data-live]').slice(0, 1).forEach(function (el) {
    var every = Math.max(30, parseInt(el.getAttribute('data-live'), 10) || 60) * 1000;
    var at = el.querySelector('.live-at');
    var stamp = new Date();
    if (at) at.textContent = ' · ' + stamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    el.title = 'This page refreshes itself every ' + Math.round(every / 1000) + ' seconds';
    var busy = function () {
      var a = document.activeElement;
      if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return true;
      if (document.querySelector('dialog[open], .viewer.on, .jump.on, .busy, html.menu')) return true;
      return $$('input, textarea').some(function (f) { return f.type !== 'hidden' && f.type !== 'search' && f.type !== 'checkbox' && f.type !== 'radio' && f.value !== f.defaultValue; });
    };
    setInterval(function () {
      if (document.visibilityState !== 'visible' || busy()) return;
      try { sessionStorage.setItem('quiet', '1'); } catch (e) {}
      location.reload();
    }, every);
  });

  // ---- a box that leaves only the rows it finds ----
  $$('[data-rowfind]').forEach(function (box) {
    var id = box.getAttribute('data-rowfind'), rows = $$('#' + id + ' [data-find]'), none = document.querySelector('[data-rowfind-none="' + id + '"]');
    box.addEventListener('input', function () {
      var words = box.value.toLowerCase().split(/\s+/).filter(Boolean), n = 0;
      rows.forEach(function (r) { var ok = words.every(function (w) { return r.getAttribute('data-find').indexOf(w) >= 0; }); r.hidden = !ok; r.style.display = ok ? '' : 'none'; if (ok) n++; });
      if (none) none.hidden = n > 0;
    });
  });
  // ---- Hide on a cost: only its name and amount stay. Remembered on this device. ----
  var shut = {};
  try { shut = JSON.parse(localStorage.getItem('costs-hidden')) || {}; } catch (e) {}
  $$('[data-hide]').forEach(function (card) {
    var key = card.getAttribute('data-hide'), b = card.querySelector('[data-hide-btn]');
    var show = function () { var off = !!shut[key]; card.classList.toggle('shut', off); b.firstChild.nodeValue = off ? 'Show' : 'Hide'; b.setAttribute('aria-expanded', String(!off)); };
    b.hidden = false; show();
    b.addEventListener('click', function () { if (shut[key]) delete shut[key]; else shut[key] = 1; show(); try { localStorage.setItem('costs-hidden', JSON.stringify(shut)); } catch (e) {} });
  });

  // ---- a link or a redirect to something inside a folded section opens the section first ----
  function reveal() {
    var id = decodeURIComponent(location.hash.slice(1));
    if (id.indexOf('tab-') === 0) return showTab(id.slice(4));
    var el = id && document.getElementById(id);
    if (!el) return;
    var pane = el.closest('[data-tab]');
    if (pane) showTab(pane.getAttribute('data-tab'));
    var d = el.closest('details');
    while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); }
    if (el.tagName === 'DETAILS') el.open = true;
    setTimeout(function () { el.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 60);
  }
  window.addEventListener('hashchange', reveal);
  // The same link pressed twice does not change the address, so it is followed here as well.
  document.addEventListener('click', function (e) { var a = e.target.closest('a[href^="#"]'); if (a && !a.hasAttribute('data-show') && a.getAttribute('href') === location.hash) reveal(); });
  reveal();

  // ---- a choice in a filter dropdown applies straight away ----
  $$('select[data-go]').forEach(function (sel) { sel.addEventListener('change', function () { sel.form.submit(); }); });

  // ---- toast ----
  var toastEl;
  function toast(text) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'toast'; toastEl.setAttribute('role', 'status'); document.body.appendChild(toastEl); }
    toastEl.textContent = text;
    toastEl.classList.add('on');
    clearTimeout(toastEl._t);
    toastEl._t = setTimeout(function () { toastEl.classList.remove('on'); }, 1800);
  }

  // ---- messages at the top of the page can be closed; good news clears itself ----
  $$('.flash[role="status"]').forEach(function (f) {
    var x = document.createElement('button');
    x.type = 'button'; x.className = 'flash-x'; x.setAttribute('aria-label', T('Dismiss')); x.innerHTML = '&times;';
    var gone = function () { f.classList.add('flash-out'); setTimeout(function () { f.remove(); }, 250); };
    x.addEventListener('click', gone);
    f.appendChild(x);
    // A save that comes back to a place further down the page: the message comes along, so it is not missed.
    if (location.hash) f.classList.add('flash-pin');
    if (!f.classList.contains('flash-err')) setTimeout(gone, Math.max(8000, f.textContent.length * 90));
  });

  // ---- click a number (shipment, watch, client) to copy it ----
  $$('.no').forEach(function (el) {
    if (el.closest('a, button, label') || el.tagName === 'A' || !navigator.clipboard) return;
    var text = el.textContent.trim();
    if (!text || text === '—') return;
    el.classList.add('copyable'); el.title = T('Click to copy'); el.tabIndex = 0; el.setAttribute('role', 'button');
    var copy = function () { navigator.clipboard.writeText(text).then(function () { toast(T('Copied') + ' ' + text); }, function () {}); };
    el.addEventListener('click', copy);
    el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); copy(); } });
  });

  // ---- a whole table row opens what its first link opens ----
  $$('tbody tr').forEach(function (tr) {
    var a = tr.querySelector('a[href]:not([data-view]):not([target])');
    if (!a || tr.querySelector('form, input, select')) return;
    tr.classList.add('row-link');
    tr.addEventListener('click', function (e) {
      if (e.target.closest('a, button, input, select, label, .copyable')) return;
      if (window.getSelection && String(window.getSelection())) return;
      if (e.ctrlKey || e.metaKey) window.open(a.href, '_blank'); else location.href = a.href;
    });
  });

  // ---- a row of tabs wider than the phone starts at the one that is open ----
  $$('.tabs').forEach(function (t) { var on = t.querySelector('.on'); if (on && t.scrollWidth > t.clientWidth) t.scrollLeft = on.offsetLeft - t.offsetLeft - 16; });

  // ---- long lists get a box that narrows them as you type ----
  $$('.table-tile table').forEach(function (table) {
    var rows = $$('tbody tr', table);
    if (rows.length < 8 || table.hasAttribute('data-noquick')) return;
    var wrap = document.createElement('div'); wrap.className = 'quick';
    var id = 'quick-' + Math.random().toString(36).slice(2, 7);
    wrap.innerHTML = '<label class="sr" for="' + id + '">Filter this list</label><input id="' + id + '" class="in" type="search" placeholder="Filter this list as you type"><span class="small muted" aria-live="polite"></span>';
    var tile = table.closest('.table-tile');
    tile.insertBefore(wrap, tile.firstChild);
    var input = wrap.querySelector('input'), count = wrap.querySelector('span');
    input.addEventListener('input', function () {
      var words = input.value.toLowerCase().split(/\s+/).filter(Boolean), shown = 0;
      rows.forEach(function (tr) {
        var t = tr.textContent.toLowerCase();
        var ok = words.every(function (w) { return t.indexOf(w) !== -1; });
        tr.hidden = !ok; if (ok) shown++;
      });
      count.textContent = words.length ? shown + ' of ' + rows.length : '';
    });
  });

  // ---- the Costs search box narrows the shipment buttons as it is typed in (Enter asks the server, which also opens a single match) ----
  $$('form[data-find]').forEach(function (form) {
    var box = document.querySelector(form.getAttribute('data-find')), input = form.querySelector('input[type=search]');
    if (!box || !input) return;
    var cards = $$('[data-find-text]', box), count = document.getElementById('find-count'), none = document.getElementById('find-none'), clear = document.getElementById('find-clear');
    var narrow = function () {
      var words = input.value.toLowerCase().split(/\s+/).filter(Boolean), shown = 0;
      cards.forEach(function (card) {
        var text = card.getAttribute('data-find-text');
        var ok = words.every(function (w) { return text.indexOf(w) !== -1; });
        card.hidden = !ok; if (ok) shown++;
      });
      if (count) count.textContent = !words.length ? (count.getAttribute('data-idle') || '') : shown ? window.__T ? shown + ' / ' + cards.length : shown + ' of ' + cards.length + ' ' + (form.getAttribute('data-noun') || 'shipment matches.|shipments match.').split('|')[cards.length === 1 ? 0 : 1] : T('Nothing matches.');
      if (none) none.hidden = shown > 0 || !cards.length;
      if (clear) clear.hidden = !words.length;
    };
    input.addEventListener('input', narrow);
    // Coming back to the page, the browser may have put older text in the box: the buttons follow the box.
    window.addEventListener('pageshow', function (e) { if (e.persisted) narrow(); });
  });

  // ---- "/" jumps to the search box ----
  document.addEventListener('keydown', function (e) {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) || document.activeElement.isContentEditable) return;
    var q = document.getElementById('q');
    if (q) { e.preventDefault(); q.focus(); q.select(); }
  });

  // ---- prices: added up while typing ----
  var cash = function (n, cur) { return new Intl.NumberFormat('en-US', { style: 'currency', currency: cur, minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(n); };
  document.querySelectorAll('form[data-sum]').forEach(function (f) {
    var out = f.querySelector('[data-total]'), boxes = f.querySelectorAll('input[type=number]');
    f.addEventListener('input', function () {
      var sum = 0, any = false; boxes.forEach(function (b) { if (b.value !== '') { any = true; sum += Number(b.value) || 0; } });
      out.textContent = any ? cash(Math.round(Math.max(0, sum - (Number(f.dataset.off) || 0)) * 100) / 100, f.dataset.sum) + ', not saved yet' : '—';
    });
  });

  // ---- a cost being typed: what it comes to, as an amount and as a part of the value, and what is left of the price ----
  $$('form[data-cost]').forEach(function (f) {
    var d = f.dataset, show = f.querySelector('[data-cost-show]'), n = function (x) { return cash(Math.round(x * 100) / 100, d.cost); };
    var draw = function () {
      var v = Number(f.elements.amount.value), unit = f.elements.currency.value, value = Number(d.value), known = f.elements.amount.value !== '' && (unit === '%' || unit === d.cost);
      f.elements.amount.min = unit === '%' ? 0.01 : 0; f.elements.amount.max = unit === '%' ? 1000 : ''; show.hidden = !known; if (!known) { f.removeAttribute('data-confirm'); return; }
      var add = unit === '%' ? value * v / 100 : v, text = unit === '%' ? v + '% of ' + n(value) + ' = ' + n(add) + '.' : value ? n(add) + ' is ' + (add / value * 100).toFixed(2) + '% of the value.' : '';
      text += ' Actual cost then ' + n(Number(d.total) + add) + '.';
      if (d.profit !== '') { var left = Number(d.profit) - add; text += (left < 0 ? ' You then lose ' : ' Profit then ') + n(Math.abs(left)) + (Number(d.pays) > 0 ? ', ' + Math.round(left / Number(d.pays) * 100) + '% margin' : '') + '.'; }
      show.textContent = text.trim();
      if (value && add > value * 0.1) { f.setAttribute('data-confirm', 'This cost is more than 10% of what the watches are worth. Is that right?'); f.setAttribute('data-yes', 'Yes, save it'); } else f.removeAttribute('data-confirm');
    };
    f.addEventListener('input', draw); f.addEventListener('change', draw);
  });

  // ---- a payment being typed: what is left after it ----
  $$('input[data-left]').forEach(function (i) {
    var note = i.form.querySelector('[data-left-note]');
    i.addEventListener('input', function () {
      var left = Math.round((Number(i.dataset.left) - Number(i.value)) * 100) / 100, cur = note.getAttribute('data-left-note');
      note.textContent = !i.value ? '' : left > 0 ? cash(left, cur) + ' is left after this' : left < 0 ? cash(-left, cur) + ' more than they owe' : 'Nothing is left after this';
    });
  });

  // ---- a client's terms: the slider and the box say the same, and the line below works out an example ----
  $$('form[data-terms]').forEach(function (f) {
    var show = f.querySelector('[data-terms-show]'), d = show.dataset, cur = d.termsShow, el = function (n) { return f.elements['t_' + n]; };
    var of = function (n) { return { v: el(n).value === '' ? null : Number(el(n).value), fix: el(n + '_kind').value === 'fix' }; };
    var say = function (r, tail) { return r.fix ? cash(r.v, cur) + tail : r.v + '%'; };
    var draw = function () {
      $$('[data-rate]', f).forEach(function (b) { var fix = of(b.dataset.rate).fix, t = b.querySelector('.tm-of'), sl = b.querySelector('.tm-slide'); t.textContent = fix ? t.dataset.fix : t.dataset.pct; sl.hidden = fix; if (!fix && document.activeElement !== sl) sl.value = el(b.dataset.rate).value || 0; });
      var value = Number(d.value), cost = Number(d.cost), low = of('low'), high = of('high'), off = of('off'), lim = el('lim').value;
      var r = lim !== '' && value >= Number(lim) && high.v !== null ? high : low, big = [low, high].some(function (x) { return x.v > 10 && !x.fix; });
      if (big) { f.setAttribute('data-confirm', 'More than 10% of what the watches are worth. Is that right?'); f.setAttribute('data-yes', 'Yes, save it'); } else f.removeAttribute('data-confirm');
      show.hidden = r.v === null && off.v === null; if (show.hidden) return;
      var add = r.v === null ? 0 : r.fix ? r.v * Number(d.count) : value * r.v / 100, full = cost + add, less = off.v === null ? 0 : Math.min(full, off.fix ? off.v : full * off.v / 100), n = function (x) { return cash(Math.round(x * 100) / 100, cur); };
      if (r.v === null) { show.textContent = 'You type the price. ' + (off.fix ? n(off.v) : off.v + '%') + ' comes off it.'; return; }
      show.textContent = (d.no ? 'On ' + d.no + ': our cost ' + n(cost) + ' + ' : 'For example: ') + (r.fix ? n(r.v) + ' x ' + d.count + (d.count === '1' ? ' watch' : ' watches') : say(r, '') + ' of ' + n(value)) + ' = ' + n(full) + (less ? ', less ' + n(less) + ' discount = ' + n(full - less) : '') + '. We ' + (add - less < 0 ? 'lose ' : 'make ') + n(Math.abs(add - less)) + '.';
    };
    f.addEventListener('input', function (e) { if (e.target.className === 'tm-slide') { el(e.target.parentNode.dataset.rate).value = Number(e.target.value) || ''; } draw(); });
    f.addEventListener('change', draw); draw();
  });

  // ---- a WhatsApp message: what is typed goes into the link ----
  $$('[data-tell]').forEach(function (t) {
    var a = t.parentNode.querySelector('.btn-wa');
    t.addEventListener('input', function () { a.href = a.href.split('?')[0] + '?text=' + encodeURIComponent(t.value); });
  });

  // ---- put the app on this device, where the browser offers it ----
  // A phone sees only its own steps, a computer sees the code to scan. Once it runs as an app there is nothing left to get.
  var ua = navigator.userAgent, root = document.documentElement, offer = null;
  if (/iPhone|iPod|iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) root.classList.add('is-ios');
  else if (/Android/.test(ua)) root.classList.add('is-android');
  if (navigator.standalone || matchMedia('(display-mode: standalone)').matches) root.classList.add('is-app');
  // An iPhone has no way to refresh a page opened from its own icon: pull it down. Never while something typed is not saved yet.
  if (root.classList.contains('is-app') && root.classList.contains('is-ios')) (function () {
    var y = null, x = 0, d = 0, typed = false, spin = document.createElement('div');
    spin.className = 'pull'; spin.setAttribute('aria-hidden', 'true'); document.body.appendChild(spin);
    document.addEventListener('input', function () { typed = true; });
    document.addEventListener('touchstart', function (e) {
      y = !typed && window.scrollY <= 0 && e.touches.length === 1 && !root.classList.contains('menu') && !e.target.closest('dialog,canvas,.viewer,input,select,textarea') ? e.touches[0].clientY : null; d = 0;
      x = e.touches[0].clientX;
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (y === null) return;
      d = e.touches[0].clientY - y;
      if (window.scrollY > 0 || Math.abs(e.touches[0].clientX - x) > Math.max(30, d)) { y = null; d = 0; }
      spin.style.transform = 'translate(-50%,' + Math.min(90, Math.max(0, d) / 2) + 'px) rotate(' + d * 2 + 'deg)'; spin.classList.toggle('on', d > 20);
    }, { passive: true });
    document.addEventListener('touchend', function () {
      if (y !== null && d > 130) { spin.classList.add('go'); location.reload(); } else { spin.classList.remove('on'); spin.style.transform = ''; }
      y = null;
    });
  })();
  // Amounts bring up the keyboard with numbers and a point.
  $$('input[type=number]:not([inputmode])').forEach(function (i) { i.inputMode = 'decimal'; });
  var offerOn = function () { $$('[data-install]').forEach(function (b) { b.hidden = !offer; }); };
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); offer = e; offerOn(); });
  window.addEventListener('appinstalled', function () { offer = null; offerOn(); });
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-install]') && offer) { offer.prompt(); offer = null; offerOn(); return; }
    // The menu opens it as a panel at the side; without scripts, or in a new tab, it is a page of its own.
    var a = e.target.closest('[data-getapp]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    fetch(a.href).then(function (r) { if (!r.ok) throw 0; return r.text(); }).then(function (t) {
      var body = new DOMParser().parseFromString(t, 'text/html').querySelector('[data-getapp-body]'); if (!body) throw 0;
      root.classList.remove('menu');
      var d = document.createElement('dialog'); d.className = 'drawer'; d.setAttribute('aria-label', T('Get the phone app'));
      var x = document.createElement('button'); x.type = 'button'; x.className = 'drawer-x'; x.setAttribute('aria-label', T('Close')); x.textContent = '×';
      d.append(x, body); document.body.appendChild(d); offerOn(); d.showModal();
      d.addEventListener('click', function (ev) { if (ev.target === d || ev.target === x) d.close(); });
      d.addEventListener('close', function () { d.remove(); a.focus(); });
    }).catch(function () { location.href = a.href; });
  });

  // ---- a slider says its number while it moves ----
  document.addEventListener('input', function (e) {
    if (e.target.type === 'range' && e.target.parentNode.className === 'slide') e.target.parentNode.querySelector('output').textContent = Number(e.target.value) + '%';
  });

  // ---- the broker's pay: an amount or a percentage, under and from the limit, for the shipment and for a watch that differs ----
  document.querySelectorAll('form[data-broker]').forEach(function (f) {
    var d = f.dataset, none = f.querySelector('[data-bk-none]'), section = f.closest('section'), total = section && section.querySelector('[data-broker-total]'), note = f.querySelector('[data-broker-note]'), every = f.querySelector('[data-broker-all]'), say = f.querySelector('[data-bk-say]');
    var cur = d.broker, cents = function (n) { return Math.round((n + 1e-9) * 100) / 100; }, kept = d.box ? JSON.parse(d.box) : null;
    var box = function (k) { if (kept) return kept[k]; var el = f.querySelector('[data-bk=' + k + ']'); return el ? el.value : ''; };
    var rows = [].map.call(f.querySelectorAll('.broker-r'), function (r) { return { r: r, own: r.querySelector('[name^=own_]'), unit: r.querySelector('[name^=unit_]'), value: r.querySelector('[name^=value_]'), out: r.querySelector('[data-bk-amount]'), same: r.querySelector('[data-broker-same]') }; }).filter(function (x) { return x.own; });
    var draw = function (touched) {
      var sum = 0, first = '', limit = Number(box('line')) || 40000;
      rows.forEach(function (x) {
        var worth = Number(x.value ? x.value.value : x.r.dataset.worth) || 0, big = worth >= limit, v = big ? box('big') : box('small'), unit = big ? box('bigUnit') : box('smallUnit');
        if (!big && v === '') { v = box('big'); unit = box('bigUnit'); }
        x.own.placeholder = v === '' ? 'Same' : 'Same: ' + (unit === 'pct' ? v + '%' : cash(Number(v), cur)); if (x.own.value === '') x.unit.value = unit === 'pct' ? 'pct' : 'fix'; x.same.hidden = x.own.value === '';
        if (x.own.value !== '') { v = x.own.value; unit = x.unit.value; }
        var pay = cents(unit === 'pct' ? worth * Number(v) / 100 : Number(v)); sum += pay;
        if (!first && unit === 'pct' && worth) first = v + '% of ' + cash(worth, cur) + ' = ' + cash(pay, cur) + '. ';
        if (x.out && touched) x.out.textContent = cash(pay, cur);
      });
      if (none) { f.querySelector('[data-bk-on]').hidden = none.checked; f.querySelectorAll('[data-bk-on] input').forEach(function (i) { i.disabled = none.checked; }); if (every) every.hidden = none.checked; if (none.checked) sum = 0; }
      sum = cents(sum); if (!touched) return;
      if (total) total.textContent = cash(sum, cur); if (note) note.textContent = 'Not saved yet';
      if (say) { var left = Number(d.profit) - (sum - Number(d.was)); say.hidden = false; say.textContent = first + 'The broker gets ' + cash(sum, cur) + ' in all.' + (d.profit === '' ? '' : (left < 0 ? ' You then lose ' : ' Profit then ') + cash(Math.abs(cents(left)), cur) + '.'); }
      if (Number(d.value) && sum > Number(d.value) * 0.1) { f.setAttribute('data-confirm', 'The broker then gets more than 10% of what the watches are worth. Is that right?'); f.setAttribute('data-yes', 'Yes, save it'); } else f.removeAttribute('data-confirm');
    };
    f.addEventListener('input', function () { draw(true); }); f.addEventListener('change', function () { draw(true); });
    rows.forEach(function (x) { x.same.addEventListener('click', function () { x.own.value = ''; draw(true); }); });
    if (every) every.addEventListener('click', function () { rows.forEach(function (x) { x.own.value = ''; }); draw(true); });
    draw(false);
  });

  // ---- what the client pays on top of our cost, worked out while typing ----
  $$('form[data-markup]').forEach(function (f) {
    var d = f.dataset, say = f.querySelector('[data-markup-say]'), draw = function () {
      var v = f.elements.markup.value, fix = f.elements.unit.value === 'fix', value = Number(d.value), n = function (x) { return cash(Math.round(x * 100) / 100, d.markup); };
      say.hidden = v === ''; if (v === '') return;
      var add = fix ? Number(v) * Number(d.count) : value * Number(v) / 100;
      say.textContent = (fix ? n(Number(v)) + ' x ' + d.count : v + '% of ' + n(value)) + ' = ' + n(add) + '. The client pays ' + n(Number(d.cost) + add) + ', profit ' + n(add) + ', before a discount.';
      if (value && add > value * 0.1) { f.setAttribute('data-confirm', 'That is more than 10% of what the watches are worth. Is that right?'); f.setAttribute('data-yes', 'Yes, use it'); } else f.removeAttribute('data-confirm');
    };
    f.addEventListener('input', draw); f.addEventListener('change', draw); draw();
  });

  // ---- a discount being typed: the price before it, what comes off, what is left and what we make ----
  $$('form[data-discount]').forEach(function (f) {
    var cur = f.dataset.discount, e = f.elements, say = f.querySelector('[data-discount-say]'), n = function (x) { return cash(Math.round(x * 100) / 100, cur); };
    var draw = function () {
      var o = e.shipment_id.selectedOptions[0];
      if (e.watch_id) [].forEach.call(e.watch_id.options, function (w) { w.hidden = w.disabled = !!w.value && w.dataset.ship !== o.value; if (w.disabled && w.selected) e.watch_id.value = ''; });
      var w = e.watch_id && e.watch_id.value ? e.watch_id.selectedOptions[0] : null, d = o.dataset, full = Number(d.price), v = Number(e.value.value);
      var typed = Math.round((e.unit.value === 'percent' ? Number((w || o).dataset.price) * v / 100 : v) * 100) / 100;
      // Discounts do not add up: the ones on single watches together, or the one on the whole shipment. The larger counts.
      var single = w ? Number(d.single) - Number(w.dataset.own) + typed : Number(d.single), whole = w ? Number(d.whole) : typed, mine = w ? single > whole : whole >= single, off = Math.min(full, Math.max(single, whole));
      var pays = Math.max(0, full - off - Number(d['let'])), left = pays - Number(d.cost), owes = pays - Number(d.paid);
      say.hidden = !v; say.textContent = 'Discount ' + n(typed) + '. ' + (mine ? 'This one counts' + (w && single - typed > 0.004 ? ', with the ones on their other watches: ' + n(single) : '') : 'It does not count: ' + (w ? (d.from === 'terms' ? 'the discount from their terms' : 'the discount on the whole shipment') : 'the discount on single watches') + ' is larger, ' + n(off)) + '. New total: ' + n(full) + ' less ' + n(off) + ' = ' + n(pays) + (owes > 0.004 ? ', ' + n(owes) + ' still to pay. ' : owes < -0.004 ? ', ' + n(-owes) + ' client credit. ' : '. ') + (left < 0 ? 'Below our cost: you lose ' + n(-left) + ', so type why.' : 'Profit ' + n(left) + '.');
    };
    f.addEventListener('input', draw); f.addEventListener('change', draw); draw();
  });

  // ---- what we made on a shipment, worked out while typing what the client pays ----
  document.querySelectorAll('form[data-made-form]').forEach(function (f) {
    var cur = f.dataset.madeForm, box = f.closest('section'), at = function (k) { return box.querySelector('[data-made' + k + ']'); };
    f.addEventListener('input', function (e) {
      if (e.target.type !== 'number') return;
      var pays = 0, any = false;
      f.querySelectorAll('.broker-r').forEach(function (r) {
        var v = r.querySelector('input[type=number]').value, left = Math.round((Number(v) - Number(r.dataset.cost)) * 100) / 100;
        if (v !== '') { any = true; pays += Number(v) || 0; }
        r.querySelector('[data-made-row]').textContent = v === '' ? '—' : (left < 0 ? '−' : '') + cash(Math.abs(left), cur);
      });
      pays = Math.max(0, pays - (Number(f.dataset.off) || 0));
      var made = Math.round((pays - Number(f.dataset.spent)) * 100) / 100, lost = any && made < 0, text = any ? cash(Math.abs(made), cur) : '—';
      at('').textContent = any ? text : 'No price yet'; at('').className = 't-big nowrap ' + (!any ? 'made-none' : lost ? 'made-lost' : 'made-won');
      at('-title').textContent = lost ? 'You lost on this shipment' : 'You made on this shipment'; at('-word').textContent = lost ? 'You lost' : 'You made';
      at('-pays').textContent = any ? cash(Math.round(pays * 100) / 100, cur) : '—'; at('-eq').textContent = text; at('-note').textContent = !any ? 'Not saved yet' : lost ? 'Below cost by ' + cash(Math.abs(made), cur) + '. You will be asked why when you finalize the work.' : pays > 0 ? Math.round(made / pays * 100) + '% margin, not saved yet' : 'Not saved yet';
    });
  });

  // ---- a field that is missing something is never hidden in a folded part or on another tab ----
  document.addEventListener('invalid', function (e) {
    for (var d = e.target.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) d.open = true;
    var p = e.target.closest('[data-tab]'); if (p) showTab(p.getAttribute('data-tab'));
  }, true);

  // ---- a label that stands right before its field belongs to it ----
  $$('label.lb:not([for])').forEach(function (l, i) {
    var f = l.parentNode.querySelector('input, select, textarea');
    if (f) { if (!f.id) f.id = 'fld-' + i; l.htmlFor = f.id; }
  });

  // ---- show / hide on password fields ----
  $$('input[type="password"]').forEach(function (input) {
    var wrap = document.createElement('span'); wrap.className = 'pw-wrap';
    input.parentNode.insertBefore(wrap, input); wrap.appendChild(input);
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'pw-eye'; b.textContent = T('Show'); b.setAttribute('aria-label', T('Show password'));
    b.addEventListener('click', function () {
      var show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      b.textContent = show ? T('Hide') : T('Show'); b.setAttribute('aria-label', show ? T('Hide password') : T('Show password'));
    });
    wrap.appendChild(b);
  });

  // ---- files: every file field is a place to drop them or press, and shows what was chosen before it is sent ----
  var CLIP = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V5M7 10l5-5 5 5M5 20h14"/></svg>';
  // Files dropped beside the field, but still on its box, go into it. Only the kinds the field takes.
  function give(input, files) {
    var kinds = (input.accept || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
    var ok = Array.prototype.filter.call(files, function (f) { return !kinds.length || kinds.indexOf(f.type) !== -1; });
    if (!ok.length) return toast(kinds.indexOf('application/pdf') === -1 ? T('Use a JPG, PNG or WebP picture') : T('Use a PDF or a picture'));
    var d = new DataTransfer();
    ok.slice(0, input.multiple ? 12 : 1).forEach(function (f) { d.items.add(f); });
    input.files = d.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function dropOn(box, input) {
    ['dragenter', 'dragover'].forEach(function (ev) { box.addEventListener(ev, function (e) { if (!e.dataTransfer || Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') === -1) return; e.preventDefault(); box.classList.add('over'); }); });
    box.addEventListener('dragleave', function (e) { if (!box.contains(e.relatedTarget)) box.classList.remove('over'); });
    box.addEventListener('drop', function (e) { if (!e.dataTransfer.files.length) return; e.preventDefault(); e.stopPropagation(); box.classList.remove('over'); give(input, e.dataTransfer.files); });
  }
  // A file let go a little beside a box must not replace the page.
  ['dragover', 'drop'].forEach(function (ev) { window.addEventListener(ev, function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') !== -1) e.preventDefault(); }); });
  $$('[data-drop]').forEach(function (box) { var i = box.querySelector('input[type="file"]'); if (i) dropOn(box, i); });
  $$('input[type="file"]').forEach(function (input) {
    if (input.hasAttribute('data-plain')) return; // the page has a button of its own for it
    // A one-tap "attach" button sends as soon as the files are chosen.
    if (input.hasAttribute('data-autosubmit')) {
      input.addEventListener('change', function () {
        if (!input.files.length) return;
        var big = Array.prototype.some.call(input.files, function (f) { return f.size > 15 * 1048576; });
        if (big) { input.value = ''; return toast(T('That file is too large, 15 MB at most')); }
        var lab = input.closest('label'); if (lab) { lab.classList.add('busy'); var t = lab.querySelector('span'); if (t) t.textContent = 'Adding…'; }
        if (input.form.requestSubmit) input.form.requestSubmit(); else input.form.submit();
      });
      return;
    }
    var box = document.createElement('div'); box.className = 'drop';
    var pdf = (input.accept || '').indexOf('pdf') !== -1;
    box.innerHTML = '<span class="drop-ico">' + CLIP + '</span><span><span class="drop-t"></span><span class="drop-s"></span></span>';
    box.querySelector('.drop-t').textContent = matchMedia('(pointer: coarse)').matches ? input.hasAttribute('capture') ? T('Take the picture') : (pdf ? T('Take a picture or choose a file') : T('Take or choose pictures')) : (pdf ? T('Drop files here, or press to choose') : T('Drop pictures here, or press to choose'));
    box.querySelector('.drop-s').textContent = (pdf ? T('PDF or picture') : T('JPG, PNG or WebP')) + (input.multiple ? T(', several at once') : '') + T(', up to 15 MB each');
    input.classList.remove('in');
    input.parentNode.insertBefore(box, input); box.appendChild(input);
    dropOn(box, input);
    var list = document.createElement('div'); list.className = 'picked'; list.hidden = true;
    box.insertAdjacentElement('afterend', list);
    var render = function () {
      $$('img', list).forEach(function (i) { URL.revokeObjectURL(i.src); });
      list.innerHTML = '';
      var files = Array.prototype.slice.call(input.files || []);
      list.hidden = !files.length;
      files.forEach(function (f) {
        var item = document.createElement('span'); item.className = 'picked-item';
        if (/^image\//.test(f.type)) { var im = document.createElement('img'); im.alt = ''; im.src = URL.createObjectURL(f); item.appendChild(im); }
        var name = document.createElement('span');
        name.textContent = f.name + ' · ' + (f.size > 1048576 ? (f.size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(f.size / 1024)) + ' KB');
        item.appendChild(name);
        if (f.size > 15 * 1048576) { item.classList.add('picked-big'); name.textContent += ' · ' + T('too large, 15 MB at most'); }
        list.appendChild(item);
      });
    };
    input.addEventListener('change', render);
  });

  // ---- ask before something is removed (forms marked data-confirm) ----
  var dlg;
  function ask(text, yes, then) {
    if (!window.HTMLDialogElement) { if (window.confirm(text)) then(); return; }
    if (!dlg) {
      dlg = document.createElement('dialog'); dlg.className = 'ask';
      dlg.innerHTML = '<p></p><div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-no>' + T('Keep it') + '</button><button type="button" class="btn btn-danger" data-yes></button></div>';
      document.body.appendChild(dlg);
      dlg.addEventListener('click', function (e) { if (e.target === dlg || e.target.hasAttribute('data-no')) dlg.close(); });
    }
    dlg.querySelector('p').textContent = text;
    var ok = dlg.querySelector('[data-yes]');
    ok.textContent = yes || T('Yes, remove');
    ok.onclick = function () { dlg.close(); then(); };
    dlg.showModal();
    dlg.querySelector('[data-no]').focus();
  }

  // ---- forms: confirm, then lock the button so nothing is sent twice ----
  var leaving = false;
  document.addEventListener('submit', function (e) {
    var form = e.target;
    if (form.hasAttribute('data-confirm') && !form._confirmed) {
      e.preventDefault();
      ask(form.getAttribute('data-confirm'), form.getAttribute('data-yes'), function () { form._confirmed = true; if (form.requestSubmit) form.requestSubmit(); else form.submit(); });
      return;
    }
    if (e.defaultPrevented) return;
    leaving = true;
    if ((form.getAttribute('method') || '').toLowerCase() !== 'post') return;
    if (form._sent) { e.preventDefault(); return; }
    form._sent = true;
    setTimeout(function () { $$('button:not([type="button"])', form).forEach(function (b) { b.classList.add('busy'); b.setAttribute('aria-busy', 'true'); }); }, 0);
  });
  // Coming back with the Back button brings the page back as it was: unlock it.
  window.addEventListener('pageshow', function () {
    leaving = false;
    $$('form').forEach(function (f) { f._sent = false; f._confirmed = false; });
    $$('.busy').forEach(function (b) { b.classList.remove('busy'); b.removeAttribute('aria-busy'); });
  });

  // ---- the usual price of a route goes into the boxes that are still empty; nothing is saved until the form is ----
  $$('[data-usual]').forEach(function (b) {
    b.addEventListener('click', function () {
      var n = 0, last = null;
      b.getAttribute('data-for').split(',').forEach(function (id) {
        var i = document.querySelector('input[name="price_' + id + '"]');
        if (i && !i.disabled && i.value === '') { i.value = b.getAttribute('data-usual'); i.dispatchEvent(new Event('input', { bubbles: true })); n++; last = i; }
      });
      toast(n ? 'Filled in. Press Save to keep it.' : 'Every box has a price already'); if (last) last.focus();
    });
  });

  // ---- a page that can be saved as PDF: on white, with every picture there ----
  $$('[data-printpage]').forEach(function (b) {
    b.addEventListener('click', function () {
      var root = document.documentElement, dark = !root.classList.contains('light');
      var pics = $$('.left img').map(function (i) { i.loading = 'eager'; return i.complete ? null : new Promise(function (ok) { i.onload = i.onerror = ok; setTimeout(ok, 6000); }); });
      b.classList.add('busy');
      Promise.all(pics).then(function () {
        b.classList.remove('busy');
        if (dark) { root.classList.add('light'); window.addEventListener('afterprint', function () { root.classList.remove('light'); }, { once: true }); }
        setTimeout(function () { window.print(); }, 60);
      });
    });
  });

  // ---- long forms warn before unsaved work is lost ----
  $$('form[data-guard]').forEach(function (form) {
    var dirty = false;
    form.addEventListener('input', function () { dirty = true; });
    form.addEventListener('change', function () { dirty = true; });
    window.addEventListener('beforeunload', function (e) { if (dirty && !leaving) { e.preventDefault(); e.returnValue = ''; } });
  });
})();
