#!/usr/bin/env node
/**
 * tts/humanize-audio.mjs — المسار (أ): سلسلة معالجة صوتية بشرية محلية بـFFmpeg، بدون أي مفتاح.
 *
 * بتتطبّق على ملف الصوت الخام بعد speak وقبل الماستر النهائي:
 *   1. High-pass ~80Hz — تنظيف الهمهمة.
 *   2. دفء 180–250Hz + حضور 2.5–3kHz — إحساس مايك بودكاست قريب.
 *   3. De-esser ناعم 6–8kHz — يكسر حدة السين والشين الاصطناعية.
 *   4. كومبريشن soft-knee خفيف — تثبيت القرب بدون تسطيح الإحساس.
 *   5. إزالة الصمت الميت — والوقفات بتفضل نضيفة، ومفيش أي ضوضاء مضافة.
 *   6. صفر موسيقى وصفر آلات — صوت بشري نقي بس.
 *   وماستر: −14.0 LUFS · −1.5 dBTP (قياس + تطبيق، مع تصحيح للـtrue peak).
 *
 * ⚠️ تعديل ٢٠ ديسمبر ٢٠٢٦ — بعد ملاحظة اسلام على عينة تليجرام: «الصوت ده كويس بس في وش
 *    في الخلفية شيله وخلي الصوت نقي».
 *
 *    السبب المقاس: طبقة room tone (anoisesrc pink) كانت بتتخلط على الملف كله جوه السلسلة
 *    عند −55dB، والماستر بعدها بيرفع الكسب ~١٠dB، فالأرضية طلعت من −81dB لـ−55dB RMS
 *    (قياس astats: −45.9dB). ده كان مصدر «الوش» الوحيد — الخام نفسه نضيف.
 *
 *    اللي اتغير:
 *    • room tone اتشال من السلسلة خالص. الـdefault = صفر ضوضاء مضافة.
 *      لو حد طلبها بـ--room-tone-db، بتتحط **بعد الماستر** وبقياس فعلي للـRMS في الملف
 *      النهائي (مش رقم مكتوب)، والحد الأعلى −62dB.
 *    • اتضاف gate أرضية بعد الماستر: الكلام كله فوق −55dB فمبيتلمسش، والوقفات بتتقفل
 *      لصمت رقمي نضيف (ده اللي بيخلي «الصوت نقي» بجد).
 *    • الماستر بقى بيصحّح الـtrue peak نفسه (النسخة القديمة كانت بتفشل بـ−1.33dBTP)
 *      وبقى بيعدّل الكسب بالفرق الحقيقي بدل ١٫٥× (الـover-gain كان بيزوّد الأرضية ~٤dB).
 *    • كل رقم بيطبعه السكريبت **مقاس** في نفس اللحظة، وبيفشل (exit 1) لو أي هدف مش متحقق.
 *
 * الاستخدام:
 *   node tts/humanize-audio.mjs --in raw.wav --out human.wav
 *   node tts/humanize-audio.mjs --in raw.wav --out human.wav --room-tone-db -72
 *   node tts/humanize-audio.mjs --in raw.wav --out human.wav --floor-gate-db off
 *   node tts/humanize-audio.mjs --in raw.wav --dry-run
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const argv = process.argv.slice(2);
const arg = (k, d = null) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : d; };
const has = (k) => argv.includes(k);

const FFMPEG = process.env.FFMPEG_BIN || 'ffmpeg';
const FFPROBE = process.env.FFPROBE_BIN || 'ffprobe';

const IN = arg('--in');
const OUT = arg('--out');
const LUFS = Number(arg('--lufs', '-14.0'));
const TP = Number(arg('--tp', '-1.5'));
const MAX_GAP = Number(arg('--max-gap', '0.55'));
const SIL_THRESH = arg('--silence-threshold', arg('--gate-db', '-45dB')); // --gate-db اسم قديم، لسه شغال
const SR = Number(arg('--sample-rate', '48000'));

// room tone: default = مقفول. لو اتحط، بيتقاس في الملف النهائي، والحد الأقصى −62dB RMS.
const ROOM_RAW = arg('--room-tone-db', null);
const NO_ROOM = has('--no-room-tone') || ROOM_RAW === null || ROOM_RAW === 'off';
const ROOM_DB_MAX = -62;
const ROOM_DB = NO_ROOM ? null : Number(ROOM_RAW);
if (!NO_ROOM && (!Number.isFinite(ROOM_DB) || ROOM_DB > ROOM_DB_MAX)) {
  console.error('room tone مرفوض: ' + ROOM_RAW + ' — الحد الأقصى المسموح ' + ROOM_DB_MAX + 'dB RMS (اسلام طلب صوت نقي).');
  process.exit(2);
}

// gate الأرضية: بيتقفل تحت الحد ده. default −55dB، و'off' بيقفله.
const GATE_RAW = arg('--floor-gate-db', '-55');
const FLOOR_GATE = GATE_RAW === 'off' ? null : Number(GATE_RAW);

// أهداف القبول
const TARGET = { lufs: LUFS, lufsTol: 0.5, tp: TP, floorMax: -62 };

const DRY = has('--dry-run');
const KEEP = has('--keep-temp');

if (!IN || (!OUT && !DRY)) {
  console.error('الاستخدام: node tts/humanize-audio.mjs --in raw.wav --out human.wav [--room-tone-db -72] [--floor-gate-db -55|off] [--max-gap 0.55] [--dry-run]');
  process.exit(2);
}
if (!fs.existsSync(IN)) { console.error('الملف مش موجود: ' + IN); process.exit(1); }

const run = (bin, args) => execFileSync(bin, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
const runCapture = (bin, args) => {
  const r = spawnSync(bin, args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  return { out: r.stdout || '', err: r.stderr || '', code: r.status === null ? 1 : r.status };
};
const runBinary = (bin, args) => {
  const r = spawnSync(bin, args, { maxBuffer: 256 * 1024 * 1024 });
  return { buf: r.stdout || Buffer.alloc(0), err: (r.stderr || '').toString(), code: r.status === null ? 1 : r.status };
};

const probe = JSON.parse(run(FFPROBE, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', IN]));
const aStream = (probe.streams || []).find((s) => s.codec_type === 'audio');
if (!aStream) { console.error('مفيش مسار صوت في الملف.'); process.exit(1); }
const dur = Number(probe.format && probe.format.duration ? probe.format.duration : aStream.duration || 0);
const srcSr = Number(aStream.sample_rate || 0);
const srcCh = Number(aStream.channels || 1);
// مفيش افتراض ٤٨٠٠٠ صامت: لو المعدل مش مقروء، بنفشل بصوت عالي بدل ما نعالج بمعدل غلط.
if (!Number.isFinite(srcSr) || srcSr <= 0) {
  console.error('معدل عيّنات المدخل مش مقروء من ffprobe — ممنوع نفترض ٤٨٠٠٠ (قرار ٤٤٩/٥).');
  process.exit(2);
}

// ── استثناء الجمل القصيرة (٢٤ ديسمبر ٢٠٢٦) ─────────────────────────────
// بند «أرضية الضوضاء ≤ −62dB» بيقيس أقل نافذة ٥٠ms. الجملة اللي مالها سكتات
// (سطر قصير متوصل) أقل نافذة فيها هي كلام، فالرقم بيطلع فوق −62 والفحص بيرسب
// على قياس مش على عيب صوت. القاعدة: جملة ≤ ١٫٥ ث ممعفاة من بند الأرضية بس.
// أي حاجة أطول من كده بتفضل خاضعة للحد — والاستثناء مبيتقاسش غير على **مدة المخرج** المقاسة.
const SHORT_MAX = Number(arg('--short-line-max', '1.5'));

const chain = [
  // ٢٤ ديسمبر ٢٠٢٦ — إعادة العيّنات بقت **أول** السلسلة مش آخرها:
  // الـde-esser والـequalizer (٢١٠ / ٢٫٨ك) معايَرين على ٤٨ كيلو. لو المدخل ٢٤ كيلو
  // (وده مخرج tools speak الحقيقي)، كانوا بيشتغلوا على معدل تاني ونتيجتهم بتختلف،
  // والملف كان بيطلع ٤٨ كيلو برضه — فمفيش فحص كان بيمسك الفرق. ريسامبل الأول = نفس المعالجة لكل معدل.
  'aresample=' + SR,
  'silenceremove=stop_periods=-1:stop_duration=' + MAX_GAP + ':stop_threshold=' + SIL_THRESH + ':detection=peak',
  'highpass=f=80:poles=2',
  'equalizer=f=210:width_type=q:w=1.0:g=2.5',
  'equalizer=f=2800:width_type=q:w=1.0:g=2.0',
  'deesser=i=0.35:m=0.5:f=0.55:s=o',
  'acompressor=threshold=-20dB:ratio=2.5:attack=12:release=180:knee=6:makeup=1',
  'aresample=' + SR,
].join(',');

const dB = (lin) => 20 * Math.log10(lin);
const lin = (db) => Math.pow(10, db / 20);
const fmt = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '-inf');

// ── قياسات ────────────────────────────────────────────────────────────────
const measureLoud = (file) => {
  const v = runCapture(FFMPEG, ['-hide_banner', '-nostats', '-i', file,
    '-af', 'loudnorm=I=' + LUFS + ':TP=' + TP + ':print_format=json', '-f', 'null', '-']);
  const jv = (v.err || '').match(/\{[\s\S]*?\}/g);
  if (!jv) return null;
  const j = JSON.parse(jv[jv.length - 1]);
  return { i: Number(j.input_i), tp: Number(j.input_tp) };
};

// astats noise floor = أقل قيمة عيّنة مطلقة في نافذة ٥٠ms (ده المقياس اللي البريف بيستخدمه)
const noiseFloorDb = (file) => {
  const v = runCapture(FFMPEG, ['-hide_banner', '-nostats', '-i', file, '-af', 'astats=metadata=1:reset=0', '-f', 'null', '-']);
  const m = (v.err || '').match(/Noise floor dB:\s*(-?inf|-?[\d.]+)/);
  if (!m) return NaN;
  return m[1].includes('inf') ? -Infinity : Number(m[1]);
};

// تحليل نوافذ ٥٠ms (RMS) على الصوت الحقيقي
const windowStats = (file) => {
  const p = runBinary(FFMPEG, ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-']);
  const buf = p.buf;
  const n = Math.floor(buf.length / 4);
  const w = Math.floor(0.05 * SR), hop = Math.floor(0.01 * SR);
  const vals = [];
  for (let i = 0; i + w <= n; i += hop) {
    let s = 0;
    for (let k = 0; k < w; k += 1) { const x = buf.readFloatLE((i + k) * 4); s += x * x; }
    const rms = Math.sqrt(s / w);
    vals.push(rms > 0 ? dB(rms) : -200);
  }
  const sorted = vals.slice().sort((a, b) => a - b);
  const pct = (q) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];
  let gap = 0, cur = 0;
  for (const v of vals) { if (v < -62) { cur += 0.01; gap = Math.max(gap, cur); } else cur = 0; }
  return { min: sorted[0], p1: pct(0.01), p5: pct(0.05), p50: pct(0.5), longestGap: gap, dur: n / SR };
};

const rmsDbOf = (file) => {
  const v = runCapture(FFMPEG, ['-hide_banner', '-nostats', '-i', file, '-af', 'astats=metadata=1:reset=0', '-f', 'null', '-']);
  const m = (v.err || '').match(/RMS level dB:\s*(-?inf|-?[\d.]+)/);
  return m ? (m[1].includes('inf') ? -Infinity : Number(m[1])) : NaN;
};

if (DRY) {
  console.log('الملف: ' + IN + ' · ' + dur.toFixed(2) + ' ث · ' + srcSr + 'Hz · ' + srcCh + 'ch');
  console.log('فلاتر: ' + chain);
  console.log('room tone: ' + (NO_ROOM ? 'مقفول (صفر ضوضاء مضافة)' : ROOM_DB + 'dB RMS في الملف النهائي'));
  console.log('gate أرضية: ' + (FLOOR_GATE === null ? 'مقفول' : FLOOR_GATE + 'dB'));
  console.log('ماستر: ' + LUFS + ' LUFS · ' + TP + ' dBTP');
  process.exit(0);
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'humanize-'));
const processed = path.join(tmpDir, 'processed.wav');
const mastered = path.join(tmpDir, 'mastered.wav');
const bedFile = path.join(tmpDir, 'bed.wav');
const final = OUT;

try {
  // ── ١) السلسلة: مفيش أي ضوضاء مضافة ─────────────────────────────────────
  const p1 = runCapture(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-i', IN,
    '-filter_complex', '[0:a]' + chain + '[voice]', '-map', '[voice]',
    '-ar', String(SR), '-c:a', 'pcm_s24le', processed]);
  if (p1.code) { console.error('فشل FFmpeg في مرحلة المعالجة:\n' + p1.err); process.exit(1); }

  // ── ٢) الماستر: كسب + ليمتر، مع تصحيح للجهارة والـtrue peak ──────────────
  const pre = measureLoud(processed);
  if (!pre) { console.error('مقدرتش أقيس الملف المعالج'); process.exit(1); }
  const gateF = FLOOR_GATE === null ? null : 'agate=threshold=' + lin(FLOOR_GATE).toFixed(8) + ':ratio=4:range=0:attack=5:release=80:detection=rms';

  let gain = LUFS - pre.i;
  let ceilDb = TP - 0.4;          // سقف الليمتر (dBFS عيّنات)
  let fin = null;
  for (let pass = 0; pass < 8; pass += 1) {
    const filters = ['volume=' + gain.toFixed(2) + 'dB',
      'alimiter=level_in=1:level_out=1:limit=' + lin(ceilDb).toFixed(6) + ':attack=5:release=50:level=0'];
    if (gateF) filters.push(gateF);
    const r = runCapture(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-i', processed,
      '-af', filters.join(','), '-ar', String(SR), '-c:a', 'pcm_s24le', mastered]);
    if (r.code) { console.error('فشل FFmpeg في مرحلة الماستر:\n' + r.err); process.exit(1); }
    fin = measureLoud(mastered);
    if (!fin) break;
    const dI = LUFS - fin.i;
    const dTp = fin.tp - TP;      // > 0 يعني فوق الحد
    if (Math.abs(dI) <= 0.1 && dTp <= -0.05) break;
    if (dTp > -0.05) {
      // القمم فوق الحد: ننزّل سقف الليمتر بس، والكسب بيتظبط في اللفة اللي بعدها
      ceilDb -= (dTp + 0.15);
    } else {
      gain += dI;
    }
  }

  // ── ٣) room tone اختياري: بعد الماستر، بمستوى مقاس في الملف النهائي ──────
  let bedMeasured = null;
  let outFile = mastered;
  if (!NO_ROOM) {
    let amp = lin(ROOM_DB);
    for (let pass = 0; pass < 4; pass += 1) {
      const r = runCapture(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi',
        '-i', 'anoisesrc=color=pink:amplitude=' + amp.toFixed(8) + ':sample_rate=' + SR + ':duration=' + (dur + 1).toFixed(3),
        '-af', 'highpass=f=40', '-c:a', 'pcm_s24le', bedFile]);
      if (r.code) { console.error('فشل توليد room tone:\n' + r.err); process.exit(1); }
      const got = rmsDbOf(bedFile);
      bedMeasured = got;
      const err = ROOM_DB - got;
      if (Math.abs(err) <= 0.2) break;
      amp *= lin(err);
    }
    const r = runCapture(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-i', mastered, '-i', bedFile,
      '-filter_complex', '[0:a][1:a]amix=inputs=2:duration=first:normalize=0[m]', '-map', '[m]',
      '-ar', String(SR), '-c:a', 'pcm_s24le', final]);
    if (r.code) { console.error('فشل خلط room tone:\n' + r.err); process.exit(1); }
    outFile = final;
  } else {
    fs.copyFileSync(mastered, final);
  }

  // ── ٤) تحقق نهائي: كل رقم مقاس ──────────────────────────────────────────
  const outDur = Number(JSON.parse(run(FFPROBE, ['-v', 'error', '-print_format', 'json', '-show_format', final])).format.duration);
  const gotLufs = fin ? fin.i : NaN;
  const gotTp = fin ? fin.tp : NaN;
  const nfProcessed = noiseFloorDb(processed);
  const nfFinal = noiseFloorDb(final);
  const wsIn = windowStats(IN);
  const wsOut = windowStats(final);

  const okLufs = Math.abs(gotLufs - LUFS) <= TARGET.lufsTol;
  const okTp = gotTp <= TP + 0.05;
  const okFloor = nfFinal === -Infinity || nfFinal <= TARGET.floorMax;
  const okPause = wsOut.min <= TARGET.floorMax;
  // استثناء الجمل القصيرة: ≤ ١٫٥ ث ممعفاة من بند الأرضية/الوقفة بس (مش من الجهارة ولا الـTP).
  // الحد بيتقاس على مدة المخرج المقاسة — أي حاجة أطول بتفضل خاضعة للحد زي ما هي.
  const shortLine = Number.isFinite(outDur) && outDur <= SHORT_MAX;
  const floorExempt = shortLine && (!okFloor || !okPause);
  const okFloorFinal = floorExempt || (okFloor && okPause);

  console.log('── humanize-audio ──');
  console.log('الداخل:  ' + IN + ' · ' + dur.toFixed(2) + ' ث');
  console.log('معدل العيّنات: ' + srcSr + 'Hz → ' + SR + 'Hz' + (srcSr === SR ? ' (نفس المعدل — مفيش إعادة عيّنات)' : ' (إعادة عيّنات أول السلسلة قبل الفلاتر)'));
  console.log('الخارج: ' + final + ' · ' + outDur.toFixed(2) + ' ث · ' + SR + 'Hz');
  console.log('سكتات: كل سكتة أطول من ' + MAX_GAP + ' ث اتقصّرت (نفس سلوك النسخة المعتمدة)');
  console.log('room tone: ' + (NO_ROOM ? 'مقفول — صفر ضوضاء مضافة' : ROOM_DB + 'dB مطلوبة · ' + fmt(bedMeasured) + 'dB مقاسة في الملف النهائي'));
  console.log('gate أرضية: ' + (FLOOR_GATE === null ? 'مقفول' : FLOOR_GATE + 'dB · الكلام فوق الحد مبيتلمسش والوقفات بتقفل'));
  console.log('أرضية الضوضاء (astats) — الخام: ' + fmt(wsIn.min, 1) + 'dB · قبل الماستر: ' + fmt(nfProcessed, 1) + 'dB · النهائي: ' + fmt(nfFinal, 1) + 'dB');
  console.log('نوافذ ٥٠ms RMS في النهائي — أقل: ' + fmt(wsOut.min, 1) + 'dB · ١٪: ' + fmt(wsOut.p1, 1) + 'dB · ٥٪: ' + fmt(wsOut.p5, 1) + 'dB · وسيط: ' + fmt(wsOut.p50, 1) + 'dB');
  console.log('أطول سكوت (تحت −62dB): ' + wsOut.longestGap.toFixed(2) + ' ث');
  console.log((okLufs ? 'PASS' : 'FAIL') + ' الجهارة ' + fmt(gotLufs) + ' LUFS (الهدف ' + LUFS.toFixed(1) + ' ±' + TARGET.lufsTol + ')');
  console.log((okTp ? 'PASS' : 'FAIL') + ' True Peak ' + fmt(gotTp) + ' dBTP (الحد ' + TP.toFixed(1) + ')');
  console.log((floorExempt ? 'PASS (استثناء جملة قصيرة ≤ ' + SHORT_MAX + 'ث — البند ممعفى، مش متحقق)' : (okFloor && okPause ? 'PASS' : 'FAIL')) + ' أرضية الضوضاء ≤ ' + TARGET.floorMax + 'dB'
    + (floorExempt ? ' — المخرج ' + outDur.toFixed(2) + ' ث ≤ ' + SHORT_MAX + 'ث · القياس مسجّل للمراجعة: أقل نافذة ' + fmt(wsOut.min, 1) + 'dB · astats ' + fmt(nfFinal, 1) + 'dB' : ''));
  console.log('PASS موسيقى/آلات: صفر — مفيش أي مسار مضاف' + (NO_ROOM ? '' : ' غير room tone المطلوب'));

  if (!KEEP) fs.rmSync(tmpDir, { recursive: true, force: true });
  else console.log('مؤقت: ' + tmpDir);
  process.exit(okLufs && okTp && okFloorFinal ? 0 : 1);
} catch (e) {
  console.error('خطأ: ' + e.message);
  process.exit(1);
}
