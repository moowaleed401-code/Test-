/* hash-route.js — runs before the first paint, before any module.
   A URL whose hash names a site page (#social / #branches / #catering) must never
   paint the home view first: the home view is what a person sees as "it opened the
   home page" for a moment. This marks <html> so the CSS in the head can hide home
   and show the requested view from the very first frame; the app takes the same
   view over as soon as it boots, and clears the mark when it navigates elsewhere.
   No inline script, no handlers: CSP stays as it is. */
(function () {
  try {
    var m = /^#(social|branches|catering)$/.exec(location.hash || '');
    if (!m) return;
    var d = document.documentElement;
    d.className += ' hash-page hash-' + m[1];
    d.setAttribute('data-hash-page', m[1]);
  } catch (e) {}
})();
