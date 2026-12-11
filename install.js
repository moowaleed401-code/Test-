/* install.js — زر تثبيت التطبيق على الجهاز (PWA).
   بيظهر بس لما المتصفح يقول إن الموقع قابل للتثبيت (beforeinstallprompt)،
   أو على آيفون/آيباد اللي الحدث ده ما بيجيش فيه أبدًا فنعرض إرشاد «إضافة إلى الشاشة الرئيسية».
   ما بيظهرش لو الموقع مفتوح أصلًا كتطبيق، ولا وهو على شاشة البداية (الاوفرلاي). */
(function () {
  'use strict';
  if (window.__anwarInstall) return;
  window.__anwarInstall = true;

  var KEY = 'anwarInstallHidden';
  /* النص بيتبع لغة الصفحة */
  /* الاسم بيتغير لو المستخدم بدّل اللغة بعد ما الزرار اتعمل */
  function syncLabels() {
    try {
      var t = document.querySelector('#appInstallPill .aib-txt') || document.querySelector('.aib-txt');
      if (t) t.textContent = isEn() ? 'Install the app' : 'ثبّت التطبيق';
      var h = document.getElementById('appInstallHint');
      if (h) h.innerHTML = isEn()
        ? '<b>Install the app on your device</b><span>Tap the Share button in Safari, then “Add to Home Screen”.</span>'
        : '<b>ثبّت التطبيق على جهازك</b><span>اضغط زر المشاركة في سفاري، ثم «إضافة إلى الشاشة الرئيسية».</span>';
    } catch (e) {}
  }
  try {
    document.addEventListener('anwar:lang', syncLabels);
    document.addEventListener('click', function (e) {
      if (e.target && e.target.id === 'langToggle') setTimeout(syncLabels, 120);
    }, true);
  } catch (e) {}
  function isEn() {
    try {
      if (window.AnwarI18n && window.AnwarI18n.lang) return window.AnwarI18n.lang === 'en';
      return document.documentElement.lang === 'en';
    } catch (e) { return false; }
  }
  var deferred = null;
  var wrap = null, pill = null, hint = null, sync = null;

  function standalone() {
    try {
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
      if (window.matchMedia && window.matchMedia('(display-mode: fullscreen)').matches) return true;
      if (window.navigator.standalone === true) return true;
      if (document.referrer && document.referrer.indexOf('android-app://') === 0) return true;
    } catch (e) {}
    return false;
  }

  function isIOS() {
    var ua = navigator.userAgent || '';
    if (/iPad|iPhone|iPod/.test(ua)) return true;
    return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  }

  function hiddenByUser() {
    try { return sessionStorage.getItem(KEY) === '1'; } catch (e) { return false; }
  }

  function onStartScreen() {
    var ov = document.getElementById('kioskStartOverlay');
    if (!ov) return false;
    if (ov.classList.contains('hidden')) return false;
    var cs = getComputedStyle(ov);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0';
  }

  function canShow() {
    return !!wrap && !standalone() && !hiddenByUser() && !onStartScreen();
  }

  function render() {
    if (wrap) return;
    wrap = document.createElement('div');
    wrap.id = 'appInstallWrap';
    wrap.setAttribute('role', 'group');

    pill = document.createElement('button');
    pill.type = 'button';
    pill.id = 'appInstallBtn';
    pill.innerHTML = '<span class="aib-ico" aria-hidden="true">' +
      '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M12 3v11"/><path d="M7.5 10.5 12 15l4.5-4.5"/><path d="M4 17v2.5A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5V17"/></svg></span>' +
      '<span class="aib-txt">' + (isEn() ? 'Install the app' : 'ثبّت التطبيق') + '</span>';
    pill.addEventListener('click', onPill);

    var x = document.createElement('button');
    x.type = 'button';
    x.id = 'appInstallClose';
    x.setAttribute('aria-label', isEn() ? 'Close' : 'إغلاق');
    x.innerHTML = '&times;';
    x.addEventListener('click', function (e) {
      e.stopPropagation();
      try { sessionStorage.setItem(KEY, '1'); } catch (err) {}
      hideAll();
    });

    hint = document.createElement('div');
    hint.id = 'appInstallHint';
    hint.innerHTML = isEn()
      ? '<b>Install the app on your device</b><span>Tap the Share button in Safari, then “Add to Home Screen”.</span>'
      : '<b>ثبّت التطبيق على جهازك</b><span>اضغط زر المشاركة في سفاري، ثم «إضافة إلى الشاشة الرئيسية».</span>';

    wrap.appendChild(pill);
    wrap.appendChild(x);
    wrap.appendChild(hint);
    document.body.appendChild(wrap);
  }

  function showAll() {
    if (!canShow()) return;
    place();
    wrap.classList.add('is-on');
    if (sync) { clearInterval(sync); sync = null; }
  }

  function hideAll() {
    if (!wrap) return;
    wrap.classList.remove('is-on');
    hint.classList.remove('is-on');
  }

  /* على الموبايل الزر بيقعد جوه الصفحة في آخر المحتوى بدل ما يطفو فوق الكروت */
  function pageSlot() {
    try {
      var v = document.querySelector('.menu-view.active') || document.querySelector('.menu-view:not([hidden])');
      if (!v) return null;
      var w = v.querySelector('.pg-wrap');
      return w || v;
    } catch (e) { return null; }
  }
  function place() {
    try {
      if (!wrap) return;
      var mobile = window.matchMedia('(max-width:600px)').matches;
      var slot = mobile ? pageSlot() : null;
      if (slot) {
        if (wrap.parentNode !== slot) slot.appendChild(wrap);
        wrap.classList.add('is-inflow');
      } else {
        if (wrap.parentNode !== document.body) document.body.appendChild(wrap);
        wrap.classList.remove('is-inflow');
      }
    } catch (e) {}
  }
  try {
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (t && t.closest && t.closest('#siteNav a, [data-v]')) setTimeout(place, 600);
    }, true);
    window.addEventListener('resize', function () { setTimeout(place, 200); });
  } catch (e) {}

  function refresh() {
    if (!wrap) return;
    if (canShow() && (deferred || isIOS())) showAll(); else hideAll();
  }

  function onPill() {
    if (deferred) {
      var p = deferred;
      deferred = null;
      hideAll();
      try {
        p.prompt();
        if (p.userChoice && p.userChoice.then) p.userChoice.then(function () { refresh(); });
      } catch (e) {}
      return;
    }
    /* آيفون: مفيش برومبت، بنوري الخطوات */
    hint.classList.toggle('is-on');
  }

  function boot() {
    render();
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferred = e;
      showAll();
    });
    window.addEventListener('appinstalled', function () {
      deferred = null;
      try { sessionStorage.setItem(KEY, '1'); } catch (e) {}
      hideAll();
    });
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('resize', refresh);
    /* الاوفرلاي بيتقفل بكليك، فبنراقب ظهوره واختفاءه بدل ما نسأل كل شوية */
    var ov = document.getElementById('kioskStartOverlay');
    if (ov) {
      try {
        new MutationObserver(refresh).observe(ov, { attributes: true, attributeFilter: ['class', 'style'] });
      } catch (e) {}
    }
    /* آيفون: مفيش حدث تثبيت، فبنعرض الزر بعد ما الصفحة تستقر (ومش على شاشة البداية) */
    if (isIOS() && !standalone()) {
      sync = setInterval(function () {
        if (onStartScreen()) return;
        if (hiddenByUser()) { clearInterval(sync); sync = null; return; }
        showAll();
      }, 1200);
      setTimeout(function () { if (sync) { clearInterval(sync); sync = null; } refresh(); }, 30000);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
