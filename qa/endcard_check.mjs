#!/usr/bin/env node
// بوابة كارت النهاية — خلفية #272727 · اللوجو ممنوع على الكارت (قرار ٢٢٠/٢٣٨) · سطر الوعد موجود ومقروء
// الاستخدام: node qa/endcard_check.mjs --video f.mp4 [--start 7.0] [--logo-rect 460,59,160,150]
// ٢١ ديسمبر ٢٠٢٦ (اسلام): باند سطر الوعد مش رقم مكتوب في الكود — بييجي من ملف إعداد الكارت،
// ولو مفيش، البوابة بتلاقي الزرار الأول وبعدين أقرب باند نص فوقه. الأمر الافتراضي لازم يعدّي.
import {arg, CLASSES, cardStart, loadConfig, rect as toRect, pair as toPair, grabFrame,
  findClassTime, classBBox, findInkBandAbove, GOLD, GOLD_TOL, goldLineColor, nearTarget} from './lib/endcard.mjs';

// --selftest: بند انحدار إلزامي — الفاحص لازم يرفض الكارت القديم بالخط الفاتح
// لو عدّى عليه، الفحص مش شغال (أمر main ٢١ ديسمبر ٢٠٢٦).
if (arg('--selftest') !== null) {
  const W = 1080, H = 1920;
  const mk = (lineRGB) => {
    const b = new Uint8Array(W * H * 3).fill(39); // خلفية #272727
    for (let y = 700; y < 706; y++) for (let x = 300; x < 780; x++) {
      const i = (y * W + x) * 3; b[i] = lineRGB[0]; b[i + 1] = lineRGB[1]; b[i + 2] = lineRGB[2];
    }
    return b;
  };
  const cases = [
    ['خط #C9A227 (الصح)', [201, 162, 39], true],
    ['خط #C9A227 +٣ سماحية', [204, 165, 45], true],
    ['خط #E8C15A (v11 القديم)', [232, 193, 90], false],
    ['خط #FFD700 (ذهبي فاتح)', [255, 215, 0], false],
  ];
  let bad = 0;
  for (const [name, rgb, want] of cases) {
    const r = goldLineColor(mk(rgb), W, H, {band: [600, 690]});
    const got = !!r && nearTarget(r.color, GOLD, GOLD_TOL);
    const ok = got === want;
    if (!ok) bad++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  selftest ${name} — ${r ? `[${r.color.join(',')}]` : 'مالقاش خط'} → ${got ? 'مطابق' : 'مرفوض'}`);
  }
  console.log(bad === 0 ? '\nselftest عدّى ✓ — الفاحص بيرفض الكارت القديم' : `\nselftest فشل — ${bad} حالة (الفحص مش شغال)`);
  process.exit(bad === 0 ? 0 : 1);
}

const video = arg('--video');
if (!video) { console.error('لازم --video'); process.exit(2); }
const {config, src: cfgSrc} = loadConfig(video, arg('--endcard-config'));
const platform = (arg('--platform') || config.platform || 'youtube').toLowerCase();
const cls = CLASSES[platform] || CLASSES.youtube;

const cs = cardStart(video, arg('--auto') !== null ? null : arg('--start'), config, cls);
const t = cs.t + 0.6;
const {W, H, buf} = grabFrame(video, t);
if (!buf || !buf.length || !H) { console.error('الفريم فاضي — المدخل مش فيديو، أو التوقيت بره المدة. مش هحكم على أرقام ناقصة.'); process.exit(2); }
const px = (b, x, y) => { const i = (y*W+x)*3; return [b[i], b[i+1], b[i+2]]; };
const avg = (b, x0, y0, x1, y1) => {
  let r=0,g=0,bl=0,n=0;
  for (let y=y0;y<y1;y+=3) for (let x=x0;x<x1;x+=3){const [R,G,B]=px(b,x,y);r+=R;g+=G;bl+=B;n++;}
  return [r/n, g/n, bl/n];
};

// أ) الخلفية #272727 في ركنين فاضيين
const corners = [avg(buf, 40, 260, 160, 340), avg(buf, W-160, 1580, W-40, 1660)];
const bgOk = corners.every(([r,g,b]) => Math.abs(r-39)<=8 && Math.abs(g-39)<=8 && Math.abs(b-39)<=8);

// ب) اللوجو ممنوع على الكارت — منطقة اللوجو المعتادة (x 460–620 · y 59–209)
const logoRect = toRect(arg('--logo-rect')) || toRect(config.logo_rect) || [460, 59, 160, 150];
const logoArea = avg(buf, logoRect[0], logoRect[1], logoRect[0]+logoRect[2], logoRect[1]+logoRect[3]);
const logoAbsent = Math.abs(logoArea[0]-39)<=10 && Math.abs(logoArea[1]-39)<=10 && Math.abs(logoArea[2]-39)<=10;

// ج) سطر الوعد: --promise-band ← config.promise_band ← أقرب باند نص فوق زرار المنصة
let band = toPair(arg('--promise-band'));
let bandSrc = '--promise-band';
if (!band) { const c = toPair(config.promise_band); if (c) { band = c; bandSrc = `endcard config (${cfgSrc})`; } }
if (!band) {
  let btn = toRect(config.button_rect);
  if (!btn) {
    const hit = findClassTime(video, cs.t, cls);
    const bb = hit ? classBBox(video, hit.t, cls) : null;
    if (bb) btn = [bb.x, bb.y, bb.w, bb.h];
  }
  if (btn) {
    const found = findInkBandAbove(buf, W, btn[1]);
    if (found) { band = found.band; bandSrc = `ديتكت (أقرب باند نص فوق الزرار y=${btn[1]})`; }
  }
}
let promiseOk, bandDetail;
if (!band) {
  promiseOk = false;
  bandDetail = 'مالقاش سطر الوعد — مرّر --promise-band أو حط promise_band في endcard.json';
} else {
  let ink=0, min=255, max=0;
  for (let y=band[0];y<band[1];y++) for (let x=120;x<W-120;x++){const [R,G,B]=px(buf,x,y);const l=(R+G+B)/3; if(l>200) ink++; if(l<min)min=l; if(l>max)max=l;}
  promiseOk = ink > 800 && (max-min) > 90;
  bandDetail = `باند ${band[0]}–${band[1]} · حبر ${ink}px · تباين ${(max-min).toFixed(0)} · ${bandSrc}`;
}

// د) الخط الذهبي تحت اسم القناة = #C9A227 ±١٠ (قرار ٣٧٤ · أمر main ٢١ ديسمبر ٢٠٢٦)
// الموقع (y 600–690) هو اللي يحدد الخط الصح لو في أكتر من خط رفيع — مش العرض.
const goldBand = (toPair(arg('--gold-band')) || toPair(config.gold_band) || [600, 690]);
const goldBgHex = arg('--gold-bg');
const hexToRgb = (h) => { const s = String(h).replace('#',''); return [0,2,4].map((i) => parseInt(s.slice(i,i+2), 16)); };
const goldBg = goldBgHex ? hexToRgb(goldBgHex) : null;
const gold = goldLineColor(buf, W, H, {band: goldBand, bg: goldBg});
const goldColorOk = !!gold && nearTarget(gold.color, GOLD, GOLD_TOL);
const goldContrastOk = !!gold && gold.contrast !== null && gold.contrast >= 3;
const goldOk = goldColorOk && goldContrastOk;
const goldDetail = gold
  ? `[${gold.color.join(',')}] y=${gold.y}–${gold.y1} · ${gold.width}px عرض · ${gold.rows}px سُمك · تباين ${gold.contrast ? gold.contrast.toFixed(2) : '—'}:1 (الحد ٣:١) · خطوط رفيعة ${gold.thin_groups}${gold.in_band ? ' (اتحدد بالموقع ' + goldBand.join('–') + ')' : ''} · الهدف [${GOLD.join(',')}] ±${GOLD_TOL}`
  : 'مالقاش خط ذهبي رفيع تحت اسم القناة';

const rows = [
  ['أ) خلفية الكارت #272727', bgOk, `الركنين: ${corners.map(c=>`(${c.map(v=>v.toFixed(0)).join(',')})`).join(' · ')}`],
  ['ب) مفيش لوجو على الكارت (٢٢٠/٢٣٨)', logoAbsent, `متوسط منطقة اللوجو (${logoArea.map(v=>v.toFixed(0)).join(',')})`],
  ['ج) سطر الوعد موجود ومقروء', promiseOk, bandDetail],
  ['د) الخط الذهبي #C9A227 ±١٠ وتباينه ≥ ٣:١ (قرار ٣٧٤)', goldOk, goldDetail],
];
let fail=0;
for (const [n,ok,d] of rows){ if(!ok) fail++; console.log(`${ok?'PASS':'FAIL'}  ${n}  —  ${d}`); }
console.log(fail===0?'\nكارت النهاية عدّى ✓':`\nكارت النهاية مرفوض — ${fail} شرط`);
process.exitCode = fail===0?0:1;
