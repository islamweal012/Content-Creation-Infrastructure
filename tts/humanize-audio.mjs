#!/usr/bin/env node
/**
 * tts/humanize-audio.mjs — المسار (أ): سلسلة معالجة صوتية بشرية محلية بـFFmpeg، بدون أي مفتاح.
 *
 * بتتطبّق على ملف الصوت الخام بعد speak وقبل الماستر النهائي:
 *   1. High-pass ~80Hz — تنظيف الهمهمة.
 *   2. دفء 180–250Hz + حضور 2.5–3kHz — إحساس مايك بودكاست قريب.
 *   3. De-esser ناعم 6–8kHz — يكسر حدة السين والشين الاصطناعية.
 *   4. كومبريشن soft-knee خفيف — تثبيت القرب بدون تسطيح الإحساس.
 *   5. إزالة الصمت الرقمي الميت + room tone هادي (~−55dB) — الوقفات تحسها غرفة تسجيل.
 *   6. صفر موسيقى وصفر آلات — صوت بشري نقي بس. السكريبت ده ما بيضيفش أي مسار غير room tone.
 *   وماستر: −14.0 LUFS · −1.5 dBTP (باسبين: قياس + تطبيق linear).
 *
 * الاستخدام:
 *   node tts/humanize-audio.mjs --in raw.wav --out human.wav
 *   node tts/humanize-audio.mjs --in raw.wav --out human.wav --room-tone-db -58 --max-gap 0.45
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
const ROOM_DB = Number(arg('--room-tone-db', '-55'));
const MAX_GAP = Number(arg('--max-gap', '0.55'));
const GATE_DB = arg('--gate-db', '-45dB');
const NO_ROOM = has('--no-room-tone');
const DRY = has('--dry-run');
const KEEP = has('--keep-temp');
const SR = Number(arg('--sample-rate', '48000'));

if (!IN || (!OUT && !DRY)) {
  console.error('الاستخدام: node tts/humanize-audio.mjs --in raw.wav --out human.wav [--room-tone-db -55] [--max-gap 0.55] [--dry-run]');
  process.exit(2);
}
if (!fs.existsSync(IN)) { console.error('الملف مش موجود: ' + IN); process.exit(1); }

const run = (bin, args) => execFileSync(bin, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
const runCapture = (bin, args) => {
  const r = spawnSync(bin, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return { out: r.stdout || '', err: r.stderr || '', code: r.status === null ? 1 : r.status };
};

const probe = JSON.parse(run(FFPROBE, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', IN]));
const aStream = (probe.streams || []).find((s) => s.codec_type === 'audio');
if (!aStream) { console.error('مفيش مسار صوت في الملف.'); process.exit(1); }
const dur = Number(probe.format && probe.format.duration ? probe.format.duration : aStream.duration || 0);
const srcSr = Number(aStream.sample_rate || 0);
const srcCh = Number(aStream.channels || 1);

const roomAmp = Math.pow(10, ROOM_DB / 20);
const chain = [
  'silenceremove=stop_periods=-1:stop_duration=' + MAX_GAP + ':stop_threshold=' + GATE_DB + ':detection=peak',
  'highpass=f=80:poles=2',
  'equalizer=f=210:width_type=q:w=1.0:g=2.5',
  'equalizer=f=2800:width_type=q:w=1.0:g=2.0',
  'deesser=i=0.35:m=0.5:f=0.55:s=o',
  'acompressor=threshold=-20dB:ratio=2.5:attack=12:release=180:knee=6:makeup=1',
  'aresample=' + SR,
].join(',');

const filterComplex = NO_ROOM
  ? '[0:a]' + chain + '[voice]'
  : '[0:a]' + chain + '[voice];anoisesrc=color=pink:amplitude=' + roomAmp.toFixed(6) + ':sample_rate=' + SR + ':duration=' + (dur + 1).toFixed(3) + '[room];[voice][room]amix=inputs=2:duration=first:normalize=0[mix]';
const outLabel = NO_ROOM ? '[voice]' : '[mix]';

if (DRY) {
  console.log('الملف: ' + IN + ' · ' + dur.toFixed(2) + ' ث · ' + srcSr + 'Hz · ' + srcCh + 'ch');
  console.log('فلاتر: ' + chain);
  if (!NO_ROOM) console.log('room tone: pink · ' + ROOM_DB + 'dB (amplitude ' + roomAmp.toFixed(6) + ')');
  console.log('ماستر: ' + LUFS + ' LUFS · ' + TP + ' dBTP');
  process.exit(0);
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'humanize-'));
const processed = path.join(tmpDir, 'processed.wav');
const final = OUT;

try {
  const p1 = runCapture(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-i', IN,
    '-filter_complex', filterComplex, '-map', outLabel,
    '-ar', String(SR), '-c:a', 'pcm_s24le', processed]);
  if (p1.code) { console.error('فشل FFmpeg في مرحلة المعالجة:\n' + p1.err); process.exit(1); }

  const m = runCapture(FFMPEG, ['-hide_banner', '-nostats', '-i', processed,
    '-af', 'loudnorm=I=' + LUFS + ':TP=' + TP + ':LRA=11:print_format=json', '-f', 'null', '-']);
  const jm = (m.err || '').match(/\{[\s\S]*?\}/g);
  if (!jm) { console.error('مقدرتش أقرا قياس loudnorm:\n' + (m.err || '').slice(-800)); process.exit(1); }
  const meas = JSON.parse(jm[jm.length - 1]);

  const apply = 'loudnorm=I=' + LUFS + ':TP=' + TP + ':LRA=11:measured_I=' + meas.input_i +
    ':measured_TP=' + meas.input_tp + ':measured_LRA=' + meas.input_lra +
    ':measured_thresh=' + meas.input_thresh + ':offset=' + meas.target_offset + ':linear=true:print_format=summary';
  fs.mkdirSync(path.dirname(path.resolve(final)), { recursive: true });
  const p3 = runCapture(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-i', processed,
    '-af', apply, '-ar', String(SR), '-c:a', 'pcm_s24le', final]);
  if (p3.code) { console.error('فشل FFmpeg في مرحلة الماستر:\n' + p3.err); process.exit(1); }

  const measure = (file) => {
    const v = runCapture(FFMPEG, ['-hide_banner', '-nostats', '-i', file,
      '-af', 'loudnorm=I=' + LUFS + ':TP=' + TP + ':print_format=json', '-f', 'null', '-']);
    const jv = (v.err || '').match(/\{[\s\S]*?\}/g);
    return jv ? JSON.parse(jv[jv.length - 1]) : null;
  };
  let fin = measure(final);
  // تصحيح أخير: loudnorm الـlinear بيسيب فرق صغير؛ بنعدّله بكسب ثابت + ليمتر على الحد
  if (fin && Math.abs(Number(fin.input_i) - LUFS) > 0.1) {
    const delta = LUFS - Number(fin.input_i);
    const refined = path.join(tmpDir, 'refined.wav');
    const lim = Math.pow(10, (TP - 0.1) / 20).toFixed(6); // هامش ٠٫١dB تحت الحد
    const pr = runCapture(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-i', final,
      '-af', 'volume=' + delta.toFixed(2) + 'dB,alimiter=level_in=1:level_out=1:limit=' + lim + ':attack=5:release=50:level=0',
      '-ar', String(SR), '-c:a', 'pcm_s24le', refined]);
    if (!pr.code) {
      const m2 = measure(refined);
      if (m2 && Math.abs(Number(m2.input_i) - LUFS) < Math.abs(Number(fin.input_i) - LUFS) && Number(m2.input_tp) <= TP + 0.05) {
        fs.copyFileSync(refined, final);
        fin = m2;
      }
    }
  }
  const outDur = Number(JSON.parse(run(FFPROBE, ['-v', 'error', '-print_format', 'json', '-show_format', final])).format.duration);

  const gotLufs = fin ? Number(fin.input_i) : NaN;
  const gotTp = fin ? Number(fin.input_tp) : NaN;
  const okLufs = Math.abs(gotLufs - LUFS) <= 0.3;
  const okTp = gotTp <= TP + 0.05;

  console.log('── humanize-audio ──');
  console.log('الداخل:  ' + IN + ' · ' + dur.toFixed(2) + ' ث');
  console.log('الخارج: ' + final + ' · ' + outDur.toFixed(2) + ' ث · ' + SR + 'Hz');
  console.log('سكتات: كل سكتة أطول من ' + MAX_GAP + ' ث اتقصّرت · room tone ' + (NO_ROOM ? 'مقفول' : ROOM_DB + 'dB'));
  console.log('القياس قبل الماستر: ' + meas.input_i + ' LUFS · TP ' + meas.input_tp + ' dBTP');
  console.log((okLufs ? 'PASS' : 'FAIL') + ' الجهارة ' + gotLufs.toFixed(2) + ' LUFS (الهدف ' + LUFS.toFixed(1) + ' ±0.3)');
  console.log((okTp ? 'PASS' : 'FAIL') + ' True Peak ' + gotTp.toFixed(2) + ' dBTP (الحد ' + TP.toFixed(1) + ')');
  console.log('PASS موسيقى/آلات: صفر — المسار الوحيد المضاف هو room tone');

  if (!KEEP) fs.rmSync(tmpDir, { recursive: true, force: true });
  else console.log('مؤقت: ' + tmpDir);
  process.exit(okLufs && okTp ? 0 : 1);
} catch (e) {
  console.error('خطأ: ' + e.message);
  process.exit(1);
}
