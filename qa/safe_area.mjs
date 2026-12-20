#!/usr/bin/env node
// بوابة المنطقة الآمنة — آخر بيكسل حبر للكابشن ≤ ١٦٣٢ (قرار ٢٦٢)
// الاستخدام: node qa/safe_area.mjs --video <file.mp4> --frame 100 [--max 1632]
import {execFileSync} from 'node:child_process';

const arg = (k, d = null) => {
  const i = process.argv.indexOf(k);
  return i > -1 ? process.argv[i + 1] : d;
};
const video = arg('--video');
const frame = Number(arg('--frame', '100'));
const maxBottom = Number(arg('--max', '1632'));
if (!video) { console.error('لازم --video'); process.exit(2); }

const W = 1080, H = 1920;
const raw = execFileSync('ffmpeg', ['-v','error','-i',video,'-vf',`select=eq(n\\,${frame})`,'-frames:v','1','-f','rawvideo','-pix_fmt','gray','-'], {maxBuffer: 1<<27});
// الحبر = بكسلات ساطعة جدًا في نطاق الكابشن
let last = -1, first = -1;
for (let y = 1100; y < 1780; y++) {
  let bright = 0;
  for (let x = 0; x < W; x++) if (raw[y*W+x] > 225) bright++;
  if (bright > 12) { if (first < 0) first = y; last = y; }
}
// قاعدة ٢٠ ديسمبر ٢٠٢٦: مفيش قياس ≠ فشل. لو مفيش حبر كابشن خالص، الشرط «مش منطبق» (exit 3)
// وممنوع نطبع sentinel (-1) كأنه رقم مقيس — الفحص اللي بيفشل غلط أخطر من مفيش فحص.
const need = 1780 * W;
if (!raw || raw.length < need) {
  console.log(`مش منطبق  E) مقدرتش أقرا الإطار ${frame} كامل (${raw ? raw.length : 0} بايت من ${need}) — مش قياس`);
  process.exitCode = 3;
} else if (last < 0) {
  console.log(`مش منطبق  E) مفيش حبر كابشن في الإطار ${frame} (نطاق 1100–1780) — مفيش كابشن، فالشرط مش منطبق`);
  process.exitCode = 3;
} else {
  const ok = last <= maxBottom;
  console.log(`${ok ? 'PASS' : 'FAIL'}  E) آخر بيكسل كابشن ${last} (الحد ${maxBottom}) · أول بيكسل ${first}`);
  process.exitCode = ok ? 0 : 1;
}
