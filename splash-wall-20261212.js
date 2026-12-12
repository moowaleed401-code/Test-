/* splash-wall-20261212.js — حيطة صور المنتجات على شاشة البداية.
   الحركة CSS خالص (translate3d على شريط مكرر)، مفيش أي جافاسكريبت لكل فريم. */
(function () {
  'use strict';
  var MAX = 40, W = 320;
  function cols() { var w = window.innerWidth; return w < 600 ? 3 : (w < 1024 ? 4 : 5); }
  function tx(u) {
    var m = '/image/upload/'; var i = u.indexOf(m);
    if (i < 0) return null;                       // مش Cloudinary → مش بنستخدمه (مفيش تحويل حجم آمن)
    i += m.length;
    if (/^f_auto|^f_webp/.test(u.slice(i))) return u;
    return u.slice(0, i) + 'f_webp,q_auto,w_' + W + ',c_limit/' + u.slice(i);
  }
  function pick(list, n) {
    var out = [], step = Math.max(1, Math.floor(list.length / n));
    for (var i = 0; i < list.length && out.length < n; i += step) out.push(list[i]);
    return out;
  }
  function build() {
    var ov = document.getElementById('kioskStartOverlay');
    if (!ov || document.getElementById('ksWall')) return;
    fetch('./menu.json', { cache: 'force-cache' }).then(function (r) { return r.json(); }).then(function (d) {
      var urls = [], seen = {};
      Object.keys(d.products || {}).forEach(function (k) {
        (d.products[k] || []).forEach(function (p) {
          var t = tx(String((p && p.imageUrl) || ''));
          if (t && !seen[t]) { seen[t] = 1; urls.push(t); }
        });
      });
      if (!urls.length) return;
      var imgs = pick(urls, MAX), n = cols();
      var wall = document.createElement('div');
      wall.className = 'ks-wall'; wall.id = 'ksWall'; wall.setAttribute('aria-hidden', 'true');
      var pending = [];
      for (var c = 0; c < n; c++) {
        var list = imgs.filter(function (_, i) { return i % n === c; });
        if (!list.length) continue;
        var col = document.createElement('div');
        col.className = 'ks-wall-col' + (c % 2 ? ' alt' : '');
        var strip = document.createElement('div');
        strip.className = 'ks-wall-strip';
        /* كل صورة مرتين: النص التاني بيكمّل اللوب من غير قطع */
        list.concat(list).forEach(function (u) {
          var im = document.createElement('img');
          im.src = u; im.alt = ''; im.width = W; im.height = W;
          im.decoding = 'async'; im.loading = 'eager';
          strip.appendChild(im); pending.push(im);
        });
        strip.style.animationDuration = Math.max(38, list.length * 4.2) + 's';
        strip.style.animationDelay = (-c * 3) + 's';
        col.appendChild(strip); wall.appendChild(col);
      }
      ov.appendChild(wall);
      var done = 0;
      function ready() { if (++done === pending.length) wall.classList.add('is-ready'); }
      pending.forEach(function (im) {
        if (im.complete) ready();
        else { im.addEventListener('load', ready, { once: true }); im.addEventListener('error', ready, { once: true }); }
      });
      document.addEventListener('visibilitychange', function () {
        var strips = wall.querySelectorAll('.ks-wall-strip');
        for (var i = 0; i < strips.length; i++) strips[i].style.animationPlayState = document.hidden ? 'paused' : 'running';
      });
    }).catch(function () {});
  }
  /* بعد ما الشعار والاسم والزرار يترسموا — مش قبلهم */
  function start() { setTimeout(build, 900); }
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
})();
