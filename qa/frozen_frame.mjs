#!/usr/bin/env node
// qa/frozen_frame.mjs — كاشف الفريم الواقف (تجمّد الصورة / الصورة الثابتة).
//
// السبب: شورت ٤ كان فيه تجمّد ٨ ثواني، واتكشف بالعين مش بأداة. مفيش بند في البوابة
// كان بيقيس «الفريم مش بيتغيّر» — كل البنود كانت بتقيس قطع/تكرار/أسود/كابشن.
//
// المنطق (فرق الفريمات، مفيش أي موديل ولا شبكة):
//   ١) الفيديو بيتفك بمعدل ثابت (--fps، افتراضي ٤) بحجم ٦٤×٦٤ رمادي = إشارة صغيرة كفاية
//      إن الضوضاء الخفيفة متغيّرش الحكم، وكبيرة كفاية إن الحركة الحقيقية تبان.
//   ٢) كل فريم بيتقارن باللي قبله: متوسط الفرق المطلق لكل بكسل (0–255).
//   ٣) فريم متطابق بايت-ببايت (فرق = ٠) = «مجمد». سلسلة مجمدة ≥ --max-frozen (افتراضي ١٫٥ ث) = FAIL.
//   ٤) فريم شبه ثابت (فرق ≤ --still-thresh، افتراضي ٠٫٥) = «ثابت». سلسلة ≥ --max-still
//      (افتراضي ٦ ث) = FAIL، ونص المدة = WARN.
//
// الاستثناءات (عشان مفيش FAIL كاذب):
//   --exempt "a-b,c-d"  شوتات المتكلم — الشيخ واقف مش بيتكلم بحركة، فالتجمّد فيها مش عيب.
//   --endcard-start     الكارت ثابت بطبيعته (وفيه fade) — بيتستثنى من الفحص زي فحص التكرار.
//
// الخروج: 0 = PASS · 1 = FAIL · 2 = خطأ تشغيل (الفيديو مش مقروء) · 3 = NOT_APPLICABLE
//         (مفيش فريمات كفاية للقياس — مش PASS).
//
// الاستخدام:
//   node qa/frozen_frame.mjs --video master.mp4
//   node qa/frozen_frame.mjs --video master.mp4 --exempt 3.2-9.8 --endcard-start 49.4
//   node qa/frozen_frame.mjs --video master.mp4 --json
import { execFileSync } from 'node:child_process';

const argv = process.argv.slice(2);
const arg = (k, d = null) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : d; };

const video = arg('--video');
if (!video) {
  console.error('usage: node qa/frozen_frame.mjs --video <file> [--fps 4] [--max-frozen 1.5] [--max-still 6] [--still-thresh 0.5] [--exempt a-b,c-d] [--endcard-start s | --card-dur 4] [--json]');
  process.exit(2);
}

const FPS = Math.max(0.5, Number(arg('--fps', '4')));
const W = 64, H = 64, FRAME = W * H;
const MAX_FROZEN = Number(arg('--max-frozen', '1.5'));
const MAX_STILL = Number(arg('--max-still', '6'));
// العتبات: «متجمد» = الفريم مالوش أي تغيّر معتبر (فرق متوسط ≤ ٠٫٠٥ من ٢٥٥ + بصمة إدراكية متطابقة).
// «شبه ثابت» = تغيّر ضئيل بس (≤ ١٫٠). القيم دي مقاسة على فيديو حقيقي:
// لقطة متحركة (testsrc2) = فرق ١٫٦–١٫٨ وبصمة بتختلف بـ ٢–٦ · لقطة مجمّدة = ٠٫٠٠ و٠.
const FROZEN_TOL = Number(arg('--frozen-tol', '0.05'));
const STILL_THRESH = Number(arg('--still-thresh', '1.0'));
const MAX_HASH = Number(arg('--max-hash', '1'));
const MAX_HASH_STILL = Number(arg('--max-hash-still', '4'));
const AS_JSON = argv.includes('--json');

const parseSpans = (s) => String(s || '').split(',').map((p) => p.trim()).filter(Boolean).map((p) => {
  const m = p.match(/^(-?[\d.]+)\s*-\s*(-?[\d.]+)$/);
  if (!m) return null;
  const a = Number(m[1]), b = Number(m[2]);
  return Number.isFinite(a) && Number.isFinite(b) && b > a ? [a, b] : null;
}).filter(Boolean);

const exempt = parseSpans(arg('--exempt'));
const inSpan = (t, spans) => spans.some(([a, b]) => t >= a && t < b);

let dur = 0;
try {
  const pr = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-print_format', 'json',
    '-show_format', '-show_streams', video], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }));
  dur = Number(pr.format && pr.format.duration ? pr.format.duration : 0);
} catch (e) {
  console.error('فريم واقف: مش قادر أقرا الفيديو — ' + e.message.slice(0, 160));
  process.exit(2);
}

// نافذة الكارت: صريحة ← --card-dur ← آخر ٤ ث. الكارت ثابت بطبيعته.
let cardStart = null;
if (arg('--endcard-start') !== null && Number.isFinite(Number(arg('--endcard-start')))) cardStart = Number(arg('--endcard-start'));
else if (arg('--card-dur') !== null && Number.isFinite(Number(arg('--card-dur')))) cardStart = Math.max(0, dur - Number(arg('--card-dur')));
else cardStart = Math.max(0, dur - 4);

let buf;
try {
  buf = execFileSync('ffmpeg', ['-v', 'error', '-i', video,
    '-vf', `fps=${FPS},scale=${W}:${H},format=gray`, '-f', 'rawvideo', '-'],
    { maxBuffer: 1024 * 1024 * 1024 });
} catch (e) {
  console.error('فريم واقف: ffmpeg فشل — ' + ((e.stderr || '') + e.message).slice(0, 200));
  process.exit(2);
}

const n = Math.floor(buf.length / FRAME);
if (n < Math.ceil(FPS * 1.0) + 1) {
  console.log(`SKIP فريم واقف — فريمات كفاية للقياس لأ (${n} فريم على ${FPS} fps)`);
  process.exit(3);
}

// ── المقارنة: كل فريم باللي قبله (فرق متوسط + بصمة إدراكية ٦٣-بت) ─────────
function dHash(off) {
  // بصمة إدراكية ٦٤-بت: ٩ أعمدة × ٨ صفوف موزّعة على كامل الكادر (٦٤×٦٤)،
  // مش أول ٨ صفوف. الباج القديم كان بياخد y<8 وx<W-1 = أول ١٢٫٥٪ من الصورة
  // و٥٠٤ بت بدل ٦٤.
  const xs = [], ys = [];
  for (let j = 0; j < 9; j++) xs.push(Math.round((j * (W - 1)) / 8));
  for (let i = 0; i < 8; i++) ys.push(Math.round((i * (H - 1)) / 7));
  let bits = '';
  for (const y of ys) for (let j = 0; j < 8; j++) {
    bits += buf[off + y * W + xs[j]] > buf[off + y * W + xs[j + 1]] ? '1' : '0';
  }
  return bits;
}
function hamming(a, b) { let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++; return d; }

const diffs = new Array(n).fill(null);
const hashes = new Array(n).fill(null);
if (dHash(0).length !== 64) { console.error('فريم واقف: بصمة dHash طولها ' + dHash(0).length + ' بت بدل ٦٤'); process.exit(2); }
for (let i = 0; i < n; i++) hashes[i] = dHash(i * FRAME);
const frozen = new Array(n).fill(false);
const still = new Array(n).fill(false);
for (let i = 1; i < n; i++) {
  const a = (i - 1) * FRAME, b = i * FRAME;
  let sum = 0;
  for (let k = 0; k < FRAME; k++) { const d = buf[a + k] - buf[b + k]; sum += d < 0 ? -d : d; }
  diffs[i] = sum / FRAME;
  const ham = hamming(hashes[i], hashes[i - 1]);
  frozen[i] = diffs[i] <= FROZEN_TOL && ham <= MAX_HASH;
  still[i] = diffs[i] <= STILL_THRESH && ham <= MAX_HASH_STILL;
}

const tOf = (i) => i / FPS;
const skipSample = (i) => tOf(i) >= cardStart || inSpan(tOf(i), exempt);

// ── السلاسل: متجمدة (تطابق تام) وشبه ثابتة ───────────────────────────────
function runs(pred) {
  const out = [];
  let start = null, last = null;
  for (let i = 1; i < n; i++) {
    const on = pred(i) && !skipSample(i);
    if (on) { if (start === null) start = i - 1; last = i; }
    else if (start !== null) { out.push([start, last]); start = null; last = null; }
  }
  if (start !== null) out.push([start, last]);
  return out.map(([a, b]) => ({ from: tOf(a), to: tOf(b) + 1 / FPS, dur: (b - a + 1) / FPS }));
}

const frozenRuns = runs((i) => frozen[i]);
const stillRuns = runs((i) => still[i] || frozen[i]);
const longest = (rs) => rs.reduce((m, r) => (r.dur > m ? r.dur : m), 0);
const worstFrozen = frozenRuns.reduce((m, r) => (r.dur > (m ? m.dur : -1) ? r : m), null);
const worstStill = stillRuns.reduce((m, r) => (r.dur > (m ? m.dur : -1) ? r : m), null);

let exemptSamples = 0;
for (let i = 1; i < n; i++) if (inSpan(tOf(i), exempt)) exemptSamples++;
const exemptSec = Number((exemptSamples / FPS).toFixed(2));
const fmtRun = (r) => `${r.from.toFixed(1)}–${r.to.toFixed(1)}ث (${r.dur.toFixed(2)}ث)`;
const measured = {
  video, fps: FPS, frames: n, duration: Number(dur.toFixed(2)),
  card_start: Number(cardStart.toFixed(2)), exempt,
  frozen_runs: frozenRuns.length, still_runs: stillRuns.length,
  longest_frozen: Number(longest(frozenRuns).toFixed(2)),
  longest_still: Number(longest(stillRuns).toFixed(2)),
  worst_frozen: worstFrozen ? fmtRun(worstFrozen) : null,
  worst_still: worstStill ? fmtRun(worstStill) : null,
  exempt_seconds: exemptSec,
  max_frozen: MAX_FROZEN, max_still: MAX_STILL, frozen_tol: FROZEN_TOL, still_thresh: STILL_THRESH,
  max_hash: MAX_HASH, max_hash_still: MAX_HASH_STILL,
};

let code = 0;
const hardFrozen = frozenRuns.filter((r) => r.dur >= MAX_FROZEN);
const hardStill = stillRuns.filter((r) => r.dur >= MAX_STILL);
const softFrozen = frozenRuns.filter((r) => r.dur >= MAX_FROZEN / 2 && r.dur < MAX_FROZEN);
const softStill = stillRuns.filter((r) => r.dur >= MAX_STILL / 2 && r.dur < MAX_STILL);

const detail = [
  `متجمد ${frozenRuns.length} سلسلة (أطول ${measured.longest_frozen}ث${worstFrozen ? ' @' + fmtRun(worstFrozen) : ''})`,
  `شبه ثابت ${stillRuns.length} سلسلة (أطول ${measured.longest_still}ث${worstStill ? ' @' + fmtRun(worstStill) : ''})`,
  `${n} فريم على ${FPS}fps`,
  `الحدود: متجمد ≥${MAX_FROZEN}ث · شبه ثابت ≥${MAX_STILL}ث`,
  exemptSec > 0 ? `مستثنى ${exemptSec}ث (شوت متكلم/--exempt)` : null,
  cardStart < dur - 0.1 ? `الكارت مستثنى من ${cardStart.toFixed(1)}ث` : null,
].filter(Boolean).join(' · ');

if (hardFrozen.length || hardStill.length) {
  code = 1;
  const parts = [];
  for (const r of hardFrozen.sort((x, y) => y.dur - x.dur).slice(0, 4)) parts.push('متجمد ' + fmtRun(r));
  for (const r of hardStill.sort((x, y) => y.dur - x.dur).slice(0, 4)) parts.push('شبه ثابت ' + fmtRun(r));
  measured.verdict = 'FAIL';
  if (AS_JSON) console.log(JSON.stringify(measured, null, 1));
  console.log(`FAIL فريم واقف — ${parts.join(' · ')} · ${detail}`);
} else if (softFrozen.length || softStill.length) {
  code = 4;                       // WARN = 4 — البوابة بتحوّله خانة WARN، مش PASS
  measured.verdict = 'WARN';
  if (AS_JSON) console.log(JSON.stringify(measured, null, 1));
  console.log(`WARN فريم واقف — تحت الحد وفوق نصه: ${softFrozen.length ? 'متجمد ' + fmtRun(softFrozen.sort((x, y) => y.dur - x.dur)[0]) + ' ' : ''}${softStill.length ? 'شبه ثابت ' + fmtRun(softStill.sort((x, y) => y.dur - x.dur)[0]) : ''} · ${detail}`);
} else {
  measured.verdict = 'PASS';
  if (AS_JSON) console.log(JSON.stringify(measured, null, 1));
  console.log(`PASS فريم واقف — ${detail}`);
}
process.exit(code);
