/* ══════════════════════════════════════
   kiosk-app.js — منطق عرض المنيو (للعرض فقط)
   الأدمن بقى في صفحة منفصلة: admin.html
   بيقرا من firebase-app.js (liveState) بدل localStorage
══════════════════════════════════════ */
import {
  liveState, setCallbacks, fetchMenuData, startPolling } from "./firebase-app.js?v=20261208-1";

/* ── بانر إيرور بسيط يظهر على الشاشة (بدل ما الزرار يبقى ميت من غير أي رسالة) ──
   ده مش تصميم نهائي، الهدف بس إننا نشوف أي خطأ JS بعينا على الموبايل من غير
   ما نحتاج نفتح Developer Tools. لو الموقع شغال تمام مش هيظهر خالص. */
let kioskErrorBannerEl = null;
const KIOSK_DEBUG = (() => { try { return new URLSearchParams(location.search).get('debug') === '1'; } catch { return false; } })();
function showKioskError(msg) {
  console.error('[Kiosk error]', msg);
  if (!KIOSK_DEBUG) return; // production: log only, never show internals to customers
  if (!kioskErrorBannerEl) {
    kioskErrorBannerEl = document.createElement('div');
    kioskErrorBannerEl.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:99999;background:#B4231F;color:#fff;padding:12px 16px;border-radius:12px;font-family:Tajawal,sans-serif;font-size:13px;line-height:1.6;box-shadow:0 8px 24px rgba(0,0,0,.35);direction:rtl;text-align:right;';
    document.body.appendChild(kioskErrorBannerEl);
    const closeBtn = document.createElement('div');
    closeBtn.textContent = '✕ إخفاء';
    closeBtn.style.cssText = 'margin-top:8px;font-weight:800;cursor:pointer;opacity:.85;';
    closeBtn.onclick = () => kioskErrorBannerEl.remove() || (kioskErrorBannerEl = null);
    kioskErrorBannerEl.appendChild(closeBtn);
  }
  const textNode = document.createElement('div');
  textNode.textContent = msg;
  kioskErrorBannerEl.insertBefore(textNode, kioskErrorBannerEl.firstChild);
}
window.addEventListener('error', (e) => {
  showKioskError('خطأ في الصفحة: ' + (e?.message || 'غير معروف') + (e?.filename ? ` (${e.filename.split('/').pop()}:${e.lineno})` : ''));
});
window.addEventListener('unhandledrejection', (e) => {
  showKioskError('خطأ في تحميل بيانات: ' + (e?.reason?.message || e?.reason || 'غير معروف'));
});

/* ── تنفيذ آمن لأي دالة بتتنادى من onclick — لو حصل استثناء، هيظهر في
   البانر بدل ما الزرار يفضل "ميت" من غير أي تفسير ── */
function safeInvoke(fn, ...args) {
  try { fn(...args); }
  catch (err) { showKioskError('حصل خطأ: ' + (err?.message || err)); }
}
window.safeInvoke = safeInvoke;

/* ── الساعة ── */
/* الساعتين على الشاشة (الهيدر وشاشة البداية) بيقروا نفس التوقيت: الإمارات.
   التنسيق مباشر بتوقيت المنطقة بدل تحويل نص لتاريخ — التحويل ده مش مضمون على سفاري
   وممكن يطلع Invalid Date أو ياخد توقيت التابلت بدل توقيت الفرع. */
const UAE_TZ = 'Asia/Dubai';
function uaeTimeParts() {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: UAE_TZ, hour: 'numeric', minute: '2-digit', hour12: true }).formatToParts(new Date());
  const pick = t => (parts.find(p => p.type === t) || {}).value || '';
  return { hour: pick('hour'), minute: pick('minute'), pm: /^PM$/i.test(pick('dayPeriod')) };
}
function updateKioskClock() {
  const el = document.getElementById('kioskClock');
  if (!el) return;
  const timeEl = el.querySelector('.kiosk-clock-time');
  const dateEl = el.querySelector('.kiosk-clock-date');
  const t = uaeTimeParts();
  const timeText = 'UAE ' + t.hour + ':' + t.minute + (t.pm ? ' PM' : ' AM');
  const dateText = new Intl.DateTimeFormat('ar-AE', { timeZone: UAE_TZ, day: '2-digit', month: 'short' }).format(new Date());
  if (timeEl) timeEl.textContent = timeText;
  if (dateEl) dateEl.textContent = dateText;
  if (!timeEl && !dateEl) el.textContent = timeText;
}
updateKioskClock();
setInterval(updateKioskClock, 15000);

/* ── صفحاتنا عبر التواصل الاجتماعي: تتبدل زوجيًا تحت الساعة ── */
(function initKioskSocialRotator(){
  const root = document.getElementById('kioskSocialRotator');
  if (!root) return;
  const pairs = Array.from(root.querySelectorAll('.kiosk-social-pair'));
  if (pairs.length < 2) return;
  let index = 0;
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) return;
  setInterval(() => {
    pairs[index].classList.remove('active');
    index = (index + 1) % pairs.length;
    pairs[index].classList.add('active');
  }, 4200);
})();

/* ── تحميل الصور بشكل تدريجي (skeleton) ── */
const EAGER_COUNT = 6; // images in the first screenful are not lazy-loaded
const CAT_FALLBACK = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='260' viewBox='0 0 400 260'%3E%3Crect width='400' height='260' fill='%23EAD9C5'/%3E%3Ccircle cx='200' cy='110' r='40' fill='%23D4A830' opacity='0.3'/%3E%3Ctext x='200' y='165' text-anchor='middle' font-family='sans-serif' font-size='13' fill='%23B07040'%3Eلا توجد صورة%3C/text%3E%3C/svg%3E";

/* ── تصغير/ضغط الصور تلقائيًا عن طريق Cloudinary وقت العرض ──
   المشكلة الأصلية: الصور بترفع بحجمها الأصلي من الموبايل (ممكن تكون كذا
   ميجا وأبعاد ضخمة)، وبتتحمّل بنفس الحجم ده حتى لو هي كارت صغير 300px.
   الدالة دي بتضيف باراميتر في رابط Cloudinary نفسه (بدون رفع صورة جديدة
   وبدون أي تغيير في الأدمن) يخلي Cloudinary:
   - يحوّل الصورة لصيغة أخف تلقائيًا (WebP/AVIF) حسب المتصفح — f_auto
   - يختار أفضل جودة ممكنة بأقل حجم ملف — q_auto
   - يصغّر الصورة لعرض مناسب لمكان عرضها فعليًا على الشاشة — w_...
   لو الرابط مش من Cloudinary أصلاً (زي صورة الهيرو المرفوعة على GitHub)،
   الدالة بترجّع الرابط زي ما هو من غير تغيير. */
/* بعض الصور اللي جاية من إعدادات الموقع مرفوعة على GitHub (raw.githubusercontent) مش على
   كلاوديناري، فمفيش أي تصغير على الرابط نفسه — يعني الصورة بتتحمل بحجمها الأصلي (وصلت 2.5 ميجا).
   الخريطة دي بتحوّل الرابط القديم لنسخة مضغوطة مرفوعة على كلاوديناري، وبعدها cldOptimize
   بيضيف f_auto,q_auto,w_ عليها زي أي صورة تانية. لو الصورة اتغيرت: سطر واحد هنا وبس. */
const REMOTE_IMAGE_MAP = {
  'https://raw.githubusercontent.com/anwarlebanonbakery/bakery-images/main/file_000000000ca481f4984eeedbbedbf2c1.png':
  'https://res.cloudinary.com/equ8tj7v/image/upload/v1796851416/anwar-lebanon/rrnbqsd26ebplpuhql6g.webp'
};
function mapRemoteImage(u) { return (u && REMOTE_IMAGE_MAP[u]) || u; }

function cldOptimize(url, width) {
  if (!url || typeof url !== 'string') return url;
  url = mapRemoteImage(url);
  const marker = '/image/upload/';
  const idx = url.indexOf(marker);
  if (idx === -1) return url; // مش رابط Cloudinary — رجّعيه زي ما هو
  const before = url.slice(0, idx + marker.length);
  const after = url.slice(idx + marker.length);
  if (/^f_auto,q_auto/.test(after)) return url; // already optimised — never stack transformations
  const t = ['f_auto', 'q_auto'];
  if (width) t.push(`w_${width}`, 'c_limit');
  return `${before}${t.join(',')}/${after}`;
}
window.cldOptimize = cldOptimize; // لازم يبقى متاح عالميًا عشان onclick المكتوب كـ نص (inline) يقدر ينادي عليه

/* ── صور الأقسام من الريبو (Moo، ٧ ديسمبر ٢٠٢٦) ──
   الصور الجديدة محفوظة جوه الريبو في img/cat، وبنستبدل بيها صور كلاودنري القديمة
   للأقسام اللي ليها صورة جديدة. المفتاح اسم القسم بالعربي زي ما هو محفوظ في البيانات،
   مش الـid، عشان الخريطة تفضل شغالة لو الـid اتغير.
   «الحلويات الشرقية» (شغل Moo بنفسه) مش في الخريطة. */
const REPO_CAT_IMAGES = {
  'قوالب الكيك': 'cakes',
  'تشكيلة شوكولاتة': 'chocolate',
  'المشروبات والتحلية': 'drinks',
  'فطائر ومعجنات': 'fatayer',
  'فطير مشلتت': 'feteer',
  'نواشف': 'nawashif',
  'المكسرات': 'nuts',
  'عروضنا': 'offers',
  'مواد غذائية': 'pantry',
  'البيتزا': 'pizza',
  'حلويات غربية': 'western'
};
function repoCatSlug(cat) {
  return REPO_CAT_IMAGES[String((cat && cat.name) || '').trim()] || '';
}
/* ── صور الأقسام بالإنجليزي (١ يناير ٢٠٢٧) ──
   نفس رسمة كل قسم بالظبط — نفس الأخضر ونفس العنوان في مكانه — بس العنوان إنجليزي
   جوّه الصورة نفسها، مش مكتوب فوقها. ملفات مستقلة جانب العربية في img/cat،
   والعربي ما بيتغيّرش خالص ولا بيتحمّل أي ملف إنجليزي وهو في وضع العربي. */
const CAT_ART_EN = {
  'الحلويات الشرقية': 'oriental',
  'فطائر ومعجنات': 'fatayer',
  'قوالب الكيك': 'cakes',
  'حلويات غربية': 'western',
  'تشكيلة شوكولاتة': 'chocolate',
  'البيتزا': 'pizza',
  'فطير مشلتت': 'feteer',
  'نواشف': 'nawashif',
  'المكسرات': 'nuts',
  'مواد غذائية': 'pantry',
  'عروضنا': 'offers',
  'المشروبات والتحلية': 'drinks'
};
function catArtIsEn() {
  try { if (window.AnwarI18n && window.AnwarI18n.lang) return window.AnwarI18n.lang === 'en'; } catch (e) {}
  return document.documentElement.lang === 'en';
}
function catArtEnUrl(cat, kind) {
  const slug = CAT_ART_EN[String((cat && cat.name) || '').trim()];
  return slug ? `img/cat/${slug}-en-${kind === 'banner' ? '2200x934' : '500x375'}.webp` : '';
}
function catCardArUrl(cat) {
  const slug = repoCatSlug(cat);
  return slug ? avifUrl(`img/cat/${slug}-500x375.webp`) : cldOptimize((cat && cat.imageUrl) || '', 500);
}
function catBannerArUrl(cat) {
  const slug = repoCatSlug(cat);
  return slug ? avifUrl(`img/cat/${slug}-2200x934.webp`) : cldOptimize((cat && (cat.bannerImageUrl || cat.imageUrl)) || '', 900);
}
/* أول ما اللغة تتحوّل إنجليزي بنبدأ نحمّل صور الأقسام الإنجليزية قبل إعادة الرسم،
   فالكروت ما بتفضلش فاضية مستنية التحميل. */
let catArtEnWarmed = false;
function warmCatArtEn() {
  if (catArtEnWarmed || !catArtIsEn()) return;
  catArtEnWarmed = true;
  Object.keys(CAT_ART_EN).forEach(function (name) {
    const im = new Image();
    im.src = `img/cat/${CAT_ART_EN[name]}-en-500x375.webp`;
  });
}
catArtEnWarmed = false;
try { document.addEventListener('anwar:lang', function () { try { warmCatArtEn(); } catch (e) {} }); } catch (e) {}
/* ═══ AVIF: نفس الصورة بصيغة أخف (٢٠ ديسمبر) ═══
   الصور اللي بتتبني في HTML بتلف في <picture> و<source type="image/avif">، والمتصفح
   اللي مابيفهمهاش بينزل الـWebP زي الأول. والصور اللي بتتحط بـ.src بتتحوّل للـAVIF
   وقت التشغيل بعد اختبار دعم المتصفح. الرقم اللي بيتحمل بيقل ٣٥٪ في المتوسط. */
const AVIF_OK = (function () {
  try { const c = document.createElement('canvas'); c.width = c.height = 1;
    return c.toDataURL('image/avif').indexOf('data:image/avif') === 0; } catch (e) { return false; }
})();
function avifUrl(u) {
  return (AVIF_OK && typeof u === 'string' && /\.webp(\?|$)/.test(u)) ? u.replace(/\.webp/, '.avif') : u;
}
function avifDeep(o) {
  if (typeof o === 'string') return avifUrl(o);
  if (Array.isArray(o)) return o.map(avifDeep);
  if (o && typeof o === 'object') { const r = {}; Object.keys(o).forEach(k => { r[k] = avifDeep(o[k]); }); return r; }
  return o;
}
function avifPic(webpUrl, imgHTML) {
  if (!/\.webp(\?|$)/.test(webpUrl)) return imgHTML;
  return '<picture class="pic-avif"><source type="image/avif" srcset="' + escapeHtml(webpUrl.replace(/\.webp/, '.avif')) + '">' + imgHTML + '</picture>';
}
/* كارت القسم: 4:3 — 250×188 (1×) و500×375 (2×) من نفس الصورة */
function catImgAttrs(cat) {
  /* الإنجليزي: صورة القسم الإنجليزية بنفس مقاس ٤:٣، والعربي زي ما هو بالظبط */
  const enUrl = catArtEnUrl(cat, 'card');
  if (enUrl && catArtIsEn()) return ` src="${escapeHtml(enUrl)}" width="500" height="375"`;
  const slug = repoCatSlug(cat);
  if (!slug) return ` src="${escapeHtml(cldOptimize((cat && cat.imageUrl) || '', 500))}"`;
  /* صورة واحدة عادية بـsrc مباشر وبدون srcset: التابلت القديم في المحل كان بيسيب
     الكروت فاضية مع الـsrcset/التحميل المتأخر، والـ١٨٢ كيلو مش مستاهلة. */
  return ` src="img/cat/${slug}-500x375.webp" width="500" height="375"`;
}
/* لو المنتج مش ليه صورة، الكارت بياخد صورة القسم */
function catCardImage(cat) {
  const enUrl = catArtEnUrl(cat, 'card');
  if (enUrl && catArtIsEn()) return enUrl;
  return catCardArUrl(cat);
}
/* بانر صفحة القسم */
function catHeaderImage(cat, width) {
  const enUrl = catArtEnUrl(cat, 'banner');
  if (enUrl && catArtIsEn()) return avifUrl(enUrl);
  return catBannerArUrl(cat);
}

/* ── Skeleton: كروت رمادية بنفس مقاسات الكروت الحقيقية لحد ما البيانات توصل ── */
function showGridSkeleton(el, count, opts) {
  if (!el) return;
  const n = count || 8;
  const cards = Array.from({ length: n }, () => (
    '<div class="sk-card">' +
      '<div class="sk-media ds-skeleton"></div>' +
      '<div class="sk-line ds-skeleton"></div>' +
      '<div class="sk-line short ds-skeleton"></div>' +
    '</div>'
  )).join('');
  const asChildren = !!(opts && opts.children);
  el.innerHTML = asChildren ? cards : '<div class="sk-grid">' + cards + '</div>';
}
window.showGridSkeleton = showGridSkeleton;

function applyPublicSeo(settings) {
  const c = settings || {};
  const title = String(c.title || 'أنوار لبنان — Bakery & Sweets');
  const description = String(c.description || 'أنوار لبنان للمخبوزات والحلويات والعروض.');
  document.title = title;
  const set = (sel, value) => { const el = document.querySelector(sel); if (el && value != null) el.setAttribute('content', String(value)); };
  set('#metaDescription', description);
  set('#metaKeywords', c.keywords || '');
  set('#metaThemeColor', c.themeColor || '#0A3626');
  set('#metaOgTitle', title);
  set('#metaOgDescription', description);
  if (c.ogImage) set('#metaOgImage', c.ogImage);
  let ld = document.getElementById('siteJsonLd');
  if (!ld) { ld = document.createElement('script'); ld.type='application/ld+json'; ld.id='siteJsonLd'; document.head.appendChild(ld); }
  ld.textContent = JSON.stringify({
    '@context':'https://schema.org', '@type':'Bakery', name:c.siteName || 'أنوار لبنان Bakery & Sweets',
    description, image:c.ogImage ? [c.ogImage] : undefined
  });
}


function setupImageLoading(img, fallback) {
  const wrap = img.parentElement;
  const done = () => {
    img.classList.add('img-loaded');
    // per-card wrappers are rebuilt with every render, so it is safe to mark them (stops the shimmer animation)
    if (wrap && wrap.matches && wrap.matches('.prod-img-wrap,.cat-img-wrap,.gallery-item')) wrap.classList.add('img-ready');
  };
  const fail = () => {
    // 1) the optimised Cloudinary URL failed → retry ONCE with the original (untransformed) URL
    const cur = img.currentSrc || img.src;
    if (!img.dataset.retried && cur && cur !== fallback) {
      const raw = cur.replace(/\/image\/upload\/f_auto,q_auto[^/]*\//, '/image/upload/');
      if (raw !== cur) {
        img.dataset.retried = '1';
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', fail, { once: true });
        img.src = raw;
        return;
      }
    }
    // 2) قبل المربّع الفاضي: لو العنصر مسجّل بديل عربي (هيرو القسم الإنجليزي مش موجود في الريبو)
    //    بنستخدمه بدل ما نعرض "الصورة غير متاحة" (مراجعة 2027-01-01)
    if (img.dataset.fbAr && !img.dataset.fbArUsed && img.getAttribute('src') !== img.dataset.fbAr) {
      img.dataset.fbArUsed = '1';
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', fail, { once: true });
      img.src = img.dataset.fbAr;
      return;
    }
    // 3) still failing → neat placeholder, never a broken-image icon
    if (img.src !== fallback) img.src = fallback;
    done();
  };
  if (img.complete && img.naturalWidth > 0) done();
  else if (img.complete) fail();
  else { img.addEventListener('load', done, { once: true }); img.addEventListener('error', fail, { once: true }); }
}

/* ── مؤشر "المزيد بالأسفل" ── */
let scrollTicking = false;
const scrollMoreIndicatorEl = document.getElementById('scrollMoreIndicator');
const viewHomeEl = document.getElementById('view-home');
function checkScrollIndicator() {
  if (!scrollMoreIndicatorEl) return;
  const atBottom = (window.innerHeight + window.scrollY) >= (document.documentElement.scrollHeight - 24);
  const homeActive = viewHomeEl.classList.contains('active');
  scrollMoreIndicatorEl.classList.toggle('show', homeActive && !atBottom);
}
window.addEventListener('scroll', () => {
  if (!scrollTicking) { scrollTicking = true; requestAnimationFrame(() => { checkScrollIndicator(); scrollTicking = false; }); }
}, { passive: true });
window.addEventListener('resize', checkScrollIndicator, { passive: true });

let gridResizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(gridResizeTimer);
  gridResizeTimer = setTimeout(() => {
    // في وضع الأقسام الفرعية بيبقى فيه أكتر من grid جوا الصفحة، كل واحد بعدد أصنافه
    document.querySelectorAll('#products-grid .products-grid').forEach(g => {
      fitGridColumns(g, g.children.length, 220);
    });
  }, 200);
}, { passive: true });

/* ══════════════════════════════════════
   عرض الصفحة الرئيسية (الأقسام)
══════════════════════════════════════ */
const fallbackImg = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='300' viewBox='0 0 400 300'%3E%3Crect width='400' height='300' fill='%23F5EDE3'/%3E%3Ccircle cx='200' cy='120' r='45' fill='%23EAD9C5'/%3E%3C/svg%3E"; /* بديل محايد بدون أي نص: ممنوع "الصورة غير متاحة" تظهر للزائر (مراجعة 2027-01-01) */


/* ── Homepage Hero — driven by siteSettings/hero with safe defaults ── */
function heroRgba(hex, opacity) {
  const h = String(hex || '#08100c').replace('#','');
  const full = h.length === 3 ? h.split('').map(x=>x+x).join('') : h.padEnd(6,'0').slice(0,6);
  const r=parseInt(full.slice(0,2),16)||0,g=parseInt(full.slice(2,4),16)||0,b=parseInt(full.slice(4,6),16)||0;
  return `rgba(${r},${g},${b},${Math.max(0,Math.min(1,Number(opacity)||0))})`;
}
function heroOverlayStyle(o) {
  if (!o?.enabled) return 'transparent';
  const color=heroRgba(o.color,o.opacity), transparent=heroRgba(o.color,0), type=o.type||'linear';
  if(type==='solid') return color;
  if(type==='radial') return `radial-gradient(circle at 50% 50%, ${color} 0%, ${transparent} 100%)`;
  return `linear-gradient(${o.direction||'to-bottom'}, ${transparent} 45%, ${color} 100%)`;
}
function renderHero() {
  const hero=document.getElementById('menuHero');
  if(!hero) return;
  const c=liveState.heroSettings || {};
  const o=c.overlay || {};
  const content=c.content || {};
  const logo=c.logo || {};
  const pos=c.contentPosition || {};
  const typo=c.typography || {};
  const anim=c.animation || {};
  const bg=document.getElementById('menuHeroBg'), overlay=document.getElementById('menuHeroOverlay'), glow=document.getElementById('menuHeroGlow'), contentEl=document.getElementById('menuHeroContent');
  hero.classList.toggle('hero-disabled', c.enabled === false);
  if (renderHeroSlider(hero)) return;           // admin-managed slider active → legacy single-image hero stays untouched underneath
  if (renderHeroRotator(hero)) return;          // coded rotator (fixed green + changing plate + live text) owns the hero
  /* الهيرو الحالي (٤ حالات) مبني في HTML/CSS وبيغطّي على خلفية الهيرو القديمة (display:none)،
     فمش بنرسم ولا بنقيس صورتها: كانت بتنزّل ~٣٣٠ كيلو كل تحميل من غير ما تظهر أبدًا. */
  if (hero.classList.contains('hero-states-on')) return;
  const imageFit = ['cover','contain','fill'].includes(c.imageFit) ? c.imageFit : 'contain';
  hero.classList.toggle('hero-fit-contain', imageFit === 'contain');
  hero.classList.toggle('hero-fit-cover', imageFit === 'cover');
  hero.classList.toggle('hero-fit-fill', imageFit === 'fill');
  hero.style.setProperty('--hero-h-mobile', `${Number(c.heightMobile||320)}px`);
  hero.style.setProperty('--hero-h-desktop', `${Number(c.heightDesktop||340)}px`);
  hero.style.setProperty('--hero-bg-x', `${Number(c.backgroundPositionX ?? 50)}%`);
  hero.style.setProperty('--hero-bg-y', `${Number(c.backgroundPositionY ?? 0)}%`);

  // Contain + fixed height creates the big empty/green letterbox shown on mobile.
  // Instead, measure the real image and make the Hero use the same aspect ratio.
  const heroOptimizedUrl = c.imageUrl ? cldOptimize(String(c.imageUrl), 1400) : '';
  if (imageFit === 'contain' && c.imageUrl) {
    const heroUrl = heroOptimizedUrl;
    const alreadyMeasured = hero.dataset.heroContainUrl === heroUrl && hero.style.getPropertyValue('--hero-image-aspect');
    hero.dataset.heroContainUrl = heroUrl;
    const probe = alreadyMeasured ? null : new Image(); // same URL already measured → no second Image() at all
    if (probe) {
    probe.onload = () => {
      if (hero.dataset.heroContainUrl !== heroUrl) return;
      if (probe.naturalWidth > 0 && probe.naturalHeight > 0) {
        hero.style.setProperty('--hero-image-aspect', `${probe.naturalWidth} / ${probe.naturalHeight}`);
        document.documentElement.style.setProperty('--hero-image-aspect', `${probe.naturalWidth} / ${probe.naturalHeight}`);
      }
    };
    probe.onerror = () => {
      if (hero.dataset.heroContainUrl === heroUrl) hero.style.setProperty('--hero-image-aspect', '16 / 9');
      if (hero.dataset.heroContainUrl === heroUrl) document.documentElement.style.setProperty('--hero-image-aspect', '16 / 9');
    };
    probe.src = heroUrl;
    }
  } else {
    delete hero.dataset.heroContainUrl;
    hero.style.removeProperty('--hero-image-aspect');
  }

  /* site pages read the same ratio from :root so their hero matches the home hero */
  const heroAspectNow = hero.style.getPropertyValue('--hero-image-aspect');
  if (heroAspectNow) document.documentElement.style.setProperty('--hero-image-aspect', heroAspectNow);
  try { if (heroOptimizedUrl) localStorage.setItem('anwarHeroUrl', heroOptimizedUrl); } catch (e) {}
  if(bg){
    bg.style.backgroundImage = heroOptimizedUrl ? `url(${JSON.stringify(heroOptimizedUrl)})` : 'none';
    bg.style.backgroundPosition = imageFit === 'contain' ? 'center center' : `${Number(c.backgroundPositionX ?? 50)}% ${Number(c.backgroundPositionY ?? 0)}%`;
    bg.style.backgroundSize = imageFit === 'fill' ? '100% 100%' : (imageFit === 'contain' ? '100% 100%' : 'cover');
    const zoomEnabled = anim.imageZoom === true && imageFit !== 'contain';
    bg.classList.toggle('hero-zoom-on', zoomEnabled);
    bg.classList.toggle('hero-zoom-off', !zoomEnabled);
    // Hard reset: if Zoom is switched OFF after an animation already ran,
    // never allow the previous transform/fill-mode to leave the image enlarged.
    if (!zoomEnabled) {
      bg.style.animation = 'none';
      bg.style.transform = 'none';
      bg.style.willChange = 'auto';
    } else {
      bg.style.animation = '';
      bg.style.transform = '';
      bg.style.willChange = 'transform';
    }
  }
  if(overlay) overlay.style.background=heroOverlayStyle(o);
  if(glow) glow.style.display=anim.glow===false?'none':'';
  if(contentEl){
    const h=pos.horizontal==='left'?12:pos.horizontal==='center'?50:pos.horizontal==='right'?88:Number(pos.x??88);
    const v=pos.vertical==='top'?14:pos.vertical==='center'?50:pos.vertical==='bottom'?86:Number(pos.y??86);
    contentEl.style.left=`${h}%`; contentEl.style.top=`${v}%`; contentEl.style.transform='translate(-50%,-50%)';
    contentEl.classList.toggle('hero-content-noanim', anim.contentReveal===false);
    const hasVisibleContent = logo.enabled !== false || !!content.title || !!content.tagline || !!content.since;
    contentEl.classList.toggle('hero-content-empty', !hasVisibleContent);
  }
  const img=document.getElementById('menuHeroLogo');
  if(img){ img.src=(logo.url && logo.url!=='logo.png') ? logo.url : 'img/logo-256.webp'; img.style.width=`${Number(logo.size||108)}px`; img.style.height=`${Number(logo.size||108)}px`; img.style.display=logo.enabled===false?'none':''; }
  const name=document.getElementById('menuHeroName'); if(name){name.textContent=content.title||'';name.style.fontSize=`clamp(42px, ${Math.min(15,Math.max(9,Number(typo.titleSize||62)/6))}vw, ${Number(typo.titleSize||62)}px)`;name.style.display=content.title?'block':'none';}
  const tagline=document.getElementById('menuHeroTagline'); if(tagline){tagline.textContent=content.tagline||'';tagline.style.fontSize=`${Number(typo.taglineSize||15)}px`;tagline.style.display=content.tagline?'block':'none';}
  const since=document.getElementById('menuHeroSince'); if(since){since.textContent=content.since||'';since.style.fontSize=`${Number(typo.sinceSize||12)}px`;since.style.display=content.since?'flex':'none';}
  const preload=document.getElementById('heroPreload'); if(preload && heroOptimizedUrl && !document.querySelector('#menuHero .hero-state') && preload.href!==heroOptimizedUrl) preload.href=heroOptimizedUrl;
}

function countLabelHtml(cat){ const l = countLabel(cat); return l.charAt(0) === String.fromCharCode(60) ? l : escapeHtml(l); }
function countLabel(cat) {
  if (cat.displayType === 'image') return '<svg class="hg-ic" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/></svg> اضغط لعرض المنيو';
  if (cat.displayType === 'gallery') return '<svg class="hg-ic" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4.5" width="18" height="15" rx="3"/><circle cx="8.6" cy="9.8" r="1.5"/><path d="M21 15.2l-4.6-4.6-5.6 5.6"/></svg> معرض الصور';
  if (cat.displayType === 'offers') return '<svg class="hg-ic" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="8" width="18" height="13" rx="2"/><path d="M2 8h20v3.6H2zM12 11.6V21"/><path d="M12 8S8.6 7 8.6 5.3A1.85 1.85 0 0 1 12 4a1.85 1.85 0 0 1 3.4 1.3C15.4 7 12 8 12 8z"/></svg> عروضنا';
  const n = (liveState.products[cat.id] || []).length;
  /* العدد بالعربي: صنف واحد / صنفان / 3–10 أصناف / 11 وطالع صنف */
  if (n === 1) return 'صنف واحد';
  if (n === 2) return 'صنفان';
  return n + (n >= 3 && n <= 10 ? ' أصناف' : ' صنف');
}

/* ── تقسيم الأعمدة ديناميكيًا حسب المساحة وعدد العناصر (يمنع صف أخير فاضي) ──
   ملحوظة: من موبايل لحد آخر مقاس آيباد (لغاية 1499px) الـCSS هو اللي بيتحكم
   في عدد الأعمدة (3 بورتريه / 4 لاندسكيب) — الدالة دي بتشتغل بس على الديسك
   توب الحقيقي (1500px فأكتر) عشان الجافاسكريبت مايكتبش فوق الـCSS ويبهدل
   الشبكة لما الآيباد يتلف. */
function fitGridColumns(grid, itemCount, minCardPx) {
  if (!grid || itemCount === 0) return;
  if (window.innerWidth < 1500) { grid.style.gridTemplateColumns = ''; return; } // موبايل + آيباد: سيب الـ CSS الثابت
  const cs = getComputedStyle(grid);
  const gap = parseFloat(cs.columnGap) || 20;
  const innerWidth = grid.clientWidth - parseFloat(cs.paddingLeft || 0) - parseFloat(cs.paddingRight || 0);
  let maxCols = Math.max(1, Math.floor((innerWidth + gap) / (minCardPx + gap)));
  maxCols = Math.min(maxCols, itemCount);
  const minCols = Math.min(maxCols, 2);

  // دوري على عدد أعمدة يقسم العدد بالظبط (صفر فراغ)، وإلا اختاري اللي بيسيب أقل فراغ في الصف الأخير
  let best = maxCols;
  let bestGapSlots = (maxCols - (itemCount % maxCols)) % maxCols;
  for (let cols = maxCols; cols >= minCols; cols--) {
    const remainder = itemCount % cols;
    const gapSlots = remainder === 0 ? 0 : cols - remainder;
    if (gapSlots < bestGapSlots) { best = cols; bestGapSlots = gapSlots; }
    if (gapSlots === 0) { best = cols; bestGapSlots = 0; break; }
  }
  grid.style.gridTemplateColumns = `repeat(${best}, 1fr)`;
}

/* ══════════════════════════════════════
   HOME GRID — chips bar + dish cards (mirrors the "Our New Menu" reference)
   • bar: search chip + "All" + one chip per category
   • "All": one card per category showing a dish from that category (admin can pick which)
   • a category chip: every dish of that category
   • tapping a dish card opens the dish page
   Settings come from siteSettings/hero → homeGrid (Admin → الإعدادات → شبكة الرئيسية)
══════════════════════════════════════ */
let homeSearchOpen = false;
const HG_NON_MENU = ['image', 'gallery', 'offers'];
function homeGridCfg() { return (liveState.heroSettings && liveState.heroSettings.homeGrid) || {}; }
function isMenuCat(cat) { return !!cat && HG_NON_MENU.indexOf(cat.displayType) === -1; }
function pickDish(cat) {
  const list = (liveState.products[cat.id] || []).filter(Boolean);
  if (!list.length) return null;
  const fid = (homeGridCfg().featured || {})[String(cat.id)];
  const named = list.filter(p => p.name && String(p.name).trim());
  const pool = named.length ? named : list;
  return (fid && list.find(p => String(p.id) === String(fid))) || pool.find(p => p.imageUrl) || pool[0];
}
function dishPriceHTML(p) {
  let v = null;
  if (p && p.price !== undefined && p.price !== null && p.price !== '') v = p.price;
  else if (p && p.sizePrices && p.sizePrices.length) {
    const nums = p.sizePrices.map(x => parseFloat(x && x.price)).filter(n => !isNaN(n));
    if (nums.length) v = Math.min.apply(null, nums);
  }
  return v === null ? '<span class="hg-dash">—</span>' : `<small>AED</small> <b>${escapeHtml(v)}</b>`;
}
function hgGoHTML() {
  return `<span class="hg-go" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></span>`;
}
function hgDishCard(p, cat, catIdx, prodIdx, i, withTag) {
  const name = escapeHtml(nameFor(p));
  const lazy = i < EAGER_COUNT ? 'eager' : 'lazy';
  const heroId = String(p.id != null ? p.id : 'p' + i);
  const tag = withTag && cat.name ? `<span class="hg-tag">${escapeHtml(cat.name)}</span>` : '';
  return `<div class="hg-card" style="--i:${i}" role="link" tabindex="0" data-cat-idx="${catIdx}" data-prod-idx="${prodIdx}" data-hero-id="${escapeHtml(heroId)}">
    <div class="hg-media"><img class="hg-img" src="${escapeHtml(p.imageUrl ? cldOptimize(p.imageUrl, 500) : catCardImage(cat))}" alt="${name}" loading="${lazy}" decoding="async"/>${hgGoHTML()}</div>
    <div class="info"><div class="name">${name}</div><div class="price">${dishPriceHTML(p)}${tag}</div></div>
  </div>`;
}
function hgCategoryCard(cat, catIdx, i) {
  const name = escapeHtml(cat.name || '');
  const lazy = i < EAGER_COUNT ? 'eager' : 'lazy';
  const heroId = 'cat-' + String(cat.id != null ? cat.id : catIdx);
  return `<div class="hg-card" style="--i:${i}" role="link" tabindex="0" data-cat-idx="${catIdx}" data-hero-id="${escapeHtml(heroId)}">
    <div class="hg-media">${avifPic(catCardImage(cat), `<img class="hg-img"${catImgAttrs(cat)} alt="${name}" loading="${lazy}" decoding="async"/>`)}${hgGoHTML()}</div>
    <div class="info"><div class="name">${name}</div><div class="price hg-count">${countLabelHtml(cat)}</div></div>
  </div>`;
}
function openCategoryCard(cat) {
  if (!cat) return;
  if (cat.displayType === 'image') safeInvoke(openImageMenu, cldOptimize(String(cat.menuImageUrl || ''), 1400), String(cat.name || ''));
  else safeInvoke(openCategory, String(cat.id || ''));
}
function renderHomeChips() {
  const bar = document.getElementById('homeBar'), box = document.getElementById('homeChips');
  const searchRow = document.getElementById('homeSearch');
  const cfg = homeGridCfg();
  const searchOn = cfg.showSearch !== false, chipsOn = cfg.showChips !== false;
  const input = document.getElementById('homeSearchInput');
  if (searchRow) searchRow.hidden = !(searchOn && (homeSearchOpen || (input && input.value)));
  if (!bar || !box) return;
  bar.hidden = !(chipsOn || searchOn);
  const shortcuts = chipsOn ? liveState.categories.map((cat, ci) => {
    const d = isMenuCat(cat) ? pickDish(cat) : null;
    if (!d) return '';
    const pi = (liveState.products[cat.id] || []).indexOf(d);
    const label = _isEn() ? (String(d.nameEn || d.name || '').trim() || String(cat.nameEn || cat.name || '').trim()) : (String(d.name || d.nameEn || '').trim() || String(cat.name || '').trim());
    if (!label) return '';
    const thumb = d.imageUrl ? `<img class="hb-thumb" src="${escapeHtml(cldOptimize(d.imageUrl, 96))}" alt="" loading="lazy" decoding="async"/>` : '';
    return `<button class="hb-chip hb-prod" type="button" data-cat-idx="${ci}" data-prod-idx="${pi}" title="${escapeHtml(String(cat.name || ''))}">${thumb}<span class="hb-label">${escapeHtml(label)}</span></button>`;
  }).join('') : '';
  /* صف الشرائح: زرار البحث وخانة البحث أبناء مباشرين للصف، والشرائح في حاوية لوحدها
     (display:contents) عشان إعادة الرسم متلمسش خانة البحث وهي مفتوحة أو متفوّسة.
     الشريط بيفتح جوه الصف نفسه كبيل صغير جنب زرار البحث، مش صف كبير تحت الأقسام (Moo, Dec 6 2026). */
  let list = box.querySelector('.hb-chiplist');
  if (!list) { list = document.createElement('div'); list.className = 'hb-chiplist'; box.appendChild(list); }
  let sbtn = box.querySelector('.hb-chip.hb-search');
  if (searchOn && !sbtn) {
    box.insertAdjacentHTML('afterbegin', '<button class="hb-chip hb-search" type="button" aria-label="بحث"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg></button>');
    sbtn = box.firstElementChild;
  } else if (!searchOn && sbtn) { sbtn.remove(); sbtn = null; }
  if (sbtn) {
    sbtn.classList.toggle('open', homeSearchOpen);
    sbtn.setAttribute('aria-expanded', homeSearchOpen ? 'true' : 'false');
  }
  /* قبل ما الأصناف توصل: شرائح فاضية بنفس الارتفاع، عشان الجدول ما ينزلش لما الداتا تجي (Moo, Dec 13) */
  if (chipsOn && !liveState.categories.length) {
    const skel = '<button class="hb-chip hb-skel" type="button" tabindex="-1" aria-hidden="true" disabled><span class="hb-skel-dot"></span><span class="hb-skel-bar"></span></button>';
    list.innerHTML = new Array(9).fill(skel).join('');
  } else {
    list.innerHTML = shortcuts;
  }
  /* سهم الشريط بيتحدّث بعد ما الشرائح تترسم (Moo, Dec 10 2026) */
  if (window.__hbMore) setTimeout(window.__hbMore.update, 60);
  /* البيل بيفتح على الناحية التانية من زرار البحث (Moo, Dec 6 2026) */
  if (searchRow && !searchRow.hidden && sbtn && searchRow.previousElementSibling !== sbtn) sbtn.after(searchRow);
}
function hgCatCard(cat, idx, i) {
  const name = escapeHtml(cat.name || '');
  const lazy = i < EAGER_COUNT ? 'eager' : 'lazy';
  return `<div class="cat-card${cat.wide ? ' wide' : ''}" style="--i:${i}" role="link" tabindex="0" data-cat-idx="${idx}" data-hero-id="cat-${escapeHtml(String(cat.id != null ? cat.id : idx))}">
    <div class="cat-img-wrap">${avifPic(catCardImage(cat), `<img class="cat-img"${catImgAttrs(cat)} alt="${name}" loading="${lazy}" decoding="async"/>`)}<div class="cat-img-overlay"></div></div>
    <div class="cat-body"><div class="cat-name">${name}</div><div class="cat-meta"><div class="cat-count">${escapeHtml(countLabel(cat))}</div><div class="cat-arrow" aria-hidden="true">←</div></div></div>
  </div>`;
}
/* Home: the categories live in the page grid; the top bar holds search + one product shortcut per category. */
/* Stagger reveal مرة واحدة عند أول فتح للرئيسية — مش مع كل بحث أو إعادة رسم،
   عشان الكروت متتحركش في وش الزبون وهو بيكتب (Moo, Dec 6 2026). */
let hgStaggerDone = false;
function staggerHomeGrid(grid) {
  if (hgStaggerDone || !grid) return;
  hgStaggerDone = true;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  grid.classList.add('hg-stagger');
}
function renderHomeGrid() {
  const grid = document.getElementById('homeGrid');
  if (!grid) return;
  renderHomeChips();
  grid.innerHTML = liveState.categories.map((cat, idx) => hgCategoryCard(cat, idx, idx)).join('') || '<div class="hg-empty">لا توجد أقسام بعد — انتظر لحظة وحاول مرة أخرى</div>';
  grid.querySelectorAll('.hg-img').forEach(img => setupImageLoading(img, CAT_FALLBACK));
  renderPromoBanner();
  runHomeSearch();
  staggerHomeGrid(grid);
}

/* One delegated listener (no inline handlers → CSP-safe). */
/* Chip tap: open the category that holds the product, scroll to it and give
   it a light shake so the visitor lands on the exact item they tapped
   (Moo, Dec 6 2026). */
function hgHighlightProduct(id) {
  if (id == null) return;
  const safe = String(id).replace(/[^\w-]/g, '');
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const card = document.querySelector('#view-inner .prod-card[data-hero-id="' + safe + '"]');
    if (!card) return;
    card.scrollIntoView({ behavior: reducedMotionMQ && reducedMotionMQ.matches ? 'auto' : 'smooth', block: 'center' });
    card.classList.remove('hg-wiggle');
    void card.offsetWidth;
    card.classList.add('hg-wiggle');
    setTimeout(() => card.classList.remove('hg-wiggle'), 2000);
  }));
}
function hgActivate(card) {
  const cat = liveState.categories[Number(card.dataset.catIdx)];
  if (!cat) return;
  if (card.dataset.prodIdx !== undefined) {
    const p = (liveState.products[cat.id] || [])[Number(card.dataset.prodIdx)];
    if (p) {
      safeInvoke(openCategory, String(cat.id || ''));
      hgHighlightProduct(p.id);
      return;
    }
  }
  openCategoryCard(cat);
}
['homeGrid'].forEach(id => {
  const box = document.getElementById(id);
  if (!box) return;
  const SEL = '.hg-card[data-cat-idx], .cat-card[data-cat-idx]';
  box.addEventListener('click', (e) => {
    const card = e.target.closest ? e.target.closest(SEL) : null; if (card) hgActivate(card);
  });
  box.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const card = e.target.closest ? e.target.closest(SEL) : null;
    if (card) { e.preventDefault(); hgActivate(card); }
  });
});
document.getElementById('homeChips')?.addEventListener('click', (e) => {
  const b = e.target.closest ? e.target.closest('.hb-chip') : null;
  if (!b) return;
  if (b.classList.contains('hb-search')) {
    homeSearchOpen = !homeSearchOpen;
    const input = document.getElementById('homeSearchInput');
    if (!homeSearchOpen && input && input.value) { input.value = ''; runHomeSearch(); }
    renderHomeChips();
    if (homeSearchOpen && input) input.focus();
    return;
  }
  if (b.dataset.catIdx !== undefined) hgActivate(b);
});


/* ── أصناف بسعر واحد أو بأحجام (وسط/كبير...) ── */
function buildPriceHTML(item) {
  if (item.sizePrices && item.sizePrices.length) {
    return `<div class="prod-sizeprice-row">${item.sizePrices.map(s =>
      `<span class="prod-sizeprice-chip"><span class="sz-val">${escapeHtml(s.price)}</span><span class="sz-name">${escapeHtml(sizeNameFor(s))}</span></span></span>`
    ).join('')}</div>`;
  }
  if (item.price !== undefined && item.price !== null && String(item.price).trim() !== '')
    return `<div class="prod-price">${escapeHtml(item.price)}<span class="prod-currency">AED</span></div>`;
  return '';
}
function buildBadgeHTML(item) {
  if (item.sizePrices && item.sizePrices.length) {
    // في وضع الأحجام المتعددة، الأسعار كاملة بتتعرض تحت اسم الصنف بوضوح (وسط/كبير)، فمفيش داعي لبادچ ملخّص فوق الصورة ممكن يوهم إنه سعر واحد
    return '';
  }
  if (item.price !== undefined && item.price !== null && String(item.price).trim() !== '')
    return `<div class="prod-badge">${escapeHtml(item.price)} <span class="badge-currency">AED</span></div>`;
  return '';
}

let currentCategoryId = null;
let sectionObserver = null;

/* ── بناء كارت صنف واحد (بيتستخدم في الوضع العادي ووضع الأقسام الفرعية) ── */
function buildProductCard(item, eager = false) {
  const lz = eager ? 'eager' : 'lazy';
  const card = document.createElement('div');
  card.className = 'prod-card' + (item.wide ? ' wide' : '') + (item.tall ? ' tall' : '') + (item.hideInfo ? ' photo-only' : '');
  if (item.id != null) card.dataset.heroId = item.id; // stable id → shared-element transition name (hero-transition.js)
  // secondary controls (button / link / [data-no-nav]) never trigger card navigation
  card.onclick = (e) => { if (e && e.target && e.target.closest && e.target.closest('button,a,input,[data-no-nav]')) return; if (window.PRODUCT_PAGE !== false && document.getElementById('view-product') && findProductById(item.id)) { safeInvoke(openItemSheet, item.id); return; } safeInvoke(openImageMenu, cldOptimize(item.imageUrl, 1200), item.name); };

  /* ── صنف "صورة فقط" (بدون اسم أو سعر) — بيعرض الصورة لوحدها من غير أي نص ── */
  if (item.hideInfo) {
    card.innerHTML = `
      <div class="prod-img-wrap photo-only-wrap">
        <img class="prod-img" src="${escapeHtml(cldOptimize(item.imageUrl || '', 400))}" alt="${escapeHtml(nameFor(item))}" loading="${lz}" decoding="async"/>
      </div>`;
    return card;
  }

  let extras = '';
  if (item.sizes && item.sizes.length) extras += `<div class="prod-sizes">${item.sizes.map(s => `<span class="prod-size-chip">${escapeHtml(sizeNameFor(s))}</span>`).join('')}</div>`;
  if (item.flavors && item.flavors.length) extras += `<div class="prod-flavors">${item.flavors.map(f => `<span class="prod-flavor-chip">${escapeHtml(f)}</span>`).join('')}</div>`;
  const _d = descFor(item);
  if (_d) extras += `<div class="prod-note">${escapeHtml(_d)}</div>`;
  let manaesh = '';
  if (item.manaeshTypes && item.manaeshTypes.length) manaesh = `<div class="manaesh-types">${item.manaeshTypes.map(t => `<span class="manaesh-chip">${escapeHtml(t)}</span>`).join('')}</div>`;
  card.innerHTML = `
    <div class="prod-img-wrap">
      <img class="prod-img" src="${escapeHtml(cldOptimize(item.imageUrl || '', 400))}" alt="${escapeHtml(item.name || '')}" loading="${lz}" decoding="async"/>
      ${buildBadgeHTML(item)}
    </div>
    <div class="prod-body">
      <div>
        <div class="prod-name">${escapeHtml(nameFor(item))}</div>
        ${extras}${manaesh}
      </div>
      ${buildPriceHTML(item) ? `<div class="prod-price-row">${buildPriceHTML(item)}</div>` : ''}
    </div>`;
  return card;
}

/* ── تعمير شبكة أصناف واحدة داخل حاوية معينة ── */
function fillProductsGrid(grid, items, eagerCount = EAGER_COUNT) {
  grid.innerHTML = '';
  const frag = document.createDocumentFragment();
  items.forEach((item, i) => frag.appendChild(buildProductCard(item, i < eagerCount)));
  grid.appendChild(frag);
  grid.querySelectorAll('.prod-img').forEach(img => setupImageLoading(img, fallbackImg));
  fitGridColumns(grid, items.length, 220);
  const cards = grid.querySelectorAll('.prod-card');
  cards.forEach((c, i) => { c.style.transitionDelay = (Math.min(i, 10) * 50) + 'ms'; });
  requestAnimationFrame(() => requestAnimationFrame(() => cards.forEach(c => c.classList.add('show'))));
}

/* ── وضع الأقسام الفرعية: شريط تابز ثابت + سكرول خفيف لكل سكشن ── */
function renderSectionedCategory(wrap, cat, items) {
  const sections = cat.sections || [];
  const bySection = {};
  sections.forEach(s => { bySection[s.id] = []; });
  const others = [];
  items.forEach(item => {
    if (item.sectionId && bySection[item.sectionId]) bySection[item.sectionId].push(item);
    else others.push(item);
  });
  const allSections = others.length ? [...sections, { id: '__other', name: 'أصناف أخرى' }] : sections;
  if (others.length) bySection.__other = others;

  wrap.classList.remove('products-grid');
  wrap.classList.add('products-wrap');
  wrap.innerHTML = `
    <div class="section-tabs-bar" id="sectionTabsBar">
      ${allSections.map((s, i) => `<button class="section-tab${i === 0 ? ' active' : ''}" data-section="${escapeHtml(s.id)}">${escapeHtml(tr(s.name))}</button>`).join('')}
    </div>
    ${allSections.map(s => `
      <div class="section-block" id="sec-${escapeHtml(s.id)}">
        <div class="section-block-title">${escapeHtml(tr(s.name))}</div>
        <div class="products-grid" data-section="${escapeHtml(s.id)}"></div>
      </div>`).join('')}
  `;

  allSections.forEach((s, si) => {
    const grid = wrap.querySelector(`.products-grid[data-section="${CSS.escape(String(s.id))}"]`);
    fillProductsGrid(grid, bySection[s.id] || [], si === 0 ? EAGER_COUNT : 0); // only the first section is visible on open
  });

  const tabsBar = wrap.querySelector('#sectionTabsBar');
  tabsBar.querySelectorAll('.section-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      const target = document.getElementById('sec-' + tab.dataset.section);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  if (sectionObserver) sectionObserver.disconnect();
  sectionObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const id = entry.target.id.replace('sec-', '');
      tabsBar.querySelectorAll('.section-tab').forEach(t => t.classList.toggle('active', t.dataset.section === id));
      const activeTab = tabsBar.querySelector('.section-tab.active');
      if (activeTab) activeTab.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    });
  }, { rootMargin: '-160px 0px -65% 0px', threshold: 0 });
  wrap.querySelectorAll('.section-block').forEach(block => sectionObserver.observe(block));
}

/* ══════════════════════════════════════
   معرض الصور — النظام الأساسي المشترك
   عروضنا + حلويات غربية يستخدمان نفس تجربة المعرض.
══════════════════════════════════════ */
let galleryObserver = null;
let offersCountdownTimer = null;
let offersState = null;

const SECTION_PHRASES = {
  gallery: 'لحظات حلوة… تُرى قبل أن تُذاق.',
  offers: 'لسنا الوحيدين… لكننا نسعى دائمًا لنكون الأفضل. ❤️'
};


function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function offerIsLive(o) {
  const now = Date.now();
  if (o?.startAt) {
    const start = new Date(o.startAt).getTime();
    if (!Number.isNaN(start) && now < start) return false;
  }
  if (o?.endAt) {
    const end = new Date(o.endAt).getTime();
    if (!Number.isNaN(end) && now > end) return false;
  }
  return true;
}

function teardownOffersShowcase() {
  if (offersCountdownTimer) clearInterval(offersCountdownTimer);
  offersCountdownTimer = null;
  offersState = null;
}

function renderSectionIntro(type) {
  const text = SECTION_PHRASES[type] || '';
  if (!text) return '';
  return `<div class="section-gallery-intro" aria-hidden="true"><span>${text}</span></div>`;
}

function safeOfferActionUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (raw.startsWith('//')) return '';
  if (/^(https?:|mailto:|tel:|\/|#)/i.test(raw)) return raw;
  return '';
}

function offerDiscountPercentPublic(o) {
  if (o?.discountPercent != null && o.discountPercent !== '') {
    const n = Number(o.discountPercent);
    return Number.isFinite(n) ? Math.round(n) : null;
  }
  const orig = Number(o?.originalPrice), disc = Number(o?.discountPrice);
  if (orig > 0 && disc >= 0 && disc <= orig) return Math.round(((orig - disc) / orig) * 100);
  return null;
}

function formatOfferCountdown(ms) {
  if (ms <= 0) return 'انتهى العرض';
  const total = Math.floor(ms / 1000);
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return days > 0
    ? `${days} يوم ${String(hours).padStart(2,'0')}:${String(mins).padStart(2,'0')}:${String(secs).padStart(2,'0')}`
    : `${String(hours).padStart(2,'0')}:${String(mins).padStart(2,'0')}:${String(secs).padStart(2,'0')}`;
}

function updateOfferCountdowns(root) {
  root.querySelectorAll('[data-offer-countdown-end]').forEach(el => {
    const end = Number(el.dataset.offerCountdownEnd);
    if (!Number.isFinite(end)) return;
    el.textContent = formatOfferCountdown(end - Date.now());
  });
}

function renderGalleryView(wrap, images, options = {}) {
  const type = options.type || 'gallery';
  const isOffers = type === 'offers';
  const safeImages = Array.isArray(images) ? images.filter(Boolean) : [];

  wrap.classList.remove('products-grid', 'products-wrap');
  wrap.innerHTML = `
    <div class="gallery-experience ${isOffers ? 'offers-gallery-experience' : ''}">
      ${renderSectionIntro(type)}
      <div class="gallery-view" id="galleryView"></div>
    </div>`;

  const galleryEl = wrap.querySelector('#galleryView');

  if (!safeImages.length) {
    galleryEl.innerHTML = `<div class="gallery-empty">لا توجد صور مضافة هنا بعد.</div>`;
    return;
  }

  galleryEl.innerHTML = safeImages.map((item, i) => {
    const url = isOffers ? (item.image || item.imageUrl || '') : item;
    if (!url) return '';

    if (isOffers && !item.photoOnly) {
      const title = item.titleAr || item.titleEn || '';
      const desc = descFor(item);
      const price = item.discountPrice ?? '';
      const old = item.originalPrice ?? '';
      const pct = offerDiscountPercentPublic(item);
      const action = safeOfferActionUrl(item.ctaAction);
      const countdownEnd = item.countdownEnabled && item.endAt ? new Date(item.endAt).getTime() : NaN;
      const details = (title || desc || price !== '' || old !== '' || item.badge || item.subText || pct != null || item.limited || action || Number.isFinite(countdownEnd)) ? `
        <div class="offer-gallery-details">
          ${item.badge ? `<div class="offer-gallery-badge">${escapeHtml(item.badge)}</div>` : ''}
          ${title ? `<div class="offer-gallery-title">${escapeHtml(title)}</div>` : ''}
          ${desc ? `<div class="offer-gallery-desc">${escapeHtml(desc)}</div>` : ''}
          ${item.subText ? `<div class="offer-gallery-desc">${escapeHtml(item.subText)}</div>` : ''}
          ${(price !== '' || old !== '' || pct != null) ? `<div class="offer-gallery-price">
            ${old !== '' ? `<span class="offer-gallery-old">${escapeHtml(old)} AED</span>` : ''}
            ${price !== '' ? `<strong>${escapeHtml(price)} AED</strong>` : ''}
            ${pct != null ? `<span class="offer-gallery-discount">خصم ${escapeHtml(pct)}%</span>` : ''}
          </div>` : ''}
          ${item.limited ? `<div class="offer-gallery-limited">⚡ كمية محدودة</div>` : ''}
          ${Number.isFinite(countdownEnd) && countdownEnd > Date.now() ? `<div class="offer-gallery-countdown">⏳ <span data-offer-countdown-end="${countdownEnd}"></span></div>` : ''}
          ${action && item.ctaText ? `<a class="offer-gallery-cta" href="${escapeHtml(action)}" ${/^https?:/i.test(action) ? 'target="_blank" rel="noopener noreferrer"' : ''}>${escapeHtml(item.ctaText)}</a>` : ''}
        </div>` : '';
      return `<div class="gallery-item offer-gallery-item has-offer-details" data-idx="${i}"><img src="${escapeHtml(cldOptimize(url, 700))}" alt="" loading="${i < EAGER_COUNT ? 'eager' : 'lazy'}" decoding="async"/>${details}</div>`;
    }

    return `<div class="gallery-item ${isOffers ? 'offer-gallery-item' : ''}" data-idx="${i}"><img src="${escapeHtml(cldOptimize(url, 700))}" alt="" loading="${i < EAGER_COUNT ? 'eager' : 'lazy'}" decoding="async"/></div>`;
  }).join('');

  galleryEl.querySelectorAll('img').forEach(img => setupImageLoading(img, fallbackImg));
  if (isOffers) {
    updateOfferCountdowns(galleryEl);
    if (galleryEl.querySelector('[data-offer-countdown-end]')) {
      if (offersCountdownTimer) clearInterval(offersCountdownTimer);
      offersCountdownTimer = setInterval(() => updateOfferCountdowns(galleryEl), 1000);
    }
  }
  galleryEl.querySelectorAll('.gallery-item').forEach(item => {
    item.addEventListener('click', () => {
      const index = +item.dataset.idx;
      if (isOffers) {
        const offer = safeImages[index];
        openImageMenu(cldOptimize(offer.image || offer.imageUrl || '', 1200), offer.titleAr || offer.titleEn || '', safeImages.map(o => cldOptimize(o.image || o.imageUrl || '', 1200)), index);
      } else {
        openImageMenu(cldOptimize(safeImages[index], 1200), '', safeImages.map(u => cldOptimize(u, 1200)), index);
      }
    });
  });
  galleryEl.querySelectorAll('.offer-gallery-cta').forEach(btn => {
    btn.addEventListener('click', (e) => e.stopPropagation());
  });

  if (galleryObserver) galleryObserver.disconnect();
  galleryObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('show');
        galleryObserver.unobserve(entry.target);
      }
    });
  }, { rootMargin: '0px 0px -60px 0px', threshold: 0.05 });
  galleryEl.querySelectorAll('.gallery-item').forEach(item => galleryObserver.observe(item));
}

/* ══════════════════════════════════════
   عروضنا — نفس معرض الصور بالضبط
   مع تفاصيل اختيارية لكل عرض.
══════════════════════════════════════ */
function renderOffersShowcase(wrap) {
  const items = (liveState.offers || [])
    .filter(o => o.visible !== false)
    .filter(o => offerIsLive(o))
    .sort((a, b) => {
      const af = a.featured ? 0 : 1;
      const bf = b.featured ? 0 : 1;
      if (af !== bf) return af - bf;
      return (a.displayOrder ?? 0) - (b.displayOrder ?? 0);
    });

  renderGalleryView(wrap, items, { type: 'offers' });
}

function openCategory(catId) {
  const cat = liveState.categories.find(c => c.id === catId);
  if (!cat) {
    // ده بالظبط اللي كان بيخلي الزرار "ميت" من غير أي رسالة قبل كده.
    // دلوقتي بيبان في بانر تحت، وبيحاول يجيب البيانات تاني تلقائيًا.
    showKioskError('هذا القسم غير موجود في البيانات الحالية (id: ' + catId + ') — أحاول تحديث البيانات...');
    fetchMenuData();
    return;
  }
  currentCategoryId = catId;
  try { window.AnwarStats && window.AnwarStats.track('open_category', { category: cat.name || '', category_id: catId }); } catch (e) {}

  const innerView = document.getElementById('view-inner');
  const isGallery = cat.displayType === 'gallery';
  const isOffers = cat.displayType === 'offers';
  innerView.classList.toggle('gallery-mode', isGallery);
  innerView.classList.toggle('offers-mode', isOffers);
  document.getElementById('galleryBackBtn').style.display = (isGallery || isOffers) ? 'flex' : 'none';

  document.getElementById('inner-emoji').textContent = cat.emoji || '🍽️';
  document.getElementById('inner-title').textContent = tr(cat.name);
  const innerSub = document.getElementById('inner-sub');
  if (innerSub) { const n = (liveState.products[catId] || []).length; innerSub.textContent = (isGallery || isOffers || !n) ? '' : (_isEn() ? (n === 1 ? '1 item' : n + ' items') : (n === 1 ? 'صنف واحد' : n + ' صنف')); }
  const bannerImg = document.getElementById('inner-banner');
  bannerImg.classList.remove('img-loaded');
  bannerImg.src = catHeaderImage(cat, 900);
  /* بديل عربي لو صورة الهيرو الإنجليزية ناقصة — ممنوع يظهر مربّع "الصورة غير متاحة" */
  bannerImg.dataset.fbAr = catBannerArUrl(cat);
  delete bannerImg.dataset.fbArUsed;
  setupImageLoading(bannerImg, fallbackImg);
  const innerTagEl = document.getElementById('inner-tag');
  const isWesternSweets = (cat.name || '').includes('حلويات غربية');
  innerTagEl.textContent = cat.tag || (isWesternSweets ? 'Baked with Love, Since Forever' : '');
  innerTagEl.classList.toggle('no-bg', isWesternSweets);
  const galleryLabel = document.getElementById('galleryViewLabel');
  if (galleryLabel) galleryLabel.textContent = cat.name || '';

  const wrap = document.getElementById('products-grid');

  if (sectionObserver) { sectionObserver.disconnect(); sectionObserver = null; }
  if (galleryObserver) { galleryObserver.disconnect(); galleryObserver = null; }
  teardownOffersShowcase();

  if (isOffers) {
    wrap.classList.remove('products-wrap', 'products-grid');
    renderOffersShowcase(wrap);
  } else if (isGallery) {
    renderGalleryView(wrap, cat.galleryImages || [], { type: 'gallery' });
  } else {
    const items = (liveState.products[catId] || []);
    const noDataYet = !liveState.lastGoodAt && !items.length;
    if (noDataYet) {
      wrap.classList.remove('products-wrap', 'products-grid');
      wrap.classList.add('products-wrap');
      showGridSkeleton(wrap, 8);
    } else if (cat.sections && cat.sections.length) {
      renderSectionedCategory(wrap, cat, items);
    } else {
      wrap.classList.remove('products-wrap');
      wrap.classList.add('products-grid');
      fillProductsGrid(wrap, items);
    }
  }

  hideSitePages();
  document.getElementById('view-home').classList.remove('active');
  /* الرجوع من المنتج للقسم بيمر من هنا: لازم شاشة المنتج تتشال وإلا هتفضل مرسومة فوق القسم */
  document.getElementById('view-product').classList.remove('active');
  document.getElementById('view-image').classList.remove('active');
  document.getElementById('view-inner').classList.add('active');
  window.scrollTo(0, 0);
  /* خطوة تاريخ للقسم، عشان زرار الرجوع يرجع للرئيسية مش يطلع من الموقع */
  if (navViewNow() !== 'cat:' + catId) markNavView('cat:' + catId, 'push');
}
window.openCategory = openCategory;

let imageMenuReturnView = 'view-home';
let galleryNavImages = [];
let galleryNavIndex = 0;

function renderImageMenuFrame() {
  const photo = document.getElementById('image-menu-photo');
  photo.classList.remove('img-loaded');
  photo.src = galleryNavImages[galleryNavIndex] || '';
  setupImageLoading(photo, fallbackImg);
  const multi = galleryNavImages.length > 1;
  const counter = document.getElementById('image-menu-counter');
  const prevBtn = document.getElementById('imgNavPrev');
  const nextBtn = document.getElementById('imgNavNext');
  if (counter) { counter.style.display = multi ? 'block' : 'none'; counter.textContent = multi ? `${galleryNavIndex + 1} / ${galleryNavImages.length}` : ''; }
  if (prevBtn) prevBtn.style.display = multi ? 'flex' : 'none';
  if (nextBtn) nextBtn.style.display = multi ? 'flex' : 'none';
}

function navImageMenu(dir) {
  if (galleryNavImages.length < 2) return;
  galleryNavIndex = (galleryNavIndex + dir + galleryNavImages.length) % galleryNavImages.length;
  renderImageMenuFrame();
}
window.navImageMenu = navImageMenu;

/* imagesList + index اختياريين — لو اتبعتوا، بيبقى فيه تنقل بين أكتر من صورة (زي المعرض) */
function openImageMenu(imgUrl, title, imagesList, index) {
  imageMenuReturnView = document.getElementById('view-inner').classList.contains('active') ? 'view-inner' : 'view-home';
  galleryNavImages = (Array.isArray(imagesList) && imagesList.length) ? imagesList : [imgUrl];
  galleryNavIndex = Number.isInteger(index) ? ((index % galleryNavImages.length) + galleryNavImages.length) % galleryNavImages.length : 0;

  document.getElementById('view-image').classList.toggle('gallery-lightbox', galleryNavImages.length > 1);
  document.getElementById('image-title').textContent = title || '';
  renderImageMenuFrame();

  document.getElementById('view-home').classList.remove('active');
  document.getElementById('view-inner').classList.remove('active');
  document.getElementById('view-image').classList.add('active');
  window.scrollTo(0, 0);
}
window.openImageMenu = openImageMenu;

function closeImageMenu() {
  document.getElementById('view-image').classList.remove('active');
  document.getElementById(imageMenuReturnView).classList.add('active');
  window.scrollTo(0, 0);
  if (imageMenuReturnView === 'view-home') setTimeout(checkScrollIndicator, 200);
}
window.closeImageMenu = closeImageMenu;

/* سحب باللمس بين صور المعرض — سحب لليسار = التالي، لليمين = السابق (زي أي عارض صور) */
(function setupImageMenuSwipe() {
  const wrap = document.querySelector('.image-menu-wrap');
  if (!wrap) return;
  let startX = 0, startY = 0, tracking = false;
  wrap.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    startX = e.touches[0].clientX; startY = e.touches[0].clientY; tracking = true;
  }, { passive: true });
  wrap.addEventListener('touchend', (e) => {
    if (!tracking) return;
    tracking = false;
    const dx = e.changedTouches[0].clientX - startX;
    const dy = e.changedTouches[0].clientY - startY;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      navImageMenu(dx < 0 ? 1 : -1);
    }
  }, { passive: true });
})();

/* ── تاريخ التنقل بين صفحات الموقع (الفروع/تابعنا) ──────────────────────
   كل انتقال لصفحة جوه الموقع بيضيف خطوة في تاريخ المتصفح، فزرار الرجوع بيرجع
   للرئيسية بدل ما يطلع من الموقع. الفتحة الأولى و«ابدأ» بيستبدلوا الخطوة الحالية
   بدل ما يضيفوا واحدة، فالرجوع من الرئيسية مش بيرجع للسبلاش. */
const NAV_STATE_KEY = 'anwarView';
const NAV_DEPTH_KEY = 'anwarDepth';
let navFromHistory = false;
let navBackPending = false;
let navSkipNextPop = false;
function navViewNow() {
  const st = history.state;
  return (st && typeof st === 'object' && st[NAV_STATE_KEY]) || null;
}
function navDepthNow() {
  const st = history.state;
  return (st && typeof st === 'object' && typeof st[NAV_DEPTH_KEY] === 'number') ? st[NAV_DEPTH_KEY] : 0;
}
function markNavView(name, mode) {
  if (navFromHistory) return;
  try {
    const prev = (history.state && typeof history.state === 'object') ? history.state : {};
    const depth = name === 'home' ? 0 : navDepthNow() + 1;
    const st = Object.assign({}, prev, { [NAV_STATE_KEY]: name, [NAV_DEPTH_KEY]: depth });
    /* الصفحات بتحط اسمها في العنوان، والأقسام/المنتجات بتسيب العنوان زي ما هو */
    const url = name === 'home' ? (location.pathname + location.search)
      : (SITE_PAGE_DEFAULTS[name] ? ('#' + name) : null);
    if (mode === 'push') { if (url) history.pushState(st, '', url); else history.pushState(st, ''); }
    else { if (url) history.replaceState(st, '', url); else history.replaceState(st, ''); }
  } catch (e) { /* تاريخ المتصفح مش متاح — الصفحة بتشتغل عادي */ }
}
/* استهلاك الخطوة الحالية من غير إعادة رسم (شاشة المنتج بترسم بنفسها مع السكرول) */
function navConsumeEntry() {
  if (navFromHistory) return false;
  const v = navViewNow();
  if (!v || v === 'home') return false;
  navSkipNextPop = true; navBackPending = true;
  try { history.back(); return true; }
  catch (e) { navSkipNextPop = false; navBackPending = false; return false; }
}
/* الفتحة الأولى بتتعلّم كـ«رئيسية» عشان الرجوع من أي صفحة يلاقي خطوة قبلها */
(function markBaseEntry() {
  const st = history.state;
  if (st && typeof st === 'object' && st[NAV_STATE_KEY]) return;
  try {
    const h = (location.hash || '').replace('#', '');
    /* صفحات الموقع بالاسم — قايمة ثابتة هنا عن قصد: SITE_PAGE_DEFAULTS بتتعرف تحت
       في الملف، والوصول ليها من هنا بيوقع في TDZ والاستثناء بيتاكل في السكاتة،
       فالهاش كان بيتشال والرئيسية هي اللي تفضل. */
    const keepHash = h === 'branches' || h === 'catering' || h === 'social';
    const url = keepHash ? undefined : (location.pathname + location.search);
    history.replaceState(Object.assign({}, (st && typeof st === 'object') ? st : {}, { [NAV_STATE_KEY]: 'home', [NAV_DEPTH_KEY]: 0 }), '', url);
  } catch (e) {}
})();

function resetHomeView() {
  productReturnHome = false;
  /* شيت الصنف طبقة فوق الشاشة مش خطوة في التاريخ: لو مفتوح بيقفل مع الرجوع */
  try { const sh = document.getElementById('itemSheet'); if (sh && sh.classList.contains('open')) closeItemSheet(); } catch (e) {}
  if (sectionObserver) { sectionObserver.disconnect(); sectionObserver = null; }
  teardownOffersShowcase();
  document.getElementById('view-inner').classList.remove('active');
  document.getElementById('view-image').classList.remove('active');
  document.getElementById('view-product').classList.remove('active');
  hideSitePages();
  document.getElementById('view-home').classList.add('active');
  updateNavActive('home');
  window.scrollTo(0, 0);
  setTimeout(checkScrollIndicator, 200);
  /* الرئيسية بتبدأ أنيميشن الهيرو من أول حالة، فاسم البراند يتزامن معاها في نفس اللحظة */
  setTimeout(function () { if (typeof syncBrandAnim === 'function') syncBrandAnim(); }, 120);
  setTimeout(function () { if (typeof syncBrandAnim === 'function') syncBrandAnim(); }, 900);
}
function goHome() {
  syncHashGuard('home');
  /* الرجوع للرئيسية: نرجع كل خطوات الموقع اللي اتفتحت فوق الرئيسية مرة واحدة،
     فمش بنطلع من الموقع ولا بنقعد نضيف خطوات جديدة. */
  if (navFromHistory) { resetHomeView(); return; }
  const d = navDepthNow();
  if (d > 0) {
    if (navBackPending) return;
    navBackPending = true;
    try { history.go(-d); return; }
    catch (e) { navBackPending = false; }
  }
  resetHomeView();
  if (navViewNow() !== 'home') markNavView('home', 'replace');
}
window.goHome = goHome;

/* الموقع يفتح على الرئيسية دايمًا: لو المتصفح رجّع الصفحة من الكاش/الجلسة
   (bfcache) أو المستخدم رجع بعد فترة طويلة، نبدأ من الرئيسية مش من قسم. */
(function alwaysOpenOnHome() {
  let hiddenAt = 0;
  const onSubPage = () => ['view-inner', 'view-product', 'view-image'].some(id => {
    const el = document.getElementById(id);
    return el && el.classList.contains('active');
  });
  const backHome = () => { if (onSubPage()) safeInvoke(goHome); };
  // أي رجوع للصفحة (bfcache أو استرجاع التاب بعد ما كان مفتوح على قسم) يبدأ من الرئيسية
  window.addEventListener('pageshow', () => backHome());
  window.addEventListener('popstate', () => {
    navBackPending = false;
    /* رجوع برمجي من زرار جوه الموقع: الشاشة رسمت نفسها بالفعل، فمفيش رسم تاني */
    if (navSkipNextPop) { navSkipNextPop = false; return; }
    const v = navViewNow();
    navFromHistory = true;
    try {
      if (v && v.indexOf('cat:') === 0) safeInvoke(openCategory, v.slice(4));
      else if (v && v.indexOf('product:') === 0) safeInvoke(openProduct, v.slice(5));
      else if (v && v !== 'home' && SITE_PAGE_DEFAULTS[v] && sitePageAvailable(v)) safeInvoke(showSitePage, v);
      else {
        safeInvoke(resetHomeView);
        /* الرئيسية من غير #الصفحة في العنوان، عشان إعادة التحميل تبقى على الرئيسية */
        try { history.replaceState(Object.assign({}, (history.state && typeof history.state === 'object') ? history.state : {}, { [NAV_STATE_KEY]: 'home', [NAV_DEPTH_KEY]: 0 }), '', location.pathname + location.search); } catch (e) {}
      }
    } finally { navFromHistory = false; }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
    if (hiddenAt && Date.now() - hiddenAt > 60 * 1000) backHome();
    hiddenAt = 0;
  });
  // فتح جديد للصفحة: الرئيسية هي الظاهرة دايمًا
  const fresh = () => { if (!(location.hash || '').replace('#', '')) backHome(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fresh);
  else setTimeout(fresh, 0);
  window.addEventListener('load', fresh);
})();

/* ── ريست السكون: اللي بيحصل وقت الريست (١٠ ديسمبر، Moo) ─────────────────
   المؤقت نفسه موجود تحت (KIOSK_IDLE_MS = دقيقة). هنا بس اللي بيتنفّذ لما
   المؤقت يضرب: نقفل الشات لو مفتوح، نرجّع الرئيسية، نصفّر سكرول الصفحات
   (الصفحة بتتسكرول جوه .menu-view مش على window)، ونرجّع الهيرو لأول طبق.
   زر الشات مش بنلمسه: مكانه المحفوظ وتخبّيه على الحرف زي ما هما. */
function kioskSoftReset() {
  const panel = document.getElementById('anwarBotPanel');
  if (panel && panel.classList.contains('is-open')) {
    const closeBtn = panel.querySelector('.anwar-bot-close');
    if (closeBtn) { try { closeBtn.click(); } catch (err) {} }
  }
  safeInvoke(goHome);
  const views = document.querySelectorAll('.menu-view');
  for (let i = 0; i < views.length; i++) views[i].scrollTop = 0;
  if (document.scrollingElement) document.scrollingElement.scrollTop = 0;
  window.scrollTo(0, 0);
  /* أول طبق: صفّر أنيميشنات الهيرو وسطر الكابشن واسم البراند لنفس اللحظة —
     كلهم ٣٠ ثانية وبيبدأوا من الحالة الأولى. */
  const els = document.querySelectorAll('#menuHero .hero-state, #view-home .home-promo-band .hpb-state, .site-header .brand .bt-name > .bn');
  for (let i = 0; i < els.length; i++) {
    const el = els[i];
    if (!el.getAnimations) continue;
    const anims = el.getAnimations();
    for (let j = 0; j < anims.length; j++) {
      try { anims[j].currentTime = 0; } catch (err) {}
    }
  }
  syncBrandAnim();
}
/* اسم البراند على نفس ساعة الهيرو بالظبط: بعد ما الصفحة تجهز بنسحب الـcurrentTime
   بتاع أنيميشن الهيرو على أنيميشن الاسم، فأي فرق بسيط في وقت البدء يتلغي (٣١ ديسمبر). */
function syncBrandAnim() {
  try {
    const hero = document.querySelector('#menuHero .hero-state');
    const bn = document.querySelector('.site-header .brand .bt-name > .bn');
    if (!hero || !bn || !hero.getAnimations || !bn.getAnimations) return;
    const ha = hero.getAnimations()[0];
    if (!ha) return;
    const t = ha.currentTime || 0;
    const anims = bn.getAnimations();
    for (let i = 0; i < anims.length; i++) { try { anims[i].currentTime = t; } catch (err) {} }
  } catch (err) {}
}
window.syncBrandAnim = syncBrandAnim;
setTimeout(syncBrandAnim, 600);
setTimeout(syncBrandAnim, 2500);
document.addEventListener('visibilitychange', function () { if (!document.hidden) setTimeout(syncBrandAnim, 300); });
window.kioskSoftReset = kioskSoftReset;

/* ── قفل لمس الكشك (١٠ ديسمبر، Moo) ──────────────────────────────────────
   مفيش تكبير بإصبعين، مفيش تحديد نص، مفيش سحب صورة، ومفيش قائمة الضغط الطويل.
   السكرول واللمس العادي شغالين زي ما هم. كله مستمعين عاديين، مفيش لوب. */
(function kioskTouchLock() {
  document.documentElement.classList.add('kiosk-lock');
  document.documentElement.classList.remove('boot-pending');   /* التطبيق بقى مسيطر: الـCSS كله متحمّل (١٨ ديسمبر) */
  const stop = function (e) { if (e.cancelable) e.preventDefault(); };
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (t) {
    document.addEventListener(t, stop, { passive: false });
  });
  document.addEventListener('touchmove', function (e) {
    if (e.touches && e.touches.length > 1 && e.cancelable) e.preventDefault();
  }, { passive: false });
  document.addEventListener('contextmenu', function (e) {
    if (e.target && e.target.closest && e.target.closest('input, textarea, [contenteditable]')) return;
    e.preventDefault();
  });
  document.addEventListener('dragstart', function (e) {
    if (e.target && e.target.tagName === 'IMG') e.preventDefault();
  });
})();

/* ── تجهيز صورة الطبق الجاي (١٠ ديسمبر، Moo) ──────────────────────────────
   الأربع صور موجودة في الصفحة، بس اللي مش متحوّلة لصورة جاهزة بتعمل لمحة
   فاضية أول ما تظهر. بنجهّزها كلها بعد التحميل مرة واحدة (decode) فتبديل
   الهيرو يبقى فوري. مفيش أي مؤقت متكرر. */
(function heroPlateWarmup() {
  function warm() {
    const imgs = document.querySelectorAll('#menuHero .hero-state, #menuHero .hero-state-base');
    for (let i = 0; i < imgs.length; i++) {
      const img = imgs[i];
      if (img.decode) { img.decode().catch(function () {}); }
      else if (!img.complete) { img.loading = 'eager'; }
    }
  }
  if (document.readyState === 'complete') setTimeout(warm, 300);
  else window.addEventListener('load', function () { setTimeout(warm, 300); });
})();

/* ── سهم شريط الأقسام (١٠ ديسمبر، Moo) ────────────────────────────────────
   سهم صغير بيتحرك على الحرف اللي فيه أقسام مخفية، عشان الزبون يعرف إن الشريط
   بيتسحب. بيحسب الناحية من مكان أول وأخر شيب نفسه، فشغال في العربي والإنجليزي.
   التحديث بيحصل على scroll/resize بس — مفيش observer ومفيش لوب. */
(function categoryStripHint() {
  const bar = document.getElementById('homeBar');
  const box = document.getElementById('homeChips');
  if (!bar || !box) return;
  const more = document.createElement('div');
  more.id = 'hbMore';
  more.setAttribute('aria-hidden', 'true');
  more.innerHTML = '<span class="hbm-arrow">\u2039</span>';
  bar.appendChild(more);

  let queued = false;
  function update() {
    queued = false;
    const chips = box.querySelectorAll('.hb-chip');
    if (!chips.length) { more.classList.remove('is-on'); return; }
    const br = box.getBoundingClientRect();
    const barR = bar.getBoundingClientRect();
    const first = chips[0].getBoundingClientRect();
    const last = chips[chips.length - 1].getBoundingClientRect();
    /* الشرائح بتزيد لبرّه ناحية اليمين، فبنقيس الطرفين */
    const hiddenRight = last.right > br.right + 6;
    const hiddenLeft = first.left < br.left - 6;
    const side = hiddenRight ? 'right' : (hiddenLeft ? 'left' : '');
    if (!side) { more.classList.remove('is-on'); more.removeAttribute('data-side'); return; }
    more.setAttribute('data-side', side);
    more.style.left = (side === 'right' ? (br.right - barR.left - 44) : (br.left - barR.left + 4)) + 'px';
    more.classList.add('is-on');
  }
  function schedule() { if (queued) return; queued = true; requestAnimationFrame(update); }

  box.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  window.addEventListener('pageshow', schedule);
  setTimeout(update, 400);
  setTimeout(update, 1600);
  window.__hbMore = { update: update };
})();

/* ══════════════════════════════════════
   صفحة تفاصيل الصنف
══════════════════════════════════════ */
let currentProductFav = false;
let currentProductId = null;

function findProductById(id) {
  for (const catId in liveState.products) {
    const found = (liveState.products[catId] || []).find(p => p.id === id);
    if (found) return found;
  }
  return null;
}

/* ══════════════════════════════════════
   شيت تفاصيل الصنف من تحت — بدل ما نسيب القسم ونروح لصفحة كاملة
══════════════════════════════════════ */
let itemSheetEl = null;
let itemSheetLastFocus = null;

function ensureItemSheet() {
  if (itemSheetEl && document.body.contains(itemSheetEl)) return itemSheetEl;
  const el = document.createElement('div');
  el.className = 'item-sheet';
  el.id = 'itemSheet';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.innerHTML = `
    <div class="is-backdrop" data-is-close="1"></div>
    <div class="is-panel" role="document">
      <button class="is-grab" type="button" aria-label="إغلاق" data-is-close="1"><span></span></button>
      <button class="is-x" type="button" aria-label="إغلاق" data-is-close="1">✕</button>
      <div class="is-scroll">
        <div class="is-media"><img class="is-img" alt="" loading="eager" decoding="async"/></div>
        <div class="is-body">
          <h2 class="is-name"></h2>
          <div class="is-price"></div>
          <div class="is-sizes"></div>
          <div class="is-chips"></div>
          <p class="is-desc"></p>
          <button class="is-full" type="button">التفاصيل الكاملة</button>
        </div>
      </div>
    </div>`;
  document.body.appendChild(el);
  el.addEventListener('click', (e) => {
    const t = e.target;
    if (t.closest('[data-is-close]')) { closeItemSheet(); return; }
    if (t.closest('.is-full')) {
      const id = el.dataset.itemId;
      closeItemSheet();
      if (id != null) safeInvoke(openProduct, Number(id) || id);
    }
  });
  const panel = el.querySelector('.is-panel');
  let startY = 0, dy = 0, dragging = false;
  panel.addEventListener('touchstart', (e) => {
    const scroll = el.querySelector('.is-scroll');
    if (scroll.scrollTop > 4) return;
    startY = e.touches[0].clientY; dy = 0; dragging = true;
    panel.style.transition = 'none';
  }, { passive: true });
  panel.addEventListener('touchmove', (e) => {
    if (!dragging) return;
    dy = Math.max(0, e.touches[0].clientY - startY);
    panel.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  panel.addEventListener('touchend', () => {
    if (!dragging) return;
    dragging = false;
    panel.style.transition = '';
    panel.style.transform = '';
    if (dy > 110) closeItemSheet();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && el.classList.contains('open')) closeItemSheet();
  });
  itemSheetEl = el;
  return el;
}

/* اسم القسم بتاع صنف — للأحداث بس (المنتج مش شايل categoryId دايمًا) */
function productCategoryName(item) {
  try {
    if (!item) return '';
    if (item.categoryId != null) {
      const c0 = liveState.categories.find(x => x.id === item.categoryId);
      if (c0) return c0.name || '';
    }
    for (const k in liveState.products) {
      if ((liveState.products[k] || []).some(p => p && p.id === item.id)) {
        const c = liveState.categories.find(x => x.id === k);
        return (c && c.name) || '';
      }
    }
  } catch (e) {}
  return '';
}
function openItemSheet(id) {
  const item = findProductById(id);
  if (!item) { safeInvoke(openProduct, id); return; }
  /* إحصائيات: الكارت بيفتح الشيت ده مش صفحة الصنف، فده أهم رقم في الموقع */
  try { window.AnwarStats && window.AnwarStats.track('open_product', { product: nameFor(item) || '', category: productCategoryName(item), language: document.documentElement.lang === 'en' ? 'en' : 'ar' }); } catch (e) {}
  const el = ensureItemSheet();
  itemSheetLastFocus = document.activeElement;
  el.dataset.itemId = String(item.id);

  const img = el.querySelector('.is-img');
  img.classList.remove('img-loaded');
  img.src = cldOptimize(item.imageUrl || '', 900);
  img.alt = nameFor(item);
  setupImageLoading(img, fallbackImg);

  el.querySelector('.is-name').textContent = nameFor(item);

  const hasSizePrices = item.sizePrices && item.sizePrices.length;
  el.querySelector('.is-price').innerHTML = hasSizePrices
    ? item.sizePrices.map(sp => `<span class="is-price-item">${escapeHtml(sizeNameFor(sp))} <b>${escapeHtml(sp.price)}</b> <span class="is-cur">AED</span></span>`).join('')
    : ((item.price !== undefined && item.price !== null) ? `<span class="is-price-item"><b>${escapeHtml(item.price)}</b> <span class="is-cur">AED</span></span>` : '');

  const priceEl = el.querySelector('.is-price');
  if (priceEl) priceEl.hidden = !!hasSizePrices || !priceEl.innerHTML.trim();
  const sizesEl = el.querySelector('.is-sizes');
  sizesEl.innerHTML = hasSizePrices
    ? item.sizePrices.map(sp => `<div class="is-size-row"><span>${escapeHtml(sizeNameFor(sp))}</span><b>${escapeHtml(sp.price)} <span class="is-cur">AED</span></b></div>`).join('')
    : '';

  let chips = '';
  if (item.sizes && item.sizes.length) chips += `<div class="prod-sizes">${item.sizes.map(x => `<span class="prod-size-chip">${escapeHtml(sizeNameFor(x))}</span>`).join('')}</div>`;
  if (item.flavors && item.flavors.length) chips += `<div class="prod-flavors">${item.flavors.map(x => `<span class="prod-flavor-chip">${escapeHtml(x)}</span>`).join('')}</div>`;
  if (item.manaeshTypes && item.manaeshTypes.length) chips += `<div class="manaesh-types">${item.manaeshTypes.map(x => `<span class="manaesh-chip">${escapeHtml(x)}</span>`).join('')}</div>`;
  el.querySelector('.is-chips').innerHTML = chips;

  const sizesBox = el.querySelector('.is-sizes');
  if (sizesBox) sizesBox.hidden = !sizesBox.innerHTML.trim();
  const descEl = el.querySelector('.is-desc');
  const desc = descFor(item);
  descEl.textContent = desc;
  descEl.hidden = !desc;

  el.querySelector('.is-scroll').scrollTop = 0;
  el.classList.add('open');
  document.body.classList.add('sheet-open');
  /* الفوكس بيتنقل جوّه الشيت: قبل كده كان بيفضل على الكارت اللي وراه، فقارئ الشاشة
     وزرار التاب كانوا لسه بيتنقلوا في المنيو اللي تحت الشيت. */
  const grab = el.querySelector('.is-grab');
  if (grab) { try { grab.focus({ preventScroll: true }); } catch (e) { grab.focus(); } }
  if (window.resetKioskIdleTimer) resetKioskIdleTimer();
}

function closeItemSheet() {
  const el = itemSheetEl;
  if (!el) return;
  el.classList.remove('open');
  document.body.classList.remove('sheet-open');
  if (itemSheetLastFocus && itemSheetLastFocus.focus) { try { itemSheetLastFocus.focus(); } catch (e) {} }
  itemSheetLastFocus = null;
}
window.openItemSheet = openItemSheet;
window.closeItemSheet = closeItemSheet;

function openProduct(id) {
  const item = findProductById(id);
  if (!item) return;
  try { const sh = document.getElementById('itemSheet'); if (sh && sh.classList.contains('open')) closeItemSheet(); } catch (e) {}
  currentProductId = id;
  currentProductFav = false;
  try { window.AnwarStats && window.AnwarStats.track('open_product', { product: nameFor(item) || '', category: productCategoryName(item), language: document.documentElement.lang === 'en' ? 'en' : 'ar' }); } catch (e) {}

  document.getElementById('pd-fav-btn').textContent = '🤍';
  document.getElementById('pd-fav-btn').classList.remove('active');
  const heroImg = document.getElementById('pd-hero-img');
  heroImg.classList.remove('img-loaded');
  heroImg.src = cldOptimize(item.imageUrl, 800);
  setupImageLoading(heroImg, fallbackImg);

  document.getElementById('pd-name').textContent = nameFor(item);
  const hasSizePrices = item.sizePrices && item.sizePrices.length;
  const _pdPrice = document.getElementById('pd-price');
  const _hasPrice = item.price !== undefined && item.price !== null && String(item.price).trim() !== '';
  _pdPrice.innerHTML = hasSizePrices
    ? `${item.sizePrices.map(s => `${escapeHtml(sizeNameFor(s))} ${escapeHtml(s.price)}`).join(' / ')} <span class="prod-currency">AED</span>`
    : (_hasPrice ? `${escapeHtml(item.price)}<span class="prod-currency">AED</span>` : '');
  _pdPrice.style.display = (hasSizePrices || _hasPrice) ? '' : 'none';

  const sizePricesBlock = document.getElementById('pd-sizeprices-block');
  if (hasSizePrices) {
    document.getElementById('pd-sizeprices-list').innerHTML = item.sizePrices.map(s =>
      `<div class="pd-sizeprice-row"><span class="pd-sizeprice-name">${escapeHtml(sizeNameFor(s))}</span><span class="pd-sizeprice-value">${escapeHtml(s.price)} <span class="prod-currency">AED</span></span></div>`
    ).join('');
    sizePricesBlock.style.display = 'block';
  } else {
    sizePricesBlock.style.display = 'none';
  }

  const ratingRow = document.getElementById('pd-rating-row');
  if (item.rating) {
    const full = Math.round(item.rating);
    document.getElementById('pd-stars').textContent = '★'.repeat(full) + '☆'.repeat(5 - full);
    document.getElementById('pd-rating-num').textContent = `(${item.rating})`;
    ratingRow.style.display = 'flex';
  } else {
    ratingRow.style.display = 'none';
  }

  let chipsHtml = '';
  if (item.sizes && item.sizes.length) chipsHtml += `<div class="prod-sizes">${item.sizes.map(s => `<span class="prod-size-chip">${escapeHtml(sizeNameFor(s))}</span>`).join('')}</div>`;
  if (item.flavors && item.flavors.length) chipsHtml += `<div class="prod-flavors">${item.flavors.map(f => `<span class="prod-flavor-chip">${escapeHtml(f)}</span>`).join('')}</div>`;
  if (item.manaeshTypes && item.manaeshTypes.length) chipsHtml += `<div class="manaesh-types">${item.manaeshTypes.map(t => `<span class="manaesh-chip">${escapeHtml(t)}</span>`).join('')}</div>`;
  document.getElementById('pd-chips').innerHTML = chipsHtml;

  const n = item.nutrition;
  const nutritionBlock = document.getElementById('pd-nutrition-block');
  if (n && (n.calories || n.protein || n.fat || n.carb)) {
    const grid = document.getElementById('pd-nutrition-grid');
    grid.innerHTML = [
      n.calories != null ? `<div class="pd-nutri-item"><div class="pd-nutri-value">${escapeHtml(n.calories)}</div><div class="pd-nutri-label">سعرة حرارية</div></div>` : '',
      n.protein != null ? `<div class="pd-nutri-item"><div class="pd-nutri-value">${escapeHtml(n.protein)}g</div><div class="pd-nutri-label">بروتين</div></div>` : '',
      n.fat != null ? `<div class="pd-nutri-item"><div class="pd-nutri-value">${escapeHtml(n.fat)}g</div><div class="pd-nutri-label">دهون</div></div>` : '',
      n.carb != null ? `<div class="pd-nutri-item"><div class="pd-nutri-value">${escapeHtml(n.carb)}g</div><div class="pd-nutri-label">كارب</div></div>` : '',
    ].join('');
    nutritionBlock.style.display = 'block';
  } else {
    nutritionBlock.style.display = 'none';
  }

  const descBlock = document.getElementById('pd-desc-block');
  const dText = descFor(item);
  if (dText) {
    document.getElementById('pd-desc').textContent = dText;
    descBlock.style.display = 'block';
  } else {
    descBlock.style.display = 'none';
  }
  const dList = document.getElementById('pd-details');
  if (dList) {
    const dItems = detailsFor(item);
    dList.innerHTML = dItems.map(x => '<li>' + escapeHtml(x) + '</li>').join('');
    dList.style.display = dItems.length ? '' : 'none';
  }

  productReturnHome = document.getElementById('view-home').classList.contains('active');
  if (productReturnHome) homeScrollY = window.scrollY;
  document.querySelectorAll('.menu-view.active').forEach(v => v.classList.remove('active'));
  document.getElementById('view-product').classList.add('active');
  window.scrollTo(0, 0);
  /* خطوة تاريخ للمنتج فوق القسم أو فوق الرئيسية */
  if (navViewNow() !== 'product:' + id) markNavView('product:' + id, 'push');
}
window.openProduct = openProduct;

function closeProduct() {
  /* الزرار جوه شاشة المنتج: بنستهلك خطوة التاريخ (من غير رسم) والشاشة بترسم
     بنفسها عشان ترجع لنفس مكان السكرول اللي كانت فيه. */
  navConsumeEntry();
  document.getElementById('view-product').classList.remove('active');
  if (productReturnHome) {
    productReturnHome = false;
    document.getElementById('view-home').classList.add('active');
    window.scrollTo(0, homeScrollY || 0);
    setTimeout(checkScrollIndicator, 200);
    return;
  }
  document.getElementById('view-inner').classList.add('active');
  setTimeout(checkScrollIndicator, 200);
}
window.closeProduct = closeProduct;

function toggleProductFav() {
  currentProductFav = !currentProductFav;
  const btn = document.getElementById('pd-fav-btn');
  btn.textContent = currentProductFav ? '❤️' : '🤍';
  btn.classList.toggle('active', currentProductFav);
}
window.toggleProductFav = toggleProductFav;

/* ══════════════════════════════════════
   الصفحة الرئيسية: سلايدر الهيرو + البحث + درج التنقل + البانر الترويجي + زر الرجوع للأعلى
   كل المحتوى جاي من liveState.heroSettings (مستند siteSettings/hero) — مفيش حاجة hardcoded.
══════════════════════════════════════ */
const reducedMotionMQ = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
function hsSafeHref(u) {
  const s = String(u || '').trim();
  return /^(https?:\/\/|mailto:|tel:|\.\/|\/(?!\/)|#)/i.test(s) ? s : '';
}

/* ── Hero slider ── */
const hsState = { sig: '', idx: 0, n: 0, timer: null, paused: false, root: null };
function hsActiveSlides() {
  const c = liveState.heroSettings || {};
  if (c.enabled === false || !Array.isArray(c.slides)) return [];
  return c.slides.filter(s => s && s.enabled !== false && s.imageUrl);
}
function hsStop() { if (hsState.timer) { clearInterval(hsState.timer); hsState.timer = null; } }
function hsStart() {
  hsStop();
  if (hsState.n < 2 || reducedMotionMQ.matches) return;            // reduced motion → manual navigation only
  const c = liveState.heroSettings || {};
  const ms = Math.max(2, Math.min(20, Number(c.sliderInterval) || 5)) * 1000;
  hsState.timer = setInterval(() => {
    if (hsState.paused || document.hidden) return;
    const v = document.getElementById('view-home');
    if (!v || !v.classList.contains('active')) return;             // don't rotate while another view is open
    hsGo(hsState.idx + 1, false);
  }, ms);
}
function hsGo(i, user) {
  const r = hsState.root;
  if (!r || !hsState.n) return;
  hsState.idx = (i + hsState.n) % hsState.n;
  r.querySelectorAll('.hs-slide').forEach((el, k) => {
    const on = k === hsState.idx;
    el.classList.toggle('is-active', on);
    el.setAttribute('aria-hidden', on ? 'false' : 'true');
    el.inert = !on;
  });
  r.querySelectorAll('.hs-dot').forEach((d, k) => {
    d.classList.toggle('is-active', k === hsState.idx);
    d.setAttribute('aria-current', k === hsState.idx ? 'true' : 'false');
  });
  if (user) hsStart();                                              // restart the countdown after a manual move
}
function hsAttachControls(root) {
  root.addEventListener('click', (e) => {
    const b = e.target.closest ? e.target.closest('[data-hs]') : null;
    if (!b) return;
    const k = b.dataset.hs;
    if (k === 'next') hsGo(hsState.idx + 1, true);                  // RTL: the left arrow goes forward
    else if (k === 'prev') hsGo(hsState.idx - 1, true);
    else if (k === 'dot') hsGo(Number(b.dataset.i) || 0, true);
  });
  root.addEventListener('mouseenter', () => { hsState.paused = true; });
  root.addEventListener('mouseleave', () => { hsState.paused = false; });
  root.addEventListener('focusin', () => { hsState.paused = true; });
  root.addEventListener('focusout', () => { hsState.paused = false; });
  let sx = 0, sy = 0, tracking = false;
  root.addEventListener('pointerdown', (e) => {
    if (e.target.closest && e.target.closest('a,button')) return;
    sx = e.clientX; sy = e.clientY; tracking = true; hsState.paused = true;
  });
  const end = (e, cancel) => {
    if (!tracking) return;
    tracking = false; hsState.paused = !!(e.pointerType === 'mouse' && root.matches(':hover'));
    if (cancel) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) hsGo(hsState.idx + (dx < 0 ? 1 : -1), true);
  };
  root.addEventListener('pointerup', (e) => end(e, false));
  root.addEventListener('pointercancel', (e) => end(e, true));
}
/* returns true when the slider is in charge of the hero (≥1 active slide); false → legacy single-image hero */
function renderHeroSlider(hero) {
  const slides = hsActiveSlides();
  const c = liveState.heroSettings || {};
  let root = document.getElementById('heroSlider');
  if (!slides.length) {
    if (root) { hsStop(); root.remove(); hsState.sig = ''; hsState.root = null; hsState.n = 0; }
    hero.classList.remove('hero-slider-on', 'hs-fit-contain');
    return false;
  }
  hero.classList.remove('hero-fit-contain', 'hero-fit-cover', 'hero-fit-fill');
  hero.classList.add('hero-slider-on');
  try { localStorage.setItem('anwarHeroUrl', cldOptimize(String(slides[0].imageUrl), 1400)); } catch (e) {}   // next visit preloads the first slide
  hero.classList.toggle('hs-fit-contain', c.sliderFit === 'contain');
  hero.style.setProperty('--hs-ratio', String(c.sliderRatio || '16/9').replace('/', ' / '));
  const sig = JSON.stringify([slides, c.sliderInterval]);
  if (root && hsState.sig === sig) return true;                     // nothing changed → keep the current slide, no flicker
  hsState.sig = sig;
  if (!root) {
    root = document.createElement('div');
    root.id = 'heroSlider'; root.className = 'hs';
    root.setAttribute('role', 'region'); root.setAttribute('aria-roledescription', 'carousel'); root.setAttribute('aria-label', 'صور أنوار لبنان');
    hero.insertBefore(root, hero.firstChild);
    hsAttachControls(root);
  }
  hsState.root = root; hsState.n = slides.length;
  hsState.idx = Math.min(hsState.idx, slides.length - 1);
  const slidesHtml = slides.map((s, i) => {
    const href = (s.buttonLabel && hsSafeHref(s.buttonUrl)) ? hsSafeHref(s.buttonUrl) : '';
    const hasCap = !!(s.title || s.subtitle || href);
    const cap = hasCap ? `<div class="hs-cap hero-slide-caption">${s.title ? `<div class="hs-title">${escapeHtml(s.title)}</div>` : ''}${s.subtitle ? `<div class="hs-sub">${escapeHtml(s.subtitle)}</div>` : ''}${href ? `<a class="hs-btn" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.buttonLabel)}</a>` : ''}</div>` : '';
    return `<div class="hs-slide${i === hsState.idx ? ' is-active' : ''}" role="group" aria-roledescription="slide" aria-label="${i + 1} / ${slides.length}" aria-hidden="${i === hsState.idx ? 'false' : 'true'}"${i === hsState.idx ? '' : ' inert'}>
      <img class="hs-img" src="${escapeHtml(cldOptimize(s.imageUrl, 1400))}" alt="${escapeHtml(s.title || '')}" ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"/>${hasCap ? '<div class="hs-shade"></div>' : ''}${cap}</div>`;
  }).join('');
  const nav = slides.length > 1
    ? `<button class="hs-arrow hs-next" type="button" data-hs="next" aria-label="الصورة التالية"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>
       <button class="hs-arrow hs-prev" type="button" data-hs="prev" aria-label="الصورة السابقة"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>
       <div class="hs-dots">${slides.map((_, i) => `<button class="hs-dot${i === hsState.idx ? ' is-active' : ''}" type="button" data-hs="dot" data-i="${i}" aria-label="الصورة ${i + 1}" aria-current="${i === hsState.idx ? 'true' : 'false'}"></button>`).join('')}</div>`
    : '';
  root.innerHTML = `<div class="hs-slides">${slidesHtml}</div>${nav}`;
  hsStart();
  return true;
}

/* ══════════════════════════════════════
   HERO ROTATOR — خلفية خضراء ثابتة + طبق بيتغيّر على الشمال
   واللوك-أب والنص على اليمين. الصور في img/hero/.
   مفيش سلايد غير للأقسام اللي ليها صورة طبق حقيقية في HERO_PLATES.
══════════════════════════════════════ */
const HERO_PLATES = {
  /* الهيرو رجع زي ما كان بالظبط. صور الأطباق والخلفية موجودة في img/hero/plates/ وفي img/hero/
     بس مفيش سلايد متفعّل: أول ما نحط مسار هنا السلايد بيرجع يشتغل تاني. */
};
const HERO_TAGLINES = {
  'قوالب الكيك': 'قوالب كيك لكل مناسبة',
  'تشكيلة شوكولاتة': 'شوكولاتة للهدايا والضيافة',
  'المشروبات والتحلية': 'مشروبات وتحلية باردة',
  'فطائر ومعجنات': 'معجنات ساخنة من الفرن',
  'فطير مشلتت': 'فطير مشلتت طازج',
  'نواشف': 'نواشف وكعك للبيت',
  'المكسرات': 'مكسرات محمّصة',
  'عروضنا': 'عروض على أقسام مختارة',
  'مواد غذائية': 'مواد غذائية للبيت',
  'البيتزا': 'بيتزا بعجينة الفرن',
  'حلويات غربية': 'حلويات غربية متنوعة',
  'الحلويات الشرقية': 'حلويات شرقية على الأصول'
};
const HERO_ROT_INTERVAL = 5000;
const heroRot = { slides: [], idx: 0, timer: null, paused: false, front: 0, root: null, busy: false };
function heroPlateSrc(name) {
  const o = window.__heroPlates;
  return (o && o[name]) || HERO_PLATES[name] || '';
}
function heroRotSlides() {
  const out = [];
  (liveState.categories || []).forEach(c => {
    const name = String((c && c.name) || '').trim();
    const plate = heroPlateSrc(name);
    if (!plate) return;
    out.push({ name, plate, tag: HERO_TAGLINES[name] || '' });
  });
  return out;
}
function heroRotStop() { if (heroRot.timer) { clearInterval(heroRot.timer); heroRot.timer = null; } }
function heroRotStart() {
  heroRotStop();
  if (heroRot.slides.length < 2 || reducedMotionMQ.matches) return;
  heroRot.timer = setInterval(() => {
    if (heroRot.paused || document.hidden || heroRot.busy) return;
    heroRotGo(heroRot.idx + 1);
  }, HERO_ROT_INTERVAL);
}
function heroRotPaint(i) {
  const root = heroRot.root;
  if (!root) return;
  const s = heroRot.slides[i] || {};
  const tag = root.querySelector('.hr-tag');
  if (tag) {
    tag.classList.remove('is-in');
    tag.textContent = s.tag || '';
    void tag.offsetWidth;
    tag.classList.add('is-in');
  }
  root.querySelectorAll('.hr-dot').forEach((d, k) => {
    d.classList.toggle('is-on', k === i);
    d.setAttribute('aria-selected', k === i ? 'true' : 'false');
  });
}
async function heroRotShow(i) {
  const s = heroRot.slides[i];
  const root = heroRot.root;
  if (!s || !root) return;
  const imgs = root.querySelectorAll('.hr-plate img');
  if (imgs.length < 2) return;
  const next = imgs[1 - heroRot.front], cur = imgs[heroRot.front];
  heroRot.busy = true;
  try {
    if (next.getAttribute('src') !== s.plate) {
      next.src = s.plate;
      if (next.decode) { try { await next.decode(); } catch (e) {} }
    }
  } finally { heroRot.busy = false; }
  next.classList.add('is-on');
  cur.classList.remove('is-on');
  heroRot.front = 1 - heroRot.front;
  heroRotPaint(i);
}
function heroRotGo(i) {
  const n = heroRot.slides.length;
  if (!n) return;
  heroRot.idx = ((i % n) + n) % n;
  heroRotShow(heroRot.idx);
}
function renderHeroRotator(hero) {
  const slides = heroRotSlides();
  let root = document.getElementById('heroRotator');
  if (!slides.length) {
    if (root) root.remove();
    hero.classList.remove('hero-rotator-on');
    heroRotStop();
    heroRot.slides = []; heroRot.root = null;
    return false;
  }
  const c = liveState.heroSettings || {};
  const ov = document.getElementById('menuHeroOverlay');
  if (ov) ov.style.background = heroOverlayStyle(c.overlay || {});
  const gl = document.getElementById('menuHeroGlow');
  if (gl) gl.style.display = ((c.animation || {}).glow === false) ? 'none' : '';
  heroRot.slides = slides;
  hero.classList.add('hero-rotator-on');
  const sig = slides.map(s => s.plate).join('|');
  if (!root) {
    root = document.createElement('div');
    root.id = 'heroRotator';
    root.className = 'hr';
    root.setAttribute('role', 'region');
    root.setAttribute('aria-roledescription', 'carousel');
    root.setAttribute('aria-label', 'أقسام أنوار لبنان');
    root.innerHTML =
      '<div class="hr-plate"><img alt="" decoding="async" fetchpriority="high"><img alt="" decoding="async"></div>' +
      '<div class="hr-brand"><picture><source media="(max-width:520px)" srcset="img/hero/lockup-mobile.webp"><img class="hr-lockup" src="img/hero/lockup-full.webp" alt="أنوار لبنان — مخبز وحلويات" decoding="async"></picture><div class="hr-tag" aria-live="polite"></div></div>' +
      '<div class="hr-dots"></div>';
    hero.insertBefore(root, hero.firstChild);
    heroRot.root = root;
    heroRot.idx = 0;
    heroRot.front = 0;
    const buf = root.querySelectorAll('.hr-plate img');
    buf[0].src = slides[0].plate;
    buf[0].classList.add('is-on');
    if (buf[1]) buf[1].src = (slides[1] || slides[0]).plate;
    const dots = root.querySelector('.hr-dots');
    if (slides.length > 1) {
      dots.innerHTML = slides.map((s, k) => '<button class="hr-dot" type="button" aria-label="' + escapeHtml(s.name) + '" data-i="' + k + '"></button>').join('');
      dots.addEventListener('click', e => {
        const b = e.target.closest('.hr-dot');
        if (!b) return;
        heroRotGo(Number(b.dataset.i) || 0);
        heroRotStart();
      });
    } else if (dots) { dots.remove(); }
    root.addEventListener('mouseenter', () => { heroRot.paused = true; });
    root.addEventListener('mouseleave', () => { heroRot.paused = false; });
    root.addEventListener('focusin', () => { heroRot.paused = true; });
    root.addEventListener('focusout', () => { heroRot.paused = false; });
    let sx = 0, sy = 0, tracking = false;
    root.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; tracking = true; heroRot.paused = true; });
    root.addEventListener('pointerup', e => {
      if (!tracking) return;
      tracking = false;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        heroRotGo(heroRot.idx + (dx < 0 ? 1 : -1));
        heroRotStart();
      }
      heroRot.paused = !!(e.pointerType === 'mouse' && root.matches(':hover'));
    });
  }
  root.dataset.sig = sig;
  if (root.dataset.shown !== sig) {
    root.dataset.shown = sig;
    heroRot.idx = Math.min(heroRot.idx, slides.length - 1);
    const cur = root.querySelectorAll('.hr-plate img')[heroRot.front];
    if (cur) { cur.src = slides[heroRot.idx].plate; cur.classList.add('is-on'); }
    heroRotPaint(heroRot.idx);
  }
  heroRotStart();
  return true;
}

/* ── البانر الترويجي (بيظهر بس لو متفعّل وفيه صورة) ── */
/* ═══ البانر السفلي: نفس خلفية Moo بالظبط + طبق بيتغيّر + كلام حقيقي ═══ */
const PROMO_PLATES = avifDeep({
  'الحلويات الشرقية': 'img/hero/plates/norm/sharqiya.webp?v=20261208n18',
  'فطير مشلتت': 'img/hero/plates/norm/feteer.webp?v=20261208n18',
  'قوالب الكيك': 'img/hero/plates/norm/cakes.webp?v=20261208n18',
  'تشكيلة شوكولاتة': 'img/hero/plates/norm/chocolate.webp?v=20261208n18',
  'البيتزا': 'img/hero/plates/norm/pizza.webp?v=20261208n18',
  'نواشف': 'img/hero/plates/norm/nawashif.webp?v=20261208n20',
  'المكسرات': 'img/hero/plates/norm/nuts.webp?v=20261208n20',
  'مواد غذائية': 'img/hero/plates/norm/pantry.webp?v=20261208n18',
  'عروضنا': 'img/hero/plates/norm/offers.webp?v=20261208n20',
  'المشروبات والتحلية': 'img/hero/plates/norm/drinks.webp?v=20261208n18',
  'حلويات غربية': 'img/hero/plates/norm/western.webp?v=20261208n20',
  'فطائر ومعجنات': 'img/hero/plates/norm/fatayer.webp?v=20261208n18'
});
/* مصدر واحد للتوقيت: نفس --brand-swap اللي بيستخدمه اسم الهيدر (٧.٥ ث) */
const PROMO_ROT_INTERVAL = Math.round((parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--brand-swap')) || 7.5) * 1000);
const promoRot = { slides: [], idx: 0, front: 0, timer: null, busy: false, root: null, paused: false, fs: '', textTimer: null };
function promoRotSlides() {
  const out = [];
  (liveState.categories || []).forEach(c => {
    const name = String((c && c.name) || '').trim();
    const plate = PROMO_PLATES[name];
    if (!plate) return;
    out.push({ name, plate, tag: HERO_TAGLINES[name] || '' });
  });
  return out;
}
function promoRotStop() { if (promoRot.timer) { clearInterval(promoRot.timer); promoRot.timer = null; } }
function promoRotStart() {
  promoRotStop();
  if (promoRot.slides.length < 2 || reducedMotionMQ.matches) return;
  promoRot.timer = setInterval(() => {
    if (promoRot.paused || document.hidden || promoRot.busy) return;
    promoRotShow(promoRot.idx + 1);
  }, PROMO_ROT_INTERVAL);
}
const promoRotNarrow = window.matchMedia('(max-width:520px)');
function promoRotFit(tag) {
  if (!tag) return;
  /* المقاس بقى من الـCSS: سطرين متسنترين، ومفيش تصغير تلقائي */
  tag.style.fontSize = '';
  return;
  const box = tag.parentElement;
  if (!box) return;
  const avail = box.clientWidth;
  if (!(avail > 20)) return;
  /* البانر بقى سطرين بخط أكبر من الـCSS، فمفيش تصغير تلقائي لسطر واحد */
  if (!promoRotNarrow.matches) { tag.style.fontSize = ''; return; }
  tag.style.fontSize = '';
  const base = parseFloat(getComputedStyle(tag).fontSize) || 12;
  if (!promoRotNarrow.matches) {
    const w = tag.getBoundingClientRect().width;
    if (w > avail) tag.style.fontSize = (Math.max(9, Math.floor(base * avail / w * 10) / 10)) + 'px';
    return;
  }
  const maxH = box.clientHeight * 0.42;
  const fits = (fs) => {
    tag.style.fontSize = fs + 'px';
    const lh = parseFloat(getComputedStyle(tag).lineHeight) || fs * 1.25;
    const h = tag.getBoundingClientRect().height;
    return h <= lh * 2.1 && h <= maxH && tag.scrollWidth <= avail + 2;
  };
  let lo = 9, hi = 30, best = 9;
  for (let k = 0; k < 14; k++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) { best = mid; lo = mid; } else { hi = mid; }
  }
  let size = Math.floor(best * 10) / 10;
  let guard = 0;
  while (size > 9 && !fits(size) && guard++ < 14) size = Math.round((size - 0.5) * 10) / 10;
  tag.style.fontSize = size + 'px';
}
function promoRotFitAll(tag) {
  /* المقاس من الـCSS لكل مقاس شاشة. ممنوع نكتب على محتوى العنوان هنا:
     القياس القديم كان بيمسح تقسيم السطرين ويحط النص خام، فالعنوان كان بيلف تلات سطور */
  promoRot.fs = '';
  if (tag) tag.style.fontSize = '';
}
function promoTwoLines(str) {
  let src = String(str || '');
  /* في الإنجليزي نترجم الجملة الأول وبعدين نقسمها، لأن الترجمة بتتم على الجملة كاملة */
  try { if (_isEn() && window.AnwarI18n && window.AnwarI18n.t) src = window.AnwarI18n.t(src) || src; } catch (e) {}
  const words = src.trim().split(/\s+/).filter(Boolean);
  if (words.length < 3) return escapeHtml(words.join(' '));
  const lens = words.map(w => w.length);
  const sum = lens.reduce((a, b) => a + b, 0) + words.length - 1;
  let best = 1, bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = lens.slice(0, i).reduce((x, y) => x + y, 0) + (i - 1);
    const b = sum - a - 1;
    const d = Math.abs(a - b);
    if (d < bestDiff) { bestDiff = d; best = i; }
  }
  return '<span class="pr-l">' + escapeHtml(words.slice(0, best).join(' ')) + '</span><br><span class="pr-l">' + escapeHtml(words.slice(best).join(' ')) + '</span>';
}
function promoRotPaint(i, instant) {
  const root = promoRot.root;
  if (!root) return;
  const s = promoRot.slides[i] || {};
  const tag = root.querySelector('.pr-tag');
  if (!tag) return;
  const apply = () => {
    tag.innerHTML = promoTwoLines(s.tag || '');
    tag.style.fontSize = promoRot.fs || '';
    tag.classList.add('is-in');
  };
  if (promoRot.textTimer) { clearTimeout(promoRot.textTimer); promoRot.textTimer = null; }
  if (instant || !tag.classList.contains('is-in')) { apply(); return; }
  tag.classList.remove('is-in');
  promoRot.textTimer = setTimeout(apply, 280);
}
function promoRotShow(i) {
  const root = promoRot.root;
  if (!root || promoRot.slides.length < 2) return;
  const n = promoRot.slides.length;
  const k = ((i % n) + n) % n;
  const layers = root.querySelectorAll('.pr-plate img');
  if (!layers.length) return;
  const cur = layers[promoRot.front], next = layers[k];
  if (!next) { promoRot.idx = k; return; }
  if (next === cur) { promoRot.idx = k; return; }
  /* الطبقات اللي بعد التانية مش في الـDOM بصور: بنجهّز اللي بعد الجاية بدري،
     والطبقة نفسها ما بتتعرضش غير لما تكون مكتملة (الجارد تحت). */
  const ahead = layers[(k + 1) % n];
  if (ahead && !ahead.getAttribute('src') && ahead.dataset.src) ahead.src = ahead.dataset.src;
  if (!next.getAttribute('src') && next.dataset.src) { next.src = next.dataset.src; return; }
  /* الصورة لسه مامحمّلتش؟ مانبدّلش — الطبقات كلها بتتحمّل قبل ما التدوير يبدأ */
  /* مش جاهزة؟ منقدّمش idx — نحاول تاني في التكة الجاية بدل ما نتخطى الشريحة
     ونخلي اللي قبلها ظاهرة ١٥ ثانية */
  if (!next.complete || next.naturalWidth === 0) return;
  /* كل حاجة في نفس الفريم الواحد: الطبقة اللي كانت ظاهرة تختفي واللي بعدها تظهر،
     والنص بيتغيّر معاهم. مفيش transition ومفيش انتظار، فالطبق بيفضل ظاهر طول الوقت
     والأكل بس هو اللي بيتغيّر في لحظة واحدة. */
  promoRotPaint(k, false);
  next.classList.add('is-on');
  cur.classList.remove('is-on');
  promoRot.front = k;
  promoRot.idx = k;
}
function promoRotBuild(el, slides) {
  promoRotStop();
  promoRot.slides = slides;
  promoRot.idx = 0;
  promoRot.front = 0;
  promoRot.paused = false;
  const root = el.querySelector('.pr-rot');
  if (!root) return;
  promoRot.root = root;
  /* الـ١٢ طبقة موجودين في الـDOM من الأول، كلهم على نفس الإطار بالظبط.
     وحدة بس opacity 1 والباقي 0. مفيش تبديل src وقت التشغيل خالص. */
  const buf = Array.prototype.slice.call(root.querySelectorAll('.pr-plate img'));
  buf.forEach((im, i) => { im.classList.toggle('is-on', i === 0); });
  promoRotFitAll(root.querySelector('.pr-tag'));
  promoRotPaint(0, true);
  if (!root.dataset.wired) {
    root.dataset.wired = '1';
    /* الوقوف عند اللمس/الهوفر للمؤشر الحقيقي بس. على الموبايل المتصفح بيبعت
       mouseenter مع أول لمسة وبيبعتش mouseleave بعدها، فالتدوير كان بيقف للأبد
       على الشريحة اللي اتلمست. */
    const hoverPause = window.matchMedia('(hover:hover) and (pointer:fine)').matches;
    if (hoverPause) {
      root.addEventListener('mouseenter', () => { promoRot.paused = true; });
      root.addEventListener('mouseleave', () => { promoRot.paused = false; });
      root.addEventListener('focusin', () => { promoRot.paused = true; });
      root.addEventListener('focusout', () => { promoRot.paused = false; });
    }
    window.addEventListener('resize', () => { if (promoRot.root) promoRotFitAll(promoRot.root.querySelector('.pr-tag')); });
  }
  /* بنستنى الطبقات كلها تتحمّل وتتفكّ، وبعدين نبدأ التدوير — كده التبديل فريم واحد
     من غير أي وميض decode. */
  const primed = buf.filter((im) => im.getAttribute('src'));
  const loaded = Promise.all(primed.map((im) => new Promise((res) => {
    if (im.complete && im.naturalWidth) return res();
    let done = false;
    const fin = () => { if (!done) { done = true; res(); } };
    im.addEventListener('load', fin, { once: true });
    im.addEventListener('error', fin, { once: true });
    if (im.decode) im.decode().then(fin).catch(fin);
    const src = im.currentSrc || im.src;
    if (src) { const probe = new Image(); probe.onload = fin; probe.onerror = fin; probe.src = src; }
    setTimeout(fin, 6000);
  })));
  /* لو صورة اتأخرت أو فشلت، بنبدأ التدوير برضه بعد ٦ ثواني — الشريط مايقفش أبدًا */
  Promise.race([loaded, new Promise((r) => setTimeout(r, 6000))]).then(() => { promoRotStart(); });
}
let promoRotSig = '';
function renderPromoBanner() {
  const el = document.getElementById('homePromo');
  if (!el) return;
  const b = (liveState.heroSettings && liveState.heroSettings.promoBanner) || {};
  const pSlides = promoRotSlides();
  /* بصمة المحتوى: لو نفس الشرائح واللغة والإعدادات، مانعيدش البناء. إعادة البناء
     بترجّع الشريط لأول طبق وبتعيد تحميل الـ١٢ صورة، فأي تحديث داتا كان بيخلي
     طبق غلط يظهر مكان اللي الزبون مستنيه. */
  const sig = JSON.stringify([b.enabled === true, String(b.imageUrl || ''), String(b.linkUrl || ''),
    document.documentElement.lang, pSlides.map(s => s.name + '|' + s.plate + '|' + s.tag)]);
  if (sig === promoRotSig && el.dataset.promoBuilt === '1') return;
  promoRotSig = sig;
  if (!(b.enabled === true && b.imageUrl)) { el.dataset.promoBuilt = ''; el.hidden = true; el.innerHTML = ''; promoRotStop(); return; }
  const href = hsSafeHref(b.linkUrl);
  if (pSlides.length) {
    const inner =
      `<div class="pr-bg" data-poster="${escapeHtml(cldOptimize(String(b.imageUrl), 1600))}"></div>` +
      `<div class="pr-plate">${pSlides.map((sl, li) => `<img alt="" decoding="async"${li === 0 ? ' fetchpriority="high" class="is-on"' : ' fetchpriority="low"'} ${li < 2 ? `src="${escapeHtml(sl.plate)}"` : `data-src="${escapeHtml(sl.plate)}"`}>`).join('')}</div>` +
      '<div class="pr-copy"><div class="pr-tag" aria-live="polite"></div></div>';
    el.innerHTML = href
      ? `<a class="promo-banner pr-rot" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" aria-label="عرض ترويجي">${inner}</a>`
      : `<div class="promo-banner pr-rot">${inner}</div>`;
    el.hidden = false;
    el.dataset.promoBuilt = '1';
    promoRotBuild(el, pSlides);
    return;
  }
  const img = `<img class="promo-img" src="${escapeHtml(cldOptimize(String(b.imageUrl), 1600))}" alt="" loading="lazy" decoding="async"/>`;
  el.innerHTML = href
    ? `<a class="promo-banner" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" aria-label="عرض ترويجي">${img}</a>`
    : `<div class="promo-banner">${img}</div>`;
  el.hidden = false;
  const im = el.querySelector('img');
  if (im) im.addEventListener('error', () => { el.hidden = true; }, { once: true });   // broken image → no empty box
}

/* ── البحث ── */
const normAr = s => String(s || '').toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();
let productReturnHome = false, homeScrollY = 0;
/* ── بحث أذكى: اقتراحات وإنت بتكتب، وأقرب نتيجة لو مفيش تطابق ── */
const LAST_SEARCH_KEY = 'anw_last_search';

function arTokens(str) {
  return normAr(str).split(/[\s،,\-.()\/]+/).filter(t => t.length > 1);
}
function arEditDistance(a, b, cap) {
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  const m = a.length, n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > cap) return cap + 1;
    prev = cur;
  }
  return prev[n];
}
function arFuzzyScore(name, q) {
  if (!q) return 0;
  const n = normAr(name);
  if (!n) return 0;
  if (n.includes(q)) return 100;
  for (const t of arTokens(name)) if (t.startsWith(q)) return 80;
  for (const t of arTokens(name)) {
    if (Math.abs(t.length - q.length) <= 2 && arEditDistance(t, q, 1) <= 1) return 60;
  }
  let i = 0;
  for (const ch of n) { if (ch === q[i]) i++; if (i >= q.length) break; }
  return i >= q.length ? 30 : 0;
}
function arNearItems(q, limit) {
  const scored = [];
  for (const cat of liveState.categories) {
    for (const p of (liveState.products[cat.id] || [])) {
      if (!p) continue;
      const sc = Math.max(arFuzzyScore(p.name, q), arFuzzyScore(p.nameEn || '', q), Math.round(arFuzzyScore(p.description, q) * 0.6), Math.round(arFuzzyScore(p.descriptionEn || '', q) * 0.6));
      if (sc >= 30) scored.push({ p, sc, cat });
    }
  }
  scored.sort((a, b) => b.sc - a.sc);
  return scored.slice(0, limit);
}
function renderSuggestChips(list, onPick) {
  const row = document.createElement('div');
  row.className = 'hs-suggest';
  const label = document.createElement('span');
  label.className = 'hs-suggest-l';
  label.textContent = 'جرّب:';
  row.appendChild(label);
  list.forEach(txt => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'hs-chip';
    b.textContent = txt;
    b.addEventListener('click', () => onPick(txt));
    row.appendChild(b);
  });
  return row;
}
function nearHead(text) {
  const h = document.createElement('div');
  h.className = 'hs-near-head';
  h.textContent = text;
  return h;
}
function rememberSearch(q) {
  try {
    if (q && q.trim().length >= 2) localStorage.setItem(LAST_SEARCH_KEY, q.trim());
  } catch (e) {}
}
function lastSearchValue() {
  try { return localStorage.getItem(LAST_SEARCH_KEY) || ''; } catch (e) { return ''; }
}

function runHomeSearch() {
  const input = document.getElementById('homeSearchInput');
  if (!input) return;
  const raw = input.value;
  const q = normAr(raw);
  const clearBtn = document.getElementById('homeSearchClear');
  if (clearBtn) clearBtn.hidden = !raw;
  const grid = document.getElementById('homeGrid'), res = document.getElementById('homeSearchResults');
  const home = document.getElementById('view-home');
  if (!grid || !res || !home) return;
  const cards = Array.from(grid.querySelectorAll('.cat-card, .hg-card'));
  home.classList.toggle('is-searching', !!q);
  if (!q) { cards.forEach(c => c.classList.remove('search-hide')); res.hidden = true; res.innerHTML = ''; return; }
  rememberSearch(raw);
  if (raw && raw.trim().length >= 2) { try { window.AnwarStats && window.AnwarStats.track('search', { search_term: raw.trim() }); } catch (e) {} }

  let catHits = 0;
  cards.forEach(c => {
    const cat = liveState.categories[Number(c.dataset.catIdx)];
    const nm = c.querySelector('.name, .cat-name');
    const hit = !!((cat && normAr(cat.name).includes(q)) || (nm && normAr(nm.textContent).includes(q)));
    c.classList.toggle('search-hide', !hit);
    if (hit) catHits++;
  });

  const items = [];
  const seen = new Set();
  const pushItem = (p) => {
    if (!p || items.length >= 60) return;
    const key = p.id != null ? 'id' + p.id : normAr(p.name) + '|' + (p.imageUrl || '');
    if (seen.has(key)) return;
    seen.add(key);
    items.push(p);
  };
  for (const cat of liveState.categories) {
    for (const p of (liveState.products[cat.id] || [])) {
      if (!p) continue;
      if (normAr(p.name).includes(q) || normAr(p.nameEn || '').includes(q) || normAr(p.description).includes(q) || normAr(p.descriptionEn || '').includes(q)) pushItem(p);
      if (items.length >= 60) break;
    }
    if (items.length >= 60) break;
  }
  // لو اللي اتكتب اسم قسم، نعرض أصنافه كلها (مش بس اللي اسمه فيه الكلمة)
  if (!items.length) {
    for (const cat of liveState.categories) {
      if (!normAr(cat.name).includes(q)) continue;
      for (const p of (liveState.products[cat.id] || [])) pushItem(p);
      if (items.length >= 60) break;
    }
  }

  res.innerHTML = '';
  const pick = (txt) => { input.value = txt; runHomeSearch(); input.focus(); };

  if (items.length) {
    const wrap = document.createElement('div');
    wrap.className = 'products-grid home-search-grid';
    fillProductsGrid(wrap, items, 6);
    res.appendChild(wrap);
    if (items.length < 4) {
      const near = arNearItems(q, 6).filter(x => !items.some(it => it.id === x.p.id));
      if (near.length) {
        res.appendChild(nearHead(L2('More close matches', 'أقرب نتيجة أخرى')));
        const w2 = document.createElement('div');
        w2.className = 'products-grid home-search-grid';
        fillProductsGrid(w2, near.map(x => x.p), 4);
        res.appendChild(w2);
      }
    }
  } else {
    const near = arNearItems(q, 8);
    if (near.length) {
      res.appendChild(nearHead(L2('Nothing exact for «' + raw.trim() + '» — here is the closest', 'لم نجد «' + raw.trim() + '» بالضبط — هذه أقرب نتيجة')));
      res.appendChild(renderSuggestChips(near.slice(0, 4).map(x => nameFor(x.p)).filter(Boolean), pick));
      const wrap = document.createElement('div');
      wrap.className = 'products-grid home-search-grid';
      fillProductsGrid(wrap, near.map(x => x.p), 4);
      res.appendChild(wrap);
    } else if (!catHits) {
      const empty = document.createElement('div');
      empty.className = 'home-search-empty';
      empty.innerHTML = '<div class="hse-ic">🔎</div><div class="hse-t">' + L2('No dish with that name', 'لم نجد أي صنف بهذا الاسم') + '</div><div class="hse-s">' + L2('Try another word, or clear the search to see all categories', 'جرّب كلمة أخرى أو امسح البحث لعرض جميع الأقسام') + '</div>';
      res.appendChild(empty);
      const cats = (liveState.categories || []).map(c => c.name).filter(Boolean).slice(0, 4);
      if (cats.length) res.appendChild(renderSuggestChips(cats, pick));
    }
  }
  res.hidden = res.childNodes.length === 0;
}
(function initHomeSearch() {
  const input = document.getElementById('homeSearchInput');
  if (!input) return;
  let raf = 0;
  input.addEventListener('input', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(runHomeSearch); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && input.value) { input.value = ''; runHomeSearch(); e.stopPropagation(); }
    else if (e.key === 'Enter') input.blur();                         // hide the on-screen keyboard
  });
  document.getElementById('homeSearchClear')?.addEventListener('click', () => { input.value = ''; runHomeSearch(); input.focus(); });
})();

/* لمسة على أي حاجة بعيد عن البحث بتقفل البحث (طلب العميل: أول ما تلمس الشاشة بعيد عنه يقفل) */
document.addEventListener('pointerdown', (e) => {
  if (!homeSearchOpen) return;
  const t = e.target;
  if (!t || !t.closest) return;
  if (t.closest('#homeSearch') || t.closest('.hb-search')) return;
  /* نتائج البحث وكروت الأقسام جزء من البحث — اللمس عليهم بيفتح الصنف مش بيقفل البحث */
  if (t.closest('#homeSearchResults') || t.closest('#homeGrid')) return;
  homeSearchOpen = false;
  const input = document.getElementById('homeSearchInput');
  if (input && input.value) { input.value = ''; runHomeSearch(); }
  if (input && document.activeElement === input) input.blur();
  renderHomeChips();
}, true);

/* ── صفحات الموقع (الفروع / الكيترنج / تابعنا) — المحتوى من لوحة التحكم (siteSettings/hero → pages) ── */
const SITE_PAGE_IDS = ['view-branches', 'view-catering', 'view-social'];
/* الصفحات التلاتة: كل محتواها (العناوين، الفروع، المناسبات، الباقات، الخطوات، نص طلب
   عرض السعر) بقى في siteSettings/hero → pages ويتعدل من لوحة التحكم. اللي هنا اسم
   الصفحة في القوائم بس — مفيش أي محتوى مكتوب في الكود. */
const SITE_PAGE_DEFAULTS = {
  branches: { label: 'الفروع' },
  catering: { label: 'المناسبات' },
  social:   { label: 'تابعنا' }
};

const SOCIAL_NAMES = { facebook: 'فيس بوك', instagram: 'انستجرام', tiktok: 'تيك توك', snapchat: 'سناب شات' };
const PG_ICON = {
  pin: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8c0f14" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
  ph: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8c0f14" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg>',
  cl: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8c0f14" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  wa: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8c0f14" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4.1A8 8 0 1 1 20 11.5z"/></svg>',
  bigpin: '<svg class="pg-pin" width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#8c0f14" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5" fill="#8c0f14"/></svg>'
};
/* ── كاش محلي لبيانات صفحات الموقع (الفروع/المناسبات/تابعنا) ──
   نفس فكرة كاش المنيو: الصفحة بتظهر فورًا من آخر نسخة محفوظة، ولو قراءة فايرستور
   اتأخرت أو فشلت اللينك ما يختفيش والصفحة ما تفضلش فاضية. النسخة المحفوظة بتُستخدم
   بس قبل ما إعدادات الموقع توصل (heroLoaded=false)؛ أول ما توصل، الحيّة هي المرجع
   حتى لو الصفحة اتقفلت أو اتمسح محتواها. */
const __PAGES_CACHE_KEY = 'anwarPagesCacheV1';
const __PAGES_CACHE_MAX_AGE = 1000 * 60 * 60 * 24 * 14; // أسبوعين زي كاش المنيو
let __pagesCacheParsed; // undefined = لسه ما اتقرأش من التخزين
function pagesHaveContent(p) {
  const r = (p && typeof p === 'object') ? p : {};
  const has = (x) => Array.isArray(x) && x.length > 0;
  const b = r.branches || {}, c = r.catering || {}, s = r.social || {};
  if (has(b.items) || has(c.occasions) || has(c.packages) || has(c.steps) || has(s.gallery)) return true;
  return !!(b.title || b.sub || b.eyebrow || b.heroImage || c.title || c.sub || c.eyebrow || c.heroImage
    || s.title || s.sub || s.eyebrow || s.heroImage || c.quoteTitle || c.quoteText || s.contactTitle || s.contactText);
}
function pageHasContent(name, p) {
  const r = p || {};
  const has = (x) => Array.isArray(x) && x.length > 0;
  if (name === 'branches') return has(r.items);
  if (name === 'catering') return has(r.occasions) || has(r.packages) || has(r.steps);
  if (name === 'social') return has(r.gallery) || r.enabled === true;
  return true;
}
function savePagesSnapshot(pages) {
  try {
    if (!pagesHaveContent(pages)) return; // ممنوع نكتب فوق نسخة كويسة بنسخة فاضية
    localStorage.setItem(__PAGES_CACHE_KEY, JSON.stringify({ v: 1, ts: Date.now(), pages }));
    __pagesCacheParsed = pages;
  } catch (e) { /* التخزين ممنوع أو مليان — الصفحة نفسها مش متأثرة */ }
}
function loadPagesSnapshot() {
  if (__pagesCacheParsed !== undefined) return __pagesCacheParsed;
  __pagesCacheParsed = null;
  try {
    const raw = localStorage.getItem(__PAGES_CACHE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s || !pagesHaveContent(s.pages)) return null;
    if (s.ts && (Date.now() - s.ts) > __PAGES_CACHE_MAX_AGE) return null;
    __pagesCacheParsed = s.pages;
  } catch (e) { __pagesCacheParsed = null; }
  return __pagesCacheParsed;
}
/* نسخة ثابتة من محتوى الصفحات (زي menu.json للمنيو): بتتقرا في أول ثانية عشان
   لينك #social / #branches يفتح فورًا، وفايرستور بيستبدلها أول ما يوصل. */
(function seedPagesFromStatic(){
  if (loadPagesSnapshot()) return;
  try {
    fetch('./pages.json', { cache: 'no-cache' })
      .then(function (r) { return (r && r.ok) ? r.json() : null; })
      .then(function (d) {
        /* الملف بقى { asOf, pages }: النسخة الثابتة بتُستخدم وهي طازة بس،
           ولو عدّت المدة (زي كاش المنيو) بنسيبها ونستنى البيانات الحيّة —
           عشان نسخة قديمة ما تفضلش هي اللي بتظهر لو فايرستور ما وصلش. */
        const seed = (d && d.pages) ? d.pages : d;
        if (d && d.pages) {
          const asOf = Date.parse(d.asOf || '');
          if (!asOf || (Date.now() - asOf) > __PAGES_CACHE_MAX_AGE) return;
        }
        if (!seed || !pagesHaveContent(seed) || loadPagesSnapshot()) return;
        savePagesSnapshot(seed);
        safeInvoke(renderSitePages);
        safeInvoke(openSitePageFromHashOnce);
      })
      .catch(function () {});
  } catch (e) {}
})();
/* بيانات صفحات الموقع: الحيّة لو وصلت، وإلا آخر نسخة محفوظة */
function sitePagesCfg() {
  const live = (liveState.heroSettings && liveState.heroSettings.pages) || {};
  if (!liveState.heroLoaded) {
    const cached = loadPagesSnapshot();
    if (cached) return cached;
  }
  return live;
}
/* هل عرفنا شكل الصفحات؟ (البيانات وصلت، أو فيه نسخة محفوظة نعرضها) */
function sitePagesKnown() {
  if (liveState && liveState.heroLoaded) return true;
  return !!loadPagesSnapshot();
}
/* بانرات الصفحات بقت صور جاهزة فيها اسم الصفحة، وبتتقدم من الريبو (مش من إعدادات الموقع) */
const PAGE_HERO_ART = avifDeep({
  branches: 'img/pages/anwar-hero-branches-1600x679-b082792a.jpg',
  catering: 'img/pages/anwar-hero-occasions-1600x680-v2-d35cb966.webp',
  social: 'img/pages/anwar-hero-social-1600x680-491561c0.webp'
});
const PAGE_HERO_NOCOPY = { catering: true };
/* نفس مقاسات هيرو المناسبات: شريط عريض 2400×240 على الديسكت، وصورة 1600×680 على
   الموبايل/التابلت بالطول، ونسخة عربي ونسخة إنجليزي لكل مقاس. التبديل بيحصل عن
   طريق media query في <picture> واللغة عن طريق AnwarI18n.lang. (١٣ ديسمبر) */
const PAGE_HERO_SET = {
  branches: {
    ar: { wide: 'img/pages/branches-hero-ar-2400-20261231.webp',
          narrow: 'img/pages/anwar-hero-branches-1600x679-b082792a.jpg' },
    en: { wide: 'img/pages/branches-hero-en-2400-20261231.webp',
          narrow: 'img/pages/branches-hero-en-1600x679-20270101.jpg' }
  },
  social: {
    ar: { wide: 'img/pages/anwar-hero-social-wide-2400x240-4ab95332.webp',
          narrow: 'img/pages/anwar-hero-social-1600x680-491561c0.webp' },
    en: { wide: 'img/pages/anwar-hero-social-en-wide-2400x240-90c4469f.webp',
          narrow: 'img/pages/anwar-hero-social-en-1600x680-70842d48.webp' }
  }
};
function heroLangIsEn() {
  try {
    return (window.AnwarI18n && window.AnwarI18n.lang)
      ? (window.AnwarI18n.lang === 'en')
      : (document.documentElement.lang === 'en');
  } catch (e) { return false; }
}
function heroSetFor(name) {
  const set = PAGE_HERO_SET[name];
  if (!set) return null;
  return heroLangIsEn() ? set.en : set.ar;
}
function applyHeroSetArt() {
  const pic = document.getElementById('pgHeroPicture');
  if (!pic) return;
  const art = heroSetFor(pic.dataset.set || 'social');
  if (!art) return;
  const so = pic.querySelector('source'), im = pic.querySelector('img');
  if (so) so.srcset = art.wide;
  if (im && im.getAttribute('src') !== art.narrow) im.src = art.narrow;
}
document.addEventListener('anwar:lang', function () { try { applyHeroSetArt(); } catch (e) {} }); /* الرسمة فيها اسم الصفحة، فبنخفي الكتابة فوقها ونسيب الـh1 في الـDOM */
function sitePageCfg(name) {
  const p = sitePagesCfg()[name] || {};
  /* الفروع والكيترنج ظاهرين افتراضيًا لو الحفظ مش مقفّلهم؛ «تابعنا» لازم يتفعّل صراحةً. */
  const base = name === 'social' ? p : Object.assign({ enabled: true }, p);
  if (!PAGE_HERO_ART[name]) return base;
  const cfg = Object.assign({}, base, { heroImage: PAGE_HERO_ART[name], hideHeroCopy: !!PAGE_HERO_NOCOPY[name] });
  if (PAGE_HERO_SET[name]) cfg.heroSet = name;
  return cfg;
}
function sitePageAvailable(name) {
  const p = sitePageCfg(name);
  if (!p) return false;
  /* البيانات لسه ما وصلتش ومفيش نسخة محفوظة: اللينك بيفضل ظاهر والصفحة بتعرض
     حالة تحميل، بدل ما اللينك يختفي من الشريط في أول ثانية. */
  const known = sitePagesKnown();
  if (name === 'social') return p.enabled === true;
  if (p.enabled === false) return false;
  /* صفحة من غير محتوى متحفظش = مفيش رابط ليها، أحسن من صفحة فاضية على الشاشة. */
  if (name === 'branches') return (p.items || []).length > 0 || !known;
  if (name === 'catering') return !!((p.occasions || []).length || (p.packages || []).length) || !known;
  return true;
}
/* أيقونات المنصّات: خطوط ذهبية رفيعة بدل الدواير الملوّنة */
const PG_SOCIAL_ART = {
  instagram: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#FF0069" d="M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077"/></svg>',
  facebook: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#0866FF" d="M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z"/></svg>',
  tiktok: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#FFFFFF" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/></svg>',
  snapchat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#FFFC00" d="M12.206.793c.99 0 4.347.276 5.93 3.821.529 1.193.403 3.219.299 4.847l-.003.06c-.012.18-.022.345-.03.51.075.045.203.09.401.09.3-.016.659-.12 1.033-.301.165-.088.344-.104.464-.104.182 0 .359.029.509.09.45.149.734.479.734.838.015.449-.39.839-1.213 1.168-.089.029-.209.075-.344.119-.45.135-1.139.36-1.333.81-.09.224-.061.524.12.868l.015.015c.06.136 1.526 3.475 4.791 4.014.255.044.435.27.42.509 0 .075-.015.149-.045.225-.24.569-1.273.988-3.146 1.271-.059.091-.12.375-.164.57-.029.179-.074.36-.134.553-.076.271-.27.405-.555.405h-.03c-.135 0-.313-.031-.538-.074-.36-.075-.765-.135-1.273-.135-.3 0-.599.015-.913.074-.6.104-1.123.464-1.723.884-.853.599-1.826 1.288-3.294 1.288-.06 0-.119-.015-.18-.015h-.149c-1.468 0-2.427-.675-3.279-1.288-.599-.42-1.107-.779-1.707-.884-.314-.045-.629-.074-.928-.074-.54 0-.958.089-1.272.149-.211.043-.391.074-.54.074-.374 0-.523-.224-.583-.42-.061-.192-.09-.389-.135-.567-.046-.181-.105-.494-.166-.57-1.918-.222-2.95-.642-3.189-1.226-.031-.063-.052-.15-.055-.225-.015-.243.165-.465.42-.509 3.264-.54 4.73-3.879 4.791-4.02l.016-.029c.18-.345.224-.645.119-.869-.195-.434-.884-.658-1.332-.809-.121-.029-.24-.074-.346-.119-1.107-.435-1.257-.93-1.197-1.273.09-.479.674-.793 1.168-.793.146 0 .27.029.383.074.42.194.789.3 1.104.3.234 0 .384-.06.465-.105l-.046-.569c-.098-1.626-.225-3.651.307-4.837C7.392 1.077 10.739.807 11.727.807l.419-.015h.06z"/></svg>',
  threads: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#EDEDED" d="M18.263 11.097c-.03-3.486-1.92-5.586-5.111-5.586-2.13 0-3.922.963-4.863 2.499l2.062 1.438c.535-.843 1.272-1.543 2.628-1.543 1.528 0 2.318.85 2.544 2.431a15 15 0 0 0-2.236-.173c-4.125 0-6.068 1.867-6.068 4.336s1.943 3.99 4.804 3.99c3.139 0 5.013-2.115 5.781-4.735.798.361 1.348 1.204 1.348 2.47 0 3.387-3.907 5.232-7.22 5.232-4.885 0-8.077-3.207-8.077-8.424 0-6.392 4.223-10.487 9.9-10.487 3.808 0 5.69 1.671 6.97 3.914l2.108-1.475C21.44 2.078 18.331 0 13.663 0 6.227 0 1.168 5.277 1.168 12.934c0 7 4.953 11.066 10.856 11.066 4.878 0 9.809-2.846 9.809-7.716 0-2.545-1.46-4.231-3.569-5.187m-6.33 4.855c-1.077 0-2.026-.512-2.026-1.453 0-1.483 1.822-1.934 3.606-1.934.678 0 1.34.045 1.927.173-.422 1.927-1.671 3.215-3.508 3.214Z"/></svg>',
  talabat: '<svg viewBox="0 0 24 24" fill="none" stroke="#FF5A00" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.6" y="3.6" width="16.8" height="16.8" rx="5"/><path d="M10.2 7.9v7.2a1.7 1.7 0 0 0 1.7 1.7h1.1"/><path d="M8.3 10.2h5.4"/><circle cx="14.6" cy="8" r=".95" fill="currentColor" stroke="none"/></svg>'
};
function siteSocials() {
  return Array.from(document.querySelectorAll('#navDrawerSocial a.ds-social')).map(a => {
    const icon = a.querySelector('.social-mini-icon');
    const kind = icon ? (Array.from(icon.classList).find(c => SOCIAL_NAMES[c]) || '') : '';
    const label = (a.getAttribute('aria-label') || '').replace(SOCIAL_NAMES[kind] || '', '').trim();
    return { kind, name: SOCIAL_NAMES[kind] || label, handle: label, href: a.href, icon: icon ? icon.outerHTML : '' };
  });
}
const PAGE_AR_HERO = {
  branches: { eyebrow: 'زورونا', title: 'فروعنا', sub: 'تلاتة فروع، طعم طازج واحد. اختار الأقرب ليك.' },
  catering: { eyebrow: 'لكل مناسبة', title: 'المناسبات', sub: 'حلويات ومقبلات لبنانية طازجة، تتجهز لمناسبتك وتوصلك بعناية.' }
};
function pageHeroCopy(name, p) {
  const o = Object.assign({}, p);
  if (!_isEn()) {
    const ar = PAGE_AR_HERO[name] || {};
    const hasAr = v => /[\u0600-\u06FF]/.test(String(v || ''));
    ['eyebrow', 'title', 'sub'].forEach(k => { if (ar[k] && !hasAr(o[k])) o[k] = ar[k]; });
  }
  return o;
}
function L2(en, ar) { return _isEn() ? en : ar; }
const SECTION_EN = {
  'بقلاوة': "Baklava",
  'عش البلبل': "Bird's Nest",
  'كنافة': "Kunafa",
  'حلويات شرقية مقلية': "Fried Levantine sweets",
  'هريسة وبسبوسة': "Harissa & Basbousa",
  'مشكل حلويات شرقية': "Mixed Levantine sweets",
  'بيتزا الجبنة': "Cheese pizza",
  'بيتزا اللحوم': "Meat pizza",
  'بيتزا الدجاج': "Chicken pizza",
  'بيتزا السجق واللحوم الباردة': "Sausage & cold cuts pizza",
  'بيتزا السي فود': "Seafood pizza",
  'بيتزا الخضار': "Veggie pizza",
  'بيتزا مميزة ومشكلة': "Special & mixed pizza",
  'بيتزا حلوة': "Sweet pizza",
  'الفطاير السادة والحلوة': "Plain & sweet fateer",
  'فطاير الأجبان': "Cheese fateer",
  'فطاير اللحوم': "Meat fateer",
  'فطاير الدجاج': "Chicken fateer",
  'فطاير الأسماك': "Fish fateer",
  'المشروبات': "Drinks",
  'كاسات الكريمة': "Cream cups",
  'تحالي شرقية': "Levantine sweets"
};
function tr(str) {
  if (!_isEn() || !str) return str;
  if (SECTION_EN[String(str).trim()]) return SECTION_EN[String(str).trim()];
  try { var v = window.AnwarI18n && window.AnwarI18n.t ? window.AnwarI18n.t(str) : null; return v || str; } catch (e) { return str; }
}
function pgHero(p) {
  const artSet = p.heroSet ? heroSetFor(p.heroSet) : null;
  const media = artSet
    ? `<picture id="pgHeroPicture" data-set="${escapeHtml(p.heroSet)}"><source media="(min-width:761px) and (orientation:landscape)" srcset="${escapeHtml(artSet.wide)}"/><img src="${escapeHtml(artSet.narrow)}" alt="" loading="lazy" decoding="async"/></picture>`
    : (p.heroImage ? `<img src="${escapeHtml(cldOptimize(p.heroImage, 1600))}" alt="" loading="lazy" decoding="async"/>` : '');
  return `<section class="pg-hero${(artSet || p.heroImage) ? ' has-img' : ''}${p.hideHeroCopy ? ' hide-copy' : ''}">${media}
    <div class="pg-copy">${p.eyebrow ? `<p class="pg-eyebrow">${escapeHtml(p.eyebrow)}</p>` : ''}${p.title ? `<h1>${escapeHtml(p.title)}</h1>` : ''}${p.sub ? `<p class="pg-sub">${escapeHtml(p.sub)}</p>` : ''}</div></section>`;
}
function pgSection(title) { return `<div class="pg-sh"><h2>${escapeHtml(title)}</h2></div>`; }
const PG_MAP_ART = '<svg class="pg-mapart" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="400" height="300" fill="#e8e8e4"/><path d="M0 70 L400 105 L400 125 L0 92Z M0 195 L400 170 L400 188 L0 213Z" fill="#fff"/><path d="M95 0 L128 300 L108 300 L76 0Z M262 0 L280 300 L262 300 L246 0Z" fill="#f6f6f3"/><rect x="250" y="18" width="70" height="40" rx="8" fill="#d6e6d4"/></svg><svg class="pg-pin" width="44" height="54" viewBox="0 0 24 28" aria-hidden="true"><ellipse cx="12" cy="25.5" rx="5" ry="1.6" fill="rgba(0,0,0,.18)"/><path d="M12 24s8-7 8-13A8 8 0 0 0 4 11c0 6 8 13 8 13z" fill="#8c0f14"/><circle cx="12" cy="11" r="3" fill="#fff"/></svg>';
function pgBottom(p) {
  const img = p.bottomImage || p.heroImage || '';
  return `<section class="pg-bottom${img ? ' has-img' : ''}">${img ? `<img src="${escapeHtml(cldOptimize(img, 1600))}" alt="" loading="lazy" decoding="async"/>` : ''}
    <div class="pg-copy"><h2>${L2('Can’t visit us today?', 'لا تستطيع زيارتنا اليوم؟')}</h2><p>${L2('Get our fresh baked goods and sweets delivered straight to your door.', 'اطلب منتجاتنا الطازجة والحلويات لتصل إلى باب المنزل.')}</p></div></section>`;
}
/* ── خريطة الفرع ────────────────────────────────────────────────────────
   الأدمن بيحط «رابط الاتجاهات» لكل فرع، وهو رابط مختصر (maps.app.goo.gl)
   مش بيتفتح جوه الصفحة (Google بيمنع الـembed ليه). فالخريطة بتتبني من
   الـCID بتاع المكان اللي الرابط ده بيوصله بالظبط، ومربوطة بنص الرابط نفسه:
   لو الرابط اتغيّر، الخريطة بتختفي بدل ما توري مكان غلط. مفيش إحداثيات
   مخترعة هنا — دي هوية المكان اللي الرابط بيشاور عليه. */
const BRANCH_MAPS = {
  'https://maps.app.goo.gl/GKNfJciwtpbubGek7?g_st=ac': '0x4f30b026d1a6d030',
  'https://maps.app.goo.gl/xUMfKNcSxCxhcXNx9': '0xb0b990099adf0c9a',
  'https://maps.app.goo.gl/bVNuioGiiid4NvuM9': '0x52eb913d15411173'
};
function branchMapCid(b) {
  const raw = String((b && b.mapUrl) || '').trim();
  if (!raw) return '';
  if (BRANCH_MAPS[raw]) return BRANCH_MAPS[raw];
  const bare = raw.split('#')[0].replace(/[?&]g_st=[^&]*/g, '').replace(/[?&]$/, '');
  return BRANCH_MAPS[bare] || '';
}
function branchCidDec(cid) { try { return BigInt(cid).toString(); } catch (e) { return ''; } }
/* لو الأدمن حفظ «رابط الإمبيد» نفسه في خانة الاتجاهات: بنطلع منه هوية المكان
   عشان الخريطة ترسم جوه الصفحة، وما نستخدمهوش كلينك أبدًا. (١٨ ديسمبر) */
function branchCidFromEmbed(raw) {
  const m = /!1s(0x[0-9a-f]+):(0x[0-9a-f]+)/i.exec(String(raw || ''));
  if (!m) return '';
  try { return BigInt(m[2]).toString(); } catch (e) { return ''; }
}
/* رابط الاتجاهات اللي بيتفتح للزائر: رابط خرائط عادي في تاب جديد.
   ممنوع أي رابط /maps/embed يتحط في href — جوجل بترفضه بره إطار. */
function branchMapsLink(b) {
  const raw = String((b && b.mapUrl) || '').trim();
  if (raw && !/\/maps\/embed/i.test(raw)) return raw;
  const cid = branchCidDec(branchMapCid(b)) || branchCidFromEmbed(raw);
  if (cid) return 'https://www.google.com/maps?cid=' + cid;
  const q = [b && b.name, b && b.area, b && b.address].filter(Boolean).join(' ').trim();
  return q ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q) : '';
}
/* ساعات العمل: اللوحة أولًا. المالك قال المواعيد دي لكل الفروع (١٠ ديسمبر)
   ولسه مش مكتوبة في اللوحة، فبنستخدمها كافتراضي بس — أول ما تتكتب في اللوحة
   هي اللي تظهر، ومفيش حاجة بتتغيّر في الكود. */
const BRANCH_HOURS_FALLBACK = { ar: '٦:٠٠ ص – ١٢:٠٠ ص', en: '6:00 AM – 12:00 midnight' };
function branchHours(b) {
  const own = String((b && b.hours) || '').trim();
  return own || BRANCH_HOURS_FALLBACK[_isEn() ? 'en' : 'ar'];
}
/* المواعيد بتتخزن عربي في البيانات، ولازم تتقرا إنجليزي في الوضع الإنجليزي:
   «٦:٠٠ ص – ١٢:٠٠ ص» تبقى «6:00 AM – 12:00 AM». تحويل أرقام + ص/م بس. (١ يناير) */
function branchHoursEn(txt) {
  const s = String(txt || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\s+/g, ' ').trim();
  if (!s) return s;
  const m = s.match(/^(\d{1,2})[:.](\d{2})\s*(ص|م|am|pm)?\s*(?:-|–|—|to|الى|إلى)\s*(\d{1,2})[:.](\d{2})\s*(ص|م|am|pm)?$/i);
  if (!m) return s;
  const mer = (x, def) => !x ? def : (/^(ص|am)$/i.test(x) ? 'AM' : (/^(م|pm)$/i.test(x) ? 'PM' : def));
  return m[1] + ':' + m[2] + ' ' + mer(m[3], 'AM') + ' – ' + m[4] + ':' + m[5] + ' ' + mer(m[6], 'PM');
}
/* العناوين في البيانات عربي. لو الأدمن حط addressEn بنستخدمه، وإلا ترجمة أمينة
   للعنوان العربي الموجود — مش عنوان جديد. (١ يناير) */
const BRANCH_ADDR_EN = {
  'شارع الشيخ محمد بن حمد الشرقي، وسط المدينة، دبا الفجيرة': 'Sheikh Mohammed bin Hamad Al Sharqi St, City Centre, Dibba Fujairah',
  'مربح، الفجيرة': 'Murbah, Fujairah',
  'الرفاعة، دبا الفجيرة': "Al Rifaa, Dibba Fujairah"
};
function branchAddr(b) {
  if (!b) return '';
  const ar = String(b.address || '').trim();
  if (!_isEn()) return ar;
  const own = String(b.addressEn || '').trim();
  return own || BRANCH_ADDR_EN[ar] || ar;
}
/* «مفتوح الآن» من ساعات العمل نفسها. لو النص مش بصيغة مقروءة (٩:٠٠ ص - ١٢:٠٠ م)
   بنرجّع null ومانعرضش أي مؤشر، بدل ما نوري حالة غلط للزبون.
   التوقيت بتوقيت الإمارات (UTC+4) لأن كل الفروع هناك. */
function branchOpenState(hours) {
  const txt = String(hours || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\s+/g, ' ').trim();
  if (!txt) return null;
  const shiftRe = /^(\d{1,2})[:.](\d{2}) ?(ص|م|am|pm|midnight|noon)? ?(?:-|–|—|to|الى|إلى)+ ?(\d{1,2})[:.](\d{2}) ?(ص|م|am|pm|midnight|noon)?$/i;
  const toMin = (h, m, mer) => {
    let hh = +h, mm = +m;
    if (mm > 59 || hh > 24) return null;
    if (mer) {
      if (/^(midnight|منتصف)$/i.test(mer)) return hh === 12 || hh === 24 ? 0 : null;
      if (/^(noon|ظهرا|ظهرًا)$/i.test(mer)) return hh === 12 ? 720 : null;
      const pm = /^(م|pm)$/i.test(mer);
      if (hh > 12 || hh === 0) return null;
      hh = (hh % 12) + (pm ? 12 : 0);
    } else if (hh === 24) { hh = 0; }
    return hh * 60 + mm;
  };
  const shifts = [];
  for (const part of txt.split(/[,،/|]|\bو\b/)) {
    const m = part.trim().match(shiftRe);
    if (!m) continue;
    const a = toMin(m[1], m[2], m[3]), z = toMin(m[4], m[5], m[6]);
    if (a == null || z == null || a === z) continue;
    shifts.push([a, z]);
  }
  if (!shifts.length) return null;
  const nowUtc = new Date();
  const nowMin = (nowUtc.getUTCHours() * 60 + nowUtc.getUTCMinutes() + 240) % 1440;
  return shifts.some(([a, z]) => (z > a ? (nowMin >= a && nowMin < z) : (nowMin >= a || nowMin < z)));
}
/* صور الفروع بقت صح في البيانات نفسها (٣١ ديسمبر) — الجدول المؤقت اتشال
   عشان ما يبدلش الصور تاني. */
/* ── تصحيح صور الفروع (مؤقت) ──────────────────────────────────────────
   صورتي «فرع مربح» و«الرفاعة» متبادلتين في بيانات لوحة التحكم (Firestore)،
   والصفحة الحية بتقرا الفرعين من هناك مش من pages.json. فبنعرض صورة كل فرع
   الصح هنا لحد ما يتصلحوا من اللوحة نفسها، وبعدها الجدول ده يتشال.
   مربوط بنص رابط الصورة، فلو صورة اتغيّرت في اللوحة الجدول مش بيلمسها. */
const BRANCH_PHOTO_FIX = {
  'https://res.cloudinary.com/equ8tj7v/image/upload/v1796663497/n1biamrzanbwowjgpjpx.png':
    'https://res.cloudinary.com/equ8tj7v/image/upload/v1796663549/xmtrmktryeouothxybux.png',
  'https://res.cloudinary.com/equ8tj7v/image/upload/v1796663549/xmtrmktryeouothxybux.png':
    'https://res.cloudinary.com/equ8tj7v/image/upload/v1796663497/n1biamrzanbwowjgpjpx.png'
};
function branchPhoto(b) {
  const own = String((b && b.image) || '').trim();
  return own ? (BRANCH_PHOTO_FIX[own] || own) : '';
}
/* كارت الفرع زي ما هو: الصورة على جنب، والاسم والهاتف والأزرار على الجنب التاني.
   اللي اتضاف جوه نفس الكارت: الساعات بخط كبير، وخريطة صغيرة، والأزرار بقت أصغر
   عشان تاخد مكانها. أي حقل فاضي في اللوحة بيتشال من الكارت خالص. */
/* أيقونات الكارت الجديد: ساعة للشريحة، سهم للاتجاهات، وواتساب أبيض جوه الزرار الأحمر */
const PG_CLOCK = '<svg class="bclock" viewBox="0 0 24 24" fill="none" stroke="#a8703f" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/></svg>';
const PG_NAV = '<svg viewBox="0 0 24 24" fill="none" stroke="#8c0f14" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11l18-8-8 18-2.5-7.5L3 11z"/></svg>';
const PG_WA_W = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4.1A8 8 0 1 1 20 11.5z"/></svg>';
const PG_PH_W = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg>';
/* أرقام واتساب للفروع اللي رقمها في اللوحة أرضي: بنعرض رقم الواتساب ونفتح عليه،
   واللوحة زي ما هي. دبا رقمه الأرضي 092442889 وواتسابه 0507082056 (Moo، ١٠ ديسمبر) */
const BRANCH_WA_NUMBER = { '092442889': '0507082056' };
/* رقم الفرع في زرار: الموبايل بيفتح واتساب على +971، والأرضي (زي ٠٩...) بيفتح
   اتصال لأن واتساب مش بيشتغل على الخطوط الأرضية. */
function branchPhoneLink(p) {
  let d = String(p || '').replace(/[^0-9]/g, '');
  if (d.indexOf('971') === 0) d = d.slice(3);
  d = d.replace(/^0+/, '');
  if (!d) return '';
  const intl = '971' + d;
  return /^5[0-9]{8}$/.test(d) ? 'https://wa.me/' + intl : 'tel:+' + intl;
}
/* كارت الفرع: الصورة على جنب، وعمود النص فيه الحالة والاسم (مع المنطقة) وساعات
   العمل في شريحة وخريطة صغيرة، والرقم بقى زرار أحمر. أي حقل فاضي مش بيظهر. */
function applyBwide(root){
  (root || document).querySelectorAll('img[data-bwide]').forEach(function(im){
    var art = im.closest('article');
    if (art && im.complete && im.naturalWidth) art.classList.toggle('pg-bwide', im.naturalWidth > im.naturalHeight * 1.08);
  });
}
document.addEventListener('load', function(e){
  var im = e.target;
  if (!im || im.tagName !== 'IMG' || !im.hasAttribute('data-bwide')) return;
  var art = im.closest('article');
  if (art) art.classList.toggle('pg-bwide', im.naturalWidth > im.naturalHeight * 1.08);
}, true);

function branchCardHtml(b, feat, multi) {
  const cid = branchCidDec(branchMapCid(b)) || branchCidFromEmbed(b.mapUrl);
  const mapsLink = branchMapsLink(b);
  const hours = branchHours(b);
  const hoursTxt = _isEn() ? branchHoursEn(hours) : hours;
  const live = branchOpenState(hours);
  const onLbl = L2('Open now', 'مفتوح الآن'), offLbl = L2('Closed now', 'مغلق الآن');
  /* الحالة: لو الأدمن حط «مفتوح/مغلق» بنحترمه. لو لأ، بتتحسب من الساعات
     وبتتحدث كل دقيقة من غير ما نلمس باقي الكارت. */
  const st = b.status === 'open' || b.status === 'closed'
    ? `<span class="pg-bst ${b.status === 'open' ? 'o' : 'c'}">${b.status === 'open' ? onLbl : offLbl}</span>`
    : (live === null ? '' : `<span class="pg-bst ${live ? 'o' : 'c'}" data-hours="${escapeHtml(hours)}" data-on="${escapeHtml(onLbl)}" data-off="${escapeHtml(offLbl)}">${live ? onLbl : offLbl}</span>`);
  const sv = String(b.services || '').split(/[,،\n]/).map(x => x.trim()).filter(Boolean);
  /* الشارة بتتشال لو نصها هو نفس اسم الفرع، عشان ما نكررش نفس الكلمة مرتين */
  const tagLabel = L2('MAIN BRANCH', 'الفرع الرئيسي');
  const tag = feat && multi && String(b.name || '').trim() !== tagLabel ? `<span class="pg-tag">${tagLabel}</span>` : '';
  const img = branchPhoto(b);
  /* onload بيحط كلاس pg-bwide لو الصورة بالعرض، فالترتيب يتظبط أول ما الصورة توصل */
  /* PREVIEW: الـonload كان بيتلغي بالـCSP (script-src من غير unsafe-inline)، فالصورة العريضة
     ما كانتش بتاخد pg-bwide. بقى data-bwide + مستمع load واحد في الكابتشر. */
  const photo = img ? `<img src="${escapeHtml(cldOptimize(img, 900))}" alt="${escapeHtml(b.name)}" loading="lazy" decoding="async" data-bwide="1"/>` : PG_MAP_ART;
  /* الخريطة الصغيرة للفرجة بس: الإطار نفسه مالوش لمس (pointer-events:none)، والكارت
     كله لينك على صفحة المكان الحقيقية في جوجل. كده لو حد داس على «خرائط Google»
     جوه الإطار مش هيطلع لصفحة الإيمبد اللي جوجل بترفضها. */
  /* الخريطة بقت رسمة ثابتة، مفيش إطار جوجل خالص: على الموبايل كان الإطار بيسحب
     الصفحة كلها لصفحة الإمبيد من غير لمسة. الرسمة بتاخد نفس المساحة، والاتجاهات
     زرار عادي بيتفتح في تاب جديد — مفيش حاجة على الصفحة تقدر تودّي الزائر لغيره. (١٩ ديسمبر) */
  /* الخريطة رجعت إطار جوجل حقيقي مبني من CID الفرع، وفوقه/حواليه مفيش أي لينك
     ومفيش معالج لمس خالص: الإطار نفسه pointer-events:none فمستحيل توصله لمسة،
     والكارت مش ملفوف في <a>. الرسمة بتاعتنا قاعدة تحته كاحتياطي: بتفضل ظاهرة
     لحد ما الإطار يحمّل، وبتفضل مكانها لو الإطار فشل — مش هي الخريطة نفسها.
     (١٩ ديسمبر) */
  const map = cid ? `<div class="pg-bmapmini">${PG_MAP_ART}<iframe class="pg-bmapframe" src="https://www.google.com/maps?cid=${cid}&output=embed&hl=${_isEn() ? 'en' : 'ar'}" loading="eager" referrerpolicy="no-referrer-when-downgrade" sandbox="allow-scripts allow-same-origin allow-forms" tabindex="-1" title="${escapeHtml(b.name || '')}"></iframe></div>` : '';
  /* الاسم كامل: «الفرع الرئيسي - دبا» بدل ما المنطقة تبقى سطر لوحده بيتقص */
  const nm = b.area ? `${b.name} - ${b.area}` : b.name;
  const phoneDigits = String(b.phone || '').replace(/[^0-9]/g, '');
  const shownPhone = BRANCH_WA_NUMBER[phoneDigits] || b.phone;
  const tel = branchPhoneLink(shownPhone);
  const isWa = tel.indexOf('https://wa.me/') === 0;
  const phoneBtn = tel
    ? `<a class="pg-bwa" href="${escapeHtml(tel)}"${isWa ? ' target="_blank" rel="noopener noreferrer"' : ''}>${isWa ? PG_WA_W : PG_PH_W}<span dir="ltr">${escapeHtml(shownPhone)}</span></a>`
    : '';
  const chip = hours ? `<div class="pg-bhrs">${PG_CLOCK}<span class="lbl">${L2('every day', 'يوميًا')}</span><strong dir="auto">${escapeHtml(hoursTxt)}</strong></div>` : '';
  return `<article class="${feat ? 'pg-feat' : 'pg-bcard'}"><div class="pg-bmap pg-bphoto">${photo}${tag}</div>
      <div class="pg-bhead">${st}
        <div class="pg-btop"><h3 dir="auto">${escapeHtml(nm)}</h3>${chip}</div>
        ${branchAddr(b) ? `<p class="pg-brow">${PG_ICON.pin}<span dir="auto">${escapeHtml(branchAddr(b))}</span></p>` : ''}
        ${phoneBtn}
      </div>
      ${chip.replace('class="pg-bhrs"', 'class="pg-bhrs pg-bhrs-m"').replace(/<span class="lbl">[^<]*<\/span>/, '')}
      ${map}
      ${mapsLink ? `<div class="pg-bbt"><a class="s" href="${escapeHtml(mapsLink)}" target="_blank" rel="noopener noreferrer">${PG_NAV}<span>${L2('Get directions', 'الاتجاهات')}</span></a></div>` : ''}
      </article>`;
}
/* إطار الخريطة بيبان أول ما يحمّل (كلاس on). لو ما حمّلش، رسمة الموقع اللي
   تحته هي اللي بتفضل باينة — مش مربع فاضي. مفيش أي مستمع دوس هنا. */
function wireBranchMaps() {
  const scope = document.getElementById('pgBranches');
  if (!scope) return;
  const reveal = (f) => { if (f && f.classList) f.classList.add('on'); };
  scope.querySelectorAll('.pg-bmapframe').forEach((f) => {
    if (f.dataset.pgWired === '1') return;
    f.dataset.pgWired = '1';
    f.addEventListener('load', () => reveal(f));
  });
  if (scope.dataset.pgMapWatch !== '1') {
    scope.dataset.pgMapWatch = '1';
    /* load مش بيعمل bubble، بس الكابتشر بيوصله قبل ما يوصل للإطار */
    scope.addEventListener('load', (e) => {
      const t = e.target;
      if (t && t.tagName === 'IFRAME' && t.classList.contains('pg-bmapframe')) reveal(t);
    }, true);
  }
}
const BRANCHES_FAN_COPY = {
  eyebrow: 'ANWAR LEBANON · BRANCHES',
  titleAr: ['فروعنا', 'قريبة منك'],
  titleEn: ['Our branches', 'close to you'],
  subAr: 'ثلاثة فروع في الفجيرة، ولكلٍّ منها عنوانه وساعات عمله ورقمٌ يجيبك على الواتساب. اختر الفرع الأقرب إليك، واعرف طريقه من هنا.',
  subEn: 'Three branches across Fujairah, each with its own address, its hours, and a WhatsApp number that answers. Pick the nearest one and find your way there.',
  chips: [
    { ar: 'دبا الفجيرة', en: 'Dibba', go: 'dibba' },
    { ar: 'الرفاعة', en: 'Al Rifa’a', go: 'rifaa' },
    { ar: 'مربح', en: 'Mirbah', go: 'mirbah' },
    { ar: 'يوميًا ٦ ص – ١٢ م', en: 'Daily 6 am – 12 midnight' }
  ]
};
function renderBranchesPage(p) {
  p = pageHeroCopy('branches', p);
  const items = p.items || [];
  /* مفيش سطر «٣ فروع» تحت الهيرو ومفيش بانر في آخر الصفحة: البانر كان نفس صورة
     الهيرو فمش بيضيف حاجة، والمساحة اللي كانوا واخدينها بقت للكروت (١٠ ديسمبر، Moo) */
  const html = pgHero(p) + `<div class="pg-wrap">
    ${items.length ? branchCardHtml(items[0], true, items.length > 1) : ''}${items.length > 1 ? `<div class="pg-bgrid">${items.slice(1).map(b => branchCardHtml(b, false, false)).join('')}</div>` : ''}
  </div>`;
  /* الصور مش كلها بنفس الشكل: اللي صورته بالعرض (دبا ومربح) بنخلي الصورة فوق
     بعرض الكارت والتفاصيل تحتها، واللي صورته طولية (الرفاعة) تفضل الصورة جنب
     النص. القرار من مقاس الصورة نفسها مش من اسمها.
     (كانت السطور دي بعد return فماكانتش بتتنفذ خالص، والـ onload اللي في القالب
     الـ CSP بيمنعه — فالكروت كانت بتطلع «صورة جنب النص» لحد ما حد يلمسها.) */
  requestAnimationFrame(() => { markBranchPhotoLayout(); watchBranchPhotoLayout(); wireBranchMaps(); });
  startBranchStateTick();
  return html;
}
/* حارس دائم لصفحة الفروع: أي صورة تخلص تحميل أو أي إعادة رسم للكروت بتعيد تمييز
   الترتيب. بيمشي على childList بس (والتمييز بيغيّر كلاس = attribute) فمستحيل
   يشغّل نفسه في لوب. */
let branchPhotoObserver = null;
function watchBranchPhotoLayout() {
  const scope = document.getElementById('pgBranches');
  if (!scope || scope.dataset.pgPhotoWatch === '1') return;
  scope.dataset.pgPhotoWatch = '1';
  const rerun = () => requestAnimationFrame(() => markBranchPhotoLayout());
  scope.addEventListener('load', rerun, true);
  if (branchPhotoObserver) branchPhotoObserver.disconnect();
  branchPhotoObserver = new MutationObserver(rerun);
  branchPhotoObserver.observe(scope, { childList: true, subtree: true });
}
function markBranchPhotoLayout() {
  const scope = document.getElementById('pgBranches');
  if (!scope) return;
  scope.querySelectorAll('.pg-feat, .pg-bcard').forEach(card => {
    const img = card.querySelector('.pg-bphoto img');
    if (!img) return;
    const mark = () => {
      if (!img.naturalWidth || !img.naturalHeight) return;
      card.classList.toggle('pg-bwide', img.naturalWidth > img.naturalHeight * 1.08);
    };
    if (img.complete) mark(); else img.addEventListener('load', mark, {once: true});
  });
}
/* مؤشر «مفتوح الآن» بيتحدث كل دقيقة من غير إعادة رسم الصفحة:
   بيغيّر الكلمة واللون بس، فمفيش أي خطر على الشاشة. */
let branchStateTick = null;
function startBranchStateTick() {
  if (branchStateTick) return;
  branchStateTick = setInterval(() => {
    const pills = document.querySelectorAll('#pgBranches .pg-bst[data-hours]');
    if (!pills.length) return;
    pills.forEach(pill => {
      const live = branchOpenState(pill.dataset.hours || '');
      if (live === null) return;
      pill.classList.toggle('o', live);
      pill.classList.toggle('c', !live);
      pill.textContent = live ? (pill.dataset.on || '') : (pill.dataset.off || '');
    });
  }, 60000);
}
function pgSection2(eyebrow, title) { return `<div class="pg-sh"><p class="pg-eyebrow">— ${escapeHtml(eyebrow)} —</p><h2>${escapeHtml(title)}</h2></div>`; }
function renderCateringPage(p) {
  p = pageHeroCopy('catering', p);
  let h = pgHero(p) + '<div class="pg-wrap">';
  if ((p.occasions || []).length) h += pgSection2(L2('OCCASIONS', 'المناسبات'), L2('We cater to every moment', 'نهتم بكل مناسبة')) + `<div class="pg-grid">${p.occasions.map(o => `<article class="pg-occ"><div class="pg-body"><h3 dir="auto">${escapeHtml(o.title)}</h3></div></article>`).join('')}</div>`;
  if ((p.packages || []).length) h += pgSection2(L2('PACKAGES', 'الباقات'), L2('Choose your tray', 'اختر الصينية')) + `<div class="pg-grid">${p.packages.map(k2 => `<article class="pg-pk${k2.hot ? ' hot' : ''}">${k2.hot ? `<span class="pg-tag">${L2('MOST POPULAR', 'الأكثر طلباً')}</span>` : ''}<div class="pg-body"><h3 dir="auto">${escapeHtml(k2.title)}</h3>${k2.guests ? `<p class="pg-guests" dir="auto">${escapeHtml(k2.guests)}</p>` : ''}${k2.includes ? `<ul>${String(k2.includes).split('\n').map(x => x.trim()).filter(Boolean).map(x => `<li dir="auto">${escapeHtml(x)}</li>`).join('')}</ul>` : ''}</div></article>`).join('')}</div>`;
  return h + '</div>';
}
/* لينكات المومو نفسه — بتتستخدم زي ما هي على الصفحة */
const SOCIAL_LINKS = {
  facebook: 'https://www.facebook.com/share/1GuWtZqcrY/',
  instagram: 'https://www.instagram.com/anwarlebanon_bakery?igsh=Ynk2NzFobnBjNTB0',
  tiktok: 'https://www.tiktok.com/@anwarlebanon?_r=1&_t=ZS-93tVNM4qtjp',
  snapchat: 'https://www.snapchat.com/add/anwarlebanon?share_id=r_ux18DiS8g&locale=ar-EG'
};
const SOCIAL_SUBS = {
  facebook: { text: 'مخبز وحلويات أنوار لبنان', full: 'مخبز وحلويات أنوار لبنان - Anwar Lebanon Bakery & Sweets' },
  instagram: { text: 'anwarlebanon_bakery' },
  tiktok: { text: 'anwarlebanon' },
  snapchat: { text: 'anwarlebanon' }
};
const EXTRA_SOCIAL = [
  { kind: 'talabat', name: 'طلبات', href: 'https://www.talabat.com/ar/uae/restaurant/788269/anwar-lebanon-bakery-and-sweets-qidfa?aid=3899', cta: 'اطلب الآن' },
  { kind: 'threads', name: 'ثريد', handle: 'anwarlebanon_bakery', href: 'https://www.threads.com/@anwarlebanon_bakery', dir: 'ltr' }
];
const TINT = {"facebook": "#0866FF", "instagram": "#FF0069", "tiktok": "#25F4EE", "snapchat": "#FFFC00", "threads": "#FFFFFF", "talabat": "#FF5A00"};
const TINT_A = {"facebook": "26%", "instagram": "26%", "tiktok": "30%", "snapchat": "26%", "threads": "18%", "talabat": "26%"};
/* ═══ تابعنا: كروت مروحية (مفهوم ٣ اللي اختاره Moo، ٢٠ ديسمبر) ═══
   الصفحة بخلفيتها البيضاء زي باقي الموقع، والأخضر والذهب في الكروت نفسها.
   الكروت اللي ورا متباعدة عمدًا (مسافة رأسية كبيرة) فكل كارت منها باين
   ككارت مستقل، مش شريحة رفيعة ورا اللي قدامه. المقاسات كلها نسبة من عرض
   الكارت (--cw) فالصفحة بتتظبط لوحدها على كل شاشة من غير مقاسات ثابتة. */
/* الترتيب من الوش للورا (٣١ ديسمبر، طلب Moo): طلبات أول = الكارت اللي قدام،
   وبعده فيسبوك → إنستغرام → تيك توك → سناب شات → ثريدز. */
const SOCIAL_FAN = [
  { kind: 'talabat', ar: 'طلبات', en: 'Talabat', hd: 'متوفر على طلبات', hdEn: 'Available on Talabat',
    lineAr: 'لطلباتكم والتوصيل إلى منزلكم، اطلبوا الآن عبر تطبيق طلبات.',
    lineEn: 'For your orders and delivery to your door, order now on the Talabat app.' },
  { kind: 'facebook', ar: 'فيسبوك', en: 'Facebook', hd: 'مخبز وحلويات أنوار لبنان', hdEn: 'Anwar Lebanon Bakery' },
  { kind: 'instagram', ar: 'إنستغرام', en: 'Instagram', hd: 'anwarlebanon_bakery',
    lineAr: 'صور المنتجات الجديدة، وتفاصيل الكيك المصنوع على الطلب.',
    lineEn: 'New products and the details of our made-to-order cakes.' },
  { kind: 'tiktok', ar: 'تيك توك', en: 'TikTok', hd: 'anwarlebanon' },
  { kind: 'snapchat', ar: 'سناب شات', en: 'Snapchat', hd: 'anwarlebanon' },
  { kind: 'threads', ar: 'ثريدز', en: 'Threads', hd: 'anwarlebanon_bakery' }
];
function socialFanHref(kind) {
  if (SOCIAL_LINKS[kind]) return SOCIAL_LINKS[kind];
  const x = EXTRA_SOCIAL.find(s => s.kind === kind);
  return x ? x.href : '';
}
function socialFanCard(s, i) {
  const en = _isEn();
  const name = en ? (s.en || s.ar) : s.ar;
  const hd = en ? (s.hdEn || s.hd) : s.hd;
  const hdDir = /[\u0600-\u06FF]/.test(hd) ? 'rtl' : 'ltr';
  const href = socialFanHref(s.kind);
  const art = PG_SOCIAL_ART[s.kind] || '';
  const mark = `<span class="pgsf-mark" role="img" aria-label="${escapeHtml(name)}">${art}</span>`;
  const front = i === 0;
  let inner = `<span class="pgsf-row">${mark}<span class="pgsf-nm">${escapeHtml(name)}</span>` +
    (front ? '' : `<span class="pgsf-hd" dir="${hdDir}">${escapeHtml(hd)}</span>`) + '</span>';
  if (front) {
    inner += `<span class="pgsf-line">${escapeHtml(en ? s.lineEn : s.lineAr)}</span>` +
      `<span class="pgsf-foot"><span class="pgsf-cta">${s.kind === 'talabat' ? (en ? 'Order now' : 'اطلب الآن') : (en ? 'Follow us' : 'تابعنا')}</span>` +
      `<span class="pgsf-hd pgsf-hd--front" dir="${hdDir}">${escapeHtml(hd)}</span></span>`;
  }
  return `<a class="pgsf-card${front ? ' is-front' : ''}" data-kind="${escapeHtml(s.kind)}" style="--i:${i};--tint:${TINT[s.kind] || '#174648'}" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(name + ' — ' + hd)}">${inner}</a>`;
}
const SOCIAL_FAN_COPY = {
  eyebrow: 'ANWAR LEBANON · SOCIAL',
  titleAr: ['تابعنا', 'على كل منصة'],
  titleEn: ['Follow us', 'on every platform'],
  subAr: 'ستة أبواب إلى المخبز، ولكل باب مزاجه: صور، ومقاطع، ولقطات، وأحاديث قصيرة، وطلب إلى باب المنزل.',
  subEn: 'Six doors into the bakery, each with its own mood: photos, clips, moments, short threads, and delivery to your door.'
};
const SOCIAL_CHIPS = [
  { ar: 'طلبات', en: 'Talabat' }, { ar: 'فيسبوك', en: 'Facebook' }, { ar: 'إنستغرام', en: 'Instagram' },
  { ar: 'تيك توك', en: 'TikTok' }, { ar: 'سناب شات', en: 'Snapchat' }, { ar: 'ثريدز', en: 'Threads' }
];
/* حلقات ودقّات ذهبية في الخلفية — حركة هادية على transform بس، مفيش أي إعادة تخطيط */
function socialFanDecor() {
  const dots = [[18, 22, 4], [72, 14, 3], [88, 52, 5], [30, 74, 3], [62, 86, 4], [46, 8, 3], [10, 56, 3], [82, 78, 4]];
  return `<span class="pgsf-ring a" aria-hidden="true"></span><span class="pgsf-ring b" aria-hidden="true"></span>` +
    dots.map((d, i) => `<span class="pgsf-dot d${i + 1}" aria-hidden="true" style="left:${d[0]}%;top:${d[1]}%;width:${d[2]}px;height:${d[2]}px"></span>`).join('');
}
function fanSection(copyCfg, slotHtml, opts) {
  opts = opts || {};
  const en = _isEn();
  const t = en ? copyCfg.titleEn : copyCfg.titleAr;
  const sub = en ? copyCfg.subEn : copyCfg.subAr;
  // الشرائح (pills) اتشالت من الصفحتين — الكروت/الموبايل هي اللي بتفتح التفاصيل. (١ يناير)
  const copy = `<div class="pgsf-copy">` +
    `<p class="pgsf-eyebrow">${escapeHtml(copyCfg.eyebrow)}</p>` +
    `<h2 class="pgsf-title"><span>${escapeHtml(t[0])}</span><em>${escapeHtml(t[1])}</em></h2>` +
    `<p class="pgsf-sub">${escapeHtml(sub)}</p>` +
    `</div>`;
  const fan = `<div class="pgsf${en ? ' is-en' : ''}" dir="${en ? 'ltr' : 'rtl'}" style="--flip:${en ? -1 : 1}">` +
    socialFanDecor() +
    `<div class="${opts.stage || 'pgsf-stage'}">${slotHtml}</div></div>`;
  return `<section class="pgsf-lay${en ? ' is-en' : ''}" dir="${en ? 'ltr' : 'rtl'}">${copy}<div class="pgsf-slot">${fan}</div></section>`;
}
function socialFan() {
  return fanSection(Object.assign({}, SOCIAL_FAN_COPY, { chips: SOCIAL_CHIPS }), SOCIAL_FAN.map(socialFanCard).join(''), {});
}
function socialCard(s) {
  const art = PG_SOCIAL_ART[s.kind];
  const ic = art ? `<div class="pg-si" role="img" aria-label="${escapeHtml(s.name)}">${art}</div>`
                 : `<div class="pg-si ds-social" role="img" aria-label="${escapeHtml(s.name)}">${s.icon}</div>`;
  const href = SOCIAL_LINKS[s.kind] || s.href || '';
  const sub = SOCIAL_SUBS[s.kind] || { text: s.handle || '' };
  const dir = s.dir || (/[\u0600-\u06FF]/.test(sub.text) ? 'rtl' : 'ltr');
  const cta = href
    ? `<a class="ds-btn ds-btn--primary" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.cta || 'تابعنا')}</a>`
    : `<span class="ds-btn ds-btn--primary is-pending" aria-disabled="true">تابعنا</span>`;
  return `<article class="pg-sc" data-kind="${escapeHtml(s.kind||'')}" style="--tint:${TINT[s.kind]||'#174648'};--tint-a:${TINT_A[s.kind]||'12%'}"><div class="pg-si-wrap">${ic}</div><div class="pg-sc-t"><h3>${escapeHtml(s.name)}</h3><p class="pg-hd" dir="${dir}"${sub.full ? ` title="${escapeHtml(sub.full)}"` : ''}>${escapeHtml(sub.text)}</p></div>${cta}</article>`;
}
function renderSocialPage(p) {
  p = pageHeroCopy('social', p);
  const dl = (liveState.heroSettings || {}).drawerLinks || {};
  let h = pgHero(p) + '<div class="pg-wrap">' + socialFan();
  if ((p.gallery || []).length) h += pgSection('من مطبخنا') + `<div class="pg-gal">${p.gallery.map(g => `<img src="${escapeHtml(cldOptimize(g.image, 500))}" alt="" loading="lazy" decoding="async"/>`).join('')}</div>`;
  const rows = [];
  if (dl.phone) rows.push(`<p class="pg-brow">${PG_ICON.ph}<a href="tel:${escapeHtml(dl.phone)}" dir="ltr">${escapeHtml(dl.phone)}</a></p>`);
  if (dl.whatsapp) rows.push(`<p class="pg-brow">${PG_ICON.wa}<a href="https://wa.me/${escapeHtml(dl.whatsapp)}" target="_blank" rel="noopener noreferrer">واتساب</a></p>`);
  if (dl.locationUrl) rows.push(`<p class="pg-brow">${PG_ICON.pin}<a href="${escapeHtml(dl.locationUrl)}" target="_blank" rel="noopener noreferrer">موقعنا على الخريطة</a></p>`);
  if (rows.length) h += `<section class="pg-rq"><div><h2>${escapeHtml(p.contactTitle || 'تواصل معنا')}</h2>${p.contactText ? `<p>${escapeHtml(p.contactText)}</p>` : ''}</div><div class="pg-contact">${rows.join('')}</div></section>`;
  return h + '</div>';
}
function renderSitePages() {
  /* أحدث نسخة فيها محتوى بتتحفظ محليًا — هي اللي بتظهر لو البيانات اتأخرت بعدين */
  const livePages = (liveState.heroSettings && liveState.heroSettings.pages) || {};
  if (pagesHaveContent(livePages)) savePagesSnapshot(livePages);
  const known = sitePagesKnown();
  const map = { branches: ['pgBranches', renderBranchesPage], catering: ['pgCatering', renderCateringPage], social: ['pgSocial', renderSocialPage] };
  Object.keys(map).forEach(name => {
    const el = document.getElementById(map[name][0]);
    const ok = sitePageAvailable(name);
    const p = sitePageCfg(name);
    if (el) {
      if (ok && pageHasContent(name, p)) { el.innerHTML = map[name][1](p); safeInvoke(applyBwide, el); } /* PREVIEW: صور عريضة اتلقت قبل المستمع */
      /* «تابعنا» بتترسم من الإعدادات الافتراضية اللي في الكود (بانر + كروت السوشيال) قبل الداتا،
         عشان الصفحة تبقى مليانة من أول فريم بدل ما تبان فاضية أو سكلتون (١٣ ديسمبر) */
      else if (!known && name === 'social') { el.innerHTML = map[name][1](sitePageCfg(name)); safeInvoke(applyBwide, el); }
      else if (!known) showGridSkeleton(el, 3, { children: true }); // حالة تحميل بدل صفحة فاضية
      else el.innerHTML = '';
    }
    const link = document.querySelector(`#siteNav a[data-v="${name}"]`);
    if (link) link.hidden = !ok;
    const view = document.getElementById('view-' + name);
    /* نسخة محفوظة قديمة ما تقفلش صفحة اللينك طلبها؛ القفل بيتم على الداتا الحيّة بس */
    if (!ok && liveState.heroLoaded && view && view.classList.contains('active')) safeInvoke(goHome);   // page switched off while open → back home
  });
}
let sitePageHashDone = false;
/* لينك جاي على صفحة بياناتها لسه ما وصلتش: شاشة البداية بتفضل ظاهرة لحد ما الصفحة
   تبقى جاهزة، بدل ما الرئيسية تبان ثانية وتتقلا بعدين. */
let pendingHashView = null;
let pendingHashTimer = 0;
/* الستارة ما تتشالش غير لما الصفحة اللي في اللينك تكون مرسومة فعلًا: بانر + كروت.
   قبل كده كانت بتتشال والview لسه فاضي، فتطلع شاشة بيضا لحظة على الموبايل. (١٣ ديسمبر) */
function revealWhenPainted(overlay, name) {
  if (!overlay) return;
  let n = 0;
  const done = () => {
    overlay.classList.add('hidden');
    document.getElementById('page-menu')?.removeAttribute('inert');
  };
  const view = name ? document.getElementById('view-' + name) : null;
  const painted = () => {
    if (!view) return true;
    if (!view.classList.contains('active')) return false;
    if (view.offsetHeight < 40) return false;
    const hero = view.querySelector('.pg-hero');
    const heroH = hero ? hero.getBoundingClientRect().height : 0;
    const kids = view.querySelectorAll('.pg-sc, .pg-gal, .pg-brow, .pg-grid').length;
    return heroH > 20 || kids > 0;   /* أول ما الصفحة يبقى فيها بانر أو كروت مرسومة */
  };
  const tick = () => {
    if (painted() || n++ > 30) { done(); return; }   /* سقف أمان 1.5s، مش هو اللي بيرفعها */
    setTimeout(tick, 50);
  };
  tick();
}
function revealAfterPendingView(name) {
  if (pendingHashView !== name) return;
  pendingHashView = null;
  if (pendingHashTimer) { clearTimeout(pendingHashTimer); pendingHashTimer = 0; }
  const ov = document.getElementById('kioskStartOverlay');
  if (ov) revealWhenPainted(ov, name);
  else document.getElementById('page-menu')?.removeAttribute('inert');
}
/* الصفحة اللي اللينك بيطلبها في الهاش (#branches / #social) وموجودة فعلًا — أو null */
function sitePageFromHash() {
  const n = (location.hash || '').replace('#', '');
  if (!n || !SITE_PAGE_DEFAULTS[n]) return null;
  return sitePageAvailable(n) ? n : null;
}
function openSitePageFromHashOnce() {
  if (sitePageHashDone) return;
  const n = (location.hash || '').replace('#', '');
  if (!SITE_PAGE_DEFAULTS[n]) { sitePageHashDone = true; return; }
  /* لينك على #social / #branches بيفتح الصفحة على طول، مش بعد ما الداتا توصل:
     قبل كده كنا بنستنى sitePageAvailable، فالصفحة الرئيسية كانت بتبان لحد ما
     الداتا أو النسخة المحفوظة تجي — ولو النسخة المحفوظة قديمة و«تابعنا» مقفول
     فيها، كانت الرئيسية تفضل هي اللي على الشاشة. (١٣ ديسمبر)
     لو البيانات الحيّة بعدين قالت إن الصفحة مقفولة، renderSitePages بترجّع للرئيسية. */
  const ok = sitePageAvailable(n);
  sitePageHashDone = true;
  showSitePage(n, !ok);
  revealAfterPendingView(n);
}
/* العلامة اللي خفت الرئيسية قبل أول فريم بتتشال أول ما التطبيق يمشي لصفحة تانية */
function syncHashGuard(name) {
  const d = document.documentElement;
  if (!d.classList.contains('hash-page')) return;
  const target = d.getAttribute('data-hash-page');
  if (name === target) return;
  d.classList.remove('hash-page');
  if (target) d.classList.remove('hash-' + target);
  d.removeAttribute('data-hash-page');
}
function updateNavActive(name) {
  document.querySelectorAll('#siteNav a[data-v]').forEach(a => a.classList.toggle('on', a.dataset.v === name));
  document.querySelectorAll('#navDrawerList .nav-item-btn').forEach(b => b.classList.toggle('on', b.dataset.nav === name));
}
function hideSitePages() { SITE_PAGE_IDS.forEach(id => document.getElementById(id)?.classList.remove('active')); }
function showSitePage(name, force) {
  if (!force && !sitePageAvailable(name)) return;
  syncHashGuard(name);
  resetHomeView();
  document.getElementById('view-home').classList.remove('active');
  document.getElementById('view-' + name).classList.add('active');
  updateNavActive(name);
  try { window.AnwarStats && window.AnwarStats.track('open_page', { page: name }); } catch (e) {}
  window.scrollTo(0, 0);
  /* خطوة تاريخ للصفحة، إلا لو إحنا أصلًا واقفين عليها (فتح من الهاش أو رجوع) */
  if (navViewNow() !== name) markNavView(name, 'push');
  /* الرجوع للرئيسية بيعيد تشغيل أنيميشن الهيرو من أوله، فبنعيد مزامنة اسم البراند معاه */
  setTimeout(function () { if (typeof syncBrandAnim === 'function') syncBrandAnim(); }, 120);
}
(function initSitePages() {
  document.getElementById('siteNav')?.addEventListener('click', (e) => {
    const a = e.target.closest ? e.target.closest('a[data-v]') : null;
    if (!a) return;
    e.preventDefault();
    if (a.dataset.v === 'catering') { location.href = './occasions-orbit.html?v=20261232k' + (document.documentElement.lang === 'en' ? '&lang=en' : ''); return; } /* المناسبات بقت صفحة الكتب */
    if (a.dataset.v === 'home') safeInvoke(goHome); else showSitePage(a.dataset.v);
  });
})();

/* ── درج التنقل (الهامبرجر) ── */
function renderNavDrawer() {
  const list = document.getElementById('navDrawerList');
  if (!list) return;
  const dl = (liveState.heroSettings && liveState.heroSettings.drawerLinks) || {};
  const gallery = (liveState.categories || []).find(c => c && c.displayType === 'gallery');
  const items = [['home', 'الرئيسية']];
  ['branches', 'catering', 'social'].forEach(n => { if (sitePageAvailable(n)) items.push([n, SITE_PAGE_DEFAULTS[n].label]); });
  items.push(['categories', 'كل الأقسام'], ['search', 'البحث']);
  if (gallery) items.push(['gallery', 'معرض الصور']);
  list.innerHTML = items.map(([k2, label]) => `<button class="nav-item-btn" type="button" data-nav="${k2}"${k2 === 'gallery' ? ` data-id="${escapeHtml(String(gallery.id))}"` : ''}><span>${escapeHtml(label)}</span></button>`).join('');
  // contact buttons appear only when the admin configured them (nothing is invented)
  const ctas = [];
  if (dl.whatsapp) ctas.push(`<a class="p" href="https://wa.me/${escapeHtml(dl.whatsapp)}" target="_blank" rel="noopener noreferrer">واتساب</a>`);
  if (dl.phone) ctas.push(`<a class="s" href="tel:${escapeHtml(dl.phone)}">اتصل بنا</a>`);
  if (dl.locationUrl) ctas.push(`<a class="s" href="${escapeHtml(dl.locationUrl)}" target="_blank" rel="noopener noreferrer">موقعنا</a>`);
  const c = document.getElementById('navDrawerCtas');
  if (c) c.innerHTML = ctas.join('');
  const y = document.getElementById('dfYear'); if (y) y.textContent = new Date().getFullYear();
  const active = SITE_PAGE_IDS.map(id => document.getElementById(id)).find(v => v && v.classList.contains('active'));
  updateNavActive(active ? active.id.replace('view-', '') : 'home');
}
let drawerLastFocus = null;
function openNavDrawer() {
  const d = document.getElementById('navDrawer'), bd = document.getElementById('navBackdrop');
  if (!d || !bd || d.classList.contains('open')) return;
  drawerLastFocus = document.activeElement;
  d.inert = false; d.setAttribute('aria-hidden', 'false');
  bd.hidden = false;
  document.documentElement.classList.add('drawer-open');
  document.getElementById('navMenuBtn')?.setAttribute('aria-expanded', 'true');
  requestAnimationFrame(() => requestAnimationFrame(() => { d.classList.add('open'); bd.classList.add('show'); }));
  setTimeout(() => { const f = d.querySelector('.nav-item-btn'); if (f) f.focus(); }, 60);
}
function closeNavDrawer() {
  const d = document.getElementById('navDrawer'), bd = document.getElementById('navBackdrop');
  if (!d || !bd || !d.classList.contains('open')) return;
  d.classList.remove('open'); bd.classList.remove('show');
  document.documentElement.classList.remove('drawer-open');
  document.getElementById('navMenuBtn')?.setAttribute('aria-expanded', 'false');
  const done = () => { if (!d.classList.contains('open')) { bd.hidden = true; d.inert = true; d.setAttribute('aria-hidden', 'true'); } };
  if (reducedMotionMQ.matches) done(); else setTimeout(done, 320);
  if (drawerLastFocus && drawerLastFocus.focus) { try { drawerLastFocus.focus({ preventScroll: true }); } catch (e) {} }
}
(function initNavDrawer() {
  const d = document.getElementById('navDrawer');
  if (!d) return;
  document.getElementById('navMenuBtn')?.addEventListener('click', openNavDrawer);
  document.getElementById('navDrawerClose')?.addEventListener('click', closeNavDrawer);
  document.getElementById('navBackdrop')?.addEventListener('click', closeNavDrawer);
  /* Escape من أي مكان: التركيز ممكن يكون على شريحة جوه الدرج أو على زرار برّاه،
     والضغطة لازم تقفل الدرج من أول مرة. (Moo, Dec 13) */
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !d.classList.contains('open')) return;
    e.preventDefault(); closeNavDrawer();
  }, true);
  document.addEventListener('keydown', (e) => {
    if (!d.classList.contains('open')) return;
    if (e.key === 'Escape') { e.preventDefault(); closeNavDrawer(); return; }
    if (e.key !== 'Tab') return;                                    // keep keyboard focus inside the open drawer
    const f = Array.from(d.querySelectorAll('button,a[href]')).filter(x => !x.disabled && x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  document.getElementById('navDrawerList')?.addEventListener('click', (e) => {
    const b = e.target.closest ? e.target.closest('.nav-item-btn') : null;
    if (!b) return;
    const act = b.dataset.nav;
    if (!act) { closeNavDrawer(); return; }                          // external link (location / call / WhatsApp)
    drawerLastFocus = null; closeNavDrawer();
    setTimeout(() => {
      if (act === 'catering') { location.href = './occasions-orbit.html?v=20261232k' + (document.documentElement.lang === 'en' ? '&lang=en' : ''); return; }
      if (act === 'home') safeInvoke(goHome);
      else if (SITE_PAGE_DEFAULTS[act]) showSitePage(act);
      else if (act === 'categories') { safeInvoke(goHome); const g = document.getElementById('homeGrid'); if (g) g.scrollIntoView({ behavior: reducedMotionMQ.matches ? 'auto' : 'smooth', block: 'start' }); }
      else if (act === 'search') {
        safeInvoke(goHome);
        /* نفس حالة زرار البحث في الشريط: الصف بيتفتح الأول، وبعدين ننزل عليه ونفوّس الخانة.
           قبل كده كنا بنفوّس خانة مخفية (الصف كان hidden)، فالبند كان مابيعملش حاجة ظاهرة. */
        homeSearchOpen = true;
        safeInvoke(renderHomeChips);
        const s = document.getElementById('homeSearch'), i = document.getElementById('homeSearchInput');
        if (s) { s.hidden = false; s.scrollIntoView({ behavior: reducedMotionMQ.matches ? 'auto' : 'smooth', block: 'center' }); }
        if (i) i.focus({ preventScroll: true });
      }
      else if (act === 'gallery') safeInvoke(openCategory, String(b.dataset.id || ''));
    }, reducedMotionMQ.matches ? 0 : 120);
  });
  // the logo (top-right) goes to the homepage; the existing 3-tap admin gesture on it keeps working
  document.getElementById('logoTapTarget')?.addEventListener('click', (e) => { e.preventDefault(); safeInvoke(goHome); });
})();

/* لو ملف اللوجو (logo.png) مش موجود: الدايرة بتعرض حرف «أ» بدل أيقونة صورة مكسورة — والرابط بيشتغل عادي */
(function initLogoFallback() {
  const img = document.querySelector('#logoTapTarget img');
  if (!img) return;
  const fb = () => { const l = img.closest('.kt-logo'); if (l) l.classList.add('no-logo'); };
  img.addEventListener('error', fb);
  if (img.complete && img.naturalWidth === 0) fb();
})();

/* ── زر الرجوع للأعلى ── */
(function initBackToTop() {
  const btn = document.getElementById('backToTop');
  if (!btn) return;
  btn.hidden = false;                                                // visibility is handled by the .show class (fade)
  let tick = false;
  const update = () => { tick = false; btn.classList.toggle('show', window.scrollY > 320); };   // ≈ once the hero has scrolled away
  window.addEventListener('scroll', () => { if (!tick) { tick = true; requestAnimationFrame(update); } }, { passive: true });
  btn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: reducedMotionMQ.matches ? 'auto' : 'smooth' }));
  update();
})();

/* ── إعادة رسم كل حاجة بعد كل تحديث بيانات ── */
let lastRenderSig = null;
function dataSignature() {
  try {
    const timed = (liveState.offers || []).some(o => o && (o.startAt || o.endAt)); // offers can expire with time
    return JSON.stringify([liveState.categories, liveState.products, liveState.offers, liveState.heroSettings, liveState.seoSettings, liveState.isAdmin, timed ? Math.floor(Date.now() / 60000) : 0]);
  } catch (e) { return null; }
}
function renderAll() {
  // The 2-minute poll / tab-focus refetch usually returns identical data. Re-rendering then re-creates every <img>
  // (flicker, re-decoding, scroll jump to top) for nothing, so skip it.
  const sig = dataSignature();
  if (sig !== null && sig === lastRenderSig) return;
  lastRenderSig = sig;
  applyPublicSeo(liveState.seoSettings);
  renderHero();
  renderHomeGrid();
  if (typeof buildAttractSlides === 'function') buildAttractSlides();
  renderSitePages();
  renderNavDrawer();
  openSitePageFromHashOnce();
  // لو المستخدم واقف جوه قسم مفتوح، حدّثه كمان بنفس اللحظة
  if (currentCategoryId && document.getElementById('view-inner').classList.contains('active')) {
    openCategory(currentCategoryId);
  }
}

/* ── مؤشر الاتصال ── */
function onConnectionChange(isOnline) {
  const dot = document.getElementById('connStatusDot');
  if (!dot) return;
  dot.classList.toggle('offline', !isOnline);
}

setCallbacks({ onRefresh: renderAll, onConnection: onConnectionChange });
// أول ثانية قبل ما بيانات المنيو توصل: كروت رمادية بدل شاشة فاضية
if (!liveState.lastGoodAt) {
  const hg = document.getElementById('homeGrid');
  if (hg && !hg.children.length) showGridSkeleton(hg, 8, { children: true });
  /* وشرائح الأصناف كمان بتاخد مكانها فاضي من الأول، مش لما الداتا توصل (١٣ ديسمبر) */
  try { renderHomeChips(); } catch (e) {}
  /* والدرج كمان: بنود التنقل الثابتة بتترسم قبل الداتا، عشان أول تحميل بطيء
     ما يسيبش قايمة فاضية جوه الدرج (١٤ ديسمبر) */
  try { renderNavDrawer(); } catch (e) {}
}
/* لينك جاي على صفحة (#social / #branches): بنفتحها من أول لحظة، قبل الداتا —
   وبنرسم حالة التحميل بتاعتها في نفس اللحظة، عشان الصفحة ما تبانش فاضية */
try { openSitePageFromHashOnce(); } catch (e) {}
try { renderSitePages(); } catch (e) {}
/* ── لو المنيو ما وصلش والتطبيق شغال: محاولات إعادة بفواصل، وبعدها حالة «اضغط للمحاولة» ──
   الهيكل العظمي اللي في HTML بيفضل مكانه، فالشاشة عمرها ما تبقى فاضية. (١٣ ديسمبر)
   ومهلة على كل محاولة + مهلة نهائية: لو الطلب نفسه علّق وما رجّعش نجاح ولا فشل،
   الحالة الهادية بتظهر برضه بدل هيكل عظمي بيفضل واقف على طول. (١٤ ديسمبر) */
(function menuRescue() {
  const gridEl = () => document.getElementById('homeGrid');
  const paintRetry = () => {
    const g = gridEl(); if (!g || g.querySelector('.hg-retry')) return;
    g.innerHTML = '<div class="hg-retry"><p>' + L2('The menu could not load.', 'تعذر تحميل المنيو.') + '</p>'
      + '<button type="button" class="hg-retry-btn">' + L2('Tap to retry', 'اضغط للمحاولة') + '</button></div>';
    try { g.scrollIntoView({ block: 'center' }); } catch (e) {}
    const b = g.querySelector('.hg-retry-btn');
    if (b) b.addEventListener('click', () => { tries = 0; setTimeout(attempt, 200); });
  };
  let tries = 0;
  const delays = [2000, 5000, 10000];
  /* طلب بيعلّق (ما بيرفضش) كان بيوقف سلسلة المحاولات كلها. المهلة دي بتخليها تكمل. */
  const settleOr = (p, ms) => Promise.race([
    Promise.resolve(p).then(() => true, () => true),
    new Promise(r => setTimeout(() => r(false), ms))
  ]);
  async function attempt() {
    if (liveState.lastGoodAt) return;
    if (tries >= delays.length) { paintRetry(); return; }
    const wait = delays[tries++];
    setTimeout(async () => {
      if (liveState.lastGoodAt) return;
      try { await settleOr(fetchMenuData(), 8000); } catch (e) {}
      attempt();
    }, wait);
  }
  setTimeout(attempt, 1500);
  /* شبكة أمان نهائية: ١٤ ثانية من غير داتا = الحالة الهادية، حتى لو الطلب لسه معلّق */
  setTimeout(() => { if (!liveState.lastGoodAt) paintRetry(); }, 14000);
})();
// If the first Firestore fetch already finished before this module registered its callback (fast cache / fast network),
// nothing would be drawn until the next 2-minute poll — draw now.
if (liveState.lastGoodAt) renderAll();
window.addEventListener('hero-settings-updated', renderHero);
window.addEventListener('hero-settings-updated', () => { renderHomeGrid(); renderPromoBanner(); renderSitePages(); renderNavDrawer(); });

/* ══════════════════════════════════════
   وضع الكيوسك — بدء / شاشة كاملة / رجوع تلقائي بعد خمول
══════════════════════════════════════ */
/* ── شاشة الجذب: صور الأقسام بتتقلب كل شوية، وأي لمسة تبدأ ── */
let attractTimer = null;
let attractClockTimer = null;
function buildAttractSlides() {
  const box = document.getElementById('ksSlides');
  if (!box) return;
  /* ١٢ ديسمبر: خلفية شاشة البداية بقت حيطة العواميد (splash-wall-20261212.js).
     السلايدر القديم بيتقفل خالص عشان صوره الكبيرة ما تتحمّلش من غير داعي. */
  if (window.__ksWallMode) {
    box.style.display = 'none';
    const ov0 = document.getElementById('kioskStartOverlay');
    if (ov0) ov0.style.background = '';
    return;
  }
  /* ١٢ ديسمبر — رجعنا صورة الخلفية الخضراء زي ما المالك طلب. السطرين اللي كانوا
     بيقفلوا السلايدر ويفرضوا لون أخضر سادة اتشالوا. */
  box.style.display = '';
  const ov = document.getElementById('kioskStartOverlay');
  if (ov) ov.style.background = '';
  const withImg = (liveState.categories || [])
    .filter(c => c && (c.imageUrl || c.bannerImageUrl) && c.displayType !== 'offers')
    .slice(0, 5);
  if (!withImg.length) return;
  const sig = withImg.map(c => c.id).join(',');
  if (box.dataset.sig === sig && box.children.length) return;
  box.dataset.sig = sig;
  /* رابط الصورة كان بيتحط في ستايل جوه HTML من غير تهريب، فأي علامة اقتباس أو قوس
     في الرابط كانت تكسر الشريحة. بنحط الصورة من الجافاسكريبت بعد الفلترة. */
  const safeBg = (u) => {
    const raw = String(u == null ? '' : u).trim();
    if (!/^https?:\/\//i.test(raw)) return '';
    return raw.replace(/["'()\\<>\s]/g, ch => encodeURIComponent(ch));
  };
  box.innerHTML = withImg.map(() => '<div class="ks-slide"></div>').join('');
  /* شاشتين بس في الأول: الظاهرة واللي بعدها. الباقي بيتحمّل وقت الدوران،
     فالصفحة ما بتنزّلش ٥ صور مش ظاهرة مع أول تحميل. */
  const slideEls = Array.from(box.querySelectorAll('.ks-slide'));
  const slideUrls = withImg.map(c => safeBg(cldOptimize(c.bannerImageUrl || c.imageUrl, 1400)));
  const paintSlide = (i) => {
    const el = slideEls[i], url = slideUrls[i];
    if (!el || !url || el.dataset.painted === '1') return;
    el.style.backgroundImage = 'url("' + url + '")';
    el.dataset.painted = '1';
  };
  paintSlide(0); paintSlide(1);
  /* أول شريحة مش بتتفتح غير لما صورتها تتفك بالكامل، فالبلورهولدر اللي في خلفية
     الأوفرلاي بيفضل ظاهر لحد اللحظة دي وبعدها بيحصل كروس فيد ١.٢ ثانية بدل ما الصورة تنط. */
  const revealFirst = () => { const el = slideEls[0]; if (el) el.classList.add('on'); };
  if (slideUrls[0]) {
    const pre = new Image();
    pre.decoding = 'async';
    pre.onload = () => { if (pre.decode) pre.decode().then(revealFirst).catch(revealFirst); else revealFirst(); };
    pre.onerror = revealFirst;
    pre.src = slideUrls[0];
  } else revealFirst();
  if (attractTimer) clearInterval(attractTimer);
  let idx = 0;
  attractTimer = setInterval(() => {
    const slides = box.querySelectorAll('.ks-slide');
    if (slides.length < 2) return;
    slides[idx].classList.remove('on');
    idx = (idx + 1) % slides.length;
    slides[idx].classList.add('on');
    paintSlide((idx + 1) % slideEls.length);
  }, 6000);
}
function tickAttractClock() {
  const el = document.getElementById('ksClock');
  if (!el) return;
  /* نفس توقيت الهيدر بالظبط — لو التابلت متظبط على القاهرة الفرق كان ساعة كاملة */
  const t = uaeTimeParts();
  el.textContent = t.hour + ':' + t.minute + ' ' + (t.pm ? 'م' : 'ص');
}
(function initAttractScreen() {
  const overlay = document.getElementById('kioskStartOverlay');
  if (!overlay) return;
  buildAttractSlides();
  tickAttractClock();
  if (attractClockTimer) clearInterval(attractClockTimer);
  attractClockTimer = setInterval(tickAttractClock, 20000);
})();

window.startKiosk = function () {
  /* الجلسة دي بدأت الكشك: أي تحميل جديد بعد كده ما يعرضش شاشة البداية تاني. (١٨ ديسمبر) */
  try { sessionStorage.setItem('anwarKioskStarted', '1'); } catch (e) {}
  const overlay = document.getElementById('kioskStartOverlay');
  if (!overlay || overlay.classList.contains('hidden')) return;
  window.AnwarI18n?.flushLanguage?.();
  const hashName = (location.hash || '').replace('#', '');
  const wantPage = (hashName === 'branches' || hashName === 'catering' || hashName === 'social') ? hashName : null;
  /* لينك جاي على صفحة مش جاهزة بعد: شاشة البداية تفضل مكانها، والصفحة تفتح تحتها
     أول ما بياناتها توصل، وبعدها تتشال الشاشة على الصفحة مباشرة — الرئيسية مش بتظهر خالص. */
  /* الصفحة اللي اللينك طلبها بقت مفتوحة أصلًا (فتحناها قبل الداتا): ما نرجّعهاش للرئيسية */
  const hashViewOpen = !!(wantPage && document.getElementById('view-' + wantPage)
    && document.getElementById('view-' + wantPage).classList.contains('active'));
  if (wantPage && !hashViewOpen && !sitePageAvailable(wantPage)) {
    pendingHashView = wantPage;
    safeInvoke(resetHomeView);
    if (pendingHashTimer) clearTimeout(pendingHashTimer);
    pendingHashTimer = setTimeout(function () {
      /* الصفحة ما جاتش في الوقت المعقول (مفيش نت أو الصفحة مقفولة): نفتح الرئيسية */
      if (!pendingHashView) return;
      pendingHashView = null; pendingHashTimer = 0;
      overlay.classList.add('hidden');
      document.getElementById('page-menu')?.removeAttribute('inert');
    }, 6000);
    const elp = document.documentElement;
    const reqFS = elp.requestFullscreen || elp.webkitRequestFullscreen || elp.msRequestFullscreen;
    if (reqFS) { try { const _p = reqFS.call(elp); if (_p && typeof _p.catch === 'function') _p.catch(() => {}); } catch (e) {} }
    return;
  }
  if (hashViewOpen) revealWhenPainted(overlay, wantPage);
  else { overlay.classList.add('hidden'); document.getElementById('page-menu')?.removeAttribute('inert'); }
  /* وبعد «ابدأ» نبدأ من الرئيسية دايمًا — إلا لو اللينك نفسه جاي على صفحة معينة
     (#branches / #social): بنفتح الصفحة اللي في الهاش بدل ما نرجّعه للرئيسية. */
  const hashPage = sitePageFromHash();
  if (!hashViewOpen) {
    safeInvoke(resetHomeView);
    if (hashPage) safeInvoke(showSitePage, hashPage);
  }
  const el = document.documentElement;
  const reqFS = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
  if (reqFS) { try { const _p = reqFS.call(el); if (_p && typeof _p.catch === 'function') _p.catch(() => {}); } catch (e) {} }
};

const KIOSK_IDLE_MS = 300000;
let kioskIdleTimer = null;
function resetKioskIdleTimer() {
  if (kioskIdleTimer) clearTimeout(kioskIdleTimer);
  if (document.hidden) { kioskIdleTimer = null; return; }
  kioskIdleTimer = setTimeout(() => {
    const overlay = document.getElementById('adminOverlay');
    if (overlay && overlay.classList.contains('show')) return;
    if (document.hidden) { resetKioskIdleTimer(); return; }
    kioskSoftReset();
  }, KIOSK_IDLE_MS);
}
window.resetKioskIdleTimer = resetKioskIdleTimer;
/* أي تفاعل حقيقي بيصفّر المؤقت: على document بالـcapture عشان يلتقط
   الأحداث من أي عنصر، وكمان رسايل من الأيفريمات (صفحة المناسبات) لأن
   أحداث جواها مش بتوصل للـwindow الأم */
['pointerdown', 'touchstart', 'touchmove', 'mousemove', 'wheel', 'scroll', 'keydown', 'click'].forEach(evt => {
  document.addEventListener(evt, () => { resetKioskIdleTimer(); }, { passive: true, capture: true });
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) resetKioskIdleTimer(); });
window.addEventListener('message', (e) => { if (e && e.data === 'kiosk-activity') resetKioskIdleTimer(); });
resetKioskIdleTimer();

/* ══════════════════════════════════════
   دخول الأدمن — 3 لمسات على اللوجو تفتح لوحة التحكم المنفصلة
══════════════════════════════════════ */
function setupLogoTapGesture() {
  const logoEl = document.getElementById('logoTapTarget');
  if (!logoEl) return; // element must exist before attaching the listener

  // Prevent duplicate listeners if this script/init runs more than once.
  if (logoEl.dataset.tapGestureAttached === 'true') return;
  logoEl.dataset.tapGestureAttached = 'true';

  let logoTapCount = 0;
  let logoTapTimer = null;

  function registerLogoTap() {
    logoTapCount++;
    if (logoTapTimer) clearTimeout(logoTapTimer);
    logoTapTimer = setTimeout(() => { logoTapCount = 0; }, 1500);

    if (logoTapCount >= 3) {
      logoTapCount = 0;
      if (logoTapTimer) { clearTimeout(logoTapTimer); logoTapTimer = null; }
      if (typeof window.openAdminOverlay === 'function') {
        window.openAdminOverlay();
      }
    }
  }

  // Some embedded/older tablet browsers expose `window.PointerEvent` but
  // don't reliably dispatch pointer events, so we can't just trust feature
  // detection alone. Instead we listen for BOTH 'pointerup' (best for
  // touchscreens) and 'click' (always supported), and use a short-lived
  // flag to swallow the 'click' that a browser fires right after a
  // pointerup for the same physical tap. This means:
  //  - If pointerup fires correctly -> it counts the tap, and the
  //    following click (if any) is ignored, so the tap isn't counted twice.
  //  - If pointerup never fires on a given device -> the plain click still
  //    counts the tap, so the gesture keeps working either way.
  let suppressNextClick = false;
  let suppressResetTimer = null;

  logoEl.addEventListener('pointerup', (e) => {
    // Ignore non-primary mouse buttons (e.g. right-click) as a tap.
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    suppressNextClick = true;
    if (suppressResetTimer) clearTimeout(suppressResetTimer);
    // Safety valve: if no 'click' follows (varies by browser), don't let a
    // stuck flag block a later, unrelated tap.
    suppressResetTimer = setTimeout(() => { suppressNextClick = false; }, 400);
    registerLogoTap();
  });

  logoEl.addEventListener('click', () => {
    if (suppressNextClick) {
      suppressNextClick = false;
      if (suppressResetTimer) { clearTimeout(suppressResetTimer); suppressResetTimer = null; }
      return; // this click is just the compatibility echo of the pointerup above
    }
    registerLogoTap();
  });
}

// The logo element may not exist yet if this script runs before the DOM
// has finished parsing (e.g. loaded in <head> without 'defer'). Wait for
// DOMContentLoaded in that case; otherwise attach right away.
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', setupLogoTapGesture);
} else {
  setupLogoTapGesture();
}

/* ══════════════════════════════════════
   البداية
══════════════════════════════════════ */
(async function init() {
  // firebase-app.js owns the initial fetch through its single auth-state
  // listener. Doing another fetch here can race with the auth callback and
  // let a public (non-admin) snapshot overwrite the admin snapshot.
  startPolling();
  setTimeout(checkScrollIndicator, 600);
})();

// Header clock: tap the clock to hide or show the time text
document.addEventListener('click', (e) => {
  const clock = e.target.closest && e.target.closest('.site-header .clock');
  if (clock) clock.classList.toggle('is-collapsed');
});
document.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.site-header .clock')) {
    e.preventDefault();
    e.target.classList.toggle('is-collapsed');
  }
});



/* زرار البوت ثابت في الركن اليمين تحت بالـ CSS بس — مفيش repositioning بالـ JS */

/* وصف الصنف والتفاصيل بحسب لغة الموقع — العربي هو المصدر، والإنجليزي لو موجود */
function _isEn() { try { return !!(window.AnwarI18n && window.AnwarI18n.lang === 'en'); } catch (e) { return false; } }
function nameFor(item) {
  if (!item) return '';
  if (_isEn()) return item.nameEn || item.name || '';
  return item.name || item.nameEn || '';
}
function descFor(item) {
  if (!item) return '';
  if (_isEn()) return item.descriptionEn || item.descriptionAr || item.description || '';
  return item.descriptionAr || item.description || '';
}
function sizeNameFor(sp) {
  const raw = (typeof sp === 'string') ? sp : ((sp && sp.name) ? String(sp.name) : '');
  if (!_isEn() || !raw) return raw;
  const n = raw.trim();
  const m = n.match(/^\u0643\u064a\u0644\u0648\s+([\d.]+)$/);
  if (m) return m[1] + ' kg';
  const map = {
    '\u0643\u064a\u0644\u0648': 'kg',
    '\u0646\u0635 \u0643\u064a\u0644\u0648': 'half kg',
    '\u0631\u0628\u0639 \u0643\u064a\u0644\u0648': 'quarter kg',
    '\u0639\u0644\u0628\u0629': 'box',
    '\u0642\u0637\u0639\u0629': 'piece',
    '\u062d\u0628\u0629': 'piece'
  };
  if (map[n]) return map[n];
  return n.replace(/\u0643\u064a\u0644\u0648/g, 'kg').replace(/\u0639\u0644\u0628\u0629/g, 'box').replace(/\u0642\u0637\u0639\u0629/g, 'piece');
}
function detailsFor(item) {
  if (!item) return [];
  const ar = Array.isArray(item.detailsAr) ? item.detailsAr : [];
  const en = Array.isArray(item.detailsEn) ? item.detailsEn : [];
  if (_isEn()) return en.length ? en : ar;
  return ar.length ? ar : en;
}
window.nameFor = nameFor; window.descFor = descFor; window.detailsFor = detailsFor;


/* تغيير اللغة بيعيد رسم اللي مفتوح، لأن أسماء وأوصاف الأصناف جاية من الداتا مش من القاموس */
function syncSearchPlaceholder() {
  var el = document.getElementById('homeSearchInput');
  if (!el) return;
  var en;
  try { en = (window.AnwarI18n && window.AnwarI18n.lang) ? (window.AnwarI18n.lang === 'en') : (document.documentElement.lang === 'en'); } catch (e) { en = false; }
  el.placeholder = en ? 'Search dishes...' : '\u0627\u0628\u062d\u062b \u0639\u0646 \u0635\u0646\u0641...';
  el.setAttribute('aria-label', en ? 'Search dishes' : '\u0627\u0628\u062d\u062b \u0639\u0646 \u0635\u0646\u0641');
}
document.addEventListener('anwar:lang', function () {
  syncSearchPlaceholder();
  try { renderSitePages(); } catch (e) {}
  try { renderHomeGrid(); } catch (e) {}
  try {
    var prod = document.getElementById('view-product');
    if (currentProductId && prod && prod.classList.contains('active')) { openProduct(currentProductId); return; }
    var sheet = document.querySelector('.item-sheet.open');
    if (sheet && sheet.dataset.itemId) { openItemSheet(sheet.dataset.itemId); return; }
    var inner = document.getElementById('view-inner');
    if (currentCategoryId && inner && inner.classList.contains('active')) { openCategory(currentCategoryId); }
  } catch (e) {}
});

try { if (document.readyState !== 'loading') syncSearchPlaceholder(); else document.addEventListener('DOMContentLoaded', syncSearchPlaceholder); } catch (e) {}
try { new MutationObserver(syncSearchPlaceholder).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] }); } catch (e) {}

/* ═══ الزراير العايمة متغطيش شريط البرومو: بترتفع بس وقت ما الشريط يبقى تحتها ═══ */
(function promoKeepButtonsClear() {
  var band = null, els = [];
  function pick() {
    band = document.querySelector('.promo-banner.pr-rot');
    els = [document.getElementById('backToTop'), document.querySelector('.anwar-bot-btn')].filter(Boolean);
  }
  function upd() {
    if (!band || !band.isConnected) pick();
    if (!band || !els.length) return;
    var b = band.getBoundingClientRect();
    var vh = window.innerHeight || 0;
    els.forEach(function (el) {
      var cur = parseFloat(el.style.getPropertyValue('--promo-lift')) || 0;
      var r = el.getBoundingClientRect();
      var naturalTop = r.top + cur;
      /* (١٠ ديسمبر، Moo) آيباد وديسكتوب: الزراير العايمة تقعد على البانر نفسه في الركن،
         مش تترفع فوقه وتغطي صفوف الكروت. الرفع بيفضل للموبايل بس. */
      var wide = (window.innerWidth || 0) >= 768;
      var lift = 0;
      if (!wide && b.height > 4 && b.bottom > 0 && b.top < vh &&
          !(r.right < b.left || r.left > b.right) && b.bottom > naturalTop && b.top < naturalTop + r.height) {
        /* نرفعه لحد ما يبقى فوق حد الشريط بـ١٢px بالظبط */
        var want = (naturalTop + r.height + 12) - b.top;
        lift = Math.max(0, Math.min(naturalTop - 8, Math.round(want)));
      }
      el.style.setProperty('--promo-lift', lift + 'px');
      var base = (el.id === 'backToTop') ? 16 : 18;
      el.style.setProperty('bottom', (base + lift) + 'px', 'important');
    });
  }
  var tick = false;
  function onScroll() {
    if (tick) return;
    tick = true;
    requestAnimationFrame(function () { tick = false; upd(); });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  document.addEventListener('visibilitychange', onScroll);
  setInterval(function () { if (!band || !band.isConnected) pick(); upd(); }, 700);
})();

/* لينك جاي على صفحة معينة (#branches / #catering / #social): من غير ما نطلب من الزائر
   يدوس «ابدأ» تاني. شاشة البداية تفضل لحد ما الصفحة تبقى جاهزة، وبعدها تتشال عليها. */
(function autoStartFromHash() {
  const h = (location.hash || '').replace('#', '');
  if (h !== 'branches' && h !== 'catering' && h !== 'social') return;
  const go = () => { try { if (typeof window.startKiosk === 'function') window.startKiosk(); } catch (e) {} };
  /* مش بنستنى load: ده بيستنى صور الهيرو، واللينك بيتأخر ثانية زيادة على الفاضي */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(go, 0));
  else setTimeout(go, 0);
})();

