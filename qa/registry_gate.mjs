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
const INVALID = new Set(['', 'unknown', '-', 'n/a', 'na', 'none', 'غير معروف', 'غير محدد']);
const isValidVal = (v) => {
  const s = String(v ?? '').trim();
  return s.length > 0 && !INVALID.has(s.toLowerCase());
};

function parseCsvLine(l) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < l.length; i++) {
    const c = l[i];
    if (q) {
      if (c === '"') {
        if (l[i + 1] === '"') { cur += '"'; i++; }
        else q = false;
      } else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out;
}

const lines = fs.readFileSync(f, 'utf8').trim().split(/\r?\n/);
const head = parseCsvLine(lines[0]).map((h) => h.trim());
const rows = lines.slice(1).map((l) => {
  const vals = parseCsvLine(l);
  return Object.fromEntries(head.map((h, i) => [h, (vals[i] ?? '').trim()]));
});

function getProof(r) {
  // أ) أعمدة التوثيق الصريحة: verified_by + verified_at
  if (isValidVal(r.verified_by) && isValidVal(r.verified_at)) {
    return { who: String(r.verified_by).trim(), when: String(r.verified_at).trim(), src: 'verified_by/verified_at' };
  }
  // ب) الصيغة القديمة داخل reason: راجعه: <الاسم> · <التاريخ>
  const reviewer = String(r.reason || '').match(/راجعه:\s*([^·]+)·\s*([^·.]+)/);
  if (reviewer && isValidVal(reviewer[1]) && isValidVal(reviewer[2])) {
    return { who: reviewer[1].trim(), when: reviewer[2].trim(), src: 'reason' };
  }
  // ج) مخطط registry.csv الحي: basis + (library_copy_date || date)
  const dt = isValidVal(r.library_copy_date) ? String(r.library_copy_date).trim() : String(r.date ?? '').trim();
  if (isValidVal(r.basis) && isValidVal(dt)) {
    return { who: String(r.basis).trim(), when: dt, src: 'basis/date' };
  }
  return null;
}

let fail = 0;
for (const c of clips) {
  const matches = rows.filter((x) => x.md5 === c || x.canonical === c || (x.aliases || '').split('|').includes(c));
  if (!matches.length) { console.log(`FAIL  ${c}: مش موجود في السجل — ممنوع الاستخدام قبل التسجيل`); fail++; continue; }
  const blocked = matches.find((x) => x.status === 'BLOCK');
  if (blocked) { console.log(`FAIL  ${c}: BLOCK — ${String(blocked.reason || '').slice(0, 80)}`); fail++; continue; }
  const allowed = matches.filter((x) => x.status === 'ALLOW');
  if (!allowed.length) {
    const r0 = matches[0];
    console.log(`FAIL  ${c}: ${r0.status} — ${String(r0.reason || '').slice(0, 80)}`);
    fail++;
    continue;
  }
  let proof = null;
  for (const r of allowed) {
    proof = getProof(r);
    if (proof) break;
  }
  if (!proof) { console.log(`FAIL  ${c}: ALLOW بدون توثيق مراجعة/تاريخ — ممنوع`); fail++; continue; }
  console.log(`PASS  ${c}: ALLOW · ${proof.src} (${proof.who} · ${proof.when})`);
}
console.log(fail ? `\n${fail} لقطة مرفوضة من ${clips.length}` : `\nكل اللقطات (${clips.length}) مسجلة ALLOW بمراجع`);
process.exitCode = fail ? 1 : 0;
