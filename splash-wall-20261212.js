/* splash-wall-20261212.js — حيطة صور المنتجات على شاشة البداية.
   الحركة CSS خالص (translate3d على شريط مكرر)، مفيش أي جافاسكريبت لكل فريم.
   النسخة التانية: الصور المتكررة بتتحط بعد ما الأصلية تحمّل، فالملف بيتحمّل مرة واحدة بس. */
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
  function makeImg(u) {
    var im = document.createElement('img');
    im.src = u; im.alt = ''; im.width = W; im.height = W;
    im.decoding = 'async'; im.loading = 'eager';
    return im;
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
      var cols_ = [];
      for (var c = 0; c < n; c++) {
        var list = imgs.filter(function (_, i) { return i % n === c; });
        if (!list.length) continue;
        var col = document.createElement('div');
        col.className = 'ks-wall-col' + (c % 2 ? ' alt' : '');
        var strip = document.createElement('div');
        strip.className = 'ks-wall-strip';
        strip.style.animationDuration = Math.max(38, list.length * 4.2) + 's';
        strip.style.animationDelay = (-c * 3) + 's';
        /* الدور الأول: نسخة واحدة من كل صورة */
        list.forEach(function (u) { strip.appendChild(makeImg(u)); });
        col.appendChild(strip); wall.appendChild(col);
        cols_.push({ strip: strip, list: list });
      }
      ov.appendChild(wall);
      /* مسافة اللف = طول مجموعة صور واحدة بالبكسل (عرض العمود + المسافة) */
      cols_.forEach(function (o) {
        var first = o.strip.firstElementChild;
        var ih = first ? first.getBoundingClientRect().height : 0;
        var gap = parseFloat(getComputedStyle(o.strip).rowGap) || 12;
        if (ih) o.strip.style.setProperty('--shift', (-o.list.length * (ih + gap)) + 'px');
      });
      /* لما الصور الأصلية تخلص، بنكرّرها من الكاش (صفر تحميل زيادة) ونظهر الحيطة */
      var pending = 0, done = 0, finished = false;
      function dupAll() {
        if (finished) return; finished = true;
        cols_.forEach(function (o) {
          o.list.forEach(function (u) { o.strip.appendChild(makeImg(u)); });
        });
        wall.classList.add('is-ready');
      }
      function ready() { if (++done === pending) dupAll(); }
      cols_.forEach(function (o) {
        Array.prototype.forEach.call(o.strip.children, function (im) {
          pending++;
          if (im.complete) ready();
          else { im.addEventListener('load', ready, { once: true }); im.addEventListener('error', ready, { once: true }); }
        });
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
