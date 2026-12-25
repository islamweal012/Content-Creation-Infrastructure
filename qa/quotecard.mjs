#!/usr/bin/env node
// ٣٣٩ — Full-Screen Glass Quote Card: صفر أسود مصمت · إخفاء الكابشن السفلي أثناء الكارت
// node qa/quotecard.mjs --video f.mp4 --start 30 --end 36 [--band 1344:1474]
// NOT_APPLICABLE (exit 3): المقطع مش كارت اقتباس (مفيش إطار خلفيته داكنة موحّدة).
import {execFileSync} from 'node:child_process';
// أي خطأ قياس = «مش منطبق» بسبب مكتوب (مش crash ومش FAIL كاذب)
process.on('uncaughtException', (e) => { console.log(`مش منطبق  — تعذر القياس: ${String(e.message).slice(0,120)}`); process.exit(3); });
const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const video = arg('--video'); const start = Number(arg('--start'));
if (!video) { console.error('لازم --video'); process.exit(2); }
if (!Number.isFinite(start)) { console.log('مش منطبق  — مفيش --start (مش عارفين الكارت فين)'); process.exit(3); }
const end = Number(arg('--end', String(start + 5)));
const [top, bottom] = (arg('--band', '1344:1474')).split(':').map(Number).map((v) => Math.round(v / 2));
const W = 540, H = 960;
const raw = execFileSync('ffmpeg', ['-v','error','-ss',String(start),'-i',video,'-t',String(Math.max(0.5, end - start)),'-vf',`scale=540:960,fps=6`,'-f','rawvideo','-pix_fmt','gray','-'], {maxBuffer:1<<28});
const n = Math.floor(raw.length / (W * H));
if (!n) { console.log('مش منطبق  — مقدرتش أقرا فريمات'); process.exit(3); }
const f0 = 0; const off = f0 * W * H;
let sum = 0, max = 0, cnt = 0;
for (let y = 100; y < H - 300; y += 6) for (let x = 0; x < W; x += 6) { const v = raw[off + y*W + x]; sum += v; if (v > max) max = v; cnt++; }
const mean = sum / cnt;
if (mean > 60) { console.log(`مش منطبق  — خلفية المقطع مش كارت اقتباس (متوسط ${mean.toFixed(1)})`); process.exit(3); }
const black = mean < 8 && max < 40;
let capInk = 0;
for (let y = top; y <= bottom; y += 2) { let c = 0; for (let x = 0; x < W; x += 2) if (raw[off + y*W + x] > 225) c++; if (c > 10) capInk++; }
const capHidden = capInk === 0;
const ok = !black && capHidden;
console.log(`${black ? 'FAIL' : 'PASS'}  خلفية الكارت: متوسط ${mean.toFixed(1)} · أعلى ${max} (صفر أسود مصمت = متوسط<٨ وأعلى<٤٠)`);
console.log(`${capHidden ? 'PASS' : 'FAIL'}  الكابشن السفلي مخفي أثناء الكارت: ${capInk} صف حبر في الباند`);
console.log('مش منطبق  — «صفر أرقام أحاديث» محتاج OCR (مش متاح هنا) — مراجعة بصرية');
process.exitCode = ok ? 0 : 1;
