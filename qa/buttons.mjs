#!/usr/bin/env node
// بوابة أزرار المنصة — إصلاح ERR-V-41 · 44 · 46 · 47
// ٤١: العيّنة على هضبة لون مستقرة (فرق ≤١٢) مش جوّه تلاشي
// ٤٤: بيرجّع مستطيل الزرار عشان بند النيون يستثنيه
// ٤٦: الحالة من موقع الزرار جوه الكارت، مش من طول نافذة الأحمر
// ٤٧: المسار اليدوي --click-at بيشتق الحالة من اللون، ومفيش أي طباعة من tFirstGray من غير فحص null
import {execFileSync} from 'node:child_process';

const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const video = arg('--video'), start = Number(arg('--endcard-start', '0'));
const rect = (arg('--button-rect', '306,1183,464,94')).split(',').map(Number);
const clickAt = arg('--click-at');
if (!video) { console.error('لازم --video'); process.exit(2); }

const W = 1080;
const dur = Number(execFileSync('ffprobe', ['-v','error','-show_entries','format=duration','-of','csv=p=0',video]).toString().trim());
const rate = 4;
const sampleAt = (t) => {
  const b = execFileSync('ffmpeg', ['-v','error','-ss',String(t),'-i',video,'-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','-'], {maxBuffer: 1<<27});
  let r=0,g=0,bl=0,n=0;
  for (let y=rect[1]; y<rect[1]+rect[3]; y+=2) for (let x=rect[0]; x<rect[0]+rect[2]; x+=2) {
    const i=(y*W+x)*3; r+=b[i]; g+=b[i+1]; bl+=b[i+2]; n++;
  }
  return [r/n, g/n, bl/n];
};
const isRed = ([r,g,b]) => r>=200 && g<=40 && b<=40;
const isGrey = ([r,g,b]) => Math.abs(r-g)<=6 && Math.abs(g-b)<=6 && (r+g+b)/3>=40 && (r+g+b)/3<=80;

// عيّنات عبر الكارت كله (ERR-V-46: من موقع الزرار، مش من الأحمر)
const samples = [];
for (let t = start + 0.2; t < dur - 0.05; t += 1 / rate) samples.push({t, c: sampleAt(t)});

// هضبة مستقرة (ERR-V-41): أطول سلسلة متتالية فرقها ≤١٢ — مش أي عيّنة جوّه التلاشي
const longestRun = (pred) => {
  let best = {len: 0, from: -1, to: -1}, cur = {len: 0, from: -1, to: -1};
  for (let i = 0; i < samples.length; i++) {
    const c = samples[i].c, prev = samples[i - 1]?.c;
    const close = !prev || c.every((v, k) => Math.abs(v - prev[k]) <= 12);
    if (pred(c) && close) {
      if (cur.len === 0) cur.from = i;
      cur.len++; cur.to = i;
      if (cur.len > best.len) best = {...cur};
    } else if (!pred(c)) { cur = {len: 0, from: -1, to: -1}; }
    else { cur = {len: 1, from: i, to: i}; if (best.len === 0) best = {...cur}; }
  }
  if (best.len === 0) return null;
  const mid = samples[Math.floor((best.from + best.to) / 2)];
  return {len: best.len, sample: mid};
};

const redRun = longestRun(isRed);
const greyRun = longestRun(isGrey);
const redStable = !!redRun && redRun.len >= 2;
const greyStable = !!greyRun && greyRun.len >= 2;
const firstRed = redRun?.sample ?? null;
const lastGrey = greyRun?.sample ?? null;

const fmt = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2,'0')).join('')}`;
const rows = [
  ['١) زرار أحمر قبل الضغط', !!firstRed && redStable, firstRed ? `${fmt(firstRed.c)} @${firstRed.t.toFixed(2)}s · هضبة ${redRun.len} عيّنة` : 'مالقاش أحمر'],
  ['٢) زرار رمادي بعد الضغط', !!lastGrey && greyStable, lastGrey ? `${fmt(lastGrey.c)} @${lastGrey.t.toFixed(2)}s · هضبة ${greyRun.len} عيّنة` : 'مالقاش رمادي'],
  ['٣) مستطيل الزرار لبند النيون', true, `x ${rect[0]}–${rect[0]+rect[2]} · y ${rect[1]}–${rect[1]+rect[3]} (ERR-V-44)`],
];
let fail = 0;
for (const [n, ok, d] of rows) { if (!ok) fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  —  ${d}`); }

// المسار اليدوي (ERR-V-47): لازم ما يرميش استثناء، ويستنتج من اللون
if (clickAt !== null && clickAt !== undefined) {
  const t = Number(clickAt);
  const c = sampleAt(t);
  const state = isRed(c) ? 'أحمر' : isGrey(c) ? 'رمادي' : 'لون مختلط';
  console.log(`${state === 'لون مختلط' ? 'WARN' : 'PASS'}  ٤) المسار اليدوي --click-at ${t}s  —  ${fmt(c)} → ${state} (مفيش استثناء)`);
  if (state === 'لون مختلط') fail++;
}
console.log(fail === 0 ? '\nالأزرار عدّت ✓' : `\nالأزرار مرفوضة — ${fail} شرط`);
process.exitCode = fail === 0 ? 0 : 1;
