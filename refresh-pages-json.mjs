/* يجدد pages.json — النسخة الثابتة اللي بتفتح بيها صفحات الفروع/المناسبات/تابعنا
   قبل ما بيانات فايرستور توصل. الملف ده نسخة من مستند siteSettings/hero (حقل pages)
   وبيتقرأ مرة واحدة عند التشغيل، فلو الأب/الأم عدّلوا الصفحات من لوحة التحكم
   لازم الملف يتجدد وينزل مع أول نشر بعد التعديل.
   التشغيل قبل كل نشر:  node refresh-pages-json.mjs
   المصدر هو نفس المستند اللي الموقع بيقراه، قراءة عامة زي الموقع بالظبط. */
import { writeFileSync } from 'node:fs';

const KEY = 'AIzaSyAKl1UlS80cxOAtGTsbtR_x-IB_oVemPk8'; // مفتاح الويب العام اللي في firebase-app.js
const URL = `https://firestore.googleapis.com/v1/projects/anwar-lebanon-test/databases/(default)/documents/siteSettings/hero?key=${KEY}`;

function decode(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('timestampValue' in v) return v.timestampValue;
  if ('nullValue' in v) return null;
  if ('mapValue' in v) return decodeFields(v.mapValue.fields || {});
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decode);
  if ('referenceValue' in v) return v.referenceValue;
  if ('geoPointValue' in v) return v.geoPointValue;
  return null;
}
function decodeFields(fields) {
  const out = {};
  for (const k of Object.keys(fields)) out[k] = decode(fields[k]);
  return out;
}

const res = await fetch(URL);
if (!res.ok) { console.error('فايرستور رجع', res.status); process.exit(1); }
const doc = await res.json();
const pages = decode((doc.fields || {}).pages);
if (!pages || typeof pages !== 'object') { console.error('مفيش حقل pages في المستند'); process.exit(1); }
const has = (x) => Array.isArray(x) && x.length > 0;
const s = pages.social || {}, b = pages.branches || {}, c = pages.catering || {};
if (!(has(b.items) || has(c.occasions) || has(c.packages) || has(s.gallery))) {
  console.error('الصفحات فاضية في فايرستور — مش بنكتب ملف فاضي'); process.exit(1);
}
writeFileSync('pages.json', JSON.stringify({ asOf: new Date().toISOString(), pages }) + '\n');
console.log('pages.json اتجدد:', Object.keys(pages).join(', '), '| asOf', new Date().toISOString());
