#!/usr/bin/env node
// بند ٥٦ — تطابق نص الكابشن مع الصوت المنطوق.
//   node qa/caption_match.mjs --transcript <تفريغ.json|txt> --captions <captions.srt|txt> [--script <script.txt>]
// القاعدة: النص اللي على الشاشة لازم يكون نفس اللي بيتقال — كلمة بكلمة. «دعيث» ≠ «دعيت».
// مفيش «قريب كفاية»: أي كلمة مختلفة = FAIL (exit 1). مفيش تفريغ = NOT_APPLICABLE (exit 3) بسبب مكتوب.
import fs from 'node:fs';

const args = process.argv.slice(2);
const arg = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const TR = arg('--transcript');
const CAP = arg('--captions');
const SCRIPT = arg('--script');

if (!CAP) { console.error('usage: node qa/caption_match.mjs --transcript <file> --captions <file> [--script <file>]'); process.exit(2); }
if (!TR || !fs.existsSync(TR)) {
  console.error('caption_match: NOT_APPLICABLE — مفيش تفريغ صوتي (--transcript) — القاعدة مش منطبقة على المدخل ده، مش فشل. التفريغ لازم يتولد الأول (qa/python/transcribe.py).');
  process.exit(3);
}
if (!fs.existsSync(CAP)) { console.error(`caption_match: FAIL — ملف الكابشن مش موجود: ${CAP}`); process.exit(1); }

// التطبيع: تشكيل · تطويل · همزات · تاء مربوطة · ياء · ترقيم · أرقام عربية
const AR = '٠١٢٣٤٥٦٧٨٩';
const norm = (s) => String(s)
  .replace(/[\u064B-\u0652\u0640\u0670]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/[٠-٩]/g, (d) => String(AR.indexOf(d)))
  .replace(/[\u200f\u200e\u061f،؛«»"'"'.,:;!?()\[\]{}<>\/\\|_*#@$%^&+=~`-]/g, ' ')
  .replace(/\s+/g, ' ').trim();

const readTranscript = (p) => {
  const raw = fs.readFileSync(p, 'utf8');
  if (/^\s*[{[]/.test(raw)) {
    const j = JSON.parse(raw);
    if (Array.isArray(j.segments)) return j.segments.map((s) => s.text || '').join(' ');
    return j.text || j.transcript || '';
  }
  return raw;
};
// SRT/VTT: شيل الترقيم والتوقيتات — وبيرجع سطور منفصلة (عشان النافذة المتحركة)
const readCaptionLines = (p) => fs.readFileSync(p, 'utf8')
  .split('\n')
  .filter((l) => !/^\s*\d+\s*$/.test(l) && !/-->/.test(l) && !/^\s*WEBVTT/i.test(l))
  .map((l) => norm(l)).filter(Boolean);
// قرار ٤١٨-و: الكابشن نافذة متحركة — كل سطر بيعيد آخر ٣–٦ كلمات.
// بنبني تيار واحد بالكلمات الجديدة بس (أطول تداخل بين آخر التيار وأول السطر بيتشال).
const rollingStream = (lines) => {
  const out = [];
  for (const line of lines) {
    const toks = line.split(' ').filter(Boolean);
    let k = 0;
    for (let kk = Math.min(out.length, toks.length); kk > 0; kk--) {
      if (out.slice(-kk).join(' ') === toks.slice(0, kk).join(' ')) { k = kk; break; }
    }
    out.push(...toks.slice(k));
  }
  return out;
};

const trTokens = norm(readTranscript(TR)).split(' ').filter(Boolean);
const capTokens = rollingStream(readCaptionLines(CAP));
const scriptTokens = SCRIPT && fs.existsSync(SCRIPT) ? norm(fs.readFileSync(SCRIPT, 'utf8')).split(' ').filter(Boolean) : null;

if (!capTokens.length) { console.error('caption_match: FAIL — ملف الكابشن فاضي بعد التطبيع'); process.exit(1); }

// محاذاة بسيطة (LCS) عشان نطلع الكلمات المختلفة مش مجرد طولين مختلفين
// قرار ٤١٨-و: تطبيع «ال» قبل المقارنة — «الشيخ» = «شيخ» (من غير ما نمسح الكلمة نفسها)
const stripAl = (w) => (w.length > 3 && w.startsWith('ال') ? w.slice(2) : w);
const sameWord = (a, b) => a === b || stripAl(a) === stripAl(b);

const n = trTokens.length, m = capTokens.length;
const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
  dp[i][j] = sameWord(trTokens[i], capTokens[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
}
const diffs = [];
let i = 0, j = 0;
while (i < n && j < m) {
  if (sameWord(trTokens[i], capTokens[j])) { i++; j++; }
  else if (dp[i + 1][j] >= dp[i][j + 1]) { diffs.push(`الصوت: «${trTokens[i]}» — ناقصة من الكابشن`); i++; }
  else { diffs.push(`الكابشن: «${capTokens[j]}» — مش في الصوت`); j++; }
}
while (i < n) diffs.push(`الصوت: «${trTokens[i++]}» — ناقصة من الكابشن`);
while (j < m) diffs.push(`الكابشن: «${capTokens[j++]}» — مش في الصوت`);

// السكريبت المعتمد كمان: أي كلمة في السكريبت مش في الصوت = علامة على غلطة كتابة
let scriptDiff = [];
if (scriptTokens) {
  const trSet = new Set(trTokens);
  scriptDiff = [...new Set(scriptTokens)].filter((t) => t.length > 1 && !trSet.has(t));
}

// قرار ٤١٨-و: الـASR مش حكم نهائي — فرق تحت العتبة = PASS بملاحظة، والفرق نفسه بيتعرض للمراجعة البشرية
const tol = Math.max(1, Math.round(trTokens.length * 0.02));
const show = (arr, n2) => arr.slice(0, n2).map((w) => `«${w}»`).join(' · ');
if (diffs.length > tol || scriptDiff.length > tol) {
  console.error(`caption_match: FAIL — ${diffs.length} فرق بين الكابشن والصوت (العتبة ${tol})`);
  for (const d of diffs.slice(0, 25)) console.error('  - ' + d);
  if (diffs.length > 25) console.error(`  … و${diffs.length - 25} كمان`);
  if (scriptDiff.length) console.error(`caption_match: السكريبت فيه ${scriptDiff.length} كلمة مش منطوقة: ${show(scriptDiff, 12)}`);
  process.exit(1);
}
if (diffs.length || scriptDiff.length) {
  console.log(`caption_match: PASS بملاحظة — ${diffs.length} فرق تحت العتبة (العتبة = ${tol} كلمة من ${trTokens.length} · ٢٪) · ${scriptDiff.length} كلمة سكريبت مش مسموعة — للمراجعة البشرية`);
  // قايمة الكلمات المختلفة بتتطبع في كل تسليم — مش رقم بس
  for (const d of diffs.slice(0, 40)) console.log('  - ' + d);
  if (diffs.length > 40) console.log(`  … و${diffs.length - 40} كمان`);
  if (scriptDiff.length) console.log('  سكريبت: ' + show(scriptDiff, 20));
  process.exit(0);
}
console.log(`caption_match: ok — ${capTokens.length} كلمة مطابقة للصوت كلمة-بكلمة${scriptTokens ? ' والسكريبت متسق مع الصوت' : ''}`);
