#!/usr/bin/env node
// بوابة كارت النهاية — خلفية #272727 · اللوجو ممنوع على الكارت (قرار ٢٢٠/٢٣٨) · سطر الوعد موجود ومقروء
// الاستخدام: node qa/endcard_check.mjs --video f.mp4 --start 7.0 [--logo-rect 460,59,160,150]
import {execFileSync} from 'node:child_process';

const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const video = arg('--video'), start = Number(arg('--start', '7.0'));
if (!video) { console.error('لازم --video'); process.exit(2); }
const W = 1080, H = 1920;
const grab = (t) => execFileSync('ffmpeg', ['-v','error','-ss',String(t),'-i',video,'-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','-'], {maxBuffer: 1<<27});
const px = (buf, x, y) => { const i = (y*W+x)*3; return [buf[i], buf[i+1], buf[i+2]]; };
const avg = (buf, x0, y0, x1, y1) => {
  let r=0,g=0,b=0,n=0;
  for (let y=y0;y<y1;y+=3) for (let x=x0;x<x1;x+=3){const [R,G,B]=px(buf,x,y);r+=R;g+=G;b+=B;n++;}
  return [r/n, g/n, b/n];
};

const t = start + 0.6;
const buf = grab(t);

// أ) الخلفية #272727 في ركنين فاضيين
const corners = [avg(buf, 40, 260, 160, 340), avg(buf, W-160, 1580, W-40, 1660)];
const bgOk = corners.every(([r,g,b]) => Math.abs(r-39)<=8 && Math.abs(g-39)<=8 && Math.abs(b-39)<=8);

// ب) اللوجو ممنوع على الكارت — منطقة اللوجو المعتادة (x 460–620 · y 59–209)
const logoRect = (arg('--logo-rect','460,59,160,150')).split(',').map(Number);
const logoArea = avg(buf, logoRect[0], logoRect[1], logoRect[0]+logoRect[2], logoRect[1]+logoRect[3]);
const logoAbsent = Math.abs(logoArea[0]-39)<=10 && Math.abs(logoArea[1]-39)<=10 && Math.abs(logoArea[2]-39)<=10;

// ج) سطر الوعد: باند 1290–1390 — لازم يكون فيه حبر كفاية وتباين
const band = (arg('--promise-band','1070,1145')).split(',').map(Number);
let ink=0, min=255, max=0;
for (let y=band[0];y<band[1];y++) for (let x=120;x<W-120;x++){const [R,G,B]=px(buf,x,y);const l=(R+G+B)/3; if(l>200) ink++; if(l<min)min=l; if(l>max)max=l;}
const promiseOk = ink > 800 && (max-min) > 90;

const rows = [
  ['أ) خلفية الكارت #272727', bgOk, `الركنين: ${corners.map(c=>`(${c.map(v=>v.toFixed(0)).join(',')})`).join(' · ')}`],
  ['ب) مفيش لوجو على الكارت (٢٢٠/٢٣٨)', logoAbsent, `متوسط منطقة اللوجو (${logoArea.map(v=>v.toFixed(0)).join(',')})`],
  ['ج) سطر الوعد موجود ومقروء', promiseOk, `حبر ${ink}px · تباين ${(max-min).toFixed(0)}`],
];
let fail=0;
for (const [n,ok,d] of rows){ if(!ok) fail++; console.log(`${ok?'PASS':'FAIL'}  ${n}  —  ${d}`); }
console.log(fail===0?'\nكارت النهاية عدّى ✓':`\nكارت النهاية مرفوض — ${fail} شرط`);
process.exitCode = fail===0?0:1;
