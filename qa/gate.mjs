#!/usr/bin/env node
// بوابة القياس الإجبارية — بتطبع أرقام وبتخرج بـexit code.
// الاستخدام: node qa/gate.mjs --video <file.mp4> [--caption cap.txt ...] [--srt file.srt] [--button-rect x,y,w,h] [--endcard-start <ث>] [--hashes qa/clip-hashes.json --name "<اسم الحلقة>" --episode <id>]
// كل بند بيطبع: PASS|FAIL <اسم البند> <الرقم> — وأي FAIL = exit 1.
import fs from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import path from 'node:path';
import { createHash } from 'node:crypto';
import {CLASSES, findClassTime, PLATFORM_SPEC, detectPlatform, nearTarget, loadConfig, cardStart as resolveCardStart} from './lib/endcard.mjs';

const args = process.argv.slice(2);
// فحص ثابت: arg() هنا مابياخدش default — أي arg('--x', ...) بيرجع null وبيوقع ffmpeg
{
  const lines = fs.readFileSync(new URL(import.meta.url).pathname, 'utf8').split('\n')
    .filter((l) => !l.trim().startsWith('//'));
  const offenders = [];
  for (const l of lines) for (const m of l.matchAll(/\barg\('(--[a-z-]+)',\s*[^)\n]/g)) offenders.push(m[1]);
  if (offenders.length) {
    console.error(`gate: arg() مابياخدش default — استخدم (arg('--x') ?? 'default'). المواضع: ${[...new Set(offenders)].join(' · ')}`);
    process.exit(1);
  }
}

const arg = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const argAll = (k) => args.map((a, i) => (a === k ? args[i + 1] : null)).filter(Boolean);
const video = arg('--video');
const captions = argAll('--caption');
const srt = arg('--srt');
const clickAt = arg('--click-at');
const endcardStart = arg('--endcard-start');
const btnRect = arg('--button-rect');
const hashRef = arg('--hashes');

if (!video || !fs.existsSync(video)) {
  console.error('usage: node qa/gate.mjs --video <file.mp4> [--caption cap.txt ...] [--srt file.srt]');
  process.exit(2);
}

// النسخة (المنصة) — تتعلن صريحة (تقرير التشخيص ٢٥ ديسمبر ٢٠٢٦، بند «النسخة من اسم الملف»):
// التخمين من اسم الملف كان بيتبعت لـbuttons.mjs كأنه إعلان، فسطر التقرير يقول يوتيوب والقياس على تيك توك.
// المصدر بيُطبع دايمًا، وغياب أي دليل = WARN صريح مش سكوت.
const _det = detectPlatform(video);
const PLATFORM = (arg('--platform') || _det.platform || 'youtube').toLowerCase();
const PLATFORM_SRC = arg('--platform') ? '--platform' : (_det.platform ? 'اسم الملف' : 'افتراضي — مفيش دليل');
// المرحلة الحالية (أمر main ٢٥ ديسمبر ٢٠٢٦): WARN بس. الموجة ٢ بتحوّله FAIL في كوميت منفصل.
if (!arg('--platform') && !_det.platform) {
  console.log('WARN  النسخة مش معلنة ولا موجودة في اسم الملف — الافتراضي youtube. مرّر --platform صراحة (تشخيص ٢٥ ديسمبر)');
}

const rows = [];
let btnRectUsed = null;
let endcardT = null; // بداية الكارت — بيتستثنى من فحص التكرار (قالب مشترك لكل الحلقات) // ERR-V-44: مستطيل الزرار — بيتحدد في فحص الزرار وبيستثنى في فحص النيون
const add = (ok, name, val) => { rows.push({ ok, name, val }); };
const warn = (name, val) => { rows.push({ ok: true, warn: true, name, val }); };
// SKIP = الفحص اتعمل وعرفنا إنه مش ممكن/مش منطبق — مش فشل ومش PASS كاذب (ERR-V-45/48)
const skip = (name, val) => { rows.push({ ok: true, skip: true, name, val }); };
// N/A = البند مش منطبق على المسار ده خالص — مش PASS ومش SKIP (قرار ٣٨٦ — مسار PIL)
const na = (name, val) => { rows.push({ ok: true, na: true, name, val }); };
// مستحيل = المدخل بتاعه مش موجود ومستحيل يتوفر من الماستر (المشروع المصدرى مفقود) — خانة رابعة،
// مش FAIL ومش SKIP، وممنوع تتعد جوه FAIL (قرار ٢٢ ديسمبر — فصل الخانات بلا عدّ مزدوج)
const impossible = (name, val) => { rows.push({ ok: true, impossible: true, name, val }); };
// ── قرار ٣٨٦ (مسار PIL): نوع رسم الكابشن — إعلان صريح. ممنوع الاستنتاج من غياب --ass
// (لو استنتجنا من الغياب، باني بينسى --ass في فيديو ASS هيعدّي في صمت — وده اللي قرار ٤١٦ اتكتب عشانه)
const captionRenderer = (() => {
  const d = arg('--caption-renderer');
  if (d !== null) return String(d).trim().toLowerCase();
  const lp = arg('--layers');
  if (lp && fs.existsSync(lp)) {
    try { const L = JSON.parse(fs.readFileSync(lp, 'utf8')); const v = L && L.captions && L.captions.renderer; if (v) return String(v).trim().toLowerCase(); } catch {}
  }
  return '';
})();

function ffprobe(file) {
  const out = execFileSync('ffprobe', ['-v', 'error', '-print_format', 'json',
    '-show_format', '-show_streams', file], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return JSON.parse(out);
}

function grayFrame(file, ss, w, h, cropY, cropH) {
  const vf = `crop=${w}:${cropH}:0:${cropY},scale=${w}:${cropH},format=gray`;
  const buf = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(ss), '-i', file,
    '-frames:v', '1', '-vf', vf, '-f', 'rawvideo', '-'], { maxBuffer: 256 * 1024 * 1024 });
  return buf;
}

// ── ارتفاع حبر الكابشن: صندوق الحبر مش أطول مقطع متصل (تشخيص ٢٥ ديسمبر ٢٠٢٦) ──
// القديم كان بياخد **أطول شريط صفوف متتالية** وبيشترط إن حبر الصف < ٦٠٪ من العرض.
// سطر عريض (نص طويل) بيدّي صفوف حبرها ٦٠–٧٠٪ من العرض، فالشرط كان بيرميها ويقسّم السطر
// لـ٣–٤ مقاطع، والرقم يطلع ٤٠px بدل ١٠٤px — يعني البند كان بيقيس «أطول جزء متصل» مش «ارتفاع الحبر».
// القياس الصح: من أول صف فيه حبر لآخر صف (صندوق الحبر)، والفراغات جوّه بتتعدّ وتُطبع كتشخيص.
// ── حماية من الخلفية الساطعة (٢٥ ديسمبر ٢٠٢٦) ─────────────────────────────────
// المشكلة: خلفية بيضا/ساطعة من غير كابشن كانت كل صفوفها «حبر» → صندوق ١٣٠px → PASS غلط.
// الحل: صف الحبر لازم يشبه **كتابة**، مش مساحة ساطعة. شرطين فوق شرط الحد الأدنى:
//  · حبر الصف ≤ ٩٠٪ من العرض — صف كله ساطع = خلفية (الكابشن الحقيقي بيوصل ٦٨٪ كأقصى في القياس).
//  · أطول شريحة ساطعة متصلة في الصف ≤ ٣٥٪ من العرض — الكتابة شرائح قصيرة بينها فراغات،
//    والخلفية الساطعة شريحة واحدة بعرض الكادر. الشرط ده بيمسك كمان خلفية نص الشاشة ساطعة
//    (شريحة ٥٠٪) اللي شرط الـ٩٠٪ لوحده كان هيعدّيها.
// القياس على ماستر حقيقي (خط ٧٨): أوسع شريحة في أي صف = ١٩٠px (١٧٫٦٪)، وأقصى حبر = ٦٨٪ — الاتنين بعيدين عن الحدين.
const INK_ROW_MIN = 8;                    // صف فيه حبر حقيقي (مش نقطة عابرة)
const INK_ROW_MAX_FRAC = 0.90;            // سقف حبر الصف — فوقه خلفية مش كتابة
const INK_RUN_MAX_FRAC = 0.35;            // سقف أطول شريحة متصلة — فوقه مساحة ساطعة مش حروف
function inkRowStats(buf, w, h) {
  const rows = new Array(h);
  for (let y = 0; y < h; y++) {
    let ink = 0, run = 0, maxRun = 0;
    for (let x = 0; x < w; x++) {
      if (buf[y * w + x] > 200) { ink++; run++; if (run > maxRun) maxRun = run; }
      else run = 0;
    }
    rows[y] = {ink, maxRun};
  }
  return rows;
}
const isInkRow = (r, w) => !!r && r.ink >= INK_ROW_MIN && r.ink <= w * INK_ROW_MAX_FRAC && r.maxRun <= w * INK_RUN_MAX_FRAC;
function inkBox(rows, w) {
  let first = -1, last = -1, gaps = 0;
  for (let y = 0; y < rows.length; y++) if (isInkRow(rows[y], w)) { if (first < 0) first = y; last = y; }
  if (first < 0) return {height: 0, first, last, gaps: 0};
  for (let y = first; y <= last; y++) if (!isInkRow(rows[y], w)) gaps++;
  return {height: last - first + 1, first, last, gaps};
}
// تشخيص بس — الرقم القديم بيفضل مطبوع عشان الفرق يبان (مش هو اللي بيتحكم)
function inkLongestRun(rows, w) {
  let best = 0, cur = 0;
  for (let y = 0; y < rows.length; y++) {
    if (rows[y] > 2 && rows[y] < w * 0.6) { cur++; best = Math.max(best, cur); } else cur = 0;
  }
  return best;
}

// ١) المواصفات
const pr = ffprobe(video);
const vs = pr.streams.find((s) => s.codec_type === 'video') || {};
const as = pr.streams.find((s) => s.codec_type === 'audio') || {};
const dur = Number(pr.format.duration || 0);
add(dur > 0, 'المدة', dur.toFixed(2) + ' ث');
add(!!vs.width, 'الأبعاد', `${vs.width}x${vs.height}`);
const fps = vs.r_frame_rate ? eval(vs.r_frame_rate.replace('/', '/')) : 0;
add(fps > 0, 'fps', fps.toFixed(2));
add(['yuv420p'].includes(vs.pix_fmt), 'pix_fmt', vs.pix_fmt || '?');

// ٢) faststart: moov قبل mdat
try {
  const fd = fs.openSync(video, 'r');
  const buf = Buffer.alloc(2 * 1024 * 1024);
  const n = fs.readSync(fd, buf, 0, buf.length, 0);
  fs.closeSync(fd);
  const head = buf.subarray(0, n);
  const moov = head.indexOf(Buffer.from('moov'));
  const mdat = head.indexOf(Buffer.from('mdat'));
  add(moov >= 0 && (mdat < 0 || moov < mdat), 'faststart', `moov@${moov} mdat@${mdat}`);
} catch (e) { add(false, 'faststart', 'خطأ قراءة: ' + e.message); }

// ٣) الـfade: أقصى قيمة قناة في آخر فريم
try {
  const w = vs.width || 1080, h = vs.height || 1920;
  const last = Math.max(0, dur - 0.05);
  const buf = grayFrame(video, last, w, h, 0, h);
  let mx = 0;
  for (let i = 0; i < buf.length; i++) if (buf[i] > mx) mx = buf[i];
  add(mx <= 20, 'fade (أقصى قيمة في آخر فريم)', String(mx));
} catch (e) { add(false, 'fade', 'خطأ: ' + e.message); }

// ٣-ب) endcard-button: لون الزر **جوّه الكارت** مش في آخر فريم (قرار ٤٢٠ — نص اسلام: زر يوتيوب أحمر لآخر فريم)
//     آخر فريم أسود أصلاً بسبب الـfade (قرار ٢٢٠)، فقياس اللون فيه مش بيمسك تحوّل الزر للرمادي «✓ تم الاشتراك».
//     بنقيس ٣ لحظات: بداية الكارت + نصه + قبل الـfade بـ٠٫٥ ث. المستطيل من إعدادات القالب، متحجّم على مقاس الفريم.
try {
  const w = vs.width || 1080, h = vs.height || 1920;
  let rect = null;
  try {
    const _c = loadConfig(video, arg('--endcard-config')).config;
    const _r = _c.button_rect;
    const _a = Array.isArray(_r) ? _r : (typeof _r === 'string' ? _r.split(',').map(Number) : null);
    const _cv = Array.isArray(_c.canvas) ? _c.canvas : [1080, 1920];
    if (_a && _a.length === 4 && _a.every((v) => Number.isFinite(Number(v)))) {
      const sx = w / (Number(_cv[0]) || 1080), sy = h / (Number(_cv[1]) || 1920);
      rect = { x: Math.round(Number(_a[0]) * sx), y: Math.round(Number(_a[1]) * sy), w: Math.round(Number(_a[2]) * sx), h: Math.round(Number(_a[3]) * sy) };
    }
  } catch (e) { rect = null; }
  if (!rect) {
    add(false, 'endcard-button', 'مدخلات ناقصة: مستطيل الزر مش في إعدادات القالب');
  } else {
    const cs = Number(endcardStart) || Math.max(0, dur - 4.0);
    const times = [cs + 0.2, cs + 2.0, Math.min(cs + 3.0, Math.max(cs + 0.2, dur - 0.6))];
    const hexAt = (t) => {
      const rgb = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', video,
        '-frames:v', '1', '-vf', `scale=${w}:${h},format=rgb24`, '-f', 'rawvideo', '-'],
        { maxBuffer: 256 * 1024 * 1024 });
      const rs = [], gs = [], bs = [];
      for (let y = rect.y; y < Math.min(h, rect.y + rect.h); y++) {
        for (let x = rect.x; x < Math.min(w, rect.x + rect.w); x++) {
          const i = (y * w + x) * 3;
          if (rgb[i] === undefined) continue;
          rs.push(rgb[i]); gs.push(rgb[i + 1]); bs.push(rgb[i + 2]);
        }
      }
      if (!rs.length) return { hex: '—', rgb: null };
      const med = (arr) => { const s2 = arr.slice().sort((a2, b2) => a2 - b2); return s2[Math.floor(s2.length / 2)] || 0; };
      const mr = med(rs), mg = med(gs), mb = med(bs);
      return {
        hex: '#' + [mr, mg, mb].map((v) => v.toString(16).padStart(2, '0').toUpperCase()).join(''),
        rgb: [mr, mg, mb],
      };
    };
    // قرار main ٢٦ ديسمبر ٢٠٢٦: البند كان بيثبّت الأحمر (#FF1700/#F81800) فكان بيفشّل زرار تيك توك الأسود
    // مهما اتمرّر --platform. الألوان بقت من PLATFORM_SPEC — نفس مصدر qa/buttons.mjs.
    const spec = PLATFORM_SPEC[PLATFORM] || PLATFORM_SPEC.youtube;
    const nearBase = (c) => !!c && Math.abs(c[0] - spec.base[0]) <= spec.tol
      && Math.abs(c[1] - spec.base[1]) <= spec.tol && Math.abs(c[2] - spec.base[2]) <= spec.tol;
    // حالة الضغط: رمادي محايد (#5A5959 حسب قرار ٤٢٠) — نفس مدى qa/buttons.mjs (٤٠–١١٠)
    const isPressedGrey = (c) => { if (!c) return false; const mx = Math.max(...c), mn = Math.min(...c);
      const m = (c[0] + c[1] + c[2]) / 3; return (mx - mn) <= 14 && m >= 40 && m <= 110; };
    const okBtn = (c) => nearBase(c) || isPressedGrey(c);
    const specHex = '#' + spec.base.map((v) => v.toString(16).padStart(2, '0').toUpperCase()).join('');
    const got = times.map(hexAt);
    add(got.every((g) => okBtn(g.rgb)), 'endcard-button (لون الزر جوّه الكارت)',
      got.map((g, i) => `${g.hex}@${times[i].toFixed(1)}s`).join(' · ')
      + ` — لون ${spec.label} ${specHex} ±${spec.tol} (قرار ٤٢٠) أو رمادي الضغط`);
  }
} catch (e) { add(false, 'endcard-button', 'خطأ: ' + e.message.slice(0, 80)); }

// ٤) الجهارة
try {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', video,
    '-af', 'loudnorm=I=-14:TP=-1:print_format=json', '-f', 'null', '-'],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const out = (r.stderr || '') + (r.stdout || '');
  const m = out.match(/\{[\s\S]*"input_i"[\s\S]*\}/);
  const j = JSON.parse(m[0]);
  const li = Number(j.input_i), tp = Number(j.input_tp);
  add(Math.abs(li + 14) <= 0.3, 'جهارة LUFS (−١٤ ±٠٫٣)', li.toFixed(2));
  add(tp <= -1.5, 'True Peak dBTP (≤ −١٫٥)', tp.toFixed(2));
} catch (e) { add(false, 'الجهارة', 'خطأ: ' + e.message.slice(0, 120)); }

// ٤-ب) صمت رقمي > ١٥٪ من المدة → رفض (قرار ٤٤٩ — «كلمتان خفيفتان» ٢٢ ديسمبر ٢٠٢٦: ٦٠٫٨٪ صمت)
try {
  const r2 = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', video, '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', '-'],
    { encoding: 'buffer', maxBuffer: 512 * 1024 * 1024 });
  const buf = r2.stdout || Buffer.alloc(0);
  const n = Math.floor(buf.length / 2);
  let zeros = 0;
  for (let i = 0; i < n; i++) if (buf.readInt16LE(i * 2) === 0) zeros++;
  const ratio = n ? zeros / n : 1;
  add(ratio <= 0.15, 'نسبة الصمت الرقمي (≤ ١٥٪)', (ratio * 100).toFixed(1) + '% · ' + zeros + '/' + n + ' عينة');
} catch (e) { add(false, 'نسبة الصمت الرقمي (≤ ١٥٪)', 'خطأ: ' + e.message.slice(0, 100)); }

// ٤-ج) median F0 بره ٨٥–١٨٠ هرتز → رفض (صوت بسرعة الضعف / sample rate مضاعف)
// ٢٤ ديسمبر ٢٠٢٦: الحد الأدنى اتوسّع من ١٠٠ لـ٨٥ هرتز (موافقة اسلام) — أصوات راوية تانية
// طبيعية بتقع بين ٨٥ و١٠٠ (الراوي الحالي ~١٤٠)، والحد الأعلى ١٨٠ زي ما هو عشان يمسك ×٢.
const F0_MIN = 85, F0_MAX = 180;
try {
  const f0py = path.join(path.dirname(new URL(import.meta.url).pathname), 'f0_median.py');
  const r3 = spawnSync('python3', [f0py, '--video', video, '--json'], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  const j3 = JSON.parse((r3.stdout || '').trim() || '{}');
  const med = j3.median_f0;
  const ok3 = typeof med === 'number' && med >= F0_MIN && med <= F0_MAX;
  add(ok3, 'median F0 (٨٥–١٨٠ هرتز)', med === null || med === undefined
    ? 'مفيش كلام واضح للقياس (voiced ' + (j3.voiced ?? 0) + '/' + (j3.frames ?? 0) + ')'
    : med.toFixed(1) + ' هرتز · voiced ' + j3.voiced + '/' + j3.frames);
} catch (e) { add(false, 'median F0 (٨٥–١٨٠ هرتز)', 'خطأ: ' + e.message.slice(0, 100)); }

// ٥) ارتفاع حبر الكابشن على عيّنة فريمات
try {
  const w = vs.width || 1080, h = vs.height || 1920;
  let bandTop, bandH, bandSrc;
  {
    const cbArg = arg('--caption-band'), asArg = arg('--ass');
    if (asArg && fs.existsSync(asArg)) {
      const at = fs.readFileSync(asArg, 'utf8');
      const mRes = at.match(/PlayResY:\s*(\d+)/i);
      const playY = mRes ? Number(mRes[1]) : h;
      const sc2 = h / (playY || h);
      const styleBlock = at.split(/^\[/m).find((b) => /^V4\+?\s*Styles\]/i.test(b)) || '';
      const fmtLine = (styleBlock.match(/^Format:\s*(.+)$/im) || [])[1] || '';
      const cols = fmtLine.split(',').map((s) => s.trim().toLowerCase());
      let align = 2, marginV = 0, fsize = 60;
      for (const line of styleBlock.split('\n')) {
        if (!line.startsWith('Style:')) continue;
        const f = line.slice(6).split(',');
        const gv = (k) => (cols.indexOf(k) >= 0 ? Number(f[cols.indexOf(k)]) : NaN);
        if (!isNaN(gv('alignment'))) align = gv('alignment');
        if (!isNaN(gv('marginv'))) marginV = gv('marginv');
        if (!isNaN(gv('fontsize'))) fsize = gv('fontsize');
        break;
      }
      const inkH = Math.max(20, Math.round(fsize * 1.6 * sc2));
      if (align >= 7) bandTop = Math.round(marginV * sc2);
      else if (align >= 4) bandTop = Math.round(h / 2 - inkH / 2);
      else bandTop = Math.round(h - marginV * sc2 - inkH);
      bandTop = Math.max(0, Math.min(h - 40, bandTop));
      bandH = Math.min(inkH, h - bandTop);
      bandSrc = 'من ASS (Alignment ' + align + ' · MarginV ' + marginV + ' · Fontsize ' + fsize + ' · PlayResY ' + playY + ')';
    } else if (cbArg) {
      const p2 = String(cbArg).split(',').map(Number);
      bandTop = Math.max(0, Math.min(h - 40, p2[0] || 0));
      bandH = Math.max(20, Math.min(h - bandTop, (p2[1] || (bandTop + 100)) - bandTop));
      bandSrc = 'من --caption-band (باند خارجي)';
    } else {
      // قرار ٢٥ ديسمبر ٢٠٢٦: الافتراضي بقى **باند الكابشن نفسه** ١٣٤٤–١٤٧٤ (كان ١٤٠٠–١٧٠٠ مخترع،
      // وكان بيقصّ أعلى الكابشن فيقلّل الرقم كمان). بيتحوّل بنسبة ارتفاع الكادر.
      bandTop = Math.round(h * (1344 / 1920));
      bandH = Math.round(h * (130 / 1920));
      bandSrc = 'باند الكابشن الافتراضي ١٣٤٤–١٤٧٤ (قرار ٢٥ ديسمبر ٢٠٢٦)';
    }
    if (bandSrc.indexOf('من ASS') !== 0) warn('باند حبر الكابشن', bandSrc + ' — الباند مش مشتق من ملف الـASS');
  }
  const samples = [0.2, 0.35, 0.5, 0.65, 0.8].map((p) => p * dur);
  const boxes = samples.map((t) => {
    try { const rows = inkRowStats(grayFrame(video, t, w, bandH, bandTop, bandH), w, bandH); return {box: inkBox(rows, w), run: inkLongestRun(rows.map((r) => r.ink), w)}; }
    catch { return {box: {height: 0, gaps: 0}, run: 0}; }
  });
  const heights = boxes.map((b) => b.box.height);
  const runs = boxes.map((b) => b.run);
  const gaps = boxes.map((b) => b.box.gaps);
  const mx = Math.max(...heights);
  add(mx >= 55, 'ارتفاع حبر الكابشن (px)',
    'صندوق الحبر ' + heights.join(' / ') + ` · أقصى ${mx}` +
    ' · أطول مقطع متصل ' + runs.join(' / ') + ' (تشخيص)' +
    ' · صفوف فاضية جوه الصندوق ' + gaps.join(' / ') +
    ' · باند ' + bandTop + '–' + (bandTop + bandH) + ' · ' + bandSrc);
} catch (e) { add(false, 'حبر الكابشن', 'خطأ: ' + e.message); }

// ٦) الهاشتاجات + ٧) أرقام الحديث
// ٢١ ديسمبر ٢٠٢٦: الترجمة المنطوقة (--srt) كانت بتتفحص كنص خام، فأرقام الـcue والتوقيتات
// (00:00:03,380) كانت بتتقرا «أرقام حديث» والهاشتاجات كانت بتطلع ٠ لأنها مش في الكلام المنطوق.
// الصح: الحوار بس بعد شيل بنية الملف، والهاشتاجات تتفحص على ملف الكابشن (cap.txt) مش على الترجمة.
const stripSrt = (txt) => txt.split(/\r?\n/)
  .filter((l) => !/^\s*\d+\s*$/.test(l) && !l.includes('-->') && !/^WEBVTT/.test(l))
  .join('\n');
const caps = captions.map((c) => ({file: c, text: fs.readFileSync(c, 'utf8'), srt: false}));
if (srt && fs.existsSync(srt)) caps.push({file: srt, text: stripSrt(fs.readFileSync(srt, 'utf8')), srt: true});
if (caps.length) {
  const epName = arg('--name');
  for (const c0 of caps) {
    const c = c0.file, t = c0.text;
    // ERR-V-52: ممنوع تفحص كابشن حلقة بكابشن حلقة تانية — أقرب ملف عندك مش دليل
    if (epName && !t.includes(epName) && !c.includes(epName)) {
      add(false, `الكابشن (${c.split('/').pop()})`, `الملف مش بتاع الحلقة «${epName}» — الفحص اترفض (ممنوع استخدام أقرب ملف)`);
      continue;
    }
    // قرار ٤١٨-ج: الهاشتاجات بتاعة وصف النشر، مش الكابشن المحروق — بتتفحص على --description بس
    if (!c0.srt) { const tags = (t.match(/#[^\s#]+/g) || []).length;
      if (tags > 0) add(false, `هاشتاجات (${c.split('/').pop()})`, tags + ' هاشتاج جوه ملف الكابشن — الهاشتاجات مكانها وصف النشر (--description)'); }
    // ERR-V-43: الأرقام العربي-هندي كانت بتفوت (regex لاتيني بس) + لازم التواريخ تستثنى
    const MONTHS = /(يناير|فبراير|مارس|أبريل|ابريل|مايو|يونيو|يوليو|أغسطس|اغسطس|سبتمبر|أكتوبر|اكتوبر|نوفمبر|ديسمبر|محرم|صفر|ربيع|جمادى|رجب|شعبان|رمضان|شوال|ذو\s?القعدة|ذو\s?الحجة)/;
    const isDate = (str, i, m) => {
      // رقم جزء من تاريخ: ٢٠/١٢ · 20-12 · ٢٠٢٦/١٢
      const before = str.slice(Math.max(0, i - 1), i), after = str.slice(i + m.length, i + m.length + 1);
      if (/[\/\-.]/.test(before) || /[\/\-.]/.test(after)) return true;
      // سنة ميلادية/هجرية
      if (m.length === 4) { const n = Number(m); if (n >= 1300 && n <= 2200) return true; }
      // ERR-V-43ب: أرقام الأيام بتتكتب متسلسلة بالواو أو بالشرطة — ٢٢ و٢٣ و٢٤ · ١٣–١٥
      if (/[و\-–—،]/.test(before) || /[و\-–—،]/.test(after)) return true;
      // سياق تاريخ: شهر · يوم من أيام الأسبوع · «هجري» · «شهر»
      const ctx = str.slice(Math.max(0, i - 40), i + m.length + 40);
      if (MONTHS.test(ctx)) return true;
      if (/(شهر|هجري|هجرية|الثلاثاء|الأربعاء|الخميس|الجمعة|السبت|الأحد|الاثنين)/.test(ctx)) return true;
      // رقم من خانتين في نص عادي = مش رقم حديث (أرقام الأحاديث ٣ خانات وأكتر في الغالب)
      if (m.length <= 2 && !/(رواه|رقم|حديث|البخاري|مسلم|الترمذي|أبو داود|ابن ماجه|النسائي)/.test(ctx)) return true;
      return false;
    };
    const raw = t.match(/(?<![\d\u0660-\u0669\u06F0-\u06F9])([\d\u0660-\u0669\u06F0-\u06F9]{2,5})(?![\d\u0660-\u0669\u06F0-\u06F9])/g) || [];
    const nums = [];
    for (const m of raw) {
      const i = t.indexOf(m);
      const ascii = m.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0));
      if (isDate(t, i, m)) continue;
      nums.push(ascii);
    }
    add(nums.length === 0, `مفيش رقم حديث (${c.split('/').pop()})`, nums.length ? nums.join(',') : '0' + ` · ${raw.length} رقم قبل استثناء التواريخ`);
  }
} else {
  skip('الكابشن', 'مفيش ملف كابشن — SKIP مسجّل (مش FAIL): الهاشتاجات وأرقام الحديث مش متفحوصة');
}
// قرار ٤١٨-ج: الهاشتاجات بتتفحص على وصف النشر — مش على الكابشن المحروق
{ const df = arg('--description');
  if (!df) add(false, 'هاشتاجات وصف النشر (ERR-V-52)', 'FAIL — مدخلات ناقصة (--description): الهاشتاجات مكانها وصف النشر مش الكابشن المحروق');
  else if (!fs.existsSync(df)) add(false, 'هاشتاجات وصف النشر (ERR-V-52)', 'ملف مش موجود: ' + df);
  else { const dt = fs.readFileSync(df, 'utf8'); const tg = (dt.match(/#[^\s#]+/g) || []).length;
    add(tg === 3, 'هاشتاجات وصف النشر (ERR-V-52)', tg + ' هاشتاج في ' + df.split('/').pop()); } }


// ---------- أدوات مساعدة للفحوص التلاتة ----------
function rawGray(file, ss, w, h) {
  const buf = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(ss), '-i', file,
    '-frames:v', '1', '-vf', `scale=${w}:${h},format=gray`, '-f', 'rawvideo', '-'],
    { maxBuffer: 64 * 1024 * 1024 });
  return buf;
}
function rawRGB(file, ss, x, y, w, h) {
  const buf = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(ss), '-i', file,
    '-frames:v', '1', '-vf', `crop=${w}:${h}:${x}:${y}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
    { maxBuffer: 64 * 1024 * 1024 });
  return buf;
}
function findButtonTime(file) {
  // آخر لحظة فيها زرار أحمر معتبر — مسح كامل للفيديو بدون أي رقم متعلق بالمدة
  const buf = execFileSync('ffmpeg', ['-v', 'error', '-i', file,
    '-vf', 'fps=1,scale=180:320', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
    { maxBuffer: 512 * 1024 * 1024 });
  const frame = 180 * 320 * 3;
  let last = null;
  for (let i = 0; (i + 1) * frame <= buf.length; i++) {
    let n = 0;
    const off = i * frame;
    for (let k = 0; k < frame; k += 3) {
      if (buf[off + k] > 150 && buf[off + k + 1] < 60 && buf[off + k + 2] < 60) n++;
    }
    if (n > 100) last = i; // > ١٠٠ بكسل أحمر على مصغّر 180×320
  }
  return last;
}

function redBBox(file, ss) {
  // يلاقي مستطيل الزرار الأحمر قبل الضغط — عشان مفيش rect ثابت يتنقل بين حلقات بمقاسات مختلفة
  const probe = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries',
    'stream=width,height', '-of', 'json', file], { encoding: 'utf8' });
  const st = JSON.parse(probe).streams[0];
  const W = st.width, H = st.height;
  const buf = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(ss), '-i', file,
    '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 256 * 1024 * 1024 });
  let minX = 1e9, minY = 1e9, maxX = -1, maxY = -1, n = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      if (buf[i] > 150 && buf[i + 1] < 60 && buf[i + 2] < 60) {
        n++;
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
  }
  if (n < 500) return null; // مش زرار — أقل من ٥٠٠ بكسل أحمر
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1, n };
}

function redSeries(file, rect, rate = 4) {
  // مسح مستمر لمستطيل الزرار — بيرجّع نسبة البكسل الأحمر لكل فريم
  const [x, y, w, h] = rect.split(',').map(Number);
  const buf = execFileSync('ffmpeg', ['-v', 'error', '-i', file,
    '-vf', `crop=${w}:${h}:${x}:${y},fps=${rate}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
    { maxBuffer: 512 * 1024 * 1024 });
  const frame = w * h * 3;
  const out = [];
  for (let i = 0; (i + 1) * frame <= buf.length; i++) {
    let red = 0, r = 0, g = 0, b = 0;
    const off = i * frame;
    for (let k = 0; k < frame; k += 3) {
      const R = buf[off + k], G = buf[off + k + 1], B = buf[off + k + 2];
      r += R; g += G; b += B;
      if (R > 150 && G < 60) red++;
    }
    const n = frame / 3;
    out.push({ t: i / rate, red, mean: (r + g + b) / (3 * n), r: r / n, g: g / n, b: b / n });
  }
  return out;
}

function makeAssetLookup(file) {
  if (!file || !fs.existsSync(file)) return () => null;
  try {
    const m = JSON.parse(fs.readFileSync(file, 'utf8'));
    const segs = m.segments || [];
    return (t) => {
      for (const sg of segs) if (t >= Number(sg.from) && t < Number(sg.to)) return sg.asset || null;
      return null;
    };
  } catch { return () => null; }
}

function dHash(buf, w = 9, h = 8) {
  // بصمة إدراكية ٦٤-بت من صورة رمادية w×h
  let bits = '';
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w - 1; x++) {
      bits += buf[y * w + x] > buf[y * w + x + 1] ? '1' : '0';
    }
  }
  return bits;
}
function hamming(a, b) {
  let d = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) d++;
  return d;
}

// ٨) مستطيل الزرار — من إعدادات القالب بس.
// مفيش أي فحص ألوان هنا: بند الزرار كله في qa/buttons.mjs (قرار ٣٧٦ + أمر main ٢١ ديسمبر ٢٠٢٦).
// التكرار هنا كان بيفشل بكارت سليم لأن معياره قديم.
try {
  const _cfg = loadConfig(video, arg('--endcard-config')).config;
  const _r = _cfg.button_rect;
  const _arr = Array.isArray(_r) ? _r : (typeof _r === 'string' ? _r.split(',').map(Number) : null);
  if (_arr && _arr.length === 4 && _arr.every((v) => Number.isFinite(Number(v)))) {
    btnRectUsed = { x: Number(_arr[0]), y: Number(_arr[1]), w: Number(_arr[2]), h: Number(_arr[3]) };
  }
} catch (e) { /* مش حرج — بند الزرار في buttons.mjs */ }

// ٩) بصمة اللقطات — جوه الحلقة وضد آخر ٥ حلقات (ERR-V-33 · الفيديو ٣٦ و٣٨)
try {
  const cutOut = spawnSync('ffmpeg', ['-hide_banner', '-i', video,
    '-vf', "select='gt(scene,0.3)',showinfo", '-f', 'null', '-'],
    { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 });
  const times = [...((cutOut.stderr || '').matchAll(/pts_time:([0-9.]+)/g))].map((m) => Number(m[1]));
  // نقط القطع القريبة جدًا (فلاش/قطعتين في نفس اللحظة) تتدمج — مش لقطة مكررة
  const cuts = [];
  for (const t of times.filter((t) => t > 0.2 && t < dur - 0.2)) {
    if (!cuts.length || t - cuts[cuts.length - 1] > 0.5) cuts.push(t);
  }
  const shots = [0, ...cuts, dur - 0.3];
  const mids = [];
  for (let i = 0; i < shots.length - 1; i++) mids.push((shots[i] + shots[i + 1]) / 2);
  // الفريم «الفاضي» (قليل التفاصيل) بصمته بلا معلومة — مش الفريم الغامق.
  // المعيار: std < ١٢ أو p95 < ٤٠. ولو فريم الشوت فاضي، بنسحب فريم تاني من نفس الشوت.
  const detail = (t) => {
    const g = rawGray(video, t, 64, 64);
    let sum = 0;
    for (let k = 0; k < g.length; k++) sum += g[k];
    const mean = sum / g.length;
    let sum2 = 0;
    for (let k = 0; k < g.length; k++) { const d = g[k] - mean; sum2 += d * d; }
    const sorted = Array.from(g).sort((a, b) => a - b);
    const p95 = sorted[Math.floor(0.95 * (sorted.length - 1))];
    return { mean, std: Math.sqrt(sum2 / g.length), p95, ok: Math.sqrt(sum2 / g.length) >= 12 && p95 >= 40 };
  };
  let replaced = 0, excluded = 0;
  const hashes = [];
  for (let i = 0; i < shots.length - 1; i++) {
    const a = shots[i], span = shots[i + 1] - shots[i];
    const cands = [0.5, 0.3, 0.7, 0.15, 0.85].map((f) => a + f * span);
    // ERR-V-48: بصمة الفريم الواحد مش كافية للقطة متحركة — ٣ فريمات (بداية · وسط · آخر)
    let picked = null;
    for (let c = 0; c < cands.length; c++) {
      try {
        const d = detail(cands[c]);
        if (d.ok) { picked = { t: cands[c], mean: d.mean, hs: [dHash(rawGray(video, cands[c], 9, 8))] }; if (c > 0) replaced++; break; }
      } catch { /* فريم فشل */ }
    }
    if (picked) {
      for (const f of [0.2, 0.8]) {
        const tf = a + f * span;
        try { const d2 = detail(tf); if (d2.ok) picked.hs.push(dHash(rawGray(video, tf, 9, 8))); } catch { /* فريم إضافي فشل */ }
      }
      hashes.push(picked);
    } else excluded++;
  }
  const darkSkipped = excluded;
  const assetOf = makeAssetLookup(arg('--source-map'));
  const cardT = endcardT !== null ? endcardT : Math.max(0, dur - 6);
  const shotHashes = hashes.filter((h) => h.t < cardT);
  const cardShots = hashes.length - shotHashes.length;
  let worstIn = 999, worstPair = '', worstMed = 999, medPair = '';
  const dupPairs = [];
  for (let i = 0; i < shotHashes.length; i++) {
    for (let j = i + 1; j < shotHashes.length; j++) {
      const ds = [];
      for (const ha of shotHashes[i].hs) for (const hb of shotHashes[j].hs) ds.push(hamming(ha, hb));
      ds.sort((x, y) => x - y);
      const dmin = ds[0], dmed = ds[Math.floor(ds.length / 2)];
      if (dmin <= 18 || dmed <= 18) dupPairs.push({ d: dmed, dmin, s: `${shotHashes[i].t.toFixed(1)}s/${shotHashes[j].t.toFixed(1)}s` });
      if (dmed < worstMed) { worstMed = dmed; medPair = `${shotHashes[i].t.toFixed(1)}s/${shotHashes[j].t.toFixed(1)}s`; }
      if (dmin < worstIn) { worstIn = dmin; worstPair = `${shotHashes[i].t.toFixed(1)}s/${shotHashes[j].t.toFixed(1)}s`; }
    }
  }
  const statIn = `min ${worstIn} (${worstPair}) · median ${worstMed} (${medPair})${cardShots ? ` · اتستثنى ${cardShots} لقطة كارت` : ''}`;
  dupPairs.sort((x, y) => x.d - y.d);
  const dupAll = dupPairs.length > 1 ? ' · كل الأزواج ≤١٨: ' + dupPairs.slice(0, 4).map((x) => `${x.s}(${x.d})`).join(' · ') : '';
  // كاليبراسيون (١٩ ديسمبر ٢٠٢٦): FAIL ≤ ٦ · WARN ٧–١٢ · PASS > ١٢
  const dupLine = (extra) => `${hashes.length > 1 ? `${worstIn} (${worstPair})` : 'لقطة واحدة'} · ${hashes.length} لقطة · ${replaced} فريم اتبدل · ${excluded} فريم اتستبعد لقلة التفاصيل${extra}`;
  const [tA, tB] = (worstPair || '').split('/').map((x) => parseFloat(x));
  const aA = Number.isFinite(tA) ? assetOf(tA) : null;
  const aB = Number.isFinite(tB) ? assetOf(tB) : null;
  const sameAsset = aA && aB && aA === aB;
  // قرار ٣٦٣/١٢: بند التكرار بقى على سكربت مستقل ببصمة ٢٥٦-بت (repeat_check.mjs)
  // السبب: البصمة ٦٤-بت القديمة كانت بتطلّع مسافات قريبة من الحد (٧ مقابل ≤٦) = FAIL كاذب جاهز
  { const _cs = arg('--endcard-start');
    const _a = ['--video', video]; if (_cs !== null) _a.push('--endcard-start', String(_cs));
    runItem('repeat_check.mjs', _a, 'تكرار جوه الحلقة — بصمة ٢٥٦-بت (dmin/dmed)'); }
  void statIn; void dupLine; void dupAll; void sameAsset; void aA; void aB;

  if (hashRef && fs.existsSync(hashRef)) {
    const ref = JSON.parse(fs.readFileSync(hashRef, 'utf8'));
    let best = 999, bestName = '', bestPair = '';
    const selfName = arg('--name');
    const selfEp = arg('--episode');
    let unpublishedRefs = 0, sameEpRefs = 0;
    for (const ep of ref.episodes || []) {
      if (selfName && ep.name === selfName) continue; // مقارنة الحلقة بنفسها = ٠ دايمًا
      // ERR-V-45: المرجع = حلقات **منشورة** بس. نسخة غير منشورة من نفس الحلقة = مقارنة بالنفس.
      if (ep.published === false) { unpublishedRefs++; continue; }
      if (selfEp && (ep.episode === selfEp || ep.id === selfEp)) { sameEpRefs++; continue; }
      for (const rh of ep.hashes || []) {
        for (const sh of shotHashes) {
          for (const h of sh.hs) {
            const d = hamming(h, rh);
            if (d < best) { best = d; bestName = ep.name || ep.id || '?'; bestPair = `شوتنا @${sh.t.toFixed(1)}s`; }
          }
        }
      }
    }
    if (best === 999) skip('تكرار ضد آخر ٥ حلقات', `المرجع فاضي بعد استثناء غير المنشور (${unpublishedRefs} نسخة غير منشورة · ${sameEpRefs} نفس الحلقة) — SKIP مسجّل`);
    else if (best <= 6 && sameAsset) warn(`تكرار ضد آخر ٥ حلقات — نفس المصدر (${aA})`, `${best} (${bestName} · ${bestPair})`);
    else if (best <= 6) add(false, 'تكرار ضد آخر ٥ حلقات (مسافة ≤ ٦)', `${best} (${bestName} · ${bestPair}) · ${hashes.length} لقطة`);
    else if (best <= 12) warn('تكرار ضد آخر ٥ حلقات — محتاج فحص بصري (٧–١٢)', `${best} (${bestName} · ${bestPair}) · ${hashes.length} لقطة`);
    else add(true, 'تكرار ضد آخر ٥ حلقات (مسافة > ١٢)', `${best} (${bestName} · ${bestPair}) · ${hashes.length} لقطة${unpublishedRefs + sameEpRefs ? ` · اتخطى ${unpublishedRefs} نسخة غير منشورة و${sameEpRefs} نفس الحلقة` : ''}`);
  } else {
    skip('تكرار ضد آخر ٥ حلقات', 'مفيش ملف بصمات --hashes — SKIP مسجّل (مش FAIL)');
  }
// ٩-ب) لقطات محظورة — أي لقطة مسافة تشابهها ≤ ١٢ مع قائمة الحظر = BLOCK
try {
  const blockedFile = arg('--blocked') || 'qa/blocked-shots.json';
  if (fs.existsSync(blockedFile)) {
    const bl = JSON.parse(fs.readFileSync(blockedFile, 'utf8'));
    const TH = Number(bl.threshold || 12); // الحد من الملف نفسه — مصدر واحد
    let hit = null;
    for (const sh of bl.blocked || []) {
      for (const bh of sh.hashes || []) {
        for (const h of hashes) {
          // ERR-V-48: ٣ فريمات لكل لقطة — أقل مسافة بين أي فريم منها والفريم المحظور
          let dmin = 999;
          for (const hf of h.hs) dmin = Math.min(dmin, hamming(hf, bh));
          if (dmin <= TH) { hit = `${sh.id} @${h.t.toFixed(1)}s (مسافة ${dmin} ≤ ${TH})`; break; }
        }
        if (hit) break;
      }
      if (hit) break;
    }
    add(!hit, `لقطات محظورة (الحد ${TH} · من qa/blocked-shots.json)`, hit ? `مخالفة: ${hit} — BLOCK` : `مفيش تطابق مع ${(bl.blocked || []).length} لقطة محظورة`);
  }
} catch (e) { add(false, 'لقطات محظورة', 'خطأ: ' + e.message.slice(0, 100)); }

} catch (e) { add(false, 'بصمة اللقطات', 'خطأ: ' + e.message.slice(0, 100)); }

// ٩-ج) إضاءة نيون/بنفسجية صناعية — hue ٢٧٠–٣٤٠ بتشبّع معتبر، في وسط الفريم (مباني)
// (الأيام البيض وv17e الاتنين فيهم نفس المسجد البنفسجي — والقاعدة دي بتمسك الاتنين)
try {
  const W = 180, Hh = 320;
  const buf = execFileSync('ffmpeg', ['-v', 'error', '-i', video, '-vf', `fps=1,scale=${W}:${Hh}`,
    '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 512 * 1024 * 1024 });
  const frame = W * Hh * 3;
  const isPurple = (r, g, b) => {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (mx < 70) return false;
    const d = mx - mn;
    if (d === 0) return false;
    let h;
    if (mx === r) h = 60 * (((g - b) / d) % 6);
    else if (mx === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
    if (h < 0) h += 360;
    return h >= 275 && h <= 320 && d / mx >= 0.35;
  };
  const per = [];
  for (let i = 0; (i + 1) * frame <= buf.length; i++) {
    let mid = 0, midN = 0, all = 0;
    const off = i * frame;
    for (let y = 0; y < Hh; y++) {
      const inMid = y >= Hh / 3 && y < (2 * Hh) / 3;
      for (let x = 0; x < W; x++) {
        const k = off + (y * W + x) * 3;
        // ERR-V-44: بكسل جوه مستطيل الزرار = واجهة مش محتوى — مستثنى من العد
        let inBtn = false;
        if (btnRectUsed) {
          const fx = (x * vs.width) / W, fy = (y * vs.height) / Hh;
          inBtn = fx >= btnRectUsed.x && fx <= btnRectUsed.x + btnRectUsed.w && fy >= btnRectUsed.y && fy <= btnRectUsed.y + btnRectUsed.h;
        }
        if (inBtn) { if (inMid) midN++; continue; }
        if (isPurple(buf[k], buf[k + 1], buf[k + 2])) { all++; if (inMid) mid++; }
        if (inMid) midN++;
      }
    }
    per.push({ t: i, pct: (100 * mid) / midN, allPct: (100 * all) / (W * Hh) });
  }
  const worst = per.length ? per.reduce((a, b) => (b.pct > a.pct ? b : a)) : null;
  const bad = per.filter((o) => o.pct > 4);
  const soft = per.filter((o) => o.pct > 1 && o.pct <= 4);
  const line = `أعلى ${worst ? worst.pct.toFixed(1) : 0}% (كل الفريم ${worst ? worst.allPct.toFixed(1) : 0}%) @${worst ? worst.t : 0}s · فوق ٤٪: ${bad.length}${bad.length ? ' عند ' + bad.slice(0, 4).map((o) => o.t + 's').join(',') : ''} · ١–٤٪: ${soft.length}`;
  if (bad.length) add(false, 'إضاءة نيون/بنفسجية صناعية (وسط الفريم > ٤٪)', line);
  else if (soft.length) warn('إضاءة بنفسجية محتملة — محتاج فحص بصري (١–٤٪)', line);
  else add(true, 'إضاءة نيون/بنفسجية صناعية (وسط الفريم)', line);
} catch (e) { add(false, 'إضاءة نيون', 'خطأ: ' + e.message.slice(0, 100)); }

// ١٠) كشف الشاشة السودة — شرط مزدوج على منطقة الفيديو (قرار ٣٠٧ · ERR-V-04)
// FAIL بس لو mean < ١٠ **و** p99 < ٤٥ مع بعض. مستبعد: شريط اللوجو فوق (١٥٪) وشريط الكابشن تحت (٢٥٪).
try {
  const secs = Math.floor(dur);
  const band = 'crop=iw:ih*0.6:0:ih*0.15,fps=1,scale=64:64,format=gray';
  const buf = execFileSync('ffmpeg', ['-v', 'error', '-i', video, '-vf', band, '-f', 'rawvideo', '-'],
    { maxBuffer: 256 * 1024 * 1024 });
  const frame = 64 * 64;
  const stat = [];
  for (let i = 0; i < secs && (i + 1) * frame <= buf.length; i++) {
    const vals = [];
    let sum = 0;
    for (let k = 0; k < frame; k++) { const v = buf[i * frame + k]; vals.push(v); sum += v; }
    vals.sort((a, b) => a - b);
    const p99 = vals[Math.floor(0.99 * (vals.length - 1))];
    stat.push({ i, mean: sum / frame, p99 });
  }
  const lastSafe = Math.max(0, secs - 2);
  const gaps = stat.filter((o) => o.i < lastSafe && o.mean < 10 && o.p99 < 45);
  const dark = stat.filter((o) => o.i < lastSafe && o.mean < 10 && o.p99 >= 45);
  const low = stat.length ? stat.reduce((a, b) => (b.mean < a.mean ? b : a)) : null;
  add(gaps.length === 0, 'شاشة سودة (mean<١٠ وp99<٤٥ مع بعض)',
    stat.length
      ? `أقل mean ${low.mean.toFixed(1)} (p99 ${low.p99}) @${low.i}s · فجوات ${gaps.length}${gaps.length ? ' عند ' + gaps.slice(0, 4).map((o) => o.i + 's').join(',') : ''} · كادر غامق بمحتوى ${dark.length} · المنطقة: وسط ٦٠٪ بدون لوجو/كابشن`
      : 'مفيش قياس');
} catch (e) { add(false, 'شاشة سودة', 'خطأ: ' + e.message.slice(0, 100)); }


// ── ١٥) السكربتات الإلزامية الستة (قرار ٣٢١) ────────────────────────────
// كل واحد بيتربط بالـERR بتاعه. البنود اللي محتاجة مدخلات نصية بتتخطى (SKIP) لو المدخل مش موجود.
function runScriptBin(bin, file, args) {
  try {
    const out = execFileSync(bin, [path.join(path.dirname(new URL(import.meta.url).pathname), file), ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { code: 0, out: out.trim() };
  } catch (e) { return { code: e.status === undefined ? 1 : e.status, out: ((e.stdout || '') + (e.stderr || '')).trim() }; }
}
// function declaration مش const: البند بيتنده من فوق موضعه (بلوك بصمة اللقطات) — TDZ كان بيوقّعه
function runScript(file, args) { return runScriptBin('node', file, args); }

// مشغّل بند موحّد بأربع خانات (٢٤ ديسمبر ٢٠٢٦ — ربط shot_speech):
//   0 = PASS · 4 = WARN (حكم اتقال ومحتاج عين بشرية، مش FAIL ومش PASS) · 3 = «مش منطبق»
//   (NOT_APPLICABLE بسبب مكتوب) · أي كود تاني = FAIL.
function runItemBin(bin, file, args, name) {
  const r = runScriptBin(bin, file, args);
  const lines = (r.out || '').split('\n').filter(Boolean);
  // لو فيه سطر FAIL اطبعه (مش آخر سطر PASS في سكربت بيرجع أكتر من شرط)
  const last = lines.find((l) => l.startsWith('FAIL')) || lines.slice(-1)[0] || '';
  if (r.code === 4) warn(name, last.slice(0, 300) || 'WARN — حكم محتاج مراجعة بشرية');
  else if (r.code === 3) { if (/كابشن|توقيت|ترانسكريبت|word_timing/i.test(name)) add(false, name, 'FAIL — مدخلات ناقصة: بند كابشن/توقيت إجباري، مفيش SKIP (قرار ٤١٦)'); else skip(name, last.slice(0, 300) || 'NOT_APPLICABLE — المدخلات مش موجودة'); }
  else add(r.code === 0, name, last.slice(0, 300));
}
function runItem(file, args, name) { return runItemBin('node', file, args, name); }
// عدّاد الاستثناءات المعتمدة (ERR-A-26) — بيتطبع في الملخص عشان تفضل ظاهرة
let approvedExceptions = 0;
// بداية كارت النهاية — باج ٢٠ ديسمبر ٢٠٢٦: كان بيفترض dur-6 ثابت ومش بيقرا --endcard-start،
// فكان بيعيّن جوّه الكليب لما الكارت ٤ ث. الترتيب: --endcard-start صريح ← --card-dur ← dur-6 مع تحذير.
// ٢١ ديسمبر ٢٠٢٦: «المدة − ٦» كان رقم مخمّن بيلغي القياس — كارت ٤ ث كان بيتقاس على القفلة.
// الترتيب بقى: --endcard-start صريح ← --card-dur ← **ديتكت** من ظهور زرار المنصة (qa/lib/endcard.mjs)
// ← dur−6 كآخر حل مع تحذير. ولما البداية تيجي من ديتكت، البوابة بتبعت --auto للبوابتين فيكتشفوا بنفسهم.
let cardStart, cardStartSrc, cardStartAuto = false;
const _es = arg('--endcard-start');
const _cd = arg('--card-dur');
if (_es !== null && Number.isFinite(Number(_es))) { cardStart = Number(_es); cardStartSrc = 'صريح (--endcard-start)'; }
else if (_cd !== null && Number.isFinite(Number(_cd))) { cardStart = Math.max(0, dur - Number(_cd)); cardStartSrc = `محسوب من --card-dur=${_cd}s`; }
else {
  // الحل كله في lib: --start ← config.card_start ← config.card_from_end ← ديتكت (آخر حل)
  const _cfg = loadConfig(video, arg('--endcard-config')).config;
  const _cls = CLASSES[PLATFORM] || CLASSES.youtube;
  const _cs = resolveCardStart(video, null, _cfg, _cls);
  cardStart = _cs.t; cardStartSrc = _cs.src;
  cardStartAuto = !/config|صريح/.test(_cs.src);
}
if (cardStartSrc.startsWith('مُقدّر')) console.log(`WARN  بداية كارت النهاية مُقدّرة عند ${cardStart.toFixed(3)}s (${cardStartSrc}) — مرّر --endcard-start أو --card-dur`);
else if (cardStartAuto) console.log(`INFO  بداية كارت النهاية ${cardStart.toFixed(2)}s — ${cardStartSrc}`);
endcardT = cardStart;
// ERR-I-15 — كارت النهاية (لوجو · خلفية · سطر الوعد)
{ const _ecfg = arg('--endcard-config');
  const r = runScript('endcard_check.mjs', ['--video', video, '--platform', PLATFORM, ...(cardStartAuto ? ['--auto'] : ['--start', String(cardStart)]), ...(_ecfg ? ['--endcard-config', _ecfg] : [])]);
  add(r.code === 0, 'كارت النهاية: خلفية/لوجو/سطر الوعد (ERR-I-15)', r.out.split('\n').slice(-2).join(' · ').slice(0, 300)); }
// ERR-V-41/44/46/47 — أزرار المنصات
{ const _ecfg2 = arg('--endcard-config');
  const r = runScript('buttons.mjs', ['--video', video, '--platform', PLATFORM, ...(cardStartAuto ? ['--auto'] : ['--endcard-start', String(cardStart)]), ...(_ecfg2 ? ['--endcard-config', _ecfg2] : [])]);
  add(r.code === 0, 'أزرار المنصات: فئة اللون + مستطيل الزرار (ERR-V-41/44/46/47)', r.out.split('\n').slice(-2).join(' · ').slice(0, 300)); }
// ERR-V-43 — الأرقام العربية-الهندية (لو فيه كابشن)
{ const capFiles = (arg('--caption') || '').split(',').filter(Boolean);
  if (!capFiles.length) add(false, 'الأرقام العربية-الهندية (ERR-V-43)', 'FAIL — مدخلات ناقصة (--caption): البند إجباري (قرار ٤١٦)');
  else { const r = runScript('digits.mjs', ['--file', capFiles[0]]);
    add(r.code === 0, 'الأرقام العربية-الهندية مع استثناء التواريخ (ERR-V-43)', r.out.split('\n').slice(-1)[0].slice(0, 200)); } }
// ERR-A-26 — مُصلَّح ٢٢ ديسمبر ٢٠٢٦ (قرار ٣٨٣). الباج القديم: كان بيقارن ملف السكريبت المعتمد بالتفريغ
// (نص بنص، set بدون ترتيب، مسافة تحرير ≤٢، عتبة ٨٠٪) والكابشن المحروق عمره ما دخل المقارنة.
// النتيجة كانت PASS وفيه «تباركت يا ذا الجلال» (يا مش منطوقة) و«ثلاث وتلاتين» ×٣ (الصوت: ثلاثة وثلاثين).
{ const tr = arg('--transcript'), rr = arg('--captions-render');
  if (!rr) add(false, 'الكابشن المحروق مقابل الصوت المنطوق (ERR-A-26)', 'FAIL — مدخل إجباري: نص الكابشن المحروق مقروء من الرندر (--captions-render)؛ ممنوع يتستبدل بملف السكريبت');
  else if (!tr) add(false, 'الكابشن المحروق مقابل الصوت المنطوق (ERR-A-26)', 'FAIL — مدخلات ناقصة (--transcript)');
  else { const exc = arg('--exceptions');
    const excOk = exc && fs.existsSync(exc);
    const r = runScript('caption_audio_check.mjs', ['--transcript', tr, '--render', rr, ...(excOk ? ['--exceptions', exc] : [])]);
    const lastOut = r.out.split('\n').filter(Boolean).slice(-6).join(' · ').slice(0, 400);
    const m = r.out.match(/استثناءات معتمدة: (\d+)/);
    if (m) approvedExceptions += Number(m[1]);
    if (r.code === 4) warn('الكابشن المحروق مقابل الصوت المنطوق (ERR-A-26)', lastOut);
    else add(r.code === 0, 'الكابشن المحروق مقابل الصوت المنطوق (ERR-A-26)', lastOut); } }
// النص المعتمد مقابل الكابشن المحروق — الرندر لازم يطابق النص المعتمد كلمة-كلمة
{ const sc = arg('--script'), rr = arg('--captions-render');
  if (!sc || !rr) add(false, 'النص المعتمد مقابل الكابشن المحروق', 'FAIL — مدخلات ناقصة (--script/--captions-render)');
  else { const r = runScript('script_vs_render.mjs', ['--script', sc, '--render', rr]);
    add(r.code === 0, 'النص المعتمد مقابل الكابشن المحروق', r.out.split('\n').filter(Boolean).slice(-4).join(' · ').slice(0, 300)); } }
// word_timestamps — التفريغ لازم يكون بكلمات موقّتة سليمة، وإلا كل بنود الكابشن بتبقى على رمل
{ const tr = arg('--transcript');
  if (!tr) add(false, 'word_timestamps: توقيتات كلمات التفريغ', 'FAIL — مدخلات ناقصة (--transcript): بند إجباري');
  else { const r = runScript('word_timestamps.mjs', ['--transcript', tr, '--video', video]);
    if (r.code === 3) skip('word_timestamps: توقيتات كلمات التفريغ', 'NOT_APPLICABLE — ' + r.out.trim().slice(0, 120));
    else add(r.code === 0, 'word_timestamps: توقيتات كلمات التفريغ', r.out.split('\n').filter(Boolean).slice(-3).join(' · ').slice(0, 260)); } }
// تغطية تقريبية — الفحص القديم بقى WARN بس، ممنوع يتقرأ PASS
{ const sc = arg('--script'), tr = arg('--transcript');
  if (sc && tr) { const r = runScript('transcript_check.mjs', ['--script', sc, '--transcript', tr]);
    warn('تغطية تقريبية: السكريبت في التفريغ (WARN — مش تحقق)', r.out.split('\n').slice(-1)[0].slice(0, 160)); } }
// قرار ٣١٤ — الهوك الخاطف
{ const hook = arg('--hook-text');
  if (!hook) skip('الهوك الخاطف في أول ثانيتين (قرار ٣١٤)', 'NOT_APPLICABLE — مفيش --hook-text');
  else { const r = runScript('hook-gate.mjs', ['--video', video, '--hook-text', hook]);
    add(r.code === 0, 'الهوك الخاطف في أول ثانيتين (قرار ٣١٤)', r.out.split('\n').slice(-2).join(' · ').slice(0, 300)); } }
// قرار ٢٦٢ · ٤٨٨ — المنطقة الآمنة (آخر بيكسل كابشن ≤ ١٤٧٤ = نهاية الباند)
{ const fr = (arg('--safe-frame') ?? '100');
  const r = runScript('safe_area.mjs', ['--video', video, '--frame', String(fr)]);
  const msg = r.out.split('\n').slice(-1)[0].slice(0, 200);
  // exit 3 = «مش منطبق» (مفيش كابشن في الإطار) — مش فشل ومش PASS كاذب
  if (r.code === 3) add(false, 'المنطقة الآمنة: آخر بيكسل كابشن ≤ ١٤٧٤ (قرار ٤٨٨)', 'FAIL — مدخلات ناقصة: بند كابشن إجباري (قرار ٤١٦) — ' + msg);
  else add(r.code === 0, 'المنطقة الآمنة: آخر بيكسل كابشن ≤ ١٤٧٤ (قرار ٤٨٨)', msg); }


// توضيح قرار ٣٢٢ — بداية الصوت بعد إزالة الصمت: مفيش فونيم يضيع
{ const src = arg('--source'), cut = arg('--cut');
  if (!src || cut === null) skip('بداية الصوت بعد إزالة الصمت — مفيش فونيم يضيع (توضيح ٣٢٢)', 'NOT_APPLICABLE — مفيش --source/--cut');
  else { const r = runScript('onset_check.mjs', ['--video', video, '--source', src, '--cut', String(cut)]);
    add(r.code === 0, 'بداية الصوت بعد إزالة الصمت — مفيش فونيم يضيع (توضيح ٣٢٢)', r.out.split('\n').slice(-2).join(' · ').slice(0, 300)); } }

// قرار ٣٢٩ — النقلات والشوت الثابت · ٣٣٢ — RTL والكلمة الذهبية · ٣٣٧/٣٥٠ — ﷺ · ٣٤٨ — التغطية · كولد أوبن
{ const _a = ['--video', video, '--max-shot', String((arg('--max-shot') ?? '7'))];
  const sf = arg('--speaker-from'), st = arg('--speaker-to');
  const ex = [];
  if (sf !== null && st !== null) ex.push([Number(sf), Number(st)]);
  // قرار ٤١٨-د: إعفاء شوتات الشيخ مربوط بنوع الفيديو — مش إعفاء عام.
  // لازم --video-type sheikh صريح، وإلا مفيش إعفاء تلقائي خالص.
  const vtype = String(arg('--video-type') ?? '').toLowerCase();
  const _lp = arg('--layers');
  if (vtype === 'sheikh' && _lp && fs.existsSync(_lp)) {
    try { const L = JSON.parse(fs.readFileSync(_lp, 'utf8')); for (const sp of (L.sheikh_spans || [])) ex.push([Number(sp[0]), Number(sp[1])]); } catch {}
  }
  if (ex.length) _a.push('--exempt', ex.map((e) => e[0].toFixed(2) + '-' + e[1].toFixed(2)).join(','));
  runItem('cuts.mjs', _a, 'النقلات وأطول شوت ثابت — المتكلم معفى (قراري ٣٢٩ و٣٦٨)'); }
// قرار main ٢٦ ديسمبر ٢٠٢٦: البند يقبل SKIP موثّق بسبب مكتوب (--coldopen-exception)
// لأن فيه حلقة بصوت معتمد فيه ليد مقصود (قرار مسجل) — البند القديم كان بيفرض ≤٠٫٠١٠ ويفشّل الصوت المعتمد.
{ const cex = arg('--coldopen-exception');
  const r = runScript('coldopen.mjs', ['--video', video, '--silence', String((arg('--silence') ?? '-40'))]);
  const cmsg = String(r.out ?? '').split('\n').filter(Boolean).slice(-1)[0]?.slice(0, 240) ?? '';
  if (cex) skip('كولد أوبن: صفر صمت عند 0.000 (٣٢٥/٣٣١/٣٤٨)', `${cmsg} — SKIP بسبب مكتوب: ${cex}`);
  else add(r.code === 0, 'كولد أوبن: صفر صمت عند 0.000 (٣٢٥/٣٣١/٣٤٨)', cmsg); }

// ── ١٦) الفريم الواقف (٢٤ ديسمبر ٢٠٢٦) — شورت ٤ كان فيه تجمّد ٨ ثواني واتكشف بالعين مش بأداة.
// المنطق: فرق الفريمات المتتالية (qa/frozen_frame.mjs). لقطات المتكلم مستثناة (الشيخ واقف مش عيب)،
// والكارت مستثنى لأنه ثابت بطبيعته — نفس منطق فحص التكرار.
function speakerSpans() {
  const out = [];
  const sf = arg('--speaker-from'), st = arg('--speaker-to');
  if (sf !== null && st !== null && Number.isFinite(Number(sf)) && Number.isFinite(Number(st))) out.push([Number(sf), Number(st)]);
  // قرار ٤١٨-د: إعفاء شوت الشيخ مربوط بنوع الفيديو — مش إعفاء عام
  const lp = arg('--layers');
  const vtype = String(arg('--video-type') ?? '').toLowerCase();
  if (vtype === 'sheikh' && lp && fs.existsSync(lp)) {
    try { const L = JSON.parse(fs.readFileSync(lp, 'utf8')); for (const sp of (L.sheikh_spans || [])) out.push([Number(sp[0]), Number(sp[1])]); } catch { /* ملف مش مقروء */ }
  }
  return out;
}
{
  const NAME = 'فريم واقف — تجمّد الصورة (فرق الفريمات)';
  const ex = speakerSpans().filter((e) => Number.isFinite(e[0]) && Number.isFinite(e[1]) && e[1] > e[0])
    .map((e) => e[0].toFixed(2) + '-' + e[1].toFixed(2)).join(',');
  const _a = ['--video', video, '--endcard-start', String(cardStart),
    '--max-frozen', String(arg('--max-frozen') ?? '1.5'), '--max-still', String(arg('--max-still') ?? '6')];
  if (ex) _a.push('--exempt', ex);
  runItemBin('node', 'frozen_frame.mjs', _a, NAME);
}

// ── ١٧) الشوت مقابل الكلام — حكم بصري لكل جملة (٢٤ ديسمبر ٢٠٢٦).
// بند إجباري: غياب المدخلات أو المفتاح = SKIP مسجّل **مش PASS** (نفس قاعدة قرار ٤١٦).
// الأكواد من qa/python/shot_speech.py: 0 PASS · 4 WARN · 3 SKIP · 1 FAIL.
{
  const NAME = 'الشوت مقابل الكلام — حكم بصري لكل جملة (shot_speech)';
  const seg = arg('--segments'), key = arg('--gemini-key-file') ?? arg('--key-file');
  const _a = ['--video', video];
  if (seg) _a.push('--segments', seg);
  if (key) _a.push('--key-file', key);
  if (arg('--shot-speech-verdicts')) _a.push('--verdicts', arg('--shot-speech-verdicts'));
  if (arg('--frame-from')) _a.push('--frame-from', arg('--frame-from'));
  runItemBin('python3', 'python/shot_speech.py', _a, NAME);
}
{ const cc = arg('--caption-config');
  if (!cc) impossible('RTL + الكلمة الذهبية على كل سطر (قرار ٣٣٢)', 'مستحيل — إعداد البناء (--caption-config) مش موجود، والمشروع المصدرى مفقود');
  else runItem('rtl_gold.mjs', ['--config', cc], 'RTL + الكلمة الذهبية على كل سطر (قرار ٣٣٢)'); }
{ const src = arg('--source');
  if (!src) skip('تغطية الترجمة المحروقة والواترمارك ١٠٠٪ (قرار ٣٤٨)', 'NOT_APPLICABLE — مفيش --source');
  else runItem('coverage.mjs', ['--video', video, '--source', src, '--frame', String((arg('--safe-frame') ?? '100'))], 'تغطية الترجمة المحروقة والواترمارك ١٠٠٪ (قرار ٣٤٨)'); }
{ const tf = arg('--tofu-font');
  if (!tf) skip('رمز ﷺ مش tofu (٣٣٧/٣٥٠)', 'NOT_APPLICABLE — مفيش --tofu-font');
  else { const r = spawnSync('python3', [path.join(path.dirname(new URL(import.meta.url).pathname), 'tofu.py'), '--font', tf], {encoding:'utf8'});
    const last = `${r.stdout || ''}${r.stderr || ''}`.trim().split('\n').filter(Boolean).slice(-1)[0] || '';
    if (r.status === 3) skip('رمز ﷺ مش tofu (٣٣٧/٣٥٠)', last.slice(0, 300));
    else add(r.status === 0, 'رمز ﷺ مش tofu (٣٣٧/٣٥٠)', last.slice(0, 300)); } }

runItem('workflow_check.mjs', [], 'شرط أمني على workflows فيها أسرار يوتيوب (قرار ٣٦٠)');

// دفعة ٢ — ٣٣٤ وضعين · ٣٣٥ كلمة-كلمة · ٣٣٦ Underline Sweep · ٣٣٨ Defocus + ثبات · ٣٣٩ كارت الاقتباس
{ const mode = arg('--mode');
  const okMode = mode === 'calm-luxury' || mode === 'sermon-cinema';
  if (!mode) skip('وضع القالب (قرار ٣٣٤)', 'NOT_APPLICABLE — مفيش --mode (calm-luxury | sermon-cinema)');
  else add(okMode, 'وضع القالب (قرار ٣٣٤)', okMode ? `الوضع ${mode}` : `«${mode}» مش وضع معتمد — المسموح: calm-luxury | sermon-cinema`); }
{ const wd = arg('--caption-words');
  if (!wd) add(false, 'كلمة-كلمة Word-by-Word (قرار ٣٣٥)', 'FAIL — مدخلات ناقصة (--caption-words): بند توقيت إجباري (قرار ٤١٦)');
  else {
    // قرار ٢٢ ديسمبر ٢٠٢٦: النافذة مش ٣–٨ ث بس — الكابشن بيكمل بعدها.
    // بنقيس نافذتين (٣–٨ و٨–١٣) وبناخد الأفضل، والتقرير بيوري الاتنين.
    const wf = Number(arg('--wordfade-from') ?? '3'), wt = Number(arg('--wordfade-to') ?? '8');
    const wins = [[wf, wt]];
    if (dur > wt + 1) wins.push([wt, Math.min(dur - 0.2, wt + 5)]);
    const res = [];
    const trW = arg('--transcript');
    const trOk = trW && fs.existsSync(trW);
    // عدّ الكلمات اللي **بدايتها** جوه النافذة [a,b) — مش اللي بتتقاطع معاها.
    // باج ٢٤ ديسمبر ٢٠٢٦ (تحت قرار ٤٥٧): كلمة بدأت عند ٢٫٨٨ ث كانت بتتحسب جوه نافذة ٣–٨ ث
    // فكان العدد ٨ واللوحات ٧ لأن مفيش نقلة جواها — العدّ بقى على البداية بس.
    const wordsInWindow = (a, b) => {
      if (!trOk) return null;
      try {
        const j = JSON.parse(fs.readFileSync(trW, 'utf8'));
        return (j.words || []).map((w) => Number(w.start ?? w.s))
          .filter((x) => Number.isFinite(x) && x >= a && x < b).length;
      } catch { return null; }
    };
    for (const [a, b] of wins) {
      const nIn = wordsInWindow(a, b);
      const r = runScript('wordfade.mjs', ['--video', video, '--words', String(nIn === null ? wd : nIn), '--from', String(a), '--to', String(b), ...(trOk ? ['--transcript', trW] : [])]);
      const last = (r.out || '').split('\n').filter(Boolean).slice(-1)[0] || '';
      res.push({ a, b, code: r.code, last });
    }
    const ok = res.some((x) => x.code === 0);
    add(ok, 'كلمة-كلمة Word-by-Word (قرار ٣٣٥)',
      res.map((x) => x.a + '–' + x.b + 's: ' + (x.code === 0 ? 'PASS' : 'FAIL') + ' (' + x.last.replace(/^(PASS|FAIL)\s+/, '').slice(0, 90) + ')').join(' · '));
  } }
runItem('gold_sweep.mjs', ['--video', video, '--from', String((arg('--gold-from') ?? '3')), '--to', String((arg('--gold-to') ?? '8'))], 'Underline Sweep على الكلمة الذهبية (قرار ٣٣٦)');

// بند ٥٦ (٢١ ديسمبر ٢٠٢٦): نص الكابشن لازم يطابق الصوت المنطوق كلمة-بكلمة.
// محتاج تفريغ فعلي + ملف كابشن؛ من غيرهم NOT_APPLICABLE (exit 3) — مش PASS ومش FAIL.
{
  const tr = arg('--transcript');
  const cap = arg('--captions');
  const scr = arg('--script');
  if (tr && cap) {
    const a56 = ['--transcript', String(tr), '--captions', String(cap)];
    if (scr) a56.push('--script', String(scr));
    const cf = arg('--corrections');
    if (cf) a56.push('--corrections', String(cf));
    // قرار ٢٢ ديسمبر: المرجع تفريغ Groq whisper-large-v3 مربوط ببصمة الصوت
    const au56 = arg('--audio');
    if (au56) a56.push('--audio', String(au56));
    runItem('caption_match.mjs', a56, 'تطابق الكابشن مع الصوت المنطوق (بند ٥٦)');
  } else {
    add(false, 'تطابق الكابشن مع الصوت المنطوق (بند ٥٦)', 'FAIL — مدخلات ناقصة (--transcript/--captions): البند إجباري، مفيش SKIP (قرار ٤١٦)');
  }
}
runItem('defocus_stab.mjs', ['--video', video, '--window', String((arg('--window') ?? '20'))], 'Defocus Snap وثبات الكاميرا (قرار ٣٣٨)');
{ const qs = arg('--quote-start');
  if (!qs) skip('كارت الاقتباس: خلفية غير مصمتة وكابشن مخفي (قرار ٣٣٩)', 'NOT_APPLICABLE — مفيش --quote-start');
  else {
    const qcArgs = ['--video', video, '--start', String(qs), '--end', String(arg('--quote-end') ?? String(Number(qs) + 5))];
    const qcCap = arg('--captions');
    if (qcCap) qcArgs.push('--captions', String(qcCap));
    runItem('quotecard.mjs', qcArgs, 'كارت الاقتباس: خلفية غير مصمتة وكابشن مخفي (قرار ٣٣٩)');
  } }

// قرار ٣٦٣ — المحتوى اللي البوابة مكانتش بتشوفه
{ const bf = arg('--burned-from'), bt = arg('--burned-to');
  if (bf === null) skip('نص محروق مكشوف من المصدر (قرار ٣٦٣)', 'NOT_APPLICABLE — مفيش --burned-from/--burned-to');
  else runItem('burned_text.mjs', ['--video', video, '--from', String(bf), '--to', String(bt ?? bf)], 'نص محروق مكشوف من المصدر (قرار ٣٦٣)'); }
{ const cf = arg('--caption-from'), ct = arg('--caption-to');
  if (cf === null || ct === null) skip('الباند فاضي وقت كلام منطوق (قرار ٣٦٣)', 'NOT_APPLICABLE — مفيش --caption-from/--caption-to');
  else runItem('band_empty_full.mjs', ['--video', video, '--from', String(cf), '--to', String(ct)], 'الباند فاضي وقت كلام منطوق — كل فريم (قرار ٣٦٣)'); }
{ const bt = Number(arg('--band-top') ?? 1344);
  const cardY = Number(arg('--card-y') ?? 229), logoBottom = Number(arg('--logo-bottom') ?? 209);
  const overlap = cardY < logoBottom;
  add(!overlap, 'صفر تداخل بين كارت الشيخ واللوجو (قرار ٣٦٣)', `كارت y=${cardY} · حافة اللوجو ${logoBottom} · الفاصل ${cardY - logoBottom}px`); }
runItem('band_edge.mjs', ['--video', video, '--frame', String((arg('--safe-frame') ?? '100'))], 'نوع الباند: تدرّج مش بلوك مصمت (قرار ٣٦٣)');
{ const vr = arg('--visual-review');
  // الصيغة: reviewer=<اسم>; at=<تاريخ/وقت>; sha=<بصمة الفيديو المراجع> — مين راجع وامتى وعلى أي نسخة
  const parts = Object.fromEntries(String(vr ?? '').split(';').map((x) => x.split('=').map((t) => t.trim())).filter((kv) => kv.length === 2));
  const missing = ['reviewer', 'at', 'sha'].filter((k) => !parts[k]);
  if (!vr) add(false, 'مراجعة بصرية مسجّلة على كل ثانية (قرار ٣٦٣)', 'مفيش --visual-review — التسليم مرفوض حتى لو كل البنود خضرا');
  else if (missing.length) add(false, 'مراجعة بصرية مسجّلة على كل ثانية (قرار ٣٦٣)', `ناقص: ${missing.join(' · ')} — الصيغة: reviewer=<اسم>; at=<وقت>; sha=<بصمة>`);
  else {
    // قرار ٤١٨-هـ: sha لازم يطابق بصمة الماستر اللي بتتقاس — مش أي بصمة
    let vidSha = '';
    try { vidSha = sha256File(video); } catch {}
    const given = String(parts.sha).toLowerCase();
    const match = vidSha && (vidSha === given || vidSha.startsWith(given) && given.length >= 12);
    add(!!match, 'مراجعة بصرية مسجّلة على كل ثانية (قرار ٣٦٣)',
      `${parts.reviewer} · ${parts.at} · sha ${given.slice(0, 12)}` + (match ? ' = بصمة الماستر' : ` ≠ بصمة الماستر ${vidSha.slice(0, 12)} — المراجعة مش على النسخة اللي بتتقاس`));
  } }

// قرار ٣٦٥ — سلامة الـB-roll بشرية + كارت الشيخ
{ const cl = arg('--clips');
  if (!cl) skip('سلامة الـB-roll: كل لقطة ALLOW بمراجع (قرار ٣٦٥)', 'NOT_APPLICABLE — مفيش --clips');
  else runItem('registry_gate.mjs', ['--clips', cl], 'سلامة الـB-roll: كل لقطة ALLOW بمراجع (قرار ٣٦٥)'); }
runItem('card_check.mjs', ['--video', video, '--frame', '0'], 'كارت الشيخ من الفريم ٠ وصفر تداخل مع اللوجو (قرار ٣٦٥)');
runItem('registry_sources.mjs', ['--registry', (arg('--registry') ?? 'Library/clips/registry.csv')], 'كل لقطة جديدة برابط مصدرها وتاريخ تحميلها (قرار ٣٦٩)');
{ const asF = arg('--ass');
  const B55 = 'مسار ASS متعدد الألوان (بند ٥٥)';
  // قرار ٣٨٦ (مسار PIL): الإعلان الصريح — pil يخلي بند ٥٥ و caption_order مش منطبقين، وغير كده الافتراضي الآمن (FAIL)
  if (!captionRenderer) warn('نوع رسم الكابشن (قرار ٣٨٦ — مسار PIL)', 'مفيش إعلان (--caption-renderer pil|ass أو layers.json captions.renderer) — الافتراضي مسار ASS: بند ٥٥ و caption_order إجباريين');
  else if (captionRenderer !== 'pil' && captionRenderer !== 'ass') add(false, 'نوع رسم الكابشن (قرار ٣٨٦ — مسار PIL)', 'FAIL — قيمة غير معروفة: ' + captionRenderer + ' (المسموح pil أو ass فقط)');
  else add(true, 'نوع رسم الكابشن (قرار ٣٨٦ — مسار PIL)', captionRenderer === 'pil' ? 'PIL — بند ٥٥ و caption_order مش منطبقين · قرار ٤٠٥ من --captions' : 'ASS — بند ٥٥ و caption_order إجباريين');
  if (captionRenderer === 'pil') na(B55, 'NOT_APPLICABLE — الكابشن مرسوم PIL، مفيش مسار ASS (قرار ٣٨٦ — مسار PIL)');
  else if (!asF) impossible(B55, 'مستحيل — ملف ASS بتاع البناء مش موجود، والمشروع المصدرى مفقود');
  else if (!fs.existsSync(asF)) add(false, B55, 'FAIL — ملف ASS مش موجود: ' + asF);
  else {
    try {
      let multi = 0, total = 0;
      for (const l of fs.readFileSync(asF, 'utf8').split('\n')) {
        if (!l.startsWith('Dialogue:')) continue;
        const pp = l.slice(9).split(',');
        if (pp.length < 10) continue;
        total++;
        const tx = pp.slice(9).join(',');
        const tg = [...tx.matchAll(/\\(?:1c|c)&H([0-9A-Fa-f]{6})&/g)].map((m) => m[1].toUpperCase());
        const dis = [...new Set(tg)];
        const untagged = tx.replace(/\{[^}]*\}/g, '').trim().length > 0;
        if (dis.length >= 2 || (dis.length === 1 && untagged)) multi++;
      }
      add(multi === 0, B55, multi === 0 ? total + ' سطر، مفيش سطر متعدد الألوان' : multi + ' سطر من ' + total + ' فيه أكتر من لون — ممنوع مسار ASS، الرسم بـPIL');
    } catch (e) { add(false, B55, 'خطأ قراءة ASS: ' + e.message.slice(0, 60)); }
  }
  if (captionRenderer === 'pil') na('ترتيب كلمات السطر متعدد الألوان (فخ libass)', 'NOT_APPLICABLE — مسار PIL، مفيش ASS نص السطر (قرار ٣٨٦ — مسار PIL)');
  else runItem('caption_order.mjs', ['--video', video, '--ass', String(asF ?? ''), ...(arg('--band') ? ['--band', String(arg('--band'))] : [])], 'ترتيب كلمات السطر متعدد الألوان (فخ libass)'); }

// ── قرار ٤٠٤: بوابة الصوت — التلات طبقات من <master>.layers.json (الباني بيكتبه جنب الماستر)
function sha256File(f) { return createHash('sha256').update(fs.readFileSync(f)).digest('hex'); }
function lufsOf(file, ss, t2) {
  const a = ['-hide_banner', '-nostats'];
  if (ss !== null) a.push('-ss', String(ss));
  if (t2 !== null) a.push('-t', String(t2));
  a.push('-i', file, '-af', 'loudnorm=I=-14:TP=-1:print_format=json', '-f', 'null', '-');
  const r = spawnSync('ffmpeg', a, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const out = (r.stderr || '') + (r.stdout || '');
  const m = out.match(/\{[\s\S]*"input_i"[\s\S]*\}/);
  if (!m) throw new Error('loudnorm مارجعش JSON');
  return Number(JSON.parse(m[0]).input_i);
}
function peakOf(file, ss, t2) {
  const a = ['-hide_banner', '-nostats'];
  if (ss !== null) a.push('-ss', String(ss));
  if (t2 !== null) a.push('-t', String(t2));
  a.push('-i', file, '-af', 'volumedetect', '-f', 'null', '-');
  const r = spawnSync('ffmpeg', a, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const out = (r.stderr || '') + (r.stdout || '');
  const m = out.match(/max_volume:\s*(-?[\d.]+) dB/);
  return m ? Number(m[1]) : -999;
}
{
  const lp = arg('--layers');
  const alPath = arg('--allowlist') ?? 'Library/audio/human-voice-allowlist.json';
  const BAND = 'طبقات الصوت (قرار ٤٠٤)';
  if (!lp) impossible(BAND + ': layers.json', 'مستحيل — layers.json مش موجود، والمشروع المصدرى مفقود');
  else if (!fs.existsSync(lp)) add(false, BAND + ': layers.json', 'الملف مش موجود: ' + lp);
  else {
    let L = null;
    try { L = JSON.parse(fs.readFileSync(lp, 'utf8')); } catch (e) { add(false, BAND + ': layers.json', 'JSON غير صالح: ' + e.message.slice(0, 80)); }
    if (L) {
      const ms = String(L.master_sha256 ?? '').toLowerCase();
      let actual = '';
      try { actual = sha256File(video); } catch { actual = ''; }
      add(!!ms && ms === actual, BAND + ': master_sha256 يطابق الماستر', ms ? (ms.slice(0, 12) + ' مقابل ' + actual.slice(0, 12)) : 'ناقص');
      const bg = L.background || {};
      let allow = [];
      try { allow = (JSON.parse(fs.readFileSync(alPath, 'utf8')).files || []).map((f) => String(f.sha256 || '').toLowerCase()); } catch { allow = []; }
      const bgs = String(bg.sha256 ?? '').toLowerCase();
      add(!!bgs && allow.includes(bgs), BAND + ': الخلفية في allowlist بالـsha256',
        allow.length ? (bgs ? bgs.slice(0, 12) : 'ناقص') : 'الـallowlist فاضي (' + alPath + ')');
      const cuts = Array.isArray(L.cuts) ? L.cuts.length : -1;
      const tr = Array.isArray(L.transitions) ? L.transitions.length : -1;
      add(cuts >= 0 && tr >= cuts, BAND + ': انتقالات عند كل قطع', 'transitions ' + tr + ' · cuts ' + cuts);
      const pops = Array.isArray(L.pops) ? L.pops.length : -1;
      const linesN = Array.isArray(L.lines) ? L.lines.length : 0;
      add(pops > 0, BAND + ': pop/tick على بدايات السطور', 'pops ' + pops);
      if (pops > 0 && linesN > 0 && pops > linesN * 2) warn(BAND + ': pop مش على كل كلمة', 'pops ' + pops + ' · سطور/جمل ' + linesN);
      if (bgs && bg.path && fs.existsSync(bg.path)) {
        try { const pre = (bg.pre_duck_path && fs.existsSync(bg.pre_duck_path)) ? bg.pre_duck_path : bg.path; const b = lufsOf(pre, null, null); add(Math.abs(b + 38) <= 2, BAND + ': جهارة الخلفية (≈ −٣٨)', b.toFixed(2) + (pre === bg.path ? ' (path)' : ' (pre_duck_path)')); }
        catch (e) { add(false, BAND + ': جهارة الخلفية (≈ −٣٨)', 'خطأ: ' + e.message.slice(0, 60)); }
        const sp = Array.isArray(L.speech_spans) ? L.speech_spans : [];
        if (!sp.length) skip(BAND + ': الخلفية −٤٥ تحت الكلام', 'NOT_APPLICABLE — مفيش speech_spans');
        else {
          try { const s0 = sp[0]; const d = Math.min(20, Math.max(3, Number(s0[1] || 0) - Number(s0[0] || 0))); const b = lufsOf(bg.path, s0[0], d); add(b <= -43, BAND + ': الخلفية −٤٥ تحت الكلام (±٢)', b.toFixed(2)); }
          catch { add(false, BAND + ': الخلفية −٤٥ تحت الكلام (±٢)', 'خطأ قياس'); }
        }
        const qz = Array.isArray(L.quran_spans) ? L.quran_spans : [];
        if (!qz.length) skip(BAND + ': صمت الخلفية عند الآيات', 'NOT_APPLICABLE — مفيش quran_spans');
        else {
          const bad = [];
          for (const q of qz) {
            const s = Number(q[0] || 0), e = Number(q[1] || 0);
            const pk = peakOf(bg.path, s, Math.max(0.5, e - s));
            if (pk > -50) bad.push(s.toFixed(1) + 's→' + pk.toFixed(1) + 'dB');
          }
          add(!bad.length, BAND + ': صمت الخلفية عند الآيات', bad.length ? bad.join(' · ') : qz.length + ' آية كلهم صامتين');
        }
      } else if (bgs) skip(BAND + ': قياسات الخلفية', 'NOT_APPLICABLE — مفيش background.path متاح');
    }
  }
}

// ── قرار ٤٠٥: ممنوع سطر كابشن فيه كلام مقطعين (حد بين مقطعين جوه نفس السطر)
function assTime(s) {
  const m = String(s).trim().match(/^(\d+):(\d+):(\d+(?:\.\d+)?)$/);
  if (!m) return NaN;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}
function assSpans(file) {
  const out = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.startsWith('Dialogue:')) continue;
    const p = line.slice(9).split(',');
    if (p.length < 10) continue;
    const st = assTime(p[1]), en = assTime(p[2]);
    const text = p.slice(9).join(',').replace(/\{[^}]*\}/g, '').trim();
    if (!text || !isFinite(st) || !isFinite(en)) continue;
    out.push({ start: st, end: en });
  }
  return out;
}
// SRT/VTT — مسار PIL: سطر الكابشن = cue، ومدته حدود السطر
function cueSpans(file) {
  const out = [];
  const t = (s) => { const m = String(s).trim().match(/^(\d+):(\d{1,2}):(\d{1,2})[.,](\d{1,3})$/); return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4].padEnd(3, '0')) / 1000 : NaN; };
  for (const line of fs.readFileSync(file, 'utf8').replace(/\r/g, '').split('\n')) {
    const m = line.match(/(\d{1,2}:\d{2}:\d{2}[.,]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[.,]\d{1,3})/);
    if (!m) continue;
    const st = t(m[1]), en = t(m[2]);
    if (isFinite(st) && isFinite(en) && en > st) out.push({ start: st, end: en });
  }
  return out;
}
{
  const asF = arg('--ass'), trF = arg('--transcript'), capF = arg('--captions');
  const BAND = 'سطر كابشن فيه كلام مقطعين (قرار ٤٠٥)';
  // قرار ٤١٨-ز: حدود المقاطع من --segments (أو manifest) — ممنوع استنتاجها من ASR
  const segF = arg('--segments');
  // قرار ٣٨٦ (مسار PIL): البند إجباري في المسارين — اللي بيتغير هو مصدر حدود السطر، مش القاعدة
  const src = captionRenderer === 'pil' ? capF : asF;
  const srcLabel = captionRenderer === 'pil' ? '--captions' : '--ass';
  if (captionRenderer === 'pil' && !segF) {
    add(false, BAND, 'FAIL — مدخلات ناقصة (--segments): حدود المقاطع من الـmanifest مش من الـASR (قرار ٤١٨-ز)');
  } else if (!src || !trF) {
    if (captionRenderer === 'pil') add(false, BAND, 'FAIL — مدخلات ناقصة (' + srcLabel + '/--transcript): البند إجباري في مسار PIL (قرار ٣٨٦ — مسار PIL)');
    else skip(BAND, 'NOT_APPLICABLE — محتاج --ass و--transcript');
  }
  else if (!fs.existsSync(src) || !fs.existsSync(trF)) add(false, BAND, 'ملف ناقص: ' + (!fs.existsSync(src) ? src : trF));
  else {
    try {
      // حدود المقاطع: --segments لو موجود، وإلا (مسار ASS القديم) من التفريغ
      let segs;
      if (segF && fs.existsSync(segF)) {
        const SJ = JSON.parse(fs.readFileSync(segF, 'utf8'));
        const arr = Array.isArray(SJ) ? SJ : (SJ.segments || []);
        segs = arr.map((s) => Array.isArray(s) ? { start: Number(s[0]), end: Number(s[1]) } : { start: Number(s.start), end: Number(s.end) });
      } else {
        const T = JSON.parse(fs.readFileSync(trF, 'utf8'));
        segs = (T.segments || []).map((s) => ({ start: Number(s.start), end: Number(s.end) }));
      }
      segs = segs.filter((s) => s.end > s.start);
      const bounds = segs.slice(1).map((s) => s.start);
      const spans = captionRenderer === 'pil' ? cueSpans(src) : assSpans(src);
      const bad = [];
      for (const sp of spans) for (const b of bounds) if (b > sp.start + 0.05 && b < sp.end - 0.05) { bad.push(sp.start.toFixed(2) + '→' + sp.end.toFixed(2) + ' عند ' + b.toFixed(2)); break; }
      add(!bad.length, BAND, bad.length ? bad.slice(0, 4).join(' · ') : spans.length + ' سطر · ' + bounds.length + ' حد مقطع، مفيش سطر شايل حد' + (captionRenderer === 'pil' ? ' (من ' + srcLabel + ')' : ''));
    } catch (e) { add(false, BAND, 'خطأ: ' + e.message.slice(0, 80)); }
  }
}

// ── قرار ٤٠٦: ممنوع شوت شيخ جوه نافذة الهوك أو الخاتمة
{
  const lp = arg('--layers');
  const BAND = 'شوت شيخ جوه الهوك أو الخاتمة (قرار ٤٠٦)';
  if (!lp || !fs.existsSync(lp)) impossible(BAND, 'مستحيل — layers.json مش موجود، والمشروع المصدرى مفقود');
  else {
    try {
      const L = JSON.parse(fs.readFileSync(lp, 'utf8'));
      const miss = ['sheikh_spans', 'hook_span', 'endcard_span'].filter((k) => !(k in L));
      const SHAPE = { sheikh_spans: '[[start,end],…] بالثواني', hook_span: '[start,end] بالثواني', endcard_span: '[start,end] بالثواني' };
      if (miss.length) add(false, BAND, 'ناقص في layers.json: ' + miss.map((k) => k + ' = ' + SHAPE[k]).join(' · ') + ' — الحقل إجباري، وغيابه FAIL مش SKIP');
      else {
        const spans = (L.sheikh_spans || []).map((s) => [Number(s[0]), Number(s[1])]);
        const win = [L.hook_span, L.endcard_span].map((s) => [Number(s[0]), Number(s[1])]);
        const bad = [];
        for (const s of spans) for (const w of win) if (s[0] < w[1] && w[0] < s[1]) bad.push('شيخ ' + s[0].toFixed(1) + '→' + s[1].toFixed(1) + ' جوه ' + w[0].toFixed(1) + '→' + w[1].toFixed(1));
        add(!bad.length, BAND, bad.length ? bad.slice(0, 3).join(' · ') : spans.length + ' شوت شيخ، مفيش تقاطع');
      }
    } catch (e) { add(false, BAND, 'خطأ: ' + e.message.slice(0, 60)); }
  }
}

// ── قرار ٤١٥: ختم الحلقة — أي فيديو من غير ختم مرفوض آليًا
{
  const BAND = 'ختم الحلقة (قرار ٤١٥)';
  const sp = arg('--stamp') ?? video.replace(/\.[^./]+$/, '') + '.stamp.json';
  const ar2en = (s) => String(s).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  if (!fs.existsSync(sp)) add(false, BAND, 'مفيش ختم: ' + sp + ' — التسليم مرفوض آليًا');
  else {
    try {
      const S = JSON.parse(fs.readFileSync(sp, 'utf8'));
      const miss = ['episode', 'head', 'items', 'decisions', 'errors', 'tools_status_sha256'].filter((k) => S[k] === undefined || S[k] === null || S[k] === '');
      if (miss.length) add(false, BAND, 'الختم ناقص: ' + miss.join(' · '));
      else {
        const hr = spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' });
        const head = (hr.stdout || '').trim();
        add(String(S.head).trim() === head, BAND + ': HEAD', String(S.head).slice(0, 8) + ' مقابل ' + (head || 'غير متاح').slice(0, 8));
        let cnt = null;
        try {
          const md = fs.readFileSync('Library/counts.md', 'utf8');
          const grab = (label) => {
            const line = md.split('\n').find((l) => l.indexOf(label) >= 0);
            if (!line) return null;
            const nums = line.match(/[٠-٩]+/g);
            return nums ? Number(ar2en(nums[nums.length - 1])) : null;
          };
          cnt = { items: grab('بنود البوابة السارية'), decisions: grab('القرارات المسجلة'), errors: grab('الأخطاء المسجلة') };
        } catch { cnt = null; }
        if (!cnt || cnt.items === null) skip(BAND + ': أرقام counts', 'NOT_APPLICABLE — counts.md مش مقروء من مكان التشغيل');
        else {
          const bad = [];
          if (Number(S.items) !== cnt.items) bad.push('items ' + S.items + '≠' + cnt.items);
          if (Number(S.decisions) !== cnt.decisions) bad.push('decisions ' + S.decisions + '≠' + cnt.decisions);
          if (Number(S.errors) !== cnt.errors) bad.push('errors ' + S.errors + '≠' + cnt.errors);
          add(!bad.length, BAND + ': أرقام counts', bad.length ? bad.join(' · ') : cnt.items + ' · ' + cnt.decisions + ' · ' + cnt.errors);
        }
        let ts = '';
        try { ts = createHash('sha256').update(fs.readFileSync('Library/tools-status.json')).digest('hex'); } catch { ts = ''; }
        if (!ts) skip(BAND + ': بصمة tools-status', 'NOT_APPLICABLE — Library/tools-status.json مش موجود');
        else add(ts === String(S.tools_status_sha256), BAND + ': بصمة tools-status', String(S.tools_status_sha256).slice(0, 12) + ' مقابل ' + ts.slice(0, 12));
        add(String(S.episode).trim().length > 0, BAND + ': رقم الحلقة', String(S.episode));
      }
    } catch (e) { add(false, BAND, 'ختم غير صالح: ' + e.message.slice(0, 80)); }
  }
}

// ── قرار ٤١٧: موضع الكابشن في المنطقة السفلية (باند ١٣٤٤–١٤٧٤ — قرار ٢٥ ديسمبر ٢٠٢٦)، ومنع أي تراكب مع منطقة اللوجو
{
  const BAND = 'موضع الكابشن ١٣٤٤–١٤٧٤ ومنع التراكب مع اللوجو (قرار ٤١٧ · ٢٥ ديسمبر ٢٠٢٦)';
  const w4 = vs.width || 1080, h4 = vs.height || 1920;
  const logo = (() => {
    try {
      const c = JSON.parse(fs.readFileSync('Library/endcard.json', 'utf8'));
      const tpl = (c.templates && (c.templates[c.default_template] || Object.values(c.templates)[0])) || {};
      const r = tpl.logo_rect;
      return Array.isArray(r) && r.length === 4 ? r : [460, 59, 160, 150];
    } catch { return [460, 59, 160, 150]; }
  })();
  const logoTop = logo[1] * (h4 / 1920), logoBot = (logo[1] + logo[3]) * (h4 / 1920);
  // قرار ٤١٨-ب: البحث محصور في نطاق y بتاع الكابشن — وش الشيخ والنضارة والياقة فوقه
  const scanTop = Math.round(h4 * 0.65), scanBot = Math.round(h4 * 0.80);
  const scanH = scanBot - scanTop;
  // قرار ٤١٧ — إصلاح عزل الحبر: البند بيقيس حبر الكابشن، مش أي صف ساطع.
  // الحيطة الفاتحة ورا الشيخ باند ساطع مصمت (شرائح عريضة)، والكابشن حروف (شرائح رفيعة كتير).
  // فالصف يتحسب كابشن لو فيه ≥ ٤ شرائح ساطعة عرضها ٢–٤٠px، والساطع فيه بين ٦ بيكسل و٦٠٪ من العرض.
  // الفرق بين الفريمات مايتستخدمش: الباند بيتحرك مع الكادر (اتأكد من عينات الماستر الحقيقي).
  const STROKE_MIN = 2, STROKE_MAX = 40, NARROW_MIN = 4;
  // قرار ٢٢ ديسمبر ٢٠٢٦ (باند الهوك): أول ٨ ث الباند ٦٥–٧٧٪، وبعدها ٧٠–٧٥٪.
  const HOOK_SEC = 8;
  // قرار ٢٥ ديسمبر ٢٠٢٦: باند ما بعد الهوك بقى ١٣٤٤–١٤٧٤ (كان ١٣٤٤–١٤٤٠ = ٧٠–٧٥٪).
  // الأرقام px مش نسب لأن ١٤٧٤ = ٧٦٫٨٪ مش نسبة مدوّرة — بنحوّلها بنسبة ارتفاع الكادر.
  const BAND_TOP_PX = 1344, BAND_BOTTOM_PX = 1474;
  const bandFor = (t) => (t < HOOK_SEC
    ? [Math.round(h4 * 0.65), Math.round(h4 * 0.77), '٦٥–٧٧٪ (هوك)']
    : [Math.round(h4 * (BAND_TOP_PX / 1920)), Math.round(h4 * (BAND_BOTTOM_PX / 1920)), '١٣٤٤–١٤٧٤']);
  // استثناء نافذة كارت الحديث (card_window) من عينات قياس الكابشن السفلي
  const cardRanges = [];
  const qs4 = Number(arg('--quote-start'));
  const qe4 = Number(arg('--quote-end') ?? (Number.isFinite(qs4) ? qs4 + 5 : NaN));
  if (Number.isFinite(qs4) && Number.isFinite(qe4) && qe4 > qs4) cardRanges.push([qs4, qe4]);
  const cwArg = String(arg('--card-window') ?? '').trim();
  if (cwArg) {
    const m = cwArg.match(/^(\d+(?:\.\d+)?)\s*[:,-]\s*(\d+(?:\.\d+)?)$/);
    if (m) {
      const a = Number(m[1]), b = Number(m[2]);
      if (b > a) cardRanges.push([a, b]);
    }
  }
  const lp4 = arg('--layers');
  if (lp4 && fs.existsSync(lp4)) {
    try {
      const ld = JSON.parse(fs.readFileSync(lp4, 'utf8'));
      const cw = ld.card_window || (ld.background && ld.background.card_window);
      if (Array.isArray(cw) && cw.length === 2 && Number(cw[1]) > Number(cw[0])) {
        cardRanges.push([Number(cw[0]), Number(cw[1])]);
      }
    } catch {}
  }
  const inCardWindow = (t) => cardRanges.some(([a, b]) => t >= a && t <= b);
  // عينات الهوك كانت ناقصة خالص (مفيش ولا فريم في أول ٨ ث) — قرار ٢٢ ديسمبر
  const hookSamples = [1, 3, 5, 7].filter((t) => t < dur - 0.2);
  const pctSamples = [0.2, 0.35, 0.5, 0.65, 0.8].map((p5) => p5 * dur).filter((t) => t >= HOOK_SEC || dur <= HOOK_SEC);
  const samples = [...hookSamples, ...pctSamples];
  const measured = [];
  let any = false;
  for (const t of samples) {
    if (inCardWindow(t)) { measured.push({ t, card: true, none: true }); continue; }
    let sMin = Infinity, sMax = -Infinity;
    try {
      const b4 = grayFrame(video, t, w4, scanH, scanTop, scanH);
      for (let y = 0; y < scanH; y++) {
        let ink = 0, narrow = 0, run = 0;
        for (let x = 0; x < w4; x++) {
          if (b4[y * w4 + x] > 200) { ink++; run++; }
          else { if (run >= STROKE_MIN && run <= STROKE_MAX) narrow++; run = 0; }
        }
        if (run >= STROKE_MIN && run <= STROKE_MAX) narrow++;
        if (ink > 5 && ink < w4 * 0.6 && narrow >= NARROW_MIN) { const abs = scanTop + y; if (abs < sMin) sMin = abs; if (abs > sMax) sMax = abs; }
      }
    } catch {}
    if (sMin === Infinity) { measured.push({ t, none: true }); continue; }
    any = true;
    const [b0, b1, lbl] = bandFor(t);
    const tol = Math.round(h4 * 0.005);
    const overlap = sMin <= logoBot && sMax >= logoTop;
    const inBand = sMin >= b0 - tol && sMax <= b1 + tol;
    measured.push({ t, sMin, sMax, b0, b1, lbl, overlap, inBand });
  }
  if (!any) add(false, BAND, 'FAIL — مفيش حبر كابشن في أي عينة (هوك ' + hookSamples.length + ' + ' + pctSamples.length + ')، فمش قادر أثبت الموضع (قرار ٤١٧)');
  else {
    const bad = measured.filter((m) => !m.none && (!m.inBand || m.overlap));
    const hookSeen = measured.filter((m) => !m.none && hookSamples.includes(m.t)).length;
    const brief = [...measured].sort((x, y) => x.t - y.t).map((m) => m.card
      ? m.t.toFixed(1) + 's: كارت حديث (مستثنى)'
      : m.none
        ? m.t.toFixed(1) + 's: مفيش حبر'
        : m.t.toFixed(1) + 's: ' + m.sMin + '–' + m.sMax + ' [' + m.lbl + ']' + (m.overlap ? ' تراكب' : '') + (m.inBand ? '' : ' بره')).join(' · ');
    add(!bad.length, BAND,
      brief + ' · اللوجو ' + Math.round(logoTop) + '–' + Math.round(logoBot) + ' · عينات هوك ' + hookSeen + '/' + hookSamples.length);
  }
}

// قرار ٢٢ ديسمبر ٢٠٢٦ — فروق قالب ٢١ ديسمبر معتمدة مسبقًا (قرار ١٩٥): البند الفاشل بيتحول N/A موثّق،
// ممنوع يتحول PASS وممنوع يتشال. لو البند عدّى في بناء جديد يفضل PASS زي ما هو.
// **التحويل مش مفتوح على أي حلقة**: لازم --template-baseline 21dec + --template-proof "<إثبات>"
// (يعني الحلقة مسجلة كنسخة قالب ٢١ ديسمبر). من غيرهم البند يفضل FAIL عادي — عشان ما يخفاش FAIL
// حقيقي في حلقة تانية. وكل بند اتحول بيتطبع جنبه الأساس والإثبات.
const DOCUMENTED_NA = new Set([
  'fade (أقصى قيمة في آخر فريم)',
  'endcard-button',
  'endcard-button (لون الزر جوّه الكارت)',
  'كارت النهاية: خلفية/لوجو/سطر الوعد (ERR-I-15)',
  'أزرار المنصات: فئة اللون + مستطيل الزرار (ERR-V-41/44/46/47)',
  'موضع الكابشن ١٣٤٤–١٤٧٤ ومنع التراكب مع اللوجو (قرار ٤١٧ · ٢٥ ديسمبر ٢٠٢٦)',
]);
const templateBaseline = String(arg('--template-baseline') ?? '').trim().toLowerCase();
const templateProofRaw = String(arg('--template-proof') ?? '').trim();
const templateProofFile = arg('--template-proof-file');
// ── قرار ٢٤ ديسمبر ٢٠٢٦ — قفل باب الإثبات النصي ───────────────────────
// قبل كده: أي نص غير فاضي في --template-proof كان بيفتح ٦ بنود من FAIL لـN/A، ومفيش أي تحقق
// إن الحلقة فعلاً على قالب ٢١ ديسمبر. بعد كده: الإثبات **ملف JSON متحقق منه** —
//   { "baseline": "21dec", "episode": "<id>", "script": "builds/x.py",
//     "script_sha256": "<64 hex>", "commit": "<sha اختياري>" }
// والتحقق: الأساس 21dec · الحلقة = --episode · سكربت البناء موجود وبصمته مطابقة · الكوميت موجود (لو اتكتب).
// النص الحر لوحده **مابيفتحش الباب** ومابيتحسبش إثبات.
function verifyTemplateProof(file, freeText) {
  const why = [];
  if (!file) {
    if (freeText) why.push('نص حر بدون ملف إثبات — مرفوض (--template-proof لوحده مش إثبات)');
    else why.push('مفيش --template-proof-file');
    return { ok: false, why };
  }
  if (!fs.existsSync(file)) return { ok: false, why: ['ملف الإثبات مش موجود: ' + file] };
  let p = null;
  try { p = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return { ok: false, why: ['ملف الإثبات مش JSON: ' + e.message.slice(0, 60)] }; }
  if (!p || typeof p !== 'object') return { ok: false, why: ['ملف الإثبات مش كائن JSON'] };
  const base = String(p.baseline ?? '').trim().toLowerCase();
  if (base !== '21dec') why.push('baseline لازم يكون 21dec (طلع «' + base + '»)');
  const ep = String(p.episode ?? '').trim();
  const epArg = String(arg('--episode') ?? '').trim();
  if (!ep) why.push('episode ناقص في ملف الإثبات');
  else if (!epArg) why.push('--episode مش موجود في أمر البوابة — مفيش مطابقة');
  else if (ep !== epArg) why.push('episode في الإثبات «' + ep + '» مش مطابق لـ--episode «' + epArg + '»');
  const sp = String(p.script ?? '').trim();
  const want = String(p.script_sha256 ?? '').trim().toLowerCase();
  if (!sp || !want) why.push('script/script_sha256 ناقصين في ملف الإثبات');
  else if (!fs.existsSync(sp)) why.push('سكربت البناء مش موجود: ' + sp);
  else {
    const got = createHash('sha256').update(fs.readFileSync(sp)).digest('hex');
    if (got !== want) why.push('بصمة السكربت مش مطابقة (' + got.slice(0, 12) + ' مقابل ' + want.slice(0, 12) + ')');
  }
  const commit = String(p.commit ?? '').trim();
  if (commit) {
    const g = spawnSync('git', ['cat-file', '-e', commit + '^{commit}'], { encoding: 'utf8' });
    if (g.status !== 0) why.push('الكوميت مش موجود في الريبو: ' + commit);
  }
  return { ok: why.length === 0, why, proof: p };
}
const _proof = verifyTemplateProof(templateProofFile, templateProofRaw);
const naScopeOn = templateBaseline === '21dec' && _proof.ok;
const proofLabel = _proof.ok
  ? `ملف ${templateProofFile} · حلقة ${_proof.proof.episode}${_proof.proof.commit ? ' · كوميت ' + String(_proof.proof.commit).slice(0, 12) : ''} · sha ${String(_proof.proof.script_sha256).slice(0, 12)}`
  : 'مفيش';
console.log(naScopeOn
  ? `N/A قالب ٢١ ديسمبر: مفعّل — الأساس 21dec · الإثبات ${proofLabel}`
  : `N/A قالب ٢١ ديسمبر: مقفول — ${_proof.why.join(' · ')} · فروق القالب هتفضل FAIL`);
for (const r of rows) {
  if (!r.ok && DOCUMENTED_NA.has(r.name)) {
    if (!naScopeOn) continue;            // حلقة مش مسجلة كقالب ٢١ ديسمبر → FAIL زي ما هو
    r.ok = true; r.na = true;
    r.val = String(r.val) + ` · N/A — أساس: قالب ٢١ ديسمبر (قرار ١٩٥) · إثبات: ${proofLabel}`;
  }
}
let fails = 0, skips = 0, passes = 0, nas = 0, imps = 0, warns = 0;
for (const r of rows) {
  if (!r.ok) fails++;
  else if (r.na) nas++;
  else if (r.impossible) imps++;
  else if (r.skip) skips++;
  else if (r.warn) warns++;
  else passes++;
  console.log(`${r.na ? 'N/A' : r.impossible ? 'مستحيل' : r.warn ? 'WARN' : r.skip ? 'SKIP' : r.ok ? 'PASS' : 'FAIL'} ${r.name} ${r.val}`);
}
const sum = passes + fails + skips + nas + imps + warns;
if (approvedExceptions) console.log(`استثناءات معتمدة: ${approvedExceptions} (ERR-A-26 — البند WARN مش PASS)`);
console.log(`\nإحصاء: ${passes} PASS · ${fails} FAIL · ${skips} SKIP · ${nas} N/A · ${imps} مستحيل · ${warns} WARN · ${rows.length} بند`);
const bucketsOk = sum === rows.length;
console.log(`مجموع الخانات = ${sum} من ${rows.length} — ${bucketsOk ? 'مطابق، مفيش عدّ مزدوج' : 'خطأ في العد'}`);
console.log('(قرار ٤١٦: أي SKIP في بند إجباري = مفيش PASS · مسار PIL: N/A = مش منطبق على المسار)');
console.log(fails ? `\n${fails} بند فاشل من ${rows.length} — التسليم متوقف` : (skips ? `\nPASS مشروط — ${skips} بند SKIP، مش PASS كامل` : `\nكل البنود عدّت (${rows.length})`));
// كود الخروج النهائي — العدّ المزدوج بيلغي أي كود تاني: 2 لو المجموع مش مطابق، وإلا 1/0
const exitCode = !bucketsOk ? 2 : (fails ? 1 : 0);
if (!bucketsOk) console.log('خروج 2 — مجموع الخانات مش مطابق لعدد البنود (عدّ مزدوج أو بند ضايع)');
// سطر آلي واحد بيقراه qa/deliver-gate.mjs — التسليم ممنوع إلا لو الكود 0 (قرار ٢٤ ديسمبر ٢٠٢٦)
console.log(exitCode === 0
  ? 'DELIVERY: ALLOWED — البوابة خرجت 0'
  : `DELIVERY: BLOCKED — البوابة خرجت ${exitCode}${fails ? ' (' + fails + ' FAIL)' : ''}`);
process.exit(exitCode);
