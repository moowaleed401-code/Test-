/* ==============================================================
   bot-drag.js - the chat button follows the finger and tucks to the edge
   (10 Dec, Moo) - v3.1, no MutationObserver.

   v1 hung the page: a MutationObserver watched the button's attributes,
   applyState() wrote style.transform, that write fired the observer, and the
   loop never ended. There is no observer here. Everything that repositions
   the button is driven by an outside event: load, resize, orientationchange,
   pageshow, a finished drag, or a tap on a tucked button. Nothing listens to
   its own style writes.

   v3.1 fixes the tuck landing on the wrong side: the button carries a
   transform transition (menu-bot.css), so a rect read straight after a write
   returns the mid-animation position, not the new one. Every placement now
   goes through an untransformed base (base = live rect - current translate),
   measured with the transition off, and every target is absolute, so nothing
   depends on where the animation happens to be.

   - Pointer drag moves the button; a plain tap still opens the chat.
   - The button never leaves the viewport.
   - Released near an edge it snaps to that edge and tucks, leaving a 20px
     sliver showing.
   - A tap on a tucked button brings it back; the next tap opens the chat.
   - Position and tuck state live in localStorage as fractions of the
     viewport, so they survive reload and re-install.
   ============================================================== */
(function () {
  'use strict';

  var KEY = 'anwarBotPos.v1';
  var SLIVER = 20;      /* how much of the button stays visible when tucked */
  var EDGE_ZONE = 72;   /* released this close to an edge -> snap + tuck */
  var MOVE = 6;         /* px of travel before a press becomes a drag */
  var MARGIN = 4;

  var btn = null;
  var st = { nx: null, ny: null, tuck: null };
  var drag = null, suppressClick = false;
  var tx = 0, ty = 0;
  var baseL = 0, baseT = 0;
  var dbg = window.__bd = { apply: null, up: null, moves: 0 };

  function vw() { return document.documentElement.clientWidth || window.innerWidth; }
  function vh() { return window.innerHeight; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function load() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!o) return;
      if (typeof o.nx === 'number' && isFinite(o.nx)) st.nx = o.nx;
      if (typeof o.ny === 'number' && isFinite(o.ny)) st.ny = o.ny;
      if (o.tuck === 'left' || o.tuck === 'right') st.tuck = o.tuck;
    } catch (e) {}
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {}
  }

  function setT(x, y) {
    tx = x; ty = y;
    btn.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
  }

  /* Where the button sits with no translate on it, and how big it is.
     The transition is switched off for the read so the rect is the settled
     position instead of a frame of the animation. */
  function measureBase() {
    var prev = btn.style.transition;
    btn.style.transition = 'none';
    var r = btn.getBoundingClientRect();
    btn.style.transition = prev;
    baseL = r.left - tx;
    baseT = r.top - ty;
    return { w: r.width, h: r.height };
  }

  function place(left, top) { setT(left - baseL, top - baseT); }
  function clampTop(top, h) { return clamp(top, MARGIN, vh() - h - MARGIN); }

  function applyState(tries) {
    if (!btn) return;
    var prev = btn.style.transition;
    btn.style.transition = 'none';
    var b = measureBase();
    if (!b.w || !b.h) {
      btn.style.transition = prev;
      tries = tries || 0;
      if (tries < 6) setTimeout(function () { applyState(tries + 1); }, 400);
      return;
    }
    if (st.nx === null && st.tuck === null) { btn.style.transition = prev; return; }
    var w = b.w, h = b.h;
    var cy = (st.ny === null ? vh() - h / 2 - 18 : st.ny * vh());
    var top = clampTop(cy - h / 2, h);
    var left;
    if (st.tuck === 'left') {
      left = SLIVER - w;
      btn.classList.add('is-tucked');
      btn.setAttribute('data-tuck', 'left');
    } else if (st.tuck === 'right') {
      left = vw() - SLIVER;
      btn.classList.add('is-tucked');
      btn.setAttribute('data-tuck', 'right');
    } else {
      btn.classList.remove('is-tucked');
      btn.removeAttribute('data-tuck');
      left = clamp(st.nx * vw() - w / 2, MARGIN, vw() - w - MARGIN);
    }
    place(left, top);
    btn.style.transition = prev;
    dbg.apply = { w: w, h: h, tuck: st.tuck, targetLeft: +left.toFixed(1), targetTop: +top.toFixed(1),
      baseL: +baseL.toFixed(1), baseT: +baseT.toFixed(1), tx: +tx.toFixed(1), ty: +ty.toFixed(1),
      vw: vw(), vh: vh() };
  }

  function onDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (drag) return;
    btn.style.transition = 'none';
    var b = measureBase();
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, left: baseL + tx, top: baseT + ty,
      w: b.w, h: b.h, active: false };
    try { btn.setPointerCapture(e.pointerId); } catch (err) {}
    btn.addEventListener('pointermove', onMove);
    btn.addEventListener('pointerup', onUp);
    btn.addEventListener('pointercancel', onUp);
  }

  function onMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.active) {
      if (Math.abs(dx) < MOVE && Math.abs(dy) < MOVE) return;
      drag.active = true;
      drag.x = e.clientX; drag.y = e.clientY;
      btn.classList.add('is-dragging');
      return;
    }
    if (e.cancelable) e.preventDefault();
    drag.left = clamp(drag.left + (e.clientX - drag.x), MARGIN, vw() - drag.w - MARGIN);
    drag.top = clampTop(drag.top + (e.clientY - drag.y), drag.h);
    drag.x = e.clientX; drag.y = e.clientY;
    place(drag.left, drag.top);
    dbg.moves++;
  }

  function onUp(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    btn.removeEventListener('pointermove', onMove);
    btn.removeEventListener('pointerup', onUp);
    btn.removeEventListener('pointercancel', onUp);
    try { btn.releasePointerCapture(drag.id); } catch (err) {}
    var was = drag.active, left = drag.left, top = drag.top, w = drag.w, h = drag.h;
    drag = null;
    btn.classList.remove('is-dragging');
    btn.style.transition = '';
    if (!was) return;

    suppressClick = true;
    var cx = left + w / 2, cy = top + h / 2;
    var tuck = null;
    if (left <= EDGE_ZONE) tuck = 'left';
    else if (vw() - (left + w) <= EDGE_ZONE) tuck = 'right';
    st.tuck = tuck;
    st.nx = clamp(cx / vw(), 0, 1);
    st.ny = clamp(cy / vh(), 0, 1);
    save();
    dbg.up = { left: +left.toFixed(1), top: +top.toFixed(1), w: w, h: h, tuck: tuck,
      nx: +st.nx.toFixed(3), ny: +st.ny.toFixed(3) };
    applyState();
  }

  /* capture phase, so this runs before the button's own handler that opens
     the chat: a drag must not also open the chat, and a tap on a tucked
     button must only un-tuck it */
  function onClick(e) {
    if (suppressClick) { suppressClick = false; e.stopPropagation(); e.preventDefault(); return; }
    if (!st.tuck) return;
    e.stopPropagation(); e.preventDefault();
    var side = st.tuck;
    var prev = btn.style.transition;
    btn.style.transition = 'none';
    var b = measureBase();
    btn.style.transition = prev;
    st.tuck = null;
    st.nx = (side === 'left')
      ? clamp((12 + b.w / 2) / vw(), 0, 1)
      : clamp((vw() - 12 - b.w / 2) / vw(), 0, 1);
    save();
    applyState();
  }

  function boot() {
    btn = document.getElementById('anwarBotBtn');
    if (!btn) { setTimeout(boot, 200); return; }
    if (btn.__dragBound) return;
    btn.__dragBound = true;
    btn.style.touchAction = 'none';
    load();
    btn.addEventListener('pointerdown', onDown);
    btn.addEventListener('click', onClick, true);
    btn.addEventListener('dragstart', function (e) { e.preventDefault(); });
    applyState();
    var t = 0;
    window.addEventListener('resize', function () {
      clearTimeout(t); t = setTimeout(function () { applyState(); }, 120);
    });
    window.addEventListener('orientationchange', function () { setTimeout(function () { applyState(); }, 250); });
    window.addEventListener('pageshow', function () { setTimeout(function () { applyState(); }, 60); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
