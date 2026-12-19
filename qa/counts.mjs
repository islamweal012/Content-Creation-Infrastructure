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
const lastDec = decs.length; // عدد القرارات المسجلة (مش آخر رقم — بعد التنظيف بقى فيه فراغات في الترقيم)
// توزيع حالات القرارات (void/partial/superseded/merged) — بيتحسب من الصفوف نفسها، مفيش رقم بالإيد
const rowLines = log.split('\n').filter((l) => /^\| \d+ \|/.test(l));
const tally = { void: 0, partial: 0, superseded: 0, merged: 0 };
for (const r of rowLines) {
  for (const k of Object.keys(tally)) {
    if (new RegExp('status:\\s*\\*{0,2}' + k).test(r)) tally[k]++;
  }
}
const ledger = JSON.parse(fs.readFileSync('qa/failure_ledger.json', 'utf8'));
const errs = ledger.rows.length;

let md = fs.readFileSync('Library/counts.md', 'utf8');
md = md.replace(/(بنود البوابة السارية\*\* \| \*\*)[٠-٩0-9]+/, `$1${en2ar(items)}`);
md = md.replace(/(القرارات المسجلة\*\* \| \*\*)[٠-٩0-9]+/, `$1${en2ar(lastDec)}`);
md = md.replace(/(الأخطاء المسجلة\*\* \| \*\*)[٠-٩0-9]+/, `$1${en2ar(errs)}`);
const statusLine = `| **حالة القرارات (ملغي · جزئي · مستبدل · مدموج)** | **${en2ar(tally.void)} · ${en2ar(tally.partial)} · ${en2ar(tally.superseded)} · ${en2ar(tally.merged)}** |`;
if (/^\| \*\*حالة القرارات.*$/m.test(md)) {
  md = md.replace(/^\| \*\*حالة القرارات.*$/m, statusLine);
} else {
  md = md.replace(/^(\| \*\*القرارات المسجلة\*\* \|.*)$/m, `$1\n${statusLine}`);
}
md = md.replace(/(\*\*آخر قرار:\*\* )[٠-٩0-9]+/, `$1${en2ar(lastDec)}`);
fs.writeFileSync('Library/counts.md', md);
console.log(JSON.stringify({ items, decisions: lastDec, errors: errs, status: tally }));
