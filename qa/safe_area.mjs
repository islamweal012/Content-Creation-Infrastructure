#!/usr/bin/env node
// بوابة المنطقة الآمنة — آخر بيكسل **حبر كابشن** ≤ نهاية الباند (قرار ٤١٧ · ٤٢٦: الباند ١٣٤٤–١٤٧٤)
// الاستخدام: node qa/safe_area.mjs --video <file.mp4> --frame 100 [--band 1344:1474] [--max 1474]
//
// قاعدة ٢٠ ديسمبر ٢٠٢٦ (اسلام، عبر main): البند بيقيس **حبر الكابشن**، مش سطوع الصورة.
// تحت الباند صورة المصدر مكشوفة (مكان واجهة تيك توك) وده مقصود — سطوعها مش كابشن.
// لو مفيش حبر كابشن خالص في الباند → NOT_APPLICABLE بسبب مكتوب (exit 3)، مش FAIL ومش sentinel.
import {execFileSync} from 'node:child_process';

const arg = (k, d = null) => {
  const i = process.argv.indexOf(k);
  return i > -1 ? process.argv[i + 1] : d;
};
const video = arg('--video');
let frame = Number(arg('--frame', '100'));
if (!Number.isFinite(frame)) frame = 100;   // مفيش NaN كإطار
const [bandTop, bandBottom] = (arg('--band', '1344:1474') || '1344:1474').split(':').map(Number);
const maxBottom = Number(arg('--max', String(bandBottom)));
if (!video) { console.error('لازم --video'); process.exit(2); }
// ── تاريخ الباند (متغيّرش الرقم من غير قرار مرقّم) ─────────────────────────────
// ١٢٤٨–١٦٣٢ (قرار ٣١٧ · ٣٢١ · ٣٤٩): الباند القديم — ملغي.
// ١٣٤٤–١٤٤٠ (قرار ٤١٧ · ٤٢٦، ٢٢ ديسمبر ٢٠٢٦): ٧٠–٧٥٪، ٩٦px — ملغي بقرار ٢٥ ديسمبر ٢٠٢٦.
// ١٣٤٤–١٤٧٤ (قرار ٢٥ ديسمبر ٢٠٢٦): الباند الحالي — ١٣٠px.
//   ليه: صندوق الحبر في الرندر بيوصل ١٤٧٣، والباند ٩٦px (١٣٤٤–١٤٤٠) كان بيقصّ آخر ٣٣px من الكابشن.
//   لسه فوق سقف ١٦٣٢ بـ١٥٨px (قرار ٢٦٢)، فمفيش تعارض مع السقف.
//   ملاحظة مسجلة: الحد السفلي ١٤٧٤ بيدخل ٣٤px في الشريط اللي الشيك ليست ٧ بيعتبره ممنوع للكارت (من ١٤٤٠) —
//   القيد ده على كارت النهاية مش على الكابشن، لكن لو اتطبق على الكابشن كمان، الباند لازم يرجع ١٤٤٠.
// أي فحص بيرجع للباند القديم = FAIL على أي ماستر جديد، وده مقصود مش باج في الفاحص.
console.log(`الباند: ${bandTop}–${bandBottom}${process.argv.includes('--band') ? ' (مُمرَّر)' : ' (الافتراضي — ١٣٤٤–١٤٧٤ · قرار ٢٥ ديسمبر ٢٠٢٦)'} · الحد ${maxBottom} · أي ماستر على باند ١٣٤٤–١٤٤٠ أو ١٢٤٨–١٦٣٢ هيفشل هنا`);

const W = 1080, H = 1920;
const raw = execFileSync('ffmpeg', ['-v','error','-i',video,'-vf',`select=eq(n\\,${frame})`,'-frames:v','1','-f','rawvideo','-pix_fmt','gray','-'], {maxBuffer: 1<<27});
const need = (bandBottom + 1) * W;
if (!raw || raw.length < need) {
  console.log(`مش منطبق  E) مقدرتش أقرا الإطار ${frame} (${raw ? raw.length : 0} بايت من ${need}) — مش قياس`);
  process.exit(3);
}

// تصنيف الصف: حبر كابشن = بكسلات ساطعة قليلة نسبيًا على خلفية غامقة.
// صورة = سطوع واسع (نسبة كبيرة من الصف ساطع) أو خلفية ساطعة أصلًا.
const INK_MIN = 8;            // أقل عدد بكسلات ساطعة يعتبر حبر
const INK_MAX_RATIO = 0.5;    // فوق كده الصف صورة/بلوك ساطع، مش نص
const ROW_MEAN_MAX = 210;     // خلفية الصف لازم تكون أغمق من كده
// النص = بكسلات ساطعة مقطّعة (حروف): عدة مقاطع قصيرة. الشريط/الخط = مقطع واحد طويل.
// (اكتشفنا ٢٠ ديسمبر ٢٠٢٦: صف ١٦٣٢ في «بيت أمان» فيه ٢٢٤ بكسل ساطع كمقطع واحد = عنصر واجهة، اتقرا كأنه حبر كابشن ووصل للحد بالظبط)
const MIN_RUNS = 3, MAX_RUN = 80;
let first = -1, last = -1, inkRows = 0, photoRows = 0, barRows = 0;
for (let y = bandTop; y <= bandBottom; y++) {
  let bright = 0, sum = 0, runs = 0, maxRun = 0, cur = 0;
  for (let x = 0; x < W; x++) {
    const v = raw[y*W+x]; sum += v;
    if (v > 225) { bright++; cur++; if (cur > maxRun) maxRun = cur; }
    else { if (cur > 0) { runs++; cur = 0; } }
  }
  if (cur > 0) runs++;
  const mean = sum / W;
  const looksInk = bright >= INK_MIN && bright <= W * INK_MAX_RATIO && mean < ROW_MEAN_MAX;
  const looksText = runs >= MIN_RUNS && maxRun <= MAX_RUN;
  const isInk = looksInk && looksText;
  if (isInk) { inkRows++; if (first < 0) first = y; last = y; }
  else if (looksInk && !looksText) barRows++;
  else if (bright > W * INK_MAX_RATIO || (bright >= INK_MIN && mean >= ROW_MEAN_MAX)) photoRows++;
}

if (last < 0) {
  console.log(`مش منطبق  E) مفيش حبر كابشن في الباند ${bandTop}–${bandBottom} (الإطار ${frame}) — ${photoRows} صف صورة/سطوع · ${barRows} صف شريط/واجهة، صفر صف نص. الشرط مش منطبق`);
  process.exit(3);
}
const ok = last <= maxBottom;
console.log(`${ok ? 'PASS' : 'FAIL'}  E) آخر بيكسل حبر كابشن ${last} (الحد ${maxBottom}) · أول ${first} · الباند ${bandTop}–${bandBottom} · صفوف نص ${inkRows} · صفوف شريط/واجهة اتستثنت ${barRows} · صفوف صورة ${photoRows}`);
process.exitCode = ok ? 0 : 1;
