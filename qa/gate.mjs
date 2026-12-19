#!/usr/bin/env node
// بوابة القياس الإجبارية — بتطبع أرقام وبتخرج بـexit code.
// الاستخدام: node qa/gate.mjs --video <file.mp4> [--caption cap.txt ...] [--srt file.srt] [--button-rect x,y,w,h] [--endcard-start <ث>] [--hashes qa/clip-hashes.json --name "<اسم الحلقة>"]
// كل بند بيطبع: PASS|FAIL <اسم البند> <الرقم> — وأي FAIL = exit 1.
import fs from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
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

// ٨) لون زرار الاشتراك بعد الضغط (ERR-V-32 · النشر ٣٢)
// التوقيت نسبي دايمًا — كارت النهاية آخر ٤ ثواني في كل الحلقات، فمفيش توقيت مطلق.
// الأولوية: --click-at (قياس صريح) ← --endcard-start + ١٫٥ ← المدة − ١٫٨
try {
  const relClick = clickAt ? Number(clickAt)
    : endcardStart ? Number(endcardStart) + 1.5
    : dur - 1.8;
  const relSrc = clickAt ? '--click-at' : endcardStart ? 'endcard+1.5' : 'duration-1.8';
  const TARGET = [0x27, 0x27, 0x27]; // #272727
  const RED = [0xe8, 0x00, 0x01];    // #E80001
  if (!btnRect) {
    add(false, 'لون الزرار #272727', 'مفيش --button-rect — الفحص ما اتنفذش');
  } else if (!(relClick > 0 && relClick < dur)) {
    add(false, 'لون الزرار #272727', `توقيت الضغط ${relClick.toFixed(2)}s بره الفيديو (${dur.toFixed(2)}s)`);
  } else {
    const [bx, by, bw, bh] = btnRect.split(',').map(Number);
    const t = relClick + 10 / (fps || 30);
    const buf = rawRGB(video, t, bx, by, bw, bh);
    let r = 0, g = 0, b = 0, n = buf.length / 3;
    for (let i = 0; i < buf.length; i += 3) { r += buf[i]; g += buf[i + 1]; b += buf[i + 2]; }
    r /= n; g /= n; b /= n;
    const hex = '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
    const dT = Math.max(Math.abs(r - TARGET[0]), Math.abs(g - TARGET[1]), Math.abs(b - TARGET[2]));
    const dR = Math.max(Math.abs(r - RED[0]), Math.abs(g - RED[1]), Math.abs(b - RED[2]));
    const stillRed = r > 150 && g < 60;
    add(dT <= 15 && !stillRed, 'لون الزرار #272727 (والأحمر غايب)',
      `المقاس ${hex} (${r.toFixed(0)}/${g.toFixed(0)}/${b.toFixed(0)}) · فرق ${dT.toFixed(0)} عن #272727 · فرق ${dR.toFixed(0)} عن #E80001 · ${relSrc} @${t.toFixed(2)}s`);
  }
} catch (e) { add(false, 'لون الزرار #272727', 'خطأ: ' + e.message.slice(0, 100)); }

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
  const hashes = mids.map((t) => {
    try { return { t, h: dHash(rawGray(video, t, 9, 8)) }; } catch { return null; }
  }).filter(Boolean);
  let worstIn = 999, worstPair = '';
  for (let i = 0; i < hashes.length; i++) {
    for (let j = i + 1; j < hashes.length; j++) {
      const d = hamming(hashes[i].h, hashes[j].h);
      if (d < worstIn) { worstIn = d; worstPair = `${hashes[i].t.toFixed(1)}s/${hashes[j].t.toFixed(1)}s`; }
    }
  }
  const inDup = hashes.length > 1 && worstIn <= 10;
  add(!inDup, 'تكرار جوه الحلقة (أقل مسافة hamming)', hashes.length > 1 ? `${worstIn} (${worstPair})` : 'لقطة واحدة');
  if (hashRef && fs.existsSync(hashRef)) {
    const ref = JSON.parse(fs.readFileSync(hashRef, 'utf8'));
    let best = 999, bestName = '';
    const selfName = arg('--name');
    for (const ep of ref.episodes || []) {
      if (selfName && ep.name === selfName) continue; // مقارنة الحلقة بنفسها = ٠ دايمًا
      for (const rh of ep.hashes || []) {
        for (const h of hashes) {
          const d = hamming(h.h, rh);
          if (d < best) { best = d; bestName = ep.name || ep.id || '?'; }
        }
      }
    }
    if (best === 999) add(false, 'تكرار ضد آخر ٥ حلقات (أقل مسافة hamming)', 'المرجع فاضي — مفيش بصمات مسجلة');
    else add(best > 10, 'تكرار ضد آخر ٥ حلقات (أقل مسافة hamming)', `${best} (${bestName})`);
  } else {
    add(false, 'تكرار ضد آخر ٥ حلقات', 'مفيش ملف بصمات --hashes');
  }
} catch (e) { add(false, 'بصمة اللقطات', 'خطأ: ' + e.message.slice(0, 100)); }

// ١٠) كشف الشاشة السودة — متوسط اللمعان لكل ثانية (ERR-V-04)
try {
  const secs = Math.floor(dur);
  const buf = execFileSync('ffmpeg', ['-v', 'error', '-i', video,
    '-vf', 'fps=1,scale=64:64,format=gray', '-f', 'rawvideo', '-'],
    { maxBuffer: 256 * 1024 * 1024 });
  const frame = 64 * 64;
  const means = [];
  for (let i = 0; i < secs && (i + 1) * frame <= buf.length; i++) {
    let sum = 0;
    for (let k = 0; k < frame; k++) sum += buf[i * frame + k];
    means.push(sum / frame);
  }
  const lastSafe = Math.max(0, secs - 2); // آخر ثانيتين = الـfade
  const dark = means.map((m, i) => ({ i, m })).filter((o) => o.i < lastSafe && o.m < 20);
  add(dark.length === 0, 'شاشة سودة (أقل متوسط لمعان في ثانية)',
    means.length ? `أقل ${Math.min(...means).toFixed(2)} · ${dark.length} ثانية تحت ٢٠${dark.length ? ' عند ' + dark.slice(0, 4).map((o) => o.i + 's').join(',') : ''}` : 'مفيش قياس');
} catch (e) { add(false, 'شاشة سودة', 'خطأ: ' + e.message.slice(0, 100)); }

let fails = 0;
for (const r of rows) {
  if (!r.ok) fails++;
  console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.name} ${r.val}`);
}
console.log(fails ? `\n${fails} بند فاشل من ${rows.length} — التسليم متوقف` : `\nكل البنود عدّت (${rows.length})`);
process.exit(fails ? 1 : 0);
