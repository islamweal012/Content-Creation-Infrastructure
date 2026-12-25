#!/usr/bin/env node
// ٣٤٨ — تغطية الترجمة المحروقة والواترمارك ١٠٠٪ (باند ١٢٤٨–١٦٣٢)
// node qa/coverage.mjs --video delivered.mp4 --source source.mp4 [--band 1344:1440] [--frame 100] [--residual 0.25]
// بيقيس: كل صف فيه حبر نص في المصدر — هل اتغطى في المسلَّم؟ (حبر الصف في المسلَّم ≤ نسبة من المصدر = مغطى)
// NOT_APPLICABLE (exit 3): مفيش --source (مش عارف إيه اللي كان محروق) أو مفيش صفوف حبر في المصدر.
import {execFileSync} from 'node:child_process';
const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const video = arg('--video'), source = arg('--source');
if (!video) { console.error('لازم --video'); process.exit(2); }
if (!source) { console.log('مش منطبق  — مفيش --source: مش عارف إيه اللي كان محروق في الأصل'); process.exit(3); }
const [top, bottom] = (arg('--band', '1344:1440') || '').split(':').map(Number);
const frame = Number(arg('--frame', '100'));
const residual = Number(arg('--residual', '0.25'));
const W = 1080;
const gray = (f) => {
  const b = execFileSync('ffmpeg', ['-v','error','-i',f,'-vf',`select=eq(n\\,${frame})`,'-frames:v','1','-f','rawvideo','-pix_fmt','gray','-'], {maxBuffer:1<<27});
  return b;
};
const a = gray(source), b = gray(video);
if (!a || !b || a.length < (bottom + 1) * W || b.length < (bottom + 1) * W) {
  console.log('مش منطبق  — مقدرتش أقرا الإطار في المصدر أو المسلَّم كامل'); process.exit(3);
}
const inkRow = (buf, y) => { let c = 0, sum = 0; for (let x = 0; x < W; x++) { const v = buf[y*W+x]; sum += v; if (v > 225) c++; } return { c, mean: sum / W }; };
let srcRows = 0, covered = 0, leaks = [];
for (let y = top; y <= bottom; y++) {
  const s = inkRow(a, y);
  const isInk = s.c >= 8 && s.c <= W * 0.5 && s.mean < 210;
  if (!isInk) continue;
  srcRows++;
  const d = inkRow(b, y);
  const coveredRow = d.c <= Math.max(2, s.c * residual);
  if (coveredRow) covered++; else leaks.push(y);
}
if (!srcRows) { console.log(`مش منطبق  — مفيش صفوف حبر في المصدر جوه الباند ${top}–${bottom} (الإطار ${frame})`); process.exit(3); }
const ok = leaks.length === 0;
console.log(`${ok ? 'PASS' : 'FAIL'}  تغطية الباند ${top}–${bottom}: ${covered}/${srcRows} صف حبر متغطي (الإطار ${frame})`);
if (!ok) console.log(`        صفوف لسه باينة: ${leaks.slice(0, 12).join(', ')}${leaks.length > 12 ? ` … (+${leaks.length - 12})` : ''}`);
process.exitCode = ok ? 0 : 1;
