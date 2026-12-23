#!/usr/bin/env node
// مولّد Library/clips/allow-list.csv — من السجل، مصدر واحد للحقيقة.
//
//   node qa/allow-list.gen.mjs            # يكتب الملف من registry.csv
//   node qa/allow-list.gen.mjs --assert   # يقارن الملف بالسجل ويفشل لو اختلفوا في أي سطر
//
// ليه: الملف ده كان فيه ٢ BLOCK و١٥ «رقم-غير-مطابق» وناقصه ٩٠ ALLOW — فخ مش مرجع.
// allow-list.csv مش input للبوابة (qa/allowlist_gate.mjs بيحكم من Library/assets.index.json).
// ده cache بشري بس — و`--assert` بيمنعه يتعفّن تاني من غير ما حد ياخد باله.
//
// المسموح: ALLOW (رخصة مقروءة) + ALLOW_PERMISSION (إذن اسلام الشخصي — قرار ٥٣). الاتنين مسموحين، والعمود `status` بيفرّقهم.
// المرفوض: BLOCK · ARCHIVE · رقم-غير-مطابق · أي حالة تانية.

import fs from 'node:fs';
import path from 'node:path';

const REG = 'Library/clips/registry.csv';
const OUT = 'Library/clips/allow-list.csv';
const COLS = ['md5', 'canonical', 'aliases', 'source_type', 'frame_judged', 'status'];
const ALLOWED = new Set(['ALLOW', 'ALLOW_PERMISSION']);

// CSV حقيقي: بيحترم الحقول اللي بين علامات تنصيص (فيه `reason` فيه فاصلات).
function parseCsv(text) {
  const s = text.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') {
        if (s[i + 1] === '"') { cell += '"'; i++; } else { q = false; }
      } else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); cell = ''; rows.push(row); row = []; }
    else if (c === '\r') { /* تجاهل CR */ }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  const head = (rows.shift() || []).map((h) => h.trim());
  return rows
    .filter((r) => r.some((v) => v !== ''))
    .map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] || '').trim()])));
}

const needsQuote = (v) => /[",\n\r]/.test(v);
const q = (v) => (needsQuote(v) ? `"${v.replace(/"/g, '""')}"` : v);

function expected() {
  if (!fs.existsSync(REG)) { console.error(`allow-list.gen: السجل مش موجود (${REG})`); process.exit(2); }
  const reg = parseCsv(fs.readFileSync(REG, 'utf8'));
  const out = [];
  const seen = new Map();
  const skipped = {};
  for (const r of reg) {
    const st = (r.status || '').trim();
    if (!ALLOWED.has(st)) { skipped[st || '(فاضي)'] = (skipped[st || '(فاضي)'] || 0) + 1; continue; }
    const key = (r.md5 || '').trim() || `name:${(r.canonical || '').trim()}`;
    if (seen.has(key)) { skipped['(md5 مكرر)'] = (skipped['(md5 مكرر)'] || 0) + 1; continue; }
    seen.set(key, true);
    out.push({
      md5: r.md5 || '',
      canonical: r.canonical || '',
      aliases: r.aliases || '',
      source_type: r.source_type || '',
      frame_judged: r.frame_judged || '',
      status: st,
    });
  }
  return { out, skipped, regRows: reg.length };
}

function write({ out }) {
  const lines = [COLS.join(',')];
  for (const r of out) lines.push(COLS.map((c) => q(String(r[c] ?? ''))).join(','));
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, lines.join('\n') + '\n', 'utf8');
  const by = out.reduce((a, r) => (a[r.status] = (a[r.status] || 0) + 1, a), {});
  console.log(`allow-list.gen: كتبت ${out.length} سطر → ${OUT}`);
  console.log(`  ALLOW ${by.ALLOW || 0} · ALLOW_PERMISSION ${by.ALLOW_PERMISSION || 0}`);
}

function assertClean() {
  const { out } = expected();
  if (!fs.existsSync(OUT)) {
    console.error(`allow-list.gen --assert: الملف مش موجود (${OUT}) — شغّل من غير --assert.`);
    process.exit(1);
  }
  const cur = parseCsv(fs.readFileSync(OUT, 'utf8'));
  const problems = [];
  const bad = cur.filter((r) => !ALLOWED.has((r.status || '').trim()));
  if (bad.length) {
    problems.push(`${bad.length} سطر بحالة مش مسموحة: ` + [...new Set(bad.map((r) => r.status || '(فاضي)'))].join(' · '));
  }
  if (cur.length !== out.length) problems.push(`عدد السطور: الملف ${cur.length} · السجل ${out.length}`);
  const keyOf = (r) => (r.md5 || '').trim() || `name:${(r.canonical || '').trim()}`;
  const curMap = new Map(cur.map((r) => [keyOf(r), r]));
  const expMap = new Map(out.map((r) => [keyOf(r), r]));
  const missing = [...expMap.keys()].filter((k) => !curMap.has(k));
  const extra = [...curMap.keys()].filter((k) => !expMap.has(k));
  if (missing.length) problems.push(`ناقص ${missing.length} سطر من السجل (أول ٣: ${missing.slice(0, 3).join(' · ')})`);
  if (extra.length) problems.push(`زيادة ${extra.length} سطر مش في السجل (أول ٣: ${extra.slice(0, 3).join(' · ')})`);
  const diff = [];
  for (const [k, e] of expMap) {
    const c = curMap.get(k);
    if (!c) continue;
    for (const col of COLS) {
      if ((c[col] ?? '') !== (e[col] ?? '')) { diff.push(`${e.canonical || k}: ${col}`); break; }
    }
  }
  if (diff.length) problems.push(`${diff.length} سطر فيه اختلاف في القيمة (أول ٣: ${diff.slice(0, 3).join(' · ')})`);

  if (problems.length) {
    console.error('allow-list.gen --assert: **فشل** — الملف مش مطابق للسجل:');
    for (const p of problems) console.error('  - ' + p);
    console.error(`  (شغّل node qa/allow-list.gen.mjs لإعادة التوليد)`);
    process.exit(1);
  }
  console.log(`allow-list.gen --assert: تمام — ${cur.length} سطر مطابق للسجل · صفر BLOCK · صفر ARCHIVE`);
}

const isAssert = process.argv.includes('--assert');
const e = expected();
if (isAssert) assertClean();
else {
  write(e);
  const s = Object.entries(e.skipped).filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join(' · ');
  console.log(`  السجل ${e.regRows} سطر · مستبعد: ${s || 'مفيش'}`);
}
