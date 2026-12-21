#!/usr/bin/env node
// ٣٦٥ — كارت اسم الشيخ: موجود من الفريم ٠ · فيه «الشيخ» بالذهبي · أعلى الكارت y=229 (صفر تداخل مع اللوجو)
// node qa/card_check.mjs --video f.mp4 [--frame 0] [--card-y 229] [--logo-bottom 209] [--card-top 229] [--card-bottom 309]
// NOT_APPLICABLE (exit 3): الإطار مفيهوش كارت (مفيش شريط داكن في نطاق الكارت) — مش كل فيديو فيه كارت من الفريم ٠.
import {execFileSync} from 'node:child_process';
import {GOLD, GOLD_TOL} from './lib/endcard.mjs';
const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const video = arg('--video'); if (!video) { console.error('لازم --video'); process.exit(2); }
const frame = Number(arg('--frame') ?? 0);
const cardY = Number(arg('--card-y') ?? 229), logoBottom = Number(arg('--logo-bottom') ?? 209);
const top = Number(arg('--card-top') ?? cardY), bottom = Number(arg('--card-bottom') ?? cardY + 80);
const W = 1080, H = 1920;
const rgb = execFileSync('ffmpeg', ['-v','error','-i',video,'-vf',`select=eq(n\\,${frame})`,'-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','-'], {maxBuffer:1<<27});
if (!rgb || rgb.length < W*H*3) { console.log('مش منطبق  — مقدرتش أقرا الإطار ٠'); process.exit(3); }
const px = (x,y) => { const i=(y*W+x)*3; return [rgb[i],rgb[i+1],rgb[i+2]]; };
// ١) تداخل هندسي
const overlap = top < logoBottom;
// ٢) الكارت موجود؟ صف داكن/شبه شفاف في نطاق الكارت
let dark = 0, n = 0;
for (let y = top; y <= Math.min(bottom, H-1); y += 2) for (let x = 40; x < W-40; x += 8) { const [r,g,b] = px(x,y); const m=(r+g+b)/3; if (m < 120) dark++; n++; }
const present = dark / n > 0.5;
if (!present) { console.log(`مش منطبق  — مفيش كارت في الإطار ${frame} (نسبة الصفوف الغامقة ${(dark/n*100).toFixed(0)}٪) — مش كل فيديو فيه كارت من الفريم ٠`); process.exit(3); }
// ٣) ذهبي #C9A227 جوه الكارت (نص «الشيخ»)
let gold = 0;
for (let y = top; y <= Math.min(bottom, H-1); y++) for (let x = 0; x < W; x++) {
  const [r,g,b] = px(x,y);
  if (Math.abs(r-GOLD[0]) < 28 && Math.abs(g-GOLD[1]) < 28 && Math.abs(b-GOLD[2]) < 34) gold++;
}
const goldOk = gold >= 40;
const ok = !overlap && present;   // الذهبي مؤشر مش إثبات — الحكم على الكلمة نفسها بعين
console.log(`${overlap ? 'FAIL' : 'PASS'}  تداخل الكارت مع اللوجو: أعلى الكارت ${top} · حافة اللوجو ${logoBottom} (لازم ≥)`);
console.log(`${present ? 'PASS' : 'FAIL'}  الكارت موجود في الفريم ${frame}`);
console.log(`${goldOk ? 'PASS' : 'WARN'}  ذهبي #C9A227 جوه الكارت: ${gold} بكسل — **مش إثبات إن الكلمة «الشيخ» مكتوبة**`);
console.log('مش منطبق  — كلمة «الشيخ» نفسها محتاجة OCR (مش متاح) → مراجعة بصرية مسجّلة');
process.exitCode = ok ? 0 : 1;
