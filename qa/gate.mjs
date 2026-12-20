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
const warn = (name, val) => { rows.push({ ok: true, warn: true, name, val }); };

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
  add(Math.abs(li + 14) <= 0.3, 'جهارة LUFS (−١٤ ±٠٫٣)', li.toFixed(2));
  add(tp <= -1.5, 'True Peak dBTP (≤ −١٫٥)', tp.toFixed(2));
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

// ٨) لون الزرار — فئة لكل منصة (ops.md · ERR-V-32 · النشر ٣٢)
// التوقيت من الفيديو نفسه: آخر فريم أحمر → أول فريم رمادي مستقر. مفيش أي رقم متعلق بالمدة.
try {
  const platform = (arg('--platform') || 'youtube').toLowerCase();
  // فئة لون الزرار **قبل الضغط** لكل منصة — مش أحمر لكل المنصات
  const CLASSES = {
    youtube: { label: 'أحمر', test: (s) => s.r >= 200 && s.g <= 40 && s.b <= 40 },
    tiktok: { label: 'غامق محايد', test: (s) => Math.max(s.r, s.g, s.b) <= 40 && Math.abs(s.r - s.g) <= 20 && Math.abs(s.g - s.b) <= 20 },
    instagram: { label: 'تدرج دافئ', test: (s) => s.r >= 180 && s.g >= 120 && s.g <= 200 && s.b >= 60 && s.b <= 140 },
    facebook: { label: 'أزرق', test: (s) => s.b >= 180 && s.r <= 80 },
  };
  const cls = CLASSES[platform];
  const KNOWN_RECT = '220,1150,640,96'; // مقاس الزرار المعروف على قوالب ١٠٨٠×١٩٢٠ (يوتيوب)
  let rect = btnRect, rectSrc = '--button-rect';
  if (!rect && platform === 'youtube') {
    const tb = findButtonTime(video);
    const bb = tb === null ? null : redBBox(video, tb);
    if (bb) { rect = `${bb.x},${bb.y},${bb.w},${bb.h}`; rectSrc = `auto (${bb.n}px أحمر @${tb}s)`; }
    else { rect = KNOWN_RECT; rectSrc = 'افتراضي معروف'; }
  }
  const hex = (r, g, b) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  if (!cls) {
    add(false, 'لون الزرار', `--platform «${platform}» مش معروف (youtube|tiktok|instagram|facebook)`);
  } else if (!rect) {
    add(false, 'لون الزرار', `محتاج --button-rect للمنصة دي (${platform}) — الأوتو-ديتكت لليوتيوب بس`);
  } else {
    const [bx, by, bw, bh] = rect.split(',').map(Number);
    // توقيت الضغط من الفيديو نفسه — مفيش أي رقم متعلق بالمدة الكلية.
    // الضغط = أكبر قفزة لون بتهبط على هضبة رمادية مستقرة (٤٠–٨٠). العيّنة تتاخد على الهضبة،
    // مش في تلاشي فتح الكارت: عيّنة في التلاشي = لون مختلط بين الخلفية والزرار = FAIL كاذب (ERR-V-41).
    let tLastRed = null, tFirstGray = null, how = 'auto';
    if (!clickAt) {
      const ser = redSeries(video, rect, 4);
      const dist = (p, q) => Math.hypot(p.r - q.r, p.g - q.g, p.b - q.b);
      // الاستقرار بيتقاس جوّه الهضبة اللي بعد القفزة، مش عبر القفزة نفسها
      const stableAfter = (i) => i + 1 < ser.length && dist(ser[i], ser[i + 1]) <= 12 && (i + 2 >= ser.length || dist(ser[i + 1], ser[i + 2]) <= 12);
      // نبدأ من آخر الفيديو ونمشي لورا: الضغط هو آخر قفزة بتهبط على رمادي مستقر.
      // كده أي تغيّر في نفس المستطيل جوّه محتوى الحلقة (قبل كارت النهاية) مش بيتحسب ضغط.
      let pressIdx = null;
      for (let i = ser.length - 2; i >= 1; i--) {
        const q = ser[i], m = (q.r + q.g + q.b) / 3;
        const neut = Math.abs(q.r - q.g) <= 8 && Math.abs(q.g - q.b) <= 8;
        if (dist(ser[i - 1], q) >= 25 && m >= 35 && m <= 85 && neut && stableAfter(i) && stableAfter(i + 1)) { pressIdx = i; break; }
      }
      if (pressIdx !== null) {
        let k = pressIdx - 1;
        while (k > 0 && dist(ser[k - 1], ser[k]) > 12) k--;
        tLastRed = ser[k].t;
        tFirstGray = ser[pressIdx].t;
      } else {
        how = 'fallback endcard+2.5 (مفيش انتقال لزر رمادي مستقر)';
        tFirstGray = (endcardStart ? Number(endcardStart) : Math.max(0, dur - 6)) + 2.5;
      }
    }
    // قياس اللون من منطقة فاضية جوه الزرار — مش المستطيل الكامل (النص الأبيض بيرفع المتوسط)
    const sample = arg('--button-sample')
      || `${Math.round(bx + 0.05 * bw)},${Math.round(by + 0.25 * bh)},${Math.round(0.15 * bw)},${Math.round(0.5 * bh)}`;
    const [sx, sy, sw, sh] = sample.split(',').map(Number);
    const statOf = (t) => {
      const buf = rawRGB(video, t, sx, sy, sw, sh);
      let r = 0, g = 0, b = 0, red = 0;
      const n = buf.length / 3;
      for (let k = 0; k < buf.length; k += 3) {
        const R = buf[k], G = buf[k + 1], B = buf[k + 2];
        r += R; g += G; b += B;
        if (R > 150 && G < 60) red++;
      }
      return { r: r / n, g: g / n, b: b / n, red, n };
    };
    const tBefore = clickAt ? Math.max(0.2, Number(clickAt) - 1.0) : Math.max(0.2, (tLastRed !== null ? tLastRed : tFirstGray) - 0.05);
    const bef = statOf(tBefore);
    const okClass = cls.test(bef);
    add(okClass, `الزرار قبل الضغط — ${platform} (${cls.label})`,
      `${hex(bef.r, bef.g, bef.b)} (${bef.r.toFixed(0)}/${bef.g.toFixed(0)}/${bef.b.toFixed(0)}) · أحمر ${(100 * bef.red / bef.n).toFixed(0)}% · rect ${rect} · عيّنة ${sample} · هضبة قبل الضغط ${tLastRed !== null ? tLastRed.toFixed(2) + 's' : '—'} · ${how}`);
    let tAfter = clickAt ? Number(clickAt) + 10 / (fps || 30) : tFirstGray + 1 / (fps || 30);
    const drift = (a, b) => Math.max(Math.abs(a.r - b.r), Math.abs(a.g - b.g), Math.abs(a.b - b.b));
    let aft = statOf(tAfter), nudges = 0;
    while (!clickAt && nudges < 4 && drift(aft, statOf(tAfter + 0.25)) > 12) { tAfter += 0.25; aft = statOf(tAfter); nudges++; }
    const mean = (aft.r + aft.g + aft.b) / 3;
    const neutral = Math.abs(aft.r - aft.g) <= 6 && Math.abs(aft.g - aft.b) <= 6;
    const inRange = mean >= 40 && mean <= 80;
    const noRed = aft.red === 0;
    add(neutral && inRange && noRed, 'الزرار بعد الضغط (رمادي ٤٠–٨٠ · صفر أحمر)',
      `${hex(aft.r, aft.g, aft.b)} (${aft.r.toFixed(0)}/${aft.g.toFixed(0)}/${aft.b.toFixed(0)}) · متوسط ${mean.toFixed(1)} · |R−G| ${Math.abs(aft.r - aft.g).toFixed(0)} · |G−B| ${Math.abs(aft.g - aft.b).toFixed(0)} · بكسل أحمر ${aft.red} · rect ${rect} · عيّنة ${sample} · أول رمادي ${tFirstGray.toFixed(2)}s · عيّنة بعد ${tAfter.toFixed(2)}s · استقرار ${nudges === 0 ? 'من أول مرة' : nudges + ' تقديم'} · ${how} · ${rectSrc}`);
  }
} catch (e) { add(false, 'لون الزرار', 'خطأ: ' + e.message.slice(0, 100)); }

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
    let picked = null;
    for (let c = 0; c < cands.length; c++) {
      try {
        const d = detail(cands[c]);
        if (d.ok) { picked = { t: cands[c], mean: d.mean, h: dHash(rawGray(video, cands[c], 9, 8)) }; if (c > 0) replaced++; break; }
      } catch { /* فريم فشل */ }
    }
    if (picked) hashes.push(picked); else excluded++;
  }
  const darkSkipped = excluded;
  const assetOf = makeAssetLookup(arg('--source-map'));
  let worstIn = 999, worstPair = '';
  for (let i = 0; i < hashes.length; i++) {
    for (let j = i + 1; j < hashes.length; j++) {
      const d = hamming(hashes[i].h, hashes[j].h);
      if (d < worstIn) { worstIn = d; worstPair = `${hashes[i].t.toFixed(1)}s/${hashes[j].t.toFixed(1)}s`; }
    }
  }
  // كاليبراسيون (١٩ ديسمبر ٢٠٢٦): FAIL ≤ ٦ · WARN ٧–١٢ · PASS > ١٢
  const dupLine = (extra) => `${hashes.length > 1 ? `${worstIn} (${worstPair})` : 'لقطة واحدة'} · ${hashes.length} لقطة · ${replaced} فريم اتبدل · ${excluded} فريم اتستبعد لقلة التفاصيل${extra}`;
  const [tA, tB] = (worstPair || '').split('/').map((x) => parseFloat(x));
  const aA = Number.isFinite(tA) ? assetOf(tA) : null;
  const aB = Number.isFinite(tB) ? assetOf(tB) : null;
  const sameAsset = aA && aB && aA === aB;
  if (hashes.length > 1 && worstIn <= 6 && sameAsset) warn(`تكرار جوه الحلقة — نفس المصدر (${aA})`, dupLine(''));
  else if (hashes.length > 1 && worstIn <= 6) add(false, 'تكرار جوه الحلقة (مسافة ≤ ٦ · مصدرين مختلفين)', dupLine(` · مصدر أ ${aA || 'غير معروف'} · مصدر ب ${aB || 'غير معروف'}`));
  else if (hashes.length > 1 && worstIn <= 12) warn('تكرار جوه الحلقة — محتاج فحص بصري (٧–١٢)', dupLine(''));
  else add(true, 'تكرار جوه الحلقة (مسافة > ١٢)', dupLine(''));

  if (hashRef && fs.existsSync(hashRef)) {
    const ref = JSON.parse(fs.readFileSync(hashRef, 'utf8'));
    let best = 999, bestName = '', bestPair = '';
    const selfName = arg('--name');
    for (const ep of ref.episodes || []) {
      if (selfName && ep.name === selfName) continue; // مقارنة الحلقة بنفسها = ٠ دايمًا
      for (const rh of ep.hashes || []) {
        for (const h of hashes) {
          const d = hamming(h.h, rh);
          if (d < best) { best = d; bestName = ep.name || ep.id || '?'; bestPair = `شوتنا @${h.t.toFixed(1)}s`; }
        }
      }
    }
    if (best === 999) add(false, 'تكرار ضد آخر ٥ حلقات (أقل مسافة hamming)', 'المرجع فاضي — مفيش بصمات مسجلة');
    else if (best <= 6 && sameAsset) warn(`تكرار ضد آخر ٥ حلقات — نفس المصدر (${aA})`, `${best} (${bestName} · ${bestPair})`);
    else if (best <= 6) add(false, 'تكرار ضد آخر ٥ حلقات (مسافة ≤ ٦)', `${best} (${bestName} · ${bestPair}) · ${hashes.length} لقطة`);
    else if (best <= 12) warn('تكرار ضد آخر ٥ حلقات — محتاج فحص بصري (٧–١٢)', `${best} (${bestName} · ${bestPair}) · ${hashes.length} لقطة`);
    else add(true, 'تكرار ضد آخر ٥ حلقات (مسافة > ١٢)', `${best} (${bestName} · ${bestPair}) · ${hashes.length} لقطة`);
  } else {
    add(false, 'تكرار ضد آخر ٥ حلقات', 'مفيش ملف بصمات --hashes');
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
          if (hamming(h.h, bh) <= TH) { hit = `${sh.id} @${h.t.toFixed(1)}s (مسافة ${hamming(h.h, bh)} ≤ ${TH})`; break; }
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
    return h >= 270 && h <= 340 && d / mx > 0.2;
  };
  const per = [];
  for (let i = 0; (i + 1) * frame <= buf.length; i++) {
    let mid = 0, midN = 0, all = 0;
    const off = i * frame;
    for (let y = 0; y < Hh; y++) {
      const inMid = y >= Hh / 3 && y < (2 * Hh) / 3;
      for (let x = 0; x < W; x++) {
        const k = off + (y * W + x) * 3;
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

let fails = 0;
for (const r of rows) {
  if (!r.ok) fails++;
  console.log(`${r.warn ? 'WARN' : r.ok ? 'PASS' : 'FAIL'} ${r.name} ${r.val}`);
}
console.log(fails ? `\n${fails} بند فاشل من ${rows.length} — التسليم متوقف` : `\nكل البنود عدّت (${rows.length})`);
process.exit(fails ? 1 : 0);
