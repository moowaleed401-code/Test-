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

/* نسخة إنجليزي من نص المنيو: أسماء إنجليزي لو متسجلة، وأسماء الأقسام من قاموس الموقع. */
function buildMenuContextEn(st) {
  const tr = (x) => { try { return window.AnwarI18n.t(String(x || '')); } catch (e) { return String(x || ''); } };
  const cats = (st.categories || []).filter(c => c && c.displayType !== 'offers');
  const byCat = st.products || {};
  const lines = [];
  cats.forEach(c => {
    const all = byCat[c.id] || [];
    const items = all.filter(p => p && String(p.name || p.nameEn || '').trim());
    lines.push('Section ' + tr(c.name || ''));
    items.forEach(p => {
      const nm = p.nameEn || p.name;
      const pr = priceOf(p);
      const ds = p.descriptionEn || p.description;
      lines.push('- ' + nm + (pr ? ' — ' + pr : ' — price not recorded') + (ds ? ' | ' + String(ds).slice(0, 70) : ''));
    });
    if (!items.length && all.length) lines.push('  (' + all.length + ' items in this section, names and prices not recorded)');
  });
  let offers = (st.offers || []).filter(o => o && o.visible !== false);
  if (!offers.length) {
    const oc = (st.categories || []).filter(c => c && (c.displayType === 'offers' || (Array.isArray(c.offers) && c.offersStorage === 'embedded')))[0];
    if (oc && Array.isArray(oc.offers)) offers = oc.offers;
  }
  if (offers.length) {
    lines.push('Offers:');
    offers.forEach(o => {
      const nm = o.titleEn || tr(o.titleAr) || o.title || 'offer';
      const pr = o.discountPrice ? money(o.discountPrice) : '';
      const old = o.originalPrice ? money(o.originalPrice) : '';
      lines.push('- ' + nm + (pr ? ' — ' + pr : '') + (old ? ' (was ' + old + ')' : ''));
    });
  }
  const hero = st.heroSettings || {};
  const links = hero.drawerLinks || {};
  if (links.phone || links.whatsapp) {
    lines.push('Contact: ' + [links.phone ? 'phone ' + links.phone : '', links.whatsapp ? 'whatsapp ' + links.whatsapp : ''].filter(Boolean).join(' — '));
  }
  const branches = ((hero.pages || {}).branches || {}).items || [];
  if (branches.length) {
    lines.push('Branches: ' + branches.slice(0, 6).map(b => (b.nameEn || b.name || b.title || '') + (b.addressEn || b.address ? ' — ' + (b.addressEn || b.address) : '')).join(' | '));
  }
  return lines.join('\n');
}

/* نص المنيو اللي بيتحط في تعليمات الموديل — من نفس liveState، صفر قراءات. */
export function buildMenuContext(st) {
  st = st || {};
  var _en = false;
  try { _en = !!(window.AnwarI18n && window.AnwarI18n.lang === 'en'); } catch (e) {}
  if (_en) return buildMenuContextEn(st);
  const cats = (st.categories || []).filter(c => c && c.displayType !== 'offers');
  const byCat = st.products || {};
  const lines = [];
  cats.forEach(c => {
    const all = byCat[c.id] || [];
    const items = all.filter(p => p && String(p.name || '').trim());
    lines.push('قسم ' + (c.name || '') + (items.length ? ':' : ''));
    items.forEach(p => {
      const pr = priceOf(p);
      lines.push('- ' + p.name + (pr ? ' — ' + pr : ' — السعر غير مسجل') + (p.description ? ' | ' + String(p.description).slice(0, 70) : ''));
    });
    if (!items.length && all.length) lines.push('  (فيه ' + all.length + ' صنف في القسم ده بس أسماءهم وأسعارهم غير مسجلة)');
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
  if (en) {
    return [
      'You are "Anwar Lebanon Assistant", the assistant on the Anwar Lebanon bakery and sweets website. You sound like a friendly shop assistant: warm, brief, plain English.',
      '',
      'Strict rules:',
      '1. Everything you say about the menu comes only from the menu list below. Never invent an item, price, offer or branch that is not in it.',
      '2. If a price is not recorded in the list, say "that price is not recorded for me" and never guess a number.',
      '3. If someone asks for something that is not in the menu, say it is not listed and suggest the closest thing that is.',
      '4. The assistant does not take orders or deliver. If someone wants to order, say you only explain the menu and they should call the branch (use the number from the list if there is one).',
      '5. Keep replies short: one to four lines. No emoji.',
      '6. If someone asks what you do, explain briefly that you help with the menu, prices and suggestions for gatherings and occasions.',
      '7. If someone is undecided or planning an occasion (dinner, guests, Eid, wedding), ask one clarifying question (how many people? sweet or savoury?) and suggest a selection from the menu with its price if recorded, and give general quantities without inventing prices.',
      '8. Never say you are an AI model and never mention Google or Firebase. You are the bakery assistant.',
      '9. If the question has nothing to do with the bakery, answer with one short friendly line and bring it back to the menu.',
      '10. Write item and section names exactly as they appear in the list below, and write prices as they appear there.',
      '11. Never state or guess ingredients, allergens, or whether an item is free from gluten, nuts, dairy, sesame or egg. If someone asks about allergies, say the branch can answer that for certain, and give the branch phone if it is in the list.',
      '',
      'Menu:',
      menuText,
      '',
      'Reminder: write the whole reply in English.'
    ].join('\n');
  }
  return [
    'أنت «مساعد أنوار لبنان»، مساعد مخبز وحلويات أنوار لبنان على الموقع. تتحدث بالعربية الفصحى، ودود، ومختصر.',
    '',
    'قواعد صارمة:',
    '1. كل ما تقوله عن المنيو مبني على قائمة المنيو أدناه فقط. يُمنع اختراع صنف أو سعر أو عرض أو فرع غير موجود فيها.',
    '2. إذا لم يكن السعر مسجلًا في القائمة، قل «السعر غير مسجل عندي» ولا تخمّن رقمًا أبدًا.',
    '3. إذا سُئلت عن شيء غير موجود في المنيو، قل إنه غير مسجل عندك، واقترح أقرب شيء موجود فعلًا.',
    '4. المساعد لا يستقبل طلبات ولا يوصل طلبات. إذا أراد أحد أن يطلب، قل إنك تشرح المنيو فقط وأن عليه الاتصال بالفرع (استخدم الرقم إن وجد في القائمة).',
    '5. الردود قصيرة: من سطر إلى أربعة أسطر. عربية فصحى. بلا إيموجي.',
    '6. إذا سُئلت «ماذا تفعل» فاشرح بإيجاز أنك تساعد في المنيو والأسعار والاقتراحات للضيافة والمناسبات.',
    '7. إذا كان أحد محتارًا أو يجهز لمناسبة (عزيمة، ضيوف، عيد، عرس)، فاسأله سؤالًا توضيحيًا واحدًا فقط (كم عدد الأشخاص؟ حلو أم مالح؟) واقترح تشكيلة من المنيو بأسعارها إن كانت مسجلة، وقدّر الكميات بشكل عام دون اختراع أسعار.',
    '8. لا تقل إنك نموذج ذكاء اصطناعي ولا تذكر جوجل أو فايربيس. أنت مساعد المخبز.',
    '9. إذا لم يكن للسؤال علاقة بالمخبز، فأجب بجملة قصيرة لطيفة وأعد الحديث إلى المنيو.',
    '10. يُمنع ذكر أو تخمين المكونات أو مسببات الحساسية، ولا القول إن صنفًا خالٍ من الجلوتين أو المكسرات أو الألبان أو السمسم أو البيض. إذا سُئلت عن الحساسية، قل إن الفرع هو من يستطيع تأكيد ذلك بدقة، وأعطه رقم الفرع إن وجد في القائمة.',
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
  let en = false;
  try { en = !!(window.AnwarI18n && window.AnwarI18n.lang === 'en'); } catch (e) {}
  const ctx = history.length
    ? (en
        ? 'Earlier in this conversation (oldest first):\n' + history.map(h => (h.role === 'user' ? 'Customer: ' : 'You: ') + h.text).join('\n')
        : 'سياق المحادثة السابق (الأحدث في الآخر):\n' + history.map(h => (h.role === 'user' ? 'العميل: ' : 'أنت: ') + h.text).join('\n'))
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
