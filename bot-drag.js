/* ══════════════════════════════════════════════════════════════
   bot-drag.js — زر الشات يتحرّك بالإصبع وبيتخبى على الحرف
   (١٠ ديسمبر، Moo)

   • الضغط والسحب بيحرّك الزر، والضغطة العادية لسه بتفتح الشات.
   • الزر عمره ما بيروح بره الشاشة.
   • لو سابه قريب من حرف، بينط على أقرب حرف ويستخبى وراه بحيث
     يبان منه شريحة صغيرة (زي chat head).
   • الضغطة على الزر المخبّي بترجّعه كامل، والضغطة اللي بعدها بتفتح الشات.
   • المكان والحالة محفوظين في localStorage، فبيرجعوا بعد الـ reload
     وبعد ما التطبيق يتثبّت.
   • الزر لسه بيتبع نفس قواعد الموقع (--promo-lift وفوق البانر) لأن
     الحركة كلها transform فوق مكانه الأصلي، مش تغيير في bottom/top.
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var KEY = 'anwarBotPos.v1';
  var SLIVER = 20;      // قد إيه من الزر بيفضل باين وهو مخبّي
  var EDGE_ZONE = 72;   // أقل من كده من الحرف = ينط ويتخبّى
  var HOLD = 300;       // مدة الضغط اللي بتبدأ السحب
  var MOVE = 6;         // حركة الإصبع اللي بتعتبر سحب
  var MARGIN = 4;

  var btn = null, st = { nx: null, ny: null, tuck: null };
  var drag = null, holdTimer = 0, suppressClick = false;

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
    var prev = btn.style.transform;
    btn.style.transform = 'none';
    var r = btn.getBoundingClientRect();
    btn.style.transform = prev;
    return { left: r.left, top: r.top, w: r.width, h: r.height };
  }
  function setT(dx, dy) { btn.style.transform = 'translate3d(' + dx + 'px,' + dy + 'px,0)'; }

  /* نحسب transform يوصّل الزر لمكان معيّن (مركز + نصف عرض/طول) */
  function place(cx, cy, tucked) {
    var b = base();
    if (!b.w || !b.h) return;                      // مخفي (start overlay / admin)
    var halfW = b.w / 2, halfH = b.h / 2;
    if (!tucked) {
      cx = clamp(cx, halfW + MARGIN, vw() - halfW - MARGIN);
      cy = clamp(cy, halfH + MARGIN, vh() - halfH - MARGIN);
    } else {
      cy = clamp(cy, halfH + MARGIN, vh() - halfH - MARGIN);
    }
    setT(cx - halfW - b.left, cy - halfH - b.top);
  }

  function applyState() {
    if (!btn || !st.nx && st.tuck === null) return;
    var b = base();
    if (!b.w || !b.h) return;
    var cy = (st.ny === null ? vh() - 40 : st.ny * vh());
    if (st.tuck === 'right') place(vw() - SLIVER + b.w / 2, cy, true);
    else if (st.tuck === 'left') place(SLIVER - b.w / 2, cy, true);
    else place(st.nx * vw(), cy, false);
    btn.classList.toggle('is-tucked', !!st.tuck);
    if (st.tuck) btn.setAttribute('data-tuck', st.tuck);
    else btn.removeAttribute('data-tuck');
  }

  /* ── السحب ───────────────────────────────────────────────── */
  function onDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (drag) return;
    var r = btn.getBoundingClientRect();
    var b = base();
    drag = {
      id: e.pointerId, x: e.clientX, y: e.clientY,
      left: r.left, top: r.top, w: r.width, h: r.height,
      baseLeft: b.left, baseTop: b.top, moved: false, active: false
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
    drag.moved = true;
    if (e.cancelable) e.preventDefault();
    var nl = clamp(drag.left + dx, MARGIN - 0, vw() - drag.w - MARGIN);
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
    if (!wasActive) return;                          // ضغطة عادية: الشات يفتح زي ما هو

    suppressClick = true;
    var cx = left + w / 2, cy = top + h / 2;
    var tuck = null;
    if (left <= EDGE_ZONE) tuck = 'left';
    else if (vw() - (left + w) <= EDGE_ZONE) tuck = 'right';
    st.tuck = tuck;
    st.ny = clamp(cy / vh(), 0, 1);
    st.nx = clamp(cx / vw(), 0, 1);
    save();
    applyState();
  }

  /* ── الضغط ───────────────────────────────────────────────── */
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

  /* ── التشغيل ─────────────────────────────────────────────── */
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
    /* الزر بيتخفي على start overlay والأدمن — لما يرجع يظهر نعيد مكانه */
    try {
      new MutationObserver(function () {
        if (btn.style.display === 'none') return;
        applyState();
      }).observe(btn, { attributes: true, attributeFilter: ['style', 'class'] });
    } catch (e) {}
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
