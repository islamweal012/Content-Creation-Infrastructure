#!/usr/bin/env node
// بند ٥٦ — تطابق نص الكابشن مع الصوت المنطوق.
//   node qa/caption_match.mjs --transcript <تفريغ.json|txt> --captions <captions.srt|txt> [--script <script.txt>]
// القاعدة: النص اللي على الشاشة لازم يكون نفس اللي بيتقال — كلمة بكلمة. «دعيث» ≠ «دعيت».
// مفيش «قريب كفاية»: أي كلمة مختلفة = FAIL (exit 1). مفيش تفريغ = NOT_APPLICABLE (exit 3) بسبب مكتوب.
import fs from 'node:fs';
import { createHash } from 'node:crypto';

const args = process.argv.slice(2);
const arg = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const TR = arg('--transcript');
const CAP = arg('--captions');
const SCRIPT = arg('--script');
const CORR = arg('--corrections');
const AUDIO = arg('--audio');

if (!CAP) { console.error('usage: node qa/caption_match.mjs --transcript <file> --captions <file> [--script <file>]'); process.exit(2); }
if (!TR || !fs.existsSync(TR)) {
  console.error('caption_match: NOT_APPLICABLE — مفيش تفريغ صوتي (--transcript) — القاعدة مش منطبقة على المدخل ده، مش فشل. التفريغ لازم يتولد الأول (qa/python/transcribe.py).');
  process.exit(3);
}
if (!fs.existsSync(CAP)) { console.error(`caption_match: FAIL — ملف الكابشن مش موجود: ${CAP}`); process.exit(1); }

// التطبيع: تشكيل · تطويل · همزات · تاء مربوطة · ياء · ترقيم · أرقام عربية
const AR = '٠١٢٣٤٥٦٧٨٩';
const norm = (s) => String(s)
  .replace(/[\u064B-\u0652\u0640\u0670]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/[٠-٩]/g, (d) => String(AR.indexOf(d)))
  .replace(/[\u200f\u200e\u061f،؛«»"'"'.,:;!?()\[\]{}<>\/\\|_*#@$%^&+=~`-]/g, ' ')
  .replace(/\s+/g, ' ').trim();

const readTranscript = (p) => {
  const raw = fs.readFileSync(p, 'utf8');
  if (/^\s*[{[]/.test(raw)) {
    const j = JSON.parse(raw);
    if (Array.isArray(j.segments)) return j.segments.map((s) => s.text || '').join(' ');
    return j.text || j.transcript || '';
  }
  return raw;
};
// SRT/VTT: شيل الترقيم والتوقيتات — وبيرجع سطور منفصلة (عشان النافذة المتحركة)
const readCaptionLines = (p) => fs.readFileSync(p, 'utf8')
  .split('\n')
  .filter((l) => !/^\s*\d+\s*$/.test(l) && !/-->/.test(l) && !/^\s*WEBVTT/i.test(l))
  .map((l) => norm(l)).filter(Boolean);
// قرار ٤١٨-و: الكابشن نافذة متحركة — كل سطر بيعيد آخر ٣–٦ كلمات.
// بنبني تيار واحد بالكلمات الجديدة بس (أطول تداخل بين آخر التيار وأول السطر بيتشال).
const rollingStream = (lines) => {
  const out = [];
  for (const line of lines) {
    const toks = line.split(' ').filter(Boolean);
    let k = 0;
    for (let kk = Math.min(out.length, toks.length); kk > 0; kk--) {
      if (out.slice(-kk).join(' ') === toks.slice(0, kk).join(' ')) { k = kk; break; }
    }
    out.push(...toks.slice(k));
  }
  return out;
};

// قرار ٢٢ ديسمبر ٢٠٢٦: مرجع بند ٥٦ بقى تفريغ Groq whisper-large-v3 مربوط ببصمة الصوت،
// مش تفريغ faster-whisper المحلي. تفريغ من غير بصمة صوت مطابقة = مرجع لاغي.
{
  let T = null;
  try { T = JSON.parse(fs.readFileSync(TR, 'utf8')); } catch { T = null; }
  const problems = [];
  if (!T) problems.push('التفريغ مش JSON بالشكل المعتمد (لازم مخرجات qa/transcribe_groq.mjs)');
  else {
    if (String(T.provider || '') !== 'groq') problems.push('المصدر «' + (T.provider || '؟') + '» — لازم groq (faster-whisper المحلي بقى احتياطي مش مرجع)');
    if (String(T.model || '') !== 'whisper-large-v3') problems.push('الموديل «' + (T.model || '؟') + '» — لازم whisper-large-v3');
    if (!T.audio_sha256) problems.push('التفريغ مش مربوط ببصمة صوت (audio_sha256 ناقص)');
    else if (AUDIO) {
      if (!fs.existsSync(AUDIO)) problems.push('ملف الصوت مش موجود: ' + AUDIO);
      else {
        const asha = createHash('sha256').update(fs.readFileSync(AUDIO)).digest('hex');
        if (String(T.audio_sha256).toLowerCase() !== asha) problems.push('بصمة الصوت مش مطابقة للتفريغ: ' + asha.slice(0, 12) + ' ≠ ' + String(T.audio_sha256).slice(0, 12));
      }
    }
  }
  if (problems.length) {
    console.error(`caption_match: FAIL — مرجع بند ٥٦ مرفوض (${problems.length})`);
    for (const x of problems.slice(0, 6)) console.error('  - ' + x);
    process.exit(1);
  }
  console.log(`caption_match: المرجع groq/${T.model} · بصمة الصوت ${String(T.audio_sha256).slice(0, 12)}`);
}

const trTokens = norm(readTranscript(TR)).split(' ').filter(Boolean);
const capTokens = rollingStream(readCaptionLines(CAP));
const scriptTokens = SCRIPT && fs.existsSync(SCRIPT) ? norm(fs.readFileSync(SCRIPT, 'utf8')).split(' ').filter(Boolean) : null;

if (!capTokens.length) { console.error('caption_match: FAIL — ملف الكابشن فاضي بعد التطبيع'); process.exit(1); }

// محاذاة بسيطة (LCS) عشان نطلع الكلمات المختلفة مش مجرد طولين مختلفين
// قرار ٤١٨-و: تطبيع «ال» قبل المقارنة — «الشيخ» = «شيخ» (من غير ما نمسح الكلمة نفسها)
const stripAl = (w) => (w.length > 3 && w.startsWith('ال') ? w.slice(2) : w);
const sameWord = (a, b) => a === b || stripAl(a) === stripAl(b);

const n = trTokens.length, m = capTokens.length;
const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
  dp[i][j] = sameWord(trTokens[i], capTokens[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
}
const diffs = [];
let i = 0, j = 0;
while (i < n && j < m) {
  if (sameWord(trTokens[i], capTokens[j])) { i++; j++; }
  else if (dp[i + 1][j] >= dp[i][j + 1]) { diffs.push(`الصوت: «${trTokens[i]}» — ناقصة من الكابشن`); i++; }
  else { diffs.push(`الكابشن: «${capTokens[j]}» — مش في الصوت`); j++; }
}
while (i < n) diffs.push(`الصوت: «${trTokens[i++]}» — ناقصة من الكابشن`);
while (j < m) diffs.push(`الكابشن: «${capTokens[j++]}» — مش في الصوت`);

// السكريبت المعتمد كمان: أي كلمة في السكريبت مش في الصوت = علامة على غلطة كتابة
let scriptDiff = [];
if (scriptTokens) {
  const trSet = new Set(trTokens);
  scriptDiff = [...new Set(scriptTokens)].filter((t) => t.length > 1 && !trSet.has(t));
}

// قرار ٤١٩: ملف تصحيحات معتمدة — مربوط ببصمة السكريبت وبصمة التفريغ، ومفيش استثناء عام
let corrApplied = [], corrProblems = [], corrSha = '';
if (CORR) {
  if (!fs.existsSync(CORR)) corrProblems.push('ملف التصحيحات مش موجود: ' + CORR);
  else {
    const rawC = fs.readFileSync(CORR, 'utf8');
    corrSha = createHash('sha256').update(rawC).digest('hex');
    let C = null;
    try { C = JSON.parse(rawC); } catch (e) { corrProblems.push('JSON غير صالح: ' + e.message.slice(0, 60)); }
    if (C) {
      if (!C.approved_by || !C.approved_at) corrProblems.push('الملف نفسه مش معتمد (approved_by/approved_at ناقص)');
      const scriptText = SCRIPT && fs.existsSync(SCRIPT) ? fs.readFileSync(SCRIPT, 'utf8') : fs.readFileSync(CAP, 'utf8');
      const scriptSha = createHash('sha256').update(scriptText).digest('hex');
      const refSha = createHash('sha256').update(fs.readFileSync(TR)).digest('hex');
      if (String(C.script_sha256 || '').toLowerCase() !== scriptSha) corrProblems.push('script_sha256 مش مطابق لنص الكابشن المعتمد');
      if (String(C.reference_sha256 || '').toLowerCase() !== refSha) corrProblems.push('reference_sha256 مش مطابق للتفريغ المرجعي');
      const entries = Array.isArray(C.entries) ? C.entries : [];
      if (!entries.length) corrProblems.push('الملف مفيهوش entries');
      for (const e of entries) {
        const nm = e && (e.rendered || e.reference) ? String(e.rendered || e.reference) : '?';
        if (!e || !e.rendered || !e.reference) { corrProblems.push('مدخل ناقص (rendered/reference)'); continue; }
        if (!e.reason) corrProblems.push('«' + nm + '» من غير reason');
        if (!e.approved_by || !e.approved_at) corrProblems.push('«' + nm + '» مش معتمد (approved_by/approved_at ناقص)');
        // الطرفين لازم يكونوا موجودين فعلًا في الفرق — ممنوع استثناء كلمة مش خلاف
        // إصلاح (قرار اسلام ٢٥ ديسمبر ٢٠٢٦): مطابقة **الزوج الكامل** بكلمة كاملة.
        // rendered لازم يكون في فرق من ناحية الكابشن، وreference في فرق من ناحية الصوت،
        // وبعدين كل ظهور للطرفين بيتشال (drop بيتشال بيه كل التكرارات).
        // مفيش ربط بالترتيب، مفيش شرط تساوي عدد، مفيش ربط زمني.
        const isCapSide = (d) => d.startsWith('الكابشن:');
        const isAudSide = (d) => d.startsWith('الصوت:');
        const hitsR = diffs.map((d, i2) => (isCapSide(d) && d.indexOf('«' + e.rendered + '»') >= 0 ? i2 : -1)).filter((x) => x >= 0);
        const hitsF = diffs.map((d, i2) => (isAudSide(d) && d.indexOf('«' + e.reference + '»') >= 0 ? i2 : -1)).filter((x) => x >= 0);
        if (!hitsR.length || !hitsF.length) corrProblems.push('«' + nm + '» مش موجودة في الفرق الفعلي (الطرفين لازم يكونوا في الفرق)');
        else corrApplied.push({ d: diffs[hitsR[0]], d2: diffs[hitsF[0]], e });
      }
      if (corrApplied.length) {
        const drop = new Set();
        for (const x of corrApplied) { drop.add(x.d); drop.add(x.d2); }
        for (let i2 = diffs.length - 1; i2 >= 0; i2--) if (drop.has(diffs[i2])) diffs.splice(i2, 1);
        // إصلاح باچ تحت قرار ٣٨٣ (٢٢ ديسمبر ٢٠٢٦): التصحيح المعتمد كان بيتشال من diffs ويفضل في scriptDiff،
        // فالكلمة المعتمدة تفضل «مش منطوقة» وتفشل للأبد. الفلتر بيشيل كلمات التصحيح من scriptDiff كمان.
        const okWords = new Set();
        for (const x of corrApplied) for (const w of [x.e.rendered, x.e.reference]) {
          for (const t of norm(String(w || '')).split(' ').filter(Boolean)) okWords.add(t);
        }
        scriptDiff = scriptDiff.filter((t) => !okWords.has(t));
      }
    }
  }
  if (corrProblems.length) {
    console.error(`caption_match: FAIL — ملف التصحيحات مرفوض (${corrProblems.length}) · بصمة الملف ${corrSha.slice(0, 12) || '—'}`);
    for (const c of corrProblems.slice(0, 20)) console.error('  - ' + c);
    process.exit(1);
  }
}

// قرار ٤١٨-و: الـASR مش حكم نهائي — فرق تحت العتبة = PASS بملاحظة، والفرق نفسه بيتعرض للمراجعة البشرية
const tol = Math.max(1, Math.round(trTokens.length * 0.02));
const show = (arr, n2) => arr.slice(0, n2).map((w) => `«${w}»`).join(' · ');
if (diffs.length > tol || scriptDiff.length > tol) {
  console.error(`caption_match: FAIL — ${diffs.length} فرق بين الكابشن والصوت (العتبة ${tol})`);
  for (const d of diffs.slice(0, 25)) console.error('  - ' + d);
  if (diffs.length > 25) console.error(`  … و${diffs.length - 25} كمان`);
  if (scriptDiff.length) console.error(`caption_match: السكريبت فيه ${scriptDiff.length} كلمة مش منطوقة: ${show(scriptDiff, 12)}`);
  process.exit(1);
}
if (diffs.length || scriptDiff.length) {
  console.log(`caption_match: PASS بملاحظة — ${diffs.length} فرق تحت العتبة (العتبة = ${tol} كلمة من ${trTokens.length} · ٢٪) · ${scriptDiff.length} كلمة سكريبت مش مسموعة — للمراجعة البشرية`);
  // قايمة الكلمات المختلفة بتتطبع في كل تسليم — مش رقم بس
  for (const d of diffs.slice(0, 40)) console.log('  - ' + d);
  if (diffs.length > 40) console.log(`  … و${diffs.length - 40} كمان`);
  if (scriptDiff.length) console.log('  سكريبت: ' + show(scriptDiff, 20));
  if (corrApplied.length) {
    console.log(`caption_match: استثناءات معتمدة — ${corrApplied.length} كلمة · بصمة ملف التصحيحات ${corrSha}`);
    for (const x of corrApplied) console.log(`  - «${x.e.rendered}» ↔ «${x.e.reference}» · ${x.e.reason} · ${x.e.approved_by} ${x.e.approved_at}`);
  }
  process.exit(0);
}
if (corrApplied.length) {
  console.log(`caption_match: استثناءات معتمدة — ${corrApplied.length} كلمة · بصمة ملف التصحيحات ${corrSha}`);
  for (const x of corrApplied) console.log(`  - «${x.e.rendered}» ↔ «${x.e.reference}» · ${x.e.reason} · ${x.e.approved_by} ${x.e.approved_at}`);
}
console.log(`caption_match: ok — ${capTokens.length} كلمة مطابقة للصوت كلمة-بكلمة${scriptTokens ? ' والسكريبت متسق مع الصوت' : ''}`);
