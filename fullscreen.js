/* fullscreen.js — زر ملء الشاشة (إخفاء/إظهار شريط النظام) + منع سكون الشاشة.
   • الزر بقى بند جوّه قائمة الهامبرجر (nav drawer) بأيقونة ونص، مش في الهيدر.
     القايمة بتتبني بـinnerHTML في kiosk-app.js، فالزر بيرجع يتزرع لوحده بعد أي rebuild.
   • على المتصفحات اللي مش بتدعم الـAPI الزر ما بيتعملش خالص.
   • Fullscreen API بيتنادى على <html> بكليك حقيقي (المتصفح بيرفض النداء من غير لمسة مستخدم).
   • Wake Lock بيتاخد لما الصفحة تبقى ظاهرة، وبيرجع تاني بعد ما المستخدم يرجع للتاب. */
(function () {
  'use strict';
  if (window.__anwarFs) return;
  window.__anwarFs = true;

  var root = document.documentElement;
  var req = root.requestFullscreen || root.webkitRequestFullscreen || root.mozRequestFullScreen || root.msRequestFullscreen;
  var exitFs = document.exitFullscreen || document.webkitExitFullscreen || document.mozCancelFullScreen || document.msExitFullscreen;
  function fsEl() { return document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement || document.msFullscreenElement || null; }

  var ICON_IN = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5"/><path d="M20 9V4h-5"/><path d="M4 15v5h5"/><path d="M20 15v5h-5"/></svg>';
  var ICON_OUT = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4v5H4"/><path d="M15 4v5h5"/><path d="M9 20v-5H4"/><path d="M15 20v-5h5"/></svg>';

  var btn = null;

  function sync() {
    if (!btn) return;
    var on = !!fsEl(), L = LABELS[lang()];
    var lbl = btn.querySelector('.sh-fs-lbl'), ico = btn.querySelector('.sh-fs-ico');
    if (lbl) lbl.textContent = on ? L.on : L.off;
    if (ico) ico.innerHTML = on ? ICON_OUT : ICON_IN;
    btn.classList.toggle('is-fs', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  function toggle() {
    try {
      if (fsEl()) { if (exitFs) exitFs.call(document); }
      else { req.call(root); }
    } catch (e) {}
  }

  var LABELS = {
    ar: { off: 'ملء الشاشة', on: 'إظهار شريط النظام' },
    en: { off: 'Full screen', on: 'Show system bars' }
  };
  function lang() { return (document.documentElement.lang || 'ar').slice(0, 2) === 'en' ? 'en' : 'ar'; }

  function build() {
    var list = document.getElementById('navDrawerList');
    if (!list || !req) return;
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'fsToggle';
      btn.className = 'nav-item-btn sh-fs-item';
      btn.innerHTML = '<span class="sh-fs-lbl"></span><span class="sh-fs-ico"></span>';
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        toggle();
      });
    }
    if (btn.parentElement !== list) list.appendChild(btn);
    sync();
  }

  function watch() {
    var list = document.getElementById('navDrawerList');
    if (!list || !window.MutationObserver) return;
    new MutationObserver(function () {
      if (btn && btn.parentElement !== list) { list.appendChild(btn); sync(); }
    }).observe(list, { childList: true });
  }

  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('webkitfullscreenchange', sync);
  document.addEventListener('MSFullscreenChange', sync);
  if (window.MutationObserver) new MutationObserver(sync).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

  /* ── منع سكون الشاشة (تابلت المحل) ── */
  var wl = null;
  window.__anwarWakeLock = { get held() { return !!(wl && !wl.released); } };
  function lock() {
    try {
      if (!('wakeLock' in navigator)) return;
      if (document.visibilityState !== 'visible') return;
      if (wl && !wl.released) return;
      var admin = document.getElementById('adminOverlay');
      if (admin && getComputedStyle(admin).display !== 'none') return;
      navigator.wakeLock.request('screen').then(function (sentinel) {
        wl = sentinel;
        sentinel.addEventListener('release', function () { wl = null; });
      }).catch(function () {});
    } catch (e) {}
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') lock();
  });
  window.addEventListener('pointerdown', lock, { passive: true });
  window.addEventListener('click', lock, { passive: true });

  function boot() { build(); watch(); lock(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
