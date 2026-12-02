// A folded section remembers whether you left it open, on this device only.
(function () {
  document.querySelectorAll('details[data-fold]').forEach(function (d) {
    var key = 'fold:' + d.dataset.fold;
    try { if (localStorage.getItem(key) === 'open') d.open = true; } catch (e) { /* private window */ }
    d.addEventListener('toggle', function () {
      try { localStorage.setItem(key, d.open ? 'open' : 'shut'); } catch (e) { /* private window */ }
    });
  });
})();
