#!/usr/bin/env node
// التحقق من دفتر الأخطاء: كل سطر كامل، rule_id فريد، regex شغال،
// مفيش باترنين متطابقين من غير إعلان دمج، ومفيش باترن أعم من اللازم.
// وكمان: أرقام counts.md لازم تطابق السجل والدفتر.
import fs from 'node:fs';

const path = process.argv[2] || 'qa/failure_ledger.json';
const led = JSON.parse(fs.readFileSync(path, 'utf8'));
const req = ['rule_id', 'group', 'title', 'pattern', 'severity', 'source', 'date', 'example', 'check'];
const sevOk = new Set(['BLOCK', 'VOID', 'ARCHIVE']);
const kindOk = new Set(['gate_item', 'audio_scan', 'loudness', 'phash_dedup', 'bbox', 'text_len', 'regex',
  'spellcheck', 'transcript_diff', 'ffprobe', 'manual', 'manifest_required', 'text_diff', 'ordering',
  'uniqueness', 'artifact_freshness', 'schedule_check']);

let errs = [];
const ids = new Set();
const pats = new Map();
const counts = {};

for (const [i, r] of led.rows.entries()) {
  for (const k of req) if (!(k in r) || r[k] === null || r[k] === '') errs.push(`row ${i} (${r.rule_id || '?'}): missing ${k}`);
  if (ids.has(r.rule_id)) errs.push(`duplicate rule_id ${r.rule_id}`);
  ids.add(r.rule_id);
  if (!sevOk.has(r.severity)) errs.push(`${r.rule_id}: bad severity ${r.severity}`);

  const kind = r.pattern && r.pattern.kind;
  if (!kindOk.has(kind)) errs.push(`${r.rule_id}: bad pattern.kind ${kind}`);

  if (kind === 'regex') {
    const rx = r.pattern.regex || '';
    try { new RegExp(rx); } catch (e) { errs.push(`${r.rule_id}: bad regex ${e.message}`); }
    const literal = rx.match(/[\u0621-\u064Aa-zA-Z]{3,}/g) || [];
    if (literal.length === 0) errs.push(`${r.rule_id}: regex too generic (no literal word): ${rx}`);
  }
  if (kind === 'manual' && !(r.pattern.gate_step || '').trim()) errs.push(`${r.rule_id}: manual without gate_step`);
  for (const f of ['require', 'target']) {
    if (kind && kind !== 'manual' && kind !== 'gate_item' && !(r.pattern[f] || '').trim()) errs.push(`${r.rule_id}: ${kind} without ${f}`);
  }

  const key = JSON.stringify(r.pattern, Object.keys(r.pattern).sort());
  if (pats.has(key) && !r.merged_with) errs.push(`${r.rule_id}: identical pattern to ${pats.get(key)} without merged_with`);
  if (!pats.has(key)) pats.set(key, r.rule_id);
  if (r.merged_with && !led.rows.some((x) => x.rule_id === r.merged_with)) errs.push(`${r.rule_id}: merged_with unknown ${r.merged_with}`);

  counts[r.severity] = (counts[r.severity] || 0) + 1;
}

if (led.rows.length !== led.counts.total) errs.push(`counts.total ${led.counts.total} != rows ${led.rows.length}`);

// الأرقام: counts.md هو المصدر، ولازم يطابق الملفات
const ar2en = (s) => s.replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c));
try {
  const md = ar2en(fs.readFileSync('Library/counts.md', 'utf8'));
  const grab = (re) => { const m = md.match(re); return m ? Number(m[1]) : null; };
  const items = grab(/بنود البوابة السارية\*\* \| \*\*(\d+)/);
  const dec = grab(/القرارات المسجلة\*\* \| \*\*(\d+)/);
  const errsN = grab(/الأخطاء المسجلة\*\* \| \*\*(\d+)/);
  const log = ar2en(fs.readFileSync('Library/decisions-log.md', 'utf8'));
  const lastDec = grabLast(log);
  if (items === null || dec === null || errsN === null) errs.push('counts.md: numbers not found');
  if (errsN !== null && errsN !== led.rows.length) errs.push(`counts.md errors ${errsN} != ledger rows ${led.rows.length}`);
  if (lastDec !== null && dec !== null && dec !== lastDec) errs.push(`counts.md decisions ${dec} != last decision row ${lastDec}`);
} catch (e) { errs.push('counts.md unreadable: ' + e.message); }

function grabLast(logText) {
  const nums = [...logText.matchAll(/^\| (\d+) \|/gm)].map((m) => Number(m[1]));
  return nums.length ? Math.max(...nums) : null;
}

if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
console.log(`ok: ${led.rows.length} rows`, JSON.stringify(counts));
