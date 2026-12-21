#!/usr/bin/env node
// بوابة أزرار المنصة — إصلاح ERR-V-41 · 44 · 46 · 47
// ٤١: العيّنة على هضبة لون مستقرة (فرق ≤١٢) مش جوّه تلاشي
// ٤٤: بيرجّع مستطيل الزرار عشان بند النيون يستثنيه
// ٤٦: الحالة من موقع الزرار جوه الكارت، مش من طول نافذة الأحمر
// ٤٧: المسار اليدوي --click-at بيشتق الحالة من اللون، ومفيش أي طباعة من tFirstGray من غير فحص null
// ٢١ ديسمبر ٢٠٢٦ (اسلام): مستطيل الزرار مش رقم مكتوب في الكود — بييجي من ملف إعداد الكارت،
// ولو مفيش، البوابة بتلاقي الزرار بنفسها (لون + حدود) وبتطبع اللي لقيته. الأمر الافتراضي لازم يعدّي.
import {execFileSync} from 'node:child_process';
import {arg, CLASSES, duration, cardStart, loadConfig, rect as toRect,
  findClassTime, classBBox} from './lib/endcard.mjs';

const video = arg('--video');
if (!video) { console.error('لازم --video'); process.exit(2); }
const {config, src: cfgSrc} = loadConfig(video, arg('--endcard-config'));
const platform = (arg('--platform') || config.platform || 'youtube').toLowerCase();
const cls = CLASSES[platform];
if (!cls) { console.error(`--platform «${platform}» مش معروف (${Object.keys(CLASSES).join('|')})`); process.exit(2); }

const cs = cardStart(video, arg('--auto') !== null ? null : arg('--endcard-start'), config, cls);
const start = cs.t;
const dur = duration(video);
const clickAt = arg('--click-at');

// (١) المستطيل: --button-rect ← config.button_rect ← ديتكت من الفيديو
let rect = toRect(arg('--button-rect')) , rectSrc = '--button-rect';
if (!rect) { rect = toRect(config.button_rect); if (rect) rectSrc = `endcard config (${cfgSrc})`; }
if (!rect) {
  const hit = findClassTime(video, start, cls);
  const bb = hit ? classBBox(video, hit.t, cls) : null;
  if (bb) { rect = [bb.x, bb.y, bb.w, bb.h]; rectSrc = `ديتكت (${bb.n}px ${cls.label} @${hit.t.toFixed(2)}s)`; }
}
if (!rect) {
  console.log(`FAIL  ٠) مستطيل الزرار  —  ملقاش الزرار ${cls.label} جوه الكارت. مرّر --button-rect أو حط button_rect في endcard.json`);
  console.log('\nالأزرار مرفوضة — 1 شرط');
  process.exit(1);
}

const W = 1080;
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
const longestRun = (pred, pool = samples) => {
  let best = {len: 0, from: -1, to: -1}, cur = {len: 0, from: -1, to: -1};
  for (let i = 0; i < pool.length; i++) {
    const c = pool[i].c, prev = pool[i - 1]?.c;
    const close = !prev || c.every((v, k) => Math.abs(v - prev[k]) <= 12);
    if (pred(c) && close) {
      if (cur.len === 0) cur.from = i;
      cur.len++; cur.to = i;
      if (cur.len > best.len) best = {...cur};
    } else if (!pred(c)) { cur = {len: 0, from: -1, to: -1}; }
    else { cur = {len: 1, from: i, to: i}; if (best.len === 0) best = {...cur}; }
  }
  if (best.len === 0) return null;
  return {len: best.len, sample: pool[Math.floor((best.from + best.to) / 2)], fromT: pool[best.from].t, toT: pool[best.to].t};
};

const redRun = longestRun(isRed);
// الحالة الرمادية معناها «بعد الضغط» — البحث عنها يبدأ بعد آخر عيّنة حمراء، مش أي رمادي في الكادر
const greyRun = redRun ? longestRun(isGrey, samples.filter((s) => s.t > redRun.toT)) : null;
const redStable = !!redRun && redRun.len >= 2;
const greyStable = !!greyRun && greyRun.len >= 2;
const firstRed = redRun?.sample ?? null;
const lastGrey = greyRun?.sample ?? null;

const fmt = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2,'0')).join('')}`;
const rows = [
  ['١) زرار أحمر قبل الضغط', !!firstRed && redStable, firstRed ? `${fmt(firstRed.c)} @${firstRed.t.toFixed(2)}s · هضبة ${redRun.len} عيّنة` : 'مالقاش أحمر'],
  ['٢) زرار رمادي بعد الضغط', !!lastGrey && greyStable, lastGrey ? `${fmt(lastGrey.c)} @${lastGrey.t.toFixed(2)}s · هضبة ${greyRun.len} عيّنة` : 'مالقاش رمادي'],
  ['٣) مستطيل الزرار لبند النيون', true, `x ${rect[0]}–${rect[0]+rect[2]} · y ${rect[1]}–${rect[1]+rect[3]} (ERR-V-44) · المصدر: ${rectSrc}`],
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
