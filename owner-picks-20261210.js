/* ══════════════════════════════════════════════════════════════
   owner-picks-20261210.js
   عدّاد نتايج البحث وحركة كروت الأصناف.
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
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
      var isEn = (document.documentElement.lang || '').toLowerCase().indexOf('en') === 0;
      var label = isEn
        ? (total === 0 ? 'No results for «' + q + '»'
          : (total === 1 ? '1 result for «' + q + '»' : total + ' results for «' + q + '»'))
        : (total === 0 ? 'مفيش نتائج لـ «' + q + '»'
          : (total === 1 ? 'نتيجة واحدة' : total + ' نتيجة') + ' لـ «' + q + '»');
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
    new MutationObserver(function () {
      if (res.firstElementChild !== box) res.insertBefore(box, res.firstElementChild || null);
    }).observe(res, { childList: true });
    if (res.firstElementChild !== box) res.insertBefore(box, res.firstElementChild || null);
  })();
})();


/* ══════ إضافة ١٠ ديسمبر — حركة 3D على كروت الأصناف ══════ */
/* preview-v3.js — حركة 3D على كروت الأصناف (معاينة بس) */
(function () {
  'use strict';
  var MAX = 16, SEL = '.prod-card';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
  function reset(card) {
    card.classList.remove('is-3d');
    card.style.removeProperty('--rx');
    card.style.removeProperty('--ry');
    card.style.removeProperty('--ty');
    card.style.removeProperty('--sc');
    card.style.removeProperty('--mx');
    card.style.removeProperty('--my');
    card.style.removeProperty('transform');
  }
  function resetAll() {
    document.querySelectorAll(SEL + '.is-3d').forEach(reset);
  }
  document.addEventListener('pointermove', function (e) {
    if (reduce && reduce.matches) return;
    var t = e.target;
    var card = t && t.closest ? t.closest(SEL) : null;
    if (!card) return;
    var b = card.getBoundingClientRect();
    var px = (e.clientX - b.left) / b.width - 0.5;
    var py = (e.clientY - b.top) / b.height - 0.5;
    var ry = (px * MAX * 2).toFixed(2);
    var rx = (-py * MAX * 2).toFixed(2);
    card.style.setProperty('--ry', ry + 'deg');
    card.style.setProperty('--rx', rx + 'deg');
    card.style.setProperty('--ty', '-10px');
    card.style.setProperty('--mx', (px * 100 + 50).toFixed(1) + '%');
    card.style.setProperty('--my', (py * 100 + 50).toFixed(1) + '%');
    card.style.setProperty('--sc', '1.045');
    card.style.setProperty('transform',
      'perspective(820px) rotateX(' + rx + 'deg) rotateY(' + ry + 'deg) translateY(-10px) scale(1.045)',
      'important');
    card.classList.add('is-3d');
  }, { passive: true });
  document.addEventListener('pointerout', function (e) {
    var t = e.target;
    var card = t && t.closest ? t.closest(SEL) : null;
    if (card) reset(card);
  }, { passive: true });
  document.addEventListener('pointercancel', function () {
    resetAll();
  }, { passive: true });
  window.addEventListener('scroll', resetAll, { passive: true });
})();
