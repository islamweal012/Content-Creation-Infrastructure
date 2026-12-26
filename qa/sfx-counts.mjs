#!/usr/bin/env node
// يقرا ملفات SFX التلاتة ويحدّث سطر الأعداد في Library/counts.md.
// بيفشل بـexit 1 لو المجموع مش ٣٢٣ (قرار ٢٨٤: ٣٢١ + قرار ٥٢٦: صفّي Mixkit في PR #56).
import fs from 'node:fs';
const en2ar = (n) => String(n).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
const files = {
  allowed: 'qa/sfx-allowed.csv',
  contextual: 'qa/sfx-contextual.csv',
  blocked: 'qa/sfx-blocked.csv',
};
const count = (f) => {
  const t = fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '').trim();
  return t.split('\n').filter((l) => l.trim()).length - 1; // ناقص الهيدر
};
const c = {};
for (const [k, f] of Object.entries(files)) c[k] = count(f);
const total = c.allowed + c.contextual + c.blocked;
const line = `| **أصوات SFX (مسموح · سياقي · ممنوع)** | **${en2ar(c.allowed)} · ${en2ar(c.contextual)} · ${en2ar(c.blocked)} = ${en2ar(total)}** |`;
let md = fs.readFileSync('Library/counts.md', 'utf8');
if (!/^\| \*\*أصوات SFX.*$/m.test(md)) {
  md = md.replace(/^(\| \*\*الأخطاء المسجلة\*\* \|.*)$/m, `$1\n${line}`);
} else {
  md = md.replace(/^\| \*\*أصوات SFX.*$/m, line);
}
fs.writeFileSync('Library/counts.md', md);
console.log(JSON.stringify({ ...c, total }));
if (total !== 323) {
  console.error(`SFX total ${total} != 323`);
  process.exit(1);
}
