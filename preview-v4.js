/* preview-v4 — محرّك صغير بيشغّل فكرة واحدة حسب الهاش: preview-v4.html#i1 … #i5 */
(function () {
  var idea = (location.hash || '').replace(/^#/, '').toLowerCase();
  if (!/^i[1-5][ab]?$/.test(idea)) return;
  var html = document.documentElement;
  html.classList.add('v4-' + idea);

  function ready(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
  }

  /* ── i1: البحث يبقى أول حاجة في الشاشة الأولى ── */
  function setupSearchFirst() {
    var row = document.getElementById('homeSearch');
    var bar = document.getElementById('homeBar');
    var input = document.getElementById('homeSearchInput');
    if (!row) return;
    if (input) input.placeholder = 'دوّر على صنف، قسم، أو حاجة حلوة…';
    if (bar && row.parentNode === bar.parentNode) bar.parentNode.insertBefore(row, bar);
    /* إعادة الترتيب لو الصفحة عملت رندر تاني للشريط */
    var menu = document.querySelector('.home-menu');
    if (!menu) return;
    new MutationObserver(function () {
      if (bar && row.parentNode === bar.parentNode && bar.previousElementSibling !== row) {
        bar.parentNode.insertBefore(row, bar);
      }
      if (input && input.placeholder !== 'دوّر على صنف، قسم، أو حاجة حلوة…') {
        input.placeholder = 'دوّر على صنف، قسم، أو حاجة حلوة…';
      }
    }).observe(menu, { childList: true, subtree: false });
  }

  /* ── i3: رأس لاصق في صفحة القسم ── */
  function setupStickyCat() {
    var inner = document.getElementById('view-inner');
    if (!inner) return;
    var bar = document.createElement('div');
    bar.className = 'v4-catbar';
    bar.innerHTML =
      '<button class="v4-cb-back" type="button" aria-label="رجوع">→</button>' +
      '<div class="v4-cb-txt"><span class="v4-cb-name"></span><span class="v4-cb-count"></span></div>';
    inner.insertBefore(bar, inner.firstChild);

    var nameEl = bar.querySelector('.v4-cb-name');
    var countEl = bar.querySelector('.v4-cb-count');
    var titleEl = document.getElementById('inner-title');
    var grid = document.getElementById('products-grid');

    function syncText() {
      if (titleEl) nameEl.textContent = (titleEl.textContent || '').trim();
      if (grid) {
        var n = grid.querySelectorAll('.prod-card').length;
        countEl.textContent = n ? n + ' صنف' : '';
      }
    }
    syncText();
    if (titleEl) new MutationObserver(syncText).observe(titleEl, { childList: true, characterData: true, subtree: true });
    if (grid) new MutationObserver(syncText).observe(grid, { childList: true });

    bar.querySelector('.v4-cb-back').addEventListener('click', function () {
      var b = inner.querySelector('.inner-back-btn');
      if (b) b.click();
    });

    var banner = inner.querySelector('.inner-banner-wrap');
    if (banner && 'IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          var active = inner.classList.contains('active');
          bar.classList.toggle('on', active && !e.isIntersecting);
        });
      }, { threshold: 0 }).observe(banner);
    }
    /* لما القسم يتغيّر، الرأس يرجع مخفي لحد ما يسكرول تاني */
    new MutationObserver(function () {
      if (!inner.classList.contains('active')) bar.classList.remove('on');
      syncText();
    }).observe(inner, { attributes: true, attributeFilter: ['class'] });
  }

  ready(function () {
    if (idea === 'i1') setupSearchFirst();
    if (idea === 'i3') setupStickyCat();
  });
})();
