#!/usr/bin/env node
// حارس: كل ملف بيشاور عليه القالب بـstaticFile() لازم يكون موجود في public/.
// العيب اللي ضيّع اللوجو (قرار ٣٧٠): Chrome.tsx بيسحب media/logo.png والملف مكانش مرفوع.
// node qa/template_assets.mjs --template <مسار القالب>
import fs from 'node:fs';
import path from 'node:path';
const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const root = arg('--template');
if (!root) { console.error('لازم --template <مسار القالب>'); process.exit(2); }
if (!fs.existsSync(root)) { console.log(`مش منطبق — مفيش قالب في ${root}`); process.exit(3); }
const pub = path.join(root, 'public');
if (!fs.existsSync(pub)) { console.error(`القالب مالوش public/: ${pub}`); process.exit(1); }

const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p); }
    else if (/\.(tsx?|jsx?|mjs)$/.test(e.name)) files.push(p);
  }
})(path.join(root, 'src'));

const refs = new Map(); // ملف الـpublic → [مواضع الاستخدام]
const RE = /staticFile\(\s*['"`]([^'"`]+)['"`]\s*\)/g;
for (const f of files) {
  const text = fs.readFileSync(f, 'utf8');
  for (const m of text.matchAll(RE)) {
    const rel = m[1].replace(/^\/+/, '');
    if (/^https?:/.test(rel) || rel.includes('${')) continue; // روابط ومسارات ديناميكية مش شغل الحارس ده
    if (!refs.has(rel)) refs.set(rel, []);
    refs.get(rel).push(path.relative(root, f));
  }
}
if (refs.size === 0) { console.log('مش منطبق — القالب مفيش فيه أي staticFile() بمسار ثابت'); process.exit(3); }

const missing = [];
for (const [rel, where] of [...refs].sort()) {
  if (!fs.existsSync(path.join(pub, rel))) missing.push({ rel, where: [...new Set(where)] });
}
if (missing.length) {
  console.log(`FAIL  ${missing.length} ملف بيشاور عليه القالب ومش موجود في public/ (من ${refs.size} مرجع):`);
  for (const m of missing) console.log(`      · public/${m.rel}  ←  ${m.where.join(' · ')}`);
  process.exit(1);
}
console.log(`PASS  كل ${refs.size} ملف بيشاور عليهم القالب موجودين في public/`);
