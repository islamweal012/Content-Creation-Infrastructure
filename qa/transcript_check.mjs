#!/usr/bin/env node
// بوابة التفريغ — مفيش شطر يسقط (ERR-A-26: شطر كامل سقط من دعاء الكرب)
// v2: مطابقة متسامحة — تطبيع + مسافة تحرير ≤٢، عشان إملاء الـASR مايبقاش فشل.
// الشطر: ≥٨٠٪ من كلماته اتطابقت = PASS · أقل من ٥٠٪ = FAIL حقيقي (الكلام مش موجود).
// الاستخدام: node qa/transcript_check.mjs --script script.txt --transcript t.txt [--min 0.8] [--hard 0.5]
import {readFileSync} from 'node:fs';

const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const scriptPath = arg('--script'), tPath = arg('--transcript');
const minCov = Number(arg('--min', '0.8'));
const hardCov = Number(arg('--hard', '0.5'));
if (!scriptPath || !tPath) { console.error('لازم --script و --transcript'); process.exit(2); }

const norm = (s) => s
  .replace(/[\u064B-\u0652\u0670\u0640]/g, '')   // تشكيل + تطويل
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/[ئ]/g, 'ي').replace(/[ؤ]/g, 'و')
  .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
  .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
  .replace(/[^\p{L}\p{N}\s]/gu, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const lev = (a, b) => {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 99;
  let prev = Array.from({length: b.length + 1}, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] !== b[j - 1] ? 1 : 0));
    }
    prev = cur;
  }
  return prev[b.length];
};

const trWords = [...new Set(norm(readFileSync(tPath, 'utf8')).split(' ').filter(Boolean))];

const sentences = readFileSync(scriptPath, 'utf8')
  .split(/[\n.؟!]+/)
  .map((x) => x.trim())
  .filter((x) => x.length > 2);

let fail = 0, warn = 0;
const allUnmatched = [];
sentences.forEach((s, i) => {
  const words = norm(s).split(' ').filter((w) => w.length > 1);
  if (!words.length) return;
  const unmatched = words.filter((w) => !trWords.some((t) => lev(w, t) <= 2));
  const hit = words.length - unmatched.length;
  const cov = hit / words.length;
  const ok = cov >= minCov;
  const hard = cov < hardCov;
  if (hard) fail++; else if (!ok) warn++;
  allUnmatched.push(...unmatched);
  const tag = hard ? 'FAIL' : ok ? 'PASS' : 'WARN';
  console.log(`${tag}  شطر ${i + 1}: تغطية ${(cov * 100).toFixed(0)}% (${hit}/${words.length})`
    + (unmatched.length ? ` · غير مطابق: ${unmatched.join(' ')}` : '')
    + ` — ${s.slice(0, 50)}`);
});
console.log(`\nالملخص: ${sentences.length - fail - warn}/${sentences.length} شطر ≥${(minCov * 100).toFixed(0)}%`
  + ` · أقل من ${(hardCov * 100).toFixed(0)}%: ${fail}`
  + ` · كلمات غير مطابقة: ${allUnmatched.length}`);
if (allUnmatched.length) console.log('الكلمات غير المطابقة:', [...new Set(allUnmatched)].slice(0, 40).join(' · '));
process.exitCode = fail === 0 ? 0 : 1;
