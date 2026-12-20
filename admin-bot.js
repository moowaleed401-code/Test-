/* ══════════════════════════════════════════════════════════════
   admin-bot.js — بوت الأدمن جوه لوحة التحكم
   ──────────────────────────────────────────────────────────────
   بيفهم أوامر عربي زي:
     • غيّر سعر البقلاوة لـ 45
     • غيّر اسم البقلاوة لـ بقلاوة بالفستق
     • خفي المعمول / ظهر المعمول
     • بدّل صورة المعمول   (وابعت الصورة مع الأمر)
     • بدّل صورة الهيرو    (وابعت الصورة)
     • اعمل نسخة احتياطية
   كل أمر بيوري «هيتغير إيه» وبيستنى تأكيد قبل أي حفظ.

   بيركب نفسه جوّه #adminOverlay، وبيشتغل بصلاحيات الأدمن اللي
   مسجل دخول بالفعل — فمش محتاج Cloud Functions ولا خطة مدفوعة.

   التركيب: <script type="module" src="./admin-bot.js"></script>
   (محتاج menu-bot.css متحمّل، لأن ده بيورّث شكله منه)
   ══════════════════════════════════════════════════════════════ */
import { KB } from './admin-bot-knowledge.js?v=4';
import { askGemini, usageState, LIMITS, resetIn } from './admin-bot-ai.js?v=14';
import { buildKB, siteFactsText } from './bots-kb.js?v=1';

(function () {
  'use strict';

  var DEBUG = !!window.ANWAR_BOT_DEBUG;
  var DRY = !!window.ANWAR_ADMIN_BOT_DRY_RUN;
  var CURRENCY = 'درهم';

  /* ذاكرة المحادثة: آخر 8 أدوار، عشان «طب خليها 50» بعد «غيّر سعر البقلاوة»
     و«لأ مش ده، التاني» تلاقي سياقها. */
  var history = [];
  function pushHistory(role, text) {
    history.push({ role: role, text: String(text || '') });
    if (history.length > 8) history = history.slice(-8);
  }

  function log() { if (DEBUG) { try { console.log.apply(console, ['[admin-bot]'].concat([].slice.call(arguments))); } catch (e) {} } }

  /* ── داتا الموقع ───────────────────────────────────────────── */
  var appMod = null;
  function appModule() {
    if (appMod) return Promise.resolve(appMod);
    var tags = [].slice.call(document.querySelectorAll('script[src]'));
    var tag = tags.filter(function (t) { return /(^|\/)firebase-app\.js(\?|$)/.test(t.getAttribute('src') || ''); })[0];
    if (!tag) return Promise.reject(new Error('firebase-app.js مش موجود في الصفحة'));
    return import(tag.src).then(function (m) { appMod = m; return m; });
  }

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
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim()
      .toLowerCase();
  }
  function lev(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    var prev = [], cur, i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i];
      for (j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  }
  function closest(list, query, nameOf) {
    var nq = norm(query);
    if (!nq) return null;
    var qw = nq.split(' ').filter(Boolean), best = null, bestScore = 0;
    list.forEach(function (it) {
      var nn = norm(nameOf(it));
      if (!nn) return;
      var s = 0;
      if (nn === nq) s = 100;
      else if (nq.length >= 3 && nn.indexOf(nq) !== -1) s = 70 + Math.min(20, nq.length);
      else {
        var nw = nn.split(' '), hit = 0;
        qw.forEach(function (w) {
          if (w.length < 3) return;
          if (nw.indexOf(w) !== -1) hit += 3;
          else if (nw.some(function (x) { return x.indexOf(w) === 0 || w.indexOf(x) === 0; })) hit += 2;
          else if (nw.some(function (x) { return lev(x, w) <= (w.length >= 6 ? 2 : 1); })) hit += 1;
        });
        s = hit ? 30 + hit * 8 : 0;
      }
      if (s > bestScore) { bestScore = s; best = it; }
    });
    return bestScore >= 30 ? best : null;
  }

  /* ── معرفة اللوحة: بحث في خريطة الإعدادات ─────────────────── */
  var QUESTION = /(فين|ازاي|ازاى|إزاي|ليه|ليش|ايه|إيه|هل|ممكن|الفرق|معني|معنى|بيعمل|بتعمل|بتاع|خيار|اعداد|أعداد|اعدادات|فاضي|مش بيظهر|مش ظاهر|مش شغال|مش بيتحفظ|اغير|أغير|اعدل|أعدل|اضيف|أضيف|ازود|أزود|بتاع ايه)/;
  /* سؤال مفتوح (اقتراح/مقارنة/سبب/رأي) لازم يوصل للموديل، مش كارت ثابت
     من قائمة المواضيع. الاستعلامات اللي بتسمي حاجتها (سعر/تليفون/فرع/صنف)
     والأوامر بتتمسك بالـ regex قبل البوابة دي، فبتفضل محلية زي ما هي. */
  var OPEN_Q = /(?:^|\s)(اقترح|اقترحي|رشح|رشحي|ترشح|احسن|افضل|تنصحني|بتنصح|رايك|ينفع|ليه|ازاي|ازاى)(?=\s|$|[؟?])|الفرق بين|ايه الفرق/;

  var STOP = ('في من على عن مع الي اللي ده دي دا ايه هل ممكن فين ازاي ازاى ليش الفرق بين الموقع موقع صفحه الصفحة اللوحه لوحه خانه خيار اعداد اعدادات حاجه بس ولا او ثم كل اي بيعمل بتعمل بتحكم معني اسم رقم بيظهر بظهر شغال').split(' ');
  var STOPSET = {};
  STOP.forEach(function (w) { STOPSET[w] = 1; });

  function findTopics(nq) {
    if (!nq) return [];
    var scored = [];
    KB.forEach(function (t) {
      var ph = 0, tok = 0, hit = 0;
      (t.k || []).forEach(function (kw) {
        var nk = norm(kw);
        if (!nk) return;
        if (nq === nk) { ph += 90; hit++; return; }
        if (nq.indexOf(nk) !== -1) {
          ph += 26 + Math.min(24, nk.length * 1.5) + (nk.indexOf(' ') !== -1 ? 12 : 0);
          hit++; return;
        }
        if (nk.indexOf(nq) !== -1 && nq.length >= 5) { ph += 16; hit++; return; }
        var nw = nk.split(' '), qw = nq.split(' '), m = 0;
        qw.forEach(function (w) { if (w.length > 2 && !STOPSET[w] && nw.indexOf(w) !== -1) m++; });
        if (m) { tok += m * 7; hit++; }
      });
      (t.must || []).forEach(function (kw) {
        var nm = norm(kw);
        if (nm && nq.indexOf(nm) !== -1) { ph += 45; hit++; }
      });
      if (hit > 1) ph += 10;
      var nt = norm(t.title);
      if (nt && nq.indexOf(nt) !== -1) ph += 34;
      var s = ph + tok * (t.pri || 1);
      if (s > 0) scored.push({ t: t, s: s });
    });
    scored.sort(function (a, b) { return b.s - a.s; });
    return scored.filter(function (x) { return x.s >= 26; }).map(function (x) { return x.t; });
  }

  /* أقل درجة نقبلها كإجابة من الخريطة. أقل من كده بنسأل جيميني */
  var KB_MIN = 55;

  function findTopicsScored(nq) {
    if (!nq) return [];
    var scored = [];
    KB.forEach(function (t) {
      var ph = 0, tok = 0, hit = 0;
      (t.k || []).forEach(function (kw) {
        var nk = norm(kw);
        if (!nk) return;
        if (nq === nk) { ph += 90; hit++; return; }
        if (nq.indexOf(nk) !== -1) {
          ph += 26 + Math.min(24, nk.length * 1.5) + (nk.indexOf(' ') !== -1 ? 12 : 0);
          hit++; return;
        }
        if (nk.indexOf(nq) !== -1 && nq.length >= 5) { ph += 16; hit++; return; }
        var nw = nk.split(' '), qw = nq.split(' '), m = 0;
        qw.forEach(function (w) { if (w.length > 2 && !STOPSET[w] && nw.indexOf(w) !== -1) m++; });
        if (m) { tok += m * 7; hit++; }
      });
      (t.must || []).forEach(function (kw) {
        var nm = norm(kw);
        if (nm && nq.indexOf(nm) !== -1) { ph += 45; hit++; }
      });
      if (hit > 1) ph += 10;
      var nt = norm(t.title);
      if (nt && nq.indexOf(nt) !== -1) ph += 34;
      var s = ph + tok * (t.pri || 1);
      if (s > 0) scored.push({ t: t, s: s });
    });
    scored.sort(function (a, b) { return b.s - a.s; });
    return scored;
  }

  function bestScore(nq) {
    var r = findTopicsScored(nq)[0];
    return r ? r.s : 0;
  }

  function findTopic(nq) { return findTopics(nq)[0] || null; }

  function allProducts(st) {
    var out = [];
    Object.keys(st.products || {}).forEach(function (cid) {
      (st.products[cid] || []).forEach(function (p) { out.push(p); });
    });
    return out;
  }
  function money(v) { return (v === null || v === undefined || v === '') ? '—' : String(v) + ' ' + CURRENCY; }

  /* ── فهم الأمر ─────────────────────────────────────────────── */
  var R = {
    price: /(غير|غيّر|عدل|عدّل|خلي|خلى|ظبط|اظبط|ضبط)\s+(سعر|السعر|بسعر)/,
    price2: /(سعر)\s+.+\s+(ل|الي|إلى|ب)\s*\d/,
    name: /(غير|غيّر|عدل|عدّل|خلي|خلى)\s+(اسم|الاسم)/,
    hide: /(خفي|اخفي|اخفى|شيل|امسح من الموقع|قفله|مخفي|اخفاء)/,
    show: /(ظهر|اظهر|أظهر|رجع|رجّع|فعّل|فعل|ظاهر)/,
    image: /(بدل|بدّل|غير|غيّر|استبدل|ركب)\s+(صوره|صورة|الصوره|الصورة|صور)/,
    hero: /(هيرو|hero|بانر|banner|الغلاف)/,
    backup: /(نسخه احتياطيه|نسخة احتياطية|نسخه|باك اب|باكاب|backup)/,
    count: /(كام منتج|عدد المنتجات|كام صنف|الاقسام كام|احصائيات)/,
    help: /(مساعده|مساعدة|بتعرف تعمل ايه|الاوامر|help|ازاي)/,
    cat: /(قسم|القسم|تصنيف|التصنيف)/,
    addProd: /(ضيف|اضيف|أضيف|زود|ازود|أزود|حط|سجل)\s+(صنف|منتج|ايكم|item|product)/,
    delProd: /(امسح|احذف|أحذف|شيل|الغي|ألغي)\s+(صنف|منتج|المنتج|الصنف)/,
    desc: /(وصف|الوصف|description)/,
    branch: /(فرع|الفرع|فروع|branches)/,
    catAdd: /(ضيف|اضيف|أضيف|زود|ازود)\s+(قسم|تصنيف)/,
    catDel: /(امسح|احذف|أحذف|الغي|ألغي)\s+(قسم|تصنيف)/
  };

  /* أسماء بديلة للفروع زي ما الناس بتقولها فعلاً. المجموعة بتتربط بالفرع
     اللي اسمه أو منطقته فيها نفس الكلمة، مش بترتيب ثابت. */
  var BRANCH_ALIASES = [
    ['الرئيسي', 'رئيسي', 'دبا', 'دبا الفجيرة', 'الفجيرة'],
    ['مربح'],
    ['الرفاعة', 'الرفاعه', 'رفاعة', 'رفاعه']
  ];
  var BRANCH_GENERIC = ['فرع', 'الفرع', 'فروع', 'الفروع', 'فرعا', 'بفرع'];

  /* كل حاجة بتتقارن بعد norm() على الطرفين. القاعدة: ممنوع باترن مكتوب
     بالرسم الأصلي يتقارن بـ nq، لأن norm() بتحوّل ئ→ي و ة→ه و أ/إ/آ→ا،
     فـ«الرئيسي» بتتطبّع «الرييسي» والباترن الأصلي عمره ما يطابقها. */
  function branchAliasesOf(b) {
    var hay = norm((b && b.name || '') + ' ' + (b && b.area || ''));
    var out = [];
    BRANCH_ALIASES.forEach(function (grp) {
      var hit = grp.some(function (a) { return hay.indexOf(norm(a)) !== -1; });
      if (hit) grp.forEach(function (a) { if (out.indexOf(a) === -1) out.push(a); });
    });
    return out.join('، ');
  }

  /* إيجاد الفرع من كلام الأدمن من غير أي موديل: الاسم كامل، أو كلمة مميزة
     في الاسم/المنطقة، أو اسم بديل معروف. بيرجّع index أو -1. */
  function branchIndexFromText(text, st) {
    var items = ((((st.heroSettings || {}).pages) || {}).branches || {}).items || [];
    if (!items.length) return -1;
    var nq = norm(text);
    if (!nq) return -1;
    var hay = [], i;
    for (i = 0; i < items.length; i++) hay.push(norm((items[i].name || '') + ' ' + (items[i].area || '')));
    /* 1) الاسم الكامل زي ما هو مخزّن */
    for (i = 0; i < items.length; i++) if (hay[i] && nq.indexOf(hay[i]) !== -1) return i;
    /* 2) كلمة مميزة واحدة على الأقل من الاسم أو المنطقة (أطول كلمة تفوز) */
    var best = -1, bestLen = 0;
    for (i = 0; i < items.length; i++) {
      var words = hay[i].split(' ').filter(function (w) { return w.length >= 3 && BRANCH_GENERIC.indexOf(w) === -1; });
      for (var j = 0; j < words.length; j++) {
        if (nq.indexOf(words[j]) !== -1 && words[j].length > bestLen) { best = i; bestLen = words[j].length; }
      }
    }
    if (best >= 0) return best;
    /* 3) اسم بديل معروف: «دبا»، «رئيسي»، «مربح»، «الرفاعة»… */
    for (var k = 0; k < BRANCH_ALIASES.length; k++) {
      var grp = BRANCH_ALIASES[k].map(norm);
      var said = grp.some(function (a) { return a && nq.indexOf(a) !== -1; });
      if (!said) continue;
      for (i = 0; i < items.length; i++) {
        for (var m = 0; m < grp.length; m++) if (grp[m] && hay[i].indexOf(grp[m]) !== -1) return i;
      }
    }
    return -1;
  }

  /* القيمة الجديدة في أمر فرع: كل اللي بعد آخر «لـ / إلى / الى» — مش أول «ل»
     في الجملة. «تليفون» فيها ل، وكانت بتقصّ القيمة عندها. */
  function valueAfter(raw) {
    var s = String(raw || '');
    var marks = ['لـ', 'إلى', 'الى', 'الي'];
    var best = -1, mlen = 0;
    marks.forEach(function (m) {
      var i = s.lastIndexOf(m);
      if (i > best) { best = i; mlen = m.length; }
    });
    if (best < 0) {
      var c = s.lastIndexOf(':');
      if (c >= 0) { best = c; mlen = 1; }
    }
    if (best < 0) return '';
    return s.slice(best + mlen).replace(/^[\s\u0640]+/, '').trim();
  }

  function parse(text, ctx) {
    var nq = norm(text), raw = String(text || '').trim();
    var st = ctx.st, prods = allProducts(st), cats = st.categories || [];

    /* الزائر شاف شرطة «—» مكان السعر وبيسأل عنها */
    if (/—/.test(raw)) {
      var epT = KB.filter(function (t) { return t.id === 'empty-price'; })[0];
      if (epT) return { kind: 'answer', topic: epT, also: [] };
    }

    /* لو في صورة مرفوعة والكلام فيه كلمة «صورة»، النية صورة — مش تغيير اسم
       ولا وصف ولا أي حاجة تانية، مهما كان اللي بعد كده في الكلام. الملف
       المرفوع هو أقوى دليل على النية، والموديل مش بيتسأل عن «هل دي صورة؟». */
    var IMG_NOUN = /(صوره|صور|الصوره)/;
    var ALL_BRANCHES = /(كل فرع|كل الفروع|جميع الفروع|الفرعين|التلاته|الثلاثه|مع كل فرع)/;
    if (ctx.file && IMG_NOUN.test(nq) && ALL_BRANCHES.test(nq)) {
      var brAllB = ((((st.heroSettings || {}).pages) || {}).branches || {}).items || [];
      if (!brAllB.length) return { kind: 'ask', text: 'مفيش فروع مسجلة.' };
      return {
        kind: 'confirm',
        op: { type: 'branch.imageAll', file: ctx.file, count: brAllB.length },
        title: 'تغيير صورة كل الفروع (' + brAllB.length + ')',
        lines: ['الصورة الجديدة: ' + ctx.file.name, 'هتتحط على: ' + brAllB.map(function (b) { return b.name; }).join('، '), 'الصور القديمة هتفضل محفوظة على كلاوديناري.']
      };
    }
    /* إجابة على سؤال «صورة أنهي فرع؟»: الدور اللي فات سأل عن فرع، فالرد
       «الرئيسي» لازم يتحسب اسم فرع مش موضوع في اللوحة. */
    var pendingAnswerOK = ctx.pending === 'branch'
      && nq.split(' ').filter(Boolean).length <= 4
      && !/^(فروع|الفروع|فرع|الفرع)$/.test(nq)
      && !/(سعر|ضيف|امسح|خفي|ظهر|تليفون|عنوان|مواعيد)/.test(nq)
      && branchIndexFromText(raw, st) >= 0;
    if (pendingAnswerOK) {
      var brItemsP = ((((st.heroSettings || {}).pages) || {}).branches || {}).items || [];
      var bIdxP = branchIndexFromText(raw, st);
      var bNameP = brItemsP[bIdxP].name || ('فرع ' + (bIdxP + 1));
      if (ctx.file) {
        return {
          kind: 'confirm',
          op: { type: 'branch.image', index: bIdxP, file: ctx.file },
          title: 'تغيير صورة ' + bNameP,
          lines: ['الصورة الجديدة: ' + ctx.file.name, 'الصورة القديمة هتفضل محفوظة على كلاوديناري.']
        };
      }
      /* الإجابة وصلت والملف اتشال مع الرسالة اللي فاتت: نثبّت الفرع ونطلب الصورة،
         بدل ما نرد بموضوع من اللوحة زي «شبكة الرئيسية». */
      return { kind: 'ask', text: 'تمام — ' + bNameP + '. ارفع الصورة وبعدها اكتب «صورة ' + bNameP + '» أو ابعت الصورة مع الأمر على طول.' };
    }
    if (ctx.file && IMG_NOUN.test(nq)) {
      var brItemsF = ((((st.heroSettings || {}).pages) || {}).branches || {}).items || [];
      var bIdxF = branchIndexFromText(raw, st);
      if (/(فرع|فروع)/.test(nq) || bIdxF >= 0) {
        if (bIdxF < 0) return { kind: 'ask', text: 'صورة أنهي فرع؟ عندنا: ' + (brItemsF.map(function (b) { return b.name; }).join('، ') || 'مفيش فروع مسجلة') + '.' };
        var bNameF = brItemsF[bIdxF].name || ('فرع ' + (bIdxF + 1));
        return {
          kind: 'confirm',
          op: { type: 'branch.image', index: bIdxF, file: ctx.file },
          title: 'تغيير صورة ' + bNameF,
          lines: ['الصورة الجديدة: ' + ctx.file.name, 'الصورة القديمة هتفضل محفوظة على كلاوديناري.']
        };
      }
      if (R.hero.test(nq)) {
        return {
          kind: 'confirm',
          op: { type: 'hero.image', file: ctx.file },
          title: 'تغيير صورة الهيرو',
          lines: ['الصورة الجديدة: ' + ctx.file.name, 'باقي إعدادات الهيرو (الارتفاع، التغطية، النص) هتفضل زي ما هي.']
        };
      }
    }

    /* سؤال عن الفروع/المواعيد → بيانات الموقع الحقيقية، مش خريطة اللوحة.
       لازم يتفحص قبل أسئلة اللوحة، وبشرط إن السؤال مش أمر تعديل. */
    var ASK_FACTS = /(فروع|فرع|مكانكم|عنوانكم|بتفتحوا|بتقفلوا|مواعيد|ساعات العمل|تليفونات|ارقام)/;
    var ACTION_WORD = /(غير|غيّر|عدل|عدّل|خلي|خلى|ضيف|اضيف|أضيف|امسح|احذف|اخفي|خفي|ظهر|بدل|بدّل|ازود|زود)/;
    if (raw && QUESTION.test(nq) && ASK_FACTS.test(nq) && !ACTION_WORD.test(nq)) {
      return { kind: 'facts' };
    }
    /* «الفروع» لوحدها سؤال بيانات، مش أمر ومش سؤال موديل. */
    if (raw && /^(الفروع|فروع|فروعكم|الفروع ايه|الفروع ايش|الفروع كام)$/.test(nq.trim())) {
      return { kind: 'facts' };
    }

    /* سؤال عن اللوحة → إجابة من خريطة الإعدادات (قبل أوامر التعديل) */
    /* «إزاي أغيّر سعر صنف؟» سؤال شرح — بيجاوب محليًا من خريطة اللوحة. */
    if (raw && /(ازاي|إزاي|كيف|طريقه|طريقة|منين|فين)/.test(nq) && /(سعر|السعر|اسعار|أسعار)/.test(nq) && /(صنف|منتج|اصناف|أصناف|الاصناف)/.test(nq)) {
      var pt = findTopics(nq).filter(function (t) { return /price|سعر/i.test(String(t.id) + ' ' + String(t.title)); })[0];
      if (pt) return { kind: 'answer', topic: pt, also: [] };
      return { kind: 'info', text: 'لتغيير سعر صنف: الشريط الجانبي ← الأصناف ← افتح الصنف ← خانة السعر ← احفظ.\nأو اكتب مباشرة: «غيّر سعر <الصنف> لـ <رقم>».' };
    }
    if (raw && QUESTION.test(nq) && OPEN_Q.test(nq)) return { kind: 'ai' };
    if (raw && QUESTION.test(nq)) {
      var qList = findTopics(nq);
      if (qList.length && bestScore(nq) >= KB_MIN) return { kind: 'answer', topic: qList[0], also: qList.slice(1, 3) };
      return { kind: 'ai' };
    }

    if (R.help.test(nq) || !raw) {
      return { kind: 'help' };
    }
    if (R.backup.test(nq)) return { kind: 'backup' };
    if (R.count.test(nq)) {
      return { kind: 'info', text: 'عندك ' + cats.length + ' قسم و' + prods.length + ' منتج. الصور والبيانات في مشروع فاير الخاص بالموقع.' };
    }

    /* صورة فرع: «غير صورة الفرع الرئيسي بالصورة دي» أو «بدّل صورة فرع مربح».
       بتتحل محليًا من غير أي موديل — كارت الفرع ما يعتمدش على نداء AI. */
    if (R.image.test(nq) && /(فرع|فروع)/.test(nq)) {
      var brItems = ((((ctx.st.heroSettings || {}).pages) || {}).branches || {}).items || [];
      var bIdx = branchIndexFromText(raw, ctx.st);
      if (bIdx < 0) {
        return { kind: 'ask', text: 'أي فرع؟ عندنا: ' + (brItems.map(function (b) { return b.name; }).join('، ') || 'مفيش فروع مسجلة') + '.' };
      }
      var bName = brItems[bIdx].name || ('فرع ' + (bIdx + 1));
      if (!ctx.file) return { kind: 'needFile', text: 'ارفع صورة ' + bName + ' الأول (زرار الصورة جنب الكتابة)، وبعدها اكتب الأمر تاني.' };
      return {
        kind: 'confirm',
        op: { type: 'branch.image', index: bIdx, file: ctx.file },
        title: 'تغيير صورة ' + bName,
        lines: ['الصورة الجديدة: ' + ctx.file.name, 'الصورة القديمة هتفضل محفوظة على كلاوديناري.']
      };
    }

    /* بيانات فرع (تليفون/مواعيد/عنوان/خريطة): بتتحل محليًا كمان، عشان ما
       تعتمدش على الموديل. */
    if (/(فرع|فروع)/.test(nq) && /(تليفون|هاتف|رقم|مواعيد|ساعات|عنوان|خريطه|خريطة|لوكيشن|map)/.test(nq)) {
      var brI2 = branchIndexFromText(raw, ctx.st);
      var brAll = ((((ctx.st.heroSettings || {}).pages) || {}).branches || {}).items || [];
      if (brI2 >= 0) {
        var field = /(تليفون|هاتف|رقم)/.test(nq) ? 'phone'
          : /(مواعيد|ساعات)/.test(nq) ? 'hours'
          : /(خريطه|خريطة|لوكيشن|map)/.test(nq) ? 'mapUrl' : 'address';
        var newVal = valueAfter(raw);
        if (!newVal) return { kind: 'ask', text: 'القيمة الجديدة إيه؟ مثال: «غيّر تليفون فرع مربح لـ 0500000000».' };
        var ch = {}; ch[field] = newVal;
        return {
          kind: 'confirm',
          op: { type: 'branch.update', index: brI2, changes: ch },
          title: 'تعديل ' + (brAll[brI2].name || 'الفرع'),
          lines: ['الخانة: ' + field, 'القديم: ' + (brAll[brI2][field] || '—'), 'الجديد: ' + newVal]
        };
      }
    }

    /* صورة قسم: مش مدعومة في البوت — نقول ده صريح بدل ما نغيّر صنف بالغلط */
    if (R.image.test(nq) && /(قسم|القسم|تصنيف)/.test(nq)) {
      return { kind: 'info', text: 'صور الأقسام مش مدعومة في البوت لسه — غيّرها من شاشة «الأقسام» ← افتح القسم ← صورة القسم. أنا بغيّر صور الأصناف وصور الفروع وصورة الهيرو.' };
    }

    /* صورة الهيرو */
    if (R.hero.test(nq) && R.image.test(nq)) {
      if (!ctx.file) return { kind: 'needFile', text: 'ارفع الصورة الجديدة الأول (زرار الصورة جنب الكتابة)، وبعدها اكتب «بدّل صورة الهيرو».' };
      return {
        kind: 'confirm',
        op: { type: 'hero.image', file: ctx.file },
        title: 'تغيير صورة الهيرو',
        lines: ['الصورة الجديدة: ' + ctx.file.name, 'باقي إعدادات الهيرو (الارتفاع، التغطية، النص) هتفضل زي ما هي.']
      };
    }

    /* صورة صنف */
    if (R.image.test(nq) && !R.hero.test(nq)) {
      /* كلمات الأمر نفسها («صورة»، «بدّل») مش جزء من اسم الصنف — لو سيبناها
         بتطابق أصناف اسمها فيه «صورة» وتغلب الصنف المقصود. */
      var imgQuery = String(raw)
        .replace(/(بدل|بدّل|غير|غيّر|استبدل|ركب|حط)/g, ' ')
        .replace(/(بالصوره|بالصورة|الصوره|الصورة|صوره|صورة|صور)/g, ' ')
        .replace(/(^|\s)(دي|ده|دى|ديه)(\s|$)/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      /* بدل closest() بنختار من الأصناف اللي اسمها الحقيقي جوّه الأمر:
         الاسم كله متضمَّن، أو أول كلمة في الاسم (من غير «ال») موجودة في الأمر.
         closest() بيرجّع أول أعلى درجة، وساعات بيوقع على «بوكس معمول»
         بدل «معمول» لمجرد الترتيب. */
      var qnImg = norm(imgQuery || raw);
      var stripArt = function (w) { return String(w || '').replace(/^ال/, ''); };
      var qnWords = qnImg.split(' ').map(stripArt).filter(Boolean);
      var imgCands = prods.filter(function (p) {
        var n = norm(p.name);
        if (!n) return false;
        if (qnImg.indexOf(n) !== -1) return true;
        var h = stripArt(n.split(' ')[0]);
        return h.length >= 3 && qnWords.indexOf(h) !== -1;
      });
      imgCands.sort(function (a, b) { return norm(a.name).length - norm(b.name).length; });
      var pImg = imgCands[0] || null;
      /* مطابقة الاسم لازم تكون حقيقية: الاسم كله جوّه الأمر، أو كل كلمة فيه
         (أطول من 3 حروف) موجودة. غير كده نسأل بدل ما نغيّر صنف غلط. */
      if (pImg) {
        var hitNorm = norm(pImg.name);
        var _unused = 0;
        var qNorm = norm(imgQuery || raw);
        var strip = function (w) { return String(w || '').replace(/^ال/, ''); };
        var qWords = qNorm.split(' ').map(strip).filter(Boolean);
        var head = strip(hitNorm.split(' ')[0]);
        /* مطابقة قوية = اسم الصنف كله جوّه الأمر، أو كلمة اسمه الأولى
           (من غير «ال») موجودة ككلمة في الأمر. ده بيمنع «شوكولاتة إل إلينا»
           من الفوز على «صورة الفرع الرئيسي» وبيسمح بـ «بدّل صورة المعمول». */
        var strong = !!hitNorm && (qNorm.indexOf(hitNorm) !== -1 ||
          (head.length >= 3 && qWords.indexOf(head) !== -1));
        if (!strong) pImg = null;
      }
      if (!pImg) return { kind: 'ask', text: 'مش لاقي الصنف ده بالاسم. اكتب اسمه زي ما هو في المنيو، مثال: «بدّل صورة المعمول». ولو المقصود صورة فرع اكتب «بدّل صورة فرع مربح».' };
      if (!ctx.file) return { kind: 'needFile', text: 'عايز صورة. اضغط زرار الصورة، اختار الصورة، وبعدها اكتب الأمر تاني.' };
      return {
        kind: 'confirm',
        op: { type: 'product.image', id: pImg.id, name: pImg.name, file: ctx.file },
        title: 'تغيير صورة: ' + (pImg.name || ''),
        lines: ['الصورة الجديدة: ' + ctx.file.name, 'الصورة القديمة هتفضل محفوظة على كلاوديناري، مش بتتمسح.']
      };
    }

    /* السعر */
    if (R.price.test(nq) || R.price2.test(nq)) {
      var numMatch = nq.match(/(\d+(?:[.,]\d+)?)/);
      var pricePart = raw.replace(/\s+(?:ل|الي|إلى|لـ|ب)\s*\d[\s\S]*$/, '');
      /* الاسم بس، من غير «غير سعر» — عشان نعرف إذا كان الاسم يطابق كذا صنف */
      var nameOnly = pricePart.replace(/^(ممكن|لو سمحت|بليز)\s+/, '')
        .replace(/^(غير|غيّر|عدل|عدّل|خلي|خلى|ظبط|اظبط|ضبط)\s+(سعر|السعر|بسعر)\s*/, '').trim();
      if (!numMatch) return { kind: 'ask', text: 'مكتوبش السعر الجديد. مثال: «غيّر سعر البقلاوة لـ 45».' };
      var newPrice = numMatch[1].replace(',', '.');
      var pickP = productPick(st, nameOnly || pricePart);
      var priceCard = function (pp) {
        return {
          kind: 'confirm',
          op: { type: 'product.update', id: pp.id, name: pp.name, changes: { price: newPrice } },
          title: 'تغيير سعر: ' + (pp.name || ''),
          lines: ['السعر الحالي: ' + money(pp.price), 'السعر الجديد: ' + money(newPrice)]
        };
      };
      if (pickP.hit) return priceCard(pickP.hit);
      return askPick(pickP, priceCard, pickP.cands.length
        ? 'فيه أكتر من صنف قريب من «' + String(nameOnly || pricePart).trim() + '». أنهي واحد؟'
        : 'مفيش صنف بالاسم ده في القائمة.');
    }

    /* الاسم */
    /* تغيير اسم فرع: لازم يفضل فرع. من غير الحاجز ده «غير اسم الفرع
       الرئيسي» بيتمطّط لأقرب صنف وبيغيّر اسم صنف مكان الفرع. */
    if (R.name.test(nq) && /(فرع|فروع)/.test(nq)) {
      var brItemsN = ((((st.heroSettings || {}).pages) || {}).branches || {}).items || [];
      var bIdxN = branchIndexFromText(raw, st);
      if (bIdxN < 0) return { kind: 'ask', text: 'اسم أنهي فرع؟ عندنا: ' + (brItemsN.map(function (b) { return b.name; }).join('، ') || 'مفيش فروع مسجلة') + '.' };
      var curN = brItemsN[bIdxN].name || '';
      var afterN = raw.split(/\s(?:ل|الي|إلى|لـ)\s*/).pop();
      var cleanN = String(afterN || '').replace(/^[-:ـ\s]+/, '').trim();
      if (!cleanN || norm(cleanN) === norm(curN)) {
        return { kind: 'ask', text: 'الاسم الحالي هو «' + curN + '» — اكتب الاسم الجديد بعد «لـ»، مثال: «غيّر اسم ' + curN + ' لـ اسم جديد».' };
      }
      return {
        kind: 'confirm',
        op: { type: 'branch.update', index: bIdxN, changes: { name: cleanN } },
        title: 'تغيير اسم ' + curN,
        lines: ['الاسم الحالي: ' + curN, 'الاسم الجديد: ' + cleanN]
      };
    }

    if (R.name.test(nq)) {
      /* الاسم القديم بس، من غير الجزء اللي بعد «لـ» — عشان الاسم الجديد مايلخبطش المطابقة */
      var oldPart = raw.replace(/\s+(?:ل|الي|إلى|لـ)\s+.*$/, '');
      var after = raw.split(/\s(?:ل|الي|إلى|لـ)\s*/).pop();
      var clean = String(after || '').replace(/^[-:ـ\s]+/, '').trim();
      var pickN = productPick(st, oldPart);
      var nameCardP = function (pp) {
        return {
          kind: 'confirm',
          op: { type: 'product.update', id: pp.id, name: pp.name, changes: { name: clean } },
          title: 'تغيير اسم صنف',
          lines: ['الاسم الحالي: ' + (pp.name || ''), 'الاسم الجديد: ' + clean]
        };
      };
      if (pickN.pool === 'exact' || pickN.pool === 'sub') {
        if (!pickN.hit) return askPick(pickN, nameCardP, 'فيه أكتر من صنف قريب من «' + String(oldPart).trim() + '». أنهي واحد؟');
        if (!clean || norm(clean) === norm(pickN.hit.name)) {
          return { kind: 'ask', text: 'مكتوبش الاسم الجديد. مثال: «غيّر اسم ' + pickN.hit.name + ' لـ اسم جديد».' };
        }
        return nameCardP(pickN.hit);
      }
      var catName = closest(cats, oldPart, function (c) { return c.name; });
      if (catName) {
        if (!clean || norm(clean) === norm(catName.name)) {
          return { kind: 'ask', text: 'مكتوبش الاسم الجديد. مثال: «غيّر اسم ' + catName.name + ' لـ اسم جديد».' };
        }
        return {
          kind: 'confirm',
          op: { type: 'category.update', id: catName.id, name: catName.name, changes: { name: clean } },
          title: 'تغيير اسم قسم',
          lines: ['الاسم الحالي: ' + catName.name, 'الاسم الجديد: ' + clean]
        };
      }
      if (pickN.cands.length) return askPick(pickN, nameCardP, 'مفيش صنف بالاسم ده بالظبط. أنهي واحد؟');
      return { kind: 'ask', text: 'مش لاقي الاسم القديم. مثال: «غيّر اسم البقلاوة لـ بقلاوة بالفستق».' };
    }

    /* إخفاء / إظهار */
    if (R.hide.test(nq) || R.show.test(nq)) {
      var isHide = R.hide.test(nq) && !R.show.test(nq);
      var visName = raw.replace(/^(اخفي|أخفي|خفي|اظهر|أظهر|ظهر|رجع|ارجع|أرجع)\s+/, '').replace(/^(صنف|منتج|قسم|تصنيف)\s+/, '').trim() || nq;
      var pickV = productPick(st, visName);
      var visible = !isHide;
      var visCardP = function (pp) {
        return {
          kind: 'confirm',
          op: { type: 'product.update', id: pp.id, name: pp.name, changes: { visible: visible } },
          title: (visible ? 'إظهار ' : 'إخفاء ') + 'صنف',
          lines: [pp.name || '', visible ? 'هيظهر على الموقع للزباين.' : 'هيختفي من الموقع، والبيانات بتفضل محفوظة.']
        };
      };
      if (!pickV.hit && pickV.cands.length) return askPick(pickV, visCardP, 'فيه أكتر من حاجة قريبة من «' + visName + '». أنهي واحد؟');
      var pVis = pickV.hit;
      var cVis = pVis ? null : closest(cats, nq, function (c) { return c.name; });
      var visTarget = pVis ? { kind: 'product', obj: pVis } : (cVis ? { kind: 'category', obj: cVis } : null);
      if (!visTarget) return { kind: 'ask', text: 'مش لاقي اللي عايز تخفيه. اكتب اسم الصنف أو القسم.' };
      return {
        kind: 'confirm',
        op: visTarget.kind === 'product'
          ? { type: 'product.update', id: visTarget.obj.id, name: visTarget.obj.name, changes: { visible: visible } }
          : { type: 'category.update', id: visTarget.obj.id, name: visTarget.obj.name, changes: { visible: visible } },
        title: (visible ? 'إظهار ' : 'إخفاء ') + (visTarget.kind === 'product' ? 'صنف' : 'قسم'),
        lines: [visTarget.obj.name || '', visible ? 'هيظهر على الموقع للزباين.' : 'هيختفي من الموقع، والبيانات بتفضل محفوظة.']
      };
    }

    /* ── الحذف محليًا ──────────────────────────────────────────
       «امسح صنف X» بيتحل من غير موديل. الاسم لازم يطابق الاسم الكامل:
       الاسم الناقص بيسأل، مش بيحذف حاجة قريبة منه. */
    if (R.delProd.test(nq)) {
      var delName = raw.replace(/^(امسح|احذف|أحذف|شيل|الغي|ألغي)\s+(صنف|منتج|المنتج|الصنف)\s*/, '').trim();
      if (!delName) return { kind: 'ask', text: 'امسح أنهي صنف؟ اكتب: «امسح صنف <الاسم>».' };
      var pickD = productPick(st, delName);
      var delCardP = function (pp) {
        return {
          kind: 'confirm',
          op: { type: 'product.delete', id: pp.id, name: pp.name },
          title: 'حذف صنف نهائيًا: ' + pp.name,
          lines: ['القسم: ' + catNameOf(st, pp.categoryId), 'ده حذف من فاير، مش إخفاء — مفيش رجوع بعد الحفظ إلا من نسخة احتياطية.', 'لو عايز تخفيه بس، اكتب «خفي ' + pp.name + '».']
        };
      };
      if (pickD.hit && normName(pickD.hit.name) === normName(delName)) return delCardP(pickD.hit);
      if (pickD.cands.length) return askPick(pickD, delCardP, 'مفيش صنف بالاسم ده بالظبط. أنهي واحد تقصد؟');
      return { kind: 'ask', text: 'صنف «' + delName + '» مش موجود في القائمة.' };
    }

    /* ── الإضافة محليًا ─────────────────────────────────────── */
    if (R.addProd.test(nq)) {
      var addRest = raw.replace(/^(ضيف|اضيف|أضيف|زود|ازود|أزود|حط|سجل)\s+(صنف|منتج|ايكم|item|product)\s*/, '').trim();
      if (!addRest) return { kind: 'ask', text: 'اسم الصنف الجديد إيه؟ مثال: «ضيف صنف كنافة بالقشطة بسعر 20 في قسم حلويات».' };
      var addCat = null;
      var catSplit = addRest.split(/\s+(?:في|ب)\s*(?:قسم|القسم)\s+/);
      var headPart = catSplit[0];
      if (catSplit.length > 1) addCat = resolveCategory(st, catSplit.slice(1).join(' '));
      var addPriceM = headPart.match(/(\d+(?:[.,]\d+)?)/);
      var addName = headPart.replace(/\s*(?:بسعر|بـ|ب|سعر)\s*\d+(?:[.,]\d+)?.*$/, '').replace(/\s+(?:بسعر|بـ|ب|سعر)\s*$/, '').trim();
      if (!addName) return { kind: 'ask', text: 'اسم الصنف الجديد إيه؟' };
      if (!addCat) {
        return { kind: 'ask', text: 'الصنف «' + addName + '» يتحط في أنهي قسم؟ الأقسام: ' + (st.categories || []).filter(function (x) { return x.displayType !== 'offers'; }).slice(0, 8).map(function (x) { return x.name; }).join('، ') + '.' };
      }
      var addPrice = addPriceM ? addPriceM[1].replace(',', '.') : null;
      return {
        kind: 'confirm',
        op: { type: 'product.create', data: { name: addName, nameEn: '', price: addPrice, categoryId: addCat.id, sectionId: '', description: '', visible: true, displayOrder: 9999, sizes: [], sizePrices: [], detailsAr: [], detailsEn: [], flavors: [], manaeshTypes: [] } },
        title: 'إضافة صنف: ' + addName,
        lines: ['القسم: ' + addCat.name, 'السعر: ' + (addPrice ? money(addPrice) : 'غير مسجل'), 'الصنف هيظهر على الموقع بعد الحفظ.']
      };
    }

    /* ── الوصف محليًا ───────────────────────────────────────── */
    if (R.desc.test(nq) && !R.help.test(nq)) {
      var descParts = raw.split(/\s+(?:ل|الي|إلى|لـ)\s+/);
      var descName = (descParts[0] || '').replace(/^(غير|غيّر|عدل|عدّل|خلي|خلى)\s+(وصف|الوصف)\s*/, '').trim();
      var descVal = descParts.length > 1 ? descParts.slice(1).join(' ').trim() : '';
      var pickDs = descName ? productPick(st, descName) : { hit: null, cands: [], pool: 'none' };
      var descCardP = function (pp) {
        return {
          kind: 'confirm',
          op: { type: 'product.update', id: pp.id, name: pp.name, changes: { description: descVal, descriptionAr: descVal } },
          title: 'تغيير وصف: ' + pp.name,
          lines: ['الوصف الحالي: ' + (pp.description || '—'), 'الوصف الجديد: ' + descVal]
        };
      };
      if (!pickDs.hit && pickDs.cands.length) return askPick(pickDs, descCardP, 'فيه أكتر من صنف قريب من «' + descName + '». أنهي واحد؟');
      if (!pickDs.hit) return { kind: 'ask', text: 'مفيش صنف بالاسم ده. مثال: «غيّر وصف البقلاوة لـ بقلاوة بالفستق الحلبي».' };
      if (!descVal) return { kind: 'ask', text: 'الوصف الجديد إيه؟' };
      return descCardP(pickDs.hit);
    }

    /* ── الأقسام محليًا ─────────────────────────────────────── */
    if (R.catAdd.test(nq)) {
      var cNew = raw.replace(/^(ضيف|اضيف|أضيف|زود|ازود)\s+(قسم|تصنيف)\s*/, '').trim();
      if (!cNew) return { kind: 'ask', text: 'اسم القسم الجديد إيه؟' };
      return {
        kind: 'confirm',
        op: { type: 'category.create', data: { name: cNew, visible: true, displayType: 'category', displayOrder: 9999, sections: [], imageUrl: '', bannerImageUrl: '', menuImageUrl: '' } },
        title: 'إضافة قسم: ' + cNew,
        lines: ['القسم هيظهر في المنيو فاضي لحد ما تضيف له أصناف.']
      };
    }
    if (R.catDel.test(nq)) {
      var cDelName = raw.replace(/^(امسح|احذف|أحذف|الغي|ألغي)\s+(قسم|تصنيف)\s*/, '').trim();
      var cDel = cDelName ? resolveCategory(st, cDelName) : null;
      if (!cDel) return { kind: 'ask', text: 'مش لاقي القسم ده. الأقسام: ' + (st.categories || []).slice(0, 8).map(function (x) { return x.name; }).join('، ') + '.' };
      var nInCat = prods.filter(function (p) { return p.categoryId === cDel.id; }).length;
      return {
        kind: 'confirm',
        op: { type: 'category.delete', id: cDel.id, name: cDel.name },
        title: 'حذف قسم: ' + cDel.name,
        lines: ['فيه ' + nInCat + ' صنف في القسم ده.', 'حذف القسم مش بيحذف الأصناف، بس بيسيبها من غير قسم ومش هتظهر في المنيو.', 'مفيش رجوع بعد الحفظ إلا من نسخة احتياطية.']
      };
    }
    if (R.branch.test(nq) && !QUESTION.test(nq)) return { kind: 'plan', hint: 'branch' };

    if (raw && OPEN_Q.test(nq)) return { kind: 'ai' };
    var qList2 = findTopics(nq);
    if (qList2.length && bestScore(nq) >= KB_MIN) return { kind: 'answer', topic: qList2[0], also: qList2.slice(1, 3) };
    if (raw) return { kind: 'ai' };

    return { kind: 'help' };
  }

  /* ── تنفيذ الأمر بعد التأكيد ───────────────────────────────── */
  function apply(op, api, st) {
    if (DRY) return Promise.resolve('تجربة: مفيش أي حفظ حصل.');

    if (op.type === 'backup') {
      return api.exportSiteBackup().then(function () { return 'تم تنزيل نسخة احتياطية كاملة.'; });
    }

    if (op.type === 'product.update' || op.type === 'category.update') {
      var fn = op.type === 'product.update' ? api.updateProduct : api.updateCategory;
      return fn(op.id, op.changes).then(function () { return 'تم الحفظ. الصفحة بتتحدث لوحدها خلال ثواني.'; });
    }

    if (op.type === 'product.image') {
      return api.uploadMenuImage(op.file).then(function (up) {
        return api.updateProduct(op.id, { imageUrl: up.url, imagePublicId: up.publicId || '' });
      }).then(function () { return 'الصورة اترفعت واتربطت بالصنف. تم الحفظ.'; });
    }

    if (op.type === 'product.create') {
      return api.createProduct(op.data).then(function () { return 'الصنف اتضاف وظهر على الموقع خلال ثواني.'; });
    }

    if (op.type === 'product.delete') {
      return api.deleteProduct(op.id).then(function () { return 'الصنف اتمسح من فاير. مفيش رجوع بعد الحفظ إلا من نسخة احتياطية.'; });
    }

    if (op.type === 'category.create') {
      return api.createCategory(op.data).then(function () { return 'القسم اتضاف. ضيف له أصناف من شاشة الأصناف.'; });
    }

    if (op.type === 'category.delete') {
      return api.deleteCategory(op.id).then(function () { return 'القسم اتمسح. الأصناف اللي كانت فيه بقت من غير قسم — راجعها من شاشة الأصناف.'; });
    }

    if (op.type === 'branch.update') {
      var heroNow = st.heroSettings || {};
      var nextHero = JSON.parse(JSON.stringify(heroNow));
      nextHero.pages = nextHero.pages || {};
      nextHero.pages.branches = nextHero.pages.branches || {};
      var items = (nextHero.pages.branches.items || []).slice();
      if (op.index < 0 || op.index >= items.length) return Promise.reject(new Error('الفرع مش موجود في البيانات'));
      /* حاجز أخير قبل الكتابة على بيانات حقيقية: ممنوع تغيير الاسم لقيمة
         مطابقة للاسم الحالي، وممنوع اسم فاضي. */
      if (op.changes && Object.prototype.hasOwnProperty.call(op.changes, 'name')) {
        var nn = String(op.changes.name || '').trim();
        if (!nn) return Promise.reject(new Error('الاسم الجديد فاضي — مفيش حفظ.'));
        if (norm(nn) === norm(items[op.index].name || '')) return Promise.reject(new Error('الاسم الجديد هو نفس الاسم الحالي — مفيش حفظ.'));
      }
      items[op.index] = Object.assign({}, items[op.index], op.changes);
      nextHero.pages.branches.items = items;
      return api.saveHeroSettings(nextHero).then(function () { return 'بيانات الفرع اتحفظت.'; });
    }

    if (op.type === 'branch.imageAll') {
      var heroAll = st.heroSettings || {};
      var nextAll = JSON.parse(JSON.stringify(heroAll));
      nextAll.pages = nextAll.pages || {};
      nextAll.pages.branches = nextAll.pages.branches || {};
      var itemsAll = (nextAll.pages.branches.items || []).slice();
      return api.uploadMenuImage(op.file).then(function (upAll) {
        itemsAll = itemsAll.map(function (b) { return Object.assign({}, b, { image: upAll.url }); });
        nextAll.pages.branches.items = itemsAll;
        return api.saveHeroSettings(nextAll);
      }).then(function () { return 'صورة كل الفروع اتغيرت. الصور القديمة لسه موجودة على كلاوديناري.'; });
    }

    if (op.type === 'branch.image') {
      var heroNow2 = st.heroSettings || {};
      var nextHero2 = JSON.parse(JSON.stringify(heroNow2));
      nextHero2.pages = nextHero2.pages || {};
      nextHero2.pages.branches = nextHero2.pages.branches || {};
      var items2 = (nextHero2.pages.branches.items || []).slice();
      if (op.index < 0 || op.index >= items2.length) return Promise.reject(new Error('الفرع مش موجود في البيانات'));
      return api.uploadMenuImage(op.file).then(function (up) {
        items2[op.index] = Object.assign({}, items2[op.index], { image: up.url });
        nextHero2.pages.branches.items = items2;
        return api.saveHeroSettings(nextHero2);
      }).then(function () { return 'صورة الفرع اتغيرت. الصورة القديمة لسه موجودة على كلاوديناري.'; });
    }

    if (op.type === 'hero.image') {
      return api.uploadMenuImage(op.file).then(function (up) {
        var current = st.heroSettings || {};
        var next = {};
        Object.keys(current).forEach(function (k) { next[k] = current[k]; });
        next.imageUrl = up.url;
        next.imagePublicId = up.publicId || '';
        return api.saveHeroSettings(next);
      }).then(function () { return 'صورة الهيرو اتغيرت. باقي الإعدادات زي ما هي.'; });
    }

    return Promise.reject(new Error('أمر غير معروف'));
  }

  /* ── الواجهة ───────────────────────────────────────────────── */
  var els = {}, opened = false, pendingFile = null, pendingAsk = null;

  function build() {
    if (document.getElementById('anwarAdminBotBtn')) return;
    var host = document.getElementById('adminOverlay') || document.body;

    var btn = document.createElement('button');
    btn.id = 'anwarAdminBotBtn';
    btn.type = 'button';
    btn.className = 'anwar-abot-btn';
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="7" width="16" height="12" rx="3"/><path d="M9 7V5h6v2M9 12h6M9 15h3"/></svg><span>بوت الأدمن</span>';

    var panel = document.createElement('div');
    panel.id = 'anwarAdminBotPanel';
    panel.className = 'anwar-abot-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'بوت الأدمن');
    panel.innerHTML =
      '<div class="anwar-abot-head">' +
        '<strong>بوت الأدمن</strong>' +
        '<span class="anwar-abot-hint">مش بيحفظ غير بعد تأكيدك</span>' +
        '<button type="button" class="anwar-abot-close" aria-label="اقفل">×</button>' +
      '</div>' +
      '<div class="anwar-abot-usage"><span class="abot-usage-dot"></span><span class="abot-usage-txt">—</span><span class="abot-usage-bar"><i></i></span></div>' +
      '<div class="anwar-abot-log" role="log" aria-live="polite"></div>' +
      '<div class="anwar-abot-attach" hidden><span class="anwar-abot-file"></span><button type="button" class="anwar-abot-rm" aria-label="شيل الصورة">×</button></div>' +
      '<form class="anwar-abot-form">' +
        '<button type="button" class="anwar-abot-img" aria-label="ارفع صورة">' +
          '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="m4 17 5-5 4 4 3-3 4 4"/></svg>' +
        '</button>' +
        '<input class="anwar-abot-fileinput" type="file" accept="image/*" hidden />' +
        '<input class="anwar-abot-input" type="text" autocomplete="off" placeholder="اكتب أمر… مثال: غيّر سعر البقلاوة لـ 45" aria-label="أمر" />' +
        '<button type="submit" class="anwar-abot-send" aria-label="إرسال">إرسال</button>' +
      '</form>';

    host.appendChild(btn);
    host.appendChild(panel);
    els.btn = btn; els.panel = panel;
    els.log = panel.querySelector('.anwar-abot-log');
    els.usageTxt = panel.querySelector('.abot-usage-txt');
    els.usageBar = panel.querySelector('.abot-usage-bar');
    els.usageFill = panel.querySelector('.abot-usage-bar i');
    els.usageBox = panel.querySelector('.anwar-abot-usage');
    els.form = panel.querySelector('.anwar-abot-form');
    els.input = panel.querySelector('.anwar-abot-input');
    els.fileInput = panel.querySelector('.anwar-abot-fileinput');
    els.attach = panel.querySelector('.anwar-abot-attach');
    els.attachName = panel.querySelector('.anwar-abot-file');

    btn.addEventListener('click', toggle);
    panel.querySelector('.anwar-abot-close').addEventListener('click', close);
    panel.querySelector('.anwar-abot-img').addEventListener('click', function () { els.fileInput.click(); });
    els.fileInput.addEventListener('change', function () {
      pendingFile = (els.fileInput.files || [])[0] || null;
      if (pendingFile) { els.attachName.textContent = pendingFile.name; els.attach.hidden = false; }
      else { els.attach.hidden = true; }
    });
    panel.querySelector('.anwar-abot-rm').addEventListener('click', function () {
      pendingFile = null; els.fileInput.value = ''; els.attach.hidden = true;
    });
    els.form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = els.input.value.trim();
      if (!v && !pendingFile) return;
      els.input.value = '';
      handle(v);
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && opened) close(); });
  }

  function msg(text, cls) {
    var d = document.createElement('div');
    d.className = 'anwar-abot-msg ' + (cls || 'bot');
    String(text).split('\n').forEach(function (line, i) {
      if (i) d.appendChild(document.createElement('br'));
      d.appendChild(document.createTextNode(line));
    });
    els.log.appendChild(d);
    els.log.scrollTop = els.log.scrollHeight;
    return d;
  }

  function userMsg(text) { msg(text, 'user'); }

  function confirmCard(plan) {
    var card = document.createElement('div');
    card.className = 'anwar-abot-card';
    var h = document.createElement('div');
    h.className = 'anwar-abot-card-title';
    h.textContent = plan.title;
    card.appendChild(h);
    (plan.lines || []).forEach(function (l) {
      var p = document.createElement('div');
      p.className = 'anwar-abot-card-line';
      p.textContent = l;
      card.appendChild(p);
    });
    var row = document.createElement('div');
    row.className = 'anwar-abot-card-actions';
    var ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'anwar-abot-ok';
    ok.textContent = DRY ? 'تجربة بدون حفظ' : 'تأكيد الحفظ';
    var no = document.createElement('button');
    no.type = 'button';
    no.className = 'anwar-abot-no';
    no.textContent = 'إلغاء';
    row.appendChild(ok); row.appendChild(no);
    card.appendChild(row);
    els.log.appendChild(card);
    els.log.scrollTop = els.log.scrollHeight;

    no.addEventListener('click', function () {
      card.classList.add('is-done');
      row.remove();
      /* الإلغاء بينضّف الصورة المرفوعة كمان: قبل كده كانت بتفضل معلّقة
         فالصورة كانت بتتحسب جزء من الأمر اللي بعده. */
      pendingFile = null;
      try { els.fileInput.value = ''; els.attach.hidden = true; } catch (e) {}
      msg('اتلغى. مفيش أي حاجة اتغيرت.', 'note');
    });
    ok.addEventListener('click', function () {
      ok.disabled = true; no.disabled = true;
      ok.textContent = 'بيحفظ…';
      appModule().then(function (api) {
        return apply(plan.op, api, api.liveState || {}).then(function (res) {
          /* بعد أي كتابة ناجحة الحالة المحفوظة تتحدّث فورًا، عشان سؤال
             «كام صنف» بعد الحفظ على طول يدّي الرقم الصح من غير reload. */
          var fin = function () { return res; };
          try {
            if (typeof api.fetchMenuData === 'function') return api.fetchMenuData().then(fin, fin);
            if (typeof api.reloadSettings === 'function') return Promise.resolve(api.reloadSettings()).then(fin, fin);
          } catch (e) {}
          return res;
        });
      }).then(function (done) {
        card.classList.add('is-done');
        row.remove();
        msg(done || 'تم.', 'ok');
      }).catch(function (err) {
        ok.disabled = false; no.disabled = false;
        ok.textContent = 'حاول تاني';
        var reason = (err && (err.message || err.code)) || String(err);
        msg('ماحفظش: ' + reason, 'err');
      });
    });
  }

  function goTo(t) {
    try {
      var nav = t.view && document.querySelector('#adminOverlay .nav-item[data-view="' + t.view + '"]');
      if (nav) nav.click();
      if (t.card) {
        setTimeout(function () {
          var cards = [].slice.call(document.querySelectorAll('#adminOverlay .settings-card'));
          var c = cards.filter(function (x) { return (x.textContent || '').indexOf(t.card) !== -1; })[0];
          if (c) c.click();
        }, 800);
      }
      close();
    } catch (e) { log(e); }
  }

  function answerCard(t, also) {
    var card = document.createElement('div');
    card.className = 'anwar-abot-card anwar-abot-answer';
    var h = document.createElement('div');
    h.className = 'anwar-abot-card-title';
    h.textContent = t.title;
    card.appendChild(h);
    [['📍 فين', t.where], ['⚙️ بيعمل إيه', t.what], ['🌐 على الموقع', t.site]].forEach(function (r) {
      if (!r[1]) return;
      var p = document.createElement('div');
      p.className = 'anwar-abot-card-line';
      var b = document.createElement('b');
      b.textContent = r[0] + ': ';
      p.appendChild(b);
      p.appendChild(document.createTextNode(r[1]));
      card.appendChild(p);
    });
    if (t.view) {
      var row = document.createElement('div');
      row.className = 'anwar-abot-card-actions';
      var go = document.createElement('button');
      go.type = 'button';
      go.className = 'anwar-abot-ok';
      go.textContent = 'افتح الشاشة';
      row.appendChild(go);
      card.appendChild(row);
      go.addEventListener('click', function () { go.disabled = true; go.textContent = 'اتفتحت'; goTo(t); });
    }
    if (also && also.length) {
      var chips = document.createElement('div');
      chips.className = 'anwar-abot-card-actions anwar-abot-chips';
      also.forEach(function (o) {
        var c = document.createElement('button');
        c.type = 'button';
        c.className = 'anwar-abot-chip';
        c.textContent = 'قصدك: ' + o.title;
        c.addEventListener('click', function () { answerCard(o, []); });
        chips.appendChild(c);
      });
      card.appendChild(chips);
    }
    els.log.appendChild(card);
    els.log.scrollTop = els.log.scrollHeight;
  }

  /* ── حدود الاستخدام (الطبقة المجانية) ─────────────────────── */
  function refreshUsage() {
    try {
      var u = usageState();
      if (!els.usageTxt) return;
      els.usageTxt.textContent = 'اليوم ' + u.day + '/' + u.limits.rpd + ' · الدقيقة ' + u.minute + '/' + u.limits.rpm;
      els.usageFill.style.width = Math.max(u.dayPct, 2) + '%';
      var near = u.dayPct >= 80 || u.minPct >= 80;
      var full = u.dayLeft <= 0 || u.minLeft <= 0;
      els.usageBox.className = 'anwar-abot-usage' + (full ? ' is-full' : near ? ' is-near' : '');
      els.usageBox.title = 'أسئلة جيميني على الطبقة المجانية — الموديل ' + u.limits.model +
        '\nالحد: ' + u.limits.rpm + ' سؤال/دقيقة و' + u.limits.rpd + ' سؤال/يوم و' +
        (u.limits.tpm / 1000) + ' ألف توكن/دقيقة' +
        '\nالاستخدام النهاردة من المتصفح ده: ' + u.day + ' سؤال، ' + u.tokens + ' توكن' +
        '\nالحد اليومي بيتجدد بعد ' + resetIn();
    } catch (e) { log(e); }
  }

  var lastSt = {};

  function aiContext(q, st) {
    var hits = findTopics(norm(q)).slice(0, 5);
    var titles = KB.map(function (t) { return '• ' + t.title + ' — ' + t.where; }).join('\n');
    var body = hits.map(function (t) {
      return '• ' + t.title + '\n  فين: ' + t.where + '\n  بيعمل إيه: ' + t.what + (t.site ? '\n  على الموقع: ' + t.site : '');
    }).join('\n');
    var facts = '';
    try { facts = siteFactsText(buildKB(st || lastSt), 'ar'); } catch (e) {}
    return 'بيانات الموقع الحالية:\n' + facts +
      '\n\nكل إعدادات اللوحة:\n' + titles +
      '\n\nأقرب إعدادات للسؤال ده:\n' + (body || '(مفيش تطابق قوي — استخدم قائمة الإعدادات كلها)');
  }

  function askAI(q) {
    var box = document.createElement('div');
    box.className = 'anwar-abot-card anwar-abot-answer anwar-abot-ai';
    var head = document.createElement('div');
    head.className = 'anwar-abot-card-title';
    head.textContent = '🤖 جيميني يفكر…';
    box.appendChild(head);
    els.log.appendChild(box);
    els.log.scrollTop = els.log.scrollHeight;

    var sys = 'أنت مساعد لوحة تحكم مخبز «أنوار لبنان» (الموقع ولوحة الإدارة). ' +
      'أجب بالعربية الفصحى في ثلاثة أسطر كحد أقصى، وأخبره أين يذهب بالضبط في اللوحة. ' +
      'استخدم فقط أسماء الشاشات والخانات الواردة في القائمة أدناه، ولا تخترع أسماء. ' +
      'لو السؤال عن بيانات الموقع (فرع، سعر، صنف، مناسبات) استخدم «بيانات الموقع الحالية» الموجودة في السياق، ومتقولش رقم أو معلومة مش موجودة فيها. ' +
      'إذا لم يكن السؤال عن اللوحة أو الموقع أو المخبز، فقل إنك لست متأكدًا ولا تقترح شيئًا.';

    var aiTO = new Promise(function (res) { setTimeout(function () { res({ ok: false, error: 'timeout', detail: 'no answer in 14s' }); }, 14000); });
    Promise.race([askGemini({ question: q, contextText: aiContext(q, lastSt), systemText: sys, history: history.slice(-6) }), aiTO]).then(function (r) {
      refreshUsage();
      if (r.ok && r.text) {
        pushHistory('user', q); pushHistory('model', r.text);
        head.textContent = '🤖 جيميني';
        var p = document.createElement('div');
        p.className = 'anwar-abot-card-line';
        p.textContent = r.text;
        box.appendChild(p);
        var t = findTopics(norm(q))[0];
        if (t && t.view) {
          var row = document.createElement('div');
          row.className = 'anwar-abot-card-actions';
          var go = document.createElement('button');
          go.type = 'button';
          go.className = 'anwar-abot-ok';
          go.textContent = 'افتح: ' + t.title;
          row.appendChild(go);
          box.appendChild(row);
          go.addEventListener('click', function () { go.disabled = true; goTo(t); });
        }
        els.log.scrollTop = els.log.scrollHeight;
        return;
      }
      box.remove();
      if (r.limited === 'day') {
        msg('خلص حد النهاردة: ' + LIMITS.rpd + ' سؤال في اليوم على الطبقة المجانية. بيتجدد بعد ' + resetIn() + '. أوامر التعديل زي ما هي شغالة عادي، وأي سؤال عن شاشة اكتب اسم الإعداد نفسه (مثال: «الهيرو»).', 'note');
        return;
      }
      if (r.limited === 'minute') {
        msg('على السريع كده: الحد ' + LIMITS.rpm + ' سؤال في الدقيقة. استنى نص دقيقة وجرّب تاني.', 'note');
        return;
      }
      if (r.limited === 'quota') {
        msg('جوجل قالت إن الحد اتعدّى دلوقتي. بيتجدد لوحده بعد شوية — أوامر التعديل شغالة في الوقت ده.', 'note');
        return;
      }
      if (r.error === 'appcheck') {
        msg('المتصفح مانع سكربت التحقق من Google (reCAPTCHA)، فمش قادر أوصل للموديل. اسمح للسكربتات من recaptcha.google.com وجرّب تاني — وأوامر التعديل المباشرة شغالة من غيره.', 'err');
        return;
      }
      msg('جيميني مش راضي يرد دلوقتي. أوامر التعديل شغالة عادي، ولو السؤال عن شاشة معينة اكتب اسم الإعداد (مثال: «صورة الهيرو»).', 'note');
    }).catch(function (e) {
      box.remove();
      log(e);
      msg('مش قادر أوصل لجيميني دلوقتي. أوامر التعديل شغالة عادي.', 'err');
    });
  }

  /* ── المخطّط: كلام حر → أمر منظم (JSON) → كارت تأكيد ───────── */
  function catNameOf(st, id) {
    var c = (st.categories || []).filter(function (x) { return x.id === id; })[0];
    return c ? (c.name || '') : '';
  }

  function planContext(st) {
    var prods = allProducts(st);
    var cats = (st.categories || []).filter(function (c) { return c && c.displayType !== 'offers'; });
    var brs = ((((st.heroSettings || {}).pages) || {}).branches || {}).items || [];
    var L = [];
    L.push('الأقسام: ' + cats.map(function (c) { return c.name; }).join(' | '));
    L.push('الفروع: ' + brs.map(function (b, i) {
      var al = branchAliasesOf(b);
      return (i + 1) + ') ' + b.name + (b.area ? ' [' + b.area + ']' : '') + (b.phone ? ' — ' + b.phone : '') + (al ? ' (يُقال أيضًا: ' + al + ')' : '');
    }).join(' | '));
    L.push('الأصناف (اسم — سعر) — أي اسم قريب منها يعتبر نفس الصنف:');
    prods.forEach(function (p) {
      var pr = (p.price !== null && p.price !== undefined && p.price !== '') ? p.price
        : (Array.isArray(p.sizePrices) && p.sizePrices[0] ? p.sizePrices[0].price : '');
      L.push('• ' + p.name + ' — ' + (pr === '' ? '—' : pr));
    });
    return L.join('\n');
  }

  function planSystem() {
    return [
      'أنت مخطّط أوامر بوت لوحة تحكم مخبز «أنوار لبنان».',
      'حوّل كلام الأدمن إلى أمر واحد فقط. ترجّع JSON فقط بدون أي كلام خارجه:',
      '{"action":"...","product":"","category":"","branch":"","field":"","value":"","price":"","description":"","reply":"","confidence":0}',
      '',
      'الأوامر المسموحة:',
      '- product.price {product, price}',
      '- product.name {product, value}',
      '- product.description {product, description}',
      '- product.hide {product} / product.show {product}',
      '- product.create {product, price, category, description}',
      '- product.delete {product}',
      '- category.create {category}',
      '- category.delete {category}',
      '- branch.update {branch, field: name|phone|address|hours|mapUrl, value}',
      '- branch.image {branch}',
      '- hero.image {}',
      '- backup {}',
      '- answer {reply}  (سؤال معلوماتي: استخدم بيانات الموقع والقائمة في السياق)',
      '- ask {reply}     (الأمر ناقص معلومة: اكتب سؤالًا واحدًا محددًا)',
      '- unknown {reply}',
      '',
      'قواعد صارمة:',
      '1. اسم الصنف أو القسم أو الفرع لازم يكون موجودًا حرفيًا في القائمة في السياق. لو مش موجود استخدم action="ask" واسأل عن الاسم الصحيح.',
      '2. لو الأمر ناقص قيمة أساسية (سعر جديد، اسم جديد، وصف) استخدم action="ask".',
      '3. ما تخترعش أسعارًا أو أسماء أصناف أو فروع.',
      '4. reply دايمًا جملة عربية قصيرة توضح اللي فهمته.',
      '5. لو الكلام سؤال عن اللوحة أو الموقع مش أمر تعديل، استخدم action="answer" واكتب الرد في reply.',
      '6. confidence من 0 إلى 1.',
      '7. لو الرسالة الحالية قصيرة أو إشارة — زي «خليها 55» أو «نفس الصنف بس 60» أو «لأ مش ده، قصدي …» — استخدم آخر أمر في المحادثة كمرجع، وطبّق الطلب على الصنف أو الفرع أو الخانة المذكورة فيه.',
      '8. أي رسالة تعديل — حتى لو قصيرة أو تصحيح — لازم ترجّع action من أوامر التعديل. ممنوع ترجّع action="answer" وتقول للأدمن يروح يعملها بنفسه؛ ده بيضيّع الأمر.',
      '9. الفرع ممكن يتقال باسمه أو بمنطقته أو بأي اسم بديل مكتوب جنبه بين قوسين (يُقال أيضًا). «الرئيسي» و«رئيسي» و«دبا» كلهم الفرع الرئيسي — استخدم الفرع اللي اسمه أو منطقه في القائمة.',
      '10. اسم الصنف ممكن يتقال ناقص أو بزيادة أداة تعريف أو بترتيب مختلف («البقلاوة» = «بقلاوة»، «فطير» = «فطيرة»). طابقه بأقرب صنف في القائمة بدل ما تسأل عن الإملاء. لو في أكتر من صنف قريبين فعلاً، استخدم action="ask" واذكر الاسمين.',
      '11. تغيير اسم فرع لازم يكون بقيمة مختلفة عن الاسم الحالي. لو المستخدم بيأكد على فرع مش بيغيّر اسمه، استخدم action="ask" واطلب الاسم الجديد.',
      'أمثلة على الرسائل القصيرة بعد أمر:',
      '- بعد «تغيير سعر: فطير سادة» ثم «خليها 55» → {"action":"product.price","product":"فطير سادة","price":"55","reply":"تعديل سعر فطير سادة إلى 55"}',
      '- بعد أمر سعر ثم «لأ مش ده، قصدي بقلاوة بالفستق» → {"action":"product.price","product":"بقلاوة بالفستق","price":"","reply":"الصنف الصح: بقلاوة بالفستق"}',
      '- بعد أمر فرع ثم «وخلي العنوان كذا» → {"action":"branch.update","branch":"<نفس الفرع>","field":"address","value":"كذا"}',
      'استخدم action="answer" فقط لو الرسالة سؤال فعلي عن اللوحة أو الموقع، مش أمر تعديل.'
    ].join('\n');
  }

  /* مطابقة الصنف: الاسم الكامل المذكور جوّه الأمر بيفوز على أقرب اسم،
     وبعد كده أطول اسم متضمَّن. «كنافة بالقشطة» لازم تفضل «كنافة بالقشطة»
     مش «كنافة» لمجرد إنها أقصر. */
  function resolveProduct(st, name) {
    var prods = allProducts(st);
    var nq = norm(name);
    var best = null, bestLen = -1;
    prods.forEach(function (p) {
      var np = norm(p.name);
      if (np && nq.indexOf(np) !== -1 && np.length > bestLen) { best = p; bestLen = np.length; }
    });
    return best || closest(prods, name, function (p) { return p.name; });
  }
  /* اسم للمقارنة: من غير «ال» في أول كل كلمة، ومن غير مسافات زيادة. */
  function normName(s) {
    return norm(s).replace(/\s+/g, ' ').trim().split(' ').map(function (w) {
      return w.replace(/^ال/, '').replace(/^لل/, '');
    }).join(' ');
  }
  /* مطابقة أسماء الأصناف: ممنوع نرجّع صنف الاسم اللي قاله الأدمن مش موجود فيه
     فعلًا. بنرجّع hit لما تكون المطابقة واضحة، وغير كده بنرجّع أقرب ٦ للاختيار. */
  function productPick(st, name) {
    var prods = allProducts(st);
    var nq = normName(name);
    if (!nq) return { hit: null, cands: [], pool: 'none' };
    var exact = [], sub = [], fuzzy = [];
    prods.forEach(function (p) {
      var np = normName(p.name || '');
      if (!np) return;
      if (np === nq) { exact.push({ p: p, s: 100 }); return; }
      if (nq.length >= 3 && np.indexOf(nq) !== -1) { sub.push({ p: p, s: 60 + Math.min(20, nq.length) }); return; }
      var nw = np.split(' '), qw = nq.split(' '), hit = 0, miss = 0, ex = 0;
      qw.forEach(function (w) {
        if (w.length < 2) return;
        if (nw.indexOf(w) !== -1) { hit += 3; ex++; }
        else if (nw.some(function (x) { return x.length > 2 && (x.indexOf(w) === 0 || w.indexOf(x) === 0); })) hit += 2;
        else if (nw.some(function (x) { return lev(x, w) <= (w.length >= 6 ? 2 : 1); })) hit += 1;
        else miss++;
      });
      /* fuzzy بس لو كلمة من اللي قالها الأدمن موجودة حرفيًا في اسم الصنف —
         عشان «مكرونة» ما تجيبش «بقلاوة مبرومة» كأنها أقرب حاجة. */
      if (hit && !miss && ex) fuzzy.push({ p: p, s: 30 + hit * 6 });
    });
    var by = function (a, b) { return b.s - a.s; };
    exact.sort(by); fuzzy.sort(by);
    /* المطابقة الجزئية: الأقرب هو اللي اسمه يبدأ بالكلمة وبعده الأقصر اسمًا. */
    sub.sort(function (a, b) {
      var an = normName(a.p.name), bn = normName(b.p.name);
      var as = an.indexOf(nq) === 0 ? 1 : 0, bs = bn.indexOf(nq) === 0 ? 1 : 0;
      if (as !== bs) return bs - as;
      return an.length - bn.length;
    });
    var pool = exact.length ? exact : (sub.length ? sub : fuzzy);
    var kind = exact.length ? 'exact' : (sub.length ? 'sub' : (fuzzy.length ? 'fuzzy' : 'none'));
    var pick = null;
    if (kind === 'exact' || (kind === 'sub' && pool.length === 1)) pick = pool[0].p;
    else if (kind === 'fuzzy' && pool.length && pool[0].s >= 42 && (!pool[1] || pool[0].s - pool[1].s >= 6)) pick = pool[0].p;
    var cands = pool.slice(0, 6).map(function (x) { return x.p; });
    var sugg = [];
    if (!cands.length) {
      var loose = [];
      prods.forEach(function (p2) {
        var np2 = normName(p2.name || '');
        if (!np2) return;
        var nw2 = np2.split(' '), qw2 = nq.split(' '), h = 0;
        qw2.forEach(function (w) {
          if (w.length < 2) return;
          if (w.length >= 3 && nw2.some(function (x) { return x.length > 2 && (x.indexOf(w) === 0 || w.indexOf(x) === 0); })) h += 2;
        });
        if (h) loose.push({ p: p2, s: h });
      });
      loose.sort(by);
      sugg = loose.slice(0, 3).map(function (x) { return x.p; });
    }
    return { hit: pick, cands: cands, sugg: sugg, pool: kind };
  }
  /* سؤال مرقّم بقائمة قصيرة، والإجابة بالرقم بترجّع الكارت الصح. */
  var pendingPick = null;
  function askPick(pick, make, lead) {
    if (pick.cands.length) {
      pendingPick = { list: pick.cands, make: make };
      var lines = pick.cands.map(function (p, i) { return (i + 1) + ') ' + p.name; });
      return { kind: 'ask', text: lead + '\n' + lines.join('\n') + '\nاكتب الرقم، أو اكتب الاسم كامل زي ما هو في المنيو.' };
    }
    pendingPick = null;
    if (pick.sugg && pick.sugg.length) {
      return { kind: 'ask', text: lead + '\nأقرب حاجة في القائمة: ' + pick.sugg.map(function (p) { return p.name; }).join('، ') + '.' };
    }
    return { kind: 'ask', text: lead };
  }
  function resolveCategory(st, name) {
    return closest((st.categories || []).filter(function (c) { return c && c.displayType !== 'offers'; }), name, function (c) { return c.name; });
  }
  function resolveBranch(st, name) {
    var items = ((((st.heroSettings || {}).pages) || {}).branches || {}).items || [];
    var hit = closest(items, name, function (b) { return b.name; });
    if (!hit) return null;
    var idx = items.indexOf(hit);
    return { index: idx, item: hit };
  }

  function opFromPlan(plan, st) {
    var a = String(plan.action || '').trim();
    var prods = allProducts(st);

    if (a === 'answer' || a === 'ask' || a === 'unknown') {
      return { say: plan.reply || 'مش فاهم الأمر. جرّب صيغة أوضح.' };
    }
    if (a === 'backup') return { title: 'نسخة احتياطية', lines: ['هينزل ملف JSON فيه الأقسام والمنتجات والعروض والإعدادات.'], op: { type: 'backup' } };
    if (a === 'hero.image') {
      if (!pendingFile) return { say: 'ارفع الصورة الأول (زرار الصورة جنب الكتابة) وبعدها اكتب الأمر تاني.' };
      return { title: 'تغيير صورة الهيرو', lines: ['الصورة: ' + pendingFile.name], op: { type: 'hero.image', file: pendingFile } };
    }

    if (a === 'product.create') {
      var c = resolveCategory(st, plan.category);
      if (!plan.product) return { say: 'اسم الصنف الجديد إيه؟' };
      if (!c) return { say: 'القسم مش واضح. الأقسام المتاحة: ' + (st.categories || []).filter(function (x) { return x.displayType !== 'offers'; }).map(function (x) { return x.name; }).join('، ') + '. الصنف يتحط في أنهي قسم؟' };
      var priceVal = plan.price === '' || plan.price === undefined ? null : String(plan.price).replace(/[^0-9.]/g, '');
      return {
        title: 'إضافة صنف: ' + plan.product,
        lines: ['القسم: ' + c.name, 'السعر: ' + (priceVal ? priceVal + ' ' + CURRENCY : 'غير مسجل'), 'الوصف: ' + (plan.description || '—'), 'الصنف هيظهر على الموقع بعد الحفظ.'],
        op: { type: 'product.create', data: { name: plan.product, nameEn: '', price: priceVal, categoryId: c.id, sectionId: '', description: plan.description || '', visible: true, displayOrder: 9999, sizes: [], sizePrices: [], detailsAr: [], detailsEn: [], flavors: [], manaeshTypes: [] } }
      };
    }

    if (a === 'product.delete') {
      var pdPick = productPick(st, plan.product);
      if (!pdPick.hit || normName(pdPick.hit.name) !== normName(plan.product)) {
        return { say: 'مش هحذف من غير اسم كامل مطابق. ' + (pdPick.cands.length ? 'أقرب حاجة: ' + pdPick.cands.map(function (p, i) { return (i + 1) + ') ' + p.name; }).join(' — ') : 'مفيش صنف بالاسم ده.') };
      }
      var pd = pdPick.hit;
      if (!pd) return { say: 'مش لاقي الصنف ده. اكتب اسمه زي ما هو في المنيو.' };
      return {
        title: 'حذف صنف نهائيًا: ' + pd.name,
        lines: ['القسم: ' + catNameOf(st, pd.categoryId), 'ده حذف من فاير، مش إخفاء — مفيش رجوع بعد الحفظ إلا من نسخة احتياطية.', 'لو عايز تخفيه بس، اكتب «خفي ' + pd.name + '».'],
        op: { type: 'product.delete', id: pd.id, name: pd.name }
      };
    }

    if (a === 'category.create') {
      if (!plan.category) return { say: 'اسم القسم الجديد إيه؟' };
      return {
        title: 'إضافة قسم: ' + plan.category,
        lines: ['القسم هيظهر في المنيو فاضي لحد ما تضيف له أصناف.'],
        op: { type: 'category.create', data: { name: plan.category, visible: true, displayType: 'category', displayOrder: 9999, sections: [], imageUrl: '', bannerImageUrl: '', menuImageUrl: '' } }
      };
    }

    if (a === 'category.delete') {
      var cd = resolveCategory(st, plan.category);
      if (!cd) return { say: 'مش لاقي القسم ده. اكتب اسمه زي ما هو في اللوحة.' };
      var n = prods.filter(function (p) { return p.categoryId === cd.id; }).length;
      return {
        title: 'حذف قسم: ' + cd.name,
        lines: ['فيه ' + n + ' صنف في القسم ده.', 'حذف القسم مش بيحذف الأصناف، بس بيسيبها من غير قسم ومش هتظهر في المنيو.', 'مفيش رجوع بعد الحفظ إلا من نسخة احتياطية.'],
        op: { type: 'category.delete', id: cd.id, name: cd.name }
      };
    }

    if (a === 'branch.update' || a === 'branch.image') {
      var br = resolveBranch(st, plan.branch);
      var brItems = ((((st.heroSettings || {}).pages) || {}).branches || {}).items || [];
      if (!br) return { say: 'مش لاقي الفرع ده. الفروع: ' + brItems.map(function (b) { return b.name; }).join('، ') };
      if (a === 'branch.image') {
        if (!pendingFile) return { say: 'ارفع صورة الفرع الأول (زرار الصورة جنب الكتابة) وبعدها اكتب الأمر تاني.' };
        return { title: 'تغيير صورة ' + br.item.name, lines: ['الصورة: ' + pendingFile.name, 'الصورة القديمة هتفضل محفوظة على كلاوديناري.'], op: { type: 'branch.image', index: br.index, file: pendingFile } };
      }
      var field = String(plan.field || '').trim();
      var allowed = { name: 1, phone: 1, address: 1, hours: 1, mapUrl: 1 };
      if (!allowed[field]) return { say: 'أغيّر إيه في ' + br.item.name + '؟ (الاسم، التليفون، العنوان، المواعيد، أو رابط الخريطة)' };
      if (plan.value === undefined || plan.value === '') return { say: 'القيمة الجديدة إيه؟' };
      var newVal = String(plan.value).trim();
      /* حاجز أمان: تغيير الاسم لازم يكون اسم مختلف فعلاً. الأمر اللي مش
         بيغيّر حاجة بيتحوّل لسؤال، مش لحفظ بيكتب نفس القيمة. */
      if (field === 'name') {
        if (!norm(newVal)) return { say: 'الاسم الجديد إيه؟' };
        if (norm(newVal) === norm(br.item.name || '')) {
          /* لو في صورة مرفوعة، الطلب غالبًا صورة فرع اتحوّل بالغلط لتغيير اسم */
          if (pendingFile) {
            return { title: 'تغيير صورة ' + br.item.name, lines: ['الصورة: ' + pendingFile.name, 'الصورة القديمة هتفضل محفوظة على كلاوديناري.'], op: { type: 'branch.image', index: br.index, file: pendingFile } };
          }
          return { say: 'الاسم الحالي هو «' + br.item.name + '» — اكتب الاسم الجديد اللي عايزه.' };
        }
      }
      var curVal = br.item[field] === undefined || br.item[field] === null ? '' : String(br.item[field]);
      if (curVal && norm(newVal) === norm(curVal)) return { say: 'القيمة دي هي نفسها الموجودة في «' + br.item.name + '» — مفيش حاجة تتغيّر.' };
      var changes = {};
      changes[field] = newVal;
      return {
        title: 'تعديل ' + br.item.name,
        lines: ['الخانة: ' + field, 'القديم: ' + (br.item[field] || '—'), 'الجديد: ' + plan.value],
        op: { type: 'branch.update', index: br.index, changes: changes }
      };
    }

    /* أوامر معروفة في البارسر بس الموديل رجّعها كمان */
    if (a === 'product.price' || a === 'product.name' || a === 'product.description' || a === 'product.hide' || a === 'product.show') {
      var ppPick = productPick(st, plan.product);
      if (!ppPick.hit && ppPick.cands.length) return { say: 'فيه أكتر من صنف قريب من «' + plan.product + '»: ' + ppPick.cands.map(function (p, i) { return (i + 1) + ') ' + p.name; }).join(' — ') + '. اكتب الاسم كامل.' };
      if (!ppPick.hit) return { say: 'مفيش صنف بالاسم ده في القائمة. اكتب الاسم زي ما هو في المنيو.' };
      var pp = ppPick.hit;
      if (!pp) return { say: 'مش لاقي الصنف ده. اكتب اسمه زي ما هو في المنيو.' };
      if (a === 'product.price') {
        var np = String(plan.price || '').replace(/[^0-9.]/g, '');
        if (!np) return { say: 'السعر الجديد كام؟' };
        return { title: 'تغيير سعر: ' + pp.name, lines: ['السعر الحالي: ' + money(pp.price), 'السعر الجديد: ' + money(np)], op: { type: 'product.update', id: pp.id, name: pp.name, changes: { price: np } } };
      }
      if (a === 'product.name') {
        if (!plan.value) return { say: 'الاسم الجديد إيه؟' };
        return { title: 'تغيير اسم: ' + pp.name, lines: ['الاسم الحالي: ' + pp.name, 'الاسم الجديد: ' + plan.value], op: { type: 'product.update', id: pp.id, name: pp.name, changes: { name: String(plan.value) } } };
      }
      if (a === 'product.description') {
        if (!plan.description) return { say: 'الوصف الجديد إيه؟' };
        return { title: 'تغيير وصف: ' + pp.name, lines: ['الوصف الحالي: ' + (pp.description || '—'), 'الوصف الجديد: ' + plan.description], op: { type: 'product.update', id: pp.id, name: pp.name, changes: { description: String(plan.description), descriptionAr: String(plan.description) } } };
      }
      var vis = a === 'product.show';
      return { title: (vis ? 'إظهار ' : 'إخفاء ') + pp.name, lines: [pp.name, vis ? 'هيظهر على الموقع.' : 'هيختفي من الموقع والبيانات بتفضل محفوظة.'], op: { type: 'product.update', id: pp.id, name: pp.name, changes: { visible: vis } } };
    }

    return { say: plan.reply || 'مش فاهم الأمر. جرّب: «غيّر سعر البقلاوة لـ 45» أو «ضيف صنف جديد».' };
  }

  function planWithAI(text, hint) {
    var box = document.createElement('div');
    box.className = 'anwar-abot-card anwar-abot-answer anwar-abot-ai';
    var head = document.createElement('div');
    head.className = 'anwar-abot-card-title';
    head.textContent = '🤖 بيفهم الأمر…';
    box.appendChild(head);
    els.log.appendChild(box);
    els.log.scrollTop = els.log.scrollHeight;

    var q = text + (hint ? '\n(نوع الأمر المتوقع: ' + hint + ')' : '');
    /* السياق الطويل (قائمة الأصناف) بيتقسم لجزئين لو عدّى حد الرسالة الواحدة
       في البروكسي — عشان الموديل يشوف القائمة كلها، مش جزء منها. */
    var ctxAll = planContext(lastSt);
    var ctxA = ctxAll, ctxB = '';
    if (ctxAll.length > 8000) {
      var cut = ctxAll.lastIndexOf('\n', 8000);
      if (cut < 2000) cut = 8000;
      ctxA = ctxAll.slice(0, cut);
      ctxB = ctxAll.slice(cut).replace(/^\n+/, '');
    }
    var planTimeout = new Promise(function (res) { setTimeout(function () { res({ ok: false, error: 'timeout', detail: 'no answer in 14s' }); }, 14000); });
    Promise.race([askGemini({
      question: q,
      systemText: planSystem(),
      contextText: ctxA,
      extraText: ctxB,
      history: history.slice(-4),
      json: true,
      temperature: 0.1,
      maxTokens: 500
    }), planTimeout]).then(function (r) {
      refreshUsage();
      box.remove();
      if (!r.ok || !r.text) {
        if (r.limited === 'day') { msg('خلص حد النهاردة (' + LIMITS.rpd + ' سؤال). أوامر التعديل المباشرة زي «غيّر سعر …» شغالة من غير الموديل.', 'note'); return; }
        if (r.limited === 'minute') { msg('الحد ' + LIMITS.rpm + ' سؤال في الدقيقة. استنى نصف دقيقة وجرّب تاني.', 'note'); return; }
        /* الفشل هنا فشل وصول للموديل، مش سوء فهم للكلام — لازم يبان كده. */
        if (r && r.error === 'appcheck') {
          msg('المتصفح مانع سكربت التحقق من Google (reCAPTCHA)، فمش قادر أوصل للموديل.\nاسمح للسكربتات من recaptcha.google.com (أو اقفل حماية التتبع للموقع) وجرّب تاني.\nالأوامر المباشرة شغالة من غير الموديل: «غيّر سعر …» • «غيّر صورة الفرع الرئيسي» • «خفي …» • «ضيف صنف …».', 'err');
          return;
        }
        if (r && r.error === 'payload-too-big') {
          msg('الطلب أكبر من حد البروكسي (بيانات كتير في رسالة واحدة). جرّب تقصّر الكلام أو ابعت الأمر على مرتين — مفيش حاجة اتغيّرت.', 'err');
          return;
        }
        var why = (r && (r.detail || r.error)) ? String(r.detail || r.error).slice(0, 200) : 'رد فاضي من الموديل';
        try { console.warn('[admin-bot] planner failed:', why); } catch (e) {}
        msg('مش قادر أوصل للموديل دلوقتي (مش مشكلة في صيغة الأمر).\nالسبب: ' + why + '\nالأوامر المباشرة زي «غيّر سعر البقلاوة لـ 45» و«غيّر صورة الفرع الرئيسي» شغالة من غير الموديل.', 'err');
        return;
      }
      var plan = null;
      try { plan = JSON.parse(String(r.text).replace(/^```(json)?/i, '').replace(/```$/, '').trim()); } catch (e) { plan = null; }
      if (!plan || !plan.action) {
        msg('مش فاهم الأمر ده. جرّب صيغة مباشرة: «غيّر سعر البقلاوة لـ 45».', 'note');
        return;
      }
      pushHistory('user', text);
      pushHistory('model', JSON.stringify(plan));
      var act = String(plan.action || '').trim();
      if (act === 'answer' || act === 'unknown') { askAI(String(text || '').trim()); return; }
      var built = opFromPlan(plan, lastSt);
      /* حاجز: ممنوع إنشاء أو حذف صنف من غير فعل أمر واضح. «اعمل لي قهوة»
         كانت بتطلع كارت «إضافة صنف: قهوة» — ده مش أمر إضافة. */
      if (built && built.op) {
        var tN = norm(text);
        if (built.op.type === 'product.create' && !/(ضيف|اضيف|أضيف|ازود|زود|حط|سجل|اضف|أضف|add)/.test(tN)) {
          msg('مش هضيف صنف من غير أمر واضح. لو عايز تضيف: «ضيف صنف <الاسم> بسعر <رقم> في قسم <قسم>».', 'note');
          return;
        }
        if (built.op.type === 'product.delete' && !/(امسح|احذف|أحذف|شيل|الغي|ألغي|delete)/.test(tN)) {
          msg('مش هحذف صنف من غير أمر واضح. لو عايز تحذف: «امسح صنف <الاسم>».', 'note');
          return;
        }
      }
      /* لو في ملف مرفوع والكلام فيه كلمة «صورة»، أي قرار مش صورة بيتردّ
         للنية الحقيقية: الصورة تتغيّر. السؤال الوحيد المسموح هو «أنهي هدف؟». */
      if (pendingFile && /(صوره|صور|الصوره)/.test(norm(text))) {
        var localImg = null;
        try { localImg = parse(text, { st: lastSt, file: pendingFile }); } catch (e) { localImg = null; }
        var isImgOp = built && built.op && /\.image$/.test(String(built.op.type));
        if (!isImgOp) {
          if (localImg && localImg.kind === 'confirm' && localImg.op && /\.image$/.test(String(localImg.op.type))) {
            built = localImg;
          } else {
            msg((localImg && localImg.text) ? localImg.text : 'عايز أغيّر صورة إيه؟ فرع، صنف، ولا صورة الهيرو؟', 'note');
            return;
          }
        }
      }
      if (built.say) { msg(built.say, 'note'); return; }
      confirmCard(built);
    }).catch(function (e) {
      box.remove();
      log(e);
      msg('مش قادر أوصل للموديل دلوقتي (مش مشكلة في صيغة الأمر): ' + String((e && e.message) || e).slice(0, 160) + '\nالأوامر المباشرة زي «غيّر سعر البقلاوة لـ 45» شغالة من غير الموديل.', 'err');
    });
  }

  function handle(text) {
    if (text) userMsg(text);
    /* حارس: لو آخر حاجة في اللوج فضلت «بيفهم الأمر…» أو «جيميني يفكر…»
       عشرين ثانية، البوت بيرد بنفسه — مفيش دور بيخلص من غير رد. */
    setTimeout(function () {
      try {
        var kids = [].slice.call(els.log.children);
        var last = kids[kids.length - 1];
        var t = last ? (last.innerText || '') : '';
        if (!/بيفهم الأمر|جيميني يفكر|بيفكر/.test(t)) return;
        try { last.remove(); } catch (e) {}
        msg('الموديل اتأخر في الرد، ومش هسيبك مستني: جرّب صيغة مباشرة زي «غيّر سعر البقلاوة لـ 45» أو «خفي البقلاوة»، أو ابعت السؤال تاني بعد نص دقيقة. مفيش حاجة اتغيّرت.', 'err');
      } catch (e) {}
    }, 20000);
    if (pendingFile) msg('📎 ' + pendingFile.name, 'note');
    appModule().then(function (m) {
      var st = m.liveState || {};
      lastSt = st;
      if (!DRY && !st.isAdmin) {
        msg('البوت ده للأدمن بس. سجّل دخول من لوحة التحكم الأول.', 'err');
        return;
      }
      /* رد برقم على سؤال «أنهي واحد؟» بيختار من القائمة المرقّمة. */
      var dg = String(text || '').trim();
      if (/^\d{1,2}$/.test(dg) && pendingPick && pendingPick.list && pendingPick.list.length) {
        var idxP = parseInt(dg, 10) - 1;
        if (idxP >= 0 && idxP < pendingPick.list.length) {
          var chosen = pendingPick.list[idxP];
          var made = null;
          try { made = pendingPick.make(chosen); } catch (e) { made = null; }
          pendingPick = null;
          if (made) { confirmCard(made); return; }
        }
        msg('الرقم مش من القائمة. اكتب رقم من 1 لـ ' + pendingPick.list.length + '، أو الاسم كامل.', 'note');
        return;
      }
      var ctx = { st: st, file: pendingFile, pending: pendingAsk };
      var plan = parse(text, ctx);
      pendingAsk = (plan.kind === 'ask' && /فرع/.test(String(plan.text || ''))) ? 'branch' : null;
      if (plan.kind === 'confirm') {
        /* الأوامر اللي البارسر فهمها بتتسجل في الذاكرة كمان، عشان «خليها 55»
           أو «لأ، قصدي الصنف التاني» بعدها يلاقي سياقها. */
        pushHistory('user', String(text || ''));
        pushHistory('model', 'أمر جاهز للتأكيد: ' + (plan.title || '') + ' — ' + (plan.lines || []).join(' · '));
        if (/^(.+\.)?image(All)?$/.test(String(plan.op.type || '')) || plan.op.type === 'branch.imageAll') {
          pendingFile = null; els.fileInput.value = ''; els.attach.hidden = true;
        }
        confirmCard(plan);
        return;
      }
      if (plan.kind === 'answer') {
        pushHistory('user', String(text || ''));
        pushHistory('model', 'سؤال عن اللوحة: ' + (plan.topic && plan.topic.title || ''));
        answerCard(plan.topic, plan.also);
        return;
      }
      if (plan.kind === 'facts') {
        pushHistory('user', String(text || ''));
        pushHistory('model', 'سؤال عن الفروع والمواعيد');
        var kbNow = buildKB(st);
        var fl = ['الفروع (' + kbNow.branches.length + '):'];
        kbNow.branches.forEach(function (b) {
          fl.push('• ' + b.name + (b.area ? ' — ' + b.area : '') + (b.phone ? ' — تليفون ' + b.phone : '') + (b.address ? ' — ' + b.address : ''));
        });
        fl.push('مواعيد العمل: ' + kbNow.hours.hoursAr);
        msg(fl.join('\n'));
        return;
      }
      if (plan.kind === 'ai') { planWithAI(String(text || '').trim(), ''); return; }
      if (plan.kind === 'plan') { planWithAI(String(text || '').trim(), plan.hint); return; }
      if (plan.kind === 'needFile' || plan.kind === 'ask') { msg(plan.text, 'note'); return; }
      if (plan.kind === 'info') { msg(plan.text); return; }
      if (plan.kind === 'backup') {
        confirmCard({ title: 'نسخة احتياطية', lines: ['هينزل ملف JSON فيه الأقسام والمنتجات والعروض والإعدادات.'], op: { type: 'backup' } });
        return;
      }
      if (text && String(text).trim().length > 2) { askAI(String(text).trim()); return; }
      msg('أقدر أعمل كده:\n• غيّر سعر <صنف> لـ <رقم>\n• غيّر اسم <صنف> لـ <اسم جديد>\n• غيّر وصف <صنف> لـ <الوصف>\n• ضيف صنف <اسم> بسعر <رقم> في قسم <قسم>\n• امسح صنف <اسم>\n• ضيف قسم <اسم> / امسح قسم <اسم>\n• خفي/ظهر <صنف أو قسم>\n• بدّل صورة <صنف> أو صورة الفرع أو صورة الهيرو (مع رفع الصورة)\n• غيّر تليفون/عنوان/مواعيد/خريطة فرع <اسم الفرع>\n• اعمل نسخة احتياطية\n\nواسألني أي سؤال عن اللوحة أو بيانات الموقع: «فين أغيّر سعر صنف؟» • «ليه صنف بيطلع بـ —؟» • «الفروع إيه؟»\n\nوكل حاجة بتتوري قبل الحفظ وبتستنى تأكيدك.');
    }).catch(function (err) {
      log(err);
      msg('مش قادر أوصل لداتا الموقع: ' + ((err && err.message) || err), 'err');
    });
  }

  function toggle() { opened ? close() : open(); }
  function open() {
    refreshUsage();
    opened = true;
    els.panel.classList.add('is-open');
    els.btn.classList.add('is-open');
    if (!els.log.childElementCount) {
      msg('أهلاً. اكتب الأمر وأنا أوريك اللي هيتغير قبل ما أحفظ.', 'bot');
    }
    setTimeout(function () { try { els.input.focus({ preventScroll: true }); } catch (e) {} }, 120);
  }
  function close() {
    opened = false;
    els.panel.classList.remove('is-open');
    els.btn.classList.remove('is-open');
  }

  function start() {
    try { build(); } catch (e) { log('build failed', e); }
    /* بيظهر بس لما لوحة الأدمن تفتح */
    var overlay = document.getElementById('adminOverlay');
    if (overlay) {
      var sync = function () {
        /* بيظهر بس بعد تسجيل الدخول — مش على شاشة الدخول */
        var on = overlay.classList.contains('show') && !!document.querySelector('#adminOverlay #appRoot.show');
        els.btn.style.display = on ? '' : 'none';
        if (!on && opened) close();
      };
      new MutationObserver(sync).observe(overlay, { attributes: true, attributeFilter: ['class'] });
      var root = document.getElementById('appRoot');
      if (root) new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['class'] });
      sync();
    }

    /* الزرار واللوحة على يمين المحتوى. الشريط الجانبي في اللوحة نفسه على اليمين
       وعرضه بيتغير (مفتوح / مطوي / شريط علوي على الموبايل)، فبنقيس مكانه
       وبنحط الرقم في --abot-right اللي admin-layout.css بيستخدمه. */
    var placeBot = function () {
      var off = 18;
      var sb = document.querySelector('#adminOverlay .sidebar');
      if (sb) {
        var r = sb.getBoundingClientRect();
        var railOnRight = r.width > 40 && r.height > window.innerHeight * 0.5 && (window.innerWidth - r.right) < 12;
        if (railOnRight) off = Math.round(window.innerWidth - r.left + 18);
      }
      document.documentElement.style.setProperty('--abot-right', off + 'px');
    };
    placeBot();
    window.addEventListener('resize', placeBot);
    window.addEventListener('orientationchange', placeBot);
    var appRoot = document.getElementById('appRoot');
    if (appRoot) new MutationObserver(placeBot).observe(appRoot, { attributes: true, attributeFilter: ['class'] });
    var sidebarEl = document.querySelector('#adminOverlay .sidebar');
    if (sidebarEl && window.ResizeObserver) new ResizeObserver(placeBot).observe(sidebarEl);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  window.anwarAdminBot = { parse: parse, handle: handle, apply: apply, ask: function (q) { return findTopics(norm(q)); }, topics: KB };
})();
