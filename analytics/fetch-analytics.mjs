#!/usr/bin/env node
// أرقام قناة يوتيوب من YouTube Analytics API — قراءة فقط (yt-analytics.readonly).
//
// اللي بيجي من هنا: views · engagedViews · وقت المشاهدة · متوسط المشاهدة · نسبة المشاهدة
//   · المشتركين (زيادة/نقصان) · إعجابات · تعليقات · مشاركات
//   · منحنى الاحتفاظ الكامل (١٠٠ نقطة لكل فيديو) + نسبة الاحتفاظ عند أول ٣ ثواني
//   · مصادر الزيارات · عبارات البحث الحقيقية (YT_SEARCH).
// اللي مابيجيش من هنا (قاعدة مقفولة، مش تخمين): Viewed vs Swiped Away (مفيش API — Studio بس)
//   والانطباعات/CTR (YouTube Reporting API، مش Analytics).
//
// الكريدنشال: من البيئة YT_CLIENT_ID · YT_CLIENT_SECRET · YT_REFRESH_TOKEN
//   أو من ملف بره الريبو عبر --creds-file (نفس المفاتيح الثلاثة).
// ممنوع طباعة أي توكن أو كتابته في أي ملف — السكربت بيمسح أي قيمة سرية من أي رسالة قبل الطباعة.
//
// أمثلة:
//   node analytics/fetch-analytics.mjs --days 28 --dry-run
//   node analytics/fetch-analytics.mjs --video 5kdPvo7pNkA --point T48 --shorts-only
//   node analytics/fetch-analytics.mjs --all --days 90 --skip-terms

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const API = 'https://youtubeanalytics.googleapis.com/v2/reports';
const LOG_PREFIX = 'Library/analytics-log-';
const SUMMARY = 'Library/analytics-summary.json';
const DASH = 'Library/analytics-dashboard.csv';
const RET_DIR = 'Library/retention';
const TRAFFIC_DIR = 'Library/traffic';
const TERMS_DIR = 'Library/search-terms';

const args = process.argv.slice(2);
const arg = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const argsAll = (k) => args.reduce((acc, a, i) => (a === k && args[i + 1] ? [...acc, args[i + 1]] : acc), []);
const flag = (k) => args.includes(k);

// ── المقاييس اللي بتتكتب في السجل (نفس مفاتيح import.mjs) ──────────────────
const METRICS = {
  views: 'count', engaged_views: 'count', likes: 'count', comments: 'count', shares: 'count',
  subscribers_gained: 'count', subscribers_lost: 'count',
  watch_time_seconds: 'seconds', avg_watch_seconds: 'seconds',
  avg_view_pct: 'percent', engaged_ratio_pct: 'percent',
  retention_first3s_pct: 'percent', search_views_share_pct: 'percent',
};

const SECRETS = [];
const redact = (s) => SECRETS.filter(Boolean).reduce((acc, v) => acc.split(v).join('***'), String(s));

function fail(msg) { console.error('فشل: ' + redact(msg)); process.exit(1); }

function creds() {
  let file = {};
  const p = arg('--creds-file');
  if (p) {
    try { file = JSON.parse(fs.readFileSync(p, 'utf8')); }
    catch (e) { fail(`مش قادر أقرا --creds-file: ${e.message}`); }
  }
  const get = (k) => process.env[k] || file[k] || file[k.toLowerCase()];
  const c = { id: get('YT_CLIENT_ID'), secret: get('YT_CLIENT_SECRET'), refresh: get('YT_REFRESH_TOKEN') };
  for (const v of Object.values(c)) if (v) SECRETS.push(String(v).trim());
  const missing = [['YT_CLIENT_ID', c.id], ['YT_CLIENT_SECRET', c.secret], ['YT_REFRESH_TOKEN', c.refresh]]
    .filter(([, v]) => !v).map(([k]) => k);
  if (missing.length) fail(`ناقص: ${missing.join(' · ')} — حطهم في البيئة أو في --creds-file (بره الريبو)`);
  return { id: String(c.id).trim(), secret: String(c.secret).trim(), refresh: String(c.refresh).trim() };
}

async function getToken(c) {
  const body = new URLSearchParams({
    client_id: c.id, client_secret: c.secret, refresh_token: c.refresh, grant_type: 'refresh_token',
  });
  const r = await fetch(TOKEN_URL, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body, signal: AbortSignal.timeout(25000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const code = j.error || `HTTP ${r.status}`;
    const hint = code === 'invalid_grant'
      ? ' — الـrefresh token مرفوض: اتلغى أو اتصدر لحساب تاني أو اتجدد. لازم تصدير جديد.'
      : code === 'invalid_client' ? ' — الـclient id/secret غلط.' : '';
    fail(`توكن الدخول فشل: ${code}${j.error_description ? ' — ' + j.error_description : ''}${hint}`);
  }
  if (!j.access_token) fail('توكن الدخول رجع من غير access_token');
  return j.access_token;
}

async function report(token, params) {
  const url = new URL(API);
  for (const [k, v] of Object.entries(params)) if (v != null && v !== '') url.searchParams.set(k, v);
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = j.error || {};
    const reasons = (e.errors || []).map((x) => x.reason).join(',');
    const hint = r.status === 401 ? ' — الـOAuth مش متظبط أو الـscope ناقص (yt-analytics.readonly).'
      : r.status === 403 ? ' — الـAPI مش مفعّل في المشروع، أو القناة مش على الحساب ده.'
      : reasons.includes('forbidden') ? ' — الصلاحية قراءة بس والاستعلام بيطلب حاجة برّه الـscope.' : '';
    fail(`Analytics API: HTTP ${r.status} ${e.message || ''}${hint}`);
  }
  return j;
}

const ymOf = (iso) => (String(iso).match(/^(\d{4})-(\d{2})/) || []).slice(1).join('-') || new Date().toISOString().slice(0, 7);
const logPath = (ym) => `${LOG_PREFIX}${ym}.json`;
const p2 = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;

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
    try { out.push(...(JSON.parse(fs.readFileSync(path.join(ROOT, 'Library', n), 'utf8')).rows || [])); } catch { /* تجاهل التالف */ }
  }
  return out;
}

// نقطة القياس جزء من المفتاح؛ weekly/manual بيتكرروا كل أسبوع فالتاريخ داخل المفتاح
const keyOf = (r) => [r.episode, r.platform, r.metric, r.point, (r.point === 'weekly' || r.point === 'manual') ? String(r.data_through).slice(0, 10) : ''].join('|');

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

function writeJson(rel, data) {
  const p = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(data, null, 1) + '\n');
  return rel;
}

// آخر duration_seconds مسجّل للحلقة (من fetch.mjs) — من غيره منحنى الاحتفاظ ميتحولش لثواني
function durationOf(episode, rowsAll) {
  let best = null;
  for (const r of rowsAll) {
    if (r.episode !== episode || r.metric !== 'duration_seconds') continue;
    if (!best || Date.parse(r.data_through) >= Date.parse(best.data_through)) best = r;
  }
  return best ? Number(best.value) : null;
}

async function main() {
  const c = creds();
  const token = await getToken(c);

  const end = arg('--end') ? new Date(`${arg('--end')}T12:00:00Z`) : new Date(Date.now() - 2 * 864e5); // Analytics بيتأخر ~٤٨ ساعة
  const start = arg('--start') ? new Date(`${arg('--start')}T12:00:00Z`) : new Date(end.getTime() - Number(arg('--days') || 28) * 864e5);
  const startDate = ymd(start), endDate = ymd(end);
  const point = arg('--point') || 'weekly';
  const nowIso = new Date().toISOString();
  const dataThrough = `${endDate}T23:59+02:00`;
  const shortsOnly = flag('--shorts-only');
  const skipCurves = flag('--skip-curves');
  const skipTerms = flag('--skip-terms');

  const eps = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'analytics/episodes.json'), 'utf8')); } catch { return {}; } })();
  const details = eps._details || {};
  const mapped = Object.keys(eps).filter((k) => !k.startsWith('_'));
  const wanted = argsAll('--video');
  const videos = wanted.length ? wanted : mapped;
  if (!videos.length) fail('مفيش فيديوهات: analytics/episodes.json مفيهوش ولا فيديو مربوط، ولا --video اتحدد');

  const rowsAll = allRows();
  const ym = ymOf(dataThrough);
  const log = loadLog(ym);
  const seen = new Set(allRows().map(keyOf));
  const added = [];
  const notes = [];

  // (١) نداء واحد لكل الفيديوهات: الإجماليات على الفترة
  const totals = await report(token, {
    ids: 'channel==MINE', startDate, endDate, dimensions: 'video',
    metrics: 'views,engagedViews,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,likes,comments,shares,subscribersGained,subscribersLost',
    filters: shortsOnly ? 'creatorContentType==shorts' : null,
    sort: '-views', maxResults: 200,
  });
  const head = totals.columnHeaders || [];
  const byVideo = new Map();
  for (const row of totals.rows || []) {
    const v = {}; head.forEach((h, i) => { v[h.name] = row[i]; });
    if (v.video) byVideo.set(v.video, v);
  }

  for (const vid of videos) {
    const episode = typeof eps[vid] === 'string' ? eps[vid] : (details[vid]?.name || null);
    if (!episode) { notes.push(`${vid}: مش مربوط بحلقة في analytics/episodes.json — اتخطى`); continue; }
    const t = byVideo.get(vid);
    if (!t) { notes.push(`${episode}: مفيش صف في تقرير الفترة (يمكن الفيديو برّه الفترة أو مش Shorts)`); continue; }

    const push = (metric, value) => {
      if (value == null || !Number.isFinite(Number(value))) return;
      const row = {
        episode, platform: 'youtube', metric, value: Number(value), unit: METRICS[metric], point,
        source: 'youtube_analytics_api', fetched_at: nowIso, data_through: dataThrough,
        provisional: point === 'T24', note: '',
      };
      if (seen.has(keyOf(row))) return;
      seen.add(keyOf(row));
      added.push(row);
    };

    const views = Number(t.views) || 0;
    push('views', t.views);
    push('engaged_views', t.engagedViews);
    push('watch_time_seconds', t.estimatedMinutesWatched != null ? Math.round(Number(t.estimatedMinutesWatched) * 60) : null);
    push('avg_watch_seconds', t.averageViewDuration);
    push('avg_view_pct', t.averageViewPercentage);
    push('likes', t.likes); push('comments', t.comments); push('shares', t.shares);
    push('subscribers_gained', t.subscribersGained); push('subscribers_lost', t.subscribersLost);
    if (views > 0 && t.engagedViews != null) push('engaged_ratio_pct', Math.round((Number(t.engagedViews) / views) * 1000) / 10);

    // (٢) منحنى الاحتفاظ — ١٠٠ نقطة
    if (!skipCurves) {
      const curve = await report(token, {
        ids: 'channel==MINE', startDate, endDate, dimensions: 'elapsedVideoTimeRatio',
        metrics: 'audienceWatchRatio,relativeRetentionPerformance', filters: `video==${vid}`,
      });
      const pts = (curve.rows || []).map((r) => ({ ratio: Number(r[0]), watch: Number(r[1]), rel: Number(r[2]) }))
        .filter((x) => Number.isFinite(x.ratio) && Number.isFinite(x.watch));
      if (pts.length) {
        const rel = writeJson(`${RET_DIR}/${vid}.json`, {
          video_id: vid, episode, window: { startDate, endDate }, generated_at: nowIso,
          points: pts, note: 'audienceWatchRatio عند كل نقطة من عمر الفيديو (elapsedVideoTimeRatio 0.01→1.0).',
        });
        const dur = durationOf(episode, rowsAll);
        if (dur && dur > 0) {
          const target = Math.min(1, 3 / dur);
          const near = pts.reduce((a, b) => (Math.abs(b.ratio - target) < Math.abs(a.ratio - target) ? b : a), pts[0]);
          push('retention_first3s_pct', Math.round(near.watch * 1000) / 10);
        } else {
          notes.push(`${episode}: منحنى الاحتفاظ اتسجل (${rel}) بس نسبة أول ٣ ثواني محتاجة duration_seconds — شغّل fetch.mjs الأول`);
        }
      } else {
        notes.push(`${episode}: منحنى الاحتفاظ رجع فاضي (يوتيوب مابيرجعش منحنى لفيديوهات مشاهداتها قليلة)`);
      }
    }

    // (٣) مصادر الزيارات
    const traffic = await report(token, {
      ids: 'channel==MINE', startDate, endDate, dimensions: 'insightTrafficSourceType',
      metrics: 'views', filters: `video==${vid}`, sort: '-views',
    });
    const trows = (traffic.rows || []).map((r) => ({ source: r[0], views: Number(r[1]) }));
    if (trows.length) {
      writeJson(`${TRAFFIC_DIR}/${vid}.json`, { video_id: vid, episode, window: { startDate, endDate }, generated_at: nowIso, sources: trows });
      const total = trows.reduce((s, x) => s + x.views, 0);
      const search = trows.find((x) => x.source === 'YT_SEARCH');
      if (total > 0 && search) push('search_views_share_pct', Math.round((search.views / total) * 1000) / 10);
    }

    // (٤) عبارات البحث الحقيقية
    if (!skipTerms) {
      const terms = await report(token, {
        ids: 'channel==MINE', startDate, endDate, dimensions: 'insightTrafficSourceDetail',
        metrics: 'views', filters: `video==${vid};insightTrafficSourceType==YT_SEARCH`, sort: '-views', maxResults: 25,
      });
      const list = (terms.rows || []).map((r) => ({ term: r[0], views: Number(r[1]) }));
      if (list.length) writeJson(`${TERMS_DIR}/${vid}.json`, { video_id: vid, episode, window: { startDate, endDate }, generated_at: nowIso, terms: list });
    }
  }

  console.log(`فترة: ${startDate} → ${endDate} · نقطة: ${point}${shortsOnly ? ' · Shorts بس' : ''}`);
  console.log(`فيديوهات اتفحصت: ${videos.length} · صفوف جديدة: ${added.length}`);
  if (notes.length) console.log('ملاحظات:\n- ' + [...new Set(notes)].join('\n- '));

  if (flag('--dry-run')) { console.log('dry-run: مفيش كتابة'); return; }
  if (!added.length) { console.log('مفيش صف جديد — مفيش كتابة'); return; }
  for (const r of added) log.rows.push(r);
  const st = writeAll(log, ym);
  console.log(`اتكتب: ${logPath(ym)} (${log.rows.length} صف في الشهر · ${st.rows} في السجل) · ${SUMMARY} · ${DASH}`);
}

main().catch((e) => fail(e.message));
