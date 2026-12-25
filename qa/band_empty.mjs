#!/usr/bin/env node
// ٣٦٣ — الباند فاضي وقت كلام منطوق: عيّنة كل ٠٫٢ث، أي فريم بلا حبر = FAIL
// node qa/band_empty.mjs --video f.mp4 --from <ث> --to <ث> [--band 1344:1474] [--step 0.2]
import {execFileSync} from 'node:child_process';
const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const video = arg('--video'); if (!video) { console.error('لازم --video'); process.exit(2); }
const from = arg('--from'), to = arg('--to');
if (from === null || to === null) { console.log('مش منطبق  — مفيش --from/--to (مش عارفين مدة الكابشن المنطوق)'); process.exit(3); }
const [bandTop, bandBottom] = String(arg('--band') ?? '1344:1474').split(':').map(Number);
const step = Number(arg('--step') ?? 0.2);
console.log(`الباند: ${bandTop}–${bandBottom}${process.argv.includes('--band') ? ' (مُمرَّر)' : ' (الافتراضي — ١٣٤٤–١٤٧٤ · قرار ٢٥ ديسمبر ٢٠٢٦)'} · أي ماستر على باند ١٣٤٤–١٤٤٠ أو ١٢٤٨–١٦٣٢ هيفشل هنا`);
const W = 540, H = 960, SC = 0.5;
const empties = []; let n = 0;
for (let t = Number(from); t <= Number(to); t += step) {
  let raw;
  try { raw = execFileSync('ffmpeg', ['-v','error','-ss',String(t),'-i',video,'-frames:v','1','-vf',`scale=${W}:${H},format=gray`,'-f','rawvideo','-'], {maxBuffer:1<<26}); } catch { continue; }
  if (raw.length !== W*H) continue;
  n++;
  let ink = 0;
  for (let y = Math.round(bandTop*SC); y <= Math.round(bandBottom*SC); y++) {
    let bright = 0, runs = 0, maxRun = 0, cur = 0, sum = 0;
    for (let x = 0; x < W; x++) {
      const v = raw[y*W+x]; sum += v;
      if (v > 225) { bright++; cur++; if (cur > maxRun) maxRun = cur; } else { if (cur) { runs++; cur = 0; } }
    }
    if (cur) runs++;
    if (bright >= 4 && bright <= W*0.5 && (sum/W) < 210 && runs >= 3 && maxRun <= 40) { ink++; }
  }
  if (ink < 2) empties.push(Number(t.toFixed(2)));
}
if (!n) { console.log('مش منطبق  — مقدرتش أقرا فريمات'); process.exit(3); }
if (!empties.length) { console.log(`PASS  الباند فيه حبر في كل الـ${n} فريم (كل ${step}ث)`); process.exit(0); }
console.log(`FAIL  باند فاضي في ${empties.length}/${n} فريم — ${empties.slice(0,10).join(', ')}${empties.length>10?` … (+${empties.length-10})`:''}`);
process.exit(1);
