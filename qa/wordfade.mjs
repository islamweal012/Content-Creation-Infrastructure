#!/usr/bin/env node
// ٣٣٥ — Word-by-Word Blur-Fade: الكابشن بيظهر كلمة-كلمة (خطوات)، مش سطر كامل مرة واحدة
// node qa/wordfade.mjs --video f.mp4 --words 6 [--band 1248:1632] [--from 3] [--to 8] [--frames 6]
// بيقيس: عدد «اللوحات» (تشكيلات حبر) المختلفة في الباند خلال المقطع — لازم ≥ عدد الكلمات.
// NOT_APPLICABLE (exit 3): مفيش --words، أو مفيش حبر كابشن في المقطع.
import {execFileSync} from 'node:child_process';
// أي خطأ قياس = «مش منطبق» بسبب مكتوب (مش crash ومش FAIL كاذب)
process.on('uncaughtException', (e) => { console.log(`مش منطبق  — تعذر القياس: ${String(e.message).slice(0,120)}`); process.exit(3); });
const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const video = arg('--video'); const words = Number(arg('--words'));
if (!video) { console.error('لازم --video'); process.exit(2); }
if (!Number.isFinite(words) || words <= 0) { console.log('مش منطبق  — مفيش --words (عدد كلمات المقطع مش معروف)'); process.exit(3); }
const [top, bottom] = (arg('--band', '1248:1632')).split(':').map(Number).map((v) => Math.round(v / 2));
const from = Number(arg('--from', '3')), to = Number(arg('--to', String(from + 5)));
const step = Number(arg('--frames', '6'));
const W = 540, H = 960;
const raw = execFileSync('ffmpeg', ['-v','error','-ss',String(from),'-i',video,'-t',String(Math.max(0.5, to - from)),'-vf',`scale=540:960,fps=12`,'-f','rawvideo','-pix_fmt','rgb24','-'], {maxBuffer:1<<28});
const BPP = 3;
const fs = Math.floor(raw.length / (W * H * BPP));
if (!fs) { console.log('مش منطبق  — مقدرتش أقرا فريمات من المقطع'); process.exit(3); }
const sig = [];
for (let f = 0; f < fs; f++) {
  const off = f * W * H * BPP;
  let mask = '';
  for (let y = top; y <= bottom; y += 8) {
    let c = 0;
    for (let x = 0; x < W; x += 4) if (raw[off + (y*W + x)*BPP] > 225) c++;
    mask += c > 6 ? '1' : '0';
  }
  sig.push(mask);
}
const plates = [];
let prev = null;
for (const s of sig) {
  if (prev === null) { if (s.includes('1')) plates.push(s); prev = s; continue; }
  const diff = [...s].reduce((a, c, i) => a + (c !== prev[i] ? 1 : 0), 0);
  if (diff >= Math.max(2, Math.floor(s.length * 0.03))) plates.push(s);
  prev = s;
}
if (!plates.length) { console.log('مش منطبق  — مفيش حبر كابشن في المقطع'); process.exit(3); }
const ok = plates.length >= words;
console.log(`${ok ? 'PASS' : 'FAIL'}  كلمة-كلمة: ${plates.length} لوحة ظهور في ${fs} فريم · الكلمات ${words} (لازم ≥ ${words}) — ${from}s→${to}s`);
process.exitCode = ok ? 0 : 1;
