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

  function log() { if (DEBUG) { try { console.log.apply(console, ['[menu-bot]'].concat([].slice.call(arguments))); } catch (e) {} } }

  /* ── 1. الوصول لداتا الموقع ───────────────────────────────────
     بنستورد نفس ملف firebase-app.js اللي الصفحة مستخدماه بالـ URL
     اللي في الـ DOM بالظبط، فالنسخة واحدة ومفيش تحميل تاني. */
  var appMod = null, appModUrl = '';
  function appModule() {
    if (appMod) return Promise.resolve(appMod);
    var tags = [].slice.call(document.querySelectorAll('script[src]'));
    var tag = tags.filter(function (t) { return /(^|\/)firebase-app\.js(\?|$)/.test(t.getAttribute('src') || ''); })[0];
    if (!tag) return Promise.reject(new Error('firebase-app.js مش موجود في الصفحة'));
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
      var s = 0;
      if (nn === nq) s = 100;
      else if (nq.length >= 3 && nn.indexOf(nq) !== -1) s = 70 + Math.min(20, nq.length);
      else {
        var nw = nn.split(' ');
        var hit = 0;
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

  /* ── 3. تجهيز الكتالوج من liveState ────────────────────────── */
  function catalog(st) {
    var cats = (st.categories || []).filter(function (c) { return c && c.displayType !== 'offers'; });
    var byCat = st.products || {};
    var items = [];
    cats.forEach(function (c) {
      (byCat[c.id] || []).forEach(function (p) {
        if (!p) return;
        items.push({ p: p, cat: c });
      });
    });
    return { cats: cats, items: items, offers: st.offers || [], hero: st.heroSettings || {} };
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

  function productLine(p) {
    var price = priceOf(p);
    return '• ' + (p.name || 'صنف') + (price ? ' — ' + price : '');
  }

  function catChip(c) { return { label: c.name || 'قسم', act: { type: 'category', id: c.id } }; }

  /* ── 4. الردود ─────────────────────────────────────────────── */
  var ORDER_WORDS = /(اطلب|اوردر|أوردر|طلب|توصيل|دليفري|ديليفري|عايز اشتري|اشتري)/;
  var GREET = /^(اهلا|أهلا|هلا|هاي|هالو|سلام|السلام عليكم|صباح|مساء|ازيك|ازاي حالك|هاي)/;
  var THANKS = /(شكرا|شكرًا|تسلم|ميرسي|thanks)/;
  var BYE = /(سلام|باي|مع السلامه|يلا باي)/;
  var ASK_CATS = /(عندكم ايه|عندكو ايه|الاقسام|اقسام|المنيو|منيو|القائمه|قائمه|بتعملوا ايه|في ايه|فيه ايه|كل حاجه|كل حاجة)/;
  var ASK_OFFERS = /(عروض|عرض|خصم|تخفيض|اوفر|offer)/;
  var ASK_BRANCH = /(فرع|فروع|عنوان|فين مكانكم|مكانكم|موقعكم|لوكيشن|بتواجدوا فين)/;
  var ASK_PHONE = /(رقم|تليفون|تلفون|موبايل|واتس|واتساب|كلمكم|اتصل)/;
  var ASK_HOURS = /(مواعيد|امتي بتفتحوا|امتى بتفتحوا|بتفتحوا|بتقفلوا|ساعات العمل|فاتحين)/;
  var ASK_CATER = /(كاترينج|كيترنج|مناسبات|افراح|أفراح|حفلات|بوفيه|عزيمه|عزومه)/;
  var ASK_PRICE = /(بكام|سعر|اسعار|أسعار|كام|price)/;
  var ASK_ALL = /(الاغلي|الأغلى|اغلي|ارخص|أرخص|اقل سعر|اكثر سعر)/;

  function reply(q, cat) {
    var st = cat, nq = norm(q), t = q.trim();
    var branches = ((st.hero.pages || {}).branches || {}).items || [];
    var catering = (st.hero.pages || {}).catering || {};
    var links = st.hero.drawerLinks || {};

    if (!t) return { text: 'اكتب اسم صنف أو قسم وأنا أقولك السعر والتفاصيل.' };

    if (GREET.test(nq) && nq.length < 25) {
      return { text: 'أهلاً بيك في ' + SITE_NAME + '. اسألني عن أي صنف أو سعر أو قسم، وأنا أرد من المنيو.', chips: startChips(st) };
    }
    if (THANKS.test(nq) && nq.length < 20) return { text: 'العفو. تحت أمرك في أي سؤال عن المنيو.' };
    if (BYE.test(nq) && nq.length < 20) return { text: 'مع السلامة.' };

    if (ORDER_WORDS.test(nq)) {
      var contact = [];
      if (links.phone) contact.push({ label: 'اتصال', act: { type: 'tel', value: links.phone } });
      if (links.whatsapp) contact.push({ label: 'واتساب', act: { type: 'wa', value: links.whatsapp } });
      return {
        text: 'أنا بشرح المنيو والأسعار بس، مش باخد أوردرات. للطلب كلم الفرع' + (links.phone ? ' على ' + links.phone : '') + (links.whatsapp ? ' أو ابعت واتساب' : '') + '.',
        chips: contact
      };
    }

    if (ASK_CATER.test(nq)) {
      var pk = (catering.packages || []).slice(0, 5);
      var oc = (catering.occasions || []).slice(0, 5);
      var out = ['الكاترينج عندنا للمناسبات.'];
      if (oc.length) out.push('المناسبات: ' + oc.map(function (o) { return o.title || o.name || ''; }).filter(Boolean).join('، ') + '.');
      if (pk.length) out.push('الباقات:\n' + pk.map(function (p) { return '• ' + (p.title || p.name || 'باقة') + (p.price ? ' — ' + money(p.price) : ''); }).join('\n'));
      if (catering.quoteText) out.push(catering.quoteText);
      var chips = [];
      if (links.whatsapp) chips.push({ label: 'اطلب عرض سعر', act: { type: 'waQuote', value: links.whatsapp } });
      return { text: out.join('\n\n'), chips: chips };
    }

    if (ASK_BRANCH.test(nq)) {
      if (!branches.length) {
        return { text: 'الفروع مش متسجلة في الصفحة دلوقتي.' + (links.phone ? ' كلمنا على ' + links.phone + '.' : ''), chips: contactChips(links) };
      }
      var lines = branches.slice(0, 6).map(function (b) {
        var nm = b.name || b.title || 'فرع';
        var ph = b.phone || b.tel || '';
        var ad = b.address || b.text || b.sub || '';
        return '• ' + nm + (ad ? ' — ' + ad : '') + (ph ? '\n   ' + ph : '');
      });
      return { text: 'الفروع:\n' + lines.join('\n'), chips: contactChips(links) };
    }

    if (ASK_PHONE.test(nq) && !ASK_PRICE.test(nq)) {
      if (!links.phone && !links.whatsapp) return { text: 'الأرقام مش متسجلة في الصفحة دلوقتي.' };
      return {
        text: 'أرقامنا:' + (links.phone ? '\n• تليفون: ' + links.phone : '') + (links.whatsapp ? '\n• واتساب: ' + links.whatsapp : ''),
        chips: contactChips(links)
      };
    }

    if (ASK_HOURS.test(nq)) {
      return {
        text: 'المواعيد مش متسجلة عندي في المنيو. كلم الفرع يتأكدلك.',
        chips: contactChips(links)
      };
    }

    if (ASK_OFFERS.test(nq)) {
      var offs = (st.offers || []).filter(function (o) { return o && o.visible !== false; });
      if (!offs.length) return { text: 'مفيش عروض متسجلة دلوقتي. الأقسام كلها موجودة، اسألني عن أي صنف.', chips: catChips(st, 4) };
      var ol = offs.slice(0, 8).map(function (o) {
        var nm = o.titleAr || o.titleEn || o.title || 'عرض';
        var pr = o.discountPrice ? money(o.discountPrice) : '';
        var old = o.originalPrice ? money(o.originalPrice) : '';
        return '• ' + nm + (pr ? ' — ' + pr : '') + (old ? ' (قبل الخصم ' + old + ')' : '');
      });
      return { text: 'العروض الحالية:\n' + ol.join('\n') };
    }

    /* قسم بالاسم؟ */
    var catHit = closest(st.cats, nq, function (c) { return c.name; });
    if (catHit && (ASK_PRICE.test(nq) === false || nq.length <= norm(catHit.name).length + 6)) {
      var prods = st.items.filter(function (x) { return x.cat.id === catHit.id; });
      if (prods.length) {
        var shown = prods.slice(0, 10);
        var head = (catHit.name || 'القسم') + ' فيه ' + prods.length + ' صنف:';
        var body = shown.map(function (x) { return productLine(x.p); }).join('\n');
        var more = prods.length > shown.length ? '\nوفيه ' + (prods.length - shown.length) + ' كمان في القسم.' : '';
        return { text: head + '\n' + body + more, chips: [{ label: 'افتح القسم', act: { type: 'category', id: catHit.id } }] };
      }
    }

    /* صنف بالاسم؟ */
    var prodHit = closest(st.items, nq, function (x) { return x.p.name; });
    if (prodHit) {
      var p = prodHit.p;
      var txt = (p.name || 'الصنف') + '\nالسعر: ' + (priceOf(p) || 'مش متسجل') + '\nالقسم: ' + (prodHit.cat.name || '');
      if (p.description) txt += '\n' + p.description;
      return { text: txt, chips: [{ label: 'افتح القسم', act: { type: 'category', id: prodHit.cat.id } }] };
    }

    /* أغلى/أرخص في قسم أو في المنيو */
    if (ASK_ALL.test(nq)) {
      var pool = st.items;
      var poolCat = closest(st.cats, nq, function (c) { return c.name; });
      if (poolCat) pool = pool.filter(function (x) { return x.cat.id === poolCat.id; });
      var priced = pool.filter(function (x) { return Number(x.p.price) > 0; });
      if (priced.length) {
        var sorted = priced.slice().sort(function (a, b) { return Number(a.p.price) - Number(b.p.price); });
        var pick = /(اغلي|الأغلى|اكثر)/.test(nq) ? sorted[sorted.length - 1] : sorted[0];
        return { text: (/(اغلي|الأغلى|اكثر)/.test(nq) ? 'الأغلى' : 'الأرخص') + ' عندنا: ' + pick.p.name + ' — ' + priceOf(pick.p) + (poolCat ? ' (في ' + poolCat.name + ')' : '') };
      }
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
        return { text: 'لقيت ' + hits.length + ':\n' + hits.slice(0, 8).map(function (x) { return productLine(x.p) + ' (' + x.cat.name + ')'; }).join('\n') };
      }
    }

    return {
      text: 'مش لاقي «' + t + '» في المنيو. جرّب اسم قسم أو صنف، أو اسألني «الأقسام».',
      chips: catChips(st, 4)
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
    chips.push({ label: 'الكاترينج', act: { type: 'ask', text: 'الكاترينج' } });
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
        '<div class="anwar-bot-title"><strong>مساعد ' + SITE_NAME + '</strong><span>بيرد من المنيو بس</span></div>' +
        '<button type="button" class="anwar-bot-close" aria-label="اقفل">×</button>' +
      '</div>' +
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
    if (act.type === 'waQuote') {
      var msg = 'طلب عرض سعر — كاترينج';
      window.open('https://wa.me/' + String(act.value).replace(/\D/g, '') + '?text=' + encodeURIComponent(msg), '_blank', 'noopener');
    }
  }

  function ask(text) {
    bubble(text, 'user');
    setChips([]);
    typing(true);
    appModule().then(function (m) {
      var st = m.liveState || {};
      var cat = catalog(st);
      if (!cat.cats.length && !cat.items.length) {
        typing(false);
        bubble('المنيو لسه بيحمّل عندي. استنى ثانية وجرّب تاني.');
        return;
      }
      var out = reply(text, cat);
      typing(false);
      bubble(out.text, 'bot');
      setChips(out.chips);
    }).catch(function (err) {
      typing(false);
      log(err);
      bubble('مش قادر أوصل لداتا المنيو دلوقتي. جرّب تحدّث الصفحة.');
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
    if (!greeted) {
      greeted = true;
      bubble('أهلاً بيك في ' + SITE_NAME + '. اسألني عن أي صنف أو سعر أو قسم.', 'bot');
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
    aiAvailable: aiAvailable
  };
})();

