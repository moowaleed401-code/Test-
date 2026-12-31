/* رسمة الفروع — نفس ملف Moo، بقت محتوى بيترسم جوه تركيب صفحة تابعنا نفسه. */
(function(){
var SVG = `<svg viewBox="460 290 1850 1220" preserveAspectRatio="xMidYMid meet" direction="rtl">
<defs><filter id="bmp-b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="22"/></filter><filter id="bmp-g" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="9"/></filter>
<clipPath id="bmp-s"><path id="bmp-sp"/></clipPath></defs>

<linearGradient id="bmp-side" gradientUnits="userSpaceOnUse" x1="500" y1="0" x2="2300" y2="0"><stop stop-color="#6a6965"/><stop offset=".12" stop-color="#1c1c1e"/><stop offset=".32" stop-color="#333336"/><stop offset=".34" stop-color="#98958f"/><stop offset=".42" stop-color="#2a2a2c"/><stop offset=".85" stop-color="#19191b"/><stop offset="1" stop-color="#706e69"/></linearGradient>
<linearGradient id="bmp-rim" x1="0" y1="1" x2="1" y2="0"><stop stop-color="#d6d3cc"/><stop offset=".25" stop-color="#55534f"/><stop offset=".55" stop-color="#a5a29b"/><stop offset=".8" stop-color="#424140"/><stop offset="1" stop-color="#cbc8c1"/></linearGradient>
<g class="ph"><linearGradient id="bmp-face" x1="0" y1="0" x2=".6" y2="1"><stop stop-color="#5a6873"/><stop offset=".55" stop-color="#38444d"/><stop offset="1" stop-color="#29333b"/></linearGradient><linearGradient id="bmp-edge" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#cbd6de"/><stop offset=".45" stop-color="#66737d"/><stop offset="1" stop-color="#3b4750"/></linearGradient><g id="bmp-body"></g><g clip-path="url(#bmp-s)"><rect x="500" y="450" width="1800" height="1000" fill="#D9CFBB"/><g id="bmp-relief"></g>
<g fill="none" stroke="#6d6a62" stroke-width="5" opacity=".75"><path d="M680 995C690 1020 745 1030 735 1055S660 1080 665 1115S700 1130 730 1125S790 1180 820 1230S870 1255 920 1250S1000 1215 1050 1232M1145 940C1180 930 1220 945 1255 970S1320 990 1385 990M1560 590C1535 630 1560 650 1600 660M1297 895C1310 930 1330 940 1350 950M590 1095L640 1140L660 1170"/></g>
<g fill="none" stroke="#f4f2ec" stroke-width="6"><path d="M975 1350C1010 1270 1060 1215 1105 1190S1240 1100 1290 1050S1410 975 1440 920S1560 850 1600 820S1690 760 1690 735S1650 700 1600 700S1420 700 1365 690S1275 675 1258 650M915 1165C960 1180 1030 1185 1090 1200M1125 960C1140 990 1125 1020 1145 1055S1180 1085 1215 1110M1125 960C1115 930 1170 900 1180 865M1300 880C1340 870 1360 830 1385 790S1450 770 1500 735M778 1012C800 1060 770 1090 800 1110S850 1140 870 1150M1690 735C1720 700 1750 690 1745 650S1700 600 1720 570"/><path stroke-width="3" d="M870 1290C880 1240 920 1220 910 1180M940 830C960 870 940 890 950 905M1340 950C1390 940 1410 920 1430 905M1500 560C1540 600 1620 590 1650 600M620 1010L700 1080L790 1110"/></g>
<path id="bmp-grid" fill="none" stroke="#f4f2ec" stroke-width="2.5"/>
<path fill="#639AB5" stroke="#E6D6AC" stroke-width="9" d="M985 1420C1000 1330 1030 1290 1065 1255S1100 1215 1103 1213C1140 1190 1190 1150 1225 1120L1215 1112L1232 1100L1250 1122L1275 1100C1300 1080 1340 1050 1370 1030S1430 975 1460 955S1470 925 1500 915S1560 885 1565 870S1600 850 1610 840S1620 815 1650 805S1690 765 1730 745S1700 700 1710 680S1720 640 1765 620S1850 610 1900 560L1990 500L2300 700L1150 1460Z"/>
<path fill="#6FA3BC" opacity=".6" d="M1300 1120C1400 1060 1520 960 1600 910S1700 830 1750 790S1770 700 1800 670S1760 750 1730 800S1640 900 1560 960S1370 1120 1290 1170Z"/>
<path fill="#8fae8e" d="M1318 1028l32-22 14 12-32 22z"/><path stroke="#d8d4c6" stroke-width="7" fill="none" d="M1522 965L1565 915M1215 1112l15 14 20-6"/></g>
<linearGradient id="bmp-gl" x1="0" y1="0" x2="1" y2="1"><stop offset=".25" stop-color="#fff" stop-opacity="0"/><stop offset=".4" stop-color="#fff" stop-opacity=".16"/><stop offset=".55" stop-color="#fff" stop-opacity=".03"/><stop offset=".7" stop-color="#fff" stop-opacity="0"/></linearGradient>
<g id="bmp-glass"></g></g><g id="bmp-pins"></g><g id="bmp-cards"></g></svg>`;
window.BRANCHES_ART = { svg: SVG, mount: function(){
  var _c=document.getElementById('bmp-cards');
  if (!_c || _c.childElementCount) return;
  if (!document.getElementById('xw')) { var _p=document.createElement('div'); _p.innerHTML='<div class="xw" id="xw"><div class="xbd" id="xbd"></div><div class="xp" id="xp" role="dialog" aria-modal="true" aria-labelledby="xpName"><button class="xp-x" id="xpX" aria-label="إغلاق">×</button><div class="xp-ph"><img id="xpImg" alt=""></div><div class="xp-b"><h2 id="xpName"></h2><div class="det" id="xpRows"></div></div></div></div>'; document.body.appendChild(_p.firstChild); }

const $=i=>document.getElementById(i),add=(p,h)=>$(p).insertAdjacentHTML('beforeend',h);
let k=7;const r=()=>(k=k*16807%2147483647)/2147483647;
// mountain relief: branching ridges
for(const [x,y,s] of [[1700,600,1.3],[1580,625,1.2],[1500,665,1],[1620,740,.8],[1450,790,1.1],[1340,810,.9],[1260,950,1],[1170,900,.9],[1330,740,.8],[960,1110,1.2],[830,1180,1],[730,1150,.8],[1050,1050,.6],[900,950,.8],[1800,540,1],[1530,800,.7]]){
for(let i=0;i<75;i++){let a=x+(r()-.5)*180*s,b=y+(r()-.5)*100*s,l=(18+r()*32)*s;add('bmp-relief',`<path fill="${r()<.55?'#8f7b60':'#f1e9d6'}" opacity="${.35+r()*.4}" d="M${a} ${b}l${l*.4} ${l*.3} ${l*.6} ${l*.55} ${-l*.75} ${-l*.3}z"/>`)}}
let d='';for(let i=0;i<8;i++)d+=`M${1100+i*22} ${1135-i*14}l80 52`;for(let i=0;i<5;i++)d+=`M${1100+i*20} ${1135+i*13}l165 -105`;$('bmp-grid').setAttribute('d',d);
[[1654,722,580],[1241,985,836],[889,1162,1014]].forEach(([x,y,top],i)=>add('bmp-pins',`<g class="pin" style="--d:${1.3-i*.25}s"><ellipse class="ring" style="--f:${2+i*.5}s" cx="${x}" cy="${y+3}" rx="24" ry="12"/><ellipse cx="${x}" cy="${y+3}" rx="34" ry="18" fill="#ffc56b" filter="url(#bmp-g)"/><ellipse cx="${x}" cy="${y+3}" rx="23" ry="11" fill="#f6c877" stroke="#fff0cc" stroke-width="3"/><path fill="#C8913F" stroke="#f3c97c" stroke-width="3" d="M${x} ${y}C${x-10} ${y-22} ${x-30} ${y-42} ${x-30} ${y-49}a30 30 0 1 1 60 0C${x+30} ${y-42} ${x+10} ${y-22} ${x} ${y}Z"/><circle cx="${x}" cy="${y-48}" r="12" fill="#d9b27a" stroke="#ffe3ac" stroke-width="4"/></g>`));
add('bmp-pins','<ellipse cx="1785" cy="690" rx="70" ry="38" fill="#24475c" opacity=".45" filter="url(#bmp-b)"/>');
function quad(p,rad){return p.map((c,i)=>{const t=o=>{const n=p[(i+o+4)%4],l=Math.hypot(n[0]-c[0],n[1]-c[1]);return c.map((v,j)=>v+(n[j]-v)*rad/l)};return (i?'L':'M')+t(-1)+'Q'+c+' '+t(1)}).join('')+'Z'}
// realistic phone: extruded metal body, black glass, screen
const P=[[500,1100],[1715,405],[2265,725],[1095,1470]];
const inset=d=>P.map((c,i)=>{const [u,v]=[P[(i+3)%4],P[(i+1)%4]].map(n=>{const l=Math.hypot(n[0]-c[0],n[1]-c[1]);return[(n[0]-c[0])/l,(n[1]-c[1])/l]}),k=d/Math.abs(u[0]*v[1]-u[1]*v[0]);return[c[0]+(u[0]+v[0])*k,c[1]+(u[1]+v[1])*k]});
const O=quad(P,112),S=quad(inset(28),86);$('bmp-sp').setAttribute('d',S);
let h=`<path d="${O}" transform="translate(0 85)" fill="#4a3c28" opacity=".28" filter="url(#bmp-b)"/><path d="${O}" transform="translate(0 56)" fill="#3a3020" opacity=".35" filter="url(#bmp-g)"/>`;
for(let z=52;z>0;z-=2)h+=`<path d="${O}" transform="translate(0 ${z})" fill="url(#bmp-side)"/>`;
h+=`<path d="${O}" fill="url(#bmp-rim)"/><path d="${quad(inset(9),104)}" fill="#0b0f13"/>`;
const at=(a,b,t,dy)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t+dy];
const line=(a,b,t0,t1,dy,c,w)=>`<path d="M${at(a,b,t0,dy)}L${at(a,b,t1,dy)}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
const [L,T,R,B]=P;
// side buttons
for(const [a,b] of [[.2,.3],[.34,.44],[.52,.57]])h+=line(B,R,a,b,30,'#0e151a',17)+line(B,R,a,b,27,'#6f6d69',11);
// bottom edge: USB-C and speaker holes
h+=line(L,B,.43,.57,31,'#8f8c86',21)+line(L,B,.435,.565,31,'#06090b',15);
for(const t of [.2,.232,.264,.296,.328,.375,.625,.668,.7,.732,.764,.796])h+=line(L,B,t,t,31,'#06090b',11);
for(const t of [.09,.88])h+=`<path d="M${at(B,R,t,6)}v44" stroke="#77746e" stroke-width="7"/>`;
add('bmp-body',h);
add('bmp-glass',`<clipPath id="bmp-sc"><path d="${S}"/></clipPath><g clip-path="url(#bmp-sc)" pointer-events="none"><path class="sweep" d="M700 300h170L470 1500H300z" fill="#fff" opacity=".14"/></g><path d="${S}" fill="url(#bmp-gl)" pointer-events="none"/><path d="${S}" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="3"/><path d="M1888 578L1966 624" stroke="#000" stroke-width="44" stroke-linecap="round"/><circle cx="1964" cy="623" r="9" fill="#14233a"/><path d="M773 1212L917 1302" stroke="#111" stroke-width="10" stroke-linecap="round"/>`);
// three identical upright glass cards, one per pin
const CDN='https://res.cloudinary.com/equ8tj7v/image/upload/f_auto,q_auto,w_700,c_limit/';
const HOURS='٦:٠٠ ص – ١٢:٠٠ ص';
/* صور الفروع الحقيقية من بيانات الموقع (Cloudinary) زي ما هي في اللوحة.
   مربح = الصورة اللي على لوحة الفرع رقم 052 744 0118، والرفاعة = 052 680 8029. */
const BRS=[
 ['dibba','دبا الفجيرة','4.8',1654,722,{img:CDN+'v1796663470/fhgfcq6jwlintohufvrv.jpg',addr:'مقابل مسجد الشيخ زايد — المهلب، دبا الفجيرة',tel:'092442889',wa:'0507082056',map:'https://maps.app.goo.gl/GKNfJciwtpbubGek7'}],
 ['rifaa','الرفاعة','',1241,985,{img:CDN+'v1796663497/n1biamrzanbwowjgpjpx.png',addr:'الرفاعة، دبا الفجيرة',tel:'0526808029',wa:'0526808029',pos:'xMidYMin',map:'https://maps.app.goo.gl/bVNuioGiiid4NvuM9'}],
 ['mirbah','مربح','',889,1162,{img:CDN+'v1796663549/xmtrmktryeouothxybux.png',addr:'مربح، الفجيرة',tel:'0527440118',wa:'0527440118',map:''}]
];
const BRSD={};
BRS.forEach(([id,name,rate,px,py,d],i)=>{BRSD[id]=Object.assign({name:name,rate:rate},d);const x=px-170,y=py-400,w=340,h=296;
add('bmp-cards',`<g class="in" style="--d:${1.5-i*.2}s"><g class="fl" style="--f:${-i*1.5}s"><g class="card" tabindex="0" role="button" aria-label="تفاصيل ${name}" data-n="${name}" data-k="${id}">
<path d="M${px} ${y+h}V${py-78}" stroke="#2c2523" stroke-opacity=".55" stroke-width="3"/>
<rect x="${x}" y="${y+14}" width="${w}" height="${h}" rx="30" fill="#1c140e" opacity=".35" filter="url(#bmp-b)"/>
<rect class="bd" x="${x}" y="${y}" width="${w}" height="${h}" rx="30" fill="#0b0b0d" stroke="#fff" stroke-opacity=".18" stroke-width="2"/>
<clipPath id="bmp-${id}"><rect x="${x+10}" y="${y+10}" width="${w-20}" height="188" rx="22"/></clipPath><g clip-path="url(#bmp-${id})"><rect x="${x}" y="${y}" width="${w}" height="200" fill="#777"/><image href="${d.img}" x="${x+10}" y="${y+10}" width="${w-20}" height="188" preserveAspectRatio="${d.pos||'xMidYMid'} slice" onerror="this.remove()"/></g>

<text x="${x+w-24}" y="${y+242}" text-anchor="start" font-size="32" font-weight="700" fill="#fff">${name}</text>
${rate?`<text direction="ltr" x="${x+24}" y="${y+240}" font-size="26" font-weight="700" fill="#fff"><tspan fill="#F2BC6B">★</tspan> ${rate}</text>`:''}
<text x="${x+w-24}" y="${y+276}" text-anchor="start" font-size="22" fill="#fff" fill-opacity=".6">عرض التفاصيل</text></g></g></g>`)});
if(window.__bmpBuilt){document.querySelectorAll('#pgBranches .in,#pgBranches .ph').forEach(function(g){g.classList.add('bmp-still')});}
window.__bmpBuilt=true;
// الموبايل: الكانفس كله (1850) بيخلّي الكروت ٦٦px ومتلخبطة. بنقرّب على منطقة الكروت
// والدبابيس بس، فالكروت تبقى ~١٠٠px وتتقري، والموبايل يفضل حواليهم. (١ يناير)
// الموبايل مش بيشيل الكروت جوه الرسمة: الموبايل بيبان كامل، والكروت بتبقى عمود تحته.
function _buildList(){
  var slot=document.querySelector('#pgBranches .pgsf-slot'); if(!slot) return;
  var old=document.getElementById('bmp-list'); if(old) old.remove();
  var wrap=document.createElement('div'); wrap.className='bmp-list'; wrap.id='bmp-list';
  BRS.forEach(function(b){
    var d=BRSD[b[0]]||{};
    var el=document.createElement('button'); el.type='button'; el.className='bmp-lcard';
    el.setAttribute('data-k',b[0]); el.setAttribute('aria-label','تفاصيل '+b[1]);
    el.innerHTML='<span class="ph"><img src="'+(d.img||'')+'" alt="" loading="lazy"></span>'+
      '<span class="tx"><span class="nm">'+b[1]+'</span>'+
      (b[2]?'<span class="rt">★ '+b[2]+'</span>':'')+
      '<span class="cta">عرض التفاصيل</span></span>';
    el.addEventListener('click',function(){ open(el); });
    wrap.appendChild(el);
  });
  slot.appendChild(wrap);
}
const cards=[...document.querySelectorAll('#pgBranches .card')];
const key=(e,f)=>{e.onclick=f;e.onkeydown=v=>{if(v.key=='Enter'||v.key==' '){v.preventDefault();f()}}};
const xw=document.getElementById('xw'),xp=document.getElementById('xp'),xbd=document.getElementById('xbd'),xpX=document.getElementById('xpX');
const waLink=n=>'https://wa.me/971'+String(n).replace(/^0+/,'');
const rowsOf=b=>{
  const r=[];
  if(b.addr)r.push('<p class="row"><b>العنوان</b><span>'+b.addr+'</span></p>');
  r.push('<p class="row"><b>ساعات العمل</b><span>'+HOURS+'</span></p>');
  if(b.wa)r.push('<p class="row"><b>واتساب</b><a href="'+waLink(b.wa)+'" target="_blank" rel="noopener">'+b.wa+'</a></p>');
  if(b.tel)r.push('<p class="row"><b>تليفون</b><a href="tel:+971'+String(b.tel).replace(/^0+/,'')+'">'+b.tel+'</a></p>');
  if(b.map)r.push('<p class="row"><b>الاتجاهات</b><a href="'+b.map+'" target="_blank" rel="noopener">افتح في خرائط جوجل</a></p>');
  return r.join('');
};
let lastFocus=null;
const closeXp=()=>{xp.classList.remove('in');xw.classList.remove('on');xp.style.transform='none';xp.style.width='0px';xp.style.height='0px';
  setTimeout(()=>{xw.style.display='none';},420); if(lastFocus&&lastFocus.focus)lastFocus.focus();};
const open=e=>{
  const k=e.dataset.k, b=BRSD[k]||{name:e.dataset.n};
  const g=e.closest('bmp-g'); const r=(g||e).getBoundingClientRect();
  document.getElementById('xpName').textContent=b.name;
  document.getElementById('xpRows').innerHTML=rowsOf(b);
  const im=document.getElementById('xpImg'); im.src=b.img||''; im.alt=b.name;
  const W=Math.min(430,innerWidth*0.9), H=Math.min(innerHeight*0.8,520);
  const L=Math.round((innerWidth-W)/2), T=Math.round((innerHeight-H)/2);
  xw.style.display='block';
  xp.style.width=W+'px'; xp.style.height=H+'px'; xp.style.left=L+'px'; xp.style.top=T+'px';
  const sx=Math.max(.12,r.width/W), sy=Math.max(.12,r.height/H);
  xp.style.transition='none'; xp.style.transform=`translate(${r.left-L}px,${r.top-T}px) scale(${sx},${sy})`;
  void xp.offsetWidth;
  xp.style.transition='';
  requestAnimationFrame(()=>{xp.style.transform='none';xw.classList.add('on');xp.classList.add('in');});
  lastFocus=e;};
xbd.addEventListener('click',closeXp); xpX.addEventListener('click',closeXp);
addEventListener('keydown',ev=>{if(ev.key==='Escape'&&xw.classList.contains('on'))closeXp();});
_buildList();
document.querySelector('#pgBranches .pgsf-chips').addEventListener('click',ev=>{const b=ev.target.closest('[data-go]');if(!b)return;const c=document.querySelector('#bmp-list [data-k="'+b.dataset.go+'"]')||document.querySelector('#bmp-cards [data-k="'+b.dataset.go+'"]');if(c)open(c);});
cards.forEach(e=>key(e,()=>open(e)));
/* كادر عمودي: نقصّ الهامش الفاضي من شمال الصورة (نفس اللون) فالرسمة تاخد العرض
   كله وتكبر قد ما تقدر من غير ما تتقطع أي كارت أو دبوس. */



}};
})();
