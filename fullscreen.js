/* fullscreen.js — زر ملء الشاشة (إخفاء/إظهار شريط النظام) + منع سكون الشاشة.
   • الزر بيقعد في هيدر الموقع جنب زر القائمة، فمش بيتعارض مع زرار الشات ولا زرار التثبيت
     ولا شاشة البداية.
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
    var on = !!fsEl();
    btn.classList.toggle('is-fs', on);
    btn.innerHTML = on ? ICON_OUT : ICON_IN;
    btn.setAttribute('aria-label', on ? 'إظهار شريط النظام والخروج من ملء الشاشة' : 'ملء الشاشة');
    btn.setAttribute('title', on ? 'إظهار شريط النظام' : 'ملء الشاشة');
  }

  function toggle() {
    try {
      if (fsEl()) { if (exitFs) exitFs.call(document); }
      else { req.call(root); }
    } catch (e) {}
  }

  function build() {
    var left = document.querySelector('#siteHeader .sh-left');
    if (!left || !req) return;
    btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'fsToggle';
    btn.className = 'sh-fs';
    btn.addEventListener('click', toggle);
    left.appendChild(btn);
    sync();
  }

  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('webkitfullscreenchange', sync);
  document.addEventListener('MSFullscreenChange', sync);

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

  function boot() { build(); lock(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
