/* ══════════════════════════════════════════════════════════════
   bot-drag.js — زر الشات يتحرّك بالإصبع وبيتخبى على الحرف
   (١٠ ديسمبر، Moo) — النسخة التانية بعد مشكلة التعليق.

   الفرق عن النسخة الأولى: مفيش MutationObserver خالص. الـ observer كان
   بيراقب خصائص الزر، وapplyState() بتكتب style.transform، فالكتابة كانت
   بتولّد mutation فبيرجع ينادي applyState() تاني = حلقة مالهاش نهاية
   بتعلّق الصفحة. بدله: applyState() بتتنادى مرة عند التحميل، وعند
   resize/orientationchange، وبعد ما شاشة البداية تتقفل.

   • الضغط والسحب بيحرّك الزر، والضغطة العادية لسه بتفتح الشات.
   • الزر عمره ما بيروح بره الشاشة.
   • لو سابه قريب من حرف، بينط على أقرب حرف ويستخبى وراه بشرائح ٢٠px.
   • الضغطة على الزر المخبّي بترجّعه كامل، واللي بعدها بتفتح الشات.
   • المكان والحالة محفوظين في localStorage (نسب من الشاشة).
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var KEY = 'anwarBotPos.v1';
  var SLIVER = 20;
  var EDGE_ZONE = 72;
  var HOLD = 300;
  var MOVE = 6;
  var MARGIN = 4;

  var btn = null, st = { nx: null, ny: null, tuck: null };
  var drag = null, holdTimer = 0, suppressClick = false, placing = false;
  var dbg = window.__bd = { up: null, place: null, lastErr: null };

  function vw() { return document.documentElement.clientWidth || window.innerWidth; }
  function vh() { return window.innerHeight; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (!o) return;
      st.nx = (typeof o.nx === 'number' && isFinite(o.nx)) ? o.nx : null;
      st.ny = (typeof o.ny === 'number' && isFinite(o.ny)) ? o.ny : null;
      st.tuck = (o.tuck === 'left' || o.tuck === 'right') ? o.tuck : null;
    } catch (e) {}
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {}
  }

  /* المكان الأصلي بتاع الزر من غير الـ transform بتاعنا */
  function base() {
    /* بنقيس المكان الأصلي من غير الـ transform بتاعنا. بنقفل الـ transition
       وقت القياس ونرجّعه، وإلا المتصفح بيعمل انتقال من none للمكان الجديد
       فتظهر رعشة صغيرة كل مرة نعيد فيها التوزيع. */
    var prevT = btn.style.transform, prevTr = btn.style.transition;
    btn.style.transition = 'none';
    btn.style.transform = 'none';
    var r = btn.getBoundingClientRect();
    btn.style.transform = prevT;
    void btn.offsetWidth;
    btn.style.transition = prevTr;
    return { left: r.left, top: r.top, w: r.width, h: r.height };
  }
  function setT(dx, dy) { btn.style.transform = 'translate3d(' + dx + 'px,' + dy + 'px,0)'; }

  function place(cx, cy, tucked) {
    var b = base();
    if (!b.w || !b.h) return;
    var halfW = b.w / 2, halfH = b.h / 2;
    if (!tucked) {
      cx = clamp(cx, halfW + MARGIN, vw() - halfW - MARGIN);
      cy = clamp(cy, halfH + MARGIN, vh() - halfH - MARGIN);
    } else {
      cy = clamp(cy, halfH + MARGIN, vh() - halfH - MARGIN);
    }
    dbg.place = { cx: cx, cy: cy, tucked: !!tucked, b: b, halfW: halfW, halfH: halfH, dx: cx - halfW - b.left, dy: cy - halfH - b.top };
    setT(cx - halfW - b.left, cy - halfH - b.top);
  }

  function applyState() {
    if (!btn || placing) return;
    if (st.nx === null && st.tuck === null) return;
    placing = true;
    try {
      var b = base();
      if (b.w && b.h) {
        var cy = (st.ny === null ? vh() - 40 : st.ny * vh());
        if (st.tuck === 'right') place(vw() - SLIVER + b.w / 2, cy, true);
        else if (st.tuck === 'left') place(SLIVER - b.w / 2, cy, true);
        else place(st.nx * vw(), cy, false);
        btn.classList.toggle('is-tucked', !!st.tuck);
        if (st.tuck) btn.setAttribute('data-tuck', st.tuck);
        else btn.removeAttribute('data-tuck');
      }
    } finally { placing = false; }
  }

  function onDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (drag) return;
    var r = btn.getBoundingClientRect();
    var b = base();
    drag = {
      id: e.pointerId, x: e.clientX, y: e.clientY,
      left: r.left, top: r.top, w: r.width, h: r.height,
      baseLeft: b.left, baseTop: b.top, active: false
    };
    try { btn.setPointerCapture(e.pointerId); } catch (err) {}
    clearTimeout(holdTimer);
    holdTimer = setTimeout(function () {
      if (!drag) return;
      drag.active = true;
      btn.classList.add('is-dragging');
    }, HOLD);
    btn.addEventListener('pointermove', onMove);
    btn.addEventListener('pointerup', onUp);
    btn.addEventListener('pointercancel', onUp);
  }

  function onMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.active && Math.sqrt(dx * dx + dy * dy) > MOVE) {
      drag.active = true;
      btn.classList.add('is-dragging');
      clearTimeout(holdTimer);
    }
    if (!drag.active) return;
    if (e.cancelable) e.preventDefault();
    var nl = clamp(drag.left + dx, MARGIN, vw() - drag.w - MARGIN);
    var nt = clamp(drag.top + dy, MARGIN, vh() - drag.h - MARGIN);
    drag.left = nl; drag.top = nt; drag.x = e.clientX; drag.y = e.clientY;
    setT(nl - drag.baseLeft, nt - drag.baseTop);
  }

  function onUp(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    clearTimeout(holdTimer);
    btn.removeEventListener('pointermove', onMove);
    btn.removeEventListener('pointerup', onUp);
    btn.removeEventListener('pointercancel', onUp);
    try { btn.releasePointerCapture(drag.id); } catch (err) {}
    var wasActive = drag.active;
    var left = drag.left, top = drag.top, w = drag.w, h = drag.h;
    drag = null;
    btn.classList.remove('is-dragging');
    if (!wasActive) return;

    suppressClick = true;
    var cx = left + w / 2, cy = top + h / 2;
    var tuck = null;
    if (left <= EDGE_ZONE) tuck = 'left';
    else if (vw() - (left + w) <= EDGE_ZONE) tuck = 'right';
    st.tuck = tuck;
    st.ny = clamp(cy / vh(), 0, 1);
    st.nx = clamp(cx / vw(), 0, 1);
    save();
    dbg.up = { left: left, top: top, w: w, h: h, tuck: tuck, nx: st.nx, ny: st.ny };
    applyState();
  }

  /* في الـ capture عشان نسبق الهاندلر الأصلي اللي بيفتح الشات */
  function onClick(e) {
    if (suppressClick) { suppressClick = false; e.stopPropagation(); e.preventDefault(); return; }
    if (!st.tuck) return;
    e.stopPropagation(); e.preventDefault();
    var side = st.tuck;
    st.tuck = null;
    var b = base();
    var cy = (st.ny === null ? vh() - 40 : st.ny * vh());
    var cx = (side === 'right') ? (vw() - b.w / 2 - 12) : (b.w / 2 + 12);
    st.nx = clamp(cx / vw(), 0, 1);
    save();
    place(cx, cy, false);
    btn.classList.remove('is-tucked');
    btn.removeAttribute('data-tuck');
  }

  function boot() {
    btn = document.getElementById('anwarBotBtn');
    if (!btn) { setTimeout(boot, 200); return; }
    if (btn.__dragBound) return;
    btn.__dragBound = true;
    load();
    btn.addEventListener('pointerdown', onDown);
    btn.addEventListener('click', onClick, true);
    btn.addEventListener('dragstart', function (e) { e.preventDefault(); });
    applyState();
    var t = 0;
    window.addEventListener('resize', function () {
      clearTimeout(t); t = setTimeout(applyState, 120);
    });
    window.addEventListener('orientationchange', function () { setTimeout(applyState, 250); });
    window.addEventListener('pageshow', function () { setTimeout(applyState, 60); });
    /* شاشة البداية والأدمن بيخفّوا الزر؛ لما يتقفلوا بنعيد مكانه مرة واحدة.
       (من غير MutationObserver — ده اللي كان بيعمل الحلقة المفرغة.) */
    document.addEventListener('click', function (e) {
      var el = e.target;
      while (el && el !== document.body) {
        if (el.getAttribute && el.getAttribute('data-act') === 'startKiosk') {
          setTimeout(applyState, 500);
          return;
        }
        el = el.parentNode;
      }
    }, true);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
