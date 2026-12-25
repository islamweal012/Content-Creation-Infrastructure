#!/usr/bin/env node
// بوابة كارت النهاية — خلفية #272727 · اللوجو ممنوع على الكارت (قرار ٢٢٠/٢٣٨) · سطر الوعد موجود ومقروء
// الاستخدام: node qa/endcard_check.mjs --video f.mp4 [--start 7.0] [--logo-rect 460,59,160,150]
// ٢١ ديسمبر ٢٠٢٦ (اسلام): باند سطر الوعد مش رقم مكتوب في الكود — بييجي من ملف إعداد الكارت،
// ولو مفيش، البوابة بتلاقي الزرار الأول وبعدين أقرب باند نص فوقه. الأمر الافتراضي لازم يعدّي.
import fs from 'node:fs';
import {arg, CLASSES, cardStart, duration, loadConfig, rect as toRect, pair as toPair, grabFrame,
  findClassTime, classBBox, findInkBandAbove, GOLD, GOLD_TOL, goldLineColor, nearTarget} from './lib/endcard.mjs';

// --selftest: بند انحدار إلزامي — الفاحص لازم يرفض الكارت القديم بالخط الفاتح
// لو عدّى عليه، الفحص مش شغال (أمر main ٢١ ديسمبر ٢٠٢٦).
if (arg('--selftest') !== null) {
  const W = 1080, H = 1920;
  const mk = (lineRGB) => {
    const b = new Uint8Array(W * H * 3).fill(39); // خلفية #272727
    for (let y = 630; y < 636; y++) for (let x = 300; x < 780; x++) {   // جوه باند القالب ٦٠٠–٦٩٠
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
    const r = goldLineColor(mk(rgb), W, H, {band: [600, 690]});   // باند اختبار صناعي، مش باند القالب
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

// قاعدة ٣ (أمر main ٢١ ديسمبر ٢٠٢٦): القالب لازم يتسجل بكل بانداته الخمسة من قياس فريم حقيقي.
// القالب الناقص = FAIL في الإعداد، مش في الفيديو.
{
  const need = ['gold_band', 'share_button_band', 'promise_band', 'platform_button_band', 'button_rect'];
  const missing = need.filter((k) => !config[k]);
  if (missing.length) {
    console.error(`FAIL  القالب «${config._template || '؟'}» ناقص: ${missing.join(' · ')} — لازم يتقاس من فريم حقيقي قبل أي فحص`);
    process.exit(2);
  }
}

const cs = cardStart(video, arg('--auto') !== null ? null : arg('--start'), config, cls);
// GAP-01 (تقرير التشخيص ٢٥ ديسمبر ٢٠٢٦): مدة الكارت نفسه ما كانتش بتتقاس في أي بوابة —
// المواصفة ٤ ث ±٠٫٢ بعد آخر كلمة (قرار ٢٢٠ · Library/endcard-spec.md) وendcard.json.card_from_end.
const EXPECT_CARD = Number(arg('--card-dur-expected') ?? config.card_from_end ?? 4.0);
const CARD_TOL = Number(arg('--card-dur-tol') ?? 0.2);
const cardLen = duration(video) - cs.t;
const cardDurOk = Math.abs(cardLen - EXPECT_CARD) <= CARD_TOL;
// البند بيطبع الرقم دايمًا (حتى لو عدّى). FAIL لما الماستر تاريخ بنائه بعد تاريخ نفاذ البند،
// وأي ماستر أقدم = WARN + استثناء بتاريخه — عشان ما نكسرش تسليم حلقة قديمة اتبنت على المواصفة القديمة.
// تاريخ النفاذ = تاريخ الدمج على main (أمر main ٢٥ ديسمبر ٢٠٢٦) — بيتحدّث ساعة الدمج.
const CARD_DUR_ENFORCE_FROM = String(arg('--card-dur-enforce-from') ?? '2026-12-26');
const BUILT_AT = String(arg('--built-at') ?? fs.statSync(video).mtime.toISOString()).slice(0, 10);
const cardDurEnforced = BUILT_AT >= CARD_DUR_ENFORCE_FROM;
const cardDurStatus = cardDurOk ? true : (cardDurEnforced ? false : 'warn');
const t = cs.t + 0.6;
const {W, H, buf} = grabFrame(video, t);
if (!buf || !buf.length || !H) { console.error('الفريم فاضي — المدخل مش فيديو، أو التوقيت بره المدة. مش هحكم على أرقام ناقصة.'); process.exit(2); }
const px = (b, x, y) => { const i = (y*W+x)*3; return [b[i], b[i+1], b[i+2]]; };
const avg = (b, x0, y0, x1, y1) => {
  let r=0,g=0,bl=0,n=0;
  for (let y=y0;y<y1;y+=3) for (let x=x0;x<x1;x+=3){const [R,G,B]=px(b,x,y);r+=R;g+=G;bl+=B;n++;}
  return [r/n, g/n, bl/n];
};

// أ) خلفية الكارت — الفحص بيقيس النية مش الـhex (بند ١٤: «#272727 **أو** خلفية محايدة مغبشة بتعتيم ٣٦٪»)
// السبب: الكارت على شروق مغبش دافي (54,46,25) معتمد من اسلام من v9 — مقارنة الـhex كانت FAIL كدب.
const stats = (b, x0, y0, x1, y1) => {
  let r=0,g=0,bl=0,n=0, sumsq=0;
  const lums = [];
  for (let y=y0;y<y1;y++) for (let x=x0;x<x1;x++){
    const [R,G,B]=px(b,x,y); r+=R; g+=G; bl+=B; n++;
    const L = 0.2126*R + 0.7152*G + 0.0722*B; lums.push(L);
  }
  const mean = lums.reduce((a,v)=>a+v,0)/lums.length;
  const sd = Math.sqrt(lums.reduce((a,v)=>a+(v-mean)**2,0)/lums.length);
  return {rgb:[r/n,g/n,bl/n], lum: mean, sd};
};
// منطقة الخلفية مشتقة من إعداد الكارت + متحقق منها على الفريم نفسه (إذن اسلام ٢٢ ديسمبر)
// الباند لازم يبقى فاضي فعلًا: أول باند مرشّح حبره ≤ ١٪ جوه المستطيلين، وإلا SKIP.
const inkRatio = (b, x0, y0, x1, y1) => {
  let ink = 0, n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const [R, G, B] = px(b, x, y);
    if (0.2126 * R + 0.7152 * G + 0.0722 * B > 100) ink++;
    n++;
  }
  return n ? ink / n : 0;
};
const bgRegions = (() => {
  const explicit = toRect(arg('--bg-rect'));
  if (explicit) return { rects: [[explicit[0], explicit[1], explicit[0] + explicit[2], explicit[1] + explicit[3]]], src: 'من --bg-rect (باند خارجي)' };
  const tpl2 = (config.templates && (config.templates[config.default_template] || Object.values(config.templates)[0])) || config;
  if (!tpl2 || !tpl2.gold_band) return { rects: [], src: 'SKIP — مفيش إعداد قالب' };
  const gb = toPair(tpl2.gold_band), sb = toPair(tpl2.share_button_band), pb = toPair(tpl2.promise_band), kb = toPair(tpl2.platform_button_band);
  const cands = [];
  if (gb && sb) cands.push(['بين gold_band وshare_button_band', gb[1] + 8, sb[0] - 8]);
  if (sb && pb) cands.push(['بين share_button_band وpromise_band', sb[1] + 8, pb[0] - 8]);
  if (pb && kb) cands.push(['بين promise_band وplatform_button_band', pb[1] + 8, kb[0] - 8]);
  if (kb) cands.push(['بين platform_button_band وآخر الكارت', kb[1] + 8, H - 20]);
  const tries = [];
  for (const [label, y0, y1] of cands) {
    if (!(y1 - y0 >= 40)) { tries.push(label + ': ' + (y1 - y0) + 'px (<٤٠)'); continue; }
    const left = [40, y0, 160, y1], right = [W - 160, y0, W - 40, y1];
    const il = inkRatio(buf, ...left), ir = inkRatio(buf, ...right);
    if (Math.max(il, ir) <= 0.01) return { rects: [left, right], src: label + ' ' + y0 + '–' + y1 + ' · حبر ' + (il * 100).toFixed(1) + '%/' + (ir * 100).toFixed(1) + '% (متحقق على الفريم)' };
    tries.push(label + ' ' + y0 + '–' + y1 + ': حبر ' + (il * 100).toFixed(1) + '%/' + (ir * 100).toFixed(1) + '% (>١٪)');
  }
  return { rects: [], fail: true, src: 'FAIL — كل الباندات جوه الكارت فيها حبر (تداخل أو تسريب عناصر في الخلفية) — ' + tries.join(' · ') };
})();
const corners = bgRegions.rects.map((r) => stats(buf, r[0], r[1], r[2], r[3]));
// داكنة (إضاءة منخفضة) + مغبشة (تباين محلي منخفض) = النية. مفيش مطابقة لون.
const bgOk = bgRegions.fail ? false : (corners.length ? corners.every((c) => c.lum <= 100 && c.sd <= 10) : true);
const bgDetail = corners.length
  ? corners.map((c) => `(${c.rgb.map(v=>v.toFixed(0)).join(',')}) لوم ${c.lum.toFixed(0)} · تباين محلي ${c.sd.toFixed(1)}`).join(' · ') + ' · ' + bgRegions.src
  : bgRegions.src;

// ب) اللوجو ممنوع على الكارت — منطقة اللوجو المعتادة (x 460–620 · y 59–209)
// قرار ٢٢٠ · ٢٣٨ · ٣٤٠: كارت النهاية **بدون لوجو**. المنطقة هنا **منطقة فحص غياب** مش إعلان لوجو،
// فاسمها في الإعداد logo_absent_rect. الترتيب: --logo-rect ← logo_absent_rect ← logo_rect (اسم قديم للقوالب القديمة).
const logoRect = toRect(arg('--logo-rect')) || toRect(config.logo_absent_rect) || toRect(config.logo_rect);
const logoRectSrc = arg('--logo-rect') ? '--logo-rect'
  : (config.logo_absent_rect ? 'logo_absent_rect' : (config.logo_rect ? 'logo_rect (اسم قديم)' : '—'));
if (!logoRect) { console.error('مفيش logo_absent_rect في إعدادات القالب — مش هخمّن موضع (قرار ٣٧٧)'); process.exit(2); }
// ب) اللوجو ممنوع على الكارت — بندوّر على بكسلات اللوجو نفسها (حواف عالية التباين) مش على اختلاف اللون عن خلفية مفترضة
const logoEdge = (() => {
  const x0 = logoRect[0], y0 = logoRect[1], x1 = logoRect[0]+logoRect[2], y1 = logoRect[1]+logoRect[3];
  let n = 0, strong = 0;
  for (let y=y0;y<y1;y++) for (let x=x0;x<x1-1;x++){
    const a = px(buf,x,y), b2 = px(buf,x+1,y);
    const d = Math.abs(a[0]-b2[0]) + Math.abs(a[1]-b2[1]) + Math.abs(a[2]-b2[2]);
    n++; if (d > 90) strong++;
  }
  return n ? strong / n : 0;
})();
const logoArea = avg(buf, logoRect[0], logoRect[1], logoRect[0]+logoRect[2], logoRect[1]+logoRect[3]);
const logoAbsent = logoEdge < 0.02;   // ٢٪ حواف قوية أو أقل = مفيش شكل/لوجو في المنطقة

// ج) سطر الوعد: --promise-band ← config.promise_band ← أقرب باند نص فوق زرار المنصة
let band = toPair(arg('--promise-band'));
let bandSrc = '--promise-band';
if (!band) { const c = toPair(config.promise_band); if (c) { band = c; bandSrc = `endcard config (${cfgSrc})`; } }
if (!band) {
  // مكان الزرار من الإعدادات — دورة الضغط مش إشارة مكان (أمر main ٢١ ديسمبر ٢٠٢٦)
  const btnBand = toPair(config.platform_button_band);
  if (btnBand) {
    const found = findInkBandAbove(buf, W, btnBand[0]);
    if (found) { band = found.band; bandSrc = `ديتكت فوق زرار المنصة من الإعدادات (${btnBand.join('–')})`; }
  }
}
if (!band) {
  let btn = toRect(config.button_rect);
  if (!btn) {
    const hit = findClassTime(video, cs.t, cls);
    const bb = hit ? classBBox(video, hit.t, cls) : null;
    if (bb) btn = [bb.x, bb.y, bb.w, bb.h];
  }
  if (btn) {
    // الباند المتخمّن لازم يكون **نص** مش زرار ذهبي مليان فوقه — الباند اللي أكتر من نصه ذهبي بيتخطى
    const goldDom = (b0, b1) => {
      let n = 0, g = 0;
      for (let y=b0;y<b1;y++) for (let x=120;x<W-120;x+=2){ const c = px(buf,x,y); n++; if (nearTarget(c, GOLD, 45)) g++; }
      return n ? g/n : 0;
    };
    let limit = btn[1];
    for (let tries = 0; tries < 4 && limit > 40; tries++) {
      const found = findInkBandAbove(buf, W, limit);
      if (!found) break;
      const dom = goldDom(found.band[0], found.band[1]);
      if (dom > 0.5) { limit = found.band[0] - 2; continue; }   // ده الزرار الذهبي — دور فوقه
      band = found.band; bandSrc = `ديتكت (باند نص فوق الزرار y=${limit})`; break;
    }
  }
}
let promiseOk, bandDetail;
if (!band) {
  promiseOk = false;
  bandDetail = 'مالقاش سطر الوعد — مرّر --promise-band أو حط promise_band في endcard.json';
} else {
  let ink=0, min=255, max=0;
  const rowInk = [];
  for (let y=band[0];y<band[1];y++) {
    let ri = 0;
    for (let x=120;x<W-120;x++){const [R,G,B]=px(buf,x,y);const l=(R+G+B)/3; if(l>200){ink++;ri++;} if(l<min)min=l; if(l>max)max=l;}
    rowInk.push(ri);
  }
  // الباند لازم يغطي النص **بالكامل**: صف فاضي فوق وصف فاضي تحت.
  // فحص بيعدّي بتقاطع باند غلط مع الباند الصح = فحص مش شغال (قرار ٢١ ديسمبر ٢٠٢٦).
  const firstInk = rowInk.findIndex((v) => v > 3);
  const lastInk = rowInk.length - 1 - [...rowInk].reverse().findIndex((v) => v > 3);
  const fullyCovered = firstInk > 0 && lastInk < rowInk.length - 1;
  promiseOk = ink > 800 && (max-min) > 90 && fullyCovered;
  if (ink > 800 && !fullyCovered) bandDetail = `الباند ${band[0]}–${band[1]} مش مغطي النص بالكامل (الحبر ${band[0]+firstInk}–${band[0]+lastInk}) — الباند غلط حتى لو لقى حبر`;
  bandDetail = `باند ${band[0]}–${band[1]} · حبر ${ink}px · تباين ${(max-min).toFixed(0)} · ${bandSrc}`;
  if (ink > 800 && !fullyCovered) bandDetail += ` — ❌ الباند مش مغطي النص بالكامل (الحبر ${band[0]+firstInk}–${band[0]+lastInk}): الباند غلط مش النص`;
}

// د) الخط الذهبي تحت اسم القناة = #C9A227 ±١٠ (قرار ٣٧٤ · أمر main ٢١ ديسمبر ٢٠٢٦)
// الموقع (y 600–690) هو اللي يحدد الخط الصح لو في أكتر من خط رفيع — مش العرض.
const goldBand = (toPair(arg('--gold-band')) || toPair(config.gold_band));
if (!goldBand) { console.error('مفيش gold_band في إعدادات القالب — مش هخمّن موضع (قرار ٣٧٧)'); process.exit(2); }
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

// مصدر الإعداد ظاهر دايمًا — عشان لو مش مقروء يبان من أول سطر مش بعد FAIL
console.log(`config: ${cfgSrc || 'مفيش — مفيش إعدادات قالب، والمواضع هتتخمّن'}${config._template ? ` · قالب: ${config._template} (${config._template_src})` : ''}`);

// ب-٢) منطقة الكابشن العلوية فاضية تمامًا أثناء كارت النهاية (قرار ٤١٦) — FAIL مش SKIP
const capTop = (() => {
  const y0 = 40, y1 = Math.min(H - 1, 280);
  let ink = 0, n = 0;
  for (let y = y0; y < y1; y++) for (let x = 40; x < W - 40; x++) {
    const [R, G, B] = px(buf, x, y);
    if (0.2126 * R + 0.7152 * G + 0.0722 * B > 100) ink++;
    n++;
  }
  return { ratio: n ? ink / n : 0, y0, y1 };
})();
const capTopOk = capTop.ratio <= 0.002;
const capTopDetail = 'حبر في ' + capTop.y0 + '–' + capTop.y1 + ' = ' + (capTop.ratio * 100).toFixed(2) + '% (الحد ٠٫٢٪) — الكابشن لازم يكون مخفي أثناء الكارت (قرار ٤١٦)';

const rows = [
  ['أ) خلفية الكارت — داكنة ومغبشة (بند ١٤)', bgOk, bgDetail],
  ['أ-٢) منطقة الكابشن العلوية فاضية أثناء الكارت (قرار ٤١٦)', capTopOk, capTopDetail],
  ['ب) مفيش لوجو على الكارت (٢٢٠/٢٣٨)', logoAbsent, `حواف قوية في منطقة فحص اللوجو ${(logoEdge*100).toFixed(1)}% (الحد ٢٪) · متوسط اللون (${logoArea.map(v=>v.toFixed(0)).join(',')}) · المنطقة من ${logoRectSrc}`],
  ['ج) سطر الوعد موجود ومقروء', promiseOk, bandDetail],
  ['د) الخط الذهبي #C9A227 ±١٠ وتباينه ≥ ٣:١ (قرار ٣٧٤)', goldOk, goldDetail],
  ['هـ) مدة الكارت ٤ ث ±٠٫٢ (قرار ٢٢٠ · GAP-01)', cardDurStatus,
   `${cardLen.toFixed(2)}s (المتوقع ${EXPECT_CARD}±${CARD_TOL}s · بداية الكارت ${cs.t.toFixed(2)}s · المصدر: ${cs.src})`
   + ` · بناء ${BUILT_AT} · النفاذ من ${CARD_DUR_ENFORCE_FROM}`
   + (cardDurOk ? '' : (cardDurEnforced ? ' · FAIL' : ' · WARN — ماستر أقدم من النفاذ: استثناء بتاريخه'))],
];
let fail=0, warns=0;
for (const [n,ok,d] of rows){
  if (ok === 'warn') { warns++; console.log(`WARN  ${n}  —  ${d}`); continue; }   // WARN = ماستر قبل تاريخ النفاذ
  if (!ok) fail++;
  console.log(`${ok?'PASS':'FAIL'}  ${n}  —  ${d}`);
}
console.log(fail===0?`\nكارت النهاية عدّى ✓${warns?` (${warns} WARN — استثناء بتاريخ البناء، مش PASS)`:''}`:`\nكارت النهاية مرفوض — ${fail} شرط`);
process.exitCode = fail===0?0:1;
