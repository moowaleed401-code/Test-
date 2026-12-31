/* 31 Dec: صفحة الفروع بقت ملف مستقل (branches.html) بيتحمّل في iframe جوه #view-branches،
   بنفس طريقة صفحة المناسبات — من غير أي تعديل تاني في index.html.
   الملف ده بيعمل ٣ حاجات بس:
   1) بيحط الإطار مكان محتوى الفروع القديم (#pgBranches) — كده kiosk-app ما بيرسمش فوقه.
   2) بيوصل ارتفاع الصفحة الداخلية بالأب، فالموقع كله بيتسكرول مع بعضه.
   3) بيتبع لغة الموقع: أي تغيير على lang بيتبعت للصفحة الداخلية.
   (ملف خارجي مش مضمّن، لأن CSP الموقع بيمنع السكربتات المضمّنة) */
(function () {
  var host = document.getElementById('view-branches');
  if (!host || host.querySelector('#branchesFrame')) return;

  var st = document.createElement('style');
  st.id = 'branchesFrameCss';
  st.textContent = '#view-branches iframe{flex:0 0 auto;width:100%;border:0;display:block;background:#fff;height:auto;min-height:calc(100vh - 72px)}' +
                   '@media(max-width:640px){#view-branches iframe{min-height:calc(100vh - 56px)}}';
  document.head.appendChild(st);

  var lang = function () { return document.documentElement.lang === 'en' ? 'en' : 'ar'; };
  var src = function () { return './branches.html?embed=1&v=20261231n' + (lang() === 'en' ? '&lang=en' : ''); };

  host.innerHTML = '<iframe id="branchesFrame" src="' + src() + '" title="الفروع" loading="eager"></iframe>';
  var f = document.getElementById('branchesFrame');

  window.addEventListener('message', function (e) {
    if (!e || e.source !== f.contentWindow) return;
    var d = e.data;
    if (!d || typeof d.anwarBranchHeight !== 'number') return;
    var h = Math.max(320, Math.ceil(d.anwarBranchHeight));
    if (Math.abs((parseInt(f.style.height, 10) || 0) - h) > 1) f.style.height = h + 'px';
  });

  new MutationObserver(function () {
    var want = src();
    if (f.getAttribute('src') !== want) f.setAttribute('src', want);
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
})();
