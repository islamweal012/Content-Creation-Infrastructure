#!/usr/bin/env node
// التحقق من دفتر الأخطاء: يمنع أي سطر ناقص أو rule_id مكرر أو regex مش قابل للتشغيل.
import fs from 'node:fs';
const path = process.argv[2] || 'qa/failure_ledger.json';
const led = JSON.parse(fs.readFileSync(path, 'utf8'));
const req = ['rule_id','group','title','pattern','severity','source','date','example','check'];
const sevOk = new Set(['BLOCK','VOID','ARCHIVE']);
const kindOk = new Set(['gate_item','audio_scan','loudness','phash_dedup','bbox','text_len','regex','spellcheck','transcript_diff','ffprobe','manual']);
let errs = [], ids = new Set(), counts = {};
for (const [i, r] of led.rows.entries()) {
  for (const k of req) if (!(k in r) || r[k] === null || r[k] === '') errs.push(`row ${i} (${r.rule_id||'?'}): missing ${k}`);
  if (ids.has(r.rule_id)) errs.push(`duplicate rule_id ${r.rule_id}`);
  ids.add(r.rule_id);
  if (!sevOk.has(r.severity)) errs.push(`${r.rule_id}: bad severity ${r.severity}`);
  const k = r.pattern && r.pattern.kind;
  if (!kindOk.has(k)) errs.push(`${r.rule_id}: bad pattern.kind ${k}`);
  if (k === 'regex') { try { new RegExp(r.pattern.regex); } catch (e) { errs.push(`${r.rule_id}: bad regex ${e.message}`); } }
  counts[r.severity] = (counts[r.severity] || 0) + 1;
}
if (led.rows.length !== led.counts.total) errs.push(`counts.total ${led.counts.total} != rows ${led.rows.length}`);
if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
console.log(`ok: ${led.rows.length} rows`, JSON.stringify(counts));
