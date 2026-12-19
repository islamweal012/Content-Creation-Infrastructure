#!/usr/bin/env node
// مولّد بصمات اللقطات لـ qa/clip-hashes.json (ERR-V-33 · الفيديو ٣٦ و٣٨)
// الاستخدام: node qa/hash-clip.mjs --video <file.mp4> --name "v17e" [--date 2026-12-19] [--write]
// بيقيس نفس اللي gate.mjs بيقيسه بالظبط: نقاط القطع (scene>0.3) ← منتصف كل لقطة ← dHash ٩×٨ رمادي.
import fs from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
const arg = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const video = arg('--video');
const name = arg('--name');
const date = arg('--date') || new Date().toISOString().slice(0, 10);
const write = args.includes('--write');
const REF = arg('--ref') || 'qa/clip-hashes.json';

if (!video || !name || !fs.existsSync(video)) {
  console.error('usage: node qa/hash-clip.mjs --video <file.mp4> --name "<اسم الحلقة>" [--date YYYY-MM-DD] [--write]');
  process.exit(2);
}

const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-print_format', 'json',
  '-show_format', '-show_streams', video], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
const dur = Number(probe.format.duration);

function rawGray(file, ss, w, h) {
  return execFileSync('ffmpeg', ['-v', 'error', '-ss', String(ss), '-i', file,
    '-frames:v', '1', '-vf', `scale=${w}:${h},format=gray`, '-f', 'rawvideo', '-'],
    { maxBuffer: 64 * 1024 * 1024 });
}
function dHash(buf, w = 9, h = 8) {
  let bits = '';
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w - 1; x++) bits += buf[y * w + x] > buf[y * w + x + 1] ? '1' : '0';
  }
  return bits;
}

const cut = spawnSync('ffmpeg', ['-hide_banner', '-i', video, '-vf', "select='gt(scene,0.3)',showinfo", '-f', 'null', '-'],
  { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 });
const times = [...((cut.stderr || '').matchAll(/pts_time:([0-9.]+)/g))].map((m) => Number(m[1]));
const shots = [0, ...times.filter((t) => t > 0.2 && t < dur - 0.2), dur - 0.3];
const mids = [];
for (let i = 0; i < shots.length - 1; i++) mids.push((shots[i] + shots[i + 1]) / 2);

const detail = (t) => {
  const g = rawGray(video, t, 64, 64);
  let sum = 0;
  for (let k = 0; k < g.length; k++) sum += g[k];
  const mean = sum / g.length;
  let sum2 = 0;
  for (let k = 0; k < g.length; k++) { const d = g[k] - mean; sum2 += d * d; }
  const sd = Math.sqrt(sum2 / g.length);
  const sorted = Array.from(g).sort((a, b) => a - b);
  const p95 = sorted[Math.floor(0.95 * (sorted.length - 1))];
  return { ok: sd >= 12 && p95 >= 40 };
};
// نفس قاعدة البوابة: استبعاد الفريم قليل التفاصيل (std<١٢ أو p95<٤٠)، ولو فاضي نسحب فريم تاني من نفس الشوت
const hashes = [];
let replaced = 0, darkSkipped = 0;
for (let i = 0; i < shots.length - 1; i++) {
  const a = shots[i], span = shots[i + 1] - shots[i];
  const cands = [0.5, 0.3, 0.7, 0.15, 0.85].map((f) => a + f * span);
  let picked = null;
  for (let c = 0; c < cands.length; c++) {
    try { if (detail(cands[c]).ok) { picked = cands[c]; if (c > 0) replaced++; break; } } catch { /* فشل */ }
  }
  if (picked === null) { darkSkipped++; continue; }
  hashes.push(dHash(rawGray(video, picked, 9, 8)));
}
console.log(`${name}: ${dur.toFixed(2)}s · ${hashes.length} لقطة · ${replaced} فريم اتبدل · ${darkSkipped} فريم اتستبعد لقلة التفاصيل · ${hashes.length && hashes[0].length === 64 ? 'dHash ٦٤-بت' : 'مشكلة في الطول'}`);
if (!hashes.length) process.exit(1);

if (write) {
  const ref = fs.existsSync(REF) ? JSON.parse(fs.readFileSync(REF, 'utf8')) : { purpose: 'بصمات dHash لكل لقطة', episodes: [] };
  ref.episodes = (ref.episodes || []).filter((e) => e.name !== name);
  ref.episodes.push({ name, date, hashes, replaced_frames: replaced, excluded_low_detail: darkSkipped });
  fs.writeFileSync(REF, JSON.stringify(ref, null, 2) + '\n');
  console.log(`اتكتب في ${REF} — ${ref.episodes.length} حلقة`);
} else {
  console.log(JSON.stringify({ name, date, hashes }, null, 1).slice(0, 400) + '…');
  console.log('(مفيش كتابة — زوّد --write عشان يتسجل في المرجع)');
}
