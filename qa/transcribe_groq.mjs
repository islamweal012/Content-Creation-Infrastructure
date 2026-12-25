#!/usr/bin/env node
// توقيتات الكلمات من Groq (قرار ٢٣١ · قرار ٣٥٢) — المصدر الأساسي للتوقيت، مش اليد.
//   node qa/transcribe_groq.mjs --audio ep.wav --out ep.transcript.json [--srt ep.srt] [--ass ep.ass]
// Groq هو المسار الرسمي الوحيد للتفريغ (قرار اسلام ٢٢ ديسمبر).
// faster-whisper احتياطي طارئ **بس** لو Groq وقع — ومقفول افتراضيًا: لازم --fallback local صريح.
// المخرجات بتحمل SHA-256 للصوت اللي اتحوّل، عشان أي تفريغ قديم يبقى لاغي لما الصوت يتغير.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const arg = (k, d = null) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const AUDIO = arg('--audio');
const OUT = arg('--out');
const SRT = arg('--srt');
const ASS = arg('--ass');
const MODEL = arg('--model', 'whisper-large-v3');
const LANG = arg('--language', 'ar');
const FALLBACK = arg('--fallback', 'none');   // احتياطي طارئ بس — لازم تفعّله بنفسك
const MAXW = Number(arg('--max-words', '4'));
const OFFSET = Number(arg('--offset', '0'));   // زحزحة كل الكابشن دفعة واحدة (مثال: طول الهوك ٢٫٩٢٠)      // قرار ٣٢٧: تقسيم ٢–٤ كلمات
const KEYFILE = arg('--key-file', `${process.env.HOME}/.vault/groq-api-key-36f4dc/password`);
// prompt مصري مختصر (تقرير التشخيص ٢٥ ديسمبر ٢٠٢٦): Groq بيرفع دقة التفريغ لما يعرف اللهجة.
// المصدر الوحيد للمفردات هو Library/egyptian-lexicon.json — مفيش قائمة مكتوبة بالإيد هنا،
// والـprompt بيتسجل في ملف التفريغ عشان أي تفريغ يبقى معروف اتعمل بأي prompt.
const LEXICON = arg('--lexicon', 'Library/egyptian-lexicon.json');
const NO_PROMPT = arg('--no-prompt') !== null;
function egyptianPrompt(path) {
  try {
    const L = JSON.parse(fs.readFileSync(path, 'utf8'));
    const terms = [...Object.keys(L.phrase_map || {}), ...Object.keys(L.colloquial_map || {})];
    const uniq = [...new Set(terms)].slice(0, 14);
    return `عامية مصرية (لهجة القاهرة)، مش فصحى. كلمات زي: ${uniq.join('، ')}`.slice(0, 220);
  } catch (e) {
    console.error(`⚠ مفيش lexicon مقروء (${path}): ${String(e.message).split('\n')[0]} — التفريغ بدون prompt`);
    return null;
  }
}
const PROMPT = NO_PROMPT ? null : (arg('--prompt') || egyptianPrompt(LEXICON));
// خط الـASS: Cairo Black ناقصه أشكال Presentation Forms فمسار libass بيرسم مربعات (قرار ٣٨٦)
// فالحروق على libass بـNoto Kufi · الإنتاج بيسحب الكابشن بـPIL + harfbuzz على Cairo Black
const FONT = arg('--font', 'Noto Kufi Arabic');
const SIZE = Number(arg('--size', '78'));
const MARGINV = Number(arg('--margin-v', '288'));  // آخر بيكسل ≤ ١٦٣٢ (قرار ٣٢٧): ١٩٢٠ − ٢٨٨
const WHITE = 'FFFFFF', GOLD = 'E8C15A';           // قرار ٣٢٧ (RGB)
// ASS بيكتب اللون &HBBGGRR — لازم نقلب R و B وإلا الذهبي يطلع أزرق والمقياس مايشوفهوش
const assColor = (rgb) => `${rgb.slice(4, 6)}${rgb.slice(2, 4)}${rgb.slice(0, 2)}`;

if (!AUDIO || !OUT) {
  console.error('usage: node qa/transcribe_groq.mjs --audio <file> --out <transcript.json> [--srt f.srt] [--ass f.ass]');
  process.exit(2);
}
if (!fs.existsSync(AUDIO)) { console.error(`مفيش ملف صوت: ${AUDIO}`); process.exit(2); }

const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const audioSha = sha(AUDIO);
const dur = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', AUDIO], { encoding: 'utf8' }).trim());

// ── ١) Groq
async function groq() {
  const key = (process.env.GROQ_API_KEY || fs.readFileSync(KEYFILE, 'utf8')).trim();
  if (!key) throw new Error('مفيش مفتاح Groq');
  const fd = new FormData();
  fd.append('file', new Blob([fs.readFileSync(AUDIO)]), AUDIO.split('/').pop());
  fd.append('model', MODEL);
  fd.append('language', LANG);
  if (PROMPT) fd.append('prompt', PROMPT);
  fd.append('response_format', 'verbose_json');
  fd.append('timestamp_granularities[]', 'word');
  fd.append('timestamp_granularities[]', 'segment');
  const r = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: fd,
  });
  const txt = await r.text();
  if (!r.ok) throw new Error(`Groq ${r.status}: ${txt.slice(0, 300)}`);
  return { provider: 'groq', model: MODEL, data: JSON.parse(txt) };
}

// ── ٢) faster-whisper محلي (احتياطي بس)
function localWhisper() {
  const py = `
import json,sys
from faster_whisper import WhisperModel
m=WhisperModel("small", device="cpu", compute_type="int8")
segs,info=m.transcribe(sys.argv[1], language="ar", word_timestamps=True, vad_filter=False)
out={"segments":[],"words":[]}
for s in segs:
    out["segments"].append({"start":s.start,"end":s.end,"text":s.text})
    for w in (s.words or []):
        out["words"].append({"word":w.word,"start":w.start,"end":w.end})
print(json.dumps(out,ensure_ascii=False))
`;
  const raw = execFileSync('python3', ['-c', py, AUDIO], { encoding: 'utf8', maxBuffer: 1 << 28 });
  return { provider: 'faster-whisper', model: 'small', data: JSON.parse(raw) };
}

let res;
try {
  res = await groq();
} catch (e) {
  if (FALLBACK === 'none') { console.error(`Groq فشل: ${e.message}`); process.exit(4); }
  console.error(`⚠ احتياطي طارئ: Groq فشل (${e.message}) — بنروح لـfaster-whisper المحلي. ده مش المسار الرسمي.`);
  try { res = localWhisper(); } catch (e2) {
    console.error(`faster-whisper مش متاح كمان: ${String(e2.message).split('\n')[0]}`);
    console.error('مفيش تفريغ — caption_match هيطلع NOT_APPLICABLE (exit 3) ومينفعش رندر من غير توقيت.');
    process.exit(4);
  }
}

const d = res.data;
const words = (d.words || []).map((w) => ({
  w: String(w.word ?? w.text ?? '').trim(),
  start: +Number(w.start).toFixed(3),
  end: +Number(w.end).toFixed(3),
})).filter((w) => w.w);
const segments = (d.segments || []).map((s) => ({ start: +Number(s.start).toFixed(3), end: +Number(s.end).toFixed(3), text: String(s.text).trim() }));
if (!words.length) { console.error('التفريغ رجع من غير كلمات موقّتة — مينفعش نبني كابشن'); process.exit(5); }

// ── ٢ب) تسوية التداخل: Groq بيرجّع كلمات نهايتها بتعدّي بداية اللي بعدها (٢٧ من ١٢٥ في حلقة حقيقية)
//     وأحيانًا كلمة تبدأ قبل اللي قبلها. بنضمن بدايات متزايدة (فرق ≥٦٠ms) ونهايات مش متداخلة،
//     من غير ما نزحزح بدايات كلمات تانية (مفيش انزياح للصوت).
let nudged = 0, shortened = 0;
for (let i = 1; i < words.length; i++) {
  const minStart = +(words[i - 1].start + 0.06).toFixed(3);
  if (words[i].start < minStart) { words[i].start = minStart; nudged++; }
}
for (let i = 0; i < words.length; i++) {
  const nx = words[i + 1];
  if (nx && words[i].end > nx.start - 0.01) {
    words[i].end = +Math.max(words[i].start + 0.06, nx.start - 0.01).toFixed(3);
    shortened++;
  }
}
const cued = words;

// ── ٢ج) إزاحة ثابتة: الهوك اللي بيتحط قدام الكلام بيزحزح كل الكابشن بنفس المقدار (--offset 2.920)
if (OFFSET) {
  for (const w of words) { w.start = +(w.start + OFFSET).toFixed(3); w.end = +(w.end + OFFSET).toFixed(3); }
  for (const sg of segments) { sg.start = +(sg.start + OFFSET).toFixed(3); sg.end = +(sg.end + OFFSET).toFixed(3); }
}

const transcript = {
  source_audio: AUDIO, audio_sha256: audioSha, audio_duration: dur,
  provider: res.provider, model: res.model, language: LANG, prompt: PROMPT || null,
  generated_at: new Date().toISOString(),
  segments, words,
  normalization: { nudged, shortened, offset: OFFSET },
  text: words.map((w) => w.w).join(' '),
};
fs.writeFileSync(OUT, JSON.stringify(transcript, null, 1) + '\n');

// ── ٣) SRT (لكل سطر ٢–٤ كلمات — قرار ٣٢٧)
const ts = (t) => {
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0').replace('.', ',')}`;
};
const lines = [];
for (let i = 0; i < cued.length; i += MAXW) lines.push(cued.slice(i, i + MAXW));
if (SRT) {
  fs.writeFileSync(SRT, lines.map((ln, i) => `${i + 1}\n${ts(ln[0].start)} --> ${ts(ln[ln.length - 1].end)}\n${ln.map((w) => w.w).join(' ')}\n`).join('\n'));
}

// ── ٤) ASS بكلمة ذهبية (للحرق بـlibass ولقياس caption_order)
const assTime = (t) => {
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  return `${h}:${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`;
};
if (ASS) {
  const head = `[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,${FONT},${SIZE},&H00${assColor(WHITE)},&H000000FF,&H00000000,&H64000000,-1,0,0,0,100,100,0,0,1,5,2,2,60,60,${MARGINV},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;
  const ev = [];
  for (const ln of lines) {
    for (let k = 0; k < ln.length; k++) {
      const start = ln[k].start;
      const end = k + 1 < ln.length ? ln[k + 1].start : ln[ln.length - 1].end;
      if (end <= start) continue;
      // العربي RTL: الترتيب المنطقي زي ما هو، libass بيعرضه من اليمين
      // كل كلمة عليها تاج لون صريح — caption_order بيعرف موضع الكلمة الذهبية من التاجات،
      // والكلمات اللي قبل أول تاج مبتتحسبش (فالسطر لازم يبدأ بتاج)
      const body = ln.map((w, j) => (j === k
        ? `{\\1c&H${assColor(GOLD)}&}${w.w}{\\1c&H${assColor(WHITE)}&}`
        : `{\\1c&H${assColor(WHITE)}&}${w.w}`)).join(' ');
      ev.push(`Dialogue: 0,${assTime(start)},${assTime(end)},Cap,,0,0,0,,${body}`);
    }
  }
  fs.writeFileSync(ASS, head + ev.join('\n') + '\n');
}

console.log(`transcribe: ${res.provider}/${res.model} · ${words.length} كلمة · ${segments.length} جملة · ${dur.toFixed(2)}s · آخر كلمة عند ${words[words.length - 1].end.toFixed(2)}s`);
console.log(`تسوية التداخل: ${nudged} بداية اتزحزحت · ${shortened} نهاية اتقصّرت · مفيش كابشن متداخل`);
console.log(PROMPT ? `prompt مصري: ${PROMPT}` : 'prompt مصري: مفيش (--no-prompt) — التفريغ على الإعداد الافتراضي');
if (OFFSET) console.log(`إزاحة مطبقة: +${OFFSET} ث على كل الكابشن (هوك/مقدمة)`);
console.log(`الصوت SHA-256: ${audioSha}`);
if (SRT) console.log(`SRT: ${SRT}`);
if (ASS) console.log(`ASS: ${ASS} (${lines.length} سطر · خط ${FONT} ${SIZE})`);
