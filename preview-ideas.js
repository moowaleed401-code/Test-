/* ══════════════════════════════════════════════════════════════
   preview-ideas.js — نسخة تجريبية فقط (بيتحمّل من preview-ideas.html)
   كل حاجة هنا بتضيف سلوك فوق الموقع زي ما هو، بدون ما تعدّل ملفاته.
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ─────────── A1 — شاشة الجذب: شريط تقدّم متزامن مع تبديل الشرائح ─────────── */
  (function attractProgress() {
    var overlay = document.getElementById('kioskStartOverlay');
    var slides = document.getElementById('ksSlides');
    if (!overlay || !slides) return;
    var wrap = document.createElement('div');
    wrap.className = 'ks-progress';
    var bar = document.createElement('i');
    wrap.appendChild(bar);
    overlay.appendChild(wrap);
    function restart() {
      if (reduce && reduce.matches) return;
      bar.style.animation = 'none';
      void bar.offsetWidth;          /* إعادة تشغيل الأنيميشن من الأول */
      bar.style.animation = '';
    }
    restart();
    /* الشرائح بتتبدّل من كود الموقع كل ٦ ثواني — الشريط يمشي معاها */
    new MutationObserver(restart).observe(slides, { subtree: true, attributes: true, attributeFilter: ['class'] });
  })();

  /* ─────────── B5 — عدّاد نتائج البحث ─────────── */
  (function searchCount() {
    var res = document.getElementById('homeSearchResults');
    var input = document.getElementById('homeSearchInput');
    if (!res || !input) return;
    var box = document.createElement('div');
    box.className = 'pi-count';
    box.setAttribute('aria-live', 'polite');

    function countNow() {
      var q = (input.value || '').trim();
      if (!q || res.hidden) { box.classList.remove('is-on'); return; }
      var products = res.querySelectorAll('.prod-card').length;
      var cats = 0;
      document.querySelectorAll('#homeGrid .hg-card, #homeGrid .cat-card').forEach(function (c) {
        if (!c.classList.contains('search-hide') && c.getBoundingClientRect().height > 10) cats++;
      });
      var total = products + cats;
      var label = total === 0 ? 'مفيش نتائج لـ «' + q + '»'
        : (total === 1 ? 'نتيجة واحدة' : total + ' نتيجة') + ' لـ «' + q + '»';
      box.innerHTML = '<b>' + label + '</b>';
      box.classList.add('is-on');
    }

    var raf = 0;
    function schedule() {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(function () { setTimeout(countNow, 60); });
    }
    new MutationObserver(schedule).observe(res, { childList: true, subtree: true });
    input.addEventListener('input', schedule);
    /* العدّاد بيتحط أول عنصر جوه النتائج، وبيتبني تاني مع كل بحث */
    new MutationObserver(function () {
      if (res.firstElementChild !== box) res.insertBefore(box, res.firstElementChild || null);
    }).observe(res, { childList: true });
    if (res.firstElementChild !== box) res.insertBefore(box, res.firstElementChild || null);
  })();

  /* ─────────── E3 — حماية من احتراق الشاشة: زحزحة ٢px كل ١٠ دقايق + تعتيم خفيف ─────────── */
  (function burnIn() {
    var root = document.documentElement;
    var spots = [[0, 0], [2, 0], [2, 2], [0, 2]];
    var i = 0;
    root.classList.add('pi-drift');
    setInterval(function () {
      i = (i + 1) % spots.length;
      root.style.setProperty('--pi-dx', spots[i][0] + 'px');
      root.style.setProperty('--pi-dy', spots[i][1] + 'px');
    }, 10 * 60 * 1000);

    var dimTimer = null;
    function resetDim() {
      root.classList.remove('pi-dim');
      clearTimeout(dimTimer);
      dimTimer = setTimeout(function () {
        if (!document.hidden) root.classList.add('pi-dim');
      }, 3 * 60 * 1000);
    }
    ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) {
      document.addEventListener(ev, resetDim, { passive: true, capture: true });
    });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) resetDim(); });
    resetDim();
  })();
})();
