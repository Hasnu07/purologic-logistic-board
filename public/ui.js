// Small interactions shared by every page. Nothing here is needed for the app to work:
// with scripts off, every form and link still does its job.
(function () {
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  // ---- light / dark: the choice is kept on this device ----
  var root = document.documentElement;
  function setTheme(light) {
    root.classList.add('theming');
    setTimeout(function () { root.classList.remove('theming'); }, 450);
    root.classList.toggle('light', light);
    try { localStorage.setItem('theme', light ? 'light' : 'dark'); } catch (e) {}
    $$('[data-theme-toggle]').forEach(function (b) { b.setAttribute('aria-pressed', light ? 'true' : 'false'); });
  }
  $$('[data-theme-toggle]').forEach(function (b) {
    b.setAttribute('aria-pressed', root.classList.contains('light') ? 'true' : 'false');
    b.addEventListener('click', function () { setTheme(!root.classList.contains('light')); });
  });

  // ---- a soft light follows the pointer across a tile ----
  document.addEventListener('pointermove', function (e) {
    var t = e.target.closest && e.target.closest('.tile');
    if (!t) return;
    var r = t.getBoundingClientRect();
    t.style.setProperty('--mx', (e.clientX - r.left) + 'px');
    t.style.setProperty('--my', (e.clientY - r.top) + 'px');
  }, { passive: true });

  // ---- quick jump: Ctrl+K (or the button in the search box) opens a box that goes anywhere ----
  (function () {
    var side = $$('.side a');
    if (!side.length) return;
    var q = document.getElementById('q');
    var items = side.map(function (a) { return { text: a.textContent.trim(), hint: 'Go to', href: a.getAttribute('href') }; });
    var main = document.querySelector('[data-main]');
    if (main) items.unshift({ text: main.textContent.trim(), hint: 'Start', href: main.getAttribute('href') });
    items.push({ text: 'Switch between light and dark', hint: 'Look', run: function () { setTheme(!root.classList.contains('light')); } });
    var out = document.querySelector('.side-out');
    if (out) items.push({ text: 'Sign out', hint: 'Account', run: function () { out.form.submit(); } });
    var box, input, list, shown = [], at = 0;
    function build() {
      box = document.createElement('div'); box.className = 'jump'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Quick jump');
      box.innerHTML = '<div class="jump-box"><input type="text" placeholder="Go to a page, or type to search" aria-label="Go to a page, or type to search" autocomplete="off"><ul role="listbox"></ul><div class="jump-foot"><span>↑ ↓ to move</span><span>Enter to open</span><span>Esc to close</span></div></div>';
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
      if (q && input.value.trim()) shown.push({ text: 'Search for “' + input.value.trim() + '”', hint: q.getAttribute('placeholder') || 'Search', search: input.value.trim() });
      list.textContent = '';
      if (!shown.length) { var e = document.createElement('li'); e.className = 'jump-empty'; e.textContent = 'Nothing matches.'; list.appendChild(e); return; }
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

  // ---- headline figures count up to their value ----
  if (!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    $$('.t-big, .t-num').forEach(function (el) {
      if (el.children.length) return;
      var m = el.textContent.trim().match(/^(\D*)(\d[\d,]*)(\.\d+)?(\D*)$/);
      if (!m) return;
      var target = parseFloat(m[2].replace(/,/g, '') + (m[3] || ''));
      if (!target) return;
      var dec = m[3] ? m[3].length - 1 : 0, start = null, final = el.textContent;
      var fmt = function (v) { return m[1] + v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + m[4]; };
      var step = function (t) {
        if (start === null) start = t;
        var p = Math.min(1, (t - start) / 900), e = 1 - Math.pow(1 - p, 3);
        el.textContent = p < 1 ? fmt(target * e) : final;
        if (p < 1) requestAnimationFrame(step);
      };
      el.textContent = fmt(0);
      requestAnimationFrame(step);
      // If the tab is in the background the frames never come: make sure the real figure is shown.
      setTimeout(function () { el.textContent = final; }, 1600);
    });
  }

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
      if (document.querySelector('dialog[open], .viewer.on, .jump.on, .busy')) return true;
      return $$('input, textarea').some(function (f) { return f.type !== 'hidden' && f.type !== 'search' && f.type !== 'checkbox' && f.type !== 'radio' && f.value !== f.defaultValue; });
    };
    setInterval(function () {
      if (document.visibilityState !== 'visible' || busy()) return;
      try { sessionStorage.setItem('quiet', '1'); } catch (e) {}
      location.reload();
    }, every);
  });

  // ---- a link or a redirect to something inside a folded section opens the section first ----
  function reveal() {
    var id = decodeURIComponent(location.hash.slice(1));
    var el = id && document.getElementById(id);
    if (!el) return;
    var d = el.closest('details');
    while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); }
    if (el.tagName === 'DETAILS') el.open = true;
    setTimeout(function () { el.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 60);
  }
  window.addEventListener('hashchange', reveal);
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
    x.type = 'button'; x.className = 'flash-x'; x.setAttribute('aria-label', 'Dismiss'); x.innerHTML = '&times;';
    var gone = function () { f.classList.add('flash-out'); setTimeout(function () { f.remove(); }, 250); };
    x.addEventListener('click', gone);
    f.appendChild(x);
    if (!f.classList.contains('flash-err')) setTimeout(gone, 8000);
  });

  // ---- click a number (shipment, watch, client) to copy it ----
  $$('.no').forEach(function (el) {
    if (el.closest('a, button, label') || el.tagName === 'A' || !navigator.clipboard) return;
    var text = el.textContent.trim();
    if (!text || text === '—') return;
    el.classList.add('copyable'); el.title = 'Click to copy'; el.tabIndex = 0; el.setAttribute('role', 'button');
    var copy = function () { navigator.clipboard.writeText(text).then(function () { toast('Copied ' + text); }, function () {}); };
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

  // ---- long lists get a box that narrows them as you type ----
  $$('.table-tile table').forEach(function (table) {
    var rows = $$('tbody tr', table);
    if (rows.length < 8) return;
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
      if (count) count.textContent = !words.length ? (count.getAttribute('data-idle') || '') : shown ? shown + ' of ' + cards.length + (cards.length === 1 ? ' shipment matches.' : ' shipments match.') : 'Nothing matches.';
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

  // ---- show / hide on password fields ----
  $$('input[type="password"]').forEach(function (input) {
    var wrap = document.createElement('span'); wrap.className = 'pw-wrap';
    input.parentNode.insertBefore(wrap, input); wrap.appendChild(input);
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'pw-eye'; b.textContent = 'Show'; b.setAttribute('aria-label', 'Show password');
    b.addEventListener('click', function () {
      var show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      b.textContent = show ? 'Hide' : 'Show'; b.setAttribute('aria-label', (show ? 'Hide' : 'Show') + ' password');
    });
    wrap.appendChild(b);
  });

  // ---- chosen files are shown before they are sent, and can be dropped onto the field ----
  $$('input[type="file"]').forEach(function (input) {
    // A one-tap "add picture" button sends as soon as the files are chosen.
    if (input.hasAttribute('data-autosubmit')) {
      input.addEventListener('change', function () {
        if (!input.files.length) return;
        if (input.form.requestSubmit) input.form.requestSubmit(); else input.form.submit();
      });
      return;
    }
    var list = document.createElement('div'); list.className = 'picked'; list.hidden = true;
    input.insertAdjacentElement('afterend', list);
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
        if (f.size > 15 * 1048576) { item.classList.add('picked-big'); name.textContent += ' · too large, 15 MB at most'; }
        list.appendChild(item);
      });
    };
    input.addEventListener('change', render);
    ['dragenter', 'dragover'].forEach(function (ev) { input.addEventListener(ev, function () { input.classList.add('drop'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { input.addEventListener(ev, function () { input.classList.remove('drop'); }); });
  });

  // ---- ask before something is removed (forms marked data-confirm) ----
  var dlg;
  function ask(text, yes, then) {
    if (!window.HTMLDialogElement) { if (window.confirm(text)) then(); return; }
    if (!dlg) {
      dlg = document.createElement('dialog'); dlg.className = 'ask';
      dlg.innerHTML = '<p></p><div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-no>Keep it</button><button type="button" class="btn btn-danger" data-yes></button></div>';
      document.body.appendChild(dlg);
      dlg.addEventListener('click', function (e) { if (e.target === dlg || e.target.hasAttribute('data-no')) dlg.close(); });
    }
    dlg.querySelector('p').textContent = text;
    var ok = dlg.querySelector('[data-yes]');
    ok.textContent = yes || 'Yes, remove';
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
    if ((form.method || '').toLowerCase() !== 'post') return;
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

  // ---- long forms warn before unsaved work is lost ----
  $$('form[data-guard]').forEach(function (form) {
    var dirty = false;
    form.addEventListener('input', function () { dirty = true; });
    form.addEventListener('change', function () { dirty = true; });
    window.addEventListener('beforeunload', function (e) { if (dirty && !leaving) { e.preventDefault(); e.returnValue = ''; } });
  });
})();
