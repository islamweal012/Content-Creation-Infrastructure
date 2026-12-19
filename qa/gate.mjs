#!/usr/bin/env node
// بوابة القياس الإجبارية — بتطبع أرقام وبتخرج بـexit code.
// الاستخدام: node qa/gate.mjs --video <file.mp4> [--caption cap.txt ...] [--srt file.srt]
// كل بند بيطبع: PASS|FAIL <اسم البند> <الرقم> — وأي FAIL = exit 1.
import fs from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
const arg = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const argAll = (k) => args.map((a, i) => (a === k ? args[i + 1] : null)).filter(Boolean);
const video = arg('--video');
const captions = argAll('--caption');
const srt = arg('--srt');

if (!video || !fs.existsSync(video)) {
  console.error('usage: node qa/gate.mjs --video <file.mp4> [--caption cap.txt ...] [--srt file.srt]');
  process.exit(2);
}

const rows = [];
const add = (ok, name, val) => { rows.push({ ok, name, val }); };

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

function inkHeight(buf, w, h) {
  // أطول شريط صفوف متتالية فيه بكسلات فاتحة (حبر الكابشن)
  let best = 0, cur = 0;
  for (let y = 0; y < h; y++) {
    let ink = 0;
    for (let x = 0; x < w; x++) if (buf[y * w + x] > 200) ink++;
    // حبر = بكسلات فاتحة بكمية تشبه الكتابة (مش مساحة فاتحة كاملة ولا نقطة عابرة)
    if (ink > 2 && ink < w * 0.6) { cur++; best = Math.max(best, cur); } else cur = 0;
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

// ٤) الجهارة
try {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', video,
    '-af', 'loudnorm=I=-14:TP=-1:print_format=json', '-f', 'null', '-'],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const out = (r.stderr || '') + (r.stdout || '');
  const m = out.match(/\{[\s\S]*"input_i"[\s\S]*\}/);
  const j = JSON.parse(m[0]);
  const li = Number(j.input_i), tp = Number(j.input_tp);
  add(Math.abs(li + 14) <= 0.5, 'جهارة LUFS', li.toFixed(2));
  add(tp <= -1, 'True Peak dBTP', tp.toFixed(2));
} catch (e) { add(false, 'الجهارة', 'خطأ: ' + e.message.slice(0, 120)); }

// ٥) ارتفاع حبر الكابشن على عيّنة فريمات
try {
  const w = vs.width || 1080, h = vs.height || 1920;
  const bandTop = Math.round(h * (1400 / 1920));
  const bandH = Math.round(h * (300 / 1920));
  const samples = [0.2, 0.35, 0.5, 0.65, 0.8].map((p) => p * dur);
  const heights = samples.map((t) => {
    try { return inkHeight(grayFrame(video, t, w, bandH, bandTop, bandH), w, bandH); } catch { return 0; }
  });
  const mx = Math.max(...heights);
  add(mx >= 55, 'ارتفاع حبر الكابشن (px)', heights.join(' / ') + ` · أقصى ${mx}`);
} catch (e) { add(false, 'حبر الكابشن', 'خطأ: ' + e.message); }

// ٦) الهاشتاجات + ٧) أرقام الحديث
const caps = captions.slice();
if (srt && fs.existsSync(srt)) caps.push(srt);
if (caps.length) {
  for (const c of caps) {
    const t = fs.readFileSync(c, 'utf8');
    const tags = (t.match(/#[^\s#]+/g) || []).length;
    add(tags === 3, `هاشتاجات (${c.split('/').pop()})`, String(tags));
    const nums = (t.match(/(?<!\d)\d{2,5}(?!\d)/g) || []);
    add(nums.length === 0, `مفيش رقم حديث (${c.split('/').pop()})`, nums.length ? nums.join(',') : '0');
  }
} else {
  add(false, 'الكابشن', 'مفيش ملف كابشن — الفحص ناقص');
}

let fails = 0;
for (const r of rows) {
  if (!r.ok) fails++;
  console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.name} ${r.val}`);
}
console.log(fails ? `\n${fails} بند فاشل من ${rows.length} — التسليم متوقف` : `\nكل البنود عدّت (${rows.length})`);
process.exit(fails ? 1 : 0);
