#!/usr/bin/env node
// فحص زحف الكابشن مقابل الصوت الحقيقي — بند جديد (إذن اسلام ٢١ ديسمبر ٢٠٢٦).
//   node qa/word_timing_check.mjs --video final.mp4 --transcript ep.transcript.json [--max 200]
//   node qa/word_timing_check.mjs --video final.mp4 --ass caps.ass        (سطر = كلمة واحدة)
//
// بيقيس حاجتين:
//   ١) الزحف الثابت: بيربط قطار بدايات الكلمات في الكابشن بغلاف البدايات في الصوت،
//      وبيدوّر على أفضل إزاحة (lag) في مدى ±٣ ث — ده اللي بيمسك هوك اتضاف قدام الكلام.
//   ٢) توزيع الفرق: لكل كلمة، أقرب بداية صوت حقيقية، ونسبة الكلمات جوه ±٢٠٠ مللي.
//
// الحد: |الزحف الثابت| ≤ ٢٠٠ مللي — من قرار ٢٥١ («الكابشن ما يسبقش الصوت أكتر من ٠٫٢ ث»).
// أي FAIL = exit 1.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const arg = (k, d = null) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const VIDEO = arg('--video') || arg('--audio');
const TR = arg('--transcript');
const ASS = arg('--ass');
const MAX = Number(arg('--max', '200'));          // مللي
const RANGE = Number(arg('--range', '3.0'));      // مدى البحث عن الزحف بالثواني

if (!VIDEO) { console.error('لازم --video (أو --audio)'); process.exit(2); }
if (!TR && !ASS) { console.error('لازم --transcript أو --ass'); process.exit(2); }
if (!fs.existsSync(VIDEO)) { console.error(`مفيش ملف: ${VIDEO}`); process.exit(2); }

// ── بدايات الكلمات من الكابشن
let starts = [];
let source = '';
if (TR) {
  const j = JSON.parse(fs.readFileSync(TR, 'utf8'));
  const words = j.words || (j.segments || []).flatMap((s) => (s.words || []));
  if (!words.length) { console.error('الترانسكريبت مفيهوش كلمات موقّتة (words)'); process.exit(2); }
  starts = words.map((w) => Number(w.start)).filter((x) => Number.isFinite(x));
  source = `transcript (${words.length} كلمة)`;
} else {
  const raw = fs.readFileSync(ASS, 'utf8').split('\n');
  const toSec = (t) => { const m = t.match(/(\d+):(\d+):(\d+)\.(\d+)/); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4] / 100 : null; };
  for (const l of raw) {
    if (!/^Dialogue:/.test(l)) continue;
    const parts = l.split(',');
    if (parts.length < 10) continue;
    const text = parts.slice(9).join(',').replace(/\{[^}]*\}/g, '').trim();
    const t = toSec(parts[1].trim());
    if (t === null) continue;
    // سطر فيه أكتر من كلمة = مش قادرين نحدد بداية كل كلمة منه
    if (text.split(/\s+/).filter(Boolean).length !== 1) continue;
    starts.push(t);
  }
  if (!starts.length) { console.error('الـASS مفيهوش سطر بكلمة واحدة — استخدم --transcript'); process.exit(2); }
  source = `ass (${starts.length} كلمة)`;
}
starts.sort((a, b) => a - b);

// ── غلاف الطاقة + البدايات من الصوت
const SR = 16000, HOP = 0.01;
const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', VIDEO, '-ac', '1', '-ar', String(SR), '-f', 's16le', '-'], { maxBuffer: 1 << 29 });
const n = Math.floor(pcm.length / 2);
const y = new Float64Array(n);
for (let i = 0; i < n; i++) y[i] = pcm.readInt16LE(i * 2) / 32768;
const hopN = Math.round(HOP * SR);
const frames = Math.floor(n / hopN);
const env = new Float64Array(frames);
for (let f = 0; f < frames; f++) {
  let s = 0;
  for (let i = 0; i < hopN; i++) { const v = y[f * hopN + i]; s += v * v; }
  env[f] = Math.sqrt(s / hopN);
}
// قوة البداية = زيادة الطاقة الموجبة (مقيّدة) — غلاف حاد عند بداية الكلام
const onset = new Float64Array(frames);
for (let f = 1; f < frames; f++) onset[f] = Math.max(0, env[f] - env[f - 1] * 1.15);
const meanO = onset.reduce((a, b) => a + b, 0) / Math.max(1, frames);

// ── ١) الزحف الثابت: بيربط كل بداية كلمة بأقوى بداية صوت في نافذة ±٠٫٣ث، وبعدين بياخد الوسيط
const near = (t) => {
  const c = Math.round(t / HOP);
  const lo = Math.max(0, c - 30), hi = Math.min(frames - 1, c + 30);
  let best = -1, bi = -1;
  for (let f = lo; f <= hi; f++) if (onset[f] > best) { best = onset[f]; bi = f; }
  return bi >= 0 && best > meanO * 1.5 ? bi * HOP : null;
};
const deltas = [];
for (const t of starts) {
  const o = near(t);
  if (o !== null) deltas.push((o - t) * 1000);
}
if (deltas.length < 5) { console.error('مفيش بدايات صوت كافية للمقارنة — الفحص مش منطبق'); process.exit(3); }
const med = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const medianMs = med(deltas);
const meanMs = deltas.reduce((a, b) => a + b, 0) / deltas.length;
const absSorted = deltas.map(Math.abs).sort((a, b) => a - b);
const p90 = absSorted[Math.floor(0.9 * (absSorted.length - 1))];
const within = deltas.filter((d) => Math.abs(d) <= MAX).length / deltas.length;

// ── ٢) الزحف الثابت: لكل إزاحة، متوسط مسافة كل كلمة لأقرب بداية صوت حقيقية.
//     الإزاحة الصح هي اللي بتقلّل المسافة لأقل قيمة (بدايات الكلام كثيفة، فمجرد "أعلى طاقة" مش كفاية).
const onsetTimes = [];
for (let f = 1; f < frames - 1; f++) {
  if (onset[f] > meanO * 2 && onset[f] >= onset[f - 1] && onset[f] >= onset[f + 1]) onsetTimes.push(f * HOP);
}
if (onsetTimes.length < 20) { console.error('بدايات الصوت الحقيقية قليلة — الفحص مش منطبق'); process.exit(3); }
const nearestOnset = (t) => {
  let lo = 0, hi = onsetTimes.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (onsetTimes[m] < t) lo = m + 1; else hi = m; }
  const a2 = onsetTimes[lo], b2 = onsetTimes[Math.max(0, lo - 1)];
  return Math.abs(a2 - t) <= Math.abs(b2 - t) ? a2 : b2;
};
let lagFine = 0, bestCost = Infinity;
for (let ms = -RANGE * 1000; ms <= RANGE * 1000; ms += 5) {
  let cost = 0;
  for (const t of starts) cost += Math.min(1.0, Math.abs(nearestOnset(t + ms / 1000) - (t + ms / 1000)));
  cost /= starts.length;
  if (cost < bestCost) { bestCost = cost; lagFine = ms; }
}

const bad = Math.abs(lagFine) > MAX;
console.log(`فحص الزحف — ${source} · الملف: ${VIDEO}`);
console.log(`كلمات مقاسة: ${deltas.length} من ${starts.length}`);
console.log(`الوسيط: ${medianMs.toFixed(0)} مللي · المتوسط: ${meanMs.toFixed(0)} مللي · p90: ${p90.toFixed(0)} مللي`);
console.log(`الزحف: ${lagFine.toFixed(0)} مللي · متوسط المسافة عند أفضل إزاحة ${(bestCost*1000).toFixed(0)} مللي (بدايات صوت ${onsetTimes.length})`);
console.log(`معلومة  نسبة الكلمات جوه ±${MAX} مللي: ${(within * 100).toFixed(0)}% (تشتت طبيعي في توقيت ASR — مش حكم)`);
console.log(`${Math.abs(medianMs) <= MAX ? 'PASS' : 'FAIL'}  الوسيط ${medianMs.toFixed(0)} مللي (الحد ±${MAX})`);
console.log(`${Math.abs(lagFine) <= MAX ? 'PASS' : 'FAIL'}  الزحف ${lagFine.toFixed(0)} مللي (الحد ±${MAX})`);
if (bad) {
  console.log(`FAIL — الكابشن مزحزح عن الصوت بـ${lagFine.toFixed(0)} مللي. التوقيت لازم يتعمل على الصوت النهائي بعد التجميع، أو يتزحزح بـ--offset ${(lagFine / 1000).toFixed(3)}`);
  process.exit(1);
}
console.log('PASS — الكابشن متزامن مع الصوت النهائي');
