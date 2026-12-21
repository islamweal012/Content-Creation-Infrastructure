#!/usr/bin/env node
// ٣٦٩ — «إضافة مصدر ≠ اعتماد لقطة»: كل لقطة تتسجل برابط المصدر وتاريخ التحميل.
// الصفوف اللي تاريخها قبل --since (افتراضي ٢٠٢٦-١٢-٢١) مش منطبقة عليها القاعدة → تتخطى، مش تفشل.
// وكمان سجل التحميل: أي صف في download-log.csv من غير source_url أو downloaded_at = FAIL (قرار ٢١ ديسمبر ٢٠٢٦).
// node qa/registry_sources.mjs [--registry Library/clips/registry.csv] [--log Library/clips/download-log.csv] [--since 2026-12-21]
import fs from 'node:fs';
const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const path = arg('--registry') ?? 'Library/clips/registry.csv';
const since = arg('--since') ?? '2026-12-21';
if (!fs.existsSync(path)) { console.error(`مش لاقي الملف: ${path}`); process.exit(2); }

// قارئ CSV بسيط بيحترم علامات التنصيص (حقول reason فيها فاصلات)
function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
const ar2en = (s) => String(s).replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c));
const MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
function toIso(raw) {
  const s = ar2en(String(raw ?? '')).trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\s+([^\s]+)\s+(\d{4})/);
  if (m) { const mi = MONTHS.indexOf(m[2]); if (mi > -1) return `${m[3]}-${String(mi + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  return null;
}

const rows = parseCsv(fs.readFileSync(path, 'utf8'));
const hdr = rows[0].map((h) => h.trim());
const ix = (n) => hdr.indexOf(n);
for (const need of ['md5', 'canonical', 'date', 'source_url', 'downloaded_at']) {
  if (ix(need) < 0) { console.error(`العمود «${need}» مش موجود في ${path} — الـregistry لازم يضم source_url وdownloaded_at`); process.exit(1); }
}
const applicable = [], missing = [], warn = [];
let skipped = 0;
for (const r of rows.slice(1)) {
  if (!r.length || !r[ix('md5')]) continue;
  const d = toIso(r[ix('date')]);
  if (d === null) { skipped++; continue; }
  if (d < since) { skipped++; continue; }
  const url = String(r[ix('source_url')] ?? '').trim();
  const dl = String(r[ix('downloaded_at')] ?? '').trim();
  if (d === since) { if (!url || !dl) warn.push(`${r[ix('canonical')] || r[ix('md5')]} (${d})`); continue; }
  applicable.push(d);
  if (!url || !dl) missing.push(`${r[ix('canonical')] || r[ix('md5')]} (${d})`);
}
// الصفوف اللي في يوم القرار نفسه اتسجلت قبل ما القاعدة توجد → تحذير مش فشل
if (warn.length) console.log(`WARN  ${warn.length} لقطة اتسجلت في يوم القرار ${since} من غير رابط/تاريخ تحميل — تحتاج استكمال: ${warn.join(' · ')}`);
// ── سجل التحميل: كل صف لازم رابط مصدر وتاريخ تحميل
const logPath = arg('--log') ?? 'Library/clips/download-log.csv';
let logBad = null, logRows = 0;
if (fs.existsSync(logPath)) {
  const lr = parseCsv(fs.readFileSync(logPath, 'utf8'));
  const lh = (lr[0] || []).map((h) => h.trim());
  const li = (n) => lh.indexOf(n);
  if (li('source_url') < 0 || li('downloaded_at') < 0) { console.error(`اللوج ${logPath} مش فيه عمودي source_url وdownloaded_at`); process.exit(1); }
  const miss = [];
  for (const r of lr.slice(1)) {
    if (!r.length || !String(r[li('file')] || '').trim()) continue;
    logRows++;
    if (!String(r[li('source_url')] || '').trim() || !String(r[li('downloaded_at')] || '').trim()) miss.push(String(r[li('file')]).trim());
  }
  if (miss.length) logBad = miss;
}
const logVerdict = logBad
  ? `FAIL  ${logBad.length} صف في download-log.csv من غير source_url أو downloaded_at: ${logBad.slice(0, 6).join(' · ')}`
  : (logRows ? `PASS  ${logRows} صف في download-log.csv كلهم برابط مصدر وتاريخ تحميل` : `مش منطبق — download-log.csv فاضي (${logRows} صف)`);
if (logBad) { console.log(logVerdict); process.exit(1); }

if (applicable.length === 0) {
  console.log(`مش منطبق — مفيش لقطة متسجلة بعد ${since} (اتخطى ${skipped} صف أقدم) · القاعدة سارية على أي صف جديد`);
  console.log(logVerdict);
  process.exit(logRows ? 0 : 3);
}
if (missing.length) {
  console.log(`FAIL  ${missing.length} لقطة من ${applicable.length} بتاريخ ${since} أو بعده من غير رابط مصدر أو تاريخ تحميل:`);
  for (const m of missing) console.log(`      · ${m}`);
  process.exit(1);
}
console.log(`PASS  ${applicable.length} لقطة بعد ${since} كلها مسجلة برابط المصدر وتاريخ التحميل (اتخطى ${skipped} صف أقدم)`);
console.log(logVerdict);
