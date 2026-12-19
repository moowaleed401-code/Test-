/* ══════════════════════════════════════════════════════════════
   bots-kb.js — قاعدة معرفة الموقع لبوت المنيو وبوت الأدمن
   ──────────────────────────────────────────────────────────────
   • الداتا بتتقرا من liveState نفسه (المصدر الوحيد للحقيقة اللي
     الموقع شايفه لحظة اللي البوت بيفتح)، فمفيش نسخة قديمة ولا
     قراءة زيادة من فاير.
   • المنتج كامل: الاسم عربي/إنجليزي، الوصف، التفاصيل، الأحجام
     والأسعار، القسم والقسم الفرعي، الصورة، الظهور.
   • كل حقائق الموقع: الفروع، المناسبات والباقات، التواصل، السوشيال.
   • استرجاع: كل الأصناف في الفهرس المضغوط، والوصف الكامل بيتحط
     للأصناف اللي السؤال عنها بس.
   ══════════════════════════════════════════════════════════════ */

export const CURRENCY = 'درهم';

/* مواعيد العمل مش موجودة في داتا الموقع (خانة الساعات فاضية في الفروع)،
   فالمصدر كلام صاحب الموقع نفسه لإنستنكت (10 ديسمبر 2026). */
export const OWNER_FACTS = {
  hoursAr: 'من 6 صباحًا حتى 12 منتصف الليل، كل يوم',
  hoursEn: '6 AM to 12 midnight, every day',
  noteAr: 'المواعيد دي من صاحب الموقع، مش مكتوبة في بيانات صفحة الفروع.',
  noteEn: 'These hours come from the owner; the branch page data does not carry them.'
};

const DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

export function norm(s) {
  return String(s == null ? '' : s)
    .replace(DIACRITICS, '')
    .replace(/[\u0623\u0625\u0622\u0627]/g, 'ا')
    .replace(/[\u0649\u064A]/g, 'ي')
    .replace(/\u0629/g, 'ه')
    .replace(/[\u0624]/g, 'و')
    .replace(/[\u0626]/g, 'ي')
    .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
    .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); })
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .toLowerCase();
}

function lev(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  var prev = new Array(b.length + 1), cur, i, j;
  for (j = 0; j <= b.length; j++) prev[j] = j;
  for (i = 1; i <= a.length; i++) {
    cur = [i];
    for (j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

export function money(v) {
  if (v === null || v === undefined || v === '') return '';
  var n = Number(v);
  if (!isFinite(n)) return String(v);
  return (Math.round(n * 100) / 100) + ' ' + CURRENCY;
}

export function priceText(p) {
  if (p && Array.isArray(p.sizePrices) && p.sizePrices.length) {
    return p.sizePrices.map(function (s) {
      return (s.name ? s.name + ' ' : '') + money(s.price);
    }).join(' / ');
  }
  return money(p && p.price);
}

/* ── بناء قاعدة المعرفة من liveState ─────────────────────────── */
export function buildKB(st) {
  st = st || {};
  var hero = st.heroSettings || {};
  var pages = hero.pages || {};
  var cats = (st.categories || []).filter(function (c) { return c && c.id; });

  var products = [];
  var catList = cats.map(function (c) {
    var secs = (c.sections || []).map(function (s) { return { id: s.id, name: s.name || '' }; });
    var secName = {};
    secs.forEach(function (s) { secName[s.id] = s.name; });
    var items = (st.products && st.products[c.id]) || [];
    items.forEach(function (p) {
      if (!p) return;
      products.push({
        id: p.id,
        name: p.name || '',
        nameEn: p.nameEn || '',
        catId: c.id,
        catName: c.name || '',
        sectionId: p.sectionId || '',
        section: secName[p.sectionId] || '',
        price: p.price,
        sizePrices: Array.isArray(p.sizePrices) ? p.sizePrices : [],
        desc: p.description || p.descriptionAr || '',
        descEn: p.descriptionEn || '',
        details: Array.isArray(p.detailsAr) ? p.detailsAr : [],
        detailsEn: Array.isArray(p.detailsEn) ? p.detailsEn : [],
        flavors: Array.isArray(p.flavors) ? p.flavors : [],
        types: Array.isArray(p.manaeshTypes) ? p.manaeshTypes : [],
        image: p.imageUrl || '',
        visible: p.visible !== false
      });
    });
    return {
      id: c.id, name: c.name || '', displayType: c.displayType || 'category',
      sections: secs, count: items.length, visible: c.visible !== false
    };
  });

  var offers = (st.offers || []).slice();
  if (!offers.length) {
    var oc = cats.filter(function (c) {
      return c && (c.displayType === 'offers' || (Array.isArray(c.offers) && c.offersStorage === 'embedded'));
    })[0];
    if (oc && Array.isArray(oc.offers)) offers = oc.offers;
  }

  var branches = ((pages.branches || {}).items || []).map(function (b) {
    return {
      id: b.id, name: b.name || '', area: b.area || '', address: b.address || '',
      phone: b.phone || '', hours: b.hours || '', mapUrl: b.mapUrl || '',
      services: b.services || '', image: b.image || '', status: b.status || ''
    };
  });

  var catering = pages.catering || {};
  var social = pages.social || {};

  return {
    siteName: 'أنوار لبنان',
    siteNameEn: 'Anwar Lebanon',
    categories: catList,
    products: products,
    offers: offers,
    branches: branches,
    occasions: (catering.occasions || []).map(function (o) { return { title: o.title || '', text: o.text || '' }; }),
    packages: (catering.packages || []).map(function (p) {
      return {
        title: p.title || '', guests: p.guests || '', price: p.price || '',
        includes: String(p.includes || '').split('\n').filter(Boolean), hot: !!p.hot
      };
    }),
    cateringSteps: (catering.steps || []).map(function (s) { return { title: s.title || '', text: s.text || '' }; }),
    quoteText: catering.quoteText || '',
    links: hero.drawerLinks || {},
    social: {
      contactTitle: social.contactTitle || '', contactText: social.contactText || '',
      galleryCount: (social.gallery || []).length
    },
    hours: OWNER_FACTS
  };
}

/* ── الاسترجاع ──────────────────────────────────────────────────
   مش محتاجين embeddings: أسماء الأصناف عربية قصيرة والسؤال بيتكلم
   عن صنف أو قسم. بنحسب درجة لكل صنف من: مطابقة الاسم (تامة/جزئية/
   مسافة تحرير)، اسم القسم، القسم الفرعي، وكلمات الوصف.  */
export function retrieve(kb, question, n) {
  n = n || 6;
  var nq = norm(question);
  if (!nq) return { products: [], categories: [] };
  var qw = nq.split(' ').filter(function (w) { return w.length >= 2; });
  var scored = [];

  kb.products.forEach(function (p) {
    var nn = norm(p.name);
    var ne = norm(p.nameEn);
    var nc = norm(p.catName);
    var ns = norm(p.section);
    var nd = norm(p.desc).slice(0, 200);
    var s = 0;
    if (nn && nn === nq) s += 120;
    else if (nn && nq.length >= 3 && nn.indexOf(nq) !== -1) s += 90;
    else if (nn && nn.length >= 3 && nq.indexOf(nn) !== -1) s += 80;
    else if (ne && ne === nq) s += 100;
    var nw = nn.split(' ');
    qw.forEach(function (w) {
      if (w.length < 3) return;
      if (nw.indexOf(w) !== -1) s += 16;
      else if (nw.some(function (x) { return x.indexOf(w) === 0 || w.indexOf(x) === 0; })) s += 10;
      else if (nw.some(function (x) { return x.length > 3 && lev(x, w) <= (w.length >= 6 ? 2 : 1); })) s += 6;
      if (nc.indexOf(w) !== -1) s += 5;
      if (ns.indexOf(w) !== -1) s += 5;
      if (nd.indexOf(w) !== -1) s += 2;
    });
    if (s > 0) scored.push({ p: p, s: s });
  });

  scored.sort(function (a, b) { return b.s - a.s; });
  var top = scored.slice(0, n).map(function (x) { return x.p; });

  var cats = kb.categories.filter(function (c) {
    var nc = norm(c.name);
    return nc && (nq.indexOf(nc) !== -1 || qw.some(function (w) { return w.length >= 3 && nc.indexOf(w) !== -1; }));
  });

  return { products: top, categories: cats, strong: scored.length ? scored[0].s : 0 };
}

/* ── نصوص جاهزة للموديل ──────────────────────────────────────── */
export function productLine(p, withCat) {
  var pr = priceText(p);
  return '• ' + p.name + (p.nameEn ? ' (' + p.nameEn + ')' : '') +
    (pr ? ' — ' + pr : ' — السعر غير مسجل') +
    (withCat ? ' — ' + p.catName + (p.section ? ' / ' + p.section : '') : '');
}

export function productDetail(p) {
  var out = ['• ' + p.name + (p.nameEn ? ' (' + p.nameEn + ')' : ''),
    '  القسم: ' + p.catName + (p.section ? ' / ' + p.section : ''),
    '  السعر: ' + (priceText(p) || 'غير مسجل')];
  if (p.desc) out.push('  الوصف: ' + p.desc);
  if (p.details && p.details.length) out.push('  تفاصيل: ' + p.details.join('، '));
  if (p.flavors && p.flavors.length) out.push('  نكهات: ' + p.flavors.join('، '));
  if (p.types && p.types.length) out.push('  أنواع: ' + p.types.join('، '));
  if (p.image) out.push('  الصورة: مسجلة');
  out.push(p.visible === false ? '  متاح: لا (مخفي من الموقع حاليًا)' : '  متاح: نعم (ظاهر في المنيو)');
  return out.join('\n');
}

/* فهرس مضغوط لكل الأصناف: اسم — سعر — قسم. ده اللي بيخلي الموديل
   يعرف كل المنيو من غير ما يشيل 267 وصف كامل في كل طلب. */
export function catalogueText(kb, opts) {
  opts = opts || {};
  var byCat = {};
  kb.products.forEach(function (p) {
    if (!opts.includeHidden && p.visible === false) return;
    (byCat[p.catId] = byCat[p.catId] || []).push(p);
  });
  var lines = [];
  kb.categories.forEach(function (c) {
    if (c.displayType === 'offers') return;
    if (!opts.includeHidden && c.visible === false) return;
    var items = byCat[c.id] || [];
    if (!items.length) return;
    lines.push('[' + c.name + '] (' + items.length + ' صنف)');
    items.forEach(function (p) { lines.push(productLine(p)); });
  });
  return lines.join('\n');
}

export function siteFactsText(kb, lang) {
  var en = lang === 'en';
  var L = [];
  if (en) {
    L.push('Branches (' + kb.branches.length + '):');
    kb.branches.forEach(function (b) {
      L.push('- ' + b.name + (b.area ? ' (' + b.area + ')' : '') +
        (b.phone ? ' | phone ' + b.phone : '') +
        (b.address ? ' | ' + b.address : '') +
        (b.mapUrl ? ' | map ' + b.mapUrl : ''));
    });
    L.push('Opening hours: ' + kb.hours.hoursEn + ' (' + kb.hours.noteEn + ')');
    if (kb.occasions.length) {
      L.push('Occasions service:');
      kb.occasions.forEach(function (o) { L.push('- ' + o.title + (o.text ? ': ' + o.text : '')); });
    }
    if (kb.packages.length) {
      L.push('Occasion packages:');
      kb.packages.forEach(function (p) {
        L.push('- ' + p.title + (p.guests ? ' | ' + p.guests : '') + (p.price ? ' | ' + p.price : ' | price not recorded') +
          (p.includes.length ? ' | includes: ' + p.includes.join(', ') : ''));
      });
    }
    if (kb.quoteText) L.push('Occasion requests: ' + kb.quoteText);
    if (kb.offers.length) {
      L.push('Offers:');
      kb.offers.forEach(function (o) {
        if (o.visible === false) return;
        L.push('- ' + (o.titleEn || o.titleAr || o.title || 'offer') +
          (o.discountPrice ? ' | ' + o.discountPrice : '') + (o.originalPrice ? ' (was ' + o.originalPrice + ')' : ''));
      });
    }
    L.push('The site takes no orders and does not deliver: the customer orders from the cashier in the branch.');
    return L.join('\n');
  }
  L.push('الفروع (' + kb.branches.length + '):');
  kb.branches.forEach(function (b) {
    L.push('- ' + b.name + (b.area ? ' (' + b.area + ')' : '') +
      (b.phone ? ' | تليفون ' + b.phone : '') +
      (b.address ? ' | ' + b.address : '') +
      (b.mapUrl ? ' | الخريطة ' + b.mapUrl : ''));
  });
  L.push('مواعيد العمل: ' + kb.hours.hoursAr + ' (' + kb.hours.noteAr + ')');
  if (kb.occasions.length) {
    L.push('المناسبات:');
    kb.occasions.forEach(function (o) { L.push('- ' + o.title + (o.text ? ': ' + o.text : '')); });
  }
  if (kb.packages.length) {
    L.push('باقات المناسبات:');
    kb.packages.forEach(function (p) {
      L.push('- ' + p.title + (p.guests ? ' | ' + p.guests : '') + (p.price ? ' | ' + p.price : ' | السعر غير مسجل') +
        (p.includes.length ? ' | تشمل: ' + p.includes.join('، ') : ''));
    });
  }
  if (kb.quoteText) L.push('طلبات المناسبات: ' + kb.quoteText);
  if (kb.offers.length) {
    L.push('العروض:');
    kb.offers.forEach(function (o) {
      if (o.visible === false) return;
      L.push('- ' + (o.titleAr || o.titleEn || o.title || 'عرض') +
        (o.discountPrice ? ' | ' + o.discountPrice : '') + (o.originalPrice ? ' (قبل الخصم ' + o.originalPrice + ')' : ''));
    });
  }
  L.push('الموقع لا يستقبل طلبات ولا يوصل: الزبون بيطلب من الكاشير في الفرع.');
  return L.join('\n');
}

/* الحزمة اللي بتتبعت للموديل مع كل سؤال: حقائق الموقع + الفهرس
   المضغوط + تفاصيل الأصناف اللي السؤال عنها. */
export function promptSlice(kb, question, opts) {
  opts = opts || {};
  var hit = retrieve(kb, question, opts.detailCount || 5);
  var parts = [];
  parts.push('## فهرس المنيو الكامل (اسم — سعر — قسم)\n' + catalogueText(kb, opts));
  if (hit.products.length) {
    parts.push('## تفاصيل الأصناف الأقرب لسؤال الزبون\n' + hit.products.map(productDetail).join('\n'));
  }
  /* الحقائق في الآخر عمدًا: الموديل بيقرا آخر التعليمات أقوى، وده اللي
     بيخليه يقول «المواعيد غير مسجلة» وهو شايفها في أول البرومبت. */
  parts.push('## حقائق الموقع (الفروع والمواعيد والمناسبات) — استخدمها كما هي\n' + siteFactsText(kb, opts.lang));
  return { text: parts.join('\n\n'), hit: hit };
}
