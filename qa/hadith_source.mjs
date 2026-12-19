#!/usr/bin/env node
// بوابة مصدر الحديث (قرار ١٠ + قرار ٥٦ + قرار ١١٨): المصدر على الشاشة لازم يكون
// من القائمة المسموحة، والقائمة نفسها بتتقرا من المكتبة مش متحفوظة في الكود.
// الاستخدام: node qa/hadith_source.mjs --file <spec.json|نص> [--text "..."]
import fs from 'node:fs';
import { readChecklist } from './lib/checklist.mjs';

const argv = process.argv.slice(2);
const get = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };

// ١) القائمة المسموحة من المكتبة: بند كارت الحديث في checklist.md (قرار ١٠/٢٣٤)
const chk = readChecklist();
const cardItem = chk.split('\n').find((l) => l.includes('كارت الحديث') && l.includes('رواه'));
if (!cardItem) { console.error('BLOCK: مش لاقي بند كارت الحديث في Library/checklist.md'); process.exit(1); }
const allowed = new Set([...cardItem.matchAll(/رواه\s+([^\s».،]+)/g)].map((m) => m[1].replace(/[«»"]/g, '')));
if (allowed.size === 0) { console.error('BLOCK: القائمة المسموحة طلعت فاضية من المكتبة'); process.exit(1); }

// ٢) نص الفيديو: من ملف أو من --text
let text = get('--text') || '';
const f = get('--file');
if (f) {
  const raw = fs.readFileSync(f, 'utf8');
  if (f.endsWith('.json')) {
    const j = JSON.parse(raw);
    const walk = (v) => Array.isArray(v) ? v.map(walk).join('\n')
      : v && typeof v === 'object' ? Object.values(v).map(walk).join('\n')
      : typeof v === 'string' ? v : '';
    text += '\n' + walk(j);
  } else text += '\n' + raw;
}
if (!text.trim()) { console.error('BLOCK: مفيش نص للفحص'); process.exit(1); }

// ٣) كل «رواه X» لازم يكون X في القائمة
const found = [...text.matchAll(/رواه\s+([^\s».،()«»"]+)/g)].map((m) => m[1]);
const bad = [...new Set(found)].filter((s) => !allowed.has(s));
const errs = [];
if (found.length === 0) errs.push('مفيش مصدر «رواه …» على الكارت — التوثيق إلزامي (قرار ٤٥)');
for (const b of bad) errs.push(`مصدر ممنوع على الشاشة: «رواه ${b}» — المسموح بس: ${[...allowed].map((a) => 'رواه ' + a).join(' / ')} (قرار ١٠ + ٥٦)`);
// ٤) رقم حديث على الشاشة ممنوع (قرار ١٠)
const num = text.match(/رواه\s+[^\s».،]+[^\n]{0,12}?\d{2,5}/);
if (num) errs.push(`رقم حديث على الشاشة: ${num[0].slice(0, 40)} (قرار ١٠)`);

if (errs.length) { console.error('BLOCK\n' + errs.join('\n')); process.exit(1); }
console.log(`ok: sources=${[...new Set(found)].join(',')} allowed=${[...allowed].join(',')}`);
