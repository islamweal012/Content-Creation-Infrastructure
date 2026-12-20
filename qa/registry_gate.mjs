#!/usr/bin/env node
// ٣٦٥ — سلامة الـB-roll قرار بشري، مش تخمين بكسل: كل لقطة مستخدمة لازم ALLOW باسم مراجع وتاريخ
// node qa/registry_gate.mjs --clips id1,id2 [--file Library/clips/registry.csv]
// exit 0 = كلهم ALLOW بمراجع · 1 = فيه BLOCK/غير مسجل/ALLOW بدون مراجع · 3 = مش منطبق (مفيش قائمة)
import fs from 'node:fs';
const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const clips = String(arg('--clips') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
if (!clips.length) { console.log('مش منطبق  — مفيش --clips (مش عارفين اللقطات المستخدمة)'); process.exit(3); }
const f = arg('--file') ?? 'Library/clips/registry.csv';
if (!fs.existsSync(f)) { console.log('مش منطبق  — مفيش registry.csv'); process.exit(3); }
const lines = fs.readFileSync(f, 'utf8').trim().split('\n');
const head = lines[0].split(',');
const rows = lines.slice(1).map((l) => {
  // CSV بسيط مع دعم حقل مقتبس واحد
  const out = []; let cur = '', q = false;
  for (let i = 0; i < l.length; i++) {
    const c = l[i];
    if (c === '"') { q = !q; continue; }
    if (c === ',' && !q) { out.push(cur); cur = ''; continue; }
    cur += c;
  }
  out.push(cur);
  return Object.fromEntries(head.map((h, i) => [h.trim(), (out[i] ?? '').trim()]));
});
let fail = 0;
for (const c of clips) {
  const r = rows.find((x) => x.md5 === c || x.canonical === c || (x.aliases || '').split('|').includes(c));
  if (!r) { console.log(`FAIL  ${c}: مش موجود في السجل — ممنوع الاستخدام قبل التسجيل`); fail++; continue; }
  if (r.status !== 'ALLOW') { console.log(`FAIL  ${c}: ${r.status} — ${String(r.reason || '').slice(0, 80)}`); fail++; continue; }
  const reviewer = String(r.reason || '').match(/راجعه:\s*([^·]+)·\s*([^·.]+)/);
  if (!reviewer) { console.log(`FAIL  ${c}: ALLOW بدون مراجع وتاريخ — ممنوع`); fail++; continue; }
  console.log(`PASS  ${c}: ALLOW · راجعه ${reviewer[1].trim()} · ${reviewer[2].trim()}`);
}
console.log(fail ? `\n${fail} لقطة مرفوضة من ${clips.length}` : `\nكل اللقطات (${clips.length}) مسجلة ALLOW بمراجع`);
process.exitCode = fail ? 1 : 0;
