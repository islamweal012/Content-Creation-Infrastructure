#!/usr/bin/env node
// بوابة بداية الصوت — القص عند نهاية الصمت لازم ما ياكلش أول فونيم
// node qa/onset_check.mjs --video f.mp4 --source clip.mp4 --cut 1.885 [--window 0.2]
import {execFileSync} from 'node:child_process';
const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const video = arg('--video'), source = arg('--source'), cut = Number(arg('--cut'));
const win = Number(arg('--window', '0.2'));
if (!video || !source || Number.isNaN(cut)) { console.error('لازم --video --source --cut'); process.exit(2); }
const SR = 16000;
const dec = (f, ss, t) => {
  const a = ['-v','error']; if (ss !== null) a.push('-ss', String(ss));
  a.push('-i', f, '-t', String(t), '-ac', '1', '-ar', String(SR), '-f', 's16le', '-');
  const b = execFileSync('ffmpeg', a, {maxBuffer: 1<<28});
  return new Float64Array(new Int16Array(b.buffer, b.byteOffset, Math.floor(b.length/2)));
};
// أ) الـ٢٠٠ms اللي قبل القص في الماستر لازم تكون صمت
const pre = dec(source, Math.max(0, cut - win), win);
const preRms = Math.sqrt(pre.reduce((s,v)=>s+v*v,0)/pre.length);
const preDb = 20*Math.log10(Math.max(preRms,1)/32768);
// ب) أول ٢٠٠ms في المخرج لازم تطابق الماستر من نقطة القص
const out = dec(video, 0, win);
const src = dec(source, cut, win);
const n = Math.min(out.length, src.length);
let dot=0, na=0, nb=0;
for (let i=0;i<n;i++){ dot+=out[i]*src[i]; na+=out[i]*out[i]; nb+=src[i]*src[i]; }
const corr = dot/Math.sqrt((na||1)*(nb||1));
const a = preDb <= -38 && Math.abs(corr-1) < 0.05;
console.log(`${preDb <= -38 ? 'PASS' : 'FAIL'}  أ) الـ${Math.round(win*1000)}ms قبل القص صمت: ${preDb.toFixed(1)} dBFS (الحد −٣٨)`);
console.log(`${Math.abs(corr-1) < 0.05 ? 'PASS' : 'FAIL'}  ب) تطابق أول ${Math.round(win*1000)}ms مع الماستر: ارتباط ${corr.toFixed(4)} (الحد ٠٫٩٥)`);
process.exitCode = a ? 0 : 1;
