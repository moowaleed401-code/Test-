/* kiosk-guard.js — شاشة البداية تظهر مرة واحدة في الجلسة، مش على كل تحميل.
   ملف خارجي مش سكربت inline: الـCSP في index.html بيسمح بـ'self' بس. (١٨ ديسمبر)
   بيتحمّل في الـhead قبل أي حاجة، فبيتقفل قبل أول رسم — مش بمؤقت.
   الحالة: 1) الكشك بدأ خلاص في الجلسة دي، أو 2) اللينك نفسه بيسمّي صفحة. */
(function () {
  var d0 = document.documentElement;
  /* قبل ما التطبيق يشتغل: الصفحة كلها مقفولة على الصفحة المطلوبة، والدرج الجانبي مخفي.
     الـCSS بتاع الاتنين بيتحمّل متأخر، وقبل ما يوصل كانوا بيترسموا ككتلة في أول الصفحة. (١٨ ديسمبر) */
  d0.className += ' boot-pending';
  setTimeout(function () { try { d0.classList.remove('boot-pending'); } catch (e) {} }, 8000);
  try {
    var started = sessionStorage.getItem('anwarKioskStarted') === '1';
    var named = /^#(social|branches|catering)$/.test(location.hash || '');
    if (!started && !named) return;
    var d = document.documentElement;
    d.className += ' kiosk-started';
    window.__kioskStartedSkip = 1;
    var close = function () {
      var ov = document.getElementById('kioskStartOverlay');
      if (ov) { ov.classList.add('hidden'); ov.style.display = 'none'; }
      var pm = document.getElementById('page-menu');
      if (pm) pm.removeAttribute('inert');
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', close);
    else close();
  } catch (e) {}
})();
