
(function(){
  var G=[
    {p:['feteer','fatayer','pizza'],c:['فطير مشلتت طازج','معجنات ساخنة من الفرن','بيتزا بعجينة الفرن']},
    {p:['cakes','chocolate','western','nawashif'],c:['قوالب كيك لكل مناسبة','شوكولاتة للهدايا والضيافة','حلويات غربية متنوعة','نواشف وكعك للبيت']},
    {p:['nuts','pantry','drinks'],c:['مكسرات محمّصة','مواد غذائية للبيت','مشروبات وتحلية باردة']}
  ];
  var base='img/hero/plates/norm/', q='?v=20261208n20';
  function url(n){ return base+n+'.webp'+q; }
  function start(){
    /* الصفحة فيها أكتر من نسخة من الهيرو (كيوسك + الصفحة)، فبنهيّئ كل نسخة لوحدها،
       وبنعيد الفحص أول ٤٠ ثانية عشان أي نسخة بتترسم بعد التحميل تلحق تتهيّأ */
    var roots=[].slice.call(document.querySelectorAll('.h3'));
    roots.forEach(function(root){ if(root.dataset.on!=='1') init(root); });
  }
  function sizeHero(hero){
    if(!hero || !hero.style) return;
    var phone=window.matchMedia('(max-width:700px)').matches;
    hero.style.setProperty('height', phone?'clamp(300px,46vh,400px)':'clamp(320px,40vh,430px)','important');
    hero.style.setProperty('min-height', phone?'300px':'320px','important');
    hero.style.setProperty('max-height','none','important');
  }
  function init(root){
    root.dataset.on='1';
    sizeHero(root.closest('#menuHero')||root.parentElement);
    var slots=[].slice.call(root.querySelectorAll('.h3-slot'));
    var reduce=window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    G.forEach(function(g){ g.p.forEach(function(n){ var im=new Image(); im.src=url(n); }); });
    var st=slots.map(function(s,k){
      var imgs=s.querySelectorAll('.h3-plate img'), cap=s.querySelector('.h3-cap');
      imgs[0].src=url(G[k].p[0]); imgs[0].classList.add('is-on');
      cap.textContent=G[k].c[0]; cap.classList.add('is-in');
      return {s:s,imgs:imgs,cap:cap,front:0,idx:0};
    });
    if(reduce) return;
    function tick(k){
      var o=st[k], g=G[k];
      o.idx=(o.idx+1)%g.p.length;
      var nxt=1-o.front;
      o.imgs[nxt].src=url(g.p[o.idx]);
      o.imgs[nxt].classList.add('is-on');
      o.imgs[o.front].classList.remove('is-on');
      o.front=nxt;
      o.cap.classList.remove('is-in');
      o.cap.textContent=g.c[o.idx];
      void o.cap.offsetWidth;
      o.cap.classList.add('is-in');
    }
    st.forEach(function(o,k){ setTimeout(function(){ tick(k); setInterval(function(){ if(!document.hidden) tick(k); },4600); }, 900+k*1400); });
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',start); else start();
  window.addEventListener('resize',function(){
    [].slice.call(document.querySelectorAll('.h3')).forEach(function(r){ sizeHero(r.closest('#menuHero')||r.parentElement); });
  },{passive:true});
  var sweeps=0, sw=setInterval(function(){ start(); if(++sweeps>20) clearInterval(sw); },2000);
  document.addEventListener('visibilitychange',start);
})();
