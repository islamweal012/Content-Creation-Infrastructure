#!/usr/bin/env node
// السحب الآلي لأرقام يوتيوب — YouTube Data API v3 بس (مفيش Analytics API لسه).
// اللي بيجي من الـData API: مشاهدات · إعجابات · تعليقات · مدة الفيديو · إجمالي القناة.
// اللي مابيجيش منه ومحتاج YouTube Analytics API: انطباعات · CTR · احتفاظ · مصادر الزيارات ·
//   عبارات البحث · Viewed vs Swiped Away. أي رقم منهم مش بيتكتب هنا — مفيش تخمين.
//
// المفتاح: من الخزنة عبر ملف (tools vault write-file) — ممنوع يتطبع أو يتكتب في أي ملف.
//   node analytics/fetch.mjs --key-file /home/sandbox/.vault/.../password
//   أو YT_API_KEY_FILE=/path node analytics/fetch.mjs
//
// نقاط القياس: T24 · T48 · T7 — بتتحسب من عمر الفيديو نفسه (publishedAt)، مش من ساعة التشغيل.
// كل نقطة بتتسجل مرة واحدة لكل فيديو. و--snapshot بيسجل لمحة قناة النهاردة.

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const API = 'https://www.googleapis.com/youtube/v3';
const DEFAULT_CHANNEL = 'UCCCqVRkFmuMlJjIGqpQGr_A';
const LOG_PREFIX = 'Library/analytics-log-';
const SUMMARY = 'Library/analytics-summary.json';
const DASH = 'Library/analytics-dashboard.csv';

const args = process.argv.slice(2);
const arg = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const flag = (k) => args.includes(k);

const METRICS = {
  views: 'count', likes: 'count', comments: 'count',
  subscribers_total: 'count', views_total: 'count', videos_total: 'count',
  duration_seconds: 'seconds',
};

const MILESTONES = [['T24', 24], ['T48', 48], ['T7', 168]];

let requests = 0;
const key = (() => {
  const p = arg('--key-file') || process.env.YT_API_KEY_FILE;
  if (!p) { console.error('ناقص --key-file (أو YT_API_KEY_FILE)'); process.exit(1); }
  const v = fs.readFileSync(p, 'utf8').trim();
  if (!v) { console.error('ملف المفتاح فاضي'); process.exit(1); }
  return v;
})();

async function api(endpoint, params) {
  const url = new URL(`${API}/${endpoint}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  requests++;
  const r = await fetch(url, { headers: { 'X-Goog-Api-Key': key }, signal: AbortSignal.timeout(25000) });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = body.error || {};
    const msg = `HTTP ${r.status} ${err.status || ''} — ${err.message || 'بدون رسالة'}`;
    if (err.errors?.some((e) => e.reason === 'quotaExceeded')) {
      console.error(`الحصة خلصت: ${msg}`);
      console.error(`اتصرف ${requests} نداء. السحب بيوقف هنا — مفيش استنتاج من بيانات ناقصة.`);
      process.exit(2);
    }
    throw new Error(`${endpoint}: ${msg}`);
  }
  return body;
}

const ymOf = (iso) => (String(iso).match(/^(\d{4})-(\d{2})/) || []).slice(1).join('-') || new Date().toISOString().slice(0, 7);
const logPath = (ym) => `${LOG_PREFIX}${ym}.json`;

function loadLog(ym) {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(ROOT, logPath(ym)), 'utf8'));
    return { purpose: j.purpose, schema_version: 1, metric_version: j.metric_version || 1, rows: j.rows || [] };
  } catch {
    return { purpose: `سجل أرقام المنصات — ${ym} — صيغة طويلة. كل صف فيه fetched_at وdata_through.`, schema_version: 1, metric_version: 1, rows: [] };
  }
}

function allRows() {
  const dir = path.join(ROOT, 'Library');
  const out = [];
  let names = [];
  try { names = fs.readdirSync(dir); } catch { return out; }
  for (const n of names) {
    if (!/^analytics-log-(\d{4}-\d{2})\.json$/.test(n) && n !== 'analytics-log.json') continue;
    try { out.push(...(JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')).rows || [])); } catch {}
  }
  return out;
}

// مفتاح التكرار: نقطة القياس مرة واحدة لكل فيديو. اللمحة اليومية مرة لكل يوم.
const keyOf = (r) => r.point === 'snapshot'
  ? [r.episode, r.platform, r.metric, r.point, String(r.data_through).slice(0, 10)].join('|')
  : [r.episode, r.platform, r.metric, r.point].join('|');

function writeAll(log, ym) {
  fs.mkdirSync(path.join(ROOT, 'Library'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, logPath(ym)), JSON.stringify(log, null, 1) + '\n');
  const rowsAll = allRows();

  const latest = new Map();
  for (const r of rowsAll) {
    const k = [r.episode, r.platform, r.metric].join('|');
    const cur = latest.get(k);
    if (!cur || Date.parse(r.data_through) >= Date.parse(cur.data_through)) latest.set(k, r);
  }
  fs.writeFileSync(path.join(ROOT, SUMMARY), JSON.stringify({ updated_at: new Date().toISOString(), rows: [...latest.values()] }, null, 1) + '\n');

  const groups = new Map();
  for (const r of rowsAll) {
    const k = [r.episode, r.platform, r.point, r.data_through].join('|');
    if (!groups.has(k)) groups.set(k, { episode: r.episode, platform: r.platform, point: r.point, data_through: r.data_through, fetched_at: r.fetched_at, provisional: r.provisional });
    groups.get(k)[r.metric] = r.value;
  }
  // أعمدة ديناميكية: كل المقاييس المعروفة + أي مقياس ظهر في السجل
  const seen = new Set();
  for (const g of groups.values()) for (const k of Object.keys(g)) seen.add(k);
  const known = Object.keys(METRICS);
  const metricCols = [...known, ...[...seen].filter((k) => !known.includes(k) && !['episode', 'platform', 'point', 'data_through', 'fetched_at', 'provisional'].includes(k))];
  const head = ['episode', 'platform', 'point', 'data_through', 'fetched_at', 'provisional', ...metricCols];
  const lines = [head.join(',')];
  for (const g of groups.values()) lines.push(head.map((h) => g[h] ?? '').join(','));
  fs.writeFileSync(path.join(ROOT, DASH), lines.join('\n') + '\n');
  return { rows: rowsAll.length, groups: groups.size };
}

const isoDurationToSec = (d) => {
  const m = String(d).match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return null;
  const [, dd, hh, mm, ss] = m.map((x) => (x ? Number(x) : 0));
  return dd * 86400 + hh * 3600 + mm * 60 + ss;
};

async function main() {
  const channelId = arg('--channel') || (() => {
    try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'analytics/config.json'), 'utf8')).channel_id; } catch { return null; }
  })() || DEFAULT_CHANNEL;
  const now = new Date();
  const nowIso = now.toISOString();
  const ym = ymOf(nowIso);
  const log = loadLog(ym);
  const seen = new Set(allRows().map(keyOf));
  const added = [];

  // (١) القناة: uploads + الإجماليات
  const ch = await api('channels', { part: 'contentDetails,statistics,snippet', id: channelId });
  const c = ch.items?.[0];
  if (!c) throw new Error(`مفيش قناة بالمعرّف ${channelId}`);
  const uploads = c.contentDetails?.relatedPlaylists?.uploads;

  if (flag('--snapshot') || !arg('--points')) {
    for (const [metric, raw] of [['subscribers_total', c.statistics?.subscriberCount], ['views_total', c.statistics?.viewCount], ['videos_total', c.statistics?.videoCount]]) {
      const value = Number(raw);
      if (!Number.isFinite(value)) continue;
      added.push({ episode: '__channel__', platform: 'youtube', metric, value, unit: METRICS[metric], point: 'snapshot', source: 'youtube_data_api', fetched_at: nowIso, data_through: nowIso, provisional: false, note: '' });
    }
  }

  // (٢) آخر الفيديوهات
  const pl = await api('playlistItems', { part: 'snippet,contentDetails', playlistId: uploads, maxResults: '50' });
  const items = (pl.items || []).map((i) => ({ videoId: i.contentDetails?.videoId, publishedAt: i.snippet?.publishedAt })).filter((x) => x.videoId);

  const episodes = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'analytics/episodes.json'), 'utf8')); } catch { return {}; } })();
  const unmapped = [];

  // (٣) إحصائيات الفيديوهات — ٥٠ في النداء
  const stats = [];
  for (let i = 0; i < items.length; i += 50) {
    const ids = items.slice(i, i + 50).map((x) => x.videoId).join(',');
    const v = await api('videos', { part: 'snippet,statistics,contentDetails', id: ids, maxResults: '50' });
    stats.push(...(v.items || []));
  }

  const wanted = (arg('--points') || 'T24,T48,T7').split(',').map((s) => s.trim()).filter(Boolean);
  // فترة سماح: النقطة بتتسجل بس لو عمر الفيديو لسه قريب منها. فيديو قديم مايتكتبلهوش T24 بقيمة النهاردة —
  // ده كان هيولّد ٣ صفوف متطابقة بأرقام مش بتاعة اللحظة اللي بيقول عليها.
  const graceH = Number(arg('--grace-hours') ?? 36);
  const missed = [];
  const byId = new Map(stats.map((s) => [s.id, s]));

  for (const it of items) {
    const v = byId.get(it.videoId);
    if (!v) continue;
    const episode = episodes[it.videoId];
    if (!episode) { unmapped.push(`${it.videoId} (${v.snippet?.title || '?'})`); continue; }
    const ageH = (now - new Date(it.publishedAt)) / 36e5;
    for (const [point, hours] of MILESTONES) {
      if (!wanted.includes(point) || ageH < hours) continue;
      if (ageH > hours + graceH) { missed.push(`${episode} ${point} (+${Math.round(ageH - hours)} ساعة)`); continue; }
      const rows = [
        ['views', Number(v.statistics?.viewCount)],
        ['likes', Number(v.statistics?.likeCount)],
        ['comments', Number(v.statistics?.commentCount)],
        ['duration_seconds', isoDurationToSec(v.contentDetails?.duration)],
      ];
      const late = Math.round(ageH - hours);
      for (const [metric, value] of rows) {
        if (!Number.isFinite(value)) continue;
        const row = {
          episode, platform: 'youtube', metric, value, unit: METRICS[metric], point,
          source: 'youtube_data_api', fetched_at: nowIso, data_through: nowIso,
          provisional: point === 'T24',
          note: late > 6 ? `متأخر ${late} ساعة عن النقطة` : '',
        };
        if (seen.has(keyOf(row))) continue;
        added.push(row);
      }
    }
  }

  for (const r of added) { seen.add(keyOf(r)); log.rows.push(r); }

  console.log(`قناة: ${c.snippet?.title} · ${channelId}`);
  console.log(`فيديوهات في الـuploads: ${items.length} · ليها حلقة معروفة: ${items.length - unmapped.length}`);
  if (unmapped.length) console.log(`فيديوهات من غير حلقة في analytics/episodes.json (اتخطّت): ${unmapped.length} فيديو`);
  if (missed.length) console.log(`نقاط فات وقتها (أقدم من ${graceH} ساعة سماح — مش بتتسجل): ${missed.join(' · ')}`);
  console.log(`صفوف جديدة: ${added.length} · نداءات API: ${requests} وحدة تقريبًا`);
  const byPoint = {};
  for (const r of added) byPoint[r.point] = (byPoint[r.point] || 0) + 1;
  console.log(`التوزيع: ${Object.entries(byPoint).map(([k, v]) => `${k}=${v}`).join(' · ') || 'مفيش'}`);

  if (flag('--dry-run')) { console.log('dry-run: مفيش كتابة'); return; }
  if (!added.length) { console.log('مفيش جديد — مفيش كتابة'); return; }
  const st = writeAll(log, ym);
  console.log(`اتكتب: ${logPath(ym)} (${log.rows.length} صف في الشهر · ${st.rows} في السجل) · ${SUMMARY} · ${DASH}`);
}

main().catch((e) => { console.error('فشل: ' + e.message); process.exit(1); });
