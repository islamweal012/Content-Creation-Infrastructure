#!/usr/bin/env node
// بوابة الكليبات — مفيش رندر بكليب مش مسموح.
//   node qa/allowlist_gate.mjs --clips <list.txt|manifest.json>
// المدخل: مسار كليب أو md5 في كل سطر، أو مانيفست فيه shots[].file/image/md5.
// المقارنة على md5 + المسار + الـaliases (الحالة الأسوأ بتحكم — ERR-P-20).
import fs from 'node:fs';

const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const clipsArg = arg('--clips');
const allowPath = arg('--allow', 'Library/clips/allow-list.csv');
const regPath = arg('--registry', 'Library/clips/registry.csv');
if (!clipsArg) { console.error('usage: node qa/allowlist_gate.mjs --clips <list.txt|manifest.json>'); process.exit(2); }

const parseCsv = (p) => {
  const lines = fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '').trim().split('\n');
  const head = lines[0].split(',').map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cells = line.split(',');
    const o = {};
    head.forEach((h, i) => { o[h] = (cells[i] || '').trim(); });
    return o;
  });
};
const norm = (s) => s.replace(/\\/g, '/').replace(/^\.\//, '').trim();

const allowedMd5 = new Set();
const allowedNames = new Set();
for (const r of parseCsv(allowPath)) {
  if (r.md5) allowedMd5.add(r.md5.toLowerCase());
  for (const n of [r.canonical, ...(r.aliases || '').split('|')].filter(Boolean)) allowedNames.add(norm(n));
}
// قاعدة اسلام ٢٠ ديسمبر ٢٠٢٦: أي كليب جديد — الاسم مش دليل على المحتوى.
// لازم فريم واحد على الأقل اتشاف واتحكم عليه قبل التسجيل → عمود frame_judged.
const BASE_PATH = 'qa/clips-baseline.json';
let baseline = null;
try { baseline = JSON.parse(fs.readFileSync(BASE_PATH, 'utf8')); } catch { /* مفيش لقطة */ }
const baseSet = new Set((baseline && baseline.canonical) || []);
if (baseline) {
  const missing = parseCsv(allowPath).filter((r) => {
    const name = norm(r.canonical || '');
    if (!name) return false;
    if (baseSet.has(r.canonical.trim())) return false; // موروث — مش مطالب
    return !String(r.frame_judged || '').trim();
  });
  if (missing.length) {
    for (const r of missing) {
      console.error(`BLOCK صف جديد من غير frame_judged: ${r.canonical} — افتح فريم منه بالعين وسجّل الحكم قبل التسجيل (٤ من ٤ أسماء اتفحصت ٢٠ ديسمبر طلعت غلط)`);
    }
    console.error(`allowlist_gate: ${missing.length} صف جديد من غير فحص فريم — التسجيل مرفوض`);
    process.exit(1);
  }
}

const reg = parseCsv(regPath);
const byMd5 = new Map(reg.map((r) => [r.md5.toLowerCase(), r]));
const byName = new Map();
for (const r of reg) for (const n of [r.canonical, ...(r.aliases || '').split('|')].filter(Boolean)) byName.set(norm(n), r);

let clips = [];
if (/\.json$/i.test(clipsArg)) {
  const j = JSON.parse(fs.readFileSync(clipsArg, 'utf8'));
  const shots = Array.isArray(j.shots) ? j.shots : (Array.isArray(j.scenes) ? j.scenes : []);
  clips = shots.map((s) => ({ name: s.file || s.image || s.clip || '', md5: (s.md5 || '').toLowerCase() })).filter((c) => c.name || c.md5);
} else {
  clips = fs.readFileSync(clipsArg, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean)
    .map((l) => /^[0-9a-fA-F]{32}$/.test(l) ? { name: '', md5: l.toLowerCase() } : { name: norm(l), md5: '' });
}
if (!clips.length) { console.error('allowlist_gate: مفيش كليبات في المدخل'); process.exit(2); }

let blocked = 0;
for (const c of clips) {
  const ok = (c.md5 && allowedMd5.has(c.md5)) || (c.name && allowedNames.has(c.name));
  if (ok) continue;
  const r = (c.md5 && byMd5.get(c.md5)) || (c.name && byName.get(c.name));
  const label = c.name || c.md5;
  const status = r ? r.status : 'غير مسجل';
  const reason = r ? r.reason : 'الكليب مش في السجل — يتفحص ويتسجل الأول (ERR-P-20)';
  blocked++;
  console.error(`BLOCK ${label} — ${status}: ${reason}`);
}
if (blocked) { console.error(`allowlist_gate: ${blocked} من ${clips.length} كليب ممنوع — الرندر متوقف`); process.exit(1); }
console.log(`allowlist_gate: ok — ${clips.length} كليب كلهم مسموحين`);
