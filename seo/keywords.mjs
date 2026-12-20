#!/usr/bin/env node
// الوحدة ١ — كلمات البحث والنصوص المحسّنة (SEO) لقناة «زاد في دقيقة».
//
// المصادر: Google autocomplete + YouTube autocomplete (مصر · عربي) + Google Trends (مصر).
// المخرج: Library/seo-bank.json (مصرف الكلمات) + Library/seo/texts-<episode>.json (نصوص لكل منصة).
//
// قواعد التشغيل:
//   - مفيش متصفح ومفيش لمس لأي بروفايل نشر — الشبكة بس من غير جلسات.
//   - مفيش أي مفتاح API. Google Trends مش API رسمي: لازم تسخين بكوكي + فاصل ≥ ١٫٣ ثانية بين الطلبات.
//   - كل رقم في المخرج مكتوب جنبه مصدره؛ وأي مصدر فشل بيتسجل في failures بأمره صريح — مفيش تجميل.
//   - مفيش أرقام قرارات جديدة هنا. أي حاجة محتاجة قرار بتطلع في التقرير كسؤال.
//
// الاستخدام:
//   node seo/keywords.mjs                        # تشغيل كامل: يجيب البيانات ويبني المصرف والنصوص
//   node seo/keywords.mjs --offline              # يبني من الكاش على القرص (من غير شبكة)
//   node seo/keywords.mjs --episodes v17f,v2f    # نصوص حلقات معينة بس
//   node seo/keywords.mjs --dry-run              # يجيب ويطبع من غير ما يكتب أي ملف

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const CFG = JSON.parse(fs.readFileSync(path.join(ROOT, 'seo/config.json'), 'utf8'));
const L = CFG.limits;

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const val = (name, dflt = null) => { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] ? argv[i + 1] : dflt; };

const GEO = val('--geo', CFG.geo);
const HL = val('--hl', CFG.hl);
const OFFLINE = flag('--offline');
const DRY = flag('--dry-run');
const QUIET = flag('--quiet');
const NO_TRENDS = flag('--no-trends');
const CACHE = path.join(ROOT, CFG.cache_dir);
const BANK_PATH = path.join(ROOT, val('--out', CFG.outputs.bank));
const TEXTS_DIR = path.join(ROOT, val('--texts-dir', CFG.outputs.texts_dir));

const log = (...a) => { if (!QUIET) console.log(...a); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nowISO = () => new Date().toISOString();

// ── سجل الطلبات: كل نداء بيتحسب، والسقف بيتحترم ─────────────────────────────
const stats = { requests: 0, cached: 0, failures: [] };
const fail = (source, detail) => { stats.failures.push({ source, detail, at: nowISO() }); };

// ── كاش على القرص: نفس الطلب ما يتكررش في نفس اليوم ─────────────────────────
const cacheFile = (key) => path.join(CACHE, key.replace(/[^\w\u0600-\u06FF-]+/g, '_').slice(0, 120) + '.json');
function cacheRead(key) {
  try {
    const raw = JSON.parse(fs.readFileSync(cacheFile(key), 'utf8'));
    if (raw.date === new Date().toISOString().slice(0, 10)) { stats.cached++; return raw.value; }
  } catch {}
  return null;
}
function cacheWrite(key, value) {
  if (DRY) return;
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(cacheFile(key), JSON.stringify({ date: new Date().toISOString().slice(0, 10), key, value }));
}

// ── HTTP بجلسة كوكيز يدوية (Trends محتاجها) ─────────────────────────────────
const jar = new Map();
function cookieHeader() { return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; '); }
function storeCookies(res) {
  const list = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
  for (const c of list) {
    const [pair] = c.split(';');
    const i = pair.indexOf('=');
    if (i > 0) jar.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
  }
}
async function httpGet(url, { referer = null, decode = 'utf8' } = {}) {
  if (stats.requests >= L.max_requests) throw new Error('وصلنا سقف الطلبات (' + L.max_requests + ')');
  stats.requests++;
  const headers = { 'User-Agent': CFG.user_agent, 'Accept-Language': 'ar-EG,ar;q=0.9,en;q=0.6' };
  if (jar.size) headers.Cookie = cookieHeader();
  if (referer) headers.Referer = referer;
  const res = await fetch(url, { headers, redirect: 'manual', signal: AbortSignal.timeout(L.http_timeout_ms) });
  storeCookies(res);
  const buf = Buffer.from(await res.arrayBuffer());
  // ملاحظة مقاسة: رد يوتيوب بيعلن charset غلط، فبنفكّ الترميز بنفسنا UTF-8
  const text = decode === 'utf8' ? buf.toString('utf8') : new TextDecoder(decode).decode(buf);
  return { status: res.status, text, location: res.headers.get('location') };
}

// ── Autocomplete ────────────────────────────────────────────────────────────
function parseSuggestJson(text) {
  const t = text.trim().replace(/^\)\]\}'[^\n]*\n?/, '');
  const j = JSON.parse(t);
  return Array.isArray(j) && Array.isArray(j[1]) ? j[1].filter((s) => typeof s === 'string') : [];
}
function parseSuggestJsonp(text) {
  const start = text.indexOf('(');
  const end = text.lastIndexOf(')');
  if (start < 0 || end < 0) return [];
  const j = JSON.parse(text.slice(start + 1, end));
  return Array.isArray(j) && Array.isArray(j[1]) ? j[1].map((row) => (Array.isArray(row) ? row[0] : row)).filter((s) => typeof s === 'string') : [];
}

async function googleSuggest(q) {
  const key = `gs|${GEO}|${HL}|${q}`;
  const hit = cacheRead(key);
  if (hit) return hit;
  if (OFFLINE) return [];
  const url = `${CFG.endpoints.google_suggest}?client=chrome&hl=${HL}&gl=${GEO.toLowerCase()}&q=${encodeURIComponent(q)}`;
  const r = await httpGet(url);
  if (r.status !== 200) { fail('google_suggest', `${q} → HTTP ${r.status}`); return []; }
  const out = parseSuggestJson(r.text);
  cacheWrite(key, out);
  return out;
}
async function youtubeSuggest(q) {
  const key = `ys|${GEO}|${HL}|${q}`;
  const hit = cacheRead(key);
  if (hit) return hit;
  if (OFFLINE) return [];
  const url = `${CFG.endpoints.youtube_suggest}?client=youtube&ds=yt&hl=${HL}&gl=${GEO}&q=${encodeURIComponent(q)}`;
  const r = await httpGet(url);
  if (r.status !== 200) { fail('youtube_suggest', `${q} → HTTP ${r.status}`); return []; }
  const out = parseSuggestJsonp(r.text);
  cacheWrite(key, out);
  return out;
}

// ── Google Trends (غير رسمي) ────────────────────────────────────────────────
let trendsWarmed = false;
let trendsBlocked = false; // لو جوجل رماك على /sorry مرة، بنوقف كل طلبات Trends في نفس التشغيل
function isBlockedResponse(r) {
  return r.status === 429 || (r.status >= 300 && r.status < 400 && (r.location || '').includes('/sorry'));
}
async function trendsWarm() {
  if (trendsWarmed || OFFLINE) return trendsWarmed;
  try {
    // الطلب الأول بيرجع ٤٢٩/٣٠٢ أحيانًا، بس بيسيب الكوكيز — ده اللي بيفتح اللي بعده
    const w = await httpGet(`${CFG.endpoints.trends_warm}?geo=${GEO}&hl=${HL}`);
    if (isBlockedResponse(w)) { trendsBlocked = true; fail('trends_warm', `HTTP ${w.status} — جوجل رمانا على صفحة التحقق (حجب مؤقت للـIP)`); return false; }
    trendsWarmed = true;
  } catch (e) { fail('trends_warm', e.message); }
  return trendsWarmed;
}
async function trendsExplore(keywords) {
  const key = `te|${GEO}|${HL}|${keywords.join('|')}`;
  const hit = cacheRead(key);
  if (hit) return hit;
  if (OFFLINE || NO_TRENDS || trendsBlocked) return null;
  if (!(await trendsWarm())) { fail('trends_explore', 'التسخين فشل — مفيش كوكيز'); return null; }
  await sleep(L.min_delay_trends_ms);
  const req = JSON.stringify({
    comparisonItem: keywords.map((k) => ({ keyword: k, geo: GEO, time: CFG.trends_time })),
    category: 0, property: '',
  });
  const url = `${CFG.endpoints.trends_explore}?hl=${HL}&tz=${CFG.tz}&req=${encodeURIComponent(req)}`;
  const r = await httpGet(url, { referer: `${CFG.endpoints.trends_warm}?geo=${GEO}&hl=${HL}` });
  if (isBlockedResponse(r)) { trendsBlocked = true; fail('trends_explore', `HTTP ${r.status} — حجب مؤقت (${(r.location || '').slice(0, 60)})`); return null; }
  if (r.status !== 200) { fail('trends_explore', `HTTP ${r.status}${r.location ? ' → ' + r.location.slice(0, 80) : ''}`); return null; }
  const body = r.text.replace(/^\)\]\}'[^\n]*\n?/, '');
  let json;
  try { json = JSON.parse(body); } catch (e) { fail('trends_explore', 'رد مش JSON: ' + e.message); return null; }
  cacheWrite(key, json);
  return json;
}
async function trendsWidget(widget, kind) {
  const ep = kind === 'series' ? CFG.endpoints.trends_series : CFG.endpoints.trends_related;
  const key = `tw|${kind}|${widget.token}`;
  const hit = cacheRead(key);
  if (hit) return hit;
  if (OFFLINE || NO_TRENDS || trendsBlocked) return null;
  await sleep(L.min_delay_trends_ms);
  const url = `${ep}?hl=${HL}&tz=${CFG.tz}&req=${encodeURIComponent(JSON.stringify(widget.request))}&token=${encodeURIComponent(widget.token)}`;
  const r = await httpGet(url, { referer: `${CFG.endpoints.trends_warm}?geo=${GEO}&hl=${HL}` });
  if (isBlockedResponse(r)) { trendsBlocked = true; fail(`trends_${kind}`, `HTTP ${r.status} — حجب مؤقت`); return null; }
  if (r.status !== 200) { fail(`trends_${kind}`, `HTTP ${r.status}`); return null; }
  try { const j = JSON.parse(r.text.replace(/^\)\]\}'[^\n]*\n?/, '')); cacheWrite(key, j); return j; } catch (e) { fail(`trends_${kind}`, 'رد مش JSON'); return null; }
}
function trendsMomentum(timelineData, idx = 0) {
  const vals = (timelineData || []).map((p) => (Array.isArray(p.value) ? p.value[idx] : p.value)).filter((v) => typeof v === 'number');
  if (vals.length < 8) return null;
  const last4 = vals.slice(-4), prev4 = vals.slice(-8, -4);
  const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  const a = avg(last4), b = avg(prev4);
  if (!b) return null;
  return { last4: +a.toFixed(1), prev4: +b.toFixed(1), delta_pct: +(((a - b) / b) * 100).toFixed(1) };
}
async function trendsTrendingNow() {
  const key = `tr|${GEO}`;
  const hit = cacheRead(key);
  if (hit) return hit;
  if (OFFLINE) return [];
  const r = await httpGet(`${CFG.endpoints.trends_trending_rss}?geo=${GEO}`);
  if (r.status !== 200) { fail('trends_trending_rss', `HTTP ${r.status}`); return []; }
  const items = [...r.text.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
    const blk = m[1];
    const title = (blk.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '';
    const traffic = (blk.match(/<ht:approx_traffic>([\s\S]*?)<\/ht:approx_traffic>/) || [])[1] || null;
    return { term: decodeXml(title.trim()), approx_traffic: traffic };
  }).filter((x) => x.term);
  cacheWrite(key, items);
  return items;
}
function decodeXml(s) {
  return s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}

// ── جمع الكلمات ────────────────────────────────────────────────────────────
function normalize(s) {
  return s.trim()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')   // تشكيل وتطويل
    .replace(/[إأآا]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ');
}
const SEED_FROM_EPISODE = (ep) => (ep.seeds || []).map(normalize);
const seedList = () => (val('--seeds') ? val('--seeds').split(',').map((s) => s.trim()) : CFG.seeds).slice(0, L.max_seeds);

async function collect() {
  const seeds = seedList();
  const rows = new Map(); // normalized -> row
  const NOISE = (CFG.filters && CFG.filters.noise_words || []).map(normalize);
  const VOCAB = (CFG.filters && CFG.filters.topic_vocabulary || []).map(normalize);
  const isSeed = (n) => seeds.some((s) => normalize(s) === n);
  const hasNoise = (n) => NOISE.some((w) => w && n.includes(w));
  const vocabHits = (n) => VOCAB.filter((w) => w && n.includes(w)).length;
  const touch = (term, seed) => {
    const n = normalize(term);
    if (!n || n.length < 3) return null;
    if (hasNoise(n)) return null;
    if (!isSeed(n) && vocabHits(n) === 0 && !seeds.some((s) => n.includes(normalize(s)))) return null;
    if (!rows.has(n)) rows.set(n, { term: term.trim(), norm: n, sources: new Set(), google_rank: null, youtube_rank: null, seeds: new Set(), is_seed: false });
    const r = rows.get(n);
    if (seed) r.seeds.add(normalize(seed));
    return r;
  };
  seeds.forEach((s) => { const r = touch(s, s); if (r) r.is_seed = true; });

  for (const seed of seeds) {
    let g = [], y = [];
    try { g = await googleSuggest(seed); } catch (e) { fail('google_suggest', `${seed}: ${e.message}`); }
    await sleep(L.min_delay_autocomplete_ms);
    try { y = await youtubeSuggest(seed); } catch (e) { fail('youtube_suggest', `${seed}: ${e.message}`); }
    await sleep(L.min_delay_autocomplete_ms);
    g.slice(0, L.max_suggestions_per_seed).forEach((t, i) => { const r = touch(t, seed); if (r) { r.sources.add('google_suggest'); r.google_rank = r.google_rank === null ? i + 1 : Math.min(r.google_rank, i + 1); } });
    y.slice(0, L.max_suggestions_per_seed).forEach((t, i) => { const r = touch(t, seed); if (r) { r.sources.add('youtube_suggest'); r.youtube_rank = r.youtube_rank === null ? i + 1 : Math.min(r.youtube_rank, i + 1); } });
    log(`  ${seed} → google ${g.length} · youtube ${y.length}`);
  }
  return rows;
}

// ── Trends للكلمات الأعلى ترشيحًا ───────────────────────────────────────────
function touchRow(rows, term, seed) {
  const n = normalize(term);
  if (!n || n.length < 3) return null;
  const NOISE = (CFG.filters && CFG.filters.noise_words || []).map(normalize);
  if (NOISE.some((w) => w && n.includes(w))) return null;
  if (!rows.has(n)) rows.set(n, { term: term.trim(), norm: n, sources: new Set(), google_rank: null, youtube_rank: null, seeds: new Set(), is_seed: false });
  const r = rows.get(n);
  if (seed) r.seeds.add(normalize(seed));
  return r;
}
async function enrichWithTrends(rows) {
  const trending = await trendsTrendingNow();
  if (NO_TRENDS || trendsBlocked) { log('  Trends متخطّي (' + (NO_TRENDS ? '--no-trends' : 'محجوب مؤقتًا') + ')'); return trending; }
  trending.forEach((t) => { const r = rows.get(normalize(t.term)); if (r) { r.sources.add('trends_trending'); r.approx_traffic = t.approx_traffic; } });

  const ranked = [...rows.values()]
    .sort((a, b) => (b.sources.size - a.sources.size) || ((a.google_rank || 99) - (b.google_rank || 99)))
    .slice(0, L.trends_keywords);
  const results = {};
  for (let i = 0; i < ranked.length; i += 5) {
    const chunk = ranked.slice(i, i + 5);
    const exp = await trendsExplore(chunk.map((r) => r.term));
    if (!exp) continue;
    const widgets = exp.widgets || [];
    const series = widgets.find((w) => w.id === 'TIMESERIES');
    const timeline = series ? await trendsWidget(series, 'series') : null;
    const tl = timeline && timeline.default ? timeline.default.timelineData : null;
    if (tl) {
      chunk.forEach((r, idx) => {
        const mom = trendsMomentum(tl, idx);
        if (mom) { r.trends = { ...(r.trends || {}), ...mom, source: 'trends_series_multi' }; r.sources.add('trends_series'); }
      });
    }
    for (const w of widgets.filter((x) => x.id.startsWith('RELATED_QUERIES'))) {
      const idx = Number(w.id.split('_').pop()); // RELATED_QUERIES_0 → 0
      const owner = chunk[idx];
      if (!owner) continue;
      const rel = await trendsWidget(w, 'related');
      const lists = rel && rel.default ? rel.default.rankedList : null;
      if (!lists) continue;
      const top = (lists[0] && lists[0].rankedKeyword || []).slice(0, 10).map((k) => ({ query: k.query, value: k.value }));
      const rising = (lists[1] && lists[1].rankedKeyword || []).slice(0, 10).map((k) => ({ query: k.query, value: k.formattedValue || k.value }));
      owner.sources.add('trends_related');
      owner.trends = { ...(owner.trends || {}), related_top: top, related_rising: rising };
      for (const q of [...top, ...rising]) {
        const r = touchRow(rows, q.query, owner.term);
        if (r) { r.sources.add('trends_related'); r.trends_related_value = typeof q.value === 'number' ? q.value : r.trends_related_value; }
      }
    }
  }
  // تمريرة فردية: كل كلمة لوحدها عشان الرقم يبقى بالنسبة لها هي، مش بالنسبة لأقوى كلمة في المقارنة
  const individual = ranked.slice(0, L.trends_series_individual || 0);
  for (const r of individual) {
    const exp = await trendsExplore([r.term]);
    const series = exp && (exp.widgets || []).find((w) => w.id === 'TIMESERIES');
    if (!series) continue;
    const tl = await trendsWidget(series, 'series');
    const mom = tl && tl.default ? trendsMomentum(tl.default.timelineData, 0) : null;
    if (mom) { r.trends = { ...(r.trends || {}), solo: mom, source: 'trends_series_solo' }; r.sources.add('trends_series'); }
  }
  return trending;
}

// ── التقييم: كل نقطة ليها سبب، والتفكيك مكتوب في المخرج ─────────────────────
function score(row, weights) {
  const parts = {};
  parts.coverage = row.sources.size >= 3 ? 1 : row.sources.size === 2 ? 0.75 : 0.35;
  const rank = Math.min(row.google_rank || 11, row.youtube_rank || 11);
  parts.position = rank <= 1 ? 1 : rank <= 3 ? 0.8 : rank <= 5 ? 0.55 : 0.3;
  parts.trends = row.trends_related_value ? Math.min(row.trends_related_value / 100, 1) : 0;
  const d = row.trends && typeof row.trends.delta_pct === 'number' ? row.trends.delta_pct : null;
  parts.momentum = d === null ? 0.4 : d >= 25 ? 1 : d >= 0 ? 0.7 : d >= -25 ? 0.4 : 0.15;
  const vocab = (CFG.filters && CFG.filters.topic_vocabulary || []).map(normalize);
  const hits = vocab.filter((w) => w && row.norm.includes(w)).length;
  parts.relevance = row.is_seed ? 1 : hits >= 2 ? 1 : hits === 1 ? 0.6 : 0.2;
  let total = 0;
  for (const k of Object.keys(parts)) total += (parts[k] * (weights[k] || 0));
  return { score: Math.round(total), parts: Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, +v.toFixed(2)])) };
}

function buildBank(rows, trending) {
  const keywords = [...rows.values()].map((r) => {
    const s = score(r, CFG.weights);
    return {
      term: r.term,
      sources: [...r.sources].sort(),
      score: s.score,
      score_parts: s.parts,
      seeds: [...r.seeds],
      autocomplete: { google_rank: r.google_rank, youtube_rank: r.youtube_rank },
      trends: r.trends || null,
      approx_traffic: r.approx_traffic || null,
    };
  }).sort((a, b) => b.score - a.score || a.term.localeCompare(b.term, 'ar'));

  return {
    schema: 1,
    generated_at: nowISO(),
    geo: GEO,
    language: HL,
    windows: { trends_time: CFG.trends_time },
    counts: {
      seeds: seedList().length,
      keywords: keywords.length,
      with_trends: keywords.filter((k) => k.trends).length,
      trending_now: trending.length,
      requests: stats.requests,
      cache_hits: stats.cached,
      failures: stats.failures.length,
    },
    sources_status: sourceStatus(),
    trending_now: trending,
    keywords,
    failures: stats.failures,
    trends_blocked: trendsBlocked,
    how_to_read: {
      score: '٠–١٠٠. الأوزان في seo/config.json (coverage · position · trends · momentum · relevance)، والتفكيك في score_parts لكل كلمة.',
      trends: 'قيم Trends نسبية ٠–١٠٠ بالنسبة لأعلى نقطة في نفس المقارنة، مش حجم بحث مطلق.',
      honesty: 'أي مصدر فشل أو رجع ناقص مسجل في failures/sources_status — مفيش رقم مخترع.',
    },
  };
}

function sourceStatus() {
  const f = (name) => stats.failures.filter((x) => x.source === name);
  const blocked = trendsBlocked ? 'محجوب في التشغيل ده — جوجل ردّ بصفحة تحقق (/sorry). الأرقام اللي اتجابت قبل الحجب بس هي المسجلة.' : null;
  return {
    google_suggest: { ok: f('google_suggest').length === 0, failures: f('google_suggest').length },
    youtube_suggest: { ok: f('youtube_suggest').length === 0, failures: f('youtube_suggest').length },
    trends_explore: { ok: f('trends_explore').length === 0 && !trendsBlocked, failures: f('trends_explore').length, blocked, note: 'غير رسمي — محتاج كوكي وفاصل بين الطلبات' },
    trends_series: { ok: f('trends_series').length === 0, failures: f('trends_series').length },
    trends_related: { ok: f('trends_related').length === 0, failures: f('trends_related').length },
    trends_trending_rss: { ok: f('trends_trending_rss').length === 0, failures: f('trends_trending_rss').length },
  };
}

// ── النصوص المحسّنة لكل منصة ────────────────────────────────────────────────
// القواعد دي منقولة من المكتبة، وكل قاعدة ليها مرجعها:
//   النص ٢٤: العنوان يبدأ بكلمة بحث حقيقية، والسؤال بعدها في نفس السطر
//   النص ٤٢: اسم الشيخ في العنوان من غير كلمة «الشيخ»
//   النشر ٦ + الهاشتاج: ٣ هاشتاجات بالظبط — #زاد_في_دقيقة + ٢ للموضوع، بدون #shorts
//   النشر ٦: الذيل — فيسبوك «وشارك الفيديو لغيرك» · إنستجرام/تيك توك «واحفظ الفيديو» · يوتيوب بدون ذيل
//   النشر ٦ + قرار ٤٩: ممنوع «حفظ» في كابشن يوتيوب
//   النص ٣٥/٨٢: عربي بس، مفيش سطر إنجليزي
const CHANNEL_TAG = '#زاد_في_دقيقة';
const TAGS_FORBIDDEN = ['#shorts', '#fyp', '#viral', '#foryou'];

function pickKeyword(ep, bank) {
  const seeds = SEED_FROM_EPISODE(ep);
  const scored = bank.keywords.map((k) => {
    const hit = (k.seeds || []).some((s) => seeds.includes(s));
    return { k, hit, s: k.score };
  }).filter((x) => x.hit || seeds.includes(normalize(x.k.term)));
  scored.sort((a, b) => b.s - a.s);
  return scored.length ? scored[0].k : null;
}
function topicTags(ep, bank, keyword) {
  const tags = [];
  const pool = bank.keywords
    .filter((k) => (k.seeds || []).some((s) => SEED_FROM_EPISODE(ep).includes(s)) && !/^#/.test(k.term))
    .sort((a, b) => b.score - a.score);
  const NOISE = [...(CFG.filters && CFG.filters.noise_words || []), ...(CFG.filters && CFG.filters.tags_blocklist || [])].map(normalize);
  for (const k of pool) {
    const words = k.term.trim().split(/\s+/);
    const n = normalize(k.term);
    if (words.length > 2 || n.length > 22) continue;
    if (NOISE.some((w) => w && n.includes(w))) continue;
    const t = '#' + words.join('_');
    const nk = (x) => normalize(x.replace(/#/g, ''));
    const dup = tags.some((x) => nk(x).includes(n) || n.includes(nk(x)));
    if (!dup && n !== normalize(keyword.term)) tags.push(t);
    if (tags.length === 2) break;
  }
  // تمريرة تانية: تلات كلمات بالكتير (٢٨ حرف) — بتستعمل بس لو لسه ناقص تاج
  if (tags.length < 2) {
    for (const k of pool) {
      if (tags.length === 2) break;
      const words = k.term.trim().split(/\s+/);
      const n = normalize(k.term);
      if (words.length > 3 || n.length > 28) continue;
      if (NOISE.some((w) => w && n.includes(w))) continue;
      const t = '#' + words.join('_');
      const nk = (x) => normalize(x.replace(/#/g, ''));
    const dup = tags.some((x) => nk(x).includes(n) || n.includes(nk(x)));
      if (!dup && n !== normalize(keyword.term)) tags.push(t);
    }
  }
  // لو الاقتراحات مكوّتش تاجين نضاف، نكمّل من بذور الحلقة نفسها (كلمتين بالكتير)
  for (const seedTerm of (ep.seeds || [])) {
    if (tags.length === 2) break;
    const words = seedTerm.trim().split(/\s+/);
    const n = normalize(seedTerm);
    if (words.length > 2 || n.length > 22) continue;
    if (NOISE.some((w) => w && n.includes(w))) continue;
    const t = '#' + words.join('_');
    const nk = (x) => normalize(x.replace(/#/g, ''));
    const dup = tags.some((x) => nk(x).includes(n) || n.includes(nk(x)));
    if (!dup && n !== normalize(keyword.term)) tags.push(t);
  }
  return tags;
}
function buildTexts(ep, bank) {
  const kw = pickKeyword(ep, bank);
  const kwTerm = kw ? kw.term : (ep.seeds && ep.seeds[0]) || ep.name;
  const sheikhPart = ep.sheikh ? ` مع ${ep.sheikh}` : '';
  const question = ep.topic.includes('رأس السنة') ? 'هل احتفالك ليلة رأس السنة يرضي ربنا؟' : 'إيه اللي هيوقفلك بطاقتك يوم القيامة؟';
  const title = `${kwTerm}${sheikhPart} | ${question}`;
  const series = ep.series ? `(${ep.series})` : null;
  const hook = ep.hook;
  const tags = [CHANNEL_TAG, ...topicTags(ep, bank, kw || { term: kwTerm })].slice(0, 3);

  const clean = (s) => (s || '').replace(/—/g, '،').replace(/\s+/g, ' ').trim();
  const ytDesc = [clean(hook), series, clean(`المصدر: ${ep.hadith || 'كلام الشيخ في الفيديو'}`), '', tags.join(' ')].filter((x) => x !== null).join('\n').replace(/\n{3,}/g, '\n\n');
  const caption = (tail) => [clean(hook), series, tail, '', tags.join(' ')].filter((x) => x !== null).join('\n').replace(/\n{3,}/g, '\n\n');

  const out = {
    youtube: { title, description: ytDesc, hashtags: tags, tail: null },
    tiktok: { caption: caption('واحفظ الفيديو'), hashtags: tags, tail: 'واحفظ الفيديو' },
    instagram: { caption: caption('واحفظ الفيديو'), hashtags: tags, tail: 'واحفظ الفيديو' },
    facebook: { caption: caption('وشارك الفيديو لغيرك'), hashtags: tags, tail: 'وشارك الفيديو لغيرك' },
  };

  const checks = [];
  const push = (id, ok, rule, detail) => checks.push({ id, ok, rule, detail });
  for (const [platform, body] of Object.entries(out)) {
    const text = platform === 'youtube' ? `${body.title}\n${body.description}` : body.caption;
    const tagsFound = (text.match(/#[^\s#]+/g) || []);
    push(`${platform}:tags=3`, tagsFound.length === 3, 'النشر ٦ + قاعدة الهاشتاج ٢٠ ديسمبر', `طلع ${tagsFound.length}`);
    push(`${platform}:first-tag`, tagsFound[0] === CHANNEL_TAG, 'قاعدة الهاشتاج', tagsFound[0] || 'مفيش');
    push(`${platform}:no-forbidden`, !tagsFound.some((t) => TAGS_FORBIDDEN.includes(t)), 'قاعدة الهاشتاج', tagsFound.filter((t) => TAGS_FORBIDDEN.includes(t)).join(' ') || 'نضيف');
    push(`${platform}:arabic-only`, !/[A-Za-z]/.test(text.replace(/https?:\/\/\S+/g, '')), 'قرار ٨٢/٣٥', 'مفيش لاتيني');
    push(`${platform}:no-long-dash`, !text.includes('—'), 'قرار ٢٠١ (رموز ناقصة في الخط)', 'مفيش شرطة طويلة');
  }
  push('youtube:no-hafz', !/حفظ/.test(out.youtube.description), 'قرار ٤٩', 'مفيش «حفظ»');
  push('youtube:no-tail', !/وشارك الفيديو لغيرك|واحفظ الفيديو/.test(out.youtube.description), 'النشر ٦', 'مفيش ذيل');
  push('tiktok:tail', out.tiktok.caption.includes('واحفظ الفيديو'), 'النشر ٦', 'الذيل موجود');
  push('instagram:tail', out.instagram.caption.includes('واحفظ الفيديو'), 'النشر ٦', 'الذيل موجود');
  push('facebook:tail', out.facebook.caption.includes('وشارك الفيديو لغيرك'), 'النشر ٦', 'الذيل موجود');
  push('title:starts-with-keyword', normalize(out.youtube.title).startsWith(normalize(kwTerm)), 'النص ٢٤', `العنوان بيبدأ بـ«${kwTerm}»`);
  push('title:length', out.youtube.title.length <= 100, 'حد يوتيوب ١٠٠ حرف', `${out.youtube.title.length} حرف`);
  push('title:no-sheikh-word', !/الشيخ /.test(out.youtube.title), 'قرار ١٤٤', 'مفيش «الشيخ» قبل الاسم');
  push('caption:not-starting-with-episode', !/^(الحلقة|حلقة)/.test(out.tiktok.caption), 'النشر ٦', 'مش بيبدأ بـ«الحلقة»');
  push('hook:first-line', out.tiktok.caption.split('\n')[0] === hook, 'النشر ٦', 'الهوك أول سطر');

  const failed = checks.filter((c) => !c.ok);
  return {
    schema: 1,
    example_only: /ملغية|ملغى/.test(ep.code_status || ''),
    example_only_note: /ملغية|ملغى/.test(ep.code_status || '') ? 'الكود ملغي في المكتبة — النص ده مثال للاختبار، ممنوع ينشر ولا يتستخدم كحلقة.' : null,
    episode: { id: ep.id, name: ep.name, code_status: ep.code_status, sheikh: ep.sheikh, sheikh_source: ep.sheikh_source, topic: ep.topic, notes: ep.notes || [] },
    generated_at: nowISO(),
    keyword: kw ? { term: kw.term, score: kw.score, sources: kw.sources, trends: kw.trends } : { term: kwTerm, score: null, sources: [], note: 'الكلمة من مدخلات الحلقة، مش من المصرف' },
    platforms: out,
    compliance: { pass: failed.length === 0, failed },
    old_text: ep.recorded_old_title ? {
      value: ep.recorded_old_title,
      source: ep.recorded_old_title_source,
      diff: {
        starts_with_keyword: normalize(ep.recorded_old_title).startsWith(normalize(kwTerm)),
        contains_sheikh_word: /الشيخ /.test(ep.recorded_old_title),
        length: ep.recorded_old_title.length,
      },
    } : { value: null, note: 'مفيش نص قديم مسجل للحلقة في المكتبة — مش هخترع نص للمقارنة' },
  };
}

// ── التشغيل ─────────────────────────────────────────────────────────────────
async function main() {
  const t0 = Date.now();
  log(`SEO · geo=${GEO} · hl=${HL} · offline=${OFFLINE} · dry=${DRY}`);
  let bank;
  if (flag('--use-bank') && fs.existsSync(BANK_PATH)) {
    bank = JSON.parse(fs.readFileSync(BANK_PATH, 'utf8'));
    log('استخدمت المصرف الموجود زي ما هو');
  } else {
    const rows = await collect();
    const trending = await enrichWithTrends(rows);
    bank = buildBank(rows, trending);
    log(`\nالكلمات: ${bank.counts.keywords} · بكلمات Trends: ${bank.counts.with_trends} · ترند اليوم: ${bank.counts.trending_now} · طلبات: ${bank.counts.requests} · كاش: ${bank.counts.cache_hits} · فشل: ${bank.counts.failures}`);
    if (!DRY) { fs.mkdirSync(path.dirname(BANK_PATH), { recursive: true }); fs.writeFileSync(BANK_PATH, JSON.stringify(bank, null, 2) + '\n'); log(`اتكتب: ${path.relative(ROOT, BANK_PATH)}`); }
  }

  const epFile = JSON.parse(fs.readFileSync(path.join(ROOT, 'seo/episodes.json'), 'utf8'));
  const only = val('--episodes') ? val('--episodes').split(',').map((s) => s.trim()) : null;
  for (const ep of epFile.episodes) {
    if (only && !only.includes(ep.id)) continue;
    const texts = buildTexts(ep, bank);
    if (!DRY) { fs.mkdirSync(TEXTS_DIR, { recursive: true }); fs.writeFileSync(path.join(TEXTS_DIR, `texts-${ep.id}.json`), JSON.stringify(texts, null, 2) + '\n'); }
    log(`\n── ${ep.id} · ${ep.name} ── كلمة: ${texts.keyword.term} · امتثال: ${texts.compliance.pass ? 'PASS' : 'FAIL (' + texts.compliance.failed.map((f) => f.id).join(', ') + ')'}`);
    log(`يوتيوب: ${texts.platforms.youtube.title}`);
    log(`تيك توك:\n${texts.platforms.tiktok.caption}`);
  }
  log(`\nخلصت في ${((Date.now() - t0) / 1000).toFixed(1)} ثانية`);
}

main().catch((e) => { console.error('فشل التشغيل:', e.stack || e.message); process.exit(1); });
