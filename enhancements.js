/* ═══ admin-rail.js ═══ */
/* admin-rail.js — progressive enhancement of the existing admin sidebar. No admin.js changes:
   admin.js still owns routing (.nav-item[data-view] click → render()); this adds icons, a11y,
   the gliding active pill, and the tap-to-open drawer. */
(function () {
  'use strict';
  var ICONS = {
    overview:'<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
    categories:'<path d="M4 6h16M4 12h16M4 18h10"/>',
    products:'<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/>',
    offers:'<path d="M20.6 13.4l-7.2 7.2a2 2 0 01-2.8 0L3 13V3h10l7.6 7.6a2 2 0 010 2.8z"/><circle cx="7.5" cy="7.5" r="1.2"/>',
    westernGallery:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-8 8"/>',
    media:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 15l5-5 4 4 3-3 6 6"/>',
    siteSettings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>',
    logout:'<path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>'
  };
  function svg(k) { return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + (ICONS[k] || '') + '</svg>'; }

  function init() {
    var side = document.querySelector('#adminOverlay #appRoot > .sidebar');
    if (!side || side.classList.contains('rail')) return;
    side.classList.add('rail');
    side.setAttribute('aria-label', 'التنقل الرئيسي');
    var nav = side.querySelector('.nav-scroll');
    var items = Array.prototype.slice.call(side.querySelectorAll('.nav-item[data-view]'));
    var logout = side.querySelector('#logoutBtn');

    items.forEach(function (b) {
      var label = (b.querySelector('.nav-label') || b).textContent.trim();
      b.setAttribute('aria-label', label); b.title = label;           // icon-only state stays labelled
      var ic = b.querySelector('.ic'); if (ic) ic.innerHTML = svg(b.dataset.view);
    });
    if (logout) { var t = logout.textContent.replace('↪', '').trim(); logout.setAttribute('aria-label', t); logout.title = t; var li = logout.querySelector('.ic'); if (li) li.innerHTML = svg('logout'); }

    var pill = document.createElement('span'); pill.className = 'rail-pill'; pill.setAttribute('aria-hidden', 'true'); nav.prepend(pill);
    var back = document.createElement('div'); back.className = 'rail-backdrop'; document.getElementById('adminOverlay').appendChild(back);

    var phone = window.matchMedia('(max-width:650px)'), hoverless = window.matchMedia('(hover:none)');
    var lastActive = null;
    function sync() {
      var a = items.filter(function (b) { return b.classList.contains('active'); })[0];
      items.forEach(function (b) { b === a ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
      if (!a) { pill.classList.remove('on'); return; }
      var y = a.getBoundingClientRect().top - nav.getBoundingClientRect().top + nav.scrollTop;
      pill.style.setProperty('--y', y + 'px'); pill.classList.add('on');
      if (phone.matches && a !== lastActive) { lastActive = a; try { a.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (_) {} }
    }
    // admin.js toggles .active on click; observe instead of patching it.
    var mo = new MutationObserver(sync);
    items.forEach(function (b) { mo.observe(b, { attributes: true, attributeFilter: ['class'] }); });
    window.addEventListener('resize', sync); nav.addEventListener('scroll', sync, { passive: true });
    // overlay is display:none until login → re-sync when it appears / when the rail resizes
    if (window.ResizeObserver) new ResizeObserver(sync).observe(side);
    sync();

    function setOpen(v) { side.classList.toggle('is-open', v); back.classList.toggle('show', v); }
    side.addEventListener('click', function (e) {
      return;   /* tap-to-expand drawer disabled: the sidebar now has its own toggle button (admin-nav-toggle) */   // phones: dock mode (no drawer). Touch tablets: tap-to-expand drawer
      var item = e.target.closest('.nav-item,.logout-btn');
      if (!side.classList.contains('is-open')) { e.preventDefault(); e.stopPropagation(); setOpen(true); } // first tap only expands
      else if (item) setOpen(false);                                                                    // choosing an item collapses
    }, true);
    var peekT;
    side.addEventListener('click', function (e) {          // dock: tapped item shows its label for a moment
      if (!phone.matches) return;
      var it = e.target.closest('.nav-item,.logout-btn'); if (!it) return;
      side.querySelectorAll('.peek').forEach(function (x) { x.classList.remove('peek'); });
      it.classList.add('peek'); clearTimeout(peekT); peekT = setTimeout(function () { it.classList.remove('peek'); }, 1700);
    });
    back.addEventListener('click', function () { setOpen(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { setOpen(false); if (side.contains(document.activeElement)) document.activeElement.blur(); } });
    // arrow-key roving between items
    side.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      var all = items.concat(logout ? [logout] : []), i = all.indexOf(document.activeElement); if (i < 0) return;
      e.preventDefault(); all[(i + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length].focus();
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
;

/* ═══ admin-theme.js ═══ */
/* admin-theme.js — dark-mode toggle for the admin overlay (button lives in the overview header).
   Remembers the choice on this device; no admin.js logic involved. */
(function () {
  'use strict';
  var KEY = 'anwarAdminTheme';
  function root() { return document.getElementById('adminOverlay'); }
  function apply(mode) { var r = root(); if (!r) return; if (mode === 'dark') r.setAttribute('data-theme', 'dark'); else r.removeAttribute('data-theme'); }
  function saved() { try { return localStorage.getItem(KEY) || 'light'; } catch (e) { return 'light'; } }
  function save(m) { try { localStorage.setItem(KEY, m); } catch (e) {} }
  function init() { apply(saved()); }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-theme-toggle]'); if (!b) return;
    var next = (root() && root().getAttribute('data-theme') === 'dark') ? 'light' : 'dark';
    apply(next); save(next);
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
;

/* ═══ product-page.js ═══ */
/* product-page.js — scroll-linked collapsing header for the product page (like Flutter's SliverAppBar).
   hero height = max(bar, H - scroll)   · image parallax (moves at half speed)
   · title fades into the pinned bar    · pull down at the top → image stretches, springs back on release. */
(function () {
  'use strict';
  window.PRODUCT_PAGE = true;   // set to false to make product cards open the old full-screen photo viewer again
  var view = document.getElementById('view-product'); if (!view) return;
  var wrap = view.querySelector('.pd-hero-wrap'), img = document.getElementById('pd-hero-img'),
      top = view.querySelector('.pd-hero-top'), nameEl = document.getElementById('pd-name'), body = view.querySelector('.pd-body');
  if (!wrap || !img || !top) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var title = document.createElement('span'); title.className = 'pd-bar-title';
  top.insertBefore(title, top.children[1] || null);          // between ← and ♡
  view.appendChild(top);                                     // bar sits above the rounded sheet
  var H = 340, BAR = 60, stretch = 0, t0 = null, raf = 0;
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

  function measure() {
    H = Math.round(clamp(window.innerHeight * 0.42, 280, 420));
    view.style.setProperty('--pd-h', H + 'px');
    BAR = top.offsetHeight || 60; view.style.setProperty('--pd-bar', BAR + 'px');
    try { view.style.setProperty('--pd-surface', getComputedStyle(body).backgroundColor); } catch (e) {}
    title.textContent = nameEl ? nameEl.textContent : '';
  }
  function render() {
    raf = 0;
    if (!view.classList.contains('active')) return;
    var y = window.scrollY, pos = Math.max(0, y);
    var pull = reduce.matches ? 0 : Math.max(-y, stretch);           // iOS bounce (y<0) or touch pull
    wrap.style.height = (Math.max(BAR, H - pos) + pull) + 'px';
    img.style.transform = reduce.matches ? '' : 'translateY(' + (-pos * 0.5) + 'px) scale(' + (1 + pull / H * 1.1) + ')';
    var p = clamp(pos / Math.max(1, H - BAR), 0, 1);
    view.style.setProperty('--pd-bar-o', clamp((p - 0.7) / 0.3, 0, 1).toFixed(3));
  }
  function schedule() { if (!raf) raf = requestAnimationFrame(render); }
  function release() {
    t0 = null; if (!stretch) return;
    view.classList.add('pd-settle'); stretch = 0; render();
    setTimeout(function () { view.classList.remove('pd-settle'); }, 560);
  }
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', function () { if (view.classList.contains('active')) { measure(); schedule(); } });
  view.addEventListener('touchstart', function (e) { t0 = window.scrollY <= 0 ? e.touches[0].clientY : null; }, { passive: true });
  view.addEventListener('touchmove', function (e) {
    if (t0 == null || reduce.matches) return;
    var dy = e.touches[0].clientY - t0;
    stretch = (dy > 0 && window.scrollY <= 0) ? Math.min(140, dy * 0.45) : 0; schedule();
  }, { passive: true });
  view.addEventListener('touchend', release, { passive: true });
  view.addEventListener('touchcancel', release, { passive: true });

  // react to the page opening/closing (openProduct / closeProduct toggle .active)
  new MutationObserver(function () {
    var on = view.classList.contains('active');
    document.documentElement.classList.toggle('pd-open', on);
    if (on) { stretch = 0; measure(); schedule(); } else { wrap.style.height = ''; img.style.transform = ''; }
  }).observe(view, { attributes: true, attributeFilter: ['class'] });
  if (nameEl) new MutationObserver(function () { title.textContent = nameEl.textContent; }).observe(nameEl, { childList: true, characterData: true, subtree: true });
})();
;

/* ═══ hero-transition.js ═══ */
/* hero-transition.js — shared-element (hero) navigation via the View Transitions API.
   The clicked card image and the viewer/detail image share ONE view-transition-name, derived from the
   product's stable id, and it exists on exactly one element at a time (never on every card in a list).
   Framer Motion layoutId is React-only; this project has no React, so the browser-native API is used.
   Falls back to the normal instant swap where the API is missing or reduced-motion is set. */
(function () {
  'use strict';
  var vt = document.startViewTransition ? document.startViewTransition.bind(document) : null;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var current = null; // { id, card }
  var sheetFrom = null; // { id, card } — card the open item sheet came from

  function nameFor(id) { return 'hero-' + String(id).replace(/[^a-zA-Z0-9_-]/g, '_'); }
  function setName(el, id) { if (el) { el.style.viewTransitionName = nameFor(id); el.style.viewTransitionClass = 'hero'; } }
  function clearName(el) { if (el) { el.style.viewTransitionName = ''; el.style.viewTransitionClass = ''; } }
  function radii(from, to) {
    var r = document.documentElement.style;
    r.setProperty('--hero-r-from', from || '0px'); r.setProperty('--hero-r-to', to || '0px');
  }
  function rad(el) { return el ? getComputedStyle(el).borderTopLeftRadius : '0px'; }
  function ok() { return vt && !reduce.matches; }

  // OPEN: card → full-screen image viewer
  document.addEventListener('click', function (e) {
    var card = e.target.closest && e.target.closest('.prod-card[data-hero-id]');
    if (!card || !ok() || typeof card.onclick !== 'function') return;
    var img = card.querySelector('.prod-img'), id = card.dataset.heroId;
    if (!img || !id) return;
    if (e.target.closest('button,a,input,[data-no-nav]')) return; // secondary actions stay independent
    e.stopImmediatePropagation();
    radii(rad(card), rad(document.getElementById('image-menu-photo')));
    setName(img, id);
    var t = vt(function () {
      clearName(img);                                   // old snapshot is already captured
      document.documentElement.classList.add('vt-sheet');  // panel lands in place → the photo carries the motion
      card.onclick(e);                                  // kiosk-app's own handler (sheet, product page or photo viewer)
      /* sheet first: since the item sheet landed, a card tap opens the sheet, so the photo has to
         land in the sheet's media box, not in the old full-page viewer */
      var sheet = document.getElementById('itemSheet');
      if (sheet && sheet.classList.contains('open')) {
        var media = sheet.querySelector('.is-media');
        if (media) {
          radii(rad(card), getComputedStyle(media).borderTopLeftRadius);
          dest = media; setName(media, id);
          sheetFrom = { id: id, card: card };
          return;
        }
      }
      var pv = document.getElementById('view-product');
      var onPage = !!(pv && pv.classList.contains('active'));
      dest = onPage ? pv.querySelector('.pd-hero-wrap') : document.getElementById('image-menu-photo');
      if (current) current.page = onPage;
      setName(dest, id);
    });
    var dest = null;
    current = { id: id, card: card, page: false };
    t.finished.finally(function () { clearName(dest); clearName(document.getElementById('image-menu-photo')); document.documentElement.classList.remove('vt-sheet'); });
  }, true);

  // CLOSE: viewer → the same card (reverse animation)
  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('[data-act="closeImageMenu"]');
    if (!btn || !current || !ok() || typeof window.closeImageMenu !== 'function') return;
    var viewer = document.getElementById('image-menu-photo'), c = current; current = null;
    if (!document.body.contains(c.card)) return;
    radii(rad(viewer), rad(c.card));        // list re-rendered: let the normal close run
    e.stopImmediatePropagation();
    setName(viewer, c.id);
    var t = vt(function () {
      clearName(viewer);
      window.closeImageMenu();
      var img = c.card.querySelector('.prod-img'); setName(img, c.id);
      c.card.scrollIntoView({ block: 'nearest' });
    });
    t.finished.finally(function () { clearName(c.card.querySelector('.prod-img')); });
  }, true);


  // CLOSE (product page): back arrow → same card. Skipped when the header is collapsed (plain fade instead).
  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('[data-act="closeProduct"]');
    if (!btn || !current || !current.page || !ok() || typeof window.closeProduct !== 'function') return;
    var c = current; current = null;
    var wrap = document.querySelector('#view-product .pd-hero-wrap');
    if (!wrap || window.scrollY > 40 || !document.body.contains(c.card)) return;
    e.stopImmediatePropagation();
    radii(rad(wrap), rad(c.card)); setName(wrap, c.id);
    var t = vt(function () {
      clearName(wrap); window.closeProduct();
      var im = c.card.querySelector('.prod-img'); setName(im, c.id);
      c.card.scrollIntoView({ block: 'nearest' });
    });
    t.finished.finally(function () { clearName(wrap); clearName(c.card.querySelector('.prod-img')); });
  }, true);

  // CLOSE (item sheet): grab handle / backdrop / anything [data-is-close] → back into the same card
  document.addEventListener('click', function (e) {
    if (!sheetFrom || !ok()) return;
    var btn = e.target.closest && e.target.closest('#itemSheet [data-is-close]');
    if (!btn) return;
    var sheet = document.getElementById('itemSheet');
    if (!sheet || !sheet.classList.contains('open')) { sheetFrom = null; return; }
    var c = sheetFrom, media = sheet.querySelector('.is-media');
    if (!media || !document.body.contains(c.card)) { sheetFrom = null; return; }  // list re-rendered → plain close
    sheetFrom = null;
    e.stopImmediatePropagation();
    radii(rad(media), rad(c.card));
    setName(media, c.id);
    var t = vt(function () {
      clearName(media);
      document.documentElement.classList.add('vt-sheet');
      if (typeof window.closeItemSheet === 'function') window.closeItemSheet();
      var im = c.card.querySelector('.prod-img'); setName(im, c.id);
      c.card.scrollIntoView({ block: 'nearest' });
    });
    t.finished.finally(function () { clearName(c.card.querySelector('.prod-img')); document.documentElement.classList.remove('vt-sheet'); });
  }, true);

  /* ── CATEGORIES: home card photo → category banner (and back). Names go on the image WRAPPERS
     (the banner <img> fades in only after it loads, the wrapper is always there). ── */
  var curCat = null, redispatch = false;

  document.addEventListener('click', function (e) {
    if (redispatch || !ok()) return;
    var card = e.target.closest && e.target.closest('.cat-card[data-hero-id]');
    if (!card) return;
    var wrap = card.querySelector('.cat-img-wrap'), id = card.dataset.heroId;
    if (!wrap || !id) return;
    e.stopImmediatePropagation();
    var inner = document.getElementById('view-inner'), banner = inner && inner.querySelector('.inner-banner-wrap');
    radii(rad(card), rad(banner));
    setName(wrap, id);
    var dest = null;
    var t = vt(function () {
      clearName(wrap);
      redispatch = true;                                 // let kiosk-app's own grid handler run
      try { card.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); } finally { redispatch = false; }
      var b = inner && inner.classList.contains('active') && inner.querySelector('.inner-banner-wrap');
      if (b && b.offsetParent) { dest = b; setName(b, id); curCat = { id: id, card: card }; }  // gallery/offers modes hide the banner → plain fade
    });
    t.finished.finally(function () { clearName(dest); clearName(wrap); });
  }, true);

  document.addEventListener('click', function (e) {
    if (redispatch || !curCat || !ok() || typeof window.goHome !== 'function') return;
    var btn = e.target.closest && e.target.closest('[data-act="goHome"]');
    var inner = document.getElementById('view-inner');
    if (!btn || !inner || !inner.classList.contains('active')) return;
    var c = curCat, banner = inner.querySelector('.inner-banner-wrap'); curCat = null;
    if (!banner || !banner.offsetParent || !document.body.contains(c.card)) return;
    e.stopImmediatePropagation();
    radii(rad(banner), rad(c.card));
    setName(banner, c.id);
    var t = vt(function () {
      clearName(banner);
      window.goHome();
      var w = c.card.querySelector('.cat-img-wrap'); setName(w, c.id);
      c.card.scrollIntoView({ block: 'nearest' });
    });
    t.finished.finally(function () { clearName(banner); clearName(c.card.querySelector('.cat-img-wrap')); });
  }, true);
})();
;

;
/* ═══ admin-nav-toggle.js ═══ */
/* Collapsible sidebar: ≥1024px open by default (choice remembered); 651–1023px collapsed, opens as overlay; phones use the dock. */
(function () {
  'use strict';
  var KEY = 'anwarNavCollapsed2', big = window.matchMedia('(min-width:1024px)'), phone = window.matchMedia('(max-width:650px)');
  function init() {
    var root = document.getElementById('appRoot'), ov = document.getElementById('adminOverlay');
    var side = root && root.querySelector(':scope > .sidebar');
    if (!side || side.querySelector('.nav-toggle')) return;
    var back = document.createElement('div'); back.className = 'nav-backdrop'; ov.appendChild(back);
    var b = document.createElement('button'); b.type = 'button'; b.className = 'nav-toggle';
    b.innerHTML = '<span class="nt-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 17l5-5-5-5M13 17l5-5-5-5"/></svg></span><span class="nt-label">إخفاء</span>';
    side.appendChild(b);
    function saved() { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } }
    function set(c, save) {
      root.classList.toggle('nav-collapsed', c);
      b.setAttribute('aria-expanded', String(!c)); b.title = c ? 'إظهار القائمة' : 'إخفاء القائمة';
      back.classList.toggle('show', false);   /* الشريط بقى جوّه الشبكة مش فوق المحتوى، فمش محتاجين تعتيم */
      if (save) { try { localStorage.setItem(KEY, c ? '1' : '0'); } catch (e) {} }
    }
    /* القائمة بتفضل مفتوحة والاسم جنب الأيقونة على كل مقاس فيه مساحة (تابلت وديسكتوب)،
       والقرار اللي بيتاخد بالزرار هو اللي بيتحفظ. الموبايل شريط علوي ومش بيتأثر. */
    function auto() { set(saved(), false); }
    b.addEventListener('click', function () { set(!root.classList.contains('nav-collapsed'), true); });
    back.addEventListener('click', function () { set(false, true); });
    big.addEventListener('change', auto); phone.addEventListener('change', auto);
    auto();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

;
/* ═══ scroll-fx.js ═══ */
/* scroll-fx.js — one global scroll fade/reveal + hide-on-scroll sub-header for the public kiosk.
   Loaded once from index.html (classic script, CSP-safe: no inline code, no dependencies).

   • Elements fade a little and drift up ~10px as they LEAVE the top of the screen, and come back when you scroll
     up. It is driven by each element's position (not a one-off trigger), so it is continuous and fully reversible.
   • Uses `filter:opacity()` + the individual `translate` property on purpose: the cards already run a CSS `cardIn`
     animation (fill-mode: both) and the hero content has an inline `transform`, which would override or fight
     opacity/transform. These two properties are untouched by them, and are GPU-composited (no layout, no shifts).
   • Opt in/out per element:  data-fx / data-fx-ignore.   Add new selectors to TARGETS.  */
(function () {
  'use strict';
  if (window.__scrollFx) return; window.__scrollFx = true;

  var root = document.documentElement;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reduce.matches) return;                     // content stays fully visible, nothing is hidden

  var TARGETS = '#page-menu .menu-hero-content, #page-menu .cat-card, #page-menu .hg-card, #page-menu .prod-card, #page-menu .gallery-item,' +
                '#page-menu .inner-banner-wrap, #page-menu .section-gallery-intro, #page-menu .hero-slide-caption, #page-menu [data-fx]';
  var NEVER   = '#view-product, #adminOverlay, #kioskStartOverlay, .kiosk-top-bar, .inner-header, .section-tabs-bar,' +
                '.gallery-back-btn, .gallery-view-label, .scroll-more-indicator, .site-header, .site-page, .pg-hero, .home-search, .nav-drawer, .nav-backdrop, .back-to-top, .hs-arrow, .hs-dots, form, dialog, [role="dialog"],' +
                '[role="menu"], [aria-modal="true"], [data-fx-ignore]';
  var MIN_OPACITY = 0.2;                           // never fully invisible

  var st = document.createElement('style');
  st.textContent =
    '[data-fx-on]{filter:opacity(var(--fx-o,1));translate:0 var(--fx-y,0px)}' +
    '.inner-header,.section-tabs-bar{transition:transform .35s cubic-bezier(.22,.61,.36,1)}' +
    '.fx-hdr-hidden #view-inner.active .inner-header{transform:translateY(-100%)}' +
    '.fx-hdr-hidden #view-inner.active .section-tabs-bar{transform:translateY(calc(var(--fx-hh,66px) * -1))}';
  document.head.appendChild(st);

  var tracked = new Set(), seen = new WeakSet(), ticking = false;
  function clear(el) { el.style.removeProperty('--fx-o'); el.style.removeProperty('--fx-y'); }

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) tracked.add(e.target);
      else {
        tracked.delete(e.target);
        if (e.boundingClientRect.top < 0 && e.boundingClientRect.height) {   // scrolled off the top → stay faded
          e.target.style.setProperty('--fx-o', MIN_OPACITY); e.target.style.setProperty('--fx-y', '-12px');
        } else clear(e.target);
      }
    });
    schedule();
  }, { rootMargin: '15% 0px 15% 0px' });

  function add(el) {
    if (seen.has(el) || el.closest(NEVER)) return;
    var pos = getComputedStyle(el).position;
    if (pos === 'fixed' || pos === 'sticky') return;
    seen.add(el); el.setAttribute('data-fx-on', ''); io.observe(el);
  }
  function scan(node) {
    if (node.nodeType !== 1) return;
    if (node.matches(TARGETS)) add(node);
    node.querySelectorAll(TARGETS).forEach(add);
  }

  function ease(t) { return 1 - Math.pow(1 - t, 3); }
  /* MAIN PAGE (#view-home): the effect starts with the very first pixel of scrolling.
       – hero content: progress follows the scroll distance over ~80% of the hero's height;
       – cards: a wider fade zone (42% of the screen), eased in by the first ~50px so nothing is faded at rest.
     Sections (#view-inner / gallery) keep the original behaviour. */
  function frame() {
    ticking = false;
    var pd = root.classList.contains('pd-open');          // product page has its own scroll-linked header
    var vh = innerHeight, sy = Math.max(0, scrollY), shift = innerWidth < 640 ? 8 : 12;
    tracked.forEach(function (el) {
      if (pd || el.matches(':hover, :focus-within')) { clear(el); return; }   // never fade what is being touched/read
      var p, home = !!el.closest('#view-home');
      if (home && (el.classList.contains('menu-hero-content') || el.classList.contains('hero-slide-caption'))) {
        var hero = el.closest('.menu-hero');
        p = Math.min(1, sy / Math.max(120, (hero ? hero.offsetHeight : 300) * 0.8));
      } else {
        var zone = vh * (home ? 0.42 : 0.3);
        p = Math.min(1, Math.max(0, (zone - el.getBoundingClientRect().bottom) / zone));
        if (home) p *= Math.min(1, sy / 50);
      }
      p = ease(p);
      if (p) { el.style.setProperty('--fx-o', (1 - p * (1 - MIN_OPACITY)).toFixed(3)); el.style.setProperty('--fx-y', (-p * shift).toFixed(1) + 'px'); }
      else clear(el);
    });
    header(pd);
  }

  /* Sub-header (.inner-header): hides on scroll down, returns on scroll up; hysteresis avoids touch flicker.
     The sticky .section-tabs-bar below it slides up with it so there is no gap. */
  function focusVisibleIn(h) { var f = document.activeElement; return !!(f && h.contains(f) && f.matches && f.matches(':focus-visible')); }
  var lastY = scrollY, acc = 0;
  function header(pd) {
    var y = Math.max(0, scrollY), dy = y - lastY; lastY = y;
    acc = (dy && Math.sign(dy) === Math.sign(acc)) ? acc + dy : dy;
    var h = (function () { var s = document.querySelector('#page-menu > .site-header'); return s && s.offsetParent !== null ? s : null; })() || document.querySelector('#view-inner.active .inner-header');
    if (!h || pd) { root.classList.remove('fx-hdr-hidden'); return; }
    root.style.setProperty('--fx-hh', h.offsetHeight + 'px');
    if (y < 80 || focusVisibleIn(h)) root.classList.remove('fx-hdr-hidden');
    else if (acc > 28) root.classList.add('fx-hdr-hidden');
    else if (acc < -14) root.classList.remove('fx-hdr-hidden');
  }

  function schedule() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule, { passive: true });

  // Cards/products/gallery are rendered by kiosk-app.js after Firestore loads, and views switch without page loads.
  var mo = new MutationObserver(function (muts) { muts.forEach(function (m) { m.addedNodes.forEach(scan); }); schedule(); });
  var host = document.getElementById('page-menu') || document.body;
  mo.observe(host, { childList: true, subtree: true });
  scan(host);

  reduce.addEventListener && reduce.addEventListener('change', function () {
    if (!reduce.matches) return;
    io.disconnect(); mo.disconnect(); removeEventListener('scroll', schedule); removeEventListener('resize', schedule);
    tracked.forEach(clear); root.classList.remove('fx-hdr-hidden');
  });
})();

/* ═══ card-tap-motion.js ═══ */
/* ميل بسيط + لمعة على كارت الصنف/القسم أول ما الإصبع يلمسه. لمس مش hover.
   مش بيمنع الفتح: مفيش preventDefault، والكليك بيكمل عادي بعده. بيتقفل لو الجهاز طالب تقليل الحركة. */
(function () {
  'use strict';
  var reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var MAX = 7, cur = null;
  function release(card) {
    if (!card) return;
    card.style.transition = 'transform .34s cubic-bezier(.2,.8,.25,1)';
    card.style.transform = '';
    card.style.zIndex = '';
    setTimeout(function () { card.classList.remove('tilting'); }, 200);
  }
  function down(e) {
    if (reduce.matches) return;
    var t = e.target;
    var card = t.closest && t.closest('.prod-card, .hg-card');
    if (!card || (t.closest && t.closest('button,a,input,[data-no-nav]'))) return;
    if (cur && cur !== card) release(cur);
    var r = card.getBoundingClientRect();
    if (!r.width || !r.height) return;
    var p = e.touches && e.touches[0] ? e.touches[0] : e;
    var dx = (p.clientX - r.left) / r.width - .5;
    var dy = (p.clientY - r.top) / r.height - .5;
    card.style.transition = 'transform .12s ease-out';
    card.style.transform = 'perspective(700px) rotateX(' + (-dy * MAX * 2).toFixed(2) + 'deg) rotateY(' + (dx * MAX * 2).toFixed(2) + 'deg) scale(1.03)';
    card.style.zIndex = '3';
    card.classList.add('tilting');
    cur = card;
  }
  function up() { var c = cur; cur = null; release(c); }
  document.addEventListener('touchstart', down, { passive: true });
  document.addEventListener('touchend', up, { passive: true });
  document.addEventListener('touchcancel', up, { passive: true });
  document.addEventListener('scroll', up, { passive: true, capture: true });
})();

/* ═══ card-flip.js ═══ */
/* مسحة عند لمس كارت الصنف: كارت أخضر بالاسم والسعر يعدي على الصورة ويرجع.
   الكارت بيتعمل أول لمسة بس (مش مع كل كارت في الصفحة) عشان الشاشة متتققلش وهي شغالة بالساعات.
   لمس مش hover، وبيتقفل مع تقليل الحركة، ومش بيمنع الفتح. */
(function () {
  'use strict';
  var reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var timers = new WeakMap();
  function ensureFlipCard(card) {
    var wrap = card.querySelector('.prod-img-wrap');
    if (!wrap) return null;
    var box = wrap.querySelector('.prod-flip-card');
    if (!box) {
      var nameEl = card.querySelector('.prod-name');
      var priceEl = card.querySelector('.prod-price');
      box = document.createElement('div');
      box.className = 'prod-flip-card';
      box.setAttribute('aria-hidden', 'true');
      box.innerHTML = '<div class="fc-name"></div><div class="fc-price"></div>';
      box.querySelector('.fc-name').textContent = nameEl ? nameEl.textContent.trim() : '';
      var priceText = priceEl ? priceEl.textContent.replace(/AED/g, '').trim() : '';
      if (priceText && priceText !== '—') box.querySelector('.fc-price').textContent = priceText + ' AED';
      else box.querySelector('.fc-price').remove();   // صنف من غير سعر في البيانات → مفيش سطر سعر فاضي
      wrap.appendChild(box);
    }
    return box;
  }
  document.addEventListener('touchstart', function (e) {
    if (reduce.matches) return;
    var t = e.target;
    var card = t.closest && t.closest('.prod-card');
    if (!card || (t.closest && t.closest('button,a,input,[data-no-nav]'))) return;
    if (!ensureFlipCard(card)) return;
    card.classList.remove('flipping');
    void card.offsetWidth;
    card.classList.add('flipping');
    clearTimeout(timers.get(card));
    timers.set(card, setTimeout(function () { card.classList.remove('flipping'); }, 700));
  }, { passive: true });
})();

/* ═══ magic-card.js ═══ */
/* بقعة نور بتتبع الإصبع على كارت القسم + حدود مضيئة. لمس بس، وبتقفل مع تقليل الحركة. */
(function () {
  'use strict';
  var reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var timers = new WeakMap();
  function paint(card, x, y) {
    var r = card.getBoundingClientRect();
    if (!r.width || !r.height) return;
    card.style.setProperty('--mx', Math.round(((x - r.left) / r.width) * 100) + '%');
    card.style.setProperty('--my', Math.round(((y - r.top) / r.height) * 100) + '%');
  }
  function start(e) {
    if (reduce.matches) return;
    var t = e.target;
    var card = t.closest && t.closest('.hg-card');
    if (!card) return;
    var p = e.touches && e.touches[0] ? e.touches[0] : e;
    paint(card, p.clientX, p.clientY);
    card.classList.add('magic-on');
    clearTimeout(timers.get(card));
    timers.set(card, setTimeout(function () { card.classList.remove('magic-on'); }, 600));
  }
  function move(e) {
    if (reduce.matches || !e.touches || !e.touches[0]) return;
    var card = e.target.closest && e.target.closest('.hg-card');
    if (card) paint(card, e.touches[0].clientX, e.touches[0].clientY);
  }
  document.addEventListener('touchstart', start, { passive: true });
  document.addEventListener('touchmove', move, { passive: true });
})();

/* ═══ accordion-gallery.js ═══ */
/* شريط المعرض: لمسة على صورة توسّعها، ولمسة تانية عليها تفتحها بالحجم الكامل (نفس سلوك المعرض القديم). */
(function () {
  'use strict';
  function armGallery() {
    var g = document.getElementById('galleryView');
    if (!g || !g.querySelector('.gallery-item')) return;
    var inner = document.getElementById('view-inner');
    // معرض الصور العادي (زي حلويات غربية) بيرجع شبكة زي الأول. الأكورديون للعروض بس.
    if (!inner || !inner.classList.contains('offers-mode')) { g.classList.remove('acc-on'); return; }
    g.classList.add('acc-on');
    if (!g.querySelector('.gallery-item.acc-open')) {
      var first = g.querySelector('.gallery-item');
      if (first) first.classList.add('acc-open');
    }
  }
  document.addEventListener('click', function (e) {
    var g = document.getElementById('galleryView');
    if (!g || !g.classList.contains('acc-on')) return;
    var item = e.target.closest && e.target.closest('.gallery-item');
    if (!item || !g.contains(item)) return;
    if (item.classList.contains('acc-open')) return;         // مفتوحة → سيب المعرض يفتحها بالحجم الكامل
    e.stopImmediatePropagation();
    e.preventDefault();
    g.querySelectorAll('.gallery-item.acc-open').forEach(function (el) { el.classList.remove('acc-open'); });
    item.classList.add('acc-open');
    item.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, true);
  var obs = new MutationObserver(function () { armGallery(); });
  document.addEventListener('DOMContentLoaded', function () {
    var inner = document.getElementById('view-inner');
    if (inner) obs.observe(inner, { childList: true, subtree: true });
    armGallery();
  });
  window.addEventListener('load', armGallery);
})();

/* ═══ holo-card.js ═══ */
/* فويل لماع بيتحرك مع الإصبع على كارت الصنف. لمس بس، وبيتقفل مع تقليل الحركة. */
(function () {
  'use strict';
  var reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var timers = new WeakMap();
  function paint(card, x, y) {
    var r = card.getBoundingClientRect();
    if (!r.width || !r.height) return;
    var px = ((x - r.left) / r.width) * 100, py = ((y - r.top) / r.height) * 100;
    card.style.setProperty('--holo-x', px.toFixed(1) + '%');
    card.style.setProperty('--holo-y', py.toFixed(1) + '%');
    card.style.setProperty('--holo-a', (60 + px * 1.2).toFixed(0));
  }
  document.addEventListener('touchstart', function (e) {
    if (reduce.matches) return;
    var card = e.target.closest && e.target.closest('.prod-card');
    if (!card) return;
    var p = e.touches && e.touches[0] ? e.touches[0] : e;
    paint(card, p.clientX, p.clientY);
    card.classList.add('holo-on');
    clearTimeout(timers.get(card));
    timers.set(card, setTimeout(function () { card.classList.remove('holo-on'); }, 700));
  }, { passive: true });
  document.addEventListener('touchmove', function (e) {
    if (reduce.matches || !e.touches || !e.touches[0]) return;
    var card = e.target.closest && e.target.closest('.prod-card');
    if (card) paint(card, e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: true });
})();

/* ═══ kinetic-title.js — تقسيم العنوان لكلمات (مش حروف، عشان تشكيل العربي يفضل سليم) ═══ */
(function () {
  'use strict';
  var reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  function build(el, text) {
    var words = text.split(/\s+/).filter(Boolean);
    if (!words.length) return false;
    el.textContent = '';
    words.forEach(function (w, i) {
      var outer = document.createElement('span');
      outer.className = 'kt-w';
      outer.style.setProperty('--i', i);
      var inner = document.createElement('span');
      inner.className = 'kt-i';
      inner.textContent = w;
      outer.appendChild(inner);
      el.appendChild(outer);
      if (i < words.length - 1) el.appendChild(document.createTextNode(' '));
    });
    el.classList.add('kt');
    el.classList.remove('kt-on');
    // الكلمات بتستنى تحت القناع لحد ما انتقال الصفحة يخلص، بعدها تطلع
    clearTimeout(el.__ktTimer);
    el.__ktTimer = setTimeout(function () {
      el.style.opacity = '';
      el.classList.add('kt-on');
      var single = words.length === 1 ? el.querySelector('.kt-i') : null;
      if (single) {                                     // كلمة واحدة: لمعة دهبي بتعدي على حروفها
        single.classList.remove('kt-sheen', 'kt-go');
        single.classList.add('kt-sheen');
        void single.offsetWidth;
        single.classList.add('kt-go');
      }
    }, 430);
    return true;
  }
  function barFor(el) {
    var bar = el.nextElementSibling;
    if (bar && bar.classList.contains('kt-bar')) return bar;
    bar = document.createElement('span');
    bar.className = 'kt-bar';
    bar.setAttribute('aria-hidden', 'true');
    el.parentNode.insertBefore(bar, el.nextSibling);
    return bar;
  }
  function sync(el) {
    if (!el) return;
    var text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text) return;
    if (el.dataset.ktSrc === text && el.querySelector('.kt-w')) return;   // نفس النص والسبانز موجودة
    el.dataset.ktSrc = text;
    if (reduce.matches) { el.classList.remove('kt'); return; }
    el.style.opacity = '0';                              // مستخبي لحد ما انتقال الصفحة يخلص
    if (!build(el, text)) { el.style.opacity = ''; return; }
    var bar = barFor(el);
    bar.classList.remove('kt-bar-on');
    void bar.offsetWidth;
    bar.classList.add('kt-bar-on');
  }
  function scan() {
    sync(document.getElementById('inner-title'));
    sync(document.querySelector('.menu-hero-name'));
    var heads = document.querySelectorAll('.section-block-title');   // العناوين الكبيرة جوه صفحة القسم
    for (var i = 0; i < heads.length; i++) sync(heads[i]);
  }
  var pend = 0;
  var obs = new MutationObserver(function () {
    if (pend) return;
    pend = requestAnimationFrame(function () { pend = 0; scan(); });
  });
  document.addEventListener('DOMContentLoaded', function () {
    scan();
    obs.observe(document.body, { childList: true, characterData: true, subtree: true });   // العنصر بيتغير كليًا لما القسم يتفتح
  });
  window.addEventListener('load', scan);
})();

/* ═══ scroll-parallax.js — الصور بتتحرك بعمق مربوط بالسكرول (مش بمؤقت): البطاقة اللي في النص ثابتة، اللي داخلة بتكبر شوية ═══ */
(function () {
  'use strict';
  var reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  if (reduce.matches) return;
  var SEL = '.hg-card .hg-img, #view-inner .prod-card .prod-img, .gallery-view .gallery-item img, #view-inner .inner-banner';
  var items = [], raf = 0, vh = window.innerHeight;
  var io = ('IntersectionObserver' in window) ? new IntersectionObserver(function (es) {
    es.forEach(function (en) { en.target.__pxIn = en.isIntersecting; });
    schedule();
  }, { rootMargin: '25% 0px 25% 0px' }) : null;
  function collect() {
    var list = document.querySelectorAll(SEL);
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (el.__pxSeen) continue;
      el.__pxSeen = true;
      items.push(el);
      if (io) io.observe(el);
      else el.__pxIn = true;
    }
    schedule();
  }
  function schedule() { if (raf) return; raf = requestAnimationFrame(paint); }
  function paint() {
    raf = 0;
    vh = window.innerHeight;
    for (var i = 0; i < items.length; i++) {
      var el = items[i];
      if (el.__pxIn === false) continue;
      var r = el.getBoundingClientRect();
      if (r.bottom < -120 || r.top > vh + 120) continue;
      var banner = el.classList.contains('inner-banner');
      var p = 1 - (r.top + r.height / 2) / (vh + r.height);
      p = p < 0 ? 0 : p > 1 ? 1 : p;
      var s = banner ? (1.10 - 0.10 * p) : (1.09 - 0.05 * p);
      var y = (0.5 - p) * (banner ? 10 : 5);
      el.style.transform = 'scale(' + s.toFixed(3) + ') translateY(' + y.toFixed(1) + 'px)';
    }
  }
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  var pending = 0;
  function collectSoon() { if (pending) return; pending = requestAnimationFrame(function () { pending = 0; collect(); }); }
  document.addEventListener('DOMContentLoaded', function () {
    collect();
    new MutationObserver(collectSoon).observe(document.body, { childList: true, subtree: true });
  });
  window.addEventListener('load', collect);
})();

/* ═══ scroll-3d.js — ميل 3D مربوط بالسكرول على صندوق صورة الكارت (مش الكارت نفسه، عشان مايتعارضش مع دخول الكارت) ═══ */
(function () {
  'use strict';
  var reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  if (reduce.matches) return;
  var SEL = '.hg-card .hg-media, #view-inner .prod-card .prod-img-wrap';
  var items = [], raf = 0, vh = window.innerHeight;
  var io = ('IntersectionObserver' in window) ? new IntersectionObserver(function (es) {
    es.forEach(function (en) { en.target.__t3In = en.isIntersecting; });
    schedule();
  }, { rootMargin: '30% 0px 30% 0px' }) : null;
  function collect() {
    var list = document.querySelectorAll(SEL);
    for (var i = 0; i < list.length; i++) {
      if (list[i].__t3Seen) continue;
      list[i].__t3Seen = true;
      items.push(list[i]);
      if (io) io.observe(list[i]); else list[i].__t3In = true;
    }
    schedule();
  }
  function schedule() { if (raf) return; raf = requestAnimationFrame(paint); }
  function paint() {
    raf = 0; vh = window.innerHeight;
    for (var i = 0; i < items.length; i++) {
      var el = items[i];
      if (el.__t3In === false) continue;
      var r = el.getBoundingClientRect();
      if (r.bottom < -140 || r.top > vh + 140) continue;
      var p = 1 - (r.top + r.height * 0.5) / (vh + r.height);      // 0 = لسه داخلة، 1 = طلعت فوق
      p = p < 0 ? 0 : p > 1 ? 1 : p;
      var deg = (0.5 - p) * 26;                                     // تدخل مايلة 13° وتبقى مسطحة في النص
      el.style.transform = 'rotateX(' + deg.toFixed(2) + 'deg)';
    }
  }
  var pend = 0;
  function soon() { if (pend) return; pend = requestAnimationFrame(function () { pend = 0; collect(); }); }
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  document.addEventListener('DOMContentLoaded', function () {
    collect();
    new MutationObserver(soon).observe(document.body, { childList: true, subtree: true });
  });
  window.addEventListener('load', collect);
})();

/* ═══ ks-shader.js — شيدر WebGL: غبار دهبي عايم على شاشة البداية (نقط متحركة في الـ vertex shader، 30 إطار/ث) ═══ */
(function () {
  'use strict';
  var overlay = document.getElementById('kioskStartOverlay');
  if (!overlay) return;
  var reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var canvas = document.createElement('canvas');
  canvas.className = 'ks-shader';
  canvas.setAttribute('aria-hidden', 'true');
  var gl = null;
  try {
    gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', premultipliedAlpha: true });
  } catch (e) { gl = null; }
  if (!gl) return;                                   // مفيش WebGL → الشاشة تفضل زي ما هي
  overlay.appendChild(canvas);                       // فوق الحجاب وتحت المحتوى

  var VS = [
    'attribute vec2 a_seed; attribute float a_r;',
    'uniform vec2 u_res; uniform float u_t;',
    'varying float v_a; varying float v_r;',
    'void main(){',
    '  float t = u_t * 0.035;',
    '  float y = fract(a_seed.y - t * (0.35 + 0.65 * a_r));',
    '  float x = a_seed.x + 0.014 * sin(u_t * 0.55 + a_r * 6.2831);',
    '  gl_Position = vec4(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);',
    '  gl_PointSize = (1.1 + 2.3 * a_r) * (u_res.y / 420.0) * 2.0;',
    '  v_a = (0.30 + 0.70 * a_r) * smoothstep(0.0, 0.10, y) * smoothstep(1.0, 0.86, y);',
    '  v_r = a_r;',
    '}'
  ].join('\n');
  var FS = [
    'precision mediump float;',
    'varying float v_a; varying float v_r;',
    'void main(){',
    '  float d = length(gl_PointCoord - vec2(0.5));',
    '  float a = smoothstep(0.5, 0.05, d) * v_a * 0.62;',
    '  vec3 col = mix(vec3(0.86, 0.68, 0.22), vec3(1.0, 0.96, 0.86), v_r);',
    '  gl_FragColor = vec4(col * a, a);',
    '}'
  ].join('\n');

  function sh(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  }
  var vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS);
  if (!vs || !fs) { canvas.remove(); return; }
  var prog = gl.createProgram();
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { canvas.remove(); return; }
  gl.useProgram(prog);

  var N = 150, seeds = new Float32Array(N * 2), rnd = new Float32Array(N);
  for (var i = 0; i < N; i++) {
    seeds[i * 2] = Math.random();
    seeds[i * 2 + 1] = Math.random();
    rnd[i] = Math.random();
  }
  var bSeed = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, bSeed);
  gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
  var lSeed = gl.getAttribLocation(prog, 'a_seed');
  gl.enableVertexAttribArray(lSeed);
  gl.vertexAttribPointer(lSeed, 2, gl.FLOAT, false, 0, 0);
  var bR = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, bR);
  gl.bufferData(gl.ARRAY_BUFFER, rnd, gl.STATIC_DRAW);
  var lR = gl.getAttribLocation(prog, 'a_r');
  gl.enableVertexAttribArray(lR);
  gl.vertexAttribPointer(lR, 1, gl.FLOAT, false, 0, 0);

  var uRes = gl.getUniformLocation(prog, 'u_res'), uT = gl.getUniformLocation(prog, 'u_t');
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  var raf = 0, last = 0, t0 = 0;
  function size() {
    var cw = overlay.clientWidth || window.innerWidth;
    var ch = overlay.clientHeight || window.innerHeight;
    canvas.width = Math.max(2, Math.round(cw * 0.5));
    canvas.height = Math.max(2, Math.round(ch * 0.5));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uRes, canvas.width, canvas.height);
  }
  function draw(t) {
    gl.uniform1f(uT, t);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, N);
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (now - last < 33) return;                     // 30 إطار/ث
    last = now;
    if (!t0) t0 = now;
    draw((now - t0) / 1000);
  }
  function run() {
    if (raf || document.hidden || overlay.classList.contains('hidden')) return;
    last = 0;
    raf = requestAnimationFrame(frame);
  }
  function stop() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }
  size();
  if (reduce.matches) {
    draw(12.0);                                      // إطار واحد ثابت، مفيش حركة
  } else {
    run();
    new MutationObserver(function () {
      if (overlay.classList.contains('hidden')) stop(); else run();
    }).observe(overlay, { attributes: true, attributeFilter: ['class'] });
    document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else run(); });
    window.addEventListener('resize', function () { size(); draw(reduce.matches ? 12.0 : (performance.now() - t0) / 1000); });
  }
})();
