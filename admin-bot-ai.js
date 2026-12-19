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
      for (var acTry = 0; acTry < 8; acTry++) {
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
        await new Promise(function (r) { setTimeout(r, 900); });
      }
      if (!tok) { AC_FAILED = true; if (!AC_LAST_ERR) AC_LAST_ERR = 'no App Check token'; }
    } catch (e) { AC_FAILED = true; AC_LAST_ERR = String((e && e.message) || e); }
    var ai = aiMod.getAI(app, { backend: new aiMod.GoogleAIBackend() });
    return { aiMod: aiMod, ai: ai };
  })();
  return aiPromise;
}

export async function askGemini(opts) {
  var before = usageState();
  if (before.dayLeft <= 0) return { ok: false, limited: 'day', usage: before };
  if (before.minLeft <= 0) return { ok: false, limited: 'minute', usage: before };

  var loaded = await loadAI();
  var aiMod = loaded.aiMod;
  var gen = {
    temperature: (opts.temperature === undefined ? 0.2 : opts.temperature),
    maxOutputTokens: opts.maxTokens || 600
  };
  if (opts.json) gen.responseMimeType = 'application/json';
  var cfg = { model: MODEL, generationConfig: gen };
  if (opts.systemText) cfg.systemInstruction = opts.systemText;
  var model = aiMod.getGenerativeModel(loaded.ai, cfg);

  var prompt = String(opts.question || '') + (opts.contextText ? '\n\n' + opts.contextText : '');
  try {
    var res;
    var hist = (opts.history || []).filter(function (h) { return h && h.text; });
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
    return { ok: true, text: text, usage: usageState() };
  } catch (e) {
    var msg = String((e && e.message) || e);
    if (/429|quota|RESOURCE_EXHAUSTED|rate limit|exhausted/i.test(msg)) {
      return { ok: false, limited: 'quota', error: msg, usage: usageState() };
    }
    if (AC_FAILED || /401|UNAUTHENTICATED|app.?check|recaptcha/i.test(msg)) {
      return { ok: false, error: 'appcheck', detail: AC_LAST_ERR || msg, usage: usageState() };
    }
    return { ok: false, error: msg, usage: usageState() };
  }
}

export function aiDiag() { return { appCheckFailed: AC_FAILED, appCheckError: AC_LAST_ERR, model: MODEL }; }
