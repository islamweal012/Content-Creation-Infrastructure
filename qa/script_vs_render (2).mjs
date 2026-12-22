#!/usr/bin/env node
// بند جديد (٢٢ ديسمبر ٢٠٢٦، قرار ٣٨٣) — النص المعتمد مقابل الكابشن المحروق.
// الفكرة: الملف اللي اتكتب في السكريبت ممكن يكون صح، واللي على الشاشة غلط. لازم الاتنين يتقارنوا.
// الاستخدام: node qa/script_vs_render.mjs --script script.txt --render render.txt
// الخروج: 0 = مطابق · 1 = فيه اختلاف · 3 = مش منطبق (مفيش سطور موقّتة في الرندر)
import fs from 'node:fs';

const args = process.argv.slice(2);
const arg = (k, d = null) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const SCRIPT = arg('--script'), RENDER = arg('--render'), MAXP = Number(arg('--max-print', '10'));
if (!SCRIPT || !RENDER) { console.error('usage: node qa/script_vs_render.mjs --script s.txt --render r.txt'); process.exit(2); }
if (!fs.existsSync(SCRIPT)) { console.error('script_vs_render: FAIL — ملف السكريبت مش موجود: ' + SCRIPT); process.exit(1); }
if (!fs.existsSync(RENDER)) { console.error('script_vs_render: FAIL — ملف الرندر مش موجود: ' + RENDER); process.exit(1); }

const norm = (s) => String(s)
  .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[ئ]/g, 'ي').replace(/[ؤ]/g, 'و')
  .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
  .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const toks = (s) => norm(s).split(' ').filter(Boolean);

const renderLines = fs.readFileSync(RENDER, 'utf8').split('\n')
  .map((l) => l.match(/^\s*\[(\d+(?:\.\d+)?)\]\s*(.+)$/))
  .filter(Boolean)
  .map((m) => ({ t: Number(m[1]), text: m[2].trim(), toks: toks(m[2]) }))
  .filter((l) => l.toks.length);
if (!renderLines.length) { console.log('مش منطبق  — ملف الرندر مفيش فيه سطور موقّتة «[ثانية] النص»'); process.exit(3); }

// السكريبت: أسطر، مع استثناء أسطر الميتاداتا وكروت الحديث ([كارت: ...]) لأنها مش كابشن منطوق
const scriptLines = fs.readFileSync(SCRIPT, 'utf8').split('\n')
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith('#') && !/^\[كارت/.test(l) && !/^نص الكابشن/.test(l));

const R = [];
renderLines.forEach((l) => l.toks.forEach((w) => R.push({ w, line: l })));
const S = [];
scriptLines.forEach((l, i) => toks(l).forEach((w) => S.push({ w, line: i + 1 })));

const n = S.length, m = R.length;
const d = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
for (let i = 1; i <= n; i++) for (let k = 1; k <= m; k++) {
  d[i][k] = S[i - 1].w === R[k - 1].w ? d[i - 1][k - 1] + 1 : Math.max(d[i - 1][k], d[i][k - 1]);
}
const keep = new Set();
let i = n, k = m;
while (i > 0 && k > 0) {
  if (S[i - 1].w === R[k - 1].w) { keep.add(i - 1); i--; k--; }
  else if (d[i - 1][k] >= d[i][k - 1]) i--; else k--;
}
const missing = S.filter((x, idx) => !keep.has(idx));
console.log(`script_vs_render: ${scriptLines.length} سطر سكريبت (${n} كلمة) · ${renderLines.length} سطر رندر (${m} كلمة)`);
console.log(`كلمات في السكريبت مش على الشاشة: ${missing.length}`);
missing.slice(0, MAXP).forEach((x) => console.log(`  · «${x.w}» (سطر سكريبت ${x.line})`));
if (missing.length > MAXP) console.log(`  … و${missing.length - MAXP} كلمة كمان`);
console.log(missing.length ? `FAIL — ${missing.length} كلمة في النص المعتمد مش موجودة على الشاشة` : 'PASS — النص المعتمد مطابق للمحروق');
process.exitCode = missing.length ? 1 : 0;
