#!/usr/bin/env node
// ٣٦٣ — نوع الباند: تدرّج بـfeather ولا حافة حادة (بلوك مصمت)
// node qa/band_edge.mjs --video f.mp4 --frame 100 [--band-top 1248] [--min-feather 20]
// بيقيس عرض منطقة الانتقال (صفوف بتتدرج من الخلفية لباند الكابشن) فوق حافة الباند.
import {execFileSync} from 'node:child_process';
const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const video = arg('--video'); if (!video) { console.error('لازم --video'); process.exit(2); }
const frame = Number(arg('--frame') ?? 100);
const bandTop = Number(arg('--band-top') ?? 1248);
const minFeather = Number(arg('--min-feather') ?? 20);
const W = 1080, H = 1920;
const raw = execFileSync('ffmpeg', ['-v','error','-i',video,'-vf',`select=eq(n\\,${frame})`,'-frames:v','1','-f','rawvideo','-pix_fmt','gray','-'], {maxBuffer:1<<27});
if (!raw || raw.length < (bandTop+5)*W) { console.log('مش منطبق  — مقدرتش أقرا الإطار'); process.exit(3); }
// متوسط سطوع كل صف حوالين حافة الباند
const rows = [];
for (let y = Math.max(0, bandTop-80); y < Math.min(H, bandTop+80); y++) {
  let s = 0; for (let x = 0; x < W; x += 4) s += raw[y*W+x];
  rows.push({ y, mean: s / (W/4) });
}
const inside = rows.filter(r => r.y >= bandTop && r.y < bandTop+20).map(r=>r.mean);
const base = inside.length ? inside.reduce((a,b)=>a+b,0)/inside.length : 0;
// عرض التدرّج: صفوف فوق الحافة سطوعها بين الأساس والخلفية (فرق > ٢)
let feather = 0;
for (const r of rows.filter(r => r.y < bandTop)) if (Math.abs(r.mean - base) > 2 && Math.abs(r.mean - base) < 40) feather++;
const ok = feather >= minFeather;
console.log(`${ok ? 'PASS' : 'FAIL'}  نوع الباند: عرض التدرّج ${feather} صف (الحد ${minFeather}) · سطوع داخل الباند ${base.toFixed(1)} — ${ok ? 'تدرّج' : 'حافة حادة/بلوك مصمت'}`);
process.exitCode = ok ? 0 : 1;
