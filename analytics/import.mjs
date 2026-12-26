#!/usr/bin/env node
// مسار الاستيراد اليدوي لأرقام المنصات — فيسبوك · إنستجرام · تيك توك (وأي منصة الـAPI بتاعها مش جاهز).
// بيقرا CSV أو JSON مُصدَّر من Meta Business Suite / TikTok Studio / Metricool
// وبيكتب صفوف في Library/analytics-log.json بنفس الهيكل اللي السحب الآلي هيكتب بيه.
// القاعدة الحاكمة: مفيش صف من غير data_through — رقم من غير تاريخ مرجعه = رقم مخترع.
//
// الاستخدام:
//   node analytics/import.mjs --source meta --platform instagram --file export.csv \
//        --episode v17f --point T48 --data-through 2026-12-22T23:59+02:00 --dry-run
//   node analytics/import.mjs ... --map '{"Video Views":"views","Reach":"reach"}'
//   node analytics/import.mjs --file export.json ...        (JSON: مصفوفة كائنات، أول كائن = الصف)

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
// تقسيم شهري من أول يوم (قاعدة الـ٢٠٠KB في المكتبة): سجل لكل شهر بحسب data_through
const LOG_PREFIX = 'Library/analytics-log-';
const LOG_LEGACY = 'Library/analytics-log.json';
const SUMMARY = 'Library/analytics-summary.json';
const DASH = 'Library/analytics-dashboard.csv';
const ymOf = (iso) => (String(iso).match(/^(\d{4})-(\d{2})/) || []).slice(1).join('-') || new Date().toISOString().slice(0, 7);
const logPath = (ym) => `${LOG_PREFIX}${ym}.json`;

const args = process.argv.slice(2);
const arg = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const flag = (k) => args.includes(k);

// ── المقاييس المعتمدة: المفتاح الكانوني + الوحدة ─────────────────────────────
const METRICS = {
  views: 'count', reach: 'count', impressions: 'count',
  likes: 'count', comments: 'count', shares: 'count', saves: 'count',
  followers_gained: 'count', subscribers_gained: 'count', profile_visits: 'count',
  watch_time_seconds: 'seconds', avg_watch_seconds: 'seconds',
  avg_view_pct: 'percent', ctr_pct: 'percent', completion_pct: 'percent',
  // من تصدير YouTube Studio (الوحيد اللي بيجيب اللي مفيش له API)
  engaged_views: 'count', shown_in_feed: 'count',
  viewed_vs_swiped_pct: 'percent', engaged_ratio_pct: 'percent',
  retention_first3s_pct: 'percent', search_views_share_pct: 'percent',
};

// ── قاموس العناوين: كل الأشكال اللي شفناها → المفتاح الكانوني ────────────────
const ALIASES = {
  views: ['views', 'video views', 'plays', 'play count', 'مشاهدات', 'عدد المشاهدات'],
  reach: ['reach', 'accounts reached', 'accounts engaged', 'وصول', 'الوصول'],
  impressions: ['impressions', 'impressions ', 'انطباعات', 'الظهور'],
  likes: ['likes', 'reactions', 'like count', 'إعجابات', 'الإعجابات'],
  comments: ['comments', 'comment count', 'تعليقات', 'التعليقات'],
  shares: ['shares', 'share count', 'مشاركات', 'المشاركات'],
  saves: ['saves', 'saved', 'حفظ', 'الحفظ'],
  followers_gained: ['followers gained', 'new followers', 'net followers', 'متابعين جداد'],
  subscribers_gained: ['subscribers gained', 'subscribers', 'مشتركين جداد'],
  profile_visits: ['profile visits', 'زيارات الملف'],
  watch_time_seconds: ['watch time', 'total watch time', 'watch time (seconds)', 'وقت المشاهدة'],
  avg_watch_seconds: ['average watch time', 'avg watch time', 'average watch time (seconds)', 'متوسط وقت المشاهدة'],
  avg_view_pct: ['average percentage viewed', 'avg view %', 'avg view pct', 'average view percentage', 'متوسط نسبة المشاهدة'],
  ctr_pct: ['ctr', 'click-through rate', 'click through rate', 'نسبة النقر'],
  completion_pct: ['completion rate', 'average completion', 'نسبة الإكمال'],
  // ── أعمدة تصدير YouTube Studio (Advanced Mode → Export current view) ──
  engaged_views: ['engaged views', 'المشاهدات المتفاعلة'],
  shown_in_feed: ['shown in feed', 'الظهور في الفيد'],
  viewed_vs_swiped_pct: ['viewed vs swiped away', 'viewed vs. swiped away', 'viewed (vs. swiped away)',
    'viewed_vs_swiped_away', 'stayed to watch', 'how many chose to view',
    'نسبة المشاهدة مقابل التمرير', 'مشاهدة مقابل تمرير'],
  watch_time_seconds: ['watch time', 'total watch time', 'watch time (seconds)', 'watch time (hours)', 'وقت المشاهدة'],
  avg_watch_seconds: ['average view duration', 'avg view duration', 'average view duration (seconds)', 'متوسط مدة المشاهدة'],
};

const norm = (s) => String(s).trim().toLowerCase()
  .replace(/[()\[\]{}%_.,:;"'\u2013\u2014\u00b7]/g, ' ')  // تصدير ستوديو بيلعب في الأقواس والنقط والشرطات
  .replace(/\s+/g, ' ').trim();
const aliasIndex = (() => {
  const m = new Map();
  for (const [canon, list] of Object.entries(ALIASES)) for (const a of list) m.set(norm(a), canon);
  for (const canon of Object.keys(METRICS)) m.set(norm(canon), canon); // المفاتيح الكانونية نفسها مقبولة كعناوين
  return m;
})();

// ── CSV: محلل بسيط بيحترم علامات التنصيص ─────────────────────────────────────
function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c === '\r') { /* تجاهل */ }
    else cell += c;
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => String(x).trim() !== ''));
}

// ── الإدخال → كائنات مسطحة ──────────────────────────────────────────────────
function readInput(file) {
  const raw = fs.readFileSync(file, 'utf8');
  if (file.toLowerCase().endsWith('.json')) {
    const j = JSON.parse(raw);
    const arr = Array.isArray(j) ? j : (Array.isArray(j.rows) ? j.rows : [j]);
    return { records: arr, headers: Object.keys(arr[0] || {}) };
  }
  const rows = parseCsv(raw);
  if (rows.length < 2) throw new Error('الملف فيه صف عناوين بس — مفيش بيانات');
  // تصدير ستوديو ممكن يكون قبله صف عنوان أو ملاحظة — نختار أول صف فيه عمودين معروفين على الأقل
  let hi = 0;
  for (let i = 0; i < Math.min(rows.length, 6); i++) {
    const hits = rows[i].filter((c) => aliasIndex.has(norm(c))).length;
    if (hits >= 2) { hi = i; break; }
  }
  const head = rows[hi].map((h) => String(h).trim());
  const recs = rows.slice(hi + 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
  return { records: recs, headers: head };
}

// ── تحويل صف خام → صفوف لوج (صيغة طويلة: مقياس لكل صف) ───────────────────────
function toLogRows(rec, ctx) {
  const override = ctx.map || {};
  const out = [], skipped = [];
  for (const [rawKey, rawVal] of Object.entries(rec)) {
    const key = norm(rawKey);
    if (['episode', 'platform', 'date', 'data through', 'data_through', 'period', 'metric', 'value', 'unit',
      'video', 'video id', 'video title', 'video publish time', 'duration'].includes(key)) continue;
    const canon = override[rawKey] ?? override[key] ?? aliasIndex.get(key);
    if (!canon) { skipped.push(rawKey); continue; }
    const rawStr = String(rawVal).trim();
    let num = Number(rawStr.replace(/[,٪%\s]/g, '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
    if (!Number.isFinite(num) && /^\d{1,2}:\d{2}(:\d{2})?$/.test(rawStr)) {
      num = rawStr.split(':').map(Number).reduce((a, v) => a * 60 + v, 0); // ستوديو بيكتب المدة HH:MM:SS
    }
    if (Number.isFinite(num) && canon === 'watch_time_seconds' && /hour/i.test(rawKey)) num = Math.round(num * 3600);
    if (!Number.isFinite(num)) { skipped.push(`${rawKey} (مش رقم: "${rawVal}")`); continue; }
    out.push({
      episode: rec.episode || rec.Episode || ctx.episode,
      platform: (rec.platform || rec.Platform || ctx.platform || '').toLowerCase(),
      metric: canon,
      value: num,
      unit: METRICS[canon],
      point: ctx.point,
      source: ctx.source,
      fetched_at: ctx.now,
      data_through: ctx.dataThrough,
      provisional: ctx.point === 'T24',
      note: '',
    });
  }
  return { rows: out, skipped };
}

// ── التحقق: أي فشل = exit 1 مع كل المشاكل مرة واحدة ─────────────────────────
function validate(rows, ctx) {
  const errs = [];
  const PLATFORMS = ['youtube', 'tiktok', 'instagram', 'facebook'];
  const POINTS = ['T24', 'T48', 'T7', 'weekly', 'manual'];
  if (!ctx.dataThrough) errs.push('--data-through إلزامي: الرقم من غير تاريخ مرجعه مرفوض');
  if (ctx.dataThrough) {
    const d = Date.parse(ctx.dataThrough);
    if (!Number.isFinite(d)) errs.push(`--data-through مش تاريخ صالح: ${ctx.dataThrough}`);
    else if (!ctx.allowFuture && d > Date.now() + 36 * 3600 * 1000) errs.push(`--data-through أبعد من ٣٦ ساعة من دلوقتي: ${ctx.dataThrough} (لو مقصود: --allow-future)`);
  }
  if (!POINTS.includes(ctx.point)) errs.push(`--point لازم يكون واحد من: ${POINTS.join(' · ')}`);
  if (ctx.platformFromFile && ctx.platformArg && ctx.platformFromFile !== ctx.platformArg)
    errs.push(`المنصة في الملف (${ctx.platformFromFile}) مختلفة عن --platform (${ctx.platformArg}) — واحدة بس`);
  if (!rows.length) errs.push('مفيش أي صف صالح في الملف — الأعمدة كلها مش في القاموس؟ استخدم --map أو راجع العناوين');
  for (const r of rows) {
    if (!r.episode) { errs.push('صف من غير episode — استخدم --episode أو عمود episode'); break; }
    if (!PLATFORMS.includes(r.platform)) { errs.push(`منصة غير معروفة: "${r.platform}" — المسموح: ${PLATFORMS.join(' · ')}`); break; }
    if (r.unit === 'percent' && (r.value < 0 || r.value > 100)) { errs.push(`${r.metric} = ${r.value} — نسبة مش ممكنة`); break; }
    if (r.value < 0) { errs.push(`${r.metric} = ${r.value} — قيمة سالبة`); break; }
  }
  return errs;
}

const keyOf = (r) => [r.episode, r.platform, r.metric, r.point, r.data_through].join('|');

// ── الكتابة ────────────────────────────────────────────────────────────────
function loadLog(ym) {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(ROOT, logPath(ym)), 'utf8'));
    return { purpose: j.purpose, schema_version: 1, metric_version: j.metric_version || 1, rows: j.rows || [] };
  } catch {
    return {
      purpose: `سجل أرقام المنصات — ${ym} — صيغة طويلة (مقياس لكل صف). كل صف بيحمل fetched_at وdata_through. T24 مبدئي.`,
      schema_version: 1, metric_version: 1, rows: [],
    };
  }
}

// كل الصفوف من كل الشهور (وملف مسطح قديم لو موجود) — الملخص واللوحة بيتجمعوا من الكل
function allRows() {
  const dir = path.join(ROOT, 'Library');
  const out = [];
  let names = [];
  try { names = fs.readdirSync(dir); } catch { return out; }
  for (const n of names) {
    if (!/^analytics-log-(\d{4}-\d{2})\.json$/.test(n) && n !== 'analytics-log.json') continue;
    try { out.push(...(JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')).rows || [])); } catch { /* ملف تالف يتجاهل */ }
  }
  return out;
}

function writeAll(log, ym) {
  fs.mkdirSync(path.join(ROOT, 'Library'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, logPath(ym)), JSON.stringify(log, null, 1) + '\n');
  const rowsAll = allRows();

  // ملخص: أحدث صف لكل (حلقة/منصة/مقياس) — الأحدث بـdata_through
  const latest = new Map();
  for (const r of rowsAll) {
    const k = [r.episode, r.platform, r.metric].join('|');
    const cur = latest.get(k);
    if (!cur || Date.parse(r.data_through) >= Date.parse(cur.data_through)) latest.set(k, r);
  }
  const summary = { updated_at: new Date().toISOString(), rows: [...latest.values()] };
  fs.writeFileSync(path.join(ROOT, SUMMARY), JSON.stringify(summary, null, 1) + '\n');

  // لوحة مسطحة: صف لكل (حلقة/منصة/نقطة) وأعمدة المقاييس
  const groups = new Map();
  for (const r of rowsAll) {
    const k = [r.episode, r.platform, r.point, r.data_through].join('|');
    if (!groups.has(k)) groups.set(k, { episode: r.episode, platform: r.platform, point: r.point, data_through: r.data_through, fetched_at: r.fetched_at, provisional: r.provisional });
    groups.get(k)[r.metric] = r.value;
  }
  const metricCols = Object.keys(METRICS);
  const head = ['episode', 'platform', 'point', 'data_through', 'fetched_at', 'provisional', ...metricCols];
  const lines = [head.join(',')];
  for (const g of groups.values()) lines.push(head.map((h) => g[h] ?? '').join(','));
  fs.writeFileSync(path.join(ROOT, DASH), lines.join('\n') + '\n');
  return { rows: rowsAll.length, groups: groups.size };
}

// ── main ───────────────────────────────────────────────────────────────────
function main() {
  const file = arg('--file');
  if (!file) { console.error('ناقص --file'); process.exit(1); }
  const ctx = {
    episode: arg('--episode'), platform: arg('--platform'), point: arg('--point') || 'manual',
    source: arg('--source') || 'csv:manual', dataThrough: arg('--data-through'),
    now: new Date().toISOString(),
    map: arg('--map') ? JSON.parse(arg('--map')) : null,
    allowFuture: flag('--allow-future'),
    platformArg: (arg('--platform') || '').toLowerCase(),
    platformFromFile: null,
  };

  const input = readInput(path.isAbsolute(file) ? file : path.join(ROOT, file));
  const records = input.records;

  if (flag('--list-columns')) {
    console.log(`أعمدة الملف (${input.headers.length}) وخريطة كل عمود:`);
    const unknown = [];
    for (const h of input.headers) {
      const k = norm(h);
      const canon = (ctx.map && (ctx.map[h] ?? ctx.map[k])) ?? aliasIndex.get(k);
      if (canon) console.log(`  ✓ ${h} → ${canon} (${METRICS[canon]})`);
      else { unknown.push(h); console.log(`  ? ${h} → مش في القاموس`); }
    }
    if (unknown.length) console.log(`\nأعمدة محتاجة --map أو تسيبها: ${unknown.join(' · ')}`);
    console.log('\nمفيش كتابة — ده فحص بس.');
    return;
  }
  const firstPlatform = records.map((r) => (r.platform || r.Platform || '').toLowerCase()).find(Boolean);
  if (firstPlatform) ctx.platformFromFile = firstPlatform;
  const epsMap = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'analytics/episodes.json'), 'utf8')); } catch { return {}; } })();
  const episodeOfVideo = (vid) => (typeof epsMap[vid] === 'string' ? epsMap[vid] : (epsMap._details?.[vid]?.name || null));
  const unmappedVideos = [];

  const all = [], skippedAll = [];
  for (const rec of records) {
    if (!rec.episode && !rec.Episode && !ctx.episode) {
      const vid = String(rec.Video || rec.video || rec['Video ID'] || rec.video_id || '').trim();
      const name = vid ? episodeOfVideo(vid) : null;
      if (name) rec.episode = name;
      else if (vid) unmappedVideos.push(vid);
    }
    const { rows, skipped } = toLogRows(rec, ctx);
    all.push(...rows);
    skippedAll.push(...skipped);
  }

  const errs = validate(all, ctx);
  if (errs.length) {
    if (unmappedVideos.length) errs.push(`فيديوهات مش مربوطة بحلقة في analytics/episodes.json: ${unmappedVideos.join(' · ')} — ضيفها هناك أو استخدم --episode`);
    console.error('فشل التحقق:\n- ' + errs.join('\n- ')); process.exit(1);
  }

  const ym = ymOf(ctx.dataThrough);
  const log = loadLog(ym);
  const seen = new Set(log.rows.map(keyOf));
  const added = [], dup = [];
  for (const r of all) {
    const k = keyOf(r);
    if (seen.has(k)) { dup.push(k); continue; }
    seen.add(k);
    added.push(r);
  }
  log.rows.push(...added);

  const skipped = [...new Set(skippedAll)];
  console.log(`صادر: ${records.length} صف · صالح: ${all.length} · جديد: ${added.length} · مكرر: ${dup.length}`);
  if (skipped.length) console.log(`أعمدة اتجاهلت (مش في القاموس — استخدم --map): ${skipped.join(' · ')}`);
  console.log(`data_through = ${ctx.dataThrough} · point = ${ctx.point}${ctx.point === 'T24' ? ' (مبدئي)' : ''}`);

  if (flag('--dry-run')) { console.log('dry-run: مفيش كتابة'); return; }
  const stats = writeAll(log, ym);
  console.log(`اتكتب: ${logPath(ym)} (${log.rows.length} صف في الشهر · ${stats.rows} صف في السجل كله) · ${SUMMARY} · ${DASH} (${stats.groups} صف مسطح)`);
}

main();
