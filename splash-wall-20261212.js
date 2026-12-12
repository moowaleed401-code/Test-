/* شاشة البداية هي حيطة الصور — العلم بيتحط هنا بدل سكريبت inline لأن الـCSP بيمنعه */
window.__ksWallMode = true;
/* splash-wall-20261212.js — حيطة صور المنتجات على شاشة البداية.
   الحركة CSS خالص (translate3d على شريط مكرر)، مفيش أي جافاسكريبت لكل فريم.
   - الصور المتكررة بتتحط بعد ما الأصلية تحمّل، فكل صورة بتتحمّل مرة واحدة.
   - الصور موزّعة على كل الأقسام اللي عندها صور Cloudinary، وبالتبادل عشان
     مفيش قسمين ورا بعض لا فوق بعض ولا جانب بعض ولا عند وصلة اللوب. */
(function () {
  'use strict';
  var MAX = 40, W = 320, FLOOR = 2, SEED = 20261212;

  /* عدد الأعمدة متظبط على الحيطة الكبيرة (١.٥×) عشان حجم الصورة يفضل زي الأول */
  function cols() { var w = window.innerWidth; return w < 600 ? 5 : (w < 1024 ? 6 : 8); }
  function tx(u) {
    var m = '/image/upload/'; var i = u.indexOf(m);
    if (i < 0 || u.indexOf('res.cloudinary.com') < 0) return null;   // مش Cloudinary → مش بنستخدمه
    i += m.length;
    if (/^f_auto|^f_webp/.test(u.slice(i))) return u;
    return u.slice(0, i) + 'f_webp,q_auto,w_' + W + ',c_limit/' + u.slice(i);
  }
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function shuffled(a, rand) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rand() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  /* كل قسم وعدد الصور المسموح بيها: بالتناسب مع عدد صوره، وبحد أدنى صورتين */
  function quotas(groups, total) {
    var sum = groups.reduce(function (a, g) { return a + g.urls.length; }, 0);
    var q = groups.map(function (g) {
      return Math.max(Math.min(FLOOR, g.urls.length), Math.round(total * g.urls.length / sum));
    });
    var s = q.reduce(function (a, b) { return a + b; }, 0);
    while (s > total) {                       // زوّدنا: نقص من أكبر قسم لسه فوق الحد الأدنى
      var bi = -1;
      for (var i = 0; i < q.length; i++) if (q[i] > Math.min(FLOOR, groups[i].urls.length) && (bi < 0 || q[i] > q[bi])) bi = i;
      if (bi < 0) break;
      q[bi]--; s--;
    }
    while (s < total) {                       // نقصنا: زوّد لأكبر قسم عنده صور زيادة
      var bj = -1;
      for (var j = 0; j < q.length; j++) if (q[j] < groups[j].urls.length && (bj < 0 || groups[j].urls.length - q[j] > groups[bj].urls.length - q[bj])) bj = j;
      if (bj < 0) break;
      q[bj]++; s++;
    }
    return q;
  }

  /* ترتيب الصور: مفيش قسمين ورا بعض أفقيًا، ولا رأسيًا، ولا عند وصلة اللوب */
  function arrange(groups, q, n, rand) {
    var total = q.reduce(function (a, b) { return a + b; }, 0);
    var remaining = q.slice(), flat = [], lastInCol = new Array(n).fill(-1);
    for (var i = 0; i < total; i++) {
      var col = i % n, ban = {};
      if (i > 0) ban[flat[i - 1]] = 1;                       // الجار الأفقي
      if (lastInCol[col] >= 0) ban[lastInCol[col]] = 1;       // الجار الرأسي
      if (i >= total - n) ban[flat[col]] = 1;                 // وصلة اللوب: آخر عنصر في العمود جنب أول عنصر فيها
      var best = -1, bestRem = -1;
      for (var g = 0; g < groups.length; g++) {
        if (remaining[g] <= 0 || ban[g]) continue;
        if (remaining[g] > bestRem || (remaining[g] === bestRem && rand() < .5)) { bestRem = remaining[g]; best = g; }
      }
      if (best < 0) {                                        // لو اتزنقنا: نتجاهل الجار الأفقي بس
        for (var g2 = 0; g2 < groups.length; g2++) {
          if (remaining[g2] > 0 && g2 !== lastInCol[col]) { best = g2; break; }
        }
      }
      if (best < 0) { for (var g3 = 0; g3 < groups.length; g3++) if (remaining[g3] > 0) { best = g3; break; } }
      if (best < 0) return null;
      remaining[best]--; flat.push(best); lastInCol[col] = best;
    }
    return flat;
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
      /* الأقسام اللي عندها صور Cloudinary (الباقي مش بنقدر نصغّره) */
      var groups = [], seenAll = {};
      Object.keys(d.products || {}).forEach(function (key) {
        var urls = [];
        (d.products[key] || []).forEach(function (p) {
          var t = tx(String((p && p.imageUrl) || ''));
          if (t && !seenAll[t]) { seenAll[t] = 1; urls.push(t); }
        });
        if (urls.length) groups.push({ key: key, urls: urls });
      });
      if (!groups.length) return;
      var total = Math.min(MAX, groups.reduce(function (a, g) { return a + g.urls.length; }, 0));
      var n = cols(), rand = rng(SEED);
      var q = quotas(groups, total), flat = null;
      for (var attempt = 0; attempt < 40 && !flat; attempt++) flat = arrange(groups, q, n, rand);
      if (!flat) {                              /* احتياطي: توزيع بالتبادل */
        flat = []; var rem = q.slice(), guard = 0;
        while (flat.length < total && guard++ < 4000) {
          for (var gi = 0; gi < groups.length && flat.length < total; gi++) {
            if (rem[gi] > 0) { flat.push(gi); rem[gi]--; }
          }
        }
      }

      /* صور كل قسم مبعترة على القسم كله، مش أول كام صورة */
      var pool = groups.map(function (g, gi) {
        var step = g.urls.length / Math.max(1, q[gi]), out = [];
        for (var k = 0; k < q[gi]; k++) out.push(g.urls[Math.min(g.urls.length - 1, Math.floor(k * step))]);
        return out;
      });
      var ptr = groups.map(function () { return 0; });

      var wall = document.createElement('div');
      wall.className = 'ks-wall'; wall.id = 'ksWall'; wall.setAttribute('aria-hidden', 'true');
      var cols_ = [];
      for (var c = 0; c < n; c++) {
        var list = [];
        for (var i = c; i < flat.length; i += n) list.push(pool[flat[i]][ptr[flat[i]]++]);
        if (!list.length) continue;
        var col = document.createElement('div');
        col.className = 'ks-wall-col' + (c % 2 ? ' alt' : '');
        var strip = document.createElement('div');
        strip.className = 'ks-wall-strip';
        strip.style.animationDuration = Math.max(38, list.length * 4.2) + 's';
        strip.style.animationDelay = (-c * 3) + 's';
        list.forEach(function (u) { strip.appendChild(makeImg(u)); });
        col.appendChild(strip); wall.appendChild(col);
        cols_.push({ strip: strip, list: list });
      }
      ov.appendChild(wall);
      /* مسافة اللف = طول مجموعة صور واحدة بالبكسل (ارتفاع الصورة + الفاصل) */
      /* مسافة اللف = مجموعة صور واحدة بالبكسل. ولو الحيطة أطول من المجموعة،
         بنكرّر المجموعة كذا مرة عشان العمود يفضل مليان من فوق لتحت */
      var contH = wall.clientHeight || 0;
      cols_.forEach(function (o) {
        var first = o.strip.firstElementChild;
        var ih = first ? first.clientHeight : 0;
        var gap = parseFloat(getComputedStyle(o.strip).rowGap) || 12;
        var setH = o.list.length * (ih + gap);
        if (!setH) { o.K = 2; return; }
        o.K = Math.max(2, Math.ceil(contH / setH) + 1);
        o.strip.style.setProperty('--shift', (-setH) + 'px');
      });
      /* لما الصور الأصلية تخلص، بنكرّرها من الكاش (صفر تحميل زيادة) ونظهر الحيطة */
      var pending = 0, done = 0, finished = false;
      function dupAll() {
        if (finished) return; finished = true;
        cols_.forEach(function (o) {
          for (var r = 1; r < (o.K || 2); r++) {
            o.list.forEach(function (u) { o.strip.appendChild(makeImg(u)); });
          }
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
      wall.setAttribute('data-cats', String(groups.length));
    }).catch(function () {});
  }

  /* بعد ما الشعار والاسم والزرار يترسموا — مش قبلهم */
  function start() { setTimeout(build, 900); }
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
})();
