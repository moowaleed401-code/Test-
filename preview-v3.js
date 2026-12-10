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
    card.style.setProperty('--ry', (px * MAX * 2).toFixed(2) + 'deg');
    card.style.setProperty('--rx', (-py * MAX * 2).toFixed(2) + 'deg');
    card.style.setProperty('--ty', '-10px');
    card.style.setProperty('--sc', '1.045');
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
