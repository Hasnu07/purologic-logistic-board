// Viewer: a link marked data-view opens its picture or PDF (data-kind="pdf") over the page instead of in a new tab.
// Left and right step through the other files on the page; Escape or a click outside closes it.
(function () {
  var links = [], at = 0, box, img, pdf, cap, count, tab, last;
  var T = function (s) { return (window.__T && window.__T[s]) || s; }; // words in the language of the page
  function build() {
    box = document.createElement('div');
    box.className = 'viewer';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', T('File viewer'));
    box.innerHTML = '<button type="button" class="viewer-x" aria-label="' + T('Close') + '">&times;</button>' +
      '<button type="button" class="viewer-nav viewer-prev" aria-label="' + T('Previous') + '">&#8249;</button>' +
      '<figure><img alt=""><iframe title="' + T('Document') + '"></iframe><figcaption><span class="viewer-cap"></span><span class="viewer-count"></span>' +
      '<a class="viewer-tab" target="_blank" rel="noopener">' + T('Open in a new tab') + '</a></figcaption></figure>' +
      '<button type="button" class="viewer-nav viewer-next" aria-label="' + T('Next') + '">&#8250;</button>';
    document.body.appendChild(box);
    img = box.querySelector('img'); pdf = box.querySelector('iframe'); tab = box.querySelector('.viewer-tab'); cap = box.querySelector('.viewer-cap'); count = box.querySelector('.viewer-count');
    box.addEventListener('click', function (e) {
      if (e.target.closest('.viewer-prev')) return show(at - 1);
      if (e.target.closest('.viewer-next')) return show(at + 1);
      if (e.target === img || e.target === tab) return;
      close();
    });
  }
  function show(i) {
    at = (i + links.length) % links.length;
    var a = links[at];
    var isPdf = a.getAttribute('data-kind') === 'pdf';
    box.classList.toggle('viewer-pdf', isPdf);
    // Only the one in use is loaded; the other is emptied so nothing keeps playing or downloading behind it.
    if (isPdf) { img.removeAttribute('src'); pdf.src = a.href; } else { pdf.removeAttribute('src'); img.src = a.href; }
    tab.href = a.href;
    cap.textContent = a.getAttribute('data-view') || '';
    count.textContent = links.length > 1 ? (at + 1) + ' of ' + links.length : '';
    box.classList.toggle('viewer-one', links.length < 2);
  }
  function open(a) {
    if (!box) build();
    links = Array.prototype.slice.call(document.querySelectorAll('a[data-view]'));
    last = a;
    show(links.indexOf(a));
    box.classList.add('on');
    document.documentElement.style.overflow = 'hidden';
    box.querySelector('.viewer-x').focus();
  }
  function close() {
    box.classList.remove('on');
    img.removeAttribute('src'); pdf.removeAttribute('src');
    document.documentElement.style.overflow = '';
    if (last) last.focus();
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-view]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    e.preventDefault();
    open(a);
  });
  document.addEventListener('keydown', function (e) {
    if (!box || !box.classList.contains('on')) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') show(at - 1);
    else if (e.key === 'ArrowRight') show(at + 1);
  });
})();
