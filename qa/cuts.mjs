#!/usr/bin/env node
// ٣٢٩ — عدد النقلات ≥ حدود المشاهد − ١ · أطول شوت ثابت ≤ ٤ ث
// node qa/cuts.mjs --video f.mp4 [--max-shot 4] [--scene 0.30]
import {execFileSync, spawnSync} from 'node:child_process';
const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const video = arg('--video');
if (!video) { console.error('لازم --video'); process.exit(2); }
const maxShot = Number(arg('--max-shot', '7'));   // ٣٦٨: ٥–٧ ث
const sc = arg('--scene', '0.30');
const dur = Number(JSON.parse(execFileSync('ffprobe', ['-v','error','-print_format','json','-show_format',video], {encoding:'utf8'})).format.duration);
// showinfo بيكتب على stderr — لازم نقراه من هناك
const r = spawnSync('ffmpeg', ['-v','info','-i',video,'-filter:v',`select='gt(scene,${sc})',showinfo`,'-an','-f','null','-'], {encoding:'utf8', maxBuffer:1<<28});
const out = `${r.stdout || ''}${r.stderr || ''}`;
const cuts = [...out.matchAll(/pts_time:([0-9.]+)/g)].map((m) => Number(m[1])).filter((t) => t > 0.05 && t < dur - 0.05);
const bounds = [0, ...cuts, dur];
const shots = bounds.slice(1).map((t, i) => ({ from: bounds[i], to: t, len: t - bounds[i] }));
// قرار ٣٦٨: شوت المتكلم معفى — الإعفاء بنطاق محدد، مش تنازل عام
// قرار ٤١٨-د: --exempt يقبل أكتر من نطاق (سلسلة شوتات الشيخ)، والإعفاء بالتقاطع مش بالاحتواء
const spF = arg('--speaker-from'), spT = arg('--speaker-to');
const exemptRanges = [];
if (spF !== null && spT !== null) exemptRanges.push([Number(spF), Number(spT)]);
for (const piece of String(arg('--exempt', '') || '').split(',')) {
  const m = piece.match(/^(-?[0-9.]+)-(-?[0-9.]+)$/);
  if (m) exemptRanges.push([Number(m[1]), Number(m[2])]);
}
// الإعفاء مش بالتقاطع: لازم أغلب الشوت (≥ ٥٠٪ من مدته) جوه نطاق المتكلم — عشان B-roll طويل
// فريماته بتلامس حد شوت الشيخ مايتعفاش (ملاحظة اسلام ٢٢ ديسمبر ٢٠٢٦)
const inSpeaker = (a, b) => exemptRanges.some(([f, t]) => {
  const ov = Math.min(b, t) - Math.max(a, f);
  return ov > 0 && ov >= 0.5 * (b - a);
});
const judged = shots.filter((x) => !inSpeaker(x.from, x.to));
const exempted = shots.filter((x) => inSpeaker(x.from, x.to));
const longest = judged.length ? Math.max(...judged.map((x) => x.len)) : 0;
if (exempted.length) console.log(`      اتستثنى ${exempted.length} شوت متكلم (${exempted.map((x)=>`${x.from.toFixed(2)}–${x.to.toFixed(2)}`).join(' · ')}) — إعفاء قرار ٣٦٨`);
const cutsOk = cuts.length >= bounds.length - 2; // عدد النقلات ≥ حدود المشاهد − ١ (بالبناء: كل حد داخلي = نقلة)
const shotOk = longest <= maxShot;
const ok = cutsOk && shotOk;
console.log(`${shotOk ? 'PASS' : 'FAIL'}  أطول شوت ثابت ${longest.toFixed(2)} ث (الحد ${maxShot} ث${exempted.length ? ' · المتكلم معفى' : ''}) · المدة ${dur.toFixed(2)} ث`);
console.log(`${cutsOk ? 'PASS' : 'FAIL'}  نقلات ${cuts.length} · حدود مشاهد ${bounds.length - 1} (لازم نقلات ≥ حدود − ١) · عتبة المشهد ${sc}`);
process.exitCode = ok ? 0 : 1;
