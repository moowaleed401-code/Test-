/* media.js — يقرا media.json ويرسم مكتبة الصور. مفيش أي مفتاح هنا. */
(function () {
  'use strict';
  var grid = document.getElementById('grid');
  var count = document.getElementById('count');
  function kb(n) { return Math.round((n || 0) / 1024) + ' KB'; }
  function thumb(url) { return String(url).replace('/image/upload/', '/image/upload/w_700,c_limit,q_auto,f_auto/'); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function copy(text, btn) {
    var done = function () { btn.textContent = 'تم النسخ'; btn.classList.add('done'); setTimeout(function () { btn.textContent = 'نسخ اللينك'; btn.classList.remove('done'); }, 1600); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(); });
    } else fallback();
    function fallback() {
      var t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', '');
      t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t);
      t.select(); try { document.execCommand('copy'); done(); } catch (e) { btn.textContent = 'اختار اللينك تحت'; }
      document.body.removeChild(t);
    }
  }
  function card(img) {
    var c = el('article', 'card');
    var a = el('a', 'thumb'); a.href = img.url; a.target = '_blank'; a.rel = 'noopener';
    var im = el('img'); im.src = thumb(img.url); im.alt = img.name || ''; im.loading = 'lazy'; im.decoding = 'async';
    a.appendChild(im); c.appendChild(a);
    var b = el('div', 'body');
    b.appendChild(el('h2', 'name', img.name || img.publicId));
    var meta = el('div', 'meta');
    meta.appendChild(el('span', null, (img.width || '?') + ' × ' + (img.height || '?')));
    meta.appendChild(el('span', null, kb(img.bytes)));
    meta.appendChild(el('span', null, String(img.format || '').toUpperCase()));
    b.appendChild(meta);
    if (img.note) b.appendChild(el('p', 'note', img.note));
    var row = el('div', 'row');
    var btn = el('button', 'copy', 'نسخ اللينك'); btn.type = 'button';
    btn.addEventListener('click', function () { copy(img.url, btn); });
    var open = el('a', 'open', 'فتح الصورة'); open.href = img.url; open.target = '_blank'; open.rel = 'noopener';
    row.appendChild(btn); row.appendChild(open);
    b.appendChild(row);
    b.appendChild(el('div', 'url', img.url));
    c.appendChild(b);
    return c;
  }
  fetch('./media.json?t=' + Date.now(), { cache: 'no-store' })
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function (d) {
      var list = (d && d.images) || [];
      grid.innerHTML = '';
      if (!list.length) { grid.appendChild(el('div', 'empty', 'مفيش صور لسه.')); count.textContent = '0 صورة'; return; }
      count.textContent = list.length + (list.length === 1 ? ' صورة' : ' صور');
      list.forEach(function (img) { grid.appendChild(card(img)); });
    })
    .catch(function (e) {
      grid.innerHTML = '';
      grid.appendChild(el('div', 'err', 'تعذر تحميل قائمة الصور. حدّث الصفحة.'));
      count.textContent = '—';
      console.error(e);
    });
})();
