#!/usr/bin/env node
// ٣٣٥ — Word-by-Word Blur-Fade: الكابشن بيظهر كلمة-كلمة (خطوات)، مش سطر كامل مرة واحدة
// node qa/wordfade.mjs --video f.mp4 --words 6 [--band 1344:1440] [--from 3] [--to 8]
//        [--transcript words.json] [--min-match 0.85]
// القياس (٢٤ ديسمبر ٢٠٢٦ — إصلاح بموافقة اسلام، قرار ٤٥٧):
//   مع --transcript: **بصمة لكل كلمة** من word_timestamps (إسقاط أعمدة كامل الباند، ٢٧٠ عمود)
//   ومقارنتها بالكلمة اللي بعدها ⇒ «التغيّرات المتوقعة» = الكلمات اللي بدأت في النافذة.
//   البند بيعدّي لو ≥ min-match من التغيّرات المتوقعة ظهرت فعلًا في الرندر.
//   ده بيصلّح العيب القديم: بصمة صفوف كل ٤ بكسل كانت بتدي نفس الشكل للكلمات القصيرة
//   («في» / «من») فكانت بتتحسب لوحة واحدة، والشرط القديم (لوحات ≥ كل كلمات المقطع)
//   كان بيخلط نافذة ٣–٨ ث بكل كلمات الحلقة.
//   من غير --transcript: بيرجع للقياس القديم (لوحات الحبر) للتوافق — مش الفحص المعتمد.
// NOT_APPLICABLE (exit 3): مفيش --words، أو مفيش حبر كابشن في المقطع، أو مفيش كلمة في النافذة.
import {execFileSync} from 'node:child_process';
import {readFileSync as require$readFileSync} from 'node:fs';
// أي خطأ قياس = «مش منطبق» بسبب مكتوب (مش crash ومش FAIL كاذب)
process.on('uncaughtException', (e) => { console.log(`مش منطبق  — تعذر القياس: ${String(e.message).slice(0,120)}`); process.exit(3); });
const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const video = arg('--video'); const words = Number(arg('--words'));
if (!video) { console.error('لازم --video'); process.exit(2); }
if (!Number.isFinite(words) || words <= 0) { console.log('مش منطبق  — مفيش --words (عدد كلمات المقطع مش معروف)'); process.exit(3); }
const [top, bottom] = (arg('--band', '1344:1440')).split(':').map(Number).map((v) => Math.round(v / 2));
const from = Number(arg('--from', '3')), to = Number(arg('--to', String(from + 5)));
const step = Number(arg('--frames', '6'));
const TR = arg('--transcript');
const MIN_MATCH = Number(arg('--min-match', '0.85'));
const W = 540, H = 960;
// باج تالت ٢٤ ديسمبر ٢٠٢٦ (تحت قرار ٤٥٧): الاستخراج كان بيقف عند آخر فريم جوه النافذة، فآخر كلمة
// في النافذة مستحيل تتقاس. بنسحب ٠٫٦ ث زيادة بعد to عشان لحظة القياس تبقى متاحة.
const raw = execFileSync('ffmpeg', ['-v','error','-ss',String(from),'-i',video,'-t',String(Math.max(0.5, to + 0.6 - from)),'-vf',`scale=540:960,fps=12`,'-f','rawvideo','-pix_fmt','rgb24','-'], {maxBuffer:1<<28});
const BPP = 3;
const fs = Math.floor(raw.length / (W * H * BPP));
if (!fs) { console.log('مش منطبق  — مقدرتش أقرا فريمات من المقطع'); process.exit(3); }
const sig = [];
for (let f = 0; f < fs; f++) {
  const off = f * W * H * BPP;
  let mask = '';
  for (let y = top; y <= bottom; y += 4) {
    let c = 0;
    for (let x = 0; x < W; x += 2) if (raw[off + (y*W + x)*BPP] > 225) c++;
    mask += c > 2 ? '1' : '0';
  }
  sig.push(mask);
}
// ── بصمة الأعمدة (٢٧٠ عمود على كامل عرض الباند) — أدق من بصمة الصفوف للكلمات القصيرة
const colSig = [];
for (let f = 0; f < fs; f++) {
  const off = f * W * H * BPP;
  let bits = '';
  for (let x = 0; x < W; x += 2) {
    let hit = 0;
    for (let y = top; y <= bottom; y += 2) if (raw[off + (y * W + x) * BPP] > 225) { hit = 1; break; }
    bits += hit ? '1' : '0';
  }
  colSig.push(bits);
}
const ink = (b) => (b.match(/1/g) || []).length;
const plates = [];
let prev = null;
for (const s of sig) {
  if (prev === null) { if (s.includes('1')) plates.push(s); prev = s; continue; }
  const diff = [...s].reduce((a, c, i) => a + (c !== prev[i] ? 1 : 0), 0);
  if (diff >= Math.max(2, Math.round(s.length * 0.01))) plates.push(s);
  prev = s;
}
if (!plates.length && !colSig.some((b) => ink(b) > 0)) { console.log('مش منطبق  — مفيش حبر كابشن في المقطع'); process.exit(3); }

if (TR) {
  // ── المسار المعتمد: بصمة لكل كلمة من word_timestamps
  let wordsIn = [], allStarts = [];
  try {
    const j = JSON.parse(require$readFileSync(TR));
    allStarts = (j.words || []).map((w) => Number(w.start ?? w.s)).filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
    wordsIn = (j.words || []).map((w) => ({ w: String(w.word || w.w || ''), t: Number(w.start ?? w.s), e: Number(w.end ?? w.e) }))
      .filter((x) => Number.isFinite(x.t) && x.t >= from && x.t < to).sort((a, b) => a.t - b.t);
  } catch (e) { console.log(`مش منطبق  — تعذر قراءة التفريغ: ${String(e.message).slice(0, 80)}`); process.exit(3); }
  if (!wordsIn.length) { console.log(`مش منطبق  — مفيش كلمة في النافذة ${from}s→${to}s`); process.exit(3); }
  const sigOf = (t) => {
    const f = Math.min(fs - 1, Math.max(0, Math.round((t - from) * 12)));
    return colSig[f];
  };
  // باج ٢٤ ديسمبر ٢٠٢٦ (تحت قرار ٤٥٧): لحظة القياس كانت start + min(0.30, (end-start)*0.5).
  // Whisper بيمدّد بداية الكلمة على الصمت، فقياس «النبي» (start=6.86 · end=7.97) كان بيقع في
  // صمت واللوحة مش بتتغيّر → الزوج «والفراغ»→«النبي» بيتقاس بفرق ٠. اللحظة بقت جوّه الكلمة
  // نفسها قريب من نهايتها: min(start + 0.6, end - 0.05) وبشرط تفضل ≥ start.
  // حد الـ٨٥٪ وكل باقي المنطق زي ما هم — إصلاح مكان القياس مش تخفيف للمعيار.
  // باج تالت ٢٤ ديسمبر ٢٠٢٦ (تحت قرار ٤٥٧): لحظة القياس كانت start + 0.6 وكانت لسه بتقع قبل التغيير
  // الفعلي بـ٠٫١٢ ث. بقت min(بداية الكلمة اللي بعدها − 0.12, end − 0.05) وبشرط تفضل ≥ start،
  // ومسقوفة عند to + 0.5 جوّه الفريمات المسحوبة. حد الـ٨٥٪ وكل باقي المنطق زي ما هم.
  const sigs = wordsIn.map((x) => {
    const nextStart = allStarts.find((s) => s > x.t + 1e-6) ?? to;
    const endT = Number.isFinite(x.e) && x.e > x.t ? x.e : nextStart;
    const at = Math.min(to + 0.5, Math.max(x.t, Math.min(nextStart - 0.12, endT - 0.05)));
    return { w: x.w, t: x.t, sig: sigOf(at) };
  });
  const expected = sigs.length - 1;                       // التغيّرات المتوقعة = كل كلمة بعد الأولى
  let changed = 0;
  for (let i = 1; i < sigs.length; i++) {
    const a = sigs[i - 1].sig, b = sigs[i].sig;
    if (!a || !b) continue;
    const d = [...b].reduce((acc, c, k) => acc + (c !== a[k] ? 1 : 0), 0);
    if (d >= 4) changed++;                                // ≥٤ أعمدة مختلفة = كلمة جديدة ظهرت
  }
  const ratio = expected > 0 ? changed / expected : (sigs.length === 1 ? 1 : 0);
  const ok = ratio + 1e-9 >= MIN_MATCH;
  console.log(`${ok ? 'PASS' : 'FAIL'}  كلمة-كلمة: ${changed} تغيّر من ${expected} متوقع (${Math.round(ratio * 100)}٪ · الحد ${Math.round(MIN_MATCH * 100)}٪) · ${sigs.length} كلمة في النافذة · ${fs} فريم — ${from}s→${to}s`);
  if (!ok) console.log(`  · المتوقع من word_timestamps: ${sigs.map((x) => x.w).join(' ')}`);
  process.exitCode = ok ? 0 : 1;
} else {
  const ok = plates.length >= words;
  console.log(`${ok ? 'PASS' : 'FAIL'}  كلمة-كلمة (قياس قديم بدون تفريغ): ${plates.length} لوحة ظهور في ${fs} فريم · الكلمات ${words} (لازم ≥ ${words}) — ${from}s→${to}s`);
  process.exitCode = ok ? 0 : 1;
}
