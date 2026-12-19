#!/usr/bin/env node
// فحص سلامة القواعد — أول خطوة قبل أي بوابة وقبل أي commit.
// المصدر الوحيد للقرارات الملغية: Library/superseded-decisions.json
// يفشل exit 1 لو أي بند نشط لسه بيستشهد بقرار ملغي/مستبدل.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const CENTRAL = 'Library/superseded-decisions.json';
const LEDGER = 'qa/failure_ledger.json';
const CHECKLIST = 'Library/checklist.md';
const RULES = 'RULES/production-rules.md';
const GROUPS = ['المحتوى والشرع', 'النص والكابشن', 'الفيديو والرندرة', 'الصوت',
  'الهوية واللوجو', 'النشر والمنصات', 'الخواتم حسب', 'التواصل والتسليم'];

const ar2en = (s) => String(s).replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c));
const nums = (s) => [...new Set((ar2en(s).match(/\d+/g) || []).map(Number))];
// استشهادات قرار حقيقية بس — «قرار ١٩ ديسمبر» تاريخ مش قرار ١٩
const MONTHS = /^\s*(?:ديسمبر|يناير|فبراير|مارس|ابريل|أبريل|مايو|يونيو|يوليو|اغسطس|أغسطس|سبتمبر|اكتوبر|أكتوبر|نوفمبر)/;
const CANCEL_MARK = /ملغي|ملغى|ملغية|ملغيين|بيلغي|بيلغى|اتلغى|اتلغت|استُبدل|استبدل|حل محله|حلّ محله|بدل قرار|اللي كان/;
const refsOf = (text) => {
  const t = ar2en(text);
  const out = [];
  const re = /قرار\s*\*{0,2}\s*(\d+)/g;
  let m;
  while ((m = re.exec(t))) {
    const after = t.slice(re.lastIndex);
    if (MONTHS.test(after)) continue;
    // استشهاد تاريخي بيعلن الإلغاء بنفسه = مش بند نشط
    const win = t.slice(Math.max(0, m.index - 60), re.lastIndex + 60);
    if (CANCEL_MARK.test(win)) continue;
    out.push(Number(m[1]));
  }
  return [...new Set(out)];
};
const errs = [];
const warn = [];

function read(p) {
  const fp = path.join(ROOT, p);
  if (!fs.existsSync(fp)) { errs.push(`ملف ناقص: ${p}`); return null; }
  return fs.readFileSync(fp, 'utf8');
}

// ١) المصدر المركزي
const raw = read(CENTRAL);
let cancelled = new Set();
const pending = new Map();
if (raw) {
  let doc;
  try { doc = JSON.parse(raw); } catch (e) { errs.push(`${CENTRAL}: JSON مش صالح — ${e.message}`); }
  if (doc) {
    for (const k of ['superseded', 'void']) {
      if (!Array.isArray(doc[k])) { errs.push(`${CENTRAL}: مفيش قائمة ${k}`); continue; }
      doc[k].forEach((n) => cancelled.add(Number(n)));
    }
    if (!doc.superseded || !doc.void) errs.push(`${CENTRAL}: لازم superseded و void الاتنين`);
    (doc.under_review || []).forEach((x) => pending.set(Number(x.decision || x), x.reason || ''));
  }
}
if (cancelled.size === 0 && errs.length === 0) errs.push(`${CENTRAL}: القائمة فاضية — مش معقول`);

// ٢) الليدجر
const ledRaw = read(LEDGER);
if (ledRaw) {
  let led;
  try { led = JSON.parse(ledRaw); } catch (e) { errs.push(`${LEDGER}: JSON مش صالح — ${e.message}`); }
  if (led) {
    if (!Array.isArray(led.rows)) errs.push(`${LEDGER}: مفيش rows`);
    else {
      for (const r of led.rows) {
        const status = String(r.status || 'active').toLowerCase();
        if (['void', 'cancelled', 'deprecated'].includes(status)) continue;
        const refs = refsOf(r.decision_ref || '');
        refs.filter((n) => pending.has(n)).forEach((n) => warn.push(`${LEDGER}: ${r.rule_id} بيستشهد بقرار ${n} — تحت المراجعة: ${pending.get(n)}`));
        const bad = refs.filter((n) => cancelled.has(n) && !pending.has(n));
        if (bad.length) errs.push(`${LEDGER}: ${r.rule_id} (نشط) بيستشهد بقرار ملغي ${bad.join('، ')}`);
      }
    }
  }
}

// ٣) البوابة — بنود المجموعات بس (سطور التحديثات التاريخية مش بنود)
const chk = read(CHECKLIST);
if (chk) {
  const t = ar2en(chk);
  let scanned = 0;
  for (const g of GROUPS) {
    const i = t.indexOf('### ' + g);
    if (i < 0) continue;
    const rest = t.slice(i + 4);
    const j = rest.indexOf('\n### ');
    const k = rest.indexOf('\n## ');
    const end = Math.min(j < 0 ? rest.length : j, k < 0 ? rest.length : k);
    const seg = rest.slice(0, end);
    for (const m of seg.matchAll(/^(\d+)\. (.+)$/gm)) {
      scanned += 1;
      const line = m[2];
      const refs = refsOf(line);
      refs.filter((n) => pending.has(n)).forEach((n) => warn.push(`${CHECKLIST}: بند «${g} ${m[1]}» — قرار ${n} تحت المراجعة: ${pending.get(n)}`));
      const bad = refs.filter((n) => cancelled.has(n) && !pending.has(n));
      if (bad.length) errs.push(`${CHECKLIST}: بند «${g} ${m[1]}» بيستشهد بقرار ملغي ${bad.join('، ')}`);
    }
  }
  if (scanned === 0) errs.push(`${CHECKLIST}: مقدرتش أقرا أي بند — التنسيق اتغيّر؟`);
}

// ٣-ب) تفرد أرقام بنود البوابة + تجميد أرقام القرارات
if (chk) {
  const t2 = ar2en(chk);
  const known = new Map();
  ((JSON.parse(raw || '{}').known_duplicates) || []).forEach((k) => {
    (k.numbers || []).forEach((n) => known.set(`${k.group}:${n}`, true));
  });
  for (const g of GROUPS) {
    const i = t2.indexOf('### ' + g);
    if (i < 0) continue;
    const rest = t2.slice(i + 4);
    const j = rest.indexOf('\n### ');
    const k = rest.indexOf('\n## ');
    const end = Math.min(j < 0 ? rest.length : j, k < 0 ? rest.length : k);
    const seen = new Map();
    for (const m of rest.slice(0, end).matchAll(/^(\d+)\. /gm)) {
      const n = Number(m[1]);
      seen.set(n, (seen.get(n) || 0) + 1);
    }
    for (const [n, c] of seen) {
      if (c > 1 && !known.has(`${g}:${n}`)) {
        errs.push(`${CHECKLIST}: الرقم ${n} متكرر ${c} مرات في «${g}» — كل بند لازم رقم فريد`);
      }
    }
  }
}

// ٣-ج) أرقام القرارات ≤ ٢٩٣ متجمّدة (ممنوع إعادة ترقيم) + ممنوع رقم قرار مكرر
const BASE = 'qa/decision-numbers-baseline.json';
const baseRaw = read(BASE);
if (baseRaw) {
  let base;
  try { base = JSON.parse(baseRaw); } catch (e) { errs.push(`${BASE}: JSON مش صالح`); }
  if (base && Array.isArray(base.numbers)) {
    const files = ['Library/decisions-log.md'];
    try {
      for (const f of fs.readdirSync(path.join(ROOT, 'Library/decisions'))) {
        if (f.endsWith('.md')) files.push('Library/decisions/' + f);
      }
    } catch (e) { /* المجلد مش موجود */ }
    const counts = new Map();
    for (const f of files) {
      const text = ar2en(read(f) || '');
      for (const m of text.matchAll(/^\| (\d+) \|/gm)) {
        const n = Number(m[1]);
        counts.set(n, (counts.get(n) || 0) + 1);
      }
    }
    for (const n of base.numbers) {
      if (!counts.has(n)) errs.push(`السجل: القرار ${n} اختفى — إعادة ترقيم قرارات ≤ ${base.frozen_max} ممنوعة`);
    }
    for (const [n, c] of counts) {
      if (c > 1) errs.push(`السجل: القرار ${n} متكرر ${c} مرات`);
    }
  }
}

// ٣-د) ممنوع ملف بوابة في المكان الغلط (حادثة ١٩ ديسمبر: gate.py اتحط في qa/ كمان)
const CANON = {
  'gate.py': ['qa/python/gate.py'],
  'failure_ledger.json': ['qa/failure_ledger.json'],
  'lint-rules.mjs': ['qa/lint-rules.mjs'],
  'validate.mjs': ['qa/validate.mjs'],
  'counts.mjs': ['qa/counts.mjs'],
  'superseded-decisions.json': ['Library/superseded-decisions.json'],
  'checklist.md': ['Library/checklist.md'],
  'production-rules.md': ['RULES/production-rules.md'],
  'check.yml': ['.github/workflows/check.yml'],
};
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['.git', 'node_modules', '__pycache__', 'archive'].includes(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else out.push(path.relative(ROOT, full));
  }
  return out;
}
for (const rel of walk(ROOT)) {
  const base = path.basename(rel);
  const allowed = CANON[base];
  if (!allowed) continue;
  if (!allowed.includes(rel)) {
    errs.push(`ملف بوابة في المكان الغلط: ${rel} — مكانه الصح ${allowed.join(' أو ')}`);
  }
}

// ٤) قواعد الإنتاج
const rules = read(RULES);
if (rules) {
  const t = ar2en(rules);
  t.split('\n').forEach((line, i) => {
    if (!/قرار/.test(line)) return;
    const rr = refsOf(line);
    rr.filter((n) => pending.has(n)).forEach((n) => warn.push(`${RULES}:${i + 1} — قرار ${n} تحت المراجعة`));
    const bad = rr.filter((n) => cancelled.has(n) && !pending.has(n));
    if (bad.length) errs.push(`${RULES}:${i + 1} بيستشهد بقرار ملغي ${bad.join('، ')}`);
  });
}

warn.forEach((w) => console.warn('  ! ' + w));
if (errs.length) {
  console.error(`✗ lint-rules: ${errs.length} مشكلة`);
  errs.forEach((e) => console.error('  - ' + e));
  process.exit(1);
}
console.log(`✓ lint-rules: تمام — ${cancelled.size} قرار ملغي/مستبدل، ومفيش بند نشط بيستشهد بيهم`);
