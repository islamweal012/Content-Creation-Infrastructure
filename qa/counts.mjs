#!/usr/bin/env node
// يولّد أرقام Library/counts.md من الملفات نفسها. مفيش رقم بيتكتب بالإيد.
import fs from 'node:fs';
const ar2en = (s) => s.replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c));
const en2ar = (n) => String(n).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);

// بنود البوابة: أرقام مرقّمة جوه الـ٩ مجموعات (من غير الموشن/SFX والنسخة القصيرة)
const chk = ar2en(fs.readFileSync('Library/checklist.md', 'utf8'));
const groups = ['المحتوى والشرع', 'النص والكابشن', 'الفيديو والرندرة', 'الصوت', 'الهوية واللوجو', 'النشر والمنصات', 'الخواتم حسب', 'التواصل والتسليم'];
let items = 0;
for (const g of groups) {
  const i = chk.indexOf('### ' + g);
  if (i < 0) continue;
  const rest = chk.slice(i + 4);
  const j = rest.indexOf('\n### ');
  const k = rest.indexOf('\n## ');
  const end = Math.min(j < 0 ? rest.length : j, k < 0 ? rest.length : k);
  const seg = rest.slice(0, end);
  const nums = new Set([...seg.matchAll(/^(\d+)\. /gm)].map((m) => m[1]));
  items += nums.size;
}
const logFiles = ['Library/decisions-log.md', ...fs.readdirSync('Library/decisions').filter(f => f.endsWith('.md')).map(f => 'Library/decisions/' + f)];
const log = logFiles.map(f => ar2en(fs.readFileSync(f, 'utf8'))).join('\n');
const decs = [...log.matchAll(/^\| (\d+) \|/gm)].map((m) => Number(m[1]));
const lastDec = decs.length ? Math.max(...decs) : 0;
const ledger = JSON.parse(fs.readFileSync('qa/failure_ledger.json', 'utf8'));
const errs = ledger.rows.length;

let md = fs.readFileSync('Library/counts.md', 'utf8');
md = md.replace(/(بنود البوابة السارية\*\* \| \*\*)[٠-٩0-9]+/, `$1${en2ar(items)}`);
md = md.replace(/(القرارات المسجلة\*\* \| \*\*)[٠-٩0-9]+/, `$1${en2ar(lastDec)}`);
md = md.replace(/(الأخطاء المسجلة\*\* \| \*\*)[٠-٩0-9]+/, `$1${en2ar(errs)}`);
fs.writeFileSync('Library/counts.md', md);
console.log(JSON.stringify({ items, decisions: lastDec, errors: errs }));
