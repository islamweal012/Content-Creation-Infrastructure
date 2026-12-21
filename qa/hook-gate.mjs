#!/usr/bin/env node
// بوابة «قاعدة الهوك الخاطف» — أول ثانيتين. شرط بوابة، مش توصية.
// الاستخدام: node qa/hook-gate.mjs --video <file.mp4> --hook-text "..." [--band 620,900]
import {execFileSync} from 'node:child_process';
import {writeFileSync, mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {loadConfig} from './lib/endcard.mjs';

const arg = (k, d = null) => {
  const i = process.argv.indexOf(k);
  return i > -1 ? process.argv[i + 1] : d;
};

const video = arg('--video');
const hookText = arg('--hook-text');
// باند الكارت من إعدادات القالب، مش رقم مكتوب في الكود (أمر main ٢١ ديسمبر ٢٠٢٦)
const {config: hookCfg, src: hookCfgSrc} = loadConfig(video, arg('--endcard-config'));
const bandArg = arg('--band');
const cfgBand = hookCfg.hook_band;
const bandRaw = bandArg || (Array.isArray(cfgBand) ? cfgBand.join(',') : cfgBand) || '620,900';
const bandSrc = bandArg ? '--band' : (cfgBand ? `endcard config (${hookCfgSrc})` : 'افتراضي في الكود — مش من القالب');
const [bandTop, bandBottom] = bandRaw.split(',').map(Number);
if (!video || !hookText) {
  console.error('لازم --video و --hook-text');
  process.exit(2);
}

const SILENCE_DBFS = -50;   // عتبة الصمت
const MOTION_MIN = 1.0;     // أقل فرق متوسط بين الفريم ٠ و١ (درجات رمادي)
const CARD_MIN_STDDEV = 18; // أقل انحراف معياري في منطقة الكارت (وجود نص)
const WORDS_MIN = 4, WORDS_MAX = 6;

// أ) صفر صمت عند 00:00
const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', video, '-t', '0.4', '-ac', '1', '-ar', '48000', '-f', 's16le', '-'], {maxBuffer: 1 << 26});
const samples = new Int16Array(pcm.buffer, pcm.byteOffset, Math.floor(pcm.length / 2));
const thr = Math.floor(32768 * Math.pow(10, SILENCE_DBFS / 20));
let first = -1;
for (let i = 0; i < samples.length; i++) if (Math.abs(samples[i]) > thr) { first = i; break; }
const firstSoundAt = first < 0 ? null : first / 48000;
let peak20 = 0;
for (let i = 0; i < Math.min(960, samples.length); i++) peak20 = Math.max(peak20, Math.abs(samples[i]));
const peak20db = 20 * Math.log10(Math.max(peak20, 1) / 32768);

// ب) كارت الهوك: عدد الكلمات ٤–٦ + موجود في الفريم ٠
const words = hookText.trim().split(/\s+/).length;

// ج) حركة/مؤثر في الفريم الأول: فرق الفريم ٠→١ + وجود نص في باند الكارت
const dir = mkdtempSync(join(tmpdir(), 'hook-'));
const grab = (n) => {
  const p = join(dir, `f${n}.png`);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', video, '-vf', `select=eq(n\\,${n})`, '-frames:v', '1', p]);
  return execFileSync('ffmpeg', ['-v', 'error', '-i', p, '-vf', 'scale=108:192', '-f', 'rawvideo', '-pix_fmt', 'gray', '-']);
};
const f0 = grab(0), f1 = grab(1);
let diff = 0;
for (let i = 0; i < f0.length; i++) diff += Math.abs(f0[i] - f1[i]);
diff /= f0.length;
const band = f0.subarray(Math.round((bandTop / 1920) * 192) * 108, Math.round((bandBottom / 1920) * 192) * 108);
const mean = band.reduce((a, b) => a + b, 0) / band.length;
const stddev = Math.sqrt(band.reduce((a, b) => a + (b - mean) ** 2, 0) / band.length);

const checks = [
  ['A) صفر صمت عند 00:00', firstSoundAt !== null && firstSoundAt <= 0.02, (firstSoundAt === null ? `مفيش صوت خاطف خالص في أول ٠.٤ ث (ذروة أول ٢٠ms ${peak20db.toFixed(1)} dBFS) — فشل حقيقي: الفيديو بيبدأ بصمت` : `أول عينة >${SILENCE_DBFS}dBFS عند ${firstSoundAt.toFixed(4)} ث · ذروة أول ٢٠ms ${peak20db.toFixed(1)} dBFS`)],
  ['B) كارت هوك ٤–٦ كلمات', words >= WORDS_MIN && words <= WORDS_MAX, `${words} كلمة`],
  ['B2) الكارت موجود في الفريم ٠', stddev >= CARD_MIN_STDDEV, `stddev=${stddev.toFixed(1)} · mean=${mean.toFixed(1)} · باند ${bandTop}–${bandBottom} (${bandSrc})`],
  ['C) حركة في الفريم الأول', diff >= MOTION_MIN, `فرق ف٠→ف١ = ${diff.toFixed(2)} (الحد ${MOTION_MIN})`],
];

let fail = 0;
for (const [name, ok, detail] of checks) {
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  —  ${detail}`);
}
writeFileSync(join(dir, 'hook-gate.json'), JSON.stringify({video, hookText, firstSoundAt, peak20db, words, stddev, diff, fail}, null, 2));
console.log(fail === 0 ? '\nالبوابة عدّت ✓' : `\nالبوابة رفضت — ${fail} شرط فاشل`);
process.exitCode = fail === 0 ? 0 : 1;

// ─── فحص A/V offset (بند بوابة) ───────────────────────────────────────────────
// بيتشغّل لو اتبعت --source (الكليب الأصلي) و --expect-offset (ثانية البداية المفروضة).
// بيقيس التأخير الحقيقي بالارتباط المتقاطع بين صوت المخرج وأصل الكليب.
if (arg('--source') && arg('--expect-offset') !== null) {
  const src = arg('--source');
  const expect = Number(arg('--expect-offset'));
  const SR = 8000;
  const decode = (file, ss, t) => {
    const args = ['-v', 'error'];
    if (ss) args.push('-ss', String(ss));
    args.push('-i', file, '-t', String(t), '-ac', '1', '-ar', String(SR), '-f', 's16le', '-');
    const b = execFileSync('ffmpeg', args, {maxBuffer: 1 << 28});
    return new Int16Array(b.buffer, b.byteOffset, Math.floor(b.length / 2));
  };
  const out = decode(video, 0.2, 1.5);              // من ٠٫٢ ث لـ١٫٧ ث في المخرج
  const span = 4;                                    // نافذة بحث ±٢ ث
  const srcFrom = Math.max(0, expect - 2 + 0.2);
  const source = decode(src, srcFrom, span);
  const step = Math.round(SR * 0.005);
  let best = {lag: null, score: -Infinity};
  for (let off = 0; off + out.length < source.length; off += step) {
    let dot = 0, na = 0, nb = 0;
    for (let i = 0; i < out.length; i += 7) {
      const a = out[i], b = source[off + i];
      dot += a * b; na += a * a; nb += b * b;
    }
    const score = dot / Math.sqrt((na || 1) * (nb || 1));
    if (score > best.score) best = {lag: off / SR + srcFrom - 0.2, score};
  }
  const offsetMs = Math.round((best.lag - expect) * 1000);
  const syncOk = Math.abs(offsetMs) <= 50;
  console.log(`${syncOk ? 'PASS' : 'FAIL'}  D) A/V offset  —  الانحراف ${offsetMs} ms (الحد ٥٠) · الارتباط ${best.score.toFixed(3)}`);
  if (!syncOk) process.exitCode = 1;
  if (!syncOk) console.log('\nالبوابة رفضت — فحص التزامن');
}
