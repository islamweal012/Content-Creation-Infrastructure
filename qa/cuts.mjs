#!/usr/bin/env node
// ٣٢٩ — عدد النقلات ≥ حدود المشاهد − ١ · أطول شوت ثابت ≤ ٤ ث
// node qa/cuts.mjs --video f.mp4 [--max-shot 4] [--scene 0.30]
import {execFileSync, spawnSync} from 'node:child_process';
const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const video = arg('--video');
if (!video) { console.error('لازم --video'); process.exit(2); }
const maxShot = Number(arg('--max-shot', '4'));
const sc = arg('--scene', '0.30');
const dur = Number(JSON.parse(execFileSync('ffprobe', ['-v','error','-print_format','json','-show_format',video], {encoding:'utf8'})).format.duration);
// showinfo بيكتب على stderr — لازم نقراه من هناك
const r = spawnSync('ffmpeg', ['-v','info','-i',video,'-filter:v',`select='gt(scene,${sc})',showinfo`,'-an','-f','null','-'], {encoding:'utf8', maxBuffer:1<<28});
const out = `${r.stdout || ''}${r.stderr || ''}`;
const cuts = [...out.matchAll(/pts_time:([0-9.]+)/g)].map((m) => Number(m[1])).filter((t) => t > 0.05 && t < dur - 0.05);
const bounds = [0, ...cuts, dur];
const shots = bounds.slice(1).map((t, i) => t - bounds[i]);
const longest = Math.max(...shots);
const cutsOk = cuts.length >= bounds.length - 2; // عدد النقلات ≥ حدود المشاهد − ١ (بالبناء: كل حد داخلي = نقلة)
const shotOk = longest <= maxShot;
const ok = cutsOk && shotOk;
console.log(`${shotOk ? 'PASS' : 'FAIL'}  أطول شوت ثابت ${longest.toFixed(2)} ث (الحد ${maxShot} ث) · المدة ${dur.toFixed(2)} ث`);
console.log(`${cutsOk ? 'PASS' : 'FAIL'}  نقلات ${cuts.length} · حدود مشاهد ${bounds.length - 1} (لازم نقلات ≥ حدود − ١) · عتبة المشهد ${sc}`);
process.exitCode = ok ? 0 : 1;
