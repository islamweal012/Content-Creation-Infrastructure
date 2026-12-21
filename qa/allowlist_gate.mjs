#!/usr/bin/env node
// بوابة الكليبات — مفيش رندر بكليب مش مسموح.
//   node qa/allowlist_gate.mjs --clips <list.txt|manifest.json>
// المدخل: مسار كليب أو md5 في كل سطر، أو مانيفست فيه shots[].file/image/md5.
// **الحكم من الفهرس: Library/assets.index.json** (مولَّد من السجل + ليستة درايف بـ qa/assets_index.mjs).
// ALLOW / ALLOW_PERMISSION بيعدّوا (والأساس بيتقال) · BLOCK و VOID و ARCHIVE مرفوضين · **unindexed** = الملف مش في أي مصدر.
// السجل بيتقرا كمان، بس لفحص السجل نفسه (frame_judged + المصدر) — مش للحكم على الرندر.
// allow-list.csv مش input للبوابة خلاص (كان بيغلب السجل — ERR-P-23). لو اتحتاج كـcache، يتولّد من السجل.
// المقارنة على md5 + المسار + الـaliases (الحالة الأسوأ بتحكم — ERR-P-20).
//
// نوعين حظر مختلفين، متخلطوش:
//   (١) كليب مكتبة مرفوض  → هنا، من registry.csv (status).
//   (٢) لقطة جوه حلقة مرفوضة → qa/blocked-shots.json ببصمة dHash، وبتقيسها qa/gate.mjs وقت الرندر.
import fs from 'node:fs';

const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const clipsArg = arg('--clips');
const regPath = arg('--registry', 'Library/clips/registry.csv');
const idxPath = arg('--index', 'Library/assets.index.json');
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
// مفتاح الاسم: من غير امتداد ومن غير مسار — عشان «الاسم.mp4» و«الاسم» و«فولدر/الاسم.mp4» يتطابقوا
const nk = (s) => String(s || '').replace(/\\/g, '/').split('/').pop().replace(/\.[a-z0-9]{2,5}$/i, '').trim().toLowerCase();

const reg = fs.existsSync(regPath) ? parseCsv(regPath) : [];

// الفهرس هو مصدر الحكم. مفيش فولباك صامت على السجل — مصدرين للحقيقة = غلطة مضمونة.
if (!fs.existsSync(idxPath)) {
  console.error(`allowlist_gate: الفهرس مش موجود (${idxPath}) — شغّل node qa/assets_index.mjs. الفهرس بيتولّد في CI مع كل تعديل على السجل.`);
  process.exit(2);
}
const index = JSON.parse(fs.readFileSync(idxPath, 'utf8'));

// المصدر: عمود source_url لو موجود، وإلا يتقرأ من reason (توافق رجعي مع السجل القديم).
// القاعدة (٢١ ديسمبر ٢٠٢٦): كل لقطة لازم رابط مصدر وتاريخ تحميل قابلين للفلترة.
const URL_RE = /https?:\/\/[^\s،»«,]+/;
const provUrl = (r) => String(r.source_url || '').trim() || ((String(r.reason || '').match(URL_RE) || [''])[0]);
const provDate = (r) => String(r.downloaded_at || '').trim() || String(r.date || '').trim();
const REJECT = new Set(['BLOCK', 'VOID', 'ARCHIVE']);
// أساس السماح: ALLOW = رخصة مقروءة · ALLOW_PERMISSION = إذن اسلام الشخصي (قرار ٥٣) — الاتنين مسموحين، والأساس بيتقال
const ALLOW_STATUS = new Set(['ALLOW', 'ALLOW_PERMISSION']);
const byMd5 = new Map();
const byName = new Map();
// صفوف السجل الأولوية على مدخلات درايف اللي لسه unindexed — وإلا اسم متطابق
// في مدخل unindexed بيحجب صفًا مسجّل بالفعل (ERR: كليب مسجّل بيطلع ممنوع).
const ordered = [...(index.assets || [])].sort((x, y) => (y.registry_row ? 1 : 0) - (x.registry_row ? 1 : 0));
for (const a of ordered) {
  const row = {
    status: a.status,
    reason: a.registry_row ? `صف السجل: ${a.registry_row}` : (a.drive_path ? `درايف: ${a.drive_path}` : ''),
    basis: a.basis || '',
    resolution: a.resolution || '',
    source_url: '',
    downloaded_at: '',
    date: '',
    canonical: a.registry_row || (a.drive_path ? norm(a.drive_path) : ''),
  };
  if (a.md5) byMd5.set(String(a.md5).toLowerCase(), row);
  const names = [a.registry_row, ...(a.aliases || [])].filter(Boolean);
  if (a.drive_path) names.push(a.drive_path);
  for (const n of names) {
    const k = nk(n);
    if (k && !byName.has(k)) byName.set(k, row);
  }
}

// قاعدة اسلام ٢٠ ديسمبر ٢٠٢٦: أي كليب جديد — الاسم مش دليل على المحتوى.
// لازم فريم واحد على الأقل اتشاف واتحكم عليه قبل التسجيل → عمود frame_judged.
const BASE_PATH = 'qa/clips-baseline.json';
let baseline = null;
try { baseline = JSON.parse(fs.readFileSync(BASE_PATH, 'utf8')); } catch { /* مفيش لقطة */ }
const baseSet = new Set((baseline && baseline.canonical) || []);
if (baseline) {
  const missing = reg.filter((r) => {
    const name = norm(r.canonical || '');
    if (!name) return false;
    // الشرط على صفوف ALLOW بس: صف BLOCK/VOID/ARCHIVE محكوم عليه بالفعل وسببه في reason
    if (String(r.status || '').toUpperCase() !== 'ALLOW') return false;
    // صف الرخصة (license_read) الحق فيه موثّق برابط مصدر ورخصة مقروءة — مش محتاج فريم للحق.
    // المحتوى (ستات/نساء) بيتحكم عليه وقت الرندر ببوابة الفريمات وقائمة الحظر، مش هنا.
    if (String(r.basis || '').trim() === 'license_read') return false;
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
  const label = c.name || c.md5;
  const r = (c.md5 && byMd5.get(c.md5)) || (c.name && (byName.get(nk(c.name)) || byName.get(norm(c.name))));
  if (!r) {
    blocked++;
    console.error(`BLOCK ${label} — unindexed: الكليب مش في الفهرس (لا صف في السجل ولا في ليستة درايف) — **مش مرفوض، لكنه غير موصول**: يتفحص ويتسجل الأول (ERR-P-20)`);
    continue;
  }
  const status = String(r.status || '').toUpperCase();
  if (REJECT.has(status)) {
    blocked++;
    console.error(`BLOCK ${label} — ${status} في السجل: ${r.reason || 'مرفوض'}`);
    continue;
  }
  if (!ALLOW_STATUS.has(status)) {
    blocked++;
    console.error(`BLOCK ${label} — status غير معروف (${r.status || 'فاضي'}) في السجل: ${r.reason || ''}`);
  }
}
// تقرير المصدر — مش بوابة: صفوف ALLOW اللي من غير رابط مصدر تتعرض في الآخر كتحذير.
const allowRows = reg.filter((r) => String(r.status || '').toUpperCase() === 'ALLOW');
const noProv = allowRows.filter((r) => !provUrl(r));
const noDate = allowRows.filter((r) => !provDate(r));
if (noProv.length || noDate.length) {
  console.error(`allowlist_gate: تنبيه — ${noProv.length} صف ALLOW من غير رابط مصدر و${noDate.length} من غير تاريخ تحميل (مش مانع للرندر)`);
}
const headerHasCols = Object.prototype.hasOwnProperty.call(reg[0] || {}, 'source_url');
console.error(`allowlist_gate: شكل السجل = ${headerHasCols ? 'جديد (source_url/downloaded_at)' : 'قديم (الرابط جوّه reason)'}`);

if (blocked) { console.error(`allowlist_gate: ${blocked} من ${clips.length} كليب ممنوع — الرندر متوقف`); process.exit(1); }
const bases = new Map();
for (const c of clips) {
  const r = (c.md5 && byMd5.get(c.md5)) || (c.name && (byName.get(nk(c.name)) || byName.get(norm(c.name))));
  if (!r) continue;
  const b = (r.basis || '').trim() || 'unknown';
  bases.set(b, (bases.get(b) || 0) + 1);
}
console.log(`allowlist_gate: ok — ${clips.length} كليب كلهم مسموحين في السجل · الأساس: ${[...bases].map(([b, n]) => `${b}=${n}`).join(' · ') || 'غير مذكور'}`);
