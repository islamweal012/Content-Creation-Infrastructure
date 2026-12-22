#!/usr/bin/env node
// بند word_timestamps (٢٢ ديسمبر ٢٠٢٦، قرار ٣٨٣) — التفريغ لازم يكون بكلمات موقّتة سليمة.
// السبب: كل بنود الكابشن بتقارن نصوص؛ لو التفريغ نفسه مفيهوش توقيتات كلمات سليمة، المقارنة بتنهار
// من غير ما حد ياخد باله. البند ده بيحمي المدخل اللي البنود التانية بتعتمد عليه.
// الاستخدام: node qa/word_timestamps.mjs --transcript t.json [--video f.mp4]
// الخروج: 0 = PASS · 1 = FAIL · 3 = مش منطبق (مفيش تفريغ)
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const arg = (k, d = null) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const TR = arg('--transcript'), VIDEO = arg('--video');
if (!TR) { console.log('مش منطبق  — مفيش --transcript'); process.exit(3); }
if (!fs.existsSync(TR)) { console.error('word_timestamps: FAIL — ملف التفريغ مش موجود: ' + TR); process.exit(1); }

let j = null;
try { j = JSON.parse(fs.readFileSync(TR, 'utf8')); }
catch (e) { console.error('word_timestamps: FAIL — التفريغ مش JSON صالح: ' + e.message.slice(0, 80)); process.exit(1); }

const words = (j.words || []).map((w) => ({ w: String(w.word ?? w.w ?? '').trim(), s: Number(w.start ?? w.s), e: Number(w.end ?? w.e) }));
if (!words.length) { console.error('word_timestamps: FAIL — التفريغ مفيهوش words[] موقّتة'); process.exit(1); }

const bad = [];
let overlap = 0, maxGap = 0;
for (let i = 0; i < words.length; i++) {
  const x = words[i];
  if (!Number.isFinite(x.s) || !Number.isFinite(x.e)) bad.push(`كلمة ${i + 1} «${x.w}» توقيتها مش رقم`);
  else if (!(x.e > x.s)) bad.push(`كلمة ${i + 1} «${x.w}» نهايتها ≤ بدايتها`);
  if (i) {
    const p = words[i - 1];
    if (Number.isFinite(p.e) && Number.isFinite(x.s)) {
      if (x.s < p.e - 0.02) overlap++;
      const g = x.s - p.e;
      if (g > maxGap) maxGap = g;
    }
  }
}
if (overlap) bad.push(`${overlap} كلمة بتتداخل مع اللي قبلها`);
if (words[0].s < -0.05) bad.push(`أول كلمة بتوقيت سالب (${words[0].s})`);

let dur = null;
if (VIDEO && fs.existsSync(VIDEO)) {
  try {
    dur = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', VIDEO], { encoding: 'utf8' }).trim());
  } catch { dur = null; }
}
const lastEnd = words[words.length - 1].e;
if (dur && Number.isFinite(lastEnd) && lastEnd < dur - 8) bad.push(`آخر كلمة عند ${lastEnd.toFixed(2)}s والمقطع ${dur.toFixed(2)}s — ${(dur - lastEnd).toFixed(1)}s من غير كلمات`);
if (!j.audio_sha256) bad.push('مفيش audio_sha256 (التفريغ مش مربوط ببصمة الصوت)');

const model = j.model || j.provider || 'مش معلن';
console.log(`word_timestamps: ${words.length} كلمة · الموديل ${model} · بصمة الصوت ${String(j.audio_sha256 || '').slice(0, 12) || 'ناقصة'} · أطول فجوة ${maxGap.toFixed(2)}s`);
if (bad.length) {
  bad.slice(0, 8).forEach((b) => console.log('  · ' + b));
  console.log(`FAIL — ${bad.length} مشكلة في توقيتات الكلمات`);
  process.exitCode = 1;
} else {
  console.log('PASS — التوقيتات سليمة ومترابطة ببصمة الصوت');
}
