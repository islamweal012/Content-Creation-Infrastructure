#!/usr/bin/env node
// فهرس الأصول — **مولَّد، مش مكتوب**.
//   node qa/assets_index.mjs           يكتب Library/assets.index.json من المدخلات
//   node qa/assets_index.mjs --check   يقارن المرفوع بالمدخلات (تفشيل لو بايت مختلف)
//
// المدخلات (مصادر الحقيقة):
//   Library/clips/registry.csv          → الحكم: status · basis · resolution · md5
//   Library/assets/drive-listing.json   → الوجود: drive_file_id · drive_path · size
//
// الفهرس بيجاوب سؤال واحد: «الملف ده إيه وضعه؟» وله تلات حالات:
//   مسموح (ALLOW / ALLOW_PERMISSION — والأساس بيتقال) · مرفوض (BLOCK/VOID/ARCHIVE) · unindexed.
// **unindexed ≠ مرفوض**: يعني الملف مش في أي مصدر — يتفحص ويتسجل، مش يتحظر.
// سبب وجوده: ٣١٧ ملف كانوا «مش موجودين» وهم موجودين على درايف بس مش موصولين بالسجل.
// الفهرس بيتولّد في CI مع كل تعديل على السجل — مفيش توليد بالإيد.
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const REG = arg('--registry', 'Library/clips/registry.csv');
const DRIVE = arg('--drive', 'Library/assets/drive-listing.json');
const OUT = arg('--out', 'Library/assets.index.json');
const CHECK = args.includes('--check');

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

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const toAsciiDigits = (s) => s.replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)));
// التطبيع للمطابقة بس — الاسم الأصلي بيفضل زي ما هو في الفهرس
const norm = (s) => String(s || '')
  .replace(/\\/g, '/').split('/').pop()
  .replace(/\.[a-z0-9]{2,5}$/i, '')
  .replace(/_[0-9]{2,5}x[0-9]{2,5}$/i, '')      // _720x1280
  .replace(/\s*\([^)]*ث\)/g, '')                 // (35ث)
  .replace(/\s*-\s*[0-9٠-٩]+\s*ث\s*$/g, '')     // - 105ث
  .replace(/[\u064B-\u0652\u0640]/g, '')         // تشكيل وتطويل
  .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .toLowerCase();
const normKey = (s) => toAsciiDigits(norm(s)).replace(/[^0-9a-z\u0621-\u064A]/g, '');

const REJECT = new Set(['BLOCK', 'VOID', 'ARCHIVE']);
const ALLOW = new Set(['ALLOW', 'ALLOW_PERMISSION']);

const reg = fs.existsSync(REG) ? parseCsv(REG) : [];
const drive = fs.existsSync(DRIVE) ? JSON.parse(fs.readFileSync(DRIVE, 'utf8')) : { files: [] };
const driveFiles = Array.isArray(drive.files) ? drive.files : [];

const byMd5 = new Map();
const byName = new Map();
for (const f of driveFiles) {
  if (f.md5) byMd5.set(String(f.md5).toLowerCase(), f);
  const k = normKey(f.name || f.drive_path);
  if (k && !byName.has(k)) byName.set(k, f);
}

const used = new Set();
const assets = [];
const seen = new Set();
for (const r of reg) {
  const md5 = String(r.md5 || '').toLowerCase();
  const names = [r.canonical, ...(r.aliases || '').split('|')].filter(Boolean);
  let hit = (md5 && byMd5.get(md5)) || null;
  let match = hit ? 'md5' : '';
  if (!hit) {
    for (const n of names) {
      const k = normKey(n);
      if (!k || !byName.has(k)) continue;
      const cand = byName.get(k);
      // ملف درايف واحد ميتنسبش لصفّين. لو حد خده قبله، ده تعارض أسماء مش تطابق:
      // الصف بيفضل من غير drive_file_id، والتحذير بيطلع — التصحيح في السجل مش في الفهرس.
      if (used.has(cand.drive_file_id)) {
        console.error(`assets_index: تحذير — «${r.canonical}» بيطابق بالاسم ملف درايف مأخوذ بالفعل (${cand.drive_path}) — سيبته من غير drive_file_id`);
        continue;
      }
      hit = cand; match = 'name'; break;
    }
  }
  const status = String(r.status || '').toUpperCase() || 'UNKNOWN';
  if (status === 'UNKNOWN') {
    console.error(`assets_index: صف من غير status — ${r.canonical}`);
    process.exit(1);
  }
  if (hit) used.add(hit.drive_file_id);
  const entry = {
    key: md5 || (hit ? `drive:${hit.drive_file_id}` : `name:${normKey(r.canonical)}`),
    md5: md5 || null,
    drive_file_id: hit ? hit.drive_file_id : null,
    drive_path: hit ? hit.drive_path : null,
    registry_row: r.canonical || null,
    aliases: (r.aliases || '').split('|').map((x) => x.trim()).filter(Boolean),
    resolution: String(r.resolution || '').trim() || null,
    basis: String(r.basis || '').trim() || null,
    status,
  };
  const dup = seen.has(entry.key);
  if (dup) console.error(`assets_index: تحذير — مفتاح مكرر ${entry.key} (${r.canonical})`);
  if (hit && match === 'md5' && used.has(hit.drive_file_id)) {
    console.error(`assets_index: تحذير — md5 مكرر بيشاور على نفس ملف درايف (${r.canonical})`);
  }
  seen.add(entry.key);
  assets.push(entry);
}
// ── bugfix (٢٦ ديسمبر ٢٠٢٦، أمر main): التطابق بالـmd5 **قبل** الاسم، وBLOCK بيكسب.
// السبب: نفس الملف لو اتحمّل باسم تاني بيبقى له صف ALLOW بالاسم وصف BLOCK بالبصمة،
// والفهرس كان بيرجّع الـALLOW — يعني لقطة محجوبة تقدر تدخل حلقة من باب الاسم.
// الدمج هنا بيجمّع كل الصفوف اللي ليها نفس md5 في أصل واحد، وأسوأ حكم هو اللي بيسود.
const RANK = { BLOCK: 0, VOID: 1, ARCHIVE: 2, 'رقم-غير-مطابق': 3, UNKNOWN: 4, ALLOW_PERMISSION: 5, ALLOW: 6 };
let mergedByMd5 = 0;
const groups = new Map();
const kept = [];
for (const a of assets) {
  if (!a.md5) { kept.push(a); continue; }
  const g = groups.get(a.md5);
  if (!g) { groups.set(a.md5, a); kept.push(a); continue; }
  mergedByMd5 += 1;
  const worse = (RANK[g.status] ?? 4) <= (RANK[a.status] ?? 4) ? g : a;
  const other = worse === g ? a : g;
  worse.aliases = Array.from(new Set([...(worse.aliases || []), ...(other.aliases || []),
    other.registry_row, other.drive_path].filter(Boolean)));
  worse.registry_row = worse.registry_row || other.registry_row;
  worse.drive_file_id = worse.drive_file_id || other.drive_file_id;
  worse.drive_path = worse.drive_path || other.drive_path;
  if (!worse.md5) worse.md5 = a.md5;
  const at = kept.indexOf(g);
  kept[at] = worse;
  groups.set(a.md5, worse);
}
if (mergedByMd5) {
  console.error(`assets_index: bugfix — ${mergedByMd5} صف اتدمج بالبصمة (md5)، وأسوأ حكم (BLOCK أولًا) هو اللي سايد`);
  assets.length = 0;
  assets.push(...kept);
}

for (const f of driveFiles) {
  if (used.has(f.drive_file_id)) continue;
  assets.push({
    key: f.md5 ? String(f.md5).toLowerCase() : `drive:${f.drive_file_id}`,
    md5: f.md5 ? String(f.md5).toLowerCase() : null,
    drive_file_id: f.drive_file_id,
    drive_path: f.drive_path,
    registry_row: null,
    aliases: [],
    resolution: null,
    basis: null,
    status: 'unindexed',
  });
}

const count = (s) => assets.filter((a) => a.status === s).length;
const out = {
  schema: 1,
  note: 'مولَّد بـ qa/assets_index.mjs — متعدّلش بإيدك. المصدر: السجل + ليستة درايف.',
  inputs: { registry: REG, drive: DRIVE },
  counts: {
    assets: assets.length,
    registry_rows: reg.length,
    drive_files: driveFiles.length,
    matched_to_drive: assets.filter((a) => a.registry_row && a.drive_file_id).length,
    allow: count('ALLOW'),
    allow_permission: count('ALLOW_PERMISSION'),
    blocked: assets.filter((a) => REJECT.has(a.status)).length,
    unindexed: count('unindexed'),
    registry_without_drive: assets.filter((a) => a.registry_row && !a.drive_file_id).length,
  },
  assets,
};
const text = JSON.stringify(out, null, 1) + '\n';

if (CHECK) {
  const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (cur !== text) {
    console.error(`assets_index: الفهرس المرفوع مش مطابق للمدخلات — شغّل node qa/assets_index.mjs`);
    console.error(`assets_index: المتوقع ${assets.length} أصل · المرفوع ${cur ? (JSON.parse(cur).assets || []).length : 0}`);
    process.exit(1);
  }
  console.log(`assets_index: ok — ${assets.length} أصل مطابقين للمدخلات · unindexed=${out.counts.unindexed}`);
  process.exit(0);
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, text);
console.log(`assets_index: كتب ${OUT} — ${assets.length} أصل · مسموح ${out.counts.allow} · بإذن ${out.counts.allow_permission} · مرفوض ${out.counts.blocked} · unindexed ${out.counts.unindexed} · موصول بدرايف ${out.counts.matched_to_drive}`);
