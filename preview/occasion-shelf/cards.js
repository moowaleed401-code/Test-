'use strict';
const $=id=>document.getElementById(id), grid=$('grid'), dialog=$('detail'), sheet=$('sheet'), story=$('story'), ob=$('ob'), flap=$('obSpine'), left=$('obLeft');
const UI={
 ar:{brand:'أنوار لبنان',stamp:'معاينة التصميم',eyebrow:'دليل الضيافة',heading:'كتب المناسبات',deck:'لكل مناسبة كتاب. اضغط على الكتاب لتعرف ما فيه.',open:'افتح الكتاب',close:'إغلاق الكتاب',menu:'تصفّح القائمة كاملةً',lang:'Switch to English'},
 en:{brand:'Anwar Lebanon',stamp:'Design preview',eyebrow:'The hospitality collection',heading:'The Occasion Books',deck:'A book for every occasion. Tap a book to look inside.',open:'Open the book',close:'Close the book',menu:'See the full menu',lang:'التبديل إلى العربية'}
};
const root=document.documentElement, N=BOOKS.length, thumb=p=>'../../'+p;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let lang=new URL(location.href).searchParams.get('lang')==='en'?'en':'ar';
let opening=false, openedAt=0, focusBefore=null, sheetState=null, pageState=null, raf=0;
const stats=window.bookTimings={open:[]};
function elem(tag,c,text){const n=document.createElement(tag);if(c)n.className=c;if(text!=null)n.textContent=text;return n;}
function face(cls,tag){return elem(tag||'span','face '+cls);}
const cards=BOOKS.map((b,i)=>{
 const card=elem('div','card'), stage=elem('button','stage'); stage.type='button';
 const book=elem('span','book'), cover=face('cover'), spine=face('spine'), label=elem('span','spineLabel');
 const shadow=elem('span','shadow'), title=elem('h3'), kicker=elem('p'), cta=elem('span','cta');
 spine.append(label);
 book.append(cover,face('back'),spine,face('fore'),face('edge top'),face('edge bottom'));
 shadow.setAttribute('aria-hidden','true'); stage.append(book,shadow);
 card.append(stage,title,kicker,cta); grid.append(card);
 const r={card,stage,book,cover,label,shadow,title,kicker,cta,i};
 stage.addEventListener('click',()=>openBook(r.i));
 stage.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();openBook(r.i);}});
 return r;
});
function measure(){
 const w=cards[0].card.getBoundingClientRect().width;
 const bw=clamp(Math.round(w*.66),104,206), bh=Math.round(bw*1.46), bd=clamp(Math.round(bw*.2),15,34);
 for(const r of cards){
  const s=r.stage.style;
  s.setProperty('--bw',bw+'px'); s.setProperty('--bh',bh+'px'); s.setProperty('--bd',bd+'px');
  s.setProperty('--hw',(bw/2)+'px'); s.setProperty('--hh',(bh/2)+'px'); s.setProperty('--hd',(bd/2)+'px');
  s.setProperty('--sh',(bh+26)+'px');
 }
}
function paint(r){const b=BOOKS[r.i][lang];
 r.cover.style.backgroundImage='url("'+thumb(b.cover)+'")';
 r.book.style.setProperty('--bind',b.c[0]); r.book.style.setProperty('--dark',b.c[1]);
 r.label.textContent=b.title; r.title.textContent=b.title; r.kicker.textContent=b.kicker;
 r.cta.textContent=UI[lang].open; r.stage.setAttribute('aria-label',UI[lang].open+': '+b.title);
}
function locale(){const l=UI[lang];root.lang=lang;root.dir=lang==='en'?'ltr':'rtl';document.title=l.heading+' | '+l.brand;
 for(const id of ['brand','stamp','eyebrow','heading','deck']) $(id).textContent=l[id];
 $('lang').textContent=lang==='en'?'ع':'EN'; $('lang').lang=lang==='en'?'ar':'en'; $('lang').setAttribute('aria-label',l.lang);
 $('close').setAttribute('aria-label',l.close); for(const r of cards) paint(r); measure();}
const ink=Array.from({length:20},(_,i)=>1+(Math.sin(i*2.39)*.19)+(Math.cos(i*1.28)*.13));
function inkMask(p){return 'polygon('+ink.map((r,i)=>{const a=i/ink.length*Math.PI*2,k=r*(.06+1.7*p);return `${(50+Math.cos(a)*k*60).toFixed(1)}% ${(50+Math.sin(a)*k*60).toFixed(1)}%`;}).join(',')+')';}
function buildPage(b){const l=UI[lang];
 ob.style.setProperty('--bind',b.c[0]); ob.style.setProperty('--dark',b.c[1]);
 flap.replaceChildren(elem('span','spineTitle',b.title));
 const quote=elem('p','quote',b.note), mark=elem('span','mark',l.brand);
 left.replaceChildren(quote,mark);
 story.replaceChildren();
 const tag=elem('span','pvTag',l.stamp);
 const kick=elem('p','eyebrow',b.kicker), h=elem('h2','',b.title), lead=elem('p','lead',b.note);
 story.append(tag,kick,h,lead);
 if(b.desc) story.append(elem('p','long',b.desc));
 else if(b.rows){const ul=elem('ul');for(const row of b.rows){const li=elem('li');li.append(elem('b','',row.a));const sub=elem(row.phone?'a':'span','',row.b);if(row.phone){sub.href='tel:+971'+row.b.slice(1);sub.dir='ltr';}li.append(sub);if(row.d)li.append(elem('span','',row.d));ul.append(li);}story.append(ul);}
 const gallery=elem('div','storyGallery');
 for(const shot of b.shots){const fig=elem('figure'),im=elem('img');im.src=shot.s;im.alt=shot.t;im.loading='lazy';im.decoding='async';fig.append(im,elem('figcaption','',shot.t));gallery.append(fig);}
 story.append(gallery);
 const menu=elem('a','storyMenu',l.menu);menu.href='../../index.html'+(lang==='en'?'?lang=en':'');story.append(menu);
 dialog.setAttribute('aria-label',b.title);
}
function kick(){if(!raf)raf=requestAnimationFrame(tick);}
function openBook(i){if(opening)return;opening=true;focusBefore=document.activeElement;
 const r=cards[i], rect=r.cover.getBoundingClientRect();
 buildPage(BOOKS[i][lang]);
 story.style.clipPath='inset(50% 50% 50% 50%)';
 sheet.classList.add('ready'); sheet.querySelector('.sheetContent').scrollTop=0;
 dialog.showModal(); openedAt=performance.now(); sheet.tabIndex=-1; sheet.focus({preventScroll:true}); document.body.style.overflow='hidden';
 const rec={start:performance.now(),frames:[]}; stats.open.push(rec);
 if(reduced.matches){sheet.style.clipPath='none';sheet.style.transform='none';story.style.clipPath='none';$('close').focus({preventScroll:true});rec.end=performance.now();opening=false;return;}
 const from={t:rect.y,r:innerWidth-rect.right,b:innerHeight-rect.bottom,l:rect.x};
 sheet.style.transformOrigin=`${rect.x+rect.width/2}px ${rect.y+rect.height/2}px`;
 sheet.style.clipPath=`inset(${from.t}px ${from.r}px ${from.b}px ${from.l}px)`;
 sheet.style.transform='rotate(-1.4deg)';
 sheetState={start:rec.start,record:rec,from};
 kick();
}
function animateSheet(now){if(!sheetState)return false;const m=sheetState,t=now-m.start,g=clamp(t/460,0,1),u=1-(1-g)**3;
 if(g<1){const v=1-u;sheet.style.clipPath=`inset(${(m.from.t*v).toFixed(2)}px ${(m.from.r*v).toFixed(2)}px ${(m.from.b*v).toFixed(2)}px ${(m.from.l*v).toFixed(2)}px)`;sheet.style.transform=`rotate(${(-1.4*(1-u)).toFixed(2)}deg)`;}
 else if(!m.grown){m.grown=true;sheet.style.clipPath='none';sheet.style.transform='none';$('close').focus({preventScroll:true});pageState={start:now,record:m.record};}
 if(pageState){const q=clamp((now-pageState.start)/340,0,1);story.style.clipPath=q>=1?'none':inkMask(q);if(q>=1){pageState=null;sheetState=null;m.record.end=now;return false;}return true;}
 return true;}
function tick(now){raf=0;const rec=stats.open.at(-1);if(rec&&!rec.end&&lastFrame)rec.frames.push(now-lastFrame);lastFrame=now;
 const more=animateSheet(now);if(more)kick();else lastFrame=0;}
let lastFrame=0;
function closeBook(){if(dialog.open)dialog.close();}
$('close').addEventListener('click',()=>{if(performance.now()-openedAt<320)return;closeBook();});
dialog.addEventListener('close',()=>{document.body.style.overflow='';sheetState=null;pageState=null;opening=false;sheet.style.cssText='';story.style.clipPath='none';sheet.classList.remove('ready');if(focusBefore&&focusBefore.isConnected)focusBefore.focus({preventScroll:true});});
let lastLang=-Infinity;
$('lang').addEventListener('click',()=>{const t=performance.now();if(t-lastLang<400)return;lastLang=t;lang=lang==='en'?'ar':'en';locale();
 const u=new URL(location.href);lang==='en'?u.searchParams.set('lang','en'):u.searchParams.delete('lang');history.replaceState(null,'',u);});
document.addEventListener('keydown',e=>{if(dialog.open||e.altKey||e.metaKey||e.ctrlKey)return;});
locale();new ResizeObserver(()=>measure()).observe(grid);
