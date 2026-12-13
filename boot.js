/* boot.js — runs synchronously (classic script) BEFORE the ES modules.
   Everything that used to be inline JS / inline onclick="" attributes lives here,
   so the Content-Security-Policy can forbid inline scripts entirely. */
(function () {
  'use strict';

  /* Clickjacking fallback (meta-CSP cannot carry frame-ancestors; the real fix is the
     X-Frame-Options / frame-ancestors response header in _headers / firebase.json). */
  try {
    if (window.top !== window.self) { document.documentElement.style.display = 'none'; window.top.location = window.self.location; }
  } catch (e) { document.documentElement.style.display = 'none'; }

  /* Self-healing updates: a device must never keep an old stylesheet next to new HTML.
     - the browser is told to ignore its HTTP cache for sw.js itself (updateViaCache: 'none'),
       otherwise GitHub Pages' 10-minute max-age on sw.js can pin the old worker on a device;
     - every load asks for an update, and a worker that is already waiting is told to take over;
     - when a new worker takes control of a page that was already controlled, the page reloads
       ONCE so the device gets the new HTML + CSS without anyone tapping refresh. */
  if ('serviceWorker' in navigator) {
    var swReloading = false;
    var hadController = !!navigator.serviceWorker.controller;   // false on a first install: nothing to heal
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (swReloading || !hadController) return;                 // only an UPDATE reloads the page
      swReloading = true;
      try {
        var last = Number(sessionStorage.getItem('swReloadAt') || 0);
        if (Date.now() - last < 20000) return;   // never loop: one self-reload per 20s at most
        sessionStorage.setItem('swReloadAt', String(Date.now()));
      } catch (e) {}
      location.reload();
    });
    navigator.serviceWorker.register('./service-worker.js', { scope: './', updateViaCache: 'none' })
      .then(function (reg) {
        if (reg.waiting && navigator.serviceWorker.controller) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        var check = function () { reg.update().catch(function () {}); };
        if (document.readyState === 'complete') check();
        else window.addEventListener('load', check);
        // coming back to the tab (kiosk/tablet left open for hours) is a good moment to look again
        document.addEventListener('visibilitychange', function () { if (!document.hidden) check(); });
      })
      .catch(function () {});
  }

  /* لو التطبيق نفسه ما اشتغلش (سكربت المنيو ما وصلش أو الـmodule اتكسر)،
     الشاشة ما تفضلش فاضية: الهيكل العظمي اللي في HTML بيفضل ظاهر، وبعد ٨ ثواني
     بنحوّله لحالة هادية «تعذر تحميل المنيو — اضغط للمحاولة». (١٣ ديسمبر) */
  (function menuFallbackWatch() {
    var EN = function () { try { return document.documentElement.lang === 'en'; } catch (e) { return false; } };
    function paint() {
      var g = document.getElementById('homeGrid');
      /* لو اللينك جاي على صفحة، الرئيسية مخفية بالكود من أول فريم — لازم نشيل العلامة
         وإلا حالة «تعذر تحميل المنيو» تترسم في صفحة مخفية ومحدش يشوفها */
      var de = document.documentElement;
      if (de.classList.contains('hash-page')) {
        var target = de.getAttribute('data-hash-page');
        de.classList.remove('hash-page');
        if (target) de.classList.remove('hash-' + target);
        de.removeAttribute('data-hash-page');
      }
      if (!g || g.querySelector('.hg-retry')) return;
      if (g.querySelector('.hg-card, .cat-card')) return;       // المنيو وصل خلاص
      /* شاشة البداية بتتشال كمان، وإلا الحالة الهادية تبقى مستخبية تحتها ومحدش يقدر يلمسها */
      var ov = document.getElementById('kioskStartOverlay');
      if (ov) ov.classList.add('hidden');
      var pm = document.getElementById('page-menu');
      if (pm) pm.removeAttribute('inert');
      g.innerHTML = '<div class="hg-retry"><p>' + (EN() ? 'The menu could not load.' : 'تعذر تحميل المنيو.')
        + '</p><button type="button" class="hg-retry-btn">' + (EN() ? 'Tap to retry' : 'اضغط للمحاولة')
        + '</button></div>';
      try { g.scrollIntoView({ block: 'center' }); } catch (e) {}
      var b = g.querySelector('.hg-retry-btn');
      if (b) b.addEventListener('click', function () { location.reload(); });
    }
    /* ٨ ثواني: التطبيق نفسه ما اشتغلش خالص (سكربت المنيو ما وصلش أو الموديول اتكسر). */
    setTimeout(function () {
      if (typeof window.startKiosk === 'function') return;      // التطبيق شغال، مش حالتنا
      paint();
    }, 8000);
    /* ١٤ ثانية: التطبيق شغال بس بيانات المنيو لسه ما وصلتش — بما فيها الطلب اللي بيعلّق
       من غير ما يرفض، فحلقة المحاولات جوه التطبيق ما بتوصلش لحالة الفشل. (١٤ ديسمبر) */
    setTimeout(function () {
      if (typeof window.startKiosk !== 'function') return;      // الحالة الأولى اتعاملت فوق
      paint();
    }, 14000);
  })();

  window.KIOSK_VIEWPORT = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no';
  window.openAdminOverlay = function () {
    document.getElementById('adminOverlay').classList.add('show');
    document.querySelector('meta[name="viewport"]').setAttribute('content', window.KIOSK_VIEWPORT);
  };

  /* Hero image preload: the real URL only arrives after the Firestore round-trip, so remember it from the last visit
     and start downloading it immediately. No remembered URL → remove the empty preload (it only caused a console warning). */
  try {
    var u = localStorage.getItem('anwarHeroUrl') || '';
    /* Only preload images we can actually keep small (Cloudinary serves f_auto/q_auto/w_).
       A raw upload can be a multi-MB PNG; preloading that at high priority starves the
       whole page on a slow connection, and the slider's own <img> will still fetch it. */
    /* الهيرو الجديد (الحالات الأربع) صوره من الريبو ومش محتاج البريلود ده،
       وكان بينزّل صورة كلاوديناري كبيرة كل زيارة من غير ما تتعرض. */
    var codedHero = document.querySelector('#menuHero .hero-state');
    if (!codedHero && /^https:\/\//.test(u) && /res\.cloudinary\.com/.test(u)) {
      var pre = document.createElement('link');
      pre.rel = 'preload'; pre.as = 'image'; pre.href = u; pre.id = 'heroPreload';
      pre.setAttribute('fetchpriority', 'high');
      document.head.appendChild(pre);
    }
  } catch (e) {}

  /* Non-blocking Google Fonts: used to be <link media="print" onload="this.media='all'"> */
  var fonts = document.getElementById('fontsStylesheet');
  if (fonts) fonts.media = 'all';

  /* Delegated click actions replacing inline onclick="". Strict allow-list: an attribute
     can never make this call an arbitrary function. */
  var ALLOWED = ['startKiosk', 'goHome', 'closeImageMenu', 'navImageMenu', 'closeProduct', 'toggleProductFav'];
  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    if (!el) return;
    var name = el.getAttribute('data-act');
    if (ALLOWED.indexOf(name) === -1) return;
    var fn = window[name];
    if (typeof fn !== 'function') return;
    var raw = el.getAttribute('data-arg');
    try { raw === null ? fn() : fn(Number(raw)); } catch (err) { console.error(err); }
  });
})();

/* ── on-screen error reporter (for phones, where there is no console) ──
   Shows the first script error / failed file at the bottom of the page. Tap it to dismiss. */
(function () {
  var shown = false;
  // Visitors must never see a raw error box. Turn it on only with ?debug=1 in the address (or localStorage anwarDebug=1).
  var debug = false;
  try { debug = /[?&]debug=1(&|$)/.test(location.search) || localStorage.getItem('anwarDebug') === '1'; } catch (e) {}
  function show(msg) {
    try { console.warn('[site error]', msg); } catch (e) {}
    if (!debug) return;
    if (shown) return; shown = true;
    var d = document.createElement('div');
    d.setAttribute('role', 'alert');
    d.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;z-index:2147483647;background:#7a1c12;color:#fff;font:12px/1.5 monospace;padding:10px 12px;border-radius:10px;direction:ltr;text-align:left;word-break:break-all;box-shadow:0 6px 20px rgba(0,0,0,.4)';
    d.textContent = '⚠ ' + msg + '  (tap to hide)';
    d.addEventListener('click', function () { d.remove(); });
    (document.body || document.documentElement).appendChild(d);
  }
  window.addEventListener('error', function (e) {
    var t = e.target;
    if (t && t !== window && (t.src || t.href)) { show('failed to load: ' + (t.src || t.href).split('/').slice(-1)[0]); return; }
    show((e.message || 'error') + (e.filename ? ' @ ' + e.filename.split('/').slice(-1)[0] + ':' + e.lineno : ''));
  }, true);
  window.addEventListener('unhandledrejection', function (e) {
    var r = e.reason; show('promise: ' + ((r && (r.code || r.message)) || r));
  });
})();
