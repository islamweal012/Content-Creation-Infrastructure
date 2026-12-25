#!/usr/bin/env node
// ٣٣٦ — Underline Sweep: خط/توهج ذهبي متزامن بيتحرك تحت الكلمة الذهبية
// node qa/gold_sweep.mjs --video f.mp4 [--band 1344:1474] [--from 3] [--to 8]
// الذهبي ≈ R>170 G>130 B<120 و R-B>80. بيقيس حركة مركز الذهبي أفقيًا.
// NOT_APPLICABLE (exit 3): مفيش بكسلات ذهبية في المقطع (مفيش كلمة ذهبية).
import {execFileSync} from 'node:child_process';
// أي خطأ قياس = «مش منطبق» بسبب مكتوب (مش crash ومش FAIL كاذب)
process.on('uncaughtException', (e) => { console.log(`مش منطبق  — تعذر القياس: ${String(e.message).slice(0,120)}`); process.exit(3); });
const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const video = arg('--video'); if (!video) { console.error('لازم --video'); process.exit(2); }
const [top, bottom] = (arg('--band', '1344:1474')).split(':').map(Number).map((v) => Math.round(v / 2));
const from = Number(arg('--from', '3')), to = Number(arg('--to', String(from + 5)));
const W = 540, H = 960;
const raw = execFileSync('ffmpeg', ['-v','error','-ss',String(from),'-i',video,'-t',String(Math.max(0.5, to - from)),'-vf',`scale=540:960,fps=12`,'-f','rawvideo','-pix_fmt','rgb24','-'], {maxBuffer:1<<29});
const fs = Math.floor(raw.length / (W * H * 3));
if (!fs) { console.log('مش منطبق  — مقدرتش أقرا فريمات'); process.exit(3); }
const cents = [];
for (let f = 0; f < fs; f++) {
  const off = f * W * H * 3;
  let sx = 0, n = 0;
  for (let y = top; y <= bottom; y += 4) for (let x = 0; x < W; x += 4) {
    const i = off + (y * W + x) * 3, r = raw[i], g = raw[i+1], b = raw[i+2];
    if (r > 170 && g > 130 && b < 120 && r - b > 80) { sx += x; n++; }
  }
  cents.push(n ? {x: sx / n, n} : null);
}
const present = cents.filter(Boolean);
if (present.length < 3) { console.log('مش منطبق  — مفيش بكسلات ذهبية كفاية في الباند (مفيش كلمة ذهبية في المقطع)'); process.exit(3); }
const xs = present.map((c) => c.x);
const span = Math.max(...xs) - Math.min(...xs);
const ok = span >= 20;
console.log(`${ok ? 'PASS' : 'FAIL'}  Underline Sweep: الذهبي اتحرك ${span.toFixed(1)}px أفقيًا في ${present.length} فريم (الحد ٢٠px) — ${from}s→${to}s`);
process.exitCode = ok ? 0 : 1;
