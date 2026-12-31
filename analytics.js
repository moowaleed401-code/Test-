/* ══════════════════════════════════════════════════════════════════
   أنوار لبنان — الإحصائيات (٣١ ديسمبر ٢٠٢٦)
   ──────────────────────────────────────────────────────────────────
   ١) Google Analytics 4: الزيارات والصفحات والجهاز واللغة والوقت.
   ٢) عدّادات خفيفة في فايرستور: مستند واحد لكل يوم، بيتحدّث بكتابة واحدة
      كل ~٥ ثواني (مش كتابة لكل حدث)، ولوحة التحكم بتقرأ منه.
   ──────────────────────────────────────────────────────────────────
   قواعد لازم تفضل محترمة:
   • مفيش أي تأثير على أول رسم: الملف defer، وgtag.js بيتحمّل وقت الفراغ
     أو أول لمسة من الزائر — مش قبل كده.
   • مفيش بيانات شخصية: مفيش إيميل ولا اسم ولا IP كامل (anonymize_ip)،
     ومفيش كوكيز إعلانات (allow_google_signals = false).
   • أي فشل هنا ميقفش الموقع: كل حاجة داخل try/catch.
   ══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.AnwarStats) return;

  /* ── الحساب: نفس الـ property، استريمين منفصلين (الحي / التجربة) ── */
  var IDS = { live: 'G-P952Y2DR3X', test: 'G-KX5WKXJKWJ' };
  var host = String(location.hostname || '').toLowerCase();
  var SITE = host.indexOf('anwarlebanonbakery') > -1 ? 'live' : 'test';
  var MID = IDS[SITE];
  var DEBUG = /[?&]statsdebug=1/.test(location.search);

  /* ── gtag: طابور جاهز فورًا، والملف نفسه يتأجل ── */
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = window.gtag || gtag;

  var loaded = false;
  function loadGtag() {
    if (loaded) return;
    loaded = true;
    try {
      var s = document.createElement('script');
      s.async = true;
      s.src = 'https://www.googletagmanager.com/gtag/js?id=' + MID;
      (document.head || document.documentElement).appendChild(s);
      gtag('js', new Date());
      gtag('config', MID, {
        send_page_view: true,
        anonymize_ip: true,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
        cookie_flags: 'SameSite=Lax;Secure',
        transport_type: 'beacon'
      });
    } catch (e) {}
  }
  function whenIdle() {
    try {
      if ('requestIdleCallback' in window) requestIdleCallback(loadGtag, { timeout: 4000 });
      else setTimeout(loadGtag, 2500);
    } catch (e) { setTimeout(loadGtag, 2500); }
  }
  if (document.readyState === 'complete') whenIdle();
  else window.addEventListener('load', whenIdle, { once: true });
  ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) {
    window.addEventListener(ev, function () { if (!loaded) loadGtag(); }, { once: true, passive: true, capture: true });
  });

  /* ── عدّادات فايرستور: مستند stats_daily/YYYY-MM-DD ── */
  var FS_KEY = 'AIzaSyAKl1UlS80cxOAtGTsbtR_x-IB_oVemPk8';
  var FS_PROJECT = 'anwar-lebanon-test';
  var DAY = dayKey();
  var pending = Object.create(null);
  var pendingCount = 0;
  var flushTimer = 0;

  function dayKey() {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    } catch (e) {
      var d = new Date();
      return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    }
  }
  /* مفاتيح فايرستور ممنوع فيها نقطة أو أقواس أو شرطة مائلة — بننضّف الاسم */
  function clean(v, max) {
    var s = String(v == null ? '' : v)
      .replace(/[.~*/\[\]`#$\\]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return s ? s.slice(0, max || 60) : '';
  }

  /* فايرستور بيقبل أسماء الحقول الإنجليزية بس من غير علامات؛ الأسماء العربية
     (اسم القسم/الصنف/كلمة البحث) لازم تتحط بين علامتين `...` وإلا الطلب كله بيترفض. */
  function fsSeg(path) {
    var i = path.indexOf('.');
    if (i < 0) return path;
    var head = path.slice(0, i), name = path.slice(i + 1);
    if (/^[A-Za-z_][A-Za-z_0-9]*$/.test(name)) return head + '.' + name;
    return head + '.`' + String(name).replace(/`/g, '') + '`';
  }

  function bump(path) {
    if (!path) return;
    pending[path] = (pending[path] || 0) + 1;
    pendingCount++;
    if (!flushTimer) flushTimer = setTimeout(flush, 5000);
    if (pendingCount >= 30) flush();
  }

  function flush() {
    if (flushTimer) { clearTimeout(flushTimer); flushTimer = 0; }
    var keys = Object.keys(pending);
    if (!keys.length) return;
    var transforms = keys.map(function (p) {
      return { fieldPath: SITE + '.' + fsSeg(p), increment: { integerValue: String(pending[p]) } };
    });
    pending = Object.create(null);
    pendingCount = 0;
    var url = 'https://firestore.googleapis.com/v1/projects/' + FS_PROJECT +
      '/databases/(default)/documents:commit?key=' + FS_KEY;
    var body = JSON.stringify({
      writes: [{
        transform: {
          document: 'projects/' + FS_PROJECT + '/databases/(default)/documents/stats_daily/' + DAY,
          fieldTransforms: transforms
        }
      }]
    });
    try {
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body,
        keepalive: true,
        credentials: 'omit',
        mode: 'cors'
      }).then(function (r) {
        if (DEBUG) console.log('[stats] counters ->', r.status, transforms.length);
      }).catch(function (e) { if (DEBUG) console.warn('[stats] counters failed', e); });
    } catch (e) {}
  }
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') flush();
  });

  /* ── كلمات البحث: سقف ٤٠ كلمة مختلفة في الجلسة، والباقي «كلمات أخرى» ── */
  var qSeen = Object.create(null);
  var qCount = 0;
  function searchKey(term) {
    var k = clean(term, 40);
    if (!k) return '';
    if (!qSeen[k]) {
      if (qCount >= 40) return 'كلمات أخرى';
      qSeen[k] = 1;
      qCount++;
    }
    return k;
  }

  /* ── الحدث: مرة واحدة، في GA4 وفي العدّادات ── */
  function track(name, params) {
    if (!name) return;
    params = params || {};
    try { gtag('event', name, params); } catch (e) {}
    bump('ev.' + clean(name, 40));
    if (params.category) bump('cat.' + clean(params.category));
    if (params.product) bump('prod.' + clean(params.product, 70));
    if (params.search_term) bump('q.' + searchKey(params.search_term));
    if (params.branch) bump('branch.' + clean(params.branch));
    if (params.book) bump('book.' + clean(params.book));
    /* نسبة عربي/إنجليزي بتتحسب من تبديل اللغة بس — مش من كل حدث بيبعت اللغة */
    if (params.language && name === 'switch_language') bump('lang.' + clean(params.language, 5));
    if (DEBUG) console.log('[stats]', name, params);
  }

  /* ── زيارة (جلسة ٣٠ دقيقة) وصفحة ── */
  function countVisit() {
    var now = Date.now(), last = 0;
    try { last = Number(sessionStorage.getItem('anwStatsVisit') || 0); } catch (e) {}
    if (!last || (now - last) > 30 * 60 * 1000) {
      bump('visit');
      try { sessionStorage.setItem('anwStatsVisit', String(now)); } catch (e) {}
    }
  }
  var lastScreen = '';
  function currentScreen() {
    try {
      var act = document.querySelector('.menu-view.active');
      if (act && act.id) return act.id.replace(/^view-/, '');
      if (document.getElementById('pgBranches')) return 'branches';
    } catch (e) {}
    return 'home';
  }
  /* المشاهدة بتتحسب لما الشاشة تتغيّر بس — عشان replaceState اللي بيحصل
     كذا مرة في التحميل الواحد ميحسبش ٦ مشاهدات لزيارة واحدة. */
  function countView(label) {
    var s = label || currentScreen();
    if (s && s !== lastScreen) {
      lastScreen = s;
      bump('pv');
      bump('view.' + clean(s, 30));
    }
  }

  /* ── التنقل داخل الموقع من غير reload: بنعدّ الشاشة الجديدة ── */
  ['pushState', 'replaceState'].forEach(function (m) {
    try {
      var orig = history[m];
      if (!orig) return;
      history[m] = function () {
        var r = orig.apply(this, arguments);
        try { countView(currentScreen()); } catch (e) {}
        return r;
      };
    } catch (e) {}
  });
  window.addEventListener('popstate', function () { try { countView(currentScreen()); } catch (e) {} });

  /* ── الأحداث اللي مش محتاجة لمس كود الموقع: تفويض على مستوى الصفحة ── */
  function placeOf(el) {
    try {
      var v = el.closest('.menu-view, #adminOverlay, #anwarBotPanel, #kioskStartOverlay');
      if (v && v.id) return v.id.replace(/^view-/, '');
    } catch (e) {}
    return currentScreen();
  }
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    try {
      var link = t.closest('a[href*="wa.me"], a[href^="tel:"]');
      if (link) {
        var href = link.getAttribute('href') || '';
        var isWa = href.indexOf('wa.me') > -1;
        track(isWa ? 'whatsapp_click' : 'phone_click', { link_url: href, place: placeOf(link) });
        return;
      }
      if (t.closest('#anwarBotBtn')) { track('open_bot', { place: placeOf(t) }); return; }
      if (t.closest('#langToggle, #splashLangToggle')) {
        var cur = document.documentElement.lang === 'en' ? 'en' : 'ar';
        track('switch_language', { language: cur === 'en' ? 'ar' : 'en' });
        return;
      }
      var card = t.closest('.pg-feat, .pg-bcard');
      if (card) {
        var h = card.querySelector('h3');
        track('open_branch', { branch: h ? h.textContent.trim() : '' });
        return;
      }
      var navA = t.closest('#siteNav a[data-v], #navDrawerList [data-nav]');
      if (navA) {
        var v = navA.dataset.v || navA.dataset.nav || '';
        if (v && v !== 'home') track('open_page', { page: v });
      }
    } catch (err) {}
  }, true);

  /* ── البانر السفلي: هل الزائر شافه فعلًا؟ (مرة واحدة في الجلسة) ── */
  function watchBanner() {
    try {
      var el = document.querySelector('#homeBannerGap, .home-banner, #homeBanner, .bottom-banner');
      if (!el || !('IntersectionObserver' in window)) return;
      var seen = false;
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting && !seen) {
            seen = true;
            track('banner_view');
            io.disconnect();
          }
        });
      }, { threshold: 0.5 });
      io.observe(el);
    } catch (e) {}
  }

  window.AnwarStats = {
    track: track,
    view: countView,
    flush: flush,
    site: SITE,
    measurementId: MID
  };

  countVisit();
  countView('home');
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watchBanner, { once: true });
  else watchBanner();
})();
