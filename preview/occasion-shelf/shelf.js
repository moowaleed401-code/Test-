'use strict';
const $=id=>document.getElementById(id), shelf=$('shelf'),scene=$('scene'),dialog=$('detail'),sheet=$('sheet'),story=$('story');
const UI={ar:{brand:'أنوار لبنان',stamp:'معاينة التصميم',eyebrow:'دليل الضيافة',heading:'رفّ المناسبات',deck:'لكل مناسبة كتاب. اسحب الرفّ واختر ما يناسبك.',open:'افتح الكتاب',prev:'الكتاب السابق',next:'الكتاب التالي',close:'إغلاق الكتاب',menu:'تصفّح القائمة كاملةً',lang:'Switch to English'},en:{brand:'Anwar Lebanon',stamp:'Design preview',eyebrow:'The hospitality collection',heading:'The Occasions Shelf',deck:'A book for every occasion. Slide the shelf to find yours.',open:'Open the book',prev:'Previous book',next:'Next book',close:'Close the book',menu:'See the full menu',lang:'التبديل إلى العربية'}};
const N=BOOKS.length, radius=12, reduced=matchMedia('(prefers-reduced-motion: reduce)'), wrap=(n,m)=>((n%m)+m)%m,clamp=(n,a,b)=>Math.max(a,Math.min(b,n)), lerp=(a,b,t)=>a+(b-a)*t;
const root=document.documentElement, thumb=(p)=>'../../'+p;
let lang=new URL(location.href).searchParams.get('lang')==='en'?'en':'ar',focus=0,position=0,velocity=0,raf=0,prevTime=0,hover=null,drag=null,swallow=false,capState=null,sheetState=null,opening=false,seq=-1,dir=1,dimensions={w:0,h:0,bw:174,bh:258,bd:38,pitch:44,cx:0},lastWheel=-Infinity,focusBefore=null;
const stats=window.shelfTimings={turn:[],open:[]};
function elem(tag,c,text){const node=document.createElement(tag);if(c)node.className=c;if(text!=null)node.textContent=text;return node;}
function face(cls){return elem('div','face '+cls);}
const pool=Array.from({length:2*radius+1},()=>{
 const s=elem('div','bookSlot'), body=elem('div','book'), cover=face('cover'),spine=face('spine'),spineLabel=elem('span'),cs=elem('i','shade'),ss=elem('i','shade'),sh=elem('div','shadow'), hit=elem('button','hit');
 s.setAttribute('aria-hidden','true'); sh.setAttribute('aria-hidden','true'); hit.type='button'; spine.append(spineLabel,ss); cover.append(cs); body.append(cover,face('back'),spine,face('fore'),face('edge top'),face('edge bottom'));s.append(body);scene.append(sh,s,hit);
 const r={s,body,cover,spineLabel,cs,ss,sh,hit,i:null,turn:0,tv:0,lift:0,lv:0,x:0,z:0,angle:0,tilt:0,placed:false};
 hit.addEventListener('click',()=>{if(swallow||opening||r.i===null)return;if(r.i===focus){openBook();return;}select(r.i);}); return r;
});
function bind(r,i){r.i=i;r.placed=true;const b=BOOKS[wrap(i,N)][lang];r.cover.style.backgroundImage='url("'+thumb(b.cover)+'")';r.body.style.setProperty('--bind',b.c[0]);r.body.style.setProperty('--dark',b.c[1]);r.spineLabel.textContent=b.title;r.hit.setAttribute('aria-label',b.title);r.hit.dataset.book=String(wrap(i,N));}
function measure(){const a=shelf.getBoundingClientRect(),bw=clamp(a.width*.33,132,186),bh=Math.round(bw*1.49),bd=clamp(bw*.23,32,43);dimensions={w:a.width,h:a.height,bw,bh,bd,pitch:bd+7,cx:a.left+a.width*.5};for(const [k,v] of Object.entries({bw,bh,bd,hw:bw*.5,hh:bh*.5,hd:bd*.5}))root.style.setProperty('--'+k,v+'px');draw(performance.now());}
const titleTrack=$('captionTitle'),subTrack=$('captionSub');
function mk(text){const p=document.createElement('p');p.textContent=text;return p;}
function paintCaption(i){const b=BOOKS[wrap(i,N)][lang];titleTrack.replaceChildren(mk(b.title));subTrack.replaceChildren(mk(b.kicker));subTrack.lang=lang;titleTrack.style.transform=subTrack.style.transform='';$('number').textContent=String(wrap(i,N)+1).padStart(2,'0')+' / '+String(N).padStart(2,'0');}
function startSlide(i){const b=BOOKS[wrap(i,N)][lang];capState={start:performance.now(),tracks:[]};for(const [el,text] of [[titleTrack,b.title],[subTrack,b.kicker]]){const out=el.firstElementChild,inc=mk(text);if(out){el.append(inc);capState.tracks.push({el,out});}else el.replaceChildren(inc);}if(!capState.tracks.length)capState=null;}
function locale(){const l=UI[lang];root.lang=lang;root.dir=lang==='en'?'ltr':'rtl';document.title=l.heading+' | '+l.brand;for(const id of ['brand','stamp','eyebrow','heading','deck','open'])$(id).textContent=l[id];for(const id of ['prev','next','close','lang'])$(id).setAttribute('aria-label',l[id]);$('lang').textContent=lang==='en'?'ع':'EN';$('lang').lang=lang==='en'?'ar':'en';$('prev').textContent=lang==='en'?'←':'→';$('next').textContent=lang==='en'?'→':'←';dir=lang==='en'?1:-1;for(const r of pool)if(r.i!==null)bind(r,r.i);paintCaption(focus);}
function kick(){if(!raf)raf=requestAnimationFrame(tick);}
function select(i){if(i===focus||opening)return;focus=i;const t=performance.now();stats.turn.push({start:t,frames:[]});$('number').textContent=String(wrap(focus,N)+1).padStart(2,'0')+' / '+String(N).padStart(2,'0');if(reduced.matches){position=focus;velocity=0;paintCaption(focus);}else startSlide(focus);kick();}
function spring(x,v,target,st,damp,dt){v+=(st*(target-x)-damp*v)*dt;x+=v*dt;return [x,v];}
function elapsed(a, b) {return Math.max(0,b-a);}
function runCaption(now){if(!capState)return false;const p=clamp((now-capState.start)/430,0,1),u=1-(1-p)**3;for(const t of capState.tracks)t.el.style.transform=`translateY(${(-50*u).toFixed(2)}%)`;if(p>=1){for(const t of capState.tracks){t.out.remove();t.el.style.transform='';}capState=null;return false;}return true;}
function draw(now,step=0){const d=dimensions,half=(d.bw-d.bd)*.54,center=Math.round(position);let moving=false;
 for(let delta=-radius;delta<=radius;delta++){const i=center+delta,r=pool[wrap(i,pool.length)];if(r.i!==i){bind(r,i);r.turn=i===focus?1:0;r.tv=r.lv=r.lift=0;}
 const target=i===focus?1:0,rel=i-position,gap=Math.tanh(rel*1.8)*half, x=dir*(rel*d.pitch+gap), distance=hover==null?999:Math.abs(x-hover),wave=target?0:Math.max(0,1-distance/(d.pitch*4.4))**2*58;
 if(reduced.matches){r.turn=target;r.lift=0;r.tv=r.lv=0;} else if(step){for(let dt=step;dt>0;){const h=Math.min(dt,.008);[r.turn,r.tv]=spring(r.turn,r.tv,target,155,23,h);[r.lift,r.lv]=spring(r.lift,r.lv,wave,182,18,h);dt-=h;}}
 const p=clamp(r.turn,0,1), stackIn=reduced.matches?0:Math.max(0,1-elapsed(seq+Math.min(12,(delta+radius))*22,now)/490), y=stackIn**3*55-r.lift-p*23,z=p*74+r.lift*.27,angle=lerp(89-Math.atan(x/1900)*180/Math.PI,-10,p), tilt=dir*(-6*p+clamp((x-(hover??x))*.09,-7,7)*r.lift/40);
 moving ||= stackIn>0 || Math.abs(target-r.turn)>.004 || Math.abs(r.tv)>.04 || Math.abs(wave-r.lift)>.15 || Math.abs(r.lv)>.2;
 r.x=x;r.z=z;r.angle=angle;r.tilt=tilt;r.s.style.transform=`translate3d(${x}px,${y}px,${z}px) rotateZ(${tilt}deg) rotateY(${angle}deg)`;r.sh.style.transform=`translate3d(${x}px,${-p*4}px,0) scaleX(${.27+p*.7})`;
 const hitScale=1+p*(d.bw/d.bd-1);r.hit.style.transform=`translate3d(${x}px,${y}px,0) scaleX(${hitScale})`;r.cs.style.backgroundColor=`rgba(18,13,2,${.1+.43*(1-p)})`;r.ss.style.backgroundColor=`rgba(18,13,2,${.14+.43*p})`;const visible=Math.abs(x)<d.w/2+d.bd/2;r.s.hidden=r.sh.hidden=r.hit.hidden=!visible;r.hit.tabIndex=i===focus?0:-1;r.hit.setAttribute('aria-current',String(i===focus));
 }
 return moving;
}
const ink=Array.from({length:32},(_,i)=>1+(Math.sin(i*2.39)*.19)+(Math.cos(i*1.28)*.13));
function inkMask(p){return 'polygon('+ink.map((r,i)=>{const a=i/ink.length*Math.PI*2,k=r*(.06+1.7*p);return `${(50+Math.cos(a)*k*60).toFixed(1)}% ${(50+Math.sin(a)*k*60).toFixed(1)}%`;}).join(',')+')';}
function animateSheet(now){if(!sheetState)return false;const m=sheetState,t=now-m.start,g=clamp(t/470,0,1),u=1-(1-g)**3;
 if(g<1){const v=1-u;sheet.style.clipPath=`inset(${(m.from.t*v).toFixed(2)}px ${(m.from.r*v).toFixed(2)}px ${(m.from.b*v).toFixed(2)}px ${(m.from.l*v).toFixed(2)}px)`;sheet.style.transform=`rotate(${(m.tilt*(1-u)).toFixed(2)}deg)`;}else if(!m.grown){m.grown=true;sheet.style.clipPath='none';sheet.style.transform='none';$('close').focus({preventScroll:true});}
 if(m.grown){const poster=story.querySelector('.poster'),q=clamp((t-430)/360,0,1);if(poster)poster.style.clipPath=q<=0?'inset(50% 50% 50% 50%)':q>=1?'none':inkMask(q);if(q>=1){m.record.end=now;sheetState=null;return false;}}
 return true;}
function tick(now){raf=0;const dt=prevTime?clamp((now-prevTime)/1000,0,.04):.016,delta=prevTime?now-prevTime:0;prevTime=now;
 if(!reduced.matches&&!drag){for(let left=dt;left>0;){const h=Math.min(left,.008);[position,velocity]=spring(position,velocity,focus,128,21,h);left-=h;}}
 const tr=stats.turn.at(-1),op=stats.open.at(-1);if(tr&&!tr.end&&delta)tr.frames.push(delta);if(op&&!op.end&&delta)op.frames.push(delta);
 const mult=draw(now,dt), cc=runCaption(now), mm=animateSheet(now),moving=mult||cc||Math.abs(position-focus)>.008||Math.abs(velocity)>.08;
 if(!moving&&tr&&!tr.end)tr.end=now;
 if(mm||moving||drag)kick();else prevTime=0;
}
function buildStory(b){story.replaceChildren();const lead=elem('div','storyLead'),poster=elem('img','poster'),copy=elem('div','detailCopy');poster.src=thumb(b.cover);poster.alt=b.title;
 copy.append(elem('p','eyebrow',b.kicker),elem('h2','',b.title),elem('p','lead',b.note));if(b.desc)copy.append(elem('p','long',b.desc));else if(b.rows){const ul=elem('ul');for(const row of b.rows){const li=elem('li');li.append(elem('b','',row.a));const sub=elem(row.phone?'a':'span','',row.b);if(row.phone){sub.href='tel:+971'+row.b.slice(1);sub.dir='ltr';}li.append(sub);if(row.d)li.append(elem('span','',row.d));ul.append(li);}copy.append(ul);}
 lead.append(poster,copy);const gallery=elem('div','storyGallery');for(const shot of b.shots){const fig=elem('figure'),im=elem('img');im.src=shot.s;im.alt=shot.t;im.loading='lazy';im.decoding='async';fig.append(im,elem('figcaption','',shot.t));gallery.append(fig);}
 const tag=elem('span','pvTag',UI[lang].stamp);copy.prepend(tag);const menu=elem('a','storyMenu',UI[lang].menu);menu.href='../../index.html'+(lang==='en'?'?lang=en':'');story.append(lead,gallery,menu);dialog.setAttribute('aria-label',b.title);
}
function openBook(){if(opening)return;opening=true;focusBefore=document.activeElement;const r=pool.find(p=>p.i===focus);if(!r){opening=false;return;}const rect=r.cover.getBoundingClientRect();buildStory(BOOKS[wrap(focus,N)][lang]);sheet.classList.add('ready');sheet.querySelector('.sheetContent').scrollTop=0;dialog.showModal();document.body.style.overflow='hidden';
 const record={start:performance.now(),frames:[]};stats.open.push(record);const poster=story.querySelector('.poster');poster.style.clipPath='inset(50% 50% 50% 50%)';
 if(reduced.matches){sheet.style.clipPath='none';sheet.style.transform='none';$('close').focus({preventScroll:true});record.end=performance.now();return;}
 const from={t:rect.y,r:innerWidth-rect.right,b:innerHeight-rect.bottom,l:rect.x},tilt=r.tilt;sheet.style.transformOrigin=`${rect.x+rect.width/2}px ${rect.y+rect.height/2}px`;sheet.style.clipPath=`inset(${from.t}px ${from.r}px ${from.b}px ${from.l}px)`;sheet.style.transform=`rotate(${tilt}deg)`;sheetState={start:record.start,record,from,tilt};kick();}
function closeBook(){if(dialog.open)dialog.close();}
$('close').addEventListener('click',closeBook);dialog.addEventListener('close',()=>{document.body.style.overflow='';sheetState=null;opening=false;sheet.style.cssText='';sheet.classList.remove('ready');if(focusBefore&&focusBefore.isConnected)focusBefore.focus({preventScroll:true});else $('open').focus({preventScroll:true});});
let lastLang=-Infinity;$('lang').addEventListener('click',()=>{const t=performance.now();if(t-lastLang<400)return;lastLang=t;lang=lang==='en'?'ar':'en';locale();const u=new URL(location.href);lang==='en'?u.searchParams.set('lang','en'):u.searchParams.delete('lang');history.replaceState(null,'',u);kick();});
$('prev').onclick=()=>select(focus-1);$('next').onclick=()=>select(focus+1);$('open').onclick=openBook;
shelf.addEventListener('pointermove',e=>{hover=e.clientX-dimensions.cx;if(drag&&e.pointerId===drag.id){const distance=e.clientX-drag.x;if(!drag.active&&Math.abs(distance)>8){drag.active=true;shelf.setPointerCapture(e.pointerId);}if(drag.active){position=drag.start-dir*distance/dimensions.pitch;velocity=0;kick();}}kick();});shelf.addEventListener('pointerleave',()=>{hover=null;kick();});
shelf.addEventListener('pointerdown',e=>{if(e.isPrimary&&e.button===0){swallow=false;drag={id:e.pointerId,x:e.clientX,start:position,active:false};}});function finish(e){if(!drag||e.pointerId!==drag.id)return;const active=drag.active;drag=null;hover=null;if(active){swallow=true;select(Math.round(position));setTimeout(()=>{swallow=false;},100);kick();}}shelf.addEventListener('pointerup',finish);shelf.addEventListener('pointercancel',finish);
shelf.addEventListener('wheel',e=>{if(e.ctrlKey)return;const d=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;if(!d)return;e.preventDefault();if(performance.now()-lastWheel<140)return;lastWheel=performance.now();select(focus+Math.sign(d)*dir);},{passive:false});
document.addEventListener('keydown',e=>{if(opening||e.altKey||e.metaKey||e.ctrlKey)return;if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();select(focus+(e.key==='ArrowLeft'?-1:1)*dir);}else if(e.key==='Enter'&&e.target===document.body){e.preventDefault();openBook();}});
locale();seq=performance.now();measure();new ResizeObserver(measure).observe(shelf);reduced.addEventListener('change',()=>{if(reduced.matches){position=focus;velocity=0;}kick();});kick();
