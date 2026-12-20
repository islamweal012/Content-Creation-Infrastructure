#!/usr/bin/env node
// فحص تكرار اللقطات — سكربت مستقل (بيتنادى من gate.mjs بـrunScript)
// البصمة على منطقة الصورة بس (crop 900x928 عند 90,320) عشان الكارت واللوجو وشريط
// الكابشن ثابتين في كل فريم وبيخلطوا الهاش.
// الاستخدام: node qa/repeat_check.mjs --video <file> [--endcard-start 39.93] [--bits 17]
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';

const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const video = arg('--video');
if (!video) { console.error('لازم --video'); process.exit(2); }
const HSZ = Number(arg('--bits', '17'));            // 17 -> 16x16 = 256 bits
const HBITS = (HSZ - 1) * (HSZ - 1);
const TH_DUP = Math.round(6 * HBITS / 64);
const TH_SAME = Math.round(12 * HBITS / 64);

const dur = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', video], { encoding: 'utf8' }).trim());

function gray(t, w, h) {
  const buf = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', video, '-frames:v', '1',
    '-vf', `crop=900:928:90:320,scale=${w}:${h},format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 64 * 1024 * 1024 });
  if (!buf || buf.length !== w * h) throw new Error(`short frame at ${t}s (${buf ? buf.length : 0}/${w * h})`);
  return buf;
}
function grayFull(t, w, h) {
  return execFileSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', video, '-frames:v', '1',
    '-vf', `scale=${w}:${h},format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 64 * 1024 * 1024 });
}
function dHash(buf, w, h) {
  let bits = '';
  for (let y = 0; y < h; y++) for (let x = 0; x < w - 1; x++) bits += buf[y * w + x] > buf[y * w + x + 1] ? '1' : '0';
  return bits;
}
function ham(a, b) { let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++; return d; }

const cutOut = spawnSync('ffmpeg', ['-hide_banner', '-i', video, '-vf', "select='gt(scene,0.3)',showinfo", '-f', 'null', '-'],
  { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 });
const times = [...((cutOut.stderr || '').matchAll(/pts_time:([0-9.]+)/g))].map((m) => Number(m[1]));
const cuts = [];
for (const t of times.filter((t) => t > 0.2 && t < dur - 0.2)) if (!cuts.length || t - cuts[cuts.length - 1] > 0.5) cuts.push(t);
const shots = [0, ...cuts, dur - 0.3];

const cardStart = arg('--endcard-start') ? Number(arg('--endcard-start')) : null;
const hashes = [];
let excluded = 0;
for (let i = 0; i < shots.length - 1; i++) {
  const a = shots[i], span = shots[i + 1] - shots[i];
  if (cardStart !== null && a >= cardStart - 0.01) { excluded++; continue; }
  const hs = [];
  for (const f of [0.5, 0.2, 0.8]) {
    const t = a + f * span;
    try {
      const g = grayFull(t, 64, 64);
      let sum = 0; for (let k = 0; k < g.length; k++) sum += g[k];
      const mean = sum / g.length;
      let s2 = 0; for (let k = 0; k < g.length; k++) s2 += (g[k] - mean) ** 2;
      if (Math.sqrt(s2 / g.length) < 12) continue;            // فريم قليل التفاصيل: بصمته بلا معلومة
      hs.push({ t: Number(t.toFixed(2)), h: dHash(gray(t, HSZ, HSZ - 1), HSZ, HSZ - 1),
                h64: dHash(gray(t, 9, 8), 9, 8) });
    } catch { /* فريم فشل */ }
  }
  if (hs.length) hashes.push(hs);
}

const emit = arg('--emit-json');
if (emit) {
  const out = hashes.map((hs) => ({ t: hs[0].t, hs: hs.map((x) => x.h64) }));
  fs.writeFileSync(emit, JSON.stringify(out));
  console.log(`EMIT ${emit} · ${out.length} shots`);
}

const pairs = [];
for (let i = 0; i < hashes.length; i++) for (let j = i + 1; j < hashes.length; j++) {
  const ds = [];
  for (const x of hashes[i]) for (const y of hashes[j]) ds.push(ham(x.h, y.h));
  ds.sort((a, b) => a - b);
  pairs.push({ a: hashes[i][0].t, b: hashes[j][0].t, dmin: ds[0], dmed: ds[Math.floor(ds.length / 2)] });
}
pairs.sort((x, y) => x.dmed - y.dmed);
console.log(`HASHBITS ${HBITS} · TH_DUP ${TH_DUP} · TH_SAME ${TH_SAME} · لقطات ${hashes.length} · اتستثنى كارت ${excluded}`);
for (const p of pairs) console.log(`PAIR ${p.a}s/${p.b}s dmin=${p.dmin} dmed=${p.dmed}`);
if (!pairs.length) { console.log('FAIL  E) أقل من لقطتين — مفيش مقارنة'); process.exit(1); }
const w = pairs[0];
const ok = w.dmin > TH_DUP && w.dmed > TH_SAME;
console.log(`${ok ? 'PASS' : 'FAIL'}  E) تكرار جوه الحلقة — أقل زوج ${w.a}s/${w.b}s dmin=${w.dmin} dmed=${w.dmed} (الحدود ≤${TH_DUP}/≤${TH_SAME} من ${HBITS})`);
process.exitCode = ok ? 0 : 1;
