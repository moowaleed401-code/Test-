/* ══════════════════════════════════════════════════════════════
   menu-bot-ai.js — طبقة Gemini لبوت المنيو (بتستخدم نفس محرك
   admin-bot-ai.js: نفس مفتاح App Check، نفس الموديل، نفس العدّاد)
   ──────────────────────────────────────────────────────────────
   • askMenu(question, liveState) بترجع { ok, text, limited, usage }
   • المنيو كله بيتحط في تعليمات الموديل، فمفيش اختراع أسعار.
   • لو فشلت (شبكة/كوتة/App Check) بترجع ok:false والبوت بيرجع للقواعد.
   ══════════════════════════════════════════════════════════════ */
import { askGemini, usageState, LIMITS, resetIn } from './admin-bot-ai.js?v=5';

const CURRENCY = 'درهم';

function money(v) { return (v === null || v === undefined || v === '') ? '' : String(v) + ' ' + CURRENCY; }

function priceOf(p) {
  if (p && Array.isArray(p.sizePrices) && p.sizePrices.length) {
    return p.sizePrices.map(s => (s.name ? s.name + ' ' : '') + money(s.price)).join(' / ');
  }
  return money(p && p.price);
}

/* نص المنيو اللي بيتحط في تعليمات الموديل — من نفس liveState، صفر قراءات. */
export function buildMenuContext(st) {
  st = st || {};
  const cats = (st.categories || []).filter(c => c && c.displayType !== 'offers');
  const byCat = st.products || {};
  const lines = [];
  cats.forEach(c => {
    const all = byCat[c.id] || [];
    const items = all.filter(p => p && String(p.name || '').trim());
    lines.push('قسم ' + (c.name || '') + (items.length ? ':' : ''));
    items.forEach(p => {
      const pr = priceOf(p);
      lines.push('- ' + p.name + (pr ? ' — ' + pr : ' — السعر مش متسجل') + (p.description ? ' | ' + String(p.description).slice(0, 70) : ''));
    });
    if (!items.length && all.length) lines.push('  (فيه ' + all.length + ' صنف في القسم ده بس أسماءهم وأسعارهم مش متسجلة)');
  });
  let offers = (st.offers || []).filter(o => o && o.visible !== false);
  if (!offers.length) {
    const oc = (st.categories || []).filter(c => c && (c.displayType === 'offers' || (Array.isArray(c.offers) && c.offersStorage === 'embedded')))[0];
    if (oc && Array.isArray(oc.offers)) offers = oc.offers;
  }
  if (offers.length) {
    lines.push('العروض:');
    offers.forEach(o => {
      const nm = o.titleAr || o.titleEn || o.title || 'عرض';
      const pr = o.discountPrice ? money(o.discountPrice) : '';
      const old = o.originalPrice ? money(o.originalPrice) : '';
      lines.push('- ' + nm + (pr ? ' — ' + pr : '') + (old ? ' (قبل الخصم ' + old + ')' : ''));
    });
  }
  const hero = st.heroSettings || {};
  const links = hero.drawerLinks || {};
  if (links.phone || links.whatsapp) {
    lines.push('التواصل: ' + [links.phone ? 'تليفون ' + links.phone : '', links.whatsapp ? 'واتساب ' + links.whatsapp : ''].filter(Boolean).join(' — '));
  }
  const branches = ((hero.pages || {}).branches || {}).items || [];
  if (branches.length) {
    lines.push('الفروع: ' + branches.slice(0, 6).map(b => (b.name || b.title || '') + (b.address ? ' — ' + b.address : '')).join(' | '));
  }
  return lines.join('\n');
}

export function buildSystem(menuText) {
  var en = false;
  try { en = !!(window.AnwarI18n && window.AnwarI18n.lang === 'en'); } catch (e) {}
  var langRule = en
    ? 'LANGUAGE: the visitor is reading the site in English. Answer in natural, everyday English. Keep item names, section names and prices exactly as they are in the menu below; everything around them is English.'
    : '';
  return [
    langRule,
    'أنت «مساعد أنوار لبنان»، مساعد مخبز وحلويات أنوار لبنان على الموقع. بتتكلم مصري، ودود، ومختصر.',
    '',
    'قواعد صارمة:',
    '1. كل كلامك عن المنيو مبني على قائمة المنيو اللي تحت بس. ممنوع تخترع صنف أو سعر أو عرض أو فرع مش موجود فيها.',
    '2. لو السعر مش متسجل في القائمة، قول «السعر مش متسجل عندي» ومتخمنش رقم أبدًا.',
    '3. لو سألوك عن حاجة مش في المنيو، قول مش متسجلة عندك، واقترح أقرب حاجة موجودة فعلًا.',
    '4. البوت مش بياخد أوردرات ولا توصيل. لو طلب حد يطلب، قول إنك بتشرح المنيو بس وسيبه يكلم الفرع (استخدم الرقم لو موجود في القائمة).',
    '5. الردود قصيرة: من سطر لـ٤ سطور. عربي مصري. من غير إيموجي.',
    '6. لو حد بيسأل «بتعمل إيه» اشرح بإيجاز إنك بتساعد في المنيو والأسعار والاقتراحات للضيافة والمناسبات.',
    '7. لو حد محتار أو بيجهز مناسبة (عزومة، ضيوف، عيد، فرح)، اسأله سؤال توضيحي واحد بس (كام نفر؟ حلو ولا مالح؟) واقترح تشكيلة من المنيو بأسعارها لو متسجلة، وقدّر الكميات بشكل عام من غير ما تخترع أسعار.',
    '8. متقولش إنك موديل ذكاء اصطناعي ولا تذكر جوجل أو فايربيس. أنت مساعد المخبز.',
    '9. لو السؤال ملوش علاقة بالمخبز، رد بجملة قصيرة لطيفة ورجّع الكلام للمنيو.',
    '',
    'قائمة المنيو:',
    menuText
  ].join('\n');
}

/* آخر أدوار المحادثة — عشان «وبكام؟» تعرف هي بتتكلم عن إيه.
   askGemini بيبعت سؤال واحد، فبنمرر السياق في contextText. */
let history = [];

export async function askMenu(question, st) {
  const menuText = buildMenuContext(st);
  const ctx = history.length
    ? 'سياق المحادثة قبل كده (الأحدث آخر حاجة):\n' + history.map(h => (h.role === 'user' ? 'العميل: ' : 'أنت: ') + h.text).join('\n')
    : '';
  const r = await askGemini({
    question: String(question || ''),
    systemText: buildSystem(menuText),
    contextText: ctx
  });
  if (r && r.ok && r.text) {
    history.push({ role: 'user', text: String(question || '') });
    history.push({ role: 'bot', text: String(r.text) });
    if (history.length > 8) history = history.slice(-8);
  }
  return r;
}

export function resetHistory() { history = []; }

export { usageState, LIMITS, resetIn };
