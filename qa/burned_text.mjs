#!/usr/bin/env node
// ٣٦٣ — نص محروق من المصدر مكشوف فوق الباند (ترجمة/تايتل) — لازم يتفلاج
// node qa/burned_text.mjs --video f.mp4 [--band-top 1344] [--from 0] [--to <dur>] [--step 0.5] [--min-rows 3]
// الكشف: صفوف «حبر نص» (مقاطع ساطعة قصيرة متعددة) بره الباند، متتالية رأسيًا ≥ min-rows، في منطقة عرض واسعة.
// الحدود (مهمة): بيكشف نص ساطع على خلفية أغمق. مش بيكشف نص غامق على خلفية ساطعة، ولا نص ملون منخفض التباين،
// ولا بيعرف *إيه* المكتوب — فمش بديل عن المراجعة البصرية.
import {execFileSync} from 'node:child_process';
const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const video = arg('--video'); if (!video) { console.error('لازم --video'); process.exit(2); }
const bandTop = Number(arg('--band-top') ?? 1344);
const step = Number(arg('--step') ?? 0.5);
const minRows = Number(arg('--min-rows') ?? 3);
const W = 540, H = 960, SC = 0.5;
const dur = Number(execFileSync('ffprobe', ['-v','error','-show_entries','format=duration','-of','csv=p=0', video], {encoding:'utf8'}).trim());
const from = Number(arg('--from') ?? 0), to = Number(arg('--to') ?? dur);
const hits = [];
for (let t = from; t < Math.min(to, dur); t += step) {
  let raw;
  try { raw = execFileSync('ffmpeg', ['-v','error','-ss',String(t),'-i',video,'-frames:v','1','-vf',`scale=${W}:${H},format=gray`,'-f','rawvideo','-'], {maxBuffer:1<<26}); } catch { continue; }
  if (raw.length !== W*H) continue;
  const top = Math.round(bandTop * SC);
  let run = 0, worst = 0;
  for (let y = 0; y < top; y++) {
    let bright = 0, runs = 0, maxRun = 0, cur = 0, sum = 0;
    for (let x = 0; x < W; x++) {
      const v = raw[y*W+x]; sum += v;
      if (v > 225) { bright++; cur++; if (cur > maxRun) maxRun = cur; } else { if (cur) { runs++; cur = 0; } }
    }
    if (cur) runs++;
    const isText = bright >= 4 && bright <= W*0.5 && (sum/W) < 210 && runs >= 3 && maxRun <= 40;
    if (isText) { run++; if (run > worst) worst = run; } else run = 0;
  }
  if (worst >= minRows) hits.push({ t: Number(t.toFixed(2)), rows: worst });
}
if (!hits.length) { console.log(`PASS  مفيش نص محروق مكشوف فوق الباند (${bandTop}) — عيّنة كل ${step}ث من ${from} لـ${to}`); process.exit(0); }
console.log(`FAIL  نص محروق مكشوف فوق الباند في ${hits.length} توقيت — أطول كتلة ${Math.max(...hits.map(h=>h.rows))} صف`);
console.log(`        التوقيتات: ${hits.slice(0,10).map(h=>`${h.t}s(${h.rows})`).join(' · ')}`);
process.exit(1);
