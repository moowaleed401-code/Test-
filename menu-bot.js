/* ══════════════════════════════════════════════════════════════
   menu-bot.js — بوت المنيو لموقع أنوار لبنان
   ──────────────────────────────────────────────────────────────
   • عربي بس. مش بيعمل أوردرات. كل إجابة من داتا المنيو الحقيقية.
   • صفر قراءات زيادة: بيقرا نفس liveState اللي الصفحة محمّلاها.
   • مفيش أي مكتبة خارجية ومفيش مفتاح API. لو حبيت تضيف Gemini
     بعدين، اقرا آخر الملف: طبقة AI جاهزة وبتتفتح بعلامة واحدة.

   التركيب (سطرين في index.html):
     <link rel="stylesheet" href="./menu-bot.css">
     <script type="module" src="./menu-bot.js"></script>
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var DEBUG = !!window.ANWAR_BOT_DEBUG;
  var CURRENCY = 'درهم';
  var SITE_NAME = 'أنوار لبنان';
  var SITE_NAME_EN = 'Anwar Lebanon';
  /* اللغة: نفس مفتاح i18n اللي الموقع بيستخدمه */
  function isEn() { try { return !!(window.AnwarI18n && window.AnwarI18n.lang === 'en'); } catch (e) { return false; } }
  function T(ar, en) { return isEn() ? en : ar; }

  function log() { if (DEBUG) { try { console.log.apply(console, ['[menu-bot]'].concat([].slice.call(arguments))); } catch (e) {} } }

  /* ── 1. الوصول لداتا الموقع ───────────────────────────────────
     بنستورد نفس ملف firebase-app.js اللي الصفحة مستخدماه بالـ URL
     اللي في الـ DOM بالظبط، فالنسخة واحدة ومفيش تحميل تاني. */
  var appMod = null, appModUrl = '';
  function appModule() {
    if (appMod) return Promise.resolve(appMod);
    var tags = [].slice.call(document.querySelectorAll('script[src]'));
    var tag = tags.filter(function (t) { return /(^|\/)firebase-app\.js(\?|$)/.test(t.getAttribute('src') || ''); })[0];
    if (!tag) return Promise.reject(new Error('firebase-app.js غير موجود في الصفحة'));
    appModUrl = tag.src;
    return import(appModUrl).then(function (m) { appMod = m; return m; });
  }

  /* ── 2. تنظيف النص العربي + مطابقة تقريبية ─────────────────── */
  var DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
  function norm(s) {
    return String(s == null ? '' : s)
      .replace(DIACRITICS, '')
      .replace(/[\u0623\u0625\u0622\u0627]/g, 'ا')
      .replace(/[\u0649\u064A]/g, 'ي')
      .replace(/\u0629/g, 'ه')
      .replace(/\u0624/g, 'و')
      .replace(/\u0626/g, 'ي')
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

  /* بيرجّع أقرب عنصر لاسم المستخدم، أو null لو مفيش تطابق كفاية. */
  function closest(list, query, nameOf) {
    var nq = norm(query);
    if (!nq) return null;
    var qw = nq.split(' ').filter(Boolean);
    var best = null, bestScore = 0;
    list.forEach(function (it) {
      var nn = norm(nameOf(it));
      if (!nn) return;
      /* شيل «ال» من أول الكلمات في الطرفين: «الكنافة» لازم تلاقي «كنافة». */
      var bare = function (x) {
        return String(x).split(' ').map(function (w) { return w.replace(/^ال/, ''); }).join(' ');
      };
      var nnB = bare(nn), nqB = bare(nq);
      var s = 0;
      if (nn === nq || nnB === nqB) s = 100;
      else if (nq.length >= 3 && (nn.indexOf(nq) !== -1 || nnB.indexOf(nqB) !== -1)) s = 70 + Math.min(20, nq.length);
      else {
        var nw = nn.split(' ');
        var nwB = nw.map(function (x) { return x.replace(/^ال/, ''); });
        var hit = 0;
        qw.forEach(function (w) {
          if (w.length < 3) return;
          var wB = w.replace(/^ال/, '');
          if (nw.indexOf(w) !== -1 || nwB.indexOf(wB) !== -1) hit += 3;
          else if (nw.some(function (x) { return x.indexOf(w) === 0 || w.indexOf(x) === 0; })) hit += 2;
          else if (nw.some(function (x) { return lev(x, w) <= (w.length >= 6 ? 2 : 1); })) hit += 1;
        });
        s = hit ? 30 + hit * 8 : 0;
      }
      if (s > bestScore) { bestScore = s; best = it; }
    });
    return bestScore >= 30 ? best : null;
  }

  /* ── 3. تجهيز الكتالوج من liveState ────────────────────────── */
  function catalog(st) {
    var cats = (st.categories || []).filter(function (c) { return c && c.displayType !== 'offers'; });
    var byCat = st.products || {};
    var items = [];
    var counts = {};
    cats.forEach(function (c) {
      var raw = byCat[c.id] || [];
      counts[c.id] = raw.length;
      raw.forEach(function (p) {
        if (!p || !String(p.name || '').trim()) return;
        items.push({ p: p, cat: c });
      });
    });
    /* العروض ممكن تكون مخزّنة جوّه قسم «عروضنا» مش في collection العروض */
    var offers = st.offers || [];
    if (!offers.length) {
      var oc = (st.categories || []).filter(function (c) { return c && (c.displayType === 'offers' || (Array.isArray(c.offers) && c.offersStorage === 'embedded')); })[0];
      if (oc && Array.isArray(oc.offers)) offers = oc.offers;
    }
    return { cats: cats, items: items, counts: counts, offers: offers, hero: st.heroSettings || {} };
  }

  function money(v) {
    if (v === null || v === undefined || v === '') return '';
    return String(v).replace(/\s+/g, ' ').trim() + ' ' + CURRENCY;
  }

  function priceOf(p) {
    if (p && Array.isArray(p.sizePrices) && p.sizePrices.length) {
      return p.sizePrices.map(function (s) { return (s.name ? s.name + ' ' : '') + money(s.price); }).join(' / ');
    }
    return money(p && p.price);
  }

  /* النص اللي بيظهر مكان السعر لو مش مدرج في القائمة — الزبون بيسأل
     الكاشير اللي واقف قدامه، مش «غير مسجل» اللي بتبان ناقصة. */
  var ASK_CASHIER = 'غير مدرج في القائمة — اسأل الكاشير في الفرع';

  function productLine(p) {
    var price = priceOf(p);
    return '• ' + (p.name || 'صنف') + (price ? ' — ' + price : '');
  }

  function catChip(c) { return { label: c.name || 'قسم', act: { type: 'category', id: c.id } }; }

  /* ── 4. الردود ─────────────────────────────────────────────── */
  var ORDER_WORDS = /(اطلب|اوردر|أوردر|طلب|توصيل|دليفري|ديليفري|بتوصلوا|بتوصلون|توصلون|عايز اشتري|اشتري)/;
  var GREET = /^(اهلا|هلا|هاي|هالو|سلام|السلام عليكم|صباح|مساء|ازيك|ازاي حالك|كيفك|كيف حالك|كيف الحال|شلونك|شخبارك|اخبارك|أخبارك|عامل ايه|عامل إيه|ايه الاخبار|إيه الأخبار|how are you|how r u|hello|hi|hey)/;
  var SMALLTALK = /(كيفك|كيف حالك|كيف الحال|شلونك|شخبارك|اخبارك|أخبارك|عامل ايه|عامل إيه|ايه الاخبار|إيه الأخبار|ازيك|إزيك|ازاي حالك|how are you|whats up|what's up|sup|كيفكم|شلونكم)/;
  var THANKS = /(شكرا|تسلم|ميرسي|thanks)/;
  var BYE = /(سلام|باي|مع السلامه|يلا باي)/;
  var ASK_CATS = /(عندكم ايه|عندكو ايه|الاقسام|اقسام|المنيو|منيو|القائمه|قائمه|بتعملوا ايه|في ايه|فيه ايه|كل حاجه|كل حاجة)/;
  var ASK_OFFERS = /(عروض|عرض|خصم|تخفيض|اوفر|offer)/;
  var ASK_BRANCH = /(فرع|فروع|عنوان|فين مكانكم|مكانكم|موقعكم|لوكيشن|بتواجدوا فين)/;
  var ASK_PHONE = /(رقم|تليفون|تلفون|موبايل|واتس|واتساب|كلمكم|اتصل)/;
  var ASK_HOURS = /(مواعيد|اوقات|امتي بتفتحوا|امتى بتفتحوا|بتفتحوا|بتفتحون|تفتحون|متي تفتح|امتي تفتح|متي يفتح|بتقفلوا|بتقفلون|يقفل|ساعات العمل|ساعات|فاتحين|open|hours)/;
  var ASK_CATER = /(كاترينج|كيترنج|مناسبات|افراح|أفراح|حفلات|بوفيه|عزيمه|عزومه)/;
  var ASK_PRICE = /(بكام|سعر|اسعار|أسعار|كام|شحال|كم حق|بكم درهم|كم درهم|بكم|تكلفه|تكلفة|ثمن|se3r|bkam|b kam|price|cost)/;
  var ASK_ALL = /(الاغلي|الأغلى|اغلي|ارخص|أرخص|اقل سعر|اكثر سعر)/;
  /* سؤال وجود صنف: «عندكم/تبيعون/في منه/متوفر» — من غيرها المطابقة
     الضعيفة بترد باسم صنف على سؤال مش عن المنيو أصلاً. */
  var ASK_EXISTS = /(عندكم|عندكو|عندکم|عندك|هل يوجد|هل عندكم|تبيعون|تبيعوا|بتقدموا|بتقدمون|تقدمون|متوفر|موجود|في منه|فيه منه|في عندكم|^فيه |^في | 3andoko|do you have|have you|fi ma|3andok)/;
  var ASK_SIZE = /(حجم|احجام|أحجام|كيلو|نص كيلو|ربع كيلو|كميه|كمية|علبه|علبة|قطعه|قطعة|افراد|كبير|وسط|صغير|سايز)/;
  var MORE_LIKE = /(زي كده|زي ده|زيه|زيها|حاجه زي|تاني زي|بديل|في حاجه زي)/;
  var NEGATE = /^(لا|لأ|مش ده|مش كده|مش قصدي|قصدي|انا اقصد|غلط|مش هو)/;
  var CAPS = /(بتعمل ايه|تعمل ايه|بتعرف تعمل|تقدر تعمل|بتقدر تعمل|ممكن تعمل|ممكن تساعد|تقدر تساعد|تساعدني في ايه|بتساعدني ازاي|انت مين|مين انت|انت بوت|انت مساعد|مساعد ايه|بوت ايه|help|بتفهم في ايه|ازاي استخدمك|ايه اللي بتعمله|what can you do|ايه الخدمات|الخدمات|عايز اعرف ايه|ايه اللي عندكم|بتقدموا ايه|بتقدم ايه|تساعدني|عايز مساعده|عايز مساعدة)/;
  var ACK = /^(تمام|ماشي|اوك|اوكي|خلاص|كويس|زي الفل|حلو|طيب|اوكيه|اوكى|ok|okay)$/;
  var ALLERGEN = /(حساسيه|حساسية|مسبب حساسيه|مسببات الحساسيه|جلوتين|لاكتوز|مكسرات|البان|ألبان|سمسم|بيض|صويا|allerg|gluten|lactose|nut|dairy|sesame|peanut)/;
  /* نية الحساسية: كلمة مسبّب لوحدها مش كفاية — «كعك بالسمسم» اسم صنف،
     مش سؤال عن مكوناته. لازم كلمة سؤال معاها. */
  var ALLERGY_INTENT = /(حساسي|مسبب|مكونات|خالي من|ينفع|ممنوع|بتاع ايه|فيه|هل|بيحتوي|يحتوي)/;
  var CONFUSED = /(مش فاهم|مش فاهمه|مش واضح|مش مفهوم|وضحلي|وضح لي|ايه ده|ايه دا|ازاي يعني)/;
  var UNDECIDED = /(مش عارف|مش عارفه|مش متاكد|محتار|محتاره|اقترح|ترشح|رشح لي|رشحلي|ايه رايك|شو رايك|شنو رايك|ايش رايك|رايك|تنصحني|تنصحوني|انصحني|نصيحة|نصيحه|احلي حاجه|أحلى حاجة|احسن حاجه|أحسن حاجة|افضل ما لدينا|أفضل ما لدينا|افضل شي|حاجه ساقعه|حاجة ساقعة|ساقع|ساقعة|مشروب بارد|مشروبات بارده|حاجه بارده|ابا شي|ابغي شي|ابغي شي|ابا حلو|شي حلو|شي غاوي|زين شي|اغوي|اغوى|غاوي|احلي شي|احلى شي|الاحلي|الاحلى|شنو اخذ|ايه اخذ|ايش اخذ|recommend|suggest|ايه الاحسن|ايه احسن|ساعدني اختار|اختار ايه|للضيوف|للضيافه|هديه|حاجه خفيفه|حاجه جديده|حاجه مميزه|اي حاجه|اي حاجة|حاجه حلوه|مش لاقي حاجه)/;

  /* جلسة المحادثة: بتخلي البوت يفتكر آخر صنف/قسم اتكلمنا عنه،
     عشان «وبكام؟» بعد «البقلاوة» تعرف هي بتتكلم عن إيه. */
  var session = { lastItem: null, lastCat: null };
  function resetSession() { session.lastItem = null; session.lastCat = null; }
  function remember(x) { if (x) { session.lastItem = x; if (x.cat) session.lastCat = x.cat; } }

  /* كلمات زيادة في أول السؤال بتلخبط المطابقة: نشيلها قبل التحليل. */
  var FILLER = /^(ممكن|لو سمحت|بليز|please|يا بوت|طيب|بص|هو|هي|انا|عايز|عايزه|محتاج|محتاجه|قولي|قوللي|قول|وريني|عرفني|هات|هاتلي|هات لي)\s+/;
  function strip(s) { var t = s; for (var i = 0; i < 4; i++) t = t.replace(FILLER, ''); return t; }

  /* فرانكو-عربي: الناس بتكتب «ma3moul» و«konafa» و«bkam» و«far3». بنحوّل
     الكلمات المعروفة لعربي قبل التحليل، فالمطابقة والباترنز تشتغل زي ما هي. */
  var FRANCO = {
    'ma3moul': 'معمول', 'maamoul': 'معمول', 'ma3mol': 'معمول', 'maamul': 'معمول',
    'konafa': 'كنافة', 'kunafa': 'كنافة', 'knafeh': 'كنافة',
    'baklava': 'بقلاوة', 'ba2lawa': 'بقلاوة', 'baqlawa': 'بقلاوة',
    'fattir': 'فطير', 'fatir': 'فطير', 'fetir': 'فطير', 'ftayer': 'فطائر',
    'ka3k': 'كعك', 'kak': 'كعك', 'cake': 'كيك', 'kek': 'كيك',
    'om ali': 'ام علي', 'umm ali': 'ام علي',
    '3andoko': 'عندكم', '3andokom': 'عندكم', '3andkom': 'عندكم', 'andkom': 'عندكم', 'andoko': 'عندكم',
    'fi': 'في', 'fih': 'فيه', 'fiih': 'فيه',
    'bkam': 'بكام', 'bikam': 'بكام', 'se3r': 'سعر', 'se3er': 'سعر', 'si3r': 'سعر',
    'far3': 'فرع', 'far3ak': 'فرعكم', 'telephone': 'تليفون', 'telefon': 'تليفون', 'phone': 'تليفون',
    'address': 'عنوان', '3enwan': 'عنوان', '3anwan': 'عنوان',
    'do you have': 'عندكم', 'have you got': 'عندكم',
    'hours': 'مواعيد', 'open': 'بتفتحوا',
    'recommend': 'اقترح', 'suggest': 'اقترح', 'best': 'احسن',
    'price': 'سعر', 'cost': 'سعر'
  };
  function francoToArabic(t) {
    var out = String(t || '');
    Object.keys(FRANCO).forEach(function (k) {
      out = out.replace(new RegExp('(^|[^a-z0-9])' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z0-9]|$)', 'gi'), function (m, a, b) { return a + FRANCO[k] + b; });
    });
    return out;
  }

  function productAnswer(x) {
    var p = x.p;
    var txt = (p.name || 'الصنف') + '\nالسعر: ' + (priceOf(p) || ASK_CASHIER) + '\nالقسم: ' + (x.cat.name || '');
    if (p.description) txt += '\n' + p.description;
    return { text: txt, chips: [{ label: 'افتح القسم', act: { type: 'category', id: x.cat.id } }] };
  }

  /* أقرب أصناف لسؤال مش مفهوم، عشان نقول «يمكن تقصد…» بدل «مش لاقي». */
  function nearestItems(st, nq, n) {
    var scored = [];
    st.items.forEach(function (x) {
      var nn = norm(x.p.name);
      if (!nn) return;
      var d = lev(nn, nq);
      var r = d / Math.max(nn.length, nq.length || 1);
      if (r <= 0.55) scored.push({ x: x, r: r });
    });
    scored.sort(function (a, b) { return a.r - b.r; });
    return scored.slice(0, n || 3).map(function (o) { return o.x; });
  }

  /* «ال» في أول الكلمات بتتشال من الطرفين: «الكنافة» لازم تلاقي «كنافة». */
  function bareAl(x) {
    return String(x).split(' ').map(function (w) { return w.replace(/^ال/, ''); }).join(' ');
  }
  function closestScored(list, query, nameOf) {
    var nq = norm(query);
    if (!nq) return { it: null, s: 0 };
    var nqB = bareAl(nq);
    var qw = nq.split(' ').filter(Boolean);
    var best = null, bestScore = 0;
    list.forEach(function (it) {
      var nn = norm(nameOf(it));
      if (!nn) return;
      var nnB = bareAl(nn);
      var s = 0;
      /* الاسم المطابق بالظبط (بعد شيل «ال») بياخد الأولوية على أي اسم
         أطول فيه نفس الكلمة — «كنافة» قبل «عش البلبل بالكنافة». */
      if (nn === nq || nnB === nqB) s = 100;
      else if (nq.length >= 3 && (nn.indexOf(nq) !== -1 || nnB.indexOf(nqB) !== -1)) s = 70 + Math.min(20, nq.length);
      else {
        var nw = nn.split(' ');
        var nwB = nw.map(function (x) { return x.replace(/^ال/, ''); });
        var hit = 0;
        qw.forEach(function (w) {
          if (w.length < 3) return;
          var wB = w.replace(/^ال/, '');
          if (nw.indexOf(w) !== -1 || nwB.indexOf(wB) !== -1) hit += 3;
          else if (nw.some(function (x) { return x.indexOf(w) === 0 || w.indexOf(x) === 0; })) hit += 2;
          else if (nw.some(function (x) { return lev(x, w) <= (w.length >= 6 ? 2 : 1); })) hit += 1;
        });
        s = hit ? 30 + hit * 8 : 0;
      }
      if (s > bestScore) { bestScore = s; best = it; }
    });
    return { it: best, s: bestScore };
  }

  function reply(q, cat, sess) {
    var st = cat, nq = norm(francoToArabic(strip(q))), t = String(q || '').trim();
    var branches = ((st.hero.pages || {}).branches || {}).items || [];
    var catering = (st.hero.pages || {}).catering || {};
    var links = st.hero.drawerLinks || {};

    if (!t) return { text: 'اكتب اسم صنف أو قسم وأنا أقولك السعر والتفاصيل.' };

    /* الحساسية: مفيش بيانات مؤكدة من الفرع، فمفيش تأكيد ولا تخمين */
    if (ALLERGEN.test(nq)) {
      var ph = String(links.phone || '').trim() || String((branches[0] && (branches[0].phone || branches[0].tel)) || '').trim();
      return {
        text: T('ليست لديّ بيانات مؤكدة عن مكونات الأصناف أو مسببات الحساسية، ولن أخمّن. يستطيع الفرع تأكيد ذلك لك بدقة' + (ph ? ' — تليفون ' + ph : '') + '.',
                'I do not have confirmed ingredient or allergen data, and I will not guess. The branch can tell you for certain' + (ph ? ' — phone ' + ph : '') + '.'),
        chips: [{ label: T('الفروع', 'Branches'), act: { type: 'ask', text: T('الفروع', 'Branches') } }]
      };
    }

    /* بره نطاق المنيو: نرفض بهدوء بدل ما نطابق اسم صنف بالغلط */
    /* ملاحظة مهمة: الباترنز دي بتتقارن بـ nq بعد norm()، وnorm بتحوّل
     ئ→ي وى→ي وة→ه. أي كلمة فيها حرف من دول لازم تتكتب بالشكل المطبّع
     كمان (رئيس→رييس، اغوى→اغوي، متى→متي)، وإلا الباترن عمره ما يطابق. */
  var OUT_OF_SCOPE = /(سياسه|سياسة|ماتش|مباراه|مباراة|طقس|weather|دولار|dollar|ذهب|دهب|gold|بنزين|رييس|رئيس|انتخابات|نكته|نكتة|joke|قهوه سوده|موضوع تاني|كوره|كورة|football)/;
    if (OUT_OF_SCOPE.test(nq)) {
      return {
        text: 'أنا مساعد منيو ' + SITE_NAME + ' — ما أقدرش أجاوب على ده. أسألني عن صنف أو سعر أو قسم أو فرع.',
        chips: startChips(st)
      };
    }

    /* أسئلة الوجود: «عندكم X؟» / «فيه X؟» / «بتبيعوا X؟»
       مفيش إجابة صنف غير لو كل كلمة في السؤال موجودة ككلمة كاملة في اسم
       صنف (أو قسم). غير كده: «لا يوجد عندنا X» + أقرب ٣ أصناف حقيقية.
       («سوشي» مكانتش تطلع «مشبك سوري» و«بامية» مكانتش تقترح «نسكافيه») */
    if (ASK_EXISTS.test(nq) && !ASK_BRANCH.test(nq) && !ASK_HOURS.test(nq) &&
        !ASK_PHONE.test(nq) && !ASK_CATER.test(nq) && !ASK_OFFERS.test(nq) && !ASK_ALL.test(nq)) {
      var EX_VERB = /^(عندكم|عندكو|عندکم|عندك|هل|يوجد|تبيعون|تبيعوا|بتبيعوا|بتقدموا|بتقدمون|تقدمون|متوفر|موجود|فيه|منه|عندنا|بدكم|3andok|3andoko|do|you|have|got)$/;
      var exWords = nq.replace(/[؟?،,.!]/g, ' ').split(/\s+/)
        .filter(function (w) { return w.length >= 3 && !EX_VERB.test(w); })
        .map(function (w) { return bareAl(w); });
      exWords = exWords.filter(function (w, i) { return exWords.indexOf(w) === i; });
      if (exWords.length) {
        var wordMatch = function (name) {
          var nw = bareAl(norm(name)).split(' ');
          return exWords.every(function (w) { return nw.indexOf(w) !== -1; });
        };
        var prodHitE = st.items.filter(function (x) { return wordMatch(x.p.name); })
          .sort(function (a, b) { return norm(a.p.name).length - norm(b.p.name).length; })[0];
        if (prodHitE) { remember(prodHitE); return productAnswer(prodHitE); }
        var catHitE = st.cats.filter(function (c) { return wordMatch(c.name); })[0];
        if (catHitE && exWords.length === 1) {
          var prodsE = st.items.filter(function (x) { return x.cat.id === catHitE.id; });
          if (prodsE.length) {
            session.lastCat = catHitE;
            return {
              text: (catHitE.name || 'القسم') + ' فيه ' + prodsE.length + ' صنف:\n' + prodsE.slice(0, 10).map(function (x) { return productLine(x.p); }).join('\n'),
              chips: [{ label: 'افتح القسم', act: { type: 'category', id: catHitE.id } }]
            };
          }
        }
        /* مش موجود — نقولها صريحة ونقترح أصناف حقيقية منطقية */
        var askedE = exWords.join(' ');
        var suggE = st.items.filter(function (x) {
          var nw = bareAl(norm(x.p.name)).split(' ');
          return exWords.some(function (w) {
            return nw.some(function (n) { return n.length >= 3 && (n.indexOf(w) === 0 || w.indexOf(n) === 0); });
          });
        }).slice(0, 3);
        if (!suggE.length) {
          var bigCat = st.cats.filter(function (c) { return c.displayType !== 'offers'; })
            .map(function (c) { return { c: c, n: st.items.filter(function (x) { return x.cat.id === c.id; }).length }; })
            .sort(function (a, b) { return b.n - a.n; })[0];
          if (bigCat) suggE = st.items.filter(function (x) { return x.cat.id === bigCat.c.id; }).slice(0, 3);
        }
        return {
          text: 'لا يوجد عندنا «' + askedE + '» في قائمة المنيو 🙈' +
            (suggE.length ? '\nأقرب ما لدينا:\n' + suggE.map(function (x) { return productLine(x.p) + ' (' + x.cat.name + ')'; }).join('\n') + '\nهل تحب أن أخبرك بتفاصيل أحدها؟' : '\nهل تحب أن أعرض لك شيئًا آخر؟'),
          chips: catChips(st, 4)
        };
      }
    }

    /* إيه اللي بتعمله؟ */
    if (CAPS.test(nq) && !UNDECIDED.test(nq)) {
      return {
        text: 'أنا مساعد ' + SITE_NAME + ' 😊 شغلتي المنيو: أسعار الأصناف، والأقسام، والعروض، والفروع.\n' +
              'الموقع لا يستقبل طلبات، لكن يمكنني أن أعطيك رقم الفرع مباشرة. هل نبدأ بأشهر ما لدينا، أم بالأقسام؟',
        chips: [{ label: 'الأقسام', act: { type: 'ask', text: 'الأقسام' } },
                { label: 'اقترح لي', act: { type: 'ask', text: 'اقترح لي شيئًا' } },
                { label: 'العروض', act: { type: 'ask', text: 'العروض' } },
                { label: 'الفروع', act: { type: 'ask', text: 'الفروع' } }]
      };
    }

    if (GREET.test(nq) && nq.length < 40 && !ASK_PRICE.test(nq) && !ASK_EXISTS.test(nq)) {
      var hiw = [
        'أهلًا وسهلًا بك في ' + SITE_NAME + ' 😊 هل تحب أن أعرض لك أفضل ما لدينا اليوم، أم تفضّل البدء بالأقسام؟',
        'أهلًا وسهلًا بك 😊 أنا مساعد ' + SITE_NAME + '. هل تحب أن أعرض لك أفضل ما لدينا اليوم، أم تفضّل البدء بالأقسام؟',
        'أهلًا بك 😊 أخبرني بما ترغب فيه: حلويات، أم معجنات، أم مشروب بارد؟'
      ];
      return {
        text: hiw[Math.floor(Math.random() * hiw.length)],
        chips: startChips(st)
      };
    }
    /* «كيفك» وأخواتها — كلام عادي مش سؤال منيو، فالرد يكون كلام عادي وبعدها سؤال */
    if (SMALLTALK.test(nq) && nq.length < 40 && !ASK_PRICE.test(nq) && !ASK_EXISTS.test(nq) && !ASK_CATS.test(nq)) {
      var sm = [
        'بخير والحمد لله 😊 وأنت؟ هل تحب أن أخبرك بأفضل ما لدينا اليوم، أم تفضّل أن تبدأ بالأقسام؟',
        'بخير والحمد لله 😊 أتمنى لك يومًا سعيدًا. بماذا أبدأ لك: حلويات، أم معجنات، أم مشروب؟',
        'كل شيء على ما يرام 😊 أنا في خدمتك في أي شيء من قائمة المنيو. هل تحب أن أقترح عليك ما يناسبك؟'
      ];
      return {
        text: sm[Math.floor(Math.random() * sm.length)],
        chips: [{ label: 'اقترح لي', act: { type: 'ask', text: 'اقترح لي شيئًا' } },
                { label: 'الأقسام', act: { type: 'ask', text: 'الأقسام' } },
                { label: 'العروض', act: { type: 'ask', text: 'العروض' } }]
      };
    }
    if (THANKS.test(nq) && nq.length < 20) return { text: 'العفو 😊 أنا في خدمتك في أي وقت — هل تحب أن أسألك عن شيء آخر في قائمة المنيو؟' };
    if (BYE.test(nq) && nq.length < 20) return { text: 'مع السلامة 👋 شرّفت ' + SITE_NAME + '، ونتمنى أن نراك قريبًا.' };
    if (ACK.test(nq)) {
      return {
        text: 'حسنًا 👌 عمّا تحب أن تسأل: سعر صنف معيّن، أم ما في قسم، أم العروض؟',
        chips: [{ label: 'الأقسام', act: { type: 'ask', text: 'الأقسام' } },
                { label: 'اقترح لي', act: { type: 'ask', text: 'اقترح لي شيئًا' } },
                { label: 'العروض', act: { type: 'ask', text: 'العروض' } }]
      };
    }
    if (CONFUSED.test(nq) && nq.length < 30) {
      return {
        text: 'أنا مساعد المنيو. اكتب اسم صنف (مثل «بقلاوة») أو قسم (مثل «البيتزا») وسأخبرك بالسعر والتفاصيل، أو اكتب «الأقسام» وسأعرض لك كل ما لدينا.',
        chips: [{ label: 'الأقسام', act: { type: 'ask', text: 'الأقسام' } },
                { label: 'اقترح لي', act: { type: 'ask', text: 'اقترح لي شيئًا' } }]
      };
    }

    if (ORDER_WORDS.test(nq) && !UNDECIDED.test(nq)) {
      var contact = [];
      if (links.phone) contact.push({ label: 'اتصال', act: { type: 'tel', value: links.phone } });
      if (links.whatsapp) contact.push({ label: 'واتساب', act: { type: 'wa', value: links.whatsapp } });
      return {
        text: 'أنا أشرح المنيو والأسعار فقط، ولا أستقبل طلبات. للطلب يُرجى الاتصال بالفرع' + (links.phone ? ' على ' + links.phone : '') + (links.whatsapp ? ' أو ابعت واتساب' : '') + '.',
        chips: contact
      };
    }

    if (ASK_CATER.test(nq)) {
      var pk = (catering.packages || []).slice(0, 5);
      var oc = (catering.occasions || []).slice(0, 5);
      var out = ['المناسبات عندنا للبوفيهات والأفراح والحفلات.'];
      if (oc.length) out.push('المناسبات: ' + oc.map(function (o) { return o.title || o.name || ''; }).filter(Boolean).join('، ') + '.');
      if (pk.length) out.push('الباقات:\n' + pk.map(function (p) { return '• ' + (p.title || p.name || 'باقة') + (p.price ? ' — ' + money(p.price) : ''); }).join('\n'));
      if (catering.quoteText) out.push(catering.quoteText);
      return { text: out.join('\n\n') };
    }

    /* فرع بالاسم: نجيب الفرع المسؤول الأول، وبعده الباقي */
    if (ASK_BRANCH.test(nq)) {
      if (!branches.length) {
        return { text: 'الفروع غير مسجلة في الصفحة حاليًا.' + (links.phone ? ' كلمنا على ' + links.phone + '.' : ''), chips: contactChips(links) };
      }
      var asked = null, i2;
      for (i2 = 0; i2 < branches.length; i2++) {
        var nb = norm(branches[i2].name || '');
        if (nb && nq.indexOf(nb) !== -1) { asked = branches[i2]; break; }
      }
      if (!asked) {
        for (i2 = 0; i2 < branches.length; i2++) {
          var na = norm(branches[i2].area || '');
          if (na && nq.indexOf(na) !== -1) { asked = branches[i2]; break; }
        }
      }
      var fmt = function (b) {
        var nm = b.name || b.title || 'فرع';
        var ph2 = b.phone || b.tel || '';
        var ad = b.address || b.text || b.sub || '';
        return '• ' + nm + (ad ? ' — ' + ad : '') + (ph2 ? '\n   ' + ph2 : '');
      };
      if (asked) {
        var rest = branches.filter(function (b) { return b !== asked; });
        return {
          text: fmt(asked) + (rest.length ? '\n\nباقي الفروع:\n' + rest.slice(0, 5).map(fmt).join('\n') : ''),
          chips: contactChips(links)
        };
      }
      return { text: 'الفروع:\n' + branches.slice(0, 6).map(fmt).join('\n'), chips: contactChips(links) };
    }

    if (ASK_PHONE.test(nq) && !ASK_PRICE.test(nq)) {
      if (!links.phone && !links.whatsapp) return { text: 'الأرقام غير مسجلة في الصفحة حاليًا.' };
      return {
        text: 'أرقامنا:' + (links.phone ? '\n• تليفون: ' + links.phone : '') + (links.whatsapp ? '\n• واتساب: ' + links.whatsapp : ''),
        chips: contactChips(links)
      };
    }

    if (ASK_HOURS.test(nq)) {
      return {
        text: 'مواعيد العمل: من 6 صباحًا حتى 12 منتصف الليل، كل يوم.',
        chips: contactChips(links)
      };
    }

    if (ASK_OFFERS.test(nq)) {
      var offs = (st.offers || []).filter(function (o) { return o && o.visible !== false; });
      if (!offs.length) return { text: 'لا توجد عروض مسجلة حاليًا. جميع الأقسام متاحة، اسألني عن أي صنف.', chips: catChips(st, 4) };
      var ol = offs.slice(0, 8).map(function (o) {
        var nm = o.titleAr || o.titleEn || o.title || 'عرض';
        var pr = o.discountPrice ? money(o.discountPrice) : '';
        var old = o.originalPrice ? money(o.originalPrice) : '';
        return '• ' + nm + (pr ? ' — ' + pr : '') + (old ? ' (قبل الخصم ' + old + ')' : '');
      });
      return { text: 'العروض الحالية:\n' + ol.join('\n') };
    }

    /* مطابقة الأسماء مرة واحدة، وبدرجات: قوية = الاسم نفسه، عادية = قريب. */
    /* كلمات السعر بتتشال قبل مطابقة الاسم: «بكام الكنافة» كانت بتحطّ
       «بكام» في المطابقة فتلاقي صنف غلط. */
    var nqName = nq.replace(/(^|\s)(بكام|بكم|كام|سعر|السعر|اسعار|أسعار|شحال|ثمن|price|cost|كم حق)(\s|$)/g, ' ').replace(/\s+/g, ' ').trim() || nq;
    var ch = closestScored(st.cats, nqName, function (c) { return c.name; });
    var ph = closestScored(st.items, nqName, function (x) { return x.p.name; });
    var strongCat = ch.s >= 55 ? ch.it : null;
    var strongProd = ph.s >= 55 ? ph.it : null;

    /* «عندكم X؟»: لو الاسم اللي سأل عنه الزبون مش موجود كله في الصنف،
       مينفعش نأكد وجوده. «عندكم بيتزا بالأناناس» كانت بترد «ميني بيتزا». */
    if (ASK_EXISTS.test(nq) && strongProd) {
      var qWords = nq.replace(/[؟?]/g, ' ').split(/\s+/).filter(function (w) {
        return w.length >= 3 && !/(عندكم|عندكو|عندکم|عندك|هل|يوجد|تبيعون|تبيعوا|بتقدموا|بتقدمون|تقدمون|متوفر|موجود|فيه|منه|عندنا|3andok|3andoko|do|you|have)/.test(w);
      });
      var hay = norm(strongProd.p.name) + ' ' + norm(strongProd.cat.name);
      var missingW = qWords.filter(function (w) { return hay.indexOf(w) === -1; });
      if (missingW.length) {
        var nearX = nearestItems(st, qWords.join(' '), 3);
        var askedName = String(t || '').replace(/[؟?]/g, '').replace(ASK_EXISTS, '').replace(/^\s+/, '').trim();
        return {
          text: 'لا يوجد عندنا «' + askedName + '» في قائمة المنيو 🙈' +
            (nearX.length ? '\nأقرب ما لدينا:\n' + nearX.map(function (x) { return productLine(x.p) + ' (' + x.cat.name + ')'; }).join('\n') + '\nهل تحب أن أخبرك بتفاصيل أحدها؟' : '\nهل تحب أن أعرض لك شيئًا آخر؟'),
          chips: catChips(st, 4)
        };
      }
    }

    /* أسئلة المتابعة: «وبكام؟» / «فيه منه كيلو؟» / «حاجة تانية زي كده» */
    var anyName = (ph.s >= 30 || ch.s >= 30);
    if (!strongProd && !strongCat) {
      if (ASK_PRICE.test(nq) && !anyName && session.lastItem) {
        var last = session.lastItem;
        return { text: 'نتحدث عن ' + (last.p.name || 'الصنف') + ':\nالسعر: ' + (priceOf(last.p) || ASK_CASHIER) + '\nالقسم: ' + (last.cat.name || ''), chips: [{ label: 'افتح القسم', act: { type: 'category', id: last.cat.id } }] };
      }
      if (ASK_PRICE.test(nq) && !anyName && !session.lastItem && session.lastCat) {
        var lc = session.lastCat;
        var priced2 = st.items.filter(function (x) { return x.cat.id === lc.id && (Number(x.p.price) > 0 || (Array.isArray(x.p.sizePrices) && x.p.sizePrices.length)); })
          .sort(function (a, b) { return Number(a.p.price) - Number(b.p.price); });
        if (priced2.length) {
          var lo = priced2[0], hi = priced2[priced2.length - 1];
          var range = (lo.p.price ? money(lo.p.price) + ' لـ ' + money(hi.p.price) : '');
          return { text: 'أسعار ' + lc.name + (range ? ' من ' + range : '') + ':\n' + priced2.slice(0, 4).map(function (x) { return productLine(x.p); }).join('\n'), chips: [{ label: 'افتح القسم', act: { type: 'category', id: lc.id } }] };
        }
        return { text: 'أسعار ' + lc.name + ' غير مدرجة في القائمة — اسأل الكاشير في الفرع.', chips: [{ label: 'افتح القسم', act: { type: 'category', id: lc.id } }] };
      }
      if (ASK_SIZE.test(nq) && session.lastItem) {
        var lp = session.lastItem.p;
        if (Array.isArray(lp.sizePrices) && lp.sizePrices.length) {
          return { text: (lp.name || 'الصنف') + ' متاح بأحجام:\n' + lp.sizePrices.map(function (s) { return '• ' + (s.name || 'حجم') + ' — ' + money(s.price); }).join('\n'), chips: [{ label: 'افتح القسم', act: { type: 'category', id: session.lastItem.cat.id } }] };
        }
        return { text: (lp.name || 'الصنف') + ' سعره ' + (priceOf(lp) || ASK_CASHIER) + '، ولا توجد أحجام مسجلة له في المنيو.', chips: [{ label: 'افتح القسم', act: { type: 'category', id: session.lastItem.cat.id } }] };
      }
      if (MORE_LIKE.test(nq) && session.lastCat) {
        var sameCat = st.items.filter(function (x) { return x.cat.id === session.lastCat.id; }).slice(0, 3);
        if (sameCat.length) {
          remember(sameCat[0]);
          return { text: 'وفي ' + session.lastCat.name + ' أيضًا:\n' + sameCat.map(function (x) { return productLine(x.p); }).join('\n'), chips: [{ label: 'افتح القسم', act: { type: 'category', id: session.lastCat.id } }] };
        }
      }
    }

    /* محتار / مش عارف يسأل عن إيه / عايز اقتراح */
    if (UNDECIDED.test(nq)) {
      var wantCat = strongCat || (ch.s >= 30 ? ch.it : null);
      var sweet = /(حلو|كيك|شوكولا|بقلاو|كنافه|بسبوسه|تحليه)/.test(nq);
      var salty = /(مالح|فطير|معجن|بيتزا|منقوش|فطار|ساندويتش)/.test(nq);
      var drink = /(مشروب|مشروبات|عصير|قهوه|قهوة|شاي|ساقع|ساقعه|ساقعة|بارد|بارده|باردة)/.test(nq);
      var pool = [];
      if (wantCat) pool = [wantCat];
      else if (sweet) pool = st.cats.filter(function (c) { return /حلويات|كيك|شوكولاتة/.test(c.name); });
      else if (salty) pool = st.cats.filter(function (c) { return /فطائر|فطير|بيتزا|معجن/.test(c.name); });
      else if (drink) pool = st.cats.filter(function (c) { return /مشروب/.test(c.name); });
      else if (session.lastCat) pool = [session.lastCat];

      function pickFrom(cs) {
        var out = [];
        cs.forEach(function (c) {
          st.items.forEach(function (x) {
            if (x.cat.id === c.id && out.length < 3) out.push(x);
          });
        });
        return out;
      }
      var sugg = pickFrom(pool);
      if (!sugg.length && pool.length === 1 && st.counts && st.counts[pool[0].id]) {
        session.lastCat = pool[0];
        return {
          text: 'قسم ' + pool[0].name + ' فيه ' + st.counts[pool[0].id] + ' صنف، لكن أسماءها وأسعارها غير مسجلة عندي، لذلك لا أستطيع أن أرشح لك منها. هل تريد أن أعرض لك قسمًا آخر؟',
          chips: [{ label: 'افتح القسم', act: { type: 'category', id: pool[0].id } }, { label: 'الأقسام', act: { type: 'ask', text: 'الأقسام' } }]
        };
      }
      if (!sugg.length) {
        if (sweet) sugg = pickFrom(st.cats.filter(function (c) { return /حلويات|كيك|شوكولاتة|تحليه/.test(c.name); }));
        else if (salty) sugg = pickFrom(st.cats.filter(function (c) { return /فطائر|فطير|بيتزا|معجن/.test(c.name); }));
        else if (drink) sugg = pickFrom(st.cats.filter(function (c) { return /مشروب/.test(c.name); }));
        if (sugg.length) pool = st.cats.filter(function (c) { return c.id === sugg[0].cat.id; });
      }
      if (!sugg.length) {
        /* مفيش تلميح (زي «أحلى حاجة عندكم» أو «للضيوف»): نقترح أصناف حقيقية
           من أول قسمين بدل ما نعدّد الأقسام ونرجع نسأل نفس السؤال. */
        var topCats = st.cats.filter(function (c) { return c.displayType !== 'offers'; }).slice(0, 2);
        sugg = pickFrom(topCats);
        if (sugg.length) pool = topCats;
      }
      if (!sugg.length) {
        return {
          text: 'تحت أمرك. عندنا: ' + st.cats.slice(0, 6).map(function (c) { return c.name; }).join('، ') + '.\nهل تفضّل الحلو أم المالح؟',
          chips: [{ label: 'حلو', act: { type: 'ask', text: 'اقترح حلو' } },
                  { label: 'مالح', act: { type: 'ask', text: 'اقترح مالح' } },
                  { label: 'مشروبات', act: { type: 'ask', text: 'اقترح مشروبات' } },
                  { label: 'العروض', act: { type: 'ask', text: 'العروض' } }]
        };
      }
      remember(sugg[0]);
      var chips = [{ label: 'بكم أولًا؟', act: { type: 'ask', text: 'بكام ده' } }];
      if (pool.length === 1) chips.push({ label: 'افتح القسم', act: { type: 'category', id: pool[0].id } });
      return {
        text: 'أقترح عليك:\n' + sugg.map(function (x) { return productLine(x.p) + ' (' + x.cat.name + ')'; }).join('\n') + '\nهل تحب أن أخبرك بتفاصيل أحدها؟',
        chips: chips
      };
    }

    /* أغلى/أرخص في قسم أو في المنيو */
    if (ASK_ALL.test(nq)) {
      var pool2 = st.items;
      var poolCat = (ch.s >= 30 ? ch.it : null);
      if (poolCat) pool2 = pool2.filter(function (x) { return x.cat.id === poolCat.id; });
      var priced = pool2.filter(function (x) { return Number(x.p.price) > 0; });
      if (priced.length) {
        var sorted = priced.slice().sort(function (a, b) { return Number(a.p.price) - Number(b.p.price); });
        var pick = /(اغلي|الأغلى|اكثر)/.test(nq) ? sorted[sorted.length - 1] : sorted[0];
        remember(pick);
        return { text: (/(اغلي|الأغلى|اكثر)/.test(nq) ? 'الأغلى' : 'الأرخص') + ' عندنا: ' + pick.p.name + ' — ' + priceOf(pick.p) + (poolCat ? ' (في ' + poolCat.name + ')' : '') };
      }
    }

    /* قسم بالاسم؟ */
    /* بوّابة النية: المطابقة الضعيفة (30-55) مش كفاية لوحدها. لو الكلام
       مفيهوش أي إشارة إنه عن المنيو (سعر/وجود/قسم/فرع/مواعيد/اقتراح/عروض)
       والمطابقة مش قوية، منجاوبش باسم صنف — نسيبها للموديل والرد العام. */
    var MENU_CUE = ASK_PRICE.test(nq) || ASK_EXISTS.test(nq) || ASK_CATS.test(nq) || ASK_OFFERS.test(nq) ||
                   ASK_BRANCH.test(nq) || ASK_HOURS.test(nq) || UNDECIDED.test(nq) || ASK_ALL.test(nq) ||
                   ASK_SIZE.test(nq) || MORE_LIKE.test(nq) || ASK_CATER.test(nq) || ASK_PHONE.test(nq);
    if (!MENU_CUE && !strongProd && !strongCat) return null;

    var catHit = ch.s >= 30 ? ch.it : null;
    if (catHit && (ASK_PRICE.test(nq) === false || nq.length <= norm(catHit.name).length + 6)) {
      var prods = st.items.filter(function (x) { return x.cat.id === catHit.id; });
      var rawN = (st.counts && st.counts[catHit.id]) || 0;
      if (!prods.length && rawN) {
        session.lastCat = catHit;
        return {
          text: 'قسم ' + catHit.name + ' فيه ' + rawN + ' صنف، لكن أسماءها وأسعارها غير مسجلة عندي في المنيو، لذلك لا أستطيع إعطاءك التفاصيل. يمكنك مشاهدتها من الصفحة.',
          chips: [{ label: 'افتح القسم', act: { type: 'category', id: catHit.id } }]
        };
      }
      if (prods.length) {
        session.lastCat = catHit;
        var shown = prods.slice(0, 10);
        session.lastItem = shown[0] || null;
        var head = (catHit.name || 'القسم') + ' فيه ' + prods.length + ' صنف:';
        var body = shown.map(function (x) { return productLine(x.p); }).join('\n');
        var more = prods.length > shown.length ? '\nوفيه ' + (prods.length - shown.length) + ' أيضًا في القسم.' : '';
        return { text: head + '\n' + body + more, chips: [{ label: 'افتح القسم', act: { type: 'category', id: catHit.id } }] };
      }
    }

    /* صنف بالاسم؟ */
    var prodHit = ph.s >= 30 ? ph.it : null;
    /* لو السؤال فيه اسم قسم، نفضّل صنف من نفس القسم على صنف من قسم تاني. */
    if (prodHit && ch.it && ch.s >= 30 && prodHit.cat.id !== ch.it.id) {
      var inCat = st.items.filter(function (x) {
        return x.cat.id === ch.it.id && (norm(x.p.name).indexOf(nqName) !== -1 || bareAl(norm(x.p.name)).indexOf(bareAl(nqName)) !== -1);
      });
      if (inCat.length) prodHit = inCat[0];
    }
    if (prodHit) {
      remember(prodHit);
      return productAnswer(prodHit);
    }

    /* كل الأقسام */
    if (ASK_CATS.test(nq)) {
      var names = st.cats.map(function (c) { return '• ' + (c.name || 'قسم'); }).join('\n');
      return { text: 'الأقسام عندنا ' + st.cats.length + ':\n' + names + '\n\nقولي اسم قسم أو صنف.', chips: catChips(st, 4) };
    }

    /* بحث حر */
    var words = nq.split(' ').filter(function (w) { return w.length >= 3; });
    if (words.length) {
      var hits = st.items.filter(function (x) {
        var nn = norm(x.p.name) + ' ' + norm(x.p.description || '') + ' ' + norm(x.cat.name);
        return words.every(function (w) { return nn.indexOf(w) !== -1; });
      });
      if (hits.length) {
        remember(hits[0]);
        return { text: 'لقيت ' + hits.length + ':\n' + hits.slice(0, 8).map(function (x) { return productLine(x.p) + ' (' + x.cat.name + ')'; }).join('\n') };
      }
    }

    /* «لأ مش ده» — نسأله يوضّح بدل ما نرجع نفس الإجابة */
    if (NEGATE.test(nq)) {
      return { text: 'حسنًا. اذكر اسم الصنف أو القسم المقصود، أو اختر من الأقسام.', chips: catChips(st, 4) };
    }

    var near = nearestItems(st, nq, 3);
    if (near.length) {
      remember(near[0]);
      var cleanT = norm(t).replace(/[؟?]/g, ' ')
        .replace(/\b(عندكم|عندكو|هل|يوجد|تبيعون|بتبيعوا|فيه|منه|ابغى|ابا|عايز|أريد|اريد|ممكن|لو سمحت)\b/g, ' ')
        .replace(/\s+/g, ' ').trim() || norm(t);
      return {
        text: 'لا يوجد عندنا «' + cleanT + '» في القائمة. ربما تقصد:\n' + near.map(function (x) { return productLine(x.p) + ' (' + x.cat.name + ')'; }).join('\n') + '\nأو اكتب «الأقسام» وأنا أوريك كل اللي عندنا.',
        chips: catChips(st, 4)
      };
    }
    /* سؤال مش عن المنيو ومش مفهوم: نرد عليه كلام عادي بدل «مش لاقي» */
    return {
      text: 'لا أجد إجابة لهذا السؤال عندي 🙈 أنا أختص بقائمة المنيو: الأسعار، والأقسام، والعروض، والفروع.\nهل تحب أن أخبرك بأشهر ما لدينا، أم نبدأ بالأقسام؟',
      chips: [{ label: 'الأقسام', act: { type: 'ask', text: 'الأقسام' } },
              { label: 'اقترح لي', act: { type: 'ask', text: 'اقترح لي شيئًا' } },
              { label: 'العروض', act: { type: 'ask', text: 'العروض' } }]
    };
  }

  function contactChips(links) {
    var chips = [];
    if (links.phone) chips.push({ label: 'اتصال', act: { type: 'tel', value: links.phone } });
    if (links.whatsapp) chips.push({ label: 'واتساب', act: { type: 'wa', value: links.whatsapp } });
    return chips;
  }
  function catChips(st, n) {
    return st.cats.slice(0, n).map(catChip);
  }
  function startChips(st) {
    var chips = [{ label: 'الأقسام', act: { type: 'ask', text: 'الأقسام' } }];
    if ((st.offers || []).length) chips.push({ label: 'العروض', act: { type: 'ask', text: 'العروض' } });
    chips.push({ label: 'الفروع', act: { type: 'ask', text: 'الفروع' } });
    chips.push({ label: 'المناسبات', act: { type: 'ask', text: 'المناسبات' } });
    return chips;
  }

  /* ── 5. الواجهة ────────────────────────────────────────────── */
  var els = {};
  var opened = false;
  var greeted = false;

  function build() {
    if (document.getElementById('anwarBotBtn')) return;

    var btn = document.createElement('button');
    btn.id = 'anwarBotBtn';
    btn.className = 'anwar-bot-btn';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'اسأل عن المنيو');
    btn.innerHTML = '<span class="anwar-bot-btn-ico" aria-hidden="true">' +
      '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.9 9.9 0 0 1-3.6-.7L3 21l1.8-4.6A8.2 8.2 0 0 1 3.6 11.5a8.4 8.4 0 0 1 8.7-8.4 8.4 8.4 0 0 1 8.7 8.4Z"/>' +
      '<path d="M8.5 10.5h7M8.5 13.5h4.5"/></svg></span>' +
      '<span class="anwar-bot-btn-txt">اسأل عن المنيو</span>';

    var panel = document.createElement('div');
    panel.id = 'anwarBotPanel';
    panel.className = 'anwar-bot-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'false');
    panel.setAttribute('aria-label', 'مساعد المنيو');
    panel.innerHTML =
      '<div class="anwar-bot-head">' +
        '<div class="anwar-bot-avatar" aria-hidden="true">' +
          '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 14c0-4.4 3.6-8 8-8s8 3.6 8 8"/><path d="M4 14h16v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-3Z"/><path d="M9 8.5V6M15 8.5V6"/></svg>' +
        '</div>' +
        '<div class="anwar-bot-title"><strong>مساعد ' + SITE_NAME + '</strong><span>يجيب من المنيو فقط</span></div>' +
        '<button type="button" class="anwar-bot-close" aria-label="إغلاق">×</button>' +
      '</div>' +
      '<div class="anwar-bot-usage" title=""><span class="anwar-bot-usage-dot"></span><span class="anwar-bot-usage-txt">—</span><span class="anwar-bot-usage-bar"><i></i></span></div>' +
      '<div class="anwar-bot-log" role="log" aria-live="polite"></div>' +
      '<div class="anwar-bot-chips"></div>' +
      '<form class="anwar-bot-form">' +
        '<input class="anwar-bot-input" type="text" autocomplete="off" placeholder="اكتب اسم صنف أو سعر…" aria-label="سؤالك" />' +
        '<button type="submit" class="anwar-bot-send" aria-label="إرسال">' +
          '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12 2-12 2z"/></svg>' +
        '</button>' +
      '</form>';

    document.body.appendChild(btn);
    document.body.appendChild(panel);

    els.btn = btn; els.panel = panel;
    els.log = panel.querySelector('.anwar-bot-log');
    els.usageBox = panel.querySelector('.anwar-bot-usage');
    els.usageTxt = panel.querySelector('.anwar-bot-usage-txt');
    els.usageFill = panel.querySelector('.anwar-bot-usage-bar i');
    els.chips = panel.querySelector('.anwar-bot-chips');
    els.form = panel.querySelector('.anwar-bot-form');
    els.input = panel.querySelector('.anwar-bot-input');

    btn.addEventListener('click', toggle);
    panel.querySelector('.anwar-bot-close').addEventListener('click', close);
    els.form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = els.input.value.trim();
      if (!v) return;
      els.input.value = '';
      ask(v);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && opened) close();
    });
  }

  function bubble(text, who) {
    var d = document.createElement('div');
    d.className = 'anwar-bot-msg anwar-bot-' + (who || 'bot');
    String(text).split('\n').forEach(function (line, i) {
      if (i) d.appendChild(document.createElement('br'));
      d.appendChild(document.createTextNode(line));
    });
    els.log.appendChild(d);
    els.log.scrollTop = els.log.scrollHeight;
    return d;
  }

  function typing(on) {
    var t = els.log.querySelector('.anwar-bot-typing');
    if (on && !t) {
      t = document.createElement('div');
      t.className = 'anwar-bot-msg anwar-bot-bot anwar-bot-typing';
      t.innerHTML = '<span></span><span></span><span></span>';
      els.log.appendChild(t);
      els.log.scrollTop = els.log.scrollHeight;
    } else if (!on && t) {
      t.remove();
    }
  }

  function setChips(list) {
    els.chips.innerHTML = '';
    (list || []).forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'anwar-bot-chip';
      b.textContent = c.label;
      b.addEventListener('click', function () { runAction(c.act, c.label); });
      els.chips.appendChild(b);
    });
  }

  function runAction(act, label) {
    if (!act) return;
    if (act.type === 'ask') { ask(act.text || label); return; }
    if (act.type === 'category') {
      try { if (typeof window.openCategory === 'function') window.openCategory(act.id); } catch (e) { log('openCategory', e); }
      close();
      return;
    }
    if (act.type === 'tel') { location.href = 'tel:' + String(act.value).replace(/[^\d+]/g, ''); return; }
    if (act.type === 'wa') { window.open('https://wa.me/' + String(act.value).replace(/\D/g, ''), '_blank', 'noopener'); return; }
  }

  /* ── طبقة Gemini (اختيارية): المنيو في التعليمات، والقواعد fallback ── */
  var aiM = null;
  function aiModule() {
    if (aiM) return Promise.resolve(aiM);
    return import('./menu-bot-ai.js?v=18').then(function (m) { aiM = m; return m; });
  }

  function updateUsage(u) {
    if (!els.usageTxt) return;
    if (!u) {
      aiModule().then(function (m) {
        try { updateUsage(m.usageState()); } catch (e) {}
      }).catch(function () {
        els.usageTxt.textContent = T('بجاوب من المنيو', 'Answering from the menu');
        if (els.usageBox) els.usageBox.className = 'anwar-bot-usage is-off';
      });
      return;
    }
    var lim = u.limits || {};
    els.usageTxt.textContent = isEn()
      ? ('Today ' + u.day + '/' + lim.rpd + ' · minute ' + u.minute + '/' + lim.rpm)
      : ('اليوم ' + u.day + '/' + lim.rpd + ' · الدقيقة ' + u.minute + '/' + lim.rpm);
    if (els.usageFill) els.usageFill.style.width = Math.max(u.dayPct || 0, 2) + '%';
    var full = (u.dayLeft <= 0) || (u.minLeft <= 0);
    var near = !full && ((u.dayPct || 0) >= 80 || (u.minPct || 0) >= 80);
    if (els.usageBox) {
      els.usageBox.className = 'anwar-bot-usage' + (full ? ' is-full' : near ? ' is-near' : '');
      var reset = '';
      try { reset = aiM && aiM.resetIn ? aiM.resetIn() : ''; } catch (e) {}
      els.usageBox.title = isEn()
        ? ('Smart-assistant questions on the free tier — model ' + (lim.model || '') +
           '\nLimit: ' + lim.rpm + ' a minute and ' + lim.rpd + ' a day' +
           (reset ? '\nDaily limit resets in ' + reset : '') +
           '\nWhen the limit runs out the bot answers from the menu instead.')
        : ('أسئلة المساعد الذكي على الطبقة المجانية — الموديل ' + (lim.model || '') +
           '\nالحد: ' + lim.rpm + ' سؤال/دقيقة و' + lim.rpd + ' سؤال/يوم' +
           (reset ? '\nالحد اليومي بيتجدد بعد ' + reset : '') +
           '\nلو خلص الحد، البوت بيرجع يجاوب من المنيو على طول.');
    }
  }

  function aiChips(st) {
    return [
      { label: 'الأقسام', act: { type: 'ask', text: 'الأقسام' } },
      { label: 'اقترح لي', act: { type: 'ask', text: 'اقترح لي شيئًا' } },
      { label: 'العروض', act: { type: 'ask', text: 'العروض' } }
    ];
  }

  function ask(text) {
    bubble(text, 'user');
    setChips([]);
    typing(true);
    appModule().then(function (m) {
      var answered = false;
      var guard = null;
      var st = m.liveState || {};
      var cat = catalog(st);
      if (!cat.cats.length && !cat.items.length) {
        typing(false);
        bubble(T('المنيو ما زال يُحمَّل عندي. انتظر ثانية وحاول مرة أخرى.', 'The menu is still loading. Give it a second and try again.'));
        return;
      }
      /* الحساسية: رد ثابت قبل الموديل — بس لما السؤال فعلاً عن مكونات.
         كلمة مسبّب لوحدها مش كفاية: «كعك بالسمسم» اسم صنف مش سؤال حساسية. */
      if (ALLERGEN.test(norm(strip(text))) && ALLERGY_INTENT.test(norm(strip(text)))) {
        var safe = reply(text, cat);
        typing(false);
        bubble(safe.text, 'bot');
        setChips(safe.chips);
        return;
      }
      /* القواعد = شبكة الأمان: بترد دايمًا لو الموديل اتأخر أو خلص الحد */
      function useRules(note) {
        answered = true;
        try { clearTimeout(guard); } catch (e) {}
        var out = reply(text, cat) || {
          text: 'لا أجد إجابة لهذا السؤال عندي 🙈 أنا أختص بقائمة المنيو: الأسعار، والأقسام، والعروض، والفروع.\nهل تحب أن أخبرك بأشهر ما لدينا، أم نبدأ بالأقسام؟',
          chips: aiChips(st)
        };
        typing(false);
        if (note) bubble(note, 'bot');
        if (isEn()) {
          /* ردود القواعد عربي، فالإنجليزي بياخد سطر إنجليزي + الأقسام */
          bubble('The smart assistant is busy right now. Ask me again in a minute, or pick a section below.', 'bot');
          setChips(aiChips(st));
          return;
        }
        bubble(out.text, 'bot');
        setChips(out.chips);
      }
      /* شبكة أمان أخيرة: مهما كان السبب — استيراد متعلّق، نداء ما رجعش،
         استثناء صامت — لازم يظهر رد في 13 ثانية. */
      guard = setTimeout(function () {
        if (answered) return;
        answered = true;
        try { useRules(T('المساعد الذكي بطيء الآن — أجبتك من قائمة المنيو مباشرة.', 'The smart assistant is slow right now — answering you from the menu.')); }
        catch (e) { typing(false); bubble('عذرًا، حدثت مشكلة صغيرة 🙈 اسألني مرة أخرى عن أي صنف أو سعر أو قسم وسأجيبك.', 'bot'); }
      }, 13000);
      /* سقف زمني للموديل: لو ما ردّش في 9 ثواني، البوت يجاوب من القواعد
         فورًا بدل ما يسيب العميل قدام مؤشر كتابة ما بيخلصش. */
      var aiTimeout = new Promise(function (res) { setTimeout(function () { res({ ok: false, timedOut: true }); }, 9000); });
      /* الرِّيس على السلسلة كلها، مش على النداء بس: لو استيراد موديل الذكاء
         نفسه اتعلّق، المؤقّت بيفوز وبنرد من القواعد. */
      Promise.race([
        aiModule().then(function (ai) { return ai.askMenu(text, st); }),
        aiTimeout
      ]).then(function (r) {
        if (r && r.timedOut) return useRules(T('المساعد الذكي بطيء الآن — أجبتك من قائمة المنيو مباشرة.', 'The smart assistant is slow right now — answering you from the menu.'));
        updateUsage(r.usage);
        if (r.ok && r.text) {
          answered = true;
          try { clearTimeout(guard); } catch (e) {}
          typing(false);
          bubble(r.text, 'bot');
          setChips(aiChips(st));
          return;
        }
        var lim = (r.usage && r.usage.limits) || {};
        if (r.limited === 'day') return useRules(T('خلص حد النهاردة (' + lim.rpd + ' سؤال في اليوم على الطبقة المجانية). بيتجدد بعد ' + ai.resetIn() + '. هجاوبك من المنيو على طول.', 'That is today\'s free limit of ' + lim.rpd + ' questions. It resets in ' + ai.resetIn() + '.'));
        if (r.limited === 'minute') return useRules(T('على وجه السرعة: الحد ' + lim.rpm + ' سؤال في الدقيقة. انتظر نصف دقيقة وحاول مرة أخرى — وسأجيبك الآن من المنيو.', 'One at a time: the limit is ' + lim.rpm + ' questions a minute. Give it half a minute and try again.'));
        if (r.limited === 'quota') return useRules(T('الخدمة الذكية مشغولة حاليًا، وسأجيبك من المنيو.', 'The smart service is busy right now.'));
        return useRules(null);
      }).catch(function (e) { log('ai failed', e); useRules(null); });
    }).catch(function (err) {
      typing(false);
      log(err);
      bubble(T('لا أستطيع الوصول إلى بيانات المنيو حاليًا. حاول تحديث الصفحة.', 'I cannot reach the menu data right now. Try refreshing the page.'));
    });
  }

  function toggle() { opened ? close() : open(); }

  /* لوحة المفاتيح: البانل يظهر الأول، بعدها الكيبورد يطلع،
     والبانل يفضل فوق الكيبورد على أي شاشة */
  function fitPanelToKeyboard() {
    if (!els.panel) return;
    var vv = window.visualViewport;
    var vh = vv ? vv.height : window.innerHeight;
    var offTop = vv ? (vv.offsetTop || 0) : 0;
    var kb = Math.max(0, Math.round(window.innerHeight - vh - offTop));
    if (!opened || !kb) {
      els.panel.style.transform = '';
      els.panel.style.height = '';
    } else {
      els.panel.style.transform = 'translateY(-' + kb + 'px)';
      els.panel.style.height = Math.min(560, Math.max(220, Math.round(vh - 96))) + 'px';
    }
    if (els.log) els.log.scrollTop = els.log.scrollHeight;
  }
  function watchKeyboard() {
    var vv = window.visualViewport;
    if (!vv || vv.__anwarBotBound) return;
    vv.__anwarBotBound = true;
    vv.addEventListener('resize', fitPanelToKeyboard);
    vv.addEventListener('scroll', fitPanelToKeyboard);
    window.addEventListener('orientationchange', function () { setTimeout(fitPanelToKeyboard, 350); });
  }

  function open() {
    opened = true;
    els.panel.classList.add('is-open');
    els.btn.classList.add('is-open');
    watchKeyboard();
    setTimeout(fitPanelToKeyboard, 60);
    /* البانل يبان الأول، وبعد لحظة يطلع الكيبورد، وبعدها البانل يتظبط فوقه */
    setTimeout(function () {
      try { els.input.focus({ preventScroll: true }); } catch (e) {}
      setTimeout(fitPanelToKeyboard, 150);
      setTimeout(fitPanelToKeyboard, 450);
    }, 320);
    updateUsage(null);
    if (!greeted) {
      greeted = true;
      bubble(isEn()
        ? ('Hey, welcome to ' + SITE_NAME_EN + ' 👋 Ask me about any item, price or section — or just say “surprise me”.')
        : ('أهلًا وسهلًا بك في ' + SITE_NAME + ' 👋 أنا مساعد المنيو — اسألني عن أي صنف أو سعر أو قسم، أو اكتب «اقترح لي» وسأختار لك.'), 'bot');
      appModule().then(function (m) { setChips(startChips(catalog(m.liveState || {}))); }).catch(function () {});
    }
  }

  function close() {
    opened = false;
    els.panel.classList.remove('is-open');
    els.btn.classList.remove('is-open');
    els.panel.style.transform = '';
    els.panel.style.height = '';
    try { els.input.blur(); } catch (e) {}
  }

  /* البوت بتاع الزباين مايظهرش جوه لوحة الأدمن ولا على شاشة البداية */
  function syncVisibility() {
    if (!els.btn) return;
    var hide = false;
    try {
      var admin = document.getElementById('adminOverlay');
      if (admin && admin.classList.contains('show')) hide = true;
      var kiosk = document.getElementById('kioskStartOverlay');
      if (kiosk && !kiosk.hasAttribute('hidden') && kiosk.getClientRects().length > 0) {
        var ks = getComputedStyle(kiosk);
        if (ks.display !== 'none' && ks.visibility !== 'hidden' && Number(ks.opacity) !== 0) hide = true;
      }
    } catch (e) {}
    els.btn.style.display = hide ? 'none' : '';
    if (hide && opened) close();
  }

  function start() {
    try { build(); syncVisibility(); } catch (e) { log('build failed', e); }
    try {
      var watch = function (el) {
        if (!el) return;
        new MutationObserver(syncVisibility).observe(el, { attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
      };
      watch(document.getElementById('adminOverlay'));
      watch(document.getElementById('kioskStartOverlay'));
      document.addEventListener('click', function () { setTimeout(syncVisibility, 60); }, true);
    } catch (e) { log('watch failed', e); }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  /* ── 6. طبقة Gemini (اختيارية، مقفولة دلوقتي) ─────────────────
     لما نفعّل Firebase AI Logic في مشروع فاير، اتحط قبل تحميل الملف ده:
       window.ANWAR_BOT_AI = { ask: async (question, menuContext) => 'الرد' };
     البوت بيستخدمها للأسئلة الحرة بس، وكل إجابة بترجع للداتا لو فشلت.
     مفيش مفتاح ولا اتصال في الكود ده، فمفيش حاجة تتفعّل لوحدها. */
  function aiAvailable() {
    return !!(window.ANWAR_BOT_AI && typeof window.ANWAR_BOT_AI.ask === 'function');
  }
  window.anwarMenuBot = {
    ask: ask,
    reply: reply,
    catalog: catalog,
    aiAvailable: aiAvailable,
    reset: resetSession,
    session: function () { return session; }
  };
})();


