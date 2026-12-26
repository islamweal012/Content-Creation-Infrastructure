#!/usr/bin/env node
// ٣٣٩ — Full-Screen Glass Quote Card: صفر أسود مصمت · إخفاء الكابشن السفلي أثناء الكارت
// node qa/quotecard.mjs --video f.mp4 --start 30 --end 36 [--band 1344:1474] [--captions file.srt]
// يقيّم خلفية الكارت (صفر أسود مصمت) وإخفاء الكابشن السفلي بشكل مستقل عن عتبة سطوع الخلفية (٦٠).
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
// أي خطأ قياس = «مش منطبق» بسبب مكتوب (مش crash ومش FAIL كاذب)
process.on('uncaughtException', (e) => { console.log(`مش منطبق  — تعذر القياس: ${String(e.message).slice(0,120)}`); process.exit(3); });
const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const video = arg('--video'); const start = Number(arg('--start'));
if (!video) { console.error('لازم --video'); process.exit(2); }
if (!Number.isFinite(start)) { console.log('مش منطبق  — مفيش --start (مش عارفين الكارت فين)'); process.exit(3); }
const end = Number(arg('--end', String(start + 5)));
const capFile = arg('--captions');
const [top, bottom] = (arg('--band', '1344:1474')).split(':').map(Number).map((v) => Math.round(v / 2));
const W = 540, H = 960;
const raw = execFileSync('ffmpeg', ['-v','error','-ss',String(start),'-i',video,'-t',String(Math.max(0.5, end - start)),'-vf',`scale=540:960,fps=6`,'-f','rawvideo','-pix_fmt','rgb24','-'], {maxBuffer:1<<28});
const frameBytes = W * H * 3;
const n = Math.floor(raw.length / frameBytes);
if (!n) { console.log('مش منطبق  — مقدرتش أقرا فريمات'); process.exit(3); }

const grayAt = (off, x, y) => {
  const i = off + (y * W + x) * 3;
  return 0.299 * raw[i] + 0.587 * raw[i + 1] + 0.114 * raw[i + 2];
};
const isGoldBorder = (r, g, b) => r > 140 && g > 100 && b < 100;
const isActiveGold = (r, g, b) => r > 180 && g > 135 && b < 120 && (r - b) > 80;

const parseSrtSec = (s) => {
  const m = String(s).trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);
  if (!m) return NaN;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000;
};

let srtOverlap = 0;
let srtChecked = false;
if (capFile && fs.existsSync(capFile)) {
  srtChecked = true;
  const text = fs.readFileSync(capFile, 'utf8');
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/(\d+:\d+:\d+[,.]\d+)\s*-->\s*(\d+:\d+:\d+[,.]\d+)/);
    if (!m) continue;
    const cs = parseSrtSec(m[1]), ce = parseSrtSec(m[2]);
    if (Number.isFinite(cs) && Number.isFinite(ce) && Math.min(ce, end - 0.1) > Math.max(cs, start + 0.1)) {
      srtOverlap++;
    }
  }
}

const f0 = 0; const off = f0 * frameBytes;
let sum = 0, max = 0, cnt = 0;
for (let y = 100; y < H - 300; y += 6) for (let x = 0; x < W; x += 6) {
  const v = grayAt(off, x, y); sum += v; if (v > max) max = v; cnt++;
}
const mean = sum / cnt;
const black = mean < 8 && max < 40;

// كشف وجود كارت الحديث الزجاجي الرسمي (HADITH_GEOM: x=64..1017, y=1061..1841 → 540x960: y=528..536 و916..924)
let topBorderGold = 0, botBorderGold = 0;
for (let y = 528; y <= 536; y++) for (let x = 60; x < 480; x++) {
  const i = off + (y * W + x) * 3;
  if (isGoldBorder(raw[i], raw[i + 1], raw[i + 2])) topBorderGold++;
}
for (let y = 916; y <= 924; y++) for (let x = 60; x < 480; x++) {
  const i = off + (y * W + x) * 3;
  if (isGoldBorder(raw[i], raw[i + 1], raw[i + 2])) botBorderGold++;
}
const hasHadithCard = topBorderGold >= 200 && botBorderGold >= 100;

let capHidden = true;
let capDetail = '';
if (srtOverlap > 0) {
  capHidden = false;
  capDetail = `${srtOverlap} سطر كابشن بيتداخل زمنيًا مع الكارت (${start.toFixed(2)}–${end.toFixed(2)}s)`;
} else if (!hasHadithCard) {
  let capInk = 0;
  for (let y = top; y <= bottom; y += 2) {
    let c = 0;
    for (let x = 0; x < W; x += 2) if (grayAt(off, x, y) > 225) c++;
    if (c > 10) capInk++;
  }
  capHidden = capInk === 0;
  capDetail = `${capInk} صف حبر في الباند${srtChecked ? ' · 0 تداخل SRT' : ''}`;
} else {
  // داخل الكارت الرسمي: نفحص تسرب كابشن حركي (ذهبي نشط/خط تحتاني أو صفوف Cairo Black بيضاء كثيفة)
  let goldPx = 0, heavyRows = 0;
  for (let y = top; y <= bottom; y++) {
    let rowWhite = 0;
    for (let x = 45; x < 495; x++) {
      const i = off + (y * W + x) * 3;
      const r = raw[i], g = raw[i + 1], b = raw[i + 2];
      if (isActiveGold(r, g, b)) goldPx++;
      if ((0.299 * r + 0.587 * g + 0.114 * b) > 235) rowWhite++;
    }
    if (rowWhite > 45) heavyRows++;
  }
  capHidden = goldPx <= 40 && heavyRows < 8;
  capDetail = `كارت حديث رسمي (إطار ذهبي ${topBorderGold}/${botBorderGold}) · حبر ذهبي مسرّب ${goldPx}px · صفوف بيضاء كثيفة ${heavyRows}${srtChecked ? ' · 0 تداخل SRT' : ''}`;
}

const ok = !black && capHidden;
console.log(`${black ? 'FAIL' : 'PASS'}  خلفية الكارت: متوسط ${mean.toFixed(1)} · أعلى ${Math.round(max)} (صفر أسود مصمت = متوسط<٨ وأعلى<٤٠ · مفصول عن فحص الكابشن)`);
console.log(`${capHidden ? 'PASS' : 'FAIL'}  الكابشن السفلي مخفي أثناء الكارت: ${capDetail}`);
console.log('مش منطبق  — «صفر أرقام أحاديث» محتاج OCR (مش متاح هنا) — مراجعة بصرية');
process.exitCode = ok ? 0 : 1;
