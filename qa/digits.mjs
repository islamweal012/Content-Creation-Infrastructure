#!/usr/bin/env node
// بوابة الأرقام — [0-9٠-٩۰-۹] مع استثناء صيغ التاريخ (ERR-V-43)
// الاستخدام: node qa/digits.mjs --text "..." | --file captions.txt
import {readFileSync} from 'node:fs';

const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
let text = arg('--text');
const file = arg('--file');
if (!text && file) text = readFileSync(file, 'utf8');
if (!text) { console.error('لازم --text أو --file'); process.exit(2); }

const AR = '0-9\u0660-\u0669\u06F0-\u06F9';
const NUM = `[${AR}]+`;
const MONTHS = '(?:يناير|فبراير|مارس|أبريل|ابريل|مايو|يونيو|يوليو|أغسطس|اغسطس|سبتمبر|أكتوبر|اكتوبر|نوفمبر|ديسمبر|محرم|صفر|ربيع الأول|ربيع الآخر|جمادى الأولى|جمادى الآخرة|رجب|شعبان|رمضان|شوال|ذو القعدة|ذو الحجة)';

// نطاقات التاريخ: نافذة حوالين اسم الشهر + الصيغ الرقمية + عام/سنة
const ranges = [];
const monthRe = new RegExp(MONTHS, 'g');
let mm;
while ((mm = monthRe.exec(text)) !== null) {
  // قبل اسم الشهر: أرقام اليوم/الشهر كلها · بعده: سنة ٤ أرقام بس (مش رقم حديث)
  ranges.push([Math.max(0, mm.index - 25), mm.index, 'all']);
  ranges.push([mm.index + mm[0].length, Math.min(text.length, mm.index + mm[0].length + 8), 'year4']);
}
for (const re of [new RegExp(`${NUM}(?:\\s*[-–/]\\s*${NUM}){1,2}`, 'g'), new RegExp(`(?:عام|سنة|سنه)\\s*${NUM}`, 'g'), new RegExp(`${NUM}\\s*(?:هـ|هجري|هجرية|م|ميلادي|ميلادية)`, 'g')]) {
  let m;
  while ((m = re.exec(text)) !== null) ranges.push([m.index, m.index + m[0].length, 'all']);
}

// دمج وتطبيق من الآخر للأول
ranges.sort((a, b) => a[0] - b[0]);
const merged = [];
for (const r of ranges) {
  const last = merged[merged.length - 1];
  if (last && r[0] <= last[1] && last[2] === r[2]) last[1] = Math.max(last[1], r[1]);
  else merged.push([...r]);
}
let stripped = text;
for (let i = merged.length - 1; i >= 0; i--) {
  const [s, e] = merged[i];
  const chunk = stripped.slice(s, e);
  const cleaned = merged[i][2] === 'year4' ? chunk.replace(new RegExp(`[${AR}]{4}`, 'g'), '⟨ت⟩') : chunk.replace(new RegExp(NUM, 'g'), '⟨ت⟩');
  stripped = stripped.slice(0, s) + cleaned + stripped.slice(e);
}

const digits = stripped.match(new RegExp(NUM, 'g')) || [];
const dates = (stripped.match(/⟨ت⟩/g) || []).length;
console.log(`${digits.length === 0 ? 'PASS' : 'FAIL'}  أرقام غير تاريخية: ${digits.length}${digits.length ? ' → ' + digits.join(' · ') : ''}`);
console.log(`      أرقام اتقرت كتاريخ واستُثنيت: ${dates}`);
process.exitCode = digits.length === 0 ? 0 : 1;
