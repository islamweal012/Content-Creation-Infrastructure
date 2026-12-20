#!/usr/bin/env node
// ٣٦٣ — الباند فاضي: فحص **كل فريم** (مش عيّنة) بمرور واحد على الفيديو
// node qa/band_empty_full.mjs --video f.mp4 [--band 1248:1632] [--scale 0.25] [--from 0] [--to dur]
// الفكرة: نفك الفيديو مرة واحدة بـffmpeg ونقرا الفريمات من stdout قطعة-قطعة (مفيش ١٣٠٠ عملية ffmpeg).
import {spawn} from 'node:child_process';
const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const video = arg('--video'); if (!video) { console.error('لازم --video'); process.exit(2); }
const SC = Number(arg('--scale') ?? 0.25);
const [bandTop, bandBottom] = String(arg('--band') ?? '1248:1632').split(':').map(Number);
const W = Math.round(1080 * SC), H = Math.round(1920 * SC);
const y0 = Math.round(bandTop * SC), y1 = Math.round(bandBottom * SC);
const from = arg('--from'), to = arg('--to');
const args = ['-v','error'];
if (from !== null) args.push('-ss', String(from));
args.push('-i', video);
if (from !== null && to !== null) args.push('-t', String(Number(to) - Number(from)));
args.push('-vf', `scale=${W}:${H},format=gray`, '-f', 'rawvideo', '-');
const t0 = Date.now();
const p = spawn('ffmpeg', args, {stdio: ['ignore','pipe','pipe']});
const FRAME = W * H;
let buf = Buffer.alloc(0), frames = 0, empties = [], lastT = 0, fps = 0, err = '';
p.stderr.on('data', (d) => { err += d.toString(); });
p.stdout.on('data', (chunk) => {
  buf = Buffer.concat([buf, chunk]);
  while (buf.length >= FRAME) {
    const f = buf.subarray(0, FRAME);
    buf = buf.subarray(FRAME);
    frames++;
    let ink = 0;
    for (let y = y0; y <= y1; y++) {
      let bright = 0, runs = 0, maxRun = 0, cur = 0, sum = 0;
      for (let x = 0; x < W; x++) {
        const v = f[y*W+x]; sum += v;
        if (v > 225) { bright++; cur++; if (cur > maxRun) maxRun = cur; } else { if (cur) { runs++; cur = 0; } }
      }
      if (cur) runs++;
      if (bright >= 2 && bright <= W*0.5 && (sum/W) < 210 && runs >= 2 && maxRun <= 40) ink++;
    }
    if (ink < 1) empties.push(frames);
  }
});
p.on('close', (code) => {
  const secs = (Date.now() - t0) / 1000;
  if (!frames) { console.log(`مش منطبق  — مقدرتش أقرا فريمات (${err.slice(0,80)})`); process.exit(3); }
  fps = frames / secs;
  const head = `فريمات ${frames} · ${secs.toFixed(1)}ث (${fps.toFixed(0)} فريم/ث) · ${(secs/frames*1000).toFixed(1)}ms/فريم`;
  if (!empties.length) { console.log(`PASS  الباند فيه حبر في كل فريم من ${frames} — ${head}`); process.exit(0); }
  console.log(`FAIL  باند فاضي في ${empties.length} فريم من ${frames} — ${head}`);
  console.log(`        أول فريمات فاضية: ${empties.slice(0,10).join(', ')}${empties.length>10?` … (+${empties.length-10})`:''}`);
  process.exit(1);
});
