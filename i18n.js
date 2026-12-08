/* أنوار لبنان — Arabic / English switch.
   Arabic stays the source of truth and the default. English is a curated
   translation keyed by the Arabic string, applied to the rendered page so
   nothing about the Arabic layout, type or copy changes when it is off. */
(function () {
  'use strict';

  var KEY = 'anwar.lang';
  var AR = /[\u0600-\u06FF]/;

  /* ── English copy ─────────────────────────────────────────────────────
     Keys are the exact Arabic strings as they appear on the page. Values
     are written as English, not as a word-for-word mirror of the Arabic. */
  var DICT = {
    /* shell, header, nav */
    'الرئيسية': 'Home',
    'المناسبات': 'Occasions',
    'تابعنا': 'Follow us',
    'الكتالوج': 'Catalogue',
    'الأقسام': 'Categories',
    'العروض': 'Offers',
    'الفروع': 'Branches',
    'فتح القائمة': 'Open menu',
    'إغلاق القائمة': 'Close menu',
    'إخفاء القائمة': 'Hide menu',
    'إظهار القائمة': 'Show menu',
    'إخفاء القائمة الجانبية': 'Hide sidebar',
    'التنقل الرئيسي': 'Main navigation',
    'الساعة': 'Clock',
    'الرجوع للأعلى': 'Back to top',
    'الصفحة الرئيسية — أنوار لبنان': 'Home — Anwar Lebanon',
    'منيو أنوار لبنان — شاشة الفرع': 'Anwar Lebanon Menu — Branch Screen',
    'الصفحة الرئيسية': 'Home',

    /* brand */
    'أنوار لبنان': 'Anwar Lebanon',
    'أنوار لبنان — مخبز وحلويات': 'Anwar Lebanon — Bakery & Sweets',
    'أنوار لبنان — Bakery & Sweets': 'Anwar Lebanon — Bakery & Sweets',
    'أنوار لبنان Bakery & Sweets': 'Anwar Lebanon Bakery & Sweets',
    'مخبز وحلويات': 'Bakery & Sweets',
    'مخبز وحلويات أنوار لبنان': 'Anwar Lebanon Bakery & Sweets',
    'مخبز وحلويات أنوار لبنان - Anwar Lebanon Bakery & Sweets': 'Anwar Lebanon Bakery & Sweets',
    'أنوار لبنان, مخبز, حلويات, مخبوزات, Bakery, Sweets': 'Anwar Lebanon, bakery, sweets, pastries, Bakery, Sweets',
    'أنوار لبنان للمخبوزات والحلويات والعروض.': 'Anwar Lebanon for bakery, sweets and offers.',

    /* splash + hero */
    'ابدأ': 'Start',
    'المس الشاشة وابدأ الفرجة على المنيو': 'Tap the screen to start browsing the menu',
    'الطعم الأصيل بنكهة لبنانية': 'The authentic taste, Lebanese style',
    'خبز طازج وكيك وحلويات شرقية وغربية، كل يوم من الفرن.': 'Fresh bread, cakes and sweets, Eastern and Western, baked every day.',

    /* search */
    'ابحث عن صنف': 'Search for an item',
    'ابحث في البيانات...': 'Search the data...',
    'البحث': 'Search',
    'مسح البحث': 'Clear search',
    'ما لقينا أي صنف بهذا الاسم': 'No item matches that name',
    'جرّب كلمة ثانية أو امسح البحث لعرض كل الأقسام': 'Try another word, or clear the search to see every category',
    'جرّب:': 'Try:',
    'اقفل': 'Close',
    '✕ إخفاء': '✕ Hide',
    'المزيد بالأسفل': 'More below',
    'في المزيد بالأسفل': 'more below',
    'كل الأقسام': 'All categories',
    'أصناف': 'items',
    'أصناف أخرى': 'Other items',
    'صنف': 'item',
    'صنف واحد': '1 item',
    'صنفين': '2 items',
    'أقرب حاجة كمان': 'Closest matches',
    '» بالظبط — دي أقرب حاجة': '» exactly. Here are the closest matches',
    'ملقيناش «': 'We could not find «',
    'القسم ده مش لاقيه في البيانات الحالية (id:': 'That category is not in the current data (id:',
    'غير معروف': 'Unknown',
    'حصل خطأ:': 'Something went wrong:',
    'خطأ في الصفحة:': 'Page error:',
    'خطأ في تحميل بيانات:': 'Could not load data:',
    ') — بحاول أحدّث البيانات...': '), refreshing the data...',

    /* sections */
    'أقسام أنوار لبنان': 'Anwar Lebanon categories',
    'تجدنا على': 'Find us on',
    'من مطبخنا': 'From our kitchen',
    'معرض الصور': 'Gallery',
    'صور أنوار لبنان': 'Anwar Lebanon photos',
    'لسه مفيش صور مضافة هنا.': 'No photos have been added here yet.',
    'صورة بس': 'Photo only',
    'الصورة التالية': 'Next photo',
    'الصورة السابقة': 'Previous photo',
    'عروضنا': 'Our offers',
    'عروض على أقسام مختارة': 'Offers on selected categories',
    'انتهى العرض': 'Offer ended',
    'طلبات': 'Orders',
    'الأحجام والأسعار': 'Sizes and prices',
    'القيمة الغذائية': 'Nutrition',
    'سعرة حرارية': 'kcal',
    'كارب': 'Carbs',
    'دهون': 'Fat',
    'بروتين': 'Protein',
    'الوصف': 'Description',
    'الآن': 'Now',
    'عرض ترويجي': 'Promotional offer',
    'تواصل معنا': 'Get in touch',
    'موقعنا': 'Find us',
    'موقعنا على الخريطة': 'Find us on the map',
    'اتصل بنا': 'Call us',
    'واتساب': 'WhatsApp',
    'أرقامنا:': 'Our numbers:',
    'كلمنا على': 'Call us on',
    'المناسبات:': 'Occasions:',

    /* categories */
    'الحلويات الشرقية': 'Oriental sweets',
    'حلويات غربية': 'Western sweets',
    'حلويات غربية متنوعة': 'A selection of Western sweets',
    'قوالب الكيك': 'Cake tins',
    'قوالب كيك لكل مناسبة': 'Cake tins for every occasion',
    'فطائر ومعجنات': 'Pies and pastries',
    'معجنات ساخنة من الفرن': 'Hot pastries from the oven',
    'مشروبات وتحلية باردة': 'Drinks and cold desserts',
    'مشروبات وتحلية': 'Drinks and desserts',
    'المكسرات': 'Nuts',
    'مكسرات محمّصة': 'Roasted nuts',
    'نواشف': 'Dry goods',
    'نواشف وكعك للبيت': 'Dry goods and cake for the home',
    'مواد غذائية': 'Groceries',
    'مواد غذائية للبيت': 'Groceries for the home',
    'البيتزا': 'Pizza',
    'بيتزا بعجينة الفرن': 'Oven-baked pizza',
    'تشكيلة شوكولاتة': 'Chocolate selection',
    'شوكولاتة للهدايا والضيافة': 'Chocolate for gifts and hosting',
    'فطير مشلتت': 'Meshaltet feteer',
    'فطير مشلتت طازج': 'Fresh meshaltet feteer',
    'حلويات شرقية على الأصول': 'Oriental sweets, done properly',

    /* marketing lines */
    'لحظات حلوة… تُرى قبل أن تُذاق.': 'Sweet moments, seen before they are tasted.',
    'لسنا الوحيدين… لكننا نسعى دائمًا لنكون الأفضل. ❤️': 'We are not the only ones. We just keep trying to be the best. ❤️',
    'حلويات غربية متنوعة ': 'A selection of Western sweets ',

    /* social */
    'انستجرام': 'Instagram',
    'فيس بوك': 'Facebook',
    'تيك توك': 'TikTok',
    'سناب شات': 'Snapchat',
    'ثريد': 'Threads',
    'اطلب الآن': 'Order now',
    'انستجرام anwarlebanon_bakery': 'Instagram anwarlebanon_bakery',
    'فيس بوك مخبز وحلويات أنوار لبنان': 'Facebook Anwar Lebanon Bakery & Sweets',
    'تيك توك anwarlebanon': 'TikTok anwarlebanon',
    'سناب شات anwarlebanon': 'Snapchat anwarlebanon',

    /* menu bot chrome */
    'مساعد المنيو': 'Menu assistant',
    'اسأل عن المنيو': 'Ask about the menu',
    'اكتب اسم صنف أو قسم وأنا أقولك السعر والتفاصيل.': 'Type an item or a category and I will tell you the price and the details.',
    'اقترح حلو': 'Suggest something sweet',
    'اقترح مالح': 'Suggest something savoury',
    'اقترح مشروبات': 'Suggest a drink',
    'الأرخص': 'Cheapest',
    'الأغلى': 'Most expensive',
    'افتح القسم': 'Open the category',
    'أنا مساعد': 'I am the',
    'أهلاً بيك في': 'Welcome to',
    'بجاوب من المنيو': 'answering from the menu',
    'عندنا:': 'We have:',
    'تحت أمرك. عندنا:': 'Of course. We have:',
    'مع السلامة.': 'Goodbye.',
    'العفو. تحت أمرك في أي سؤال عن المنيو.': 'You are welcome. Ask me anything about the menu.',
    'أنا بشرح المنيو والأسعار بس، مش باخد أوردرات. للطلب كلم الفرع': 'I explain the menu and prices only. I do not take orders. To order, call the branch',
    'مش باخد أوردرات، بس أقدر أوصلك برقم الفرع.': 'I do not take orders, but I can give you the branch number.',
    'المنيو لسه بيحمّل عندي. استنى ثانية وجرّب تاني.': 'The menu is still loading. Give it a second and try again.',
    'مش قادر أوصل لداتا المنيو دلوقتي. جرّب تحدّث الصفحة.': 'I cannot reach the menu data right now. Try refreshing the page.',
    'مفيش عروض متسجلة دلوقتي. الأقسام كلها موجودة، اسألني عن أي صنف.': 'No offers are listed right now. Every category is here, ask me about any item.',
    'المواعيد مش متسجلة عندي في المنيو. كلم الفرع يتأكدلك.': 'Opening hours are not listed in the menu. Call the branch to confirm.',
    'الفروع مش متسجلة في الصفحة دلوقتي.': 'Branches are not listed on the page right now.',
    'الأرقام مش متسجلة في الصفحة دلوقتي.': 'Numbers are not listed on the page right now.',
    'الخدمة الذكية مشغولة دلوقتي، هجاوبك من المنيو.': 'The smart service is busy right now, so I will answer from the menu.',
    'تمام. تحب تسأل عن إيه؟ أقدر أقولك سعر صنف، أو اللي في قسم، أو العروض.': 'Sure. What would you like to ask? I can tell you an item price, what is in a category, or the offers.',
    'تمام. قولي اسم الصنف أو القسم اللي تقصده، أو اختار من الأقسام.': 'Sure. Tell me the item or category you mean, or pick from the categories.',
    'الأقسام عندنا': 'Our categories',
    'الكاترينج عندنا للمناسبات.': 'We cater for occasions.',
    'درهم': 'AED',
    'على السريع كده: الحد': 'Quick note: the limit',
    'سؤال في الدقيقة. استنى نص دقيقة وجرّب تاني — وهجاوبك دلوقتي من المنيو.': 'questions a minute. Wait half a minute and try again, and I will answer from the menu now.',
    'سؤال في اليوم على الطبقة المجانية). بيتجدد بعد': 'questions a day on the free tier). It renews in',
    'أسئلة المساعد الذكي على الطبقة المجانية — الموديل': 'assistant questions on the free tier, model',
    'اسألني عن أي صنف أو سعر أو قسم.': 'Ask me about any item, price or category.',
    'هجاوبك من المنيو على طول.': 'I will answer from the menu straight away.',
    '. اسألني عن أي صنف أو سعر أو قسم.': '. Ask me about any item, price or category.',
    'والصنف': 'and the item',
    'سعره': 'its price',
    'الصنف': 'The item',
    'القسم': 'Category',
    'صنف:': 'Item:',
    'لقيت': 'Found',
    'مش لاقي «': 'Cannot find «',
    'بنتكلم عن': 'Talking about',
    'فيه': 'has',
    'ومفيش أحجام متسجلة ليه في المنيو.': 'and no sizes are listed for it in the menu.',
    'مش متسجلة عندي في المنيو. كلم الفرع يتأكدلك.': 'is not listed in my menu. Call the branch to confirm.',
    'مش متسجل': 'not listed',
    'صنف، بس أسماءهم وأسعارهم مش متسجلة عندي في المنيو، فمش أقدر أقولك تفاصيل. تقدر تشوفهم من الصفحة.': 'items, but their names and prices are not in my menu, so I cannot give you details. You can see them on the page.',
    'صنف، بس أسماءهم وأسعارهم مش متسجلة عندي، فمش أقدر أرشحلك حاجة منه. تحب أشوفلك قسم تاني؟': 'items, but their names and prices are not in my menu, so I cannot suggest one. Shall I look at another category?',
    'بكام ده': 'How much is this',
    'بكام الأول؟': 'How much first?',
    'اقترح عليا': 'Suggest something',
    'اقترح عليا حاجة': 'Suggest something',
    'حلو': 'sweet',
    'مالح': 'savoury',
    'مشروبات': 'drinks',
    'عرض': 'Offer',
    'أسعار': 'Prices',
    'سؤال': 'question',
    'اليوم': 'Today',
    'الرد': 'Reply',
    'من': 'from',
    'في': 'in',
    'على': 'on',
    'لـ': 'to',
    'و': 'and',
    'في ': 'in ',
    ' · الدقيقة': ' · minute',
    '(في': '(in',
    '، ومفيش أحجام متسجلة ليه في المنيو.': ', and no sizes are listed for it in the menu.',
    'خلص حد النهاردة (': 'today\u2019s limit is used up (',
    'firebase-app.js مش موجود في الصفحة': 'firebase-app.js is not on the page'
  };


  /* second pass: drawer, occasions, branches, bot panel, clock */
  var EXTRA = {
    'القائمة الرئيسية': 'Main menu',
    'التنقل': 'Navigation',
    'رجوع': 'Back',
    'السابق': 'Previous',
    'التالي': 'Next',
    'إخفاء': 'Hide',
    'أقسام المنيو': 'Menu sections',
    'بحث': 'Search',
    'سؤالك': 'Your question',
    'مساعد أنوار لبنان': 'Anwar Lebanon assistant',
    'بيرد من المنيو بس': 'answers from the menu only',
    'اكتب اسم صنف أو سعر…': 'Type an item name or a price…',
    'الفرع الرئيسي': 'Main branch',
    'دبا': 'Dibba',
    'فرع مربح': 'Mirbah branch',
    'فرع الرفاعة': 'Al Rifaah branch',
    'الأعراس والخطوبة': 'Weddings and engagements',
    'طاولات حلويات ومقبلات أنيقة ليومك الكبير.': 'Elegant sweet and savoury tables for your big day.',
    'فعاليات الشركات': 'Corporate events',
    'بوكسات إفطار وأطباق اجتماعات وضيافة للمكاتب.': 'Breakfast boxes, meeting platters and office catering.',
    'أعياد الميلاد والحفلات': 'Birthdays and parties',
    'كيك ومعجنات ومقبلات خفيفة يحبها الجميع.': 'Cakes, pastries and light bites everyone loves.',
    'التجمعات العائلية': 'Family gatherings',
    'صواني سخية للمشاركة حول المائدة.': 'Generous trays to share around the table.',
    'رمضان والعيد': 'Ramadan and Eid',
    'حلويات العيد وسفرة الإفطار بالصينية.': 'Eid sweets and iftar spreads on the tray.',
    'طلبات خاصة': 'Special orders',
    'أخبرنا بما تحتاجه وسنحققه لك.': 'Tell us what you need and we will make it.',
    'المشروبات والتحلية': 'Drinks and desserts',
    'التوصيل': 'Delivery',
    'الموقع': 'Location',
    'المواعيد': 'Opening hours',
    'اتصل': 'Call',
    'مفتوح الآن': 'Open now',
    'مغلق': 'Closed',
    'الأسعار': 'Prices',
    'اختر الحجم': 'Choose a size',
    'حجم': 'Size',
    'الأكثر طلباً': 'Most ordered',
    'جديد': 'New',
    'الأقسام الفرعية': 'Sub-categories',
    'عرض الكل': 'View all',
    'إغلاق': 'Close',
    'تحميل': 'Loading',
    'لا يوجد': 'None',
    'مزيد': 'More',
    'الأحدث': 'Latest',
    'الصور': 'Photos'
  };
  for (var k in EXTRA) if (!Object.prototype.hasOwnProperty.call(DICT, k)) DICT[k] = EXTRA[k];
  var MONTHS = { 'يناير': 'January', 'فبراير': 'February', 'مارس': 'March', 'أبريل': 'April', 'ابريل': 'April', 'مايو': 'May', 'يونيو': 'June', 'يوليو': 'July', 'أغسطس': 'August', 'سبتمبر': 'September', 'أكتوبر': 'October', 'نوفمبر': 'November', 'ديسمبر': 'December' };

  /* Patterns for text the code composes at render time. */
  var RULES = [
    [/^(\d{1,2}:\d{2})\s*ص$/, '$1 AM'],
    [/^(\d{1,2}:\d{2})\s*م$/, '$1 PM'],
    [/^(\d{1,2})\s+(يناير|فبراير|مارس|أبريل|ابريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر)$/, function (m) { return String(Number(m[1])) + ' ' + MONTHS[m[2]]; }],
    [/^خصم\s+(.+)$/, '$1 off'],
    [/^(\d+)\s*صنف$/, function (m) { return m[1] === '1' ? '1 item' : m[1] + ' items'; }],
    [/^(\d+)\s*أصناف$/, '$1 items'],
    [/^الصورة\s+(\d+)$/, 'Photo $1'],
    [/^(\d+)\s*صورة$/, function (m) { return m[1] === '1' ? '1 photo' : m[1] + ' photos'; }],
    [/^(\d+)\s*يوم\s+(\d{2}:\d{2}:\d{2})$/, '$1d $2'],
    [/^(.+?)\s*·\s*(\d+)\s*صنف$/, '$1 · $2 items']
  ];

  function norm(s) { return String(s).replace(/\s+/g, ' ').trim(); }

  function lookup(key) {
    if (Object.prototype.hasOwnProperty.call(DICT, key)) return DICT[key];
    for (var i = 0; i < RULES.length; i++) {
      var r = RULES[i][0];
      var m = key.match(r);
      if (m) {
        var rep = RULES[i][1];
        return typeof rep === 'function' ? rep(m) : key.replace(r, rep);
      }
    }
    return null;
  }

  var misses = (window.__i18nMiss = window.__i18nMiss || new Set());
  var texts = [];   /* {n, orig} */
  var attrs = [];   /* {el, name, orig} */
  var applying = false;
  var lang = 'ar';

  var ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];

  function markArabic(el) {
    if (el && el.nodeType === 1 && AR.test(el.textContent || '')) el.setAttribute('data-ar', '');
  }

  function translateNode(n) {
    var raw = n.nodeValue;
    if (!raw || !AR.test(raw)) return;
    var key = norm(raw);
    var hit = lookup(key);
    if (hit == null) { misses.add(key); markArabic(n.parentElement); return; }
    var lead = raw.match(/^\s*/)[0];
    var trail = raw.match(/\s*$/)[0];
    texts.push({ n: n, orig: raw });
    n.nodeValue = lead + hit + trail;
  }

  function translateAttrs(el) {
    for (var i = 0; i < ATTRS.length; i++) {
      var a = ATTRS[i];
      var v = el.getAttribute && el.getAttribute(a);
      if (!v || !AR.test(v)) continue;
      var key = norm(v);
      var hit = lookup(key);
      if (hit == null) { misses.add(key); continue; }
      attrs.push({ el: el, name: a, orig: v });
      el.setAttribute(a, hit);
    }
  }

  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { translateNode(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9) return;
    var tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, null);
    var n = tw.currentNode;
    while (n) {
      if (n.nodeType === 3) translateNode(n);
      else if (n.nodeType === 1 && n !== document.documentElement && n !== document.body) translateAttrs(n);
      n = tw.nextNode();
    }
  }

  function restore() {
    for (var i = 0; i < texts.length; i++) {
      try { texts[i].n.nodeValue = texts[i].orig; } catch (e) {}
    }
    for (var j = 0; j < attrs.length; j++) {
      try { attrs[j].el.setAttribute(attrs[j].name, attrs[j].orig); } catch (e) {}
    }
    texts = []; attrs = [];
    document.querySelectorAll('[data-ar]').forEach(function (el) { el.removeAttribute('data-ar'); });
  }

  function apply(root) {
    if (lang !== 'en') return;
    applying = true;
    try { walk(root || document.body); } finally { applying = false; }
  }

  var queued = new Set();
  var timer = null;
  function queue(node) {
    if (lang !== 'en') return;
    queued.add(node);
    if (timer) return;
    timer = setTimeout(function () {
      timer = null;
      var list = Array.from(queued); queued.clear();
      applying = true;
      try {
        for (var i = 0; i < list.length; i++) {
          var n = list[i];
          if (!n.isConnected) continue;
          if (n.nodeType === 3) translateNode(n); else walk(n);
        }
      } finally { applying = false; }
    }, 60);
  }

  function observe() {
    if (!window.MutationObserver) return;
    new MutationObserver(function (records) {
      if (applying || lang !== 'en') return;
      for (var i = 0; i < records.length; i++) {
        var r = records[i];
        if (r.type === 'characterData') queue(r.target);
        else for (var k = 0; k < r.addedNodes.length; k++) queue(r.addedNodes[k]);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  function paintToggle() {
    var b = document.getElementById('langToggle');
    if (!b) return;
    var next = lang === 'en' ? 'ar' : 'en';
    b.textContent = next === 'en' ? 'EN' : 'ع';
    b.setAttribute('lang', next);
    b.setAttribute('dir', next === 'ar' ? 'rtl' : 'ltr');
    b.setAttribute('aria-label', next === 'en' ? 'Switch to English' : 'التبديل إلى العربية');
    b.setAttribute('title', next === 'en' ? 'English' : 'العربية');
  }

  function setLang(next, opts) {
    next = next === 'en' ? 'en' : 'ar';
    lang = next;
    var html = document.documentElement;
    if (next === 'en') {
      html.setAttribute('lang', 'en');
      html.setAttribute('dir', 'ltr');
      apply(document.body);
    } else {
      restore();
      html.setAttribute('lang', 'ar');
      html.setAttribute('dir', 'rtl');
    }
    paintToggle();
    try { localStorage.setItem(KEY, next); } catch (e) {}
    document.dispatchEvent(new CustomEvent('anwar:lang', { detail: { lang: next } }));
    if (!opts || !opts.silent) {
      var u = new URL(location.href);
      if (next === 'en') u.searchParams.set('lang', 'en'); else u.searchParams.delete('lang');
      history.replaceState(null, '', u.toString());
    }
  }

  function initial() {
    var fromUrl = new URL(location.href).searchParams.get('lang');
    var saved = null;
    try { saved = localStorage.getItem(KEY); } catch (e) {}
    return fromUrl === 'en' || fromUrl === 'ar' ? fromUrl : (saved === 'en' ? 'en' : 'ar');
  }

  function boot() {
    lang = initial();
    var b = document.createElement('button');
    b.id = 'langToggle';
    b.type = 'button';
    b.className = 'lang-toggle';
    var burger = document.getElementById('navMenuBtn');
    if (burger && burger.parentNode) burger.parentNode.insertBefore(b, burger.nextSibling);
    b.addEventListener('click', function () { setLang(lang === 'en' ? 'ar' : 'en'); });
    if (lang === 'en') {
      document.documentElement.setAttribute('lang', 'en');
      document.documentElement.setAttribute('dir', 'ltr');
      apply(document.body);
    }
    paintToggle();
    observe();
  }

  window.AnwarI18n = {
    setLang: setLang,
    get lang() { return lang; },
    t: function (ar) { return lang === 'en' ? (lookup(norm(ar)) || ar) : ar; },
    misses: misses,
    dict: DICT
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
