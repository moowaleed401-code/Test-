/* أنوار لبنان — Arabic / English switch.
   Arabic stays the source of truth and the default. English is a curated
   translation keyed by the Arabic string, applied to the rendered page so
   nothing about the Arabic layout, type or copy changes when it is off. */
(function () {
  'use strict';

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
    'ثبّت التطبيق': 'Install the app',
    'ثبّت التطبيق على جهازك': 'Install the app on your device',
    'اضغط زر المشاركة في سفاري، ثم «إضافة إلى الشاشة الرئيسية».': 'Tap Share in Safari, then Add to Home Screen.',
    'المس الشاشة وابدأ تصفح المنيو': 'Tap the screen to start browsing the menu',
    'اضغط على زر «ابدأ» لتصفّح القائمة': 'Press Start to browse the menu',
    'الطعم الأصيل بنكهة لبنانية': 'The authentic taste, Lebanese style',
    'الطعم الأصيل بنكهة لبنانية لا تُقاوم': 'The authentic Lebanese taste you cannot resist',
    'مخبز لبناني يقدم الخبز الطازج والكيك والحلويات': 'A Lebanese bakery serving fresh bread, cakes and sweets',
    'أصالة لبنانية في كل قطعة': 'Lebanese authenticity in every bite',
    'رائحة الفرن تسبقك إلى بابنا': 'Oven scent arrives before you',
    'حلاوة على الأصول لا تُنسى': 'Sweetness on tradition, never forgotten',
    'لحظة حلوة تستحق أن تُحكى': 'A sweet moment worth retelling',
    'خبز طازج وكيك وحلويات شرقية وغربية، كل يوم من الفرن.': 'Fresh bread, cakes and sweets, Eastern and Western, baked every day.',

    /* search */
    'ابحث عن صنف': 'Search for an item',
    'ابحث في البيانات...': 'Search the data...',
    'البحث': 'Search',
    'مسح البحث': 'Clear search',
    'ما لقينا أي صنف بهذا الاسم': 'No item matches that name',
    'جرّب كلمة ثانية أو امسح البحث لعرض كل الأقسام': 'Try another word, or clear the search to see every category',
    'جرّب:': 'Try:',
    'إغلاق': 'Close',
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
    'المحتوى والوسائط': 'Content and media',
    'النظام': 'System',
    'معرض حلويات غربية': 'Western sweets gallery',
    'معرض': 'Gallery',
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
    'الحلويات الشرقية': 'Levantine sweets',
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
    'فطير مشلتت': 'Layered feteer',
    'فطير مشلتت طازج': 'Fresh layered feteer',
    'حلويات شرقية على الأصول': 'Levantine sweets, done properly',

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
    'أهلًا بك في': 'Welcome to',
    'بجاوب من المنيو': 'answering from the menu',
    'عندنا:': 'We have:',
    'تحت أمرك. عندنا:': 'Of course. We have:',
    'مع السلامة.': 'Goodbye.',
    'العفو. تحت أمرك في أي سؤال عن المنيو.': 'You are welcome. Ask me anything about the menu.',
    'أنا أشرح المنيو والأسعار فقط، ولا أستقبل طلبات. للطلب اتصل بالفرع': 'I explain the menu and prices only. I do not take orders. To order, call the branch',
    'لا أستقبل طلبات، لكنني أستطيع إعطاءك رقم الفرع.': 'I do not take orders, but I can give you the branch number.',
    'المنيو ما زال يُحمَّل عندي. انتظر ثانية وحاول مرة أخرى.': 'The menu is still loading. Give it a second and try again.',
    'لا أستطيع الوصول إلى بيانات المنيو حاليًا. حاول تحديث الصفحة.': 'I cannot reach the menu data right now. Try refreshing the page.',
    'لا توجد عروض مسجلة حاليًا. جميع الأقسام متاحة، اسألني عن أي صنف.': 'No offers are listed right now. Every category is here, ask me about any item.',
    'المواعيد غير مسجلة عندي في المنيو. اتصل بالفرع للتأكد.': 'Opening hours are not listed in the menu. Call the branch to confirm.',
    'الفروع غير مسجلة في الصفحة حاليًا.': 'Branches are not listed on the page right now.',
    'الأرقام غير مسجلة في الصفحة حاليًا.': 'Numbers are not listed on the page right now.',
    'الخدمة الذكية مشغولة حاليًا، وسأجيبك من المنيو.': 'The smart service is busy right now, so I will answer from the menu.',
    'حسنًا. عن ماذا تريد أن تسأل؟ أستطيع إخبارك بسعر صنف، أو بما في قسم، أو بالعروض.': 'Sure. What would you like to ask? I can tell you an item price, what is in a category, or the offers.',
    'حسنًا. اذكر اسم الصنف أو القسم المقصود، أو اختر من الأقسام.': 'Sure. Tell me the item or category you mean, or pick from the categories.',
    'الأقسام عندنا': 'Our categories',
    'المناسبات عندنا للبوفيهات والأفراح والحفلات.': 'We cater for buffets, weddings and parties.',
    'الكاترينج': 'Catering',
    'المناسبات عندنا للبوفيهات والأفراح والحفلات.': 'We cater for buffets, weddings and parties.',
    'التفاصيل الكاملة': 'Full details',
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
    'لا أجد «': 'Cannot find «',
    'بنتكلم عن': 'Talking about',
    'فيه': 'has',
    'ومفيش أحجام متسجلة ليه في المنيو.': 'and no sizes are listed for it in the menu.',
    'غير مسجلة عندي في المنيو. كلم الفرع يتأكدلك.': 'is not listed in my menu. Call the branch to confirm.',
    'غير مسجل': 'not listed',
    'صنف، بس أسماءهم وأسعارهم غير مسجلة عندي في المنيو، فمش أقدر أقولك تفاصيل. تقدر تشوفهم من الصفحة.': 'items, but their names and prices are not in my menu, so I cannot give you details. You can see them on the page.',
    'صنف، بس أسماءهم وأسعارهم غير مسجلة عندي، فمش أقدر أرشحلك حاجة منه. تحب أشوفلك قسم تاني؟': 'items, but their names and prices are not in my menu, so I cannot suggest one. Shall I look at another category?',
    'بكام ده': 'How much is this',
    'بكم أولًا؟': 'How much first?',
    'اقترح لي': 'Suggest something',
    'اقترح لي شيئًا': 'Suggest something',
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
    'firebase-app.js غير موجود في الصفحة': 'firebase-app.js is not on the page'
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
  /* ── مراجعة 2:58: ترجمات ناقصة في صفحة المناسبات ── */
  var OCC = {
    'حلقة':'Ring','شبكة':'Grid','شكل العرض':'View mode',
    'كل مناسبة ليها كتابها':'Every occasion has its own book',
    'حلويات ومقبلات لبنانية طازجة، تتجهز لمناسبتك وتوصلك بعناية.':'Fresh Lebanese sweets and appetizers, prepared for your occasion and delivered with care.',
    'اسحب الكتاب وارميه · دوس عليه يفتح':'Drag the book and flick it · tap to open',
    'الباقات':'Packages','باقات جاهزة':'Ready packages','باقات':'Packages',
    'خطوات الطلب':'How to order','الطلب':'Order','الأعراس':'Weddings','عنا':'About us',
    'اختر الصينية.':'Choose your tray.','عننا':'About us','٣ فروع، وطعم طازج واحد. اختار الأقرب ليك.':'3 branches, one fresh taste. Pick the closest to you.',
    'الطلب قبل ٢٤ ساعة على الأقل.':'Order at least 24 hours ahead.',
    '١. اختار المنيو':'1. Choose your menu','باقة أو طلب على مزاجك':'A package or a custom order',
    '٢. ابعت الطلب':'2. Send your order','التاريخ وعدد الضيوف والتفاصيل':'Date, number of guests and details',
    '٣. بنأكدلك':'3. We confirm','فريقنا يأكد ويجهّز الطلب':'Our team confirms and prepares your order',
    '٤. توصلك طازة':'4. Delivered fresh','في الوقت المظبوط وتغليف يليق':'On time, in proper packaging',
    'تشكيلة أساور وأعشاش':'Assorted bracelets and nests','كيكة تهنئة':'Congratulations cake','بوكس عش البلبل':'Bulbul nest box',
    'الفرع الرئيسي - دبا':'Main branch – Dibba',
    'فرع':'Branch','الفرع':'Branch','صواني':'Trays','كيك':'Cake','ضيافة':'Hospitality','حلويات':'Sweets'
  };
  for (var o in OCC) if (!Object.prototype.hasOwnProperty.call(DICT, o)) DICT[o] = OCC[o];
  for (var k in EXTRA) if (!Object.prototype.hasOwnProperty.call(DICT, k)) DICT[k] = EXTRA[k];
  var MONTHS = { 'يناير': 'January', 'فبراير': 'February', 'مارس': 'March', 'أبريل': 'April', 'ابريل': 'April', 'مايو': 'May', 'يونيو': 'June', 'يوليو': 'July', 'أغسطس': 'August', 'سبتمبر': 'September', 'أكتوبر': 'October', 'نوفمبر': 'November', 'ديسمبر': 'December' };


  /* third pass: the admin panel */
  var ADMIN = {
    'نظرة عامة': 'Overview',
    'الأصناف': 'Items',
    'الأقسام': 'Sections',
    'العروض': 'Offers',
    'عروضنا': 'Our offers',
    'الفروع': 'Branches',
    'الباقات': 'Packages',
    'المناسبات': 'Occasions',
    'الكيترنج': 'Catering',
    'معرض صور': 'Photo gallery',
    'معرض الصور': 'Gallery',
    'مكتبة الصور': 'Photo library',
    'الإعدادات': 'Settings',
    'الوصف': 'Description',
    'تفاصيل': 'Details',
    'الحالة': 'Status',
    'الصورة': 'Photo',
    'العنوان': 'Title',
    'السعر': 'Price',
    'الهاتف': 'Phone',
    'الآن': 'Now',
    'ثانية': 'seconds',
    'باقة': 'Package',
    'خطوة': 'Step',
    'صورة': 'Photo',
    'صنف': 'Item',
    'عرض': 'Offer',
    'فرع': 'Branch',
    'قسم': 'Section',
    'مناسبة': 'Occasion',
    'ظاهر': 'Visible',
    'مخفي': 'Hidden',
    'يسار': 'Left',
    'يمين': 'Right',
    'منتصف': 'Centre',
    'أعلى': 'Top',
    'أسفل': 'Bottom',
    'حفظ': 'Save',
    'إخفاء': 'Hide',
    'إظهار': 'Show',
    'إلغاء': 'Cancel',
    'حذف': 'Delete',
    'تعديل': 'Edit',
    'بحث': 'Search',
    'الوضع الليلي': 'Dark mode',
    'تبديل الوضع الليلي': 'Toggle dark mode',
    'إخفاء القائمة الجانبية': 'Hide sidebar',
    'إظهار القائمة الجانبية': 'Show sidebar',
    'روابط القائمة الجانبية': 'Sidebar links',
    'الأكثر مبيعًا': 'Best sellers',
    'الأكثر طلبًا': 'Most ordered',
    'ساعات العمل': 'Opening hours',
    'صورة الغلاف': 'Cover photo',
    'صور المعرض': 'Gallery photos',
    'صورة الفرع': 'Branch photo',
    'صورة منيو': 'Menu photo',
    'قسم معرض': 'Gallery section',
    'قسم أصناف': 'Items section',
    'خطوات الطلب': 'Order steps',
    'اسم الباقة': 'Package name',
    'اسم الفرع': 'Branch name',
    'اسم الحجم': 'Size name',
    'اسم القسم الفرعي...': 'Sub-section name...',
    'بدون اسم': 'No name',
    'صنف جديد': 'New item',
    'عرض جديد': 'New offer',
    'قسم جديد': 'New section',
    'تعديل الصنف': 'Edit item',
    'تعديل العرض': 'Edit offer',
    'تعديل القسم': 'Edit section',
    'كل الأصناف عبر كل الأقسام': 'Every item across every section',
    'أصناف ظاهرة للزوار': 'Items visible to visitors',
    'أصناف لها صورة': 'Items with a photo',
    'أصناف لها سعر': 'Items with a price',
    'أصناف لها وصف': 'Items with a description',
    'ملخص سريع على حالة المنيو': 'A quick summary of the menu',
    'زر البحث': 'Search button',
    'أيقونة البحث فوق الأقسام.': 'The search icon above the sections.',
    'إظهار اسم القسم على الكارت': 'Show the section name on the card',
    'إظهار شريط الأكثر مبيعًا': 'Show the best sellers bar',
    'شارة صغيرة جنب السعر بتوضح الصنف تابع لأنهي قسم.': 'A small badge by the price showing which section the item belongs to.',
    'لو اتقفل، بيفضل قسم الأقسام بس.': 'When off, only the sections block stays.',
    'واجهة الـ Hero': 'Hero area',
    'Hero يستخدم الإعداد الافتراضي': 'Hero uses the default setting',
    'Hero مخصص ومفعّل': 'Custom hero is on',
    'البانر الترويجي للرئيسية': 'Home promo banner',
    'تحكم كامل في واجهة الصفحة الرئيسية': 'Full control of the home page',
    'إدارة أقسام المنيو الرئيسية': 'Manage the main menu sections',
    'إدارة عروض وخصومات "عروضنا"': 'Manage the "Our offers" deals',
    'إدارة صور المعرض بنفس تجربة العرض في المنيو': 'Manage gallery photos the way the menu shows them',
    'كل الصور المستخدمة في الموقع في مكان واحد': 'Every photo used on the site in one place',
    'إعدادات الموقع والـ SEO والنسخ الاحتياطي': 'Site settings, SEO and backups',
    'SEO وبيانات الموقع': 'SEO and site data',
    'وصف مختصر وواضح للمخبز والموقع': 'A short, clear description of the bakery and the site',
    'مخبوزات، حلويات، كيك، Anwar Lebanon Bakery': 'Pastries, sweets, cakes, Anwar Lebanon Bakery',
    'يفضل أقل من 60 حرفًا': 'Under 60 characters is best',
    'حفظ إعدادات الموقع': 'Save site settings',
    'النسخ الاحتياطي': 'Backup',
    'تصدير واستعادة بيانات الموقع بأمان': 'Export and restore site data safely',
    'تصدير نسخة احتياطية': 'Export a backup',
    'بوت الأدمن': 'Admin bot',
    'تأكيد الحفظ': 'Confirm save',
    'حاول تاني': 'Try again',
    'ماحفظش:': 'Not saved:',
    'اتفتحت': 'Opened',
    'بيحفظ…': 'Saving…',
    'افتح:': 'Open:',
    'قصدك:': 'Did you mean:',
    'فين': 'Where',
    'عندك': 'you have',
    'تم.': 'Done.',
    'قسم و': 'sections and',
    'تغيير صورة:': 'Change photo:',
    'تغيير سعر:': 'Change price:',
    'تغيير اسم': 'Change name',
    'تغيير صورة الهيرو': 'Change the hero photo',
    'نسخة احتياطية': 'Backup',
    'تجربة بدون حفظ': 'Dry run, nothing saved',
    'أمر غير معروف': 'Unknown command',
    'الاسم الحالي:': 'Current name:',
    'السعر الجديد:': 'New price:',
    'السعر الحالي:': 'Current price:',
    'الصورة الجديدة:': 'New photo:',
    'اتلغى. مفيش أي حاجة اتغيرت.': 'Cancelled. Nothing changed.',
    'تم الحفظ. الصفحة بتتحدث لوحدها خلال ثواني.': 'Saved. The page updates itself in a few seconds.',
    'الصورة اترفعت واتربطت بالصنف. تم الحفظ.': 'The photo was uploaded and linked to the item. Saved.',
    'تم تنزيل نسخة احتياطية كاملة.': 'A full backup was downloaded.',
    'هينزل ملف JSON فيه الأقسام والمنتجات والعروض والإعدادات.': 'A JSON file downloads with the sections, products, offers and settings.',
    'الصورة القديمة هتفضل محفوظة على كلاوديناري، مش بتتمسح.': 'The old photo stays on Cloudinary, it is not deleted.',
    'مش قادر أوصل لجيميني دلوقتي. أوامر التعديل شغالة عادي.': 'Gemini is unreachable right now. The edit commands still work.',
    'أهلاً. اكتب الأمر وأنا أوريك اللي هيتغير قبل ما أحفظ.': 'Hello. Type the command and I will show you what changes before saving.',
    'البوت ده للأدمن بس. سجّل دخول من لوحة التحكم الأول.': 'This bot is for the admin only. Sign in from the admin panel first.',
    'مش لاقي اللي عايز تخفيه. اكتب اسم الصنف أو القسم.': 'Cannot find what you want to hide. Type the item or section name.',
    'مش لاقي الاسم القديم. مثال: «غيّر اسم البقلاوة لـ بقلاوة بالفستق».': 'Cannot find the old name. Example: "rename baklava to pistachio baklava".',
    'عايز صورة. اضغط زرار الصورة، اختار الصورة، وبعدها اكتب الأمر تاني.': 'A photo is needed. Tap the photo button, choose the photo, then type the command again.',
    'مش قادر أوصل لداتا الموقع:': 'Cannot reach the site data:',
    'تجربة: مفيش أي حفظ حصل.': 'Dry run: nothing was saved.',
    'صورة الهيرو اتغيرت. باقي الإعدادات زي ما هي.': 'The hero photo changed. Everything else stayed as it was.',
    'حذف العنصر ده؟': 'Delete this item?',
    'حذف الصورة': 'Delete the photo',
    'استبدال الصورة': 'Replace the photo',
    'تأكيد حذف الصنف؟': 'Delete this item?',
    'تأكيد حذف القسم ده وكل أصنافه؟': 'Delete this section and all its items?',
    'تأكيد حذف العرض ده؟': 'Delete this offer?',
    'تأكيد حذف الصورة دي من المعرض؟': 'Delete this photo from the gallery?',
    'حذف الصورة دي من السلايدر؟': 'Delete this photo from the slider?',
    'ترجيع كل الإعدادات لآخر نسخة محفوظة؟': 'Restore every setting to the last saved version?',
    'متأكد؟ الاستعادة هتستبدل الأقسام والأصناف والعروض الحالية.': 'Are you sure? Restoring replaces the current sections, items and offers.',
    'اسحب لإعادة الترتيب': 'Drag to reorder',
    'اسحب للترتيب': 'Drag to reorder',
    'تحريك لأسفل': 'Move down',
    'مفيش بانر لإزالته': 'No banner to remove',
    'مفيش صورة محفوظة.': 'No photo saved.',
    'مفيش اتصال بالإنترنت': 'No internet connection',
    'النظام متصل': 'System connected',
    'وضع Offline': 'Offline',
    'خطأ غير معروف': 'Unknown error',
    'حصل خطأ في الحفظ': 'Saving failed',
    'حصل خطأ:': 'Something went wrong:',
    'فشل التصدير': 'Export failed',
    'فشلت الاستعادة': 'Restore failed',
    'فشل رفع الصورة': 'Photo upload failed',
    'رفع الصورة فشل': 'Photo upload failed',
    'رفع الصورة فشل ولم يرجع رابط للصورة': 'The upload failed and returned no photo link',
    'رفع صورة Hero لم يُرجع رابطًا': 'The hero upload returned no link',
    'رفع اللوجو لم يُرجع رابطًا': 'The logo upload returned no link',
    'مفيش صورة — هيظهر لون الخلفية الافتراضي.': 'No photo, the default background colour shows.',
    'المتصفح لا يدعم تجهيز الصورة بالمقاس المطلوب': 'This browser cannot prepare the photo at that size',
    'تعذر تجهيز الصورة بالمقاس المطلوب': 'The photo could not be prepared at that size',
    'تعذر تجهيز المعاينة بالمقاس المخصص. جرّب مقاسًا أصغر.': 'The custom-size preview could not be prepared. Try a smaller size.',
    'مخصص — اكتب العرض والارتفاع': 'Custom: type the width and height',
    'مقاس مخصص': 'Custom size',
    'الأصلية — بدون قص': 'Original, no crop',
    '21:9 سينمائي': '21:9 cinematic',
    '16:9 عريض': '16:9 wide',
    '1:1 مربع': '1:1 square',
    '1536 × 658 — عريض جدًا 21:9': '1536 × 658, very wide 21:9',
    '1536 × 864 — عريض 16:9': '1536 × 864, wide 16:9',
    '1536 × 1024 — أفقي 3:2': '1536 × 1024, landscape 3:2',
    '1536 × 1152 — أفقي 4:3': '1536 × 1152, landscape 4:3',
    '1280 × 1024 — أفقي 5:4': '1280 × 1024, landscape 5:4',
    '1024 × 1024 — مربع 1:1': '1024 × 1024, square 1:1',
    '1024 × 1280 — رأسي 4:5': '1024 × 1280, portrait 4:5',
    '1024 × 1536 — رأسي 2:3': '1024 × 1536, portrait 2:3',
    '1152 × 1536 — رأسي 3:4': '1152 × 1536, portrait 3:4',
    '864 × 1536 — رأسي 9:16': '864 × 1536, portrait 9:16',
    'حط الإيميل والباسورد': 'Enter the email and password',
    'الإيميل': 'Email',
    'الباسورد': 'Password',
    'دخول': 'Sign in',
    'تسجيل خروج': 'Sign out',
    'سجل دخول بحساب الأدمن': 'Sign in with the admin account',
    'لوحة التحكم': 'Admin panel',
    'لوحة تحكم أنوار لبنان': 'Anwar Lebanon admin',
    'ERP • إدارة الموقع': 'ERP • Site management',
    'حالة الاتصال': 'Connection status',
    'متصل': 'Connected',
    'آخر تحديث': 'Last updated',
    'الحساب ده مش مسموح له بدخول لوحة التحكم': 'This account is not allowed into the admin panel',
    'جلسة الأدمن انتهت. سجّل الدخول مرة ثانية.': 'The admin session ended. Sign in again.',
    'جلسة الأدمن انتهت. سجل دخول مرة ثانية.': 'The admin session ended. Sign in again.',
    'محاولات كتير غلط — استنى شوية وجرب تاني': 'Too many attempts. Wait a moment and try again.',
    'محاولات كتير غلط — استنى': 'Too many attempts. Wait.',
    'الإيميل أو الباسورد غلط': 'Wrong email or password',
    'حط اسم الصنف': 'Enter the item name',
    'حط اسم القسم': 'Enter the section name',
    'حط اسم الحجم الأول': 'Enter the size name first',
    'حط اسم القسم الفرعي الأول': 'Enter the sub-section name first',
    'اختار قسم': 'Choose a section',
    'اختار صورة واحدة على الأقل': 'Choose at least one photo',
    'لازم تختار صورة للعرض': 'An offer needs a photo',
    'الملف لازم يكون صورة.': 'The file has to be an image.',
    'الملف لازم يكون صورة': 'The file has to be an image.',
    'حجم الصورة أكبر من 15MB.': 'The photo is larger than 15MB.',
    'حجم اللوجو أكبر من 15MB': 'The logo is larger than 15MB',
    'رقم الاتصال غير صالح': 'That phone number is not valid',
    'رقم الواتساب لازم يكون من 8 إلى 15 رقم بالصيغة الدولية': 'The WhatsApp number needs 8 to 15 digits in international format',
    'السعر الأصلي غير صحيح': 'The original price is not valid',
    'سعر العرض غير صحيح': 'The offer price is not valid',
    'نسبة الخصم لازم تكون بين 0 و100': 'The discount has to be between 0 and 100',
    'تاريخ البداية لازم يكون قبل تاريخ النهاية': 'The start date has to be before the end date',
    'تاريخ بداية العرض غير صحيح': 'The offer start date is not valid',
    'تاريخ نهاية العرض غير صحيح': 'The offer end date is not valid',
    'مدة الصورة لازم تكون بين 2 و 20 ثانية': 'The photo timing has to be between 2 and 20 seconds',
    'العداد التنازلي محتاج تاريخ نهاية': 'The countdown needs an end date',
    'حط عنوان العرض بالعربي أو الإنجليزي على الأقل': 'Give the offer a title in Arabic or English',
    'ارفع صورة البانر قبل التفعيل': 'Upload the banner photo before turning it on',
    'معرف العرض غير موجود': 'That offer ID does not exist',
    'العرض ده مش موجود في البيانات الحالية. حدّث الصفحة وحاول تاني.': 'This offer is not in the current data. Refresh the page and try again.',
    'الإعدادات لسه ما وصلتش — جرّب تحديث الصفحة': 'Settings have not loaded yet. Try refreshing the page.',
    'قسم حلويات غربية غير موجود': 'The Western sweets section does not exist',
    'Firebase متصل والبيانات قابلة للحفظ والتحديث': 'Firebase is connected, data can be saved and updated',
    'تم الحفظ': 'Saved',
    'اتحفظ': 'Saved',
    'تم': 'Done',
    'تم الحفظ بدون صورة Hero.': 'Saved without a hero photo.',
    'تم نشر إعدادات الشبكة': 'Network settings published',
    'اتحفظت إعدادات الموقع': 'Site settings saved',
    'تم حفظ إعدادات الـ Hero فعليًا': 'Hero settings saved',
    'تم اختيار اللوجو — اضغط Save Changes للحفظ': 'Logo selected. Press Save Changes to keep it.',
    'تم رفع الصورة — لسه ما اتنشرتش، اضغط «حفظ ونشر».': 'Photo uploaded, not published yet. Press Save and publish.',
    'تم رفع الصورة — اضغط «حفظ ونشر» للنشر': 'Photo uploaded. Press Save and publish to publish it.',
    'تمت الاستعادة — جاري تحديث البيانات': 'Restored, refreshing the data',
    'اتصدرت النسخة الاحتياطية': 'Backup exported',
    'اتغير ترتيب صور المعرض': 'Gallery photo order changed',
    'اتغير ترتيب الأصناف': 'Item order changed',
    'اتغير ترتيب الأقسام': 'Section order changed',
    'اتغير ترتيب العروض': 'Offer order changed',
    'اتحفظ العرض بنجاح': 'Offer saved',
    'اتضاف قسم "عروضنا" للمنيو': '"Our offers" was added to the menu',
    'تم نشر صفحات الموقع': 'Site pages published',
    'تم نشر السلايدر': 'Slider published',
    'تم نشر البانر': 'Banner published',
    'تم حفظ روابط القائمة': 'Sidebar links saved',
    'اتبدلت الصورة': 'Photo replaced',
    'اتحذفت الصورة': 'Photo deleted',
    'اتحذف الصنف': 'Item deleted',
    'اتحذف العرض': 'Offer deleted',
    'اتحذف القسم': 'Section deleted',
    'اتوقف الحفظ — المحتوى المحفوظ زي ما هو': 'Save stopped, the saved content stays as it was',
    'اتعمل التراجع عن التعديلات': 'Changes undone',
    'اتعمل التراجع': 'Undone',
    'حصل خطأ في إضافة القسم': 'Adding the section failed',
    'حصل خطأ في حفظ الترتيب': 'Saving the order failed',
    'حصل خطأ، حاول تاني': 'Something went wrong, try again',
    'جاري الحفظ...': 'Saving...',
    'جاري الحفظ…': 'Saving…',
    'جاري استبدال الصورة...': 'Replacing the photo...',
    'جاري استعادة النسخة...': 'Restoring the backup...',
    'جاري رفع الصور...': 'Uploading photos...',
    'جاري رفع الصورة…': 'Uploading the photo…',
    'جاري تجهيز النسخة...': 'Preparing the backup...',
    'جاري إعادة المحاولة…': 'Retrying…',
    'حفظ ونشر': 'Save and publish',
    'حفظ الترتيب': 'Save the order',
    'رتّب الأقسام بالسحب': 'Drag the sections into order',
    'الشكل ده بالظبط زي ما هيظهر في المنيو — اسحب أي كارت لمكانه اللي عايزه': 'This is exactly how the menu shows it. Drag any card where you want it.',
    'سعرات': 'Calories',
    'كارب g': 'Carbs g',
    'دهون g': 'Fat g',
    'بروتين g': 'Protein g',
    'صورة بس': 'Photo only',
    'شيل الصورة': 'Remove the photo',
    'ارفع صورة': 'Upload a photo',
    'اكتب أمر… مثال: غيّر سعر البقلاوة لـ 45': 'Type a command… e.g. change the price of baklava to 45',
    'أمر': 'Command',
    'إرسال': 'Send',
    'مش بيحفظ غير بعد تأكيدك': 'Nothing saves until you confirm',
    'على الموقع': 'On the site',
    'افتح الشاشة': 'Open the screen',
    'يعمل إيه': 'What it does',
    'على السريع كده: الحد': 'Quick note: the limit',
    'سؤال في اليوم على الطبقة المجانية. بيتجدد بعد': 'questions a day on the free tier. It renews in',
    'سؤال في الدقيقة. استنى نص دقيقة وجرّب تاني': 'questions a minute. Wait half a minute and try again',
    'أسئلة جيميني على الطبقة المجانية — الموديل': 'Gemini questions on the free tier, model',
    'منتج. الصور والبيانات في مشروع فاير الخاص بالموقع.': 'products. The photos and data live in the site\u2019s Firebase project.',
    'مكتوبش الاسم الجديد. مثال: «غيّر اسم': 'No new name given. Example: "rename',
    'مكتوبش السعر الجديد. مثال: «غيّر سعر': 'No new price given. Example: "change the price of',
    '📌': '📌',
    'الأقسام الرئيسية': "Main categories",
    '🖼️ رتّب زي شكل المنيو': "🖼️ Arrange it like the menu",
    '+ قسم جديد': "+ New category",
    'النوع': "Type",
    'عدد الأصناف': "Item count",
    '🖐 اسحب ⠿ لإعادة ترتيب الأقسام': "🖐 Drag ⠿ to reorder categories",
    'قسم "عروضنا" في المنيو الرئيسي': "The \"Offers\" section in the main menu",
    'صورة القسم واسمه بيتعدّلوا من "الأقسام" العادية — هنا بس بتتحكمي في ظهوره.': "The section image and name are edited in the regular \"Sections\" screen. Here you only control whether it shows.",
    '✏️ تعديل القسم': "✏️ Edit section",
    '← رجوع': "← Back",
    '+ عرض جديد': "+ New offer",
    'العرض': "Offer",
    'الخصم': "Discount",
    'العرض كصورة فقط': "Offer as image only",
    'مميّز': "Featured",
    'شغّال': "Active",
    '🖐 اسحب ⠿ لإعادة ترتيب العروض — الترتيب ده بيتحكم في الكاروسيل في المنيو': "🖐 Drag ⠿ to reorder offers. This order controls the carousel in the menu.",
    'أهلًا بك في لوحة التحكم': "Welcome to your dashboard",
    'إدارة المنيو والمحتوى والتحديثات اليومية من شاشة واحدة.': "Manage the menu, content and daily updates from one screen.",
    '+ إضافة قسم': "+ Add category",
    '+ إضافة صنف': "+ Add item",
    'إجمالي الأقسام': "Total categories",
    'إجمالي الأصناف': "Total items",
    'العروض النشطة': "Active offers",
    'صور المعارض': "Gallery images",
    'صورة مستخدمة': "images in use",
    'آخر التحديثات': "Latest updates",
    'صنف • ظاهر': "Item • visible",
    'جودة المحتوى': "Content quality",
    'تحتاج مراجعة': "Needs review",
    'بدون سعر': "No price",
    'واجهة الموقع': "Site appearance",
    'ملخص الأقسام': "Sections summary",
    'آخر الأقسام وتركيبة المحتوى داخل كل قسم': "The latest sections and what each one contains",
    'منيو': "Menu",
    'نشط': "Active",
    'ملاحظة: الترتيب والظهور هنا بيتبع نفس البيانات اللي بيستخدمها الموقع للزوار.': "Note: order and visibility here use the same data the site shows visitors.",
    'إجراءات سريعة': "Quick actions",
    'المهام الأكثر استخدامًا': "Most used tasks",
    'إدارة الأصناف': "Manage items",
    'إضافة • تعديل • ترتيب': "Add • edit • reorder",
    'إدارة الأقسام': "Manage sections",
    'الظهور • الترتيب': "Visibility • order",
    'تحديث المحتوى': "Update content",
    'مراجعة الاستخدام': "Review usage",
    'كل إعدادات الإدارة العامة للموقع متجمعة هنا بشكل مرتب.': "All the site's general settings, in one place.",
    'الصورة الرئيسية، المقاسات، الـ Overlay، المحتوى، اللوجو والحركة.': "Hero image, sizes, overlay, content, logo and motion.",
    'سلايدر الصور (Hero)': "Hero slider",
    'رفع وترتيب وتفعيل صور الهيرو، العناوين والأزرار، ومدة التنقل التلقائي.': "Upload, order and enable hero images, titles and buttons, and the autoplay duration.",
    'صورة البانر العريضة تحت الأقسام: رفع، استبدال، تفعيل أو إخفاء، ورابط اختياري.': "The wide banner under the sections: upload, replace, show or hide, and an optional link.",
    'شبكة الرئيسية': "Home grid",
    'شريط الأقسام (Chips) والبحث، شكل الكروت، والصنف الظاهر داخل كل قسم.': "The section chips and search, card style, and which item shows inside each section.",
    'واتساب، رقم الاتصال، ورابط الموقع الظاهرة في قائمة الهامبرجر.': "WhatsApp, phone number and the site link shown in the hamburger menu.",
    'صفحات الموقع': "Site pages",
    'الفروع والكيترنج وتابعنا: المحتوى والصور والترتيب، وتظهر بس لما تتفعّل.': "Branches, catering and follow us: content, images and order. They appear only when enabled.",
    'اسم الموقع، العنوان، الوصف، الكلمات المفتاحية، صورة المشاركة ولون المتصفح.': "Site name, title, description, keywords, share image and browser colour.",
    'تصدير نسخة من بيانات الموقع واستعادتها بأمان عند الحاجة.': "Export a copy of the site data and restore it safely when needed.",
    'إضافة، استبدال، حذف، وترتيب الصور + إعدادات القسم.': "Add, replace, delete and reorder images, plus section settings.",
    '+ إضافة صور': "+ Add images",
    '✏️ إعدادات القسم': "✏️ Section settings",
    '🖐 اسحب أي صورة لتغيير ترتيبها — الترتيب ده هو ترتيب المعرض عند العميل.': "🖐 Drag any image to change its order. This is the order customers see.",
    'كل الأصناف': "All items",
    '🖼️ إضافة صور دفعة واحدة': "🖼️ Add images in bulk",
    '+ صنف جديد': "+ New item",
    'الكل': "All",
    'التقييم': "Rating",
    'إذا كانت لديك حساسية من أي مكوّن، يُرجى سؤال الفرع قبل الطلب.': 'If you have a food allergy, ask the branch before you order.',
  };
  for (var a in ADMIN) if (!Object.prototype.hasOwnProperty.call(DICT, a)) DICT[a] = ADMIN[a];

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
    [/^(.+?)\s*·\s*(\d+)\s*صنف$/, '$1 · $2 items'],
    [/^(\d+)\s*ظاهر للزوار$/, '$1 visible to visitors'],
    [/^من\s+(\d+)\s*عرض$/, 'of $1 offers'],
    [/^منذ\s+(\d+)\s*دقيقة$/, function (m) { return m[1] === '1' ? '1 minute ago' : m[1] + ' minutes ago'; }],
    [/^منذ\s+(\d+)\s*ساعة$/, function (m) { return m[1] === '1' ? '1 hour ago' : m[1] + ' hours ago'; }],
    [/^منذ\s+(\d+)\s*يوم$/, function (m) { return m[1] === '1' ? '1 day ago' : m[1] + ' days ago'; }],
    [/^منذ\s+لحظات$/, 'just now'],
    [/^قسم أصناف\s*\((\d+)\s*قسم فرعي\)$/, 'Item section ($1 sub-sections)'],
    [/^صورة\s+(\d+)$/, 'Image $1'],
    [/^(\d+)\s*صورة مستخدمة حالي\u064bا$/, '$1 images in use'],
    [/^(\d+)\s*صنف عنده سعر$/, '$1 items have a price'],
    [/^(\d+)\s*صنف يحتاج مراجعة السعر$/, '$1 items need a price review'],
    [/^(\d+)\s*قسم$/, function (m) { return m[1] === '1' ? '1 section' : m[1] + ' sections'; }],
    [/^صنف:\s*(.+)$/, 'Item: $1'],
    [/^قسم:\s*(.+)$/, 'Section: $1'],
    [/^بانر:\s*(.+)$/, 'Banner: $1'],
    [/^معرض:\s*(.+)$/, 'Gallery: $1'],
    [/^صنف • ظاهر$/, 'Item • visible'],
    [/عروضنا \(Offers Experience\)$/, '🎁 Offers (Offers Experience)']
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
    var tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode: function (n) {
        return n.nodeType === 1 && (/^(SCRIPT|STYLE|CANVAS|SVG)$/.test(n.tagName) || n.hasAttribute('data-en')) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
      }
    });
    var n = tw.currentNode;
    while (n) {
      if (n.nodeType === 3) translateNode(n);
      else if (n.nodeType === 1 && n !== document.documentElement && n !== document.body) translateAttrs(n);
      n = tw.nextNode();
    }
  }

  function restore(root) {
    function restoreEntries(entries, node, write) {
      return entries.filter(function (item) {
        var el = item[node];
        if (!el.isConnected) return false;
        if (root && !root.contains(el)) return true;
        write(item);
        return false;
      });
    }
    texts = restoreEntries(texts, 'n', function (item) { item.n.nodeValue = item.orig; });
    attrs = restoreEntries(attrs, 'el', function (item) { item.el.setAttribute(item.name, item.orig); });
    (root || document).querySelectorAll('[data-ar]').forEach(function (el) { el.removeAttribute('data-ar'); });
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

  function paintToggle(b) {
    if (!b) return;
    var next = lang === 'en' ? 'ar' : 'en';
    b.textContent = next === 'en' ? 'EN' : 'ع';
    b.setAttribute('lang', next);
    b.setAttribute('dir', next === 'ar' ? 'rtl' : 'ltr');
    b.setAttribute('aria-label', next === 'en' ? 'Switch to English' : 'التبديل إلى العربية');
    b.setAttribute('title', next === 'en' ? 'English' : 'العربية');
  }

  var pendingLanguage = false;
  function paintToggles() {
    paintToggle(document.getElementById('langToggle'));
    paintToggle(document.getElementById('splashLangToggle'));
  }

  function flushLanguage() {
    if (!pendingLanguage) return;
    pendingLanguage = false;
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl';
    if (lang === 'ar') restore();
    document.dispatchEvent(new CustomEvent('anwar:lang', { detail: { lang: lang } }));
    if (lang === 'en') apply(document.body);
    syncOccasions();
  }

  function syncOccasions() {
    var frame = document.getElementById('occasionsFrame');
    if (frame && frame.contentWindow) frame.contentWindow.postMessage({ type: 'anwar:language', lang: lang }, location.origin);
  }

  function setLang(next, opts) {
    next = next === 'en' ? 'en' : 'ar';
    lang = next;
    paintToggles();
    pendingLanguage = true;
    var splash = document.getElementById('kioskStartOverlay');
    if (splash && !splash.classList.contains('hidden')) {
      var copy = splash.querySelector('.ks-content');
      copy.lang = next;
      copy.dir = next === 'en' ? 'ltr' : 'rtl';
      if (next === 'en') apply(copy); else restore(copy);
      // Start commits the new language before it reveals the covered menu.
    } else {
      flushLanguage();
    }
    if (!opts || !opts.silent) {
      var u = new URL(location.href);
      if (next === 'en') u.searchParams.set('lang', 'en'); else u.searchParams.delete('lang');
      history.replaceState(null, '', u.toString());
    }
  }

  /* A fresh load is always Arabic. The only thing that can open the site in
     English is an explicit ?lang=en in the URL: nothing is remembered between visits. */
  function initial() {
    var fromUrl = new URL(location.href).searchParams.get('lang');
    return fromUrl === 'en' || fromUrl === 'ar' ? fromUrl : 'ar';
  }

  function boot() {
    lang = initial();
    var b = document.createElement('button');
    b.id = 'langToggle';
    b.type = 'button';
    b.className = 'lang-toggle';
    var burger = document.getElementById('navMenuBtn');
    if (burger && burger.parentNode) burger.parentNode.insertBefore(b, burger.nextSibling);
    var lastFlip = -Infinity;
    function flip() {
      var now = performance.now();
      if (now - lastFlip < 400) return;
      lastFlip = now;
      setLang(lang === 'en' ? 'ar' : 'en');
    }
    b.addEventListener('click', flip);
    var splashToggle = document.getElementById('splashLangToggle');
    if (splashToggle) {
      splashToggle.addEventListener('click', flip);
      splashToggle.hidden = false;
    }
    if (lang === 'en') {
      document.documentElement.setAttribute('lang', 'en');
      document.documentElement.setAttribute('dir', 'ltr');
      apply(document.body);
    }
    paintToggles();
    observe();
    var frame = document.getElementById('occasionsFrame');
    if (frame) {
      frame.addEventListener('load', syncOccasions);
      syncOccasions();
    }
    if (window.parent !== window && new URL(location.href).searchParams.get('embed') === '1') {
      window.addEventListener('message', function (e) {
        if (e.origin !== location.origin || e.source !== window.parent || !e.data || e.data.type !== 'anwar:language') return;
        if ((e.data.lang === 'ar' || e.data.lang === 'en') && e.data.lang !== lang) setLang(e.data.lang, { silent: true });
      });
      try {
        var parentLang = window.parent.document.documentElement.lang;
        if ((parentLang === 'en' || parentLang === 'ar') && parentLang !== lang) setLang(parentLang, { silent: true });
      } catch (e) {}
    }
  }

  window.AnwarI18n = {
    setLang: setLang,
    flushLanguage: flushLanguage,
    get lang() { return lang; },
    t: function (ar) { return lang === 'en' ? (lookup(norm(ar)) || ar) : ar; },
    misses: misses,
    dict: DICT
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
