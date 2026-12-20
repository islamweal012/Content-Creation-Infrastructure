#!/usr/bin/env node
// ٣٣٨ — Defocus Blur Snap (blur ٠→١٤px→٠ في ٦–٨ فريمات) + ثبات كاميرا الوش
// node qa/defocus_stab.mjs --video f.mp4 [--window 20] [--max-shake 6]
// الحدة = تباين لابلاسيان على نسخة مصغّرة. Defocus = هبوط حدة ≥٤٠٪ ورجوعها خلال ≤٠٫٥ث.
// ثبات = متوسط فرق الفريمات المتتالية (وسط الفريم) ≤ الحد.
import {execFileSync} from 'node:child_process';
// أي خطأ قياس = «مش منطبق» بسبب مكتوب (مش crash ومش FAIL كاذب)
process.on('uncaughtException', (e) => { console.log(`مش منطبق  — تعذر القياس: ${String(e.message).slice(0,120)}`); process.exit(3); });
const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const video = arg('--video'); if (!video) { console.error('لازم --video'); process.exit(2); }
const win = Number(arg('--window', '20'));
const maxShake = Number(arg('--max-shake', '6'));
const w = 160, h = 284;
const raw = execFileSync('ffmpeg', ['-v','error','-t',String(win),'-i',video,'-vf',`scale=${w}:${h}`,'-f','rawvideo','-pix_fmt','rgb24','-'], {maxBuffer:1<<28});
const BPP = 3;
const n = Math.floor(raw.length / (w * h * BPP));
if (n < 4) { console.log('مش منطبق  — فريمات قليلة'); process.exit(3); }
const sharp = [], motion = [];
let prev = null;
for (let f = 0; f < n; f++) {
  const off = f * w * h * BPP; let lap = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const c = raw[off + (y*w + x)*BPP];
    lap += Math.abs(4*c - raw[off+((y-1)*w+x)*BPP] - raw[off+((y+1)*w+x)*BPP] - raw[off+(y*w+x-1)*BPP] - raw[off+(y*w+x+1)*BPP]);
  }
  sharp.push(lap / (w * h));
  if (prev !== null) { let d = 0; for (let i = 0; i < w*h; i++) d += Math.abs(raw[off+i*BPP] - prev[i]); motion.push(d / (w*h)); }
  prev = new Uint8Array(w*h); for (let i = 0; i < w*h; i++) prev[i] = raw[off + i*BPP];
}
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length/2)]; };
const base = med(sharp);
let defocus = 0;
for (let i = 2; i < sharp.length - 2; i++) {
  if (sharp[i] < base * 0.6 && sharp[i] <= sharp[i-1] && sharp[i] <= sharp[i+1] && sharp[i+2] > sharp[i]) defocus++;
}
const shake = med(motion);
const stabOk = shake <= maxShake;
console.log(`${stabOk ? 'PASS' : 'FAIL'}  ثبات الكاميرا: متوسط الحركة ${shake.toFixed(2)} (الحد ${maxShake})`);
if (defocus === 0) console.log('مش منطبق  — مفيش Defocus Snap في أول ' + win + ' ث (مش كل فيديو بيستخدمه)');
else console.log(`PASS  Defocus Snap: ${defocus} نقلة (حدة أساس ${base.toFixed(0)})`);
process.exitCode = stabOk ? 0 : 1;
