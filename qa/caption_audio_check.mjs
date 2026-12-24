#!/usr/bin/env node
// ERR-A-26 (مُصلَّح ٢٢ ديسمبر ٢٠٢٦، بموافقة اسلام — قرار ٣٨٣) — الكابشن المحروق مقابل الصوت المنطوق.
// الباج القديم: transcript_check.mjs كان بيقارن ملف السكريبت المعتمد بالتفريغ (نص بنص، set بدون ترتيب،
// مسافة تحرير ≤٢، عتبة ٨٠٪). الكابشن اللي على الشاشة عمره ما دخل المقارنة — فطلع PASS وفيه
// «تباركت يا ذا الجلال» (يا مش منطوقة) و«ثلاث وتلاتين» ×٣ (الصوت: ثلاثة وثلاثين).
// المدخل الإجباري هنا: --render = نص مقروء من الرندر نفسه. ممنوع يتستبدل بملف السكريبت.
// الفكرة: نص الشاشة كله يتلزق في تسلسل واحد، وتفريغ الصوت كله في تسلسل واحد،
// ونعمل محاذاة LCS بالترتيب. أي كلمة على الشاشة مش موجودة في الصوت = تعارض (وموقّتها من الصوت).
// مفيش نوافذ زمنية، فمفيش ضوضاء حدود سطر.
import fs from 'node:fs';
const args = process.argv.slice(2);
const arg = (k, d = null) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const TR = arg('--transcript'), RENDER = arg('--render'), MAXP = Number(arg('--max-print', '12'));
const EXC = arg('--exceptions');   // استثناءات معتمدة (٢٤ ديسمبر ٢٠٢٦ — ERR-A-26)
// ملف الاستثناءات: {schema, approved_by, approved_at, note, entries:[{rendered, reference, reason, approved_by, approved_at}]}
// الملف من غير approved_by = مش معتمد ⇒ يتعامل كأنه مش موجود (FAIL زي دلوقتي).
let EXC_ENTRIES = [];
if (EXC) {
  try {
    const e = JSON.parse(fs.readFileSync(EXC, 'utf8'));
    const okApproved = String(e.approved_by || '').trim().length > 0;
    const okEntries = Array.isArray(e.entries);
    if (!okApproved || !okEntries) console.log(`استثناءات: الملف ${EXC} مش معتمد (approved_by فاضي أو entries مش قايمة) — هيتعامل كأنه مش موجود`);
    else { EXC_ENTRIES = e.entries; console.log(`استثناءات: ${EXC_ENTRIES.length} مدخل معتمد من «${e.approved_by}»${e.approved_at ? ' · ' + e.approved_at : ''}`); }
  } catch (err) { console.log(`استثناءات: تعذّر قراءة ${EXC} (${err.message.slice(0, 60)}) — هيتعامل كأنه مش موجود`); }
}
if (!TR || !RENDER) { console.error('usage: --transcript t.json --render render.txt'); process.exit(2); }
const norm = (s) => String(s)
  .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[ئ]/g, 'ي').replace(/[ؤ]/g, 'و')
  .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
  .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const toks = (s) => norm(s).split(' ').filter(Boolean);

const j = JSON.parse(fs.readFileSync(TR, 'utf8'));
const audio = (j.words || []).map((w) => ({ w: norm(w.word || w.w || ''), t: Number(w.start ?? w.s) })).filter((x) => x.w);
const lines = fs.readFileSync(RENDER, 'utf8').split('\n')
  .map((l) => l.match(/^\s*\[(\d+(?:\.\d+)?)\]\s*(.+)$/))
  .filter(Boolean)
  .map((m) => ({ t: Number(m[1]), text: m[2].trim(), toks: toks(m[2]) }))
  .filter((l) => l.toks.length);
if (!audio.length) { console.error('التفريغ فاضي'); process.exit(2); }
if (!lines.length) { console.log('مش منطبق  — مفيش سطور موقّتة في ملف الرندر'); process.exit(3); }
// نهاية كل سطر = بداية السطر اللي بعده (وآخر سطر + ٣ ث) — محتاجة لمطابقة الاستثناءات.
lines.forEach((l, i) => { l.end = i + 1 < lines.length ? lines[i + 1].t : l.t + 3; });

const R = [];
lines.forEach((l) => l.toks.forEach((w, i) => R.push({ w, line: l, idx: i })));
const A = audio;
const n = R.length, m = A.length;
const d = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
for (let i = 1; i <= n; i++) for (let k = 1; k <= m; k++) {
  d[i][k] = R[i - 1].w === A[k - 1].w ? d[i - 1][k - 1] + 1 : Math.max(d[i - 1][k], d[i][k - 1]);
}
const keepR = new Set(), keepA = new Set();
let i = n, k = m;
while (i > 0 && k > 0) {
  if (R[i - 1].w === A[k - 1].w) { keepR.add(i - 1); keepA.add(k - 1); i--; k--; }
  else if (d[i - 1][k] >= d[i][k - 1]) i--; else k--;
}
const screenOnly = [], audioOnly = [];
R.forEach((r, idx) => { if (!keepR.has(idx)) screenOnly.push(r); });
A.forEach((a, idx) => { if (!keepA.has(idx)) audioOnly.push(a); });

console.log(`caption_audio_check: ${lines.length} سطر شاشة (${n} كلمة) · ${m} كلمة منطوقة · محاذاة LCS`);
const conf = screenOnly.filter((x) => !/^\d+$/.test(x.w));
console.log(`تعارضات: ${screenOnly.length} كلمة على الشاشة مش منطوقة (منها ${conf.length} كلمة نص، والباقي أرقام اتكتبت رقمًا في التفريغ) · ${audioOnly.length} كلمة منطوقة مش على الشاشة`);
conf.slice(0, MAXP).forEach((x) => {
  const near = A.reduce((best, a) => (Math.abs(a.t - x.line.t) < Math.abs(best.t - x.line.t) ? a : best), A[0]);
  console.log(`  · «${x.w}» على الشاشة عند ${x.line.t.toFixed(2)}s — أقرب كلمة منطوقة «${near.w}» عند ${near.t.toFixed(2)}s · السطر: «${x.line.text}»`);
});
if (conf.length > MAXP) console.log(`  … و${conf.length - MAXP} كلمة كمان`);
// ── استثناءات معتمدة: الزوج (rendered/reference) اللي في الملف المعتمد يبقى WARN مش FAIL
const normOne = (x) => norm(String(x || ''));
const excused = [], still = [];
// باج ٢٤ ديسمبر ٢٠٢٦ (تحت قرار ٤٥٧): المطابقة كانت بتقارن الزوج المعتمد بأقرب كلمة منطوقة
// لبداية السطر بس. سطر «بالرخيص ومشي فرحان» بدايته 20.38 وأقرب كلمة «بالرخيص» 20.10، فالمدخل
// «ومشي»←«ومش» (٢١٫٠٢) مكانش بيتمطّق وبيطلع FAIL مع إنه معتمد. البحث بقى على أي كلمة منطوقة
// جوه نفس السطر (بدايته ← نهايته + هامش ٢ ث). المعيار زي ما هو: تطابق تام بعد التطبيع — مفيش ترخية.
// باج تالت ٢٤ ديسمبر ٢٠٢٦ (تحت قرار ٤٥٧): الهامش كان على الناحية اليمين بس، والكلمة المنطوقة
// ممكن تكون قبل بداية السطر بلحظة (السطر «هتصرفها» 49.269 والصوت «حتصرفها» 49.22). الهامش بقى
// ٢ ث على الناحيتين: [line.t − ٢ ، line.end + ٢].
const LINE_MARGIN = 2.0;
conf.forEach((x) => {
  const near = A.reduce((best, a) => (Math.abs(a.t - x.line.t) < Math.abs(best.t - x.line.t) ? a : best), A[0]);
  const cands = A.filter((a) => a.t >= x.line.t - LINE_MARGIN && a.t <= x.line.end + LINE_MARGIN);
  let hit = null, ref = near;
  for (const e of EXC_ENTRIES) {
    if (normOne(e.rendered) !== x.w) continue;
    const m = cands.find((a) => normOne(a.w) === normOne(e.reference));
    if (m) { hit = e; ref = m; break; }
  }
  if (hit) excused.push({ x, near: ref, reason: String(hit.reason || 'بدون سبب مكتوب'), by: String(hit.approved_by || '') });
  else still.push({ x, near });
});
excused.forEach(({ x, near, reason }) => {
  console.log(`  · WARN «${x.w}» ← «${near.w}» عند ${x.line.t.toFixed(2)}s — مستثنى باعتماد — ${reason}`);
});
if (excused.length) console.log(`استثناءات معتمدة: ${excused.length} من ${conf.length} تعارض`);
if (still.length) {
  console.log(`FAIL — ${still.length} كلمة على الشاشة مش منطوقة (من غير استثناء معتمد)`);
  process.exitCode = 1;
} else if (excused.length) {
  console.log(`WARN — كل التعارضات (${excused.length}) مستثناة باعتماد`);
  process.exitCode = 4;
} else {
  console.log('PASS — كل كلمة على الشاشة منطوقة');
  process.exitCode = 0;
}
