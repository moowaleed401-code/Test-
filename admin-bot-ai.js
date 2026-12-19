/* ══════════════════════════════════════════════════════════════
   admin-bot-ai.js — جيميني عبر Firebase AI Logic (الطبقة المجانية)
   ──────────────────────────────────────────────────────────────
   - بيستخدم Gemini Developer API عن طريق Firebase AI Logic،
     من غير أي مفتاح في الصفحة ومن غير حساب فواتير (خطة Spark).
   - الحدود اللي تحت منقولة من Google AI Studio → Rate Limit
     لمشروع anwar-lebanon-test على الطبقة المجانية (ديسمبر 2026).
   - العدّاد بيتحفظ في المتصفح (localStorage) لكل يوم.
   ══════════════════════════════════════════════════════════════ */

const SDK_VERSION = '12.5.0';
const MODEL = 'gemini-3.5-flash-lite';
/* مفتاح الموقع (عام) لمزوّد Fraud Defense في App Check */
const APPCHECK_SITE_KEY = '6Led4UEuAAAAAAu6kF9t2sbp4SGReLGMPEkN3MWi';

/* ── المسار البديل: Gemini API مباشرة ────────────────────────────
   App Check بيرفض توكن المتصفحات اللي سكور reCAPTCHA بتاعها منخفض
   (بروفايل جديد، حماية تتبع في Firefox، متصفح آلي)، وبعد أول رفض
   بيثروتل البروفايل 24 ساعة — يعني الموديل بيقف خالص عند ناس حقيقية.
   المسار ده من غير App Check خالص. المفتاح ظاهر في الصفحة، فمقيد على
   دومين الموقع (HTTP referrer) وعلى Gemini API بس. */
/* المفتاح مش في الريبو خالص: بيتقري وقت التشغيل من مستند الإعدادات في
   Firestore (siteSettings/ai، حقل directKey). القراءة عامة زي باقي بيانات
   الموقع، والكتابة للأدمن بس. تدوير المفتاح بقى تعديل بيانات مش نشر. */
/* الرابط بيتحسب وقت الحاجة عشان FIREBASE_CONFIG معرّف بعد الجزء ده في الملف */
function directDocUrl() {
  return 'https://firestore.googleapis.com/v1/projects/' + FIREBASE_CONFIG.projectId +
    '/databases/(default)/documents/siteSettings/ai?key=' + FIREBASE_CONFIG.apiKey;
}
var DIRECT_KEY = '';
async function loadDirectKey() {
  if (DIRECT_KEY) return DIRECT_KEY;
  try {
    var r = await fetch(directDocUrl(), { method: 'GET' });
    if (!r.ok) return '';
    var j = await r.json();
    var f = (j && j.fields) || {};
    var v = f.directKey && f.directKey.stringValue;
    if (v && typeof v === 'string' && v.length > 20) DIRECT_KEY = v;
  } catch (e) { /* الشبكة أو الصلاحيات: البوت بيرجع للقواعد */ }
  return DIRECT_KEY;
}
/* أسماء الموديلات بالترتيب: لو الاسم الأول مش متاح للمفتاح بنجرّب اللي بعده
   بدل ما البوت يقف على 404. */
const DIRECT_MODELS = ['gemini-3.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.0-flash'];
const DIRECT_BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';
var LAST_PATH = 'none';

/* نفس إعدادات المشروع اللي في firebase-app.js — لازم تفضل مطابقة */
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAKl1UlS80cxOAtGTsbtR_x-IB_oVemPk8',
  authDomain: 'anwar-lebanon-test.firebaseapp.com',
  projectId: 'anwar-lebanon-test',
  storageBucket: 'anwar-lebanon-test.firebasestorage.app',
  messagingSenderId: '917879638065',
  appId: '1:917879638065:web:46bf57a63d4ef8a55d6d10'
};

/* الحدود الحقيقية للطبقة المجانية (Google AI Studio → Rate Limit) */
export const LIMITS = {
  model: MODEL,
  rpm: 15,          // طلبات في الدقيقة
  tpm: 250000,      // توكن في الدقيقة (إدخال)
  rpd: 500,         // طلبات في اليوم
  source: 'https://aistudio.google.com/app/rate-limit'
};

const STORE = 'anwarBotUsage1';

function dayKey(d) {
  d = d || new Date();
  return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
}

export function readUsage() {
  var empty = { day: dayKey(), count: 0, tokens: 0, minute: [], lastAt: 0 };
  try {
    var u = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (!u || u.day !== dayKey()) return empty;
    u.minute = (u.minute || []).filter(function (t) { return Date.now() - t < 60000; });
    return u;
  } catch (e) { return empty; }
}

function writeUsage(u) {
  try { localStorage.setItem(STORE, JSON.stringify(u)); } catch (e) {}
}

function noteRequest(tokens) {
  var u = readUsage();
  u.count += 1;
  u.tokens += (tokens || 0);
  u.lastAt = Date.now();
  u.minute.push(Date.now());
  u.minute = u.minute.filter(function (t) { return Date.now() - t < 60000; });
  writeUsage(u);
  return u;
}

export function usageState() {
  var u = readUsage();
  var perMin = u.minute.length;
  return {
    day: u.count,
    tokens: u.tokens,
    minute: perMin,
    limits: LIMITS,
    dayLeft: Math.max(0, LIMITS.rpd - u.count),
    minLeft: Math.max(0, LIMITS.rpm - perMin),
    dayPct: Math.min(100, Math.round((u.count / LIMITS.rpd) * 100)),
    minPct: Math.min(100, Math.round((perMin / LIMITS.rpm) * 100))
  };
}

/* الحد اليومي بيتجدد نص الليل بتوقيت المحيط الهادي */
export function resetIn() {
  var now = new Date();
  var ptMs = now.getTime() + (now.getTimezoneOffset() * 60000) + (-8 * 3600000);
  var pt = new Date(ptMs);
  var next = new Date(pt.getTime());
  next.setUTCHours(24, 0, 0, 0);
  var mins = Math.max(1, Math.round((next.getTime() - pt.getTime()) / 60000));
  var h = Math.floor(mins / 60), m = mins % 60;
  if (h <= 0) return m + ' دقيقة';
  return h + ' ساعة' + (m ? ' و' + m + ' دقيقة' : '');
}

var aiPromise = null;
var AC_STARTED = false;
var AC_INST = null;
var AC_FAILED = false;
var AC_LAST_ERR = '';
function loadAI() {
  if (aiPromise) return aiPromise;
  aiPromise = (async function () {
    var mods = await Promise.all([
      import('https://www.gstatic.com/firebasejs/' + SDK_VERSION + '/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/' + SDK_VERSION + '/firebase-ai.js'),
      import('https://www.gstatic.com/firebasejs/' + SDK_VERSION + '/firebase-app-check.js')
    ]);
    var appMod = mods[0], aiMod = mods[1];
    var app = appMod.getApps().filter(function (a) { return a.name === 'anwar-bot-ai'; })[0]
      || appMod.initializeApp(FIREBASE_CONFIG, 'anwar-bot-ai');
    /* App Check بمفتاح Fraud Defense (reCAPTCHA Enterprise) — مطلوب لطلبات Firebase AI Logic.
       بنحاول كذا مرة لأن سكريبت reCAPTCHA ممكن ميكونش اتحمّل في أول لحظة، والطلب من غيره بيرجع 401 */
    /* سكربت reCAPTCHA (recaptcha.google.com) بيتحمّل متأخر على شبكات الموبايل
       وبيتمنع خالص مع حماية التتبع في Firefox. من غير توكن App Check كل
       طلبات Firebase AI Logic بترجع 401، فبنستنى السكربت، وبنحاول كتير،
       ولو فشل بنسجّل السبب عشان البوت يقول الحقيقة بدل «مش فاهم». */
    try {
      var acMod = mods[2];
      var tok = null;
      for (var acTry = 0; acTry < 2; acTry++) {
        try {
          if (!AC_INST) {
            AC_INST = acMod.initializeAppCheck(app, {
              provider: new acMod.ReCaptchaEnterpriseProvider(APPCHECK_SITE_KEY),
              isTokenAutoRefreshEnabled: true
            });
          }
          tok = await acMod.getToken(AC_INST, false);
          if (tok) { AC_FAILED = false; break; }
        } catch (e) {
          AC_LAST_ERR = String((e && e.message) || e);
        }
        await new Promise(function (r) { setTimeout(r, 400); });
      }
      if (!tok) { AC_FAILED = true; if (!AC_LAST_ERR) AC_LAST_ERR = 'no App Check token'; }
    } catch (e) { AC_FAILED = true; AC_LAST_ERR = String((e && e.message) || e); }
    var ai = aiMod.getAI(app, { backend: new aiMod.GoogleAIBackend() });
    return { aiMod: aiMod, ai: ai };
  })();
  return aiPromise;
}

function directBody(opts, prompt, hist) {
  var body = { contents: [] };
  hist.forEach(function (h) {
    body.contents.push({ role: (h.role === 'model' || h.role === 'bot') ? 'model' : 'user', parts: [{ text: String(h.text) }] });
  });
  body.contents.push({ role: 'user', parts: [{ text: prompt }] });
  if (opts.systemText) body.systemInstruction = { parts: [{ text: String(opts.systemText) }] };
  var gc = {
    temperature: (opts.temperature === undefined ? 0.2 : opts.temperature),
    maxOutputTokens: opts.maxTokens || 600
  };
  if (opts.json) gc.responseMimeType = 'application/json';
  body.generationConfig = gc;
  return body;
}

/* المسار المباشر: fetch عادي، من غير Firebase ومن غير App Check. */
async function askDirect(opts, prompt, hist) {
  await loadDirectKey();
  if (!DIRECT_KEY) return { ok: false, error: 'direct-no-key', usage: usageState() };
  var r = null, t = '';
  for (var mi = 0; mi < DIRECT_MODELS.length; mi++) {
    try {
      r = await fetch(DIRECT_BASE + DIRECT_MODELS[mi] + ':generateContent?key=' + encodeURIComponent(DIRECT_KEY), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(directBody(opts, prompt, hist))
      });
    } catch (e) {
      return { ok: false, error: 'direct-net', detail: String((e && e.message) || e).slice(0, 160), usage: usageState() };
    }
    if (r.ok) break;
    t = '';
    try { t = String(await r.text()).replace(/\s+/g, ' ').slice(0, 200); } catch (e) {}
    if (r.status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(t)) {
      return { ok: false, limited: 'quota', error: 'direct-quota', detail: t, usage: usageState() };
    }
    /* 404 = الاسم مش متاح للمفتاح ده: جرّب اللي بعده. غيره وقفة. */
    if (r.status !== 404) return { ok: false, error: 'direct-' + r.status, detail: t, usage: usageState() };
  }
  if (!r || !r.ok) return { ok: false, error: 'direct-' + ((r && r.status) || 'none'), detail: t, usage: usageState() };
  var j = null;
  try { j = await r.json(); } catch (e) { return { ok: false, error: 'direct-json', usage: usageState() }; }
  var cand = (j && j.candidates && j.candidates[0]) || {};
  var parts = (cand.content && cand.content.parts) || [];
  var text = parts.map(function (p) { return p.text || ''; }).join('').trim();
  if (!text) return { ok: false, error: 'direct-empty', detail: String(cand.finishReason || ''), usage: usageState() };
  var um = (j && j.usageMetadata) || {};
  noteRequest((um.promptTokenCount || 0) + (um.candidatesTokenCount || 0));
  return { ok: true, text: text, path: 'direct', usage: usageState() };
}

/* المحاولة الأولى: Firebase AI Logic (من غير مفتاح في الصفحة). */
async function askFirebase(opts, prompt, hist) {
  var loaded;
  try {
    loaded = await loadAI();
  } catch (e) {
    return { ok: false, error: 'firebase-unavailable', detail: String((e && e.message) || e).slice(0, 160), usage: usageState() };
  }
  var aiMod = loaded.aiMod;
  var gen = {
    temperature: (opts.temperature === undefined ? 0.2 : opts.temperature),
    maxOutputTokens: opts.maxTokens || 600
  };
  if (opts.json) gen.responseMimeType = 'application/json';
  var cfg = { model: MODEL, generationConfig: gen };
  if (opts.systemText) cfg.systemInstruction = opts.systemText;
  var model = aiMod.getGenerativeModel(loaded.ai, cfg);

  try {
    var res;
    if (hist.length) {
      /* محادثة متعددة الأدوار: الموديل بيشوف اللي قبله بدل ما السياق
         يتلزق كنص في آخر السؤال. */
      var chat = model.startChat({
        history: hist.map(function (h) {
          return { role: (h.role === 'model' || h.role === 'bot') ? 'model' : 'user', parts: [{ text: String(h.text) }] };
        })
      });
      res = await chat.sendMessage(prompt);
    } else {
      res = await model.generateContent(prompt);
    }
    var text = ((res.response && res.response.text()) || '').trim();
    var um = (res.response && res.response.usageMetadata) || {};
    noteRequest((um.promptTokenCount || 0) + (um.candidatesTokenCount || 0));
    return { ok: true, text: text, path: 'firebase', usage: usageState() };
  } catch (e) {
    var msg = String((e && e.message) || e);
    if (/429|quota|RESOURCE_EXHAUSTED|rate limit|exhausted/i.test(msg)) {
      return { ok: false, limited: 'quota', error: msg, usage: usageState() };
    }
    /* «appcheck» بس لما توكن App Check نفسه يكون فشل. أي 401 تاني (مفتاح،
       حصة، موديل) بيرجع بسببه الحقيقي عشان الرسالة ما تدّعيش سبب غلط. */
    if (AC_FAILED) {
      return { ok: false, error: 'appcheck', detail: AC_LAST_ERR || msg, usage: usageState() };
    }
    if (/401|UNAUTHENTICATED/i.test(msg)) {
      return { ok: false, error: 'auth401', detail: msg.slice(0, 160), usage: usageState() };
    }
    return { ok: false, error: msg, usage: usageState() };
  }
}

/* الواجهة اللي البوتات بتناديها: Firebase الأول، وبعدين المباشر.
   الكوتة مستثناة (المشروع خلص حده فعلاً)، أي سبب تاني بيجرّب المباشر
   عشان البوت ما يقولش «مش قادر أفهم» والمشكلة أصلاً في طبقة التحقق. */
export async function askGemini(opts) {
  var before = usageState();
  if (before.dayLeft <= 0) return { ok: false, limited: 'day', usage: before };
  if (before.minLeft <= 0) return { ok: false, limited: 'minute', usage: before };

  var prompt = String(opts.question || '') + (opts.contextText ? '\n\n' + opts.contextText : '');
  var hist = (opts.history || []).filter(function (h) { return h && h.text; });

  /* الترتيب: المفتاح المباشر الأول لما يكون متظبط، لأن App Check بيرفض
     متصفحات كتير وبياخد ثواني قبل ما يفشل. Firebase AI Logic يبقى شبكة
     الأمان. لو مفيش مفتاح، Firebase هو المسار الوحيد. */
  await loadDirectKey();
  if (DIRECT_KEY) {
    var dir = await askDirect(opts, prompt, hist);
    if (dir && dir.ok) { LAST_PATH = 'direct'; return dir; }
    var fb2 = await askFirebase(opts, prompt, hist);
    if (fb2 && fb2.ok) {
      LAST_PATH = 'firebase';
      try { console.info('[anwar-bot] direct path failed (' + ((dir && dir.error) || '?') + ') — answer served by Firebase AI Logic'); } catch (e) {}
      return fb2;
    }
    if (fb2 && fb2.limited) return fb2;
    LAST_PATH = 'none';
    return {
      ok: false,
      error: 'model-unreachable',
      detail: ((dir && (dir.error || dir.limited)) || 'direct-failed') + ' / ' + ((fb2 && fb2.error) || 'firebase-failed'),
      usage: usageState()
    };
  }

  var fb = await askFirebase(opts, prompt, hist);
  LAST_PATH = (fb && fb.ok) ? 'firebase' : 'firebase';
  return fb;
}

export function aiDiag() {
  return { appCheckFailed: AC_FAILED, appCheckError: AC_LAST_ERR, model: MODEL, directConfigured: !!DIRECT_KEY, lastPath: LAST_PATH };
}
