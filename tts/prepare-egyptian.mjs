#!/usr/bin/env node
/**
 * tts/prepare-egyptian.mjs — «نظام المسارين» (Dual-Track Script)
 *
 * display_text: النص الأصلي زي ما هو للشاشة والكابشن وملف الـSRT. السكريبت ده ما بيلمسوش ولا بيعدّله.
 * tts_text:    نسخة محرك الصوت بس — قاموس النطق المصري + حماية النص المنقول + تقطيع النفَس.
 *
 * قواعد (Library/egyptian-lexicon.json · rules):
 *  - أي نص جوّه «...» أو ﴿...﴾ أو "..." يتحمي بالكامل (ما بيتعدلش).
 *  - أي كلمة في religious_protected تتحمي.
 *  - phrase_map الأول، وبعده colloquial_map، بمطابقة الكلمة الكاملة بس.
 *  - الفاصلة قبل علامة التنصيص (pause_before_quote_comma).
 *
 * الاستخدام:
 *   node tts/prepare-egyptian.mjs --in script.json --out prepared.json
 *   node tts/prepare-egyptian.mjs --in script.txt --text-out tts.txt --out prepared.json
 *   node tts/prepare-egyptian.mjs --in script.json --stdout
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const argv = process.argv.slice(2);
const arg = (k, d = null) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : d; };
const has = (k) => argv.includes(k);

const LEX_PATH = arg('--lexicon', path.join(ROOT, 'Library/egyptian-lexicon.json'));
const IN_PATH = arg('--in');
const OUT_PATH = arg('--out');
const TEXT_OUT = arg('--text-out');

if (!IN_PATH && !has('--stdin')) {
  console.error('الاستخدام: node tts/prepare-egyptian.mjs --in <script.json|script.txt> [--out prepared.json] [--text-out tts.txt] [--lexicon path]');
  process.exit(2);
}

const lexicon = JSON.parse(fs.readFileSync(LEX_PATH, 'utf8'));
const RULES = lexicon.rules || {};
const DELIMS = RULES.skip_inside_delimiters || ['«»', '﴿﴾', '""'];
const PAIRS = DELIMS.map((d) => [d[0], d[d.length - 1]]);

// ── قراءة النص ────────────────────────────────────────────────────────────────
function readSource() {
  if (has('--stdin')) return fs.readFileSync(0, 'utf8');
  const raw = fs.readFileSync(IN_PATH, 'utf8');
  if (IN_PATH.endsWith('.json')) {
    const j = JSON.parse(raw);
    if (typeof j === 'string') return j;
    if (typeof j.display_text === 'string') return j.display_text;
    if (Array.isArray(j.lines)) return j.lines.join('\n');
    throw new Error('الـJSON لازم يكون فيه display_text أو lines');
  }
  return raw;
}

const displayText = readSource().replace(/\r\n/g, '\n').trim();
if (!displayText) { console.error('النص فاضي.'); process.exit(1); }

// ── أدوات عربية ──────────────────────────────────────────────────────────────
const MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g; // تشكيل + تطويل
const stripMarks = (s) => s.replace(MARKS, '');
const norm = (s) => stripMarks(s).replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
const WORD_RE = /[\p{L}\p{M}\u0640]+/gu;

// ── ١) فصل النص المنقول (المحمي) عن النص العادي ──────────────────────────────
function splitProtected(text) {
  const parts = [];
  let buf = '';
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    const pair = PAIRS.find(([o]) => o === ch);
    if (pair) {
      const close = pair[1];
      const j = text.indexOf(close, i + 1);
      if (j > i) {
        if (buf) { parts.push({ kind: 'plain', text: buf }); buf = ''; }
        parts.push({ kind: 'quoted', text: text.slice(i, j + 1) });
        i = j + 1;
        continue;
      }
    }
    buf += ch;
    i += 1;
  }
  if (buf) parts.push({ kind: 'plain', text: buf });
  return parts;
}

// ── ٢) تطبيق القاموس على مقطع عادي ───────────────────────────────────────────
const protectedNorms = new Set((lexicon.religious_protected || []).map(norm));
const protectedPhrases = (lexicon.religious_protected || [])
  .map((p) => ({ words: norm(p).split(' '), raw: p }))
  .filter((p) => p.words.length > 1);

const phraseEntries = Object.entries(lexicon.phrase_map || {})
  .map(([k, v]) => ({ key: k, words: norm(k).split(' '), value: v }))
  .sort((a, b) => b.words.length - a.words.length || b.key.length - a.key.length);

const wordMap = new Map(Object.entries(lexicon.colloquial_map || {}).map(([k, v]) => [norm(k), v]));

function applyLexicon(plain) {
  const stats = { protectedWords: 0, phrases: 0, words: 0 };
  const words = [...plain.matchAll(WORD_RE)].map((m) => ({ raw: m[0], n: norm(m[0]), start: m.index, end: m.index + m[0].length }));
  if (!words.length) return { text: plain, stats };

  const locked = new Array(words.length).fill(false);
  // كلمات شرعية محمية (كلمة واحدة أو جملة)
  words.forEach((w, i) => {
    if (protectedNorms.has(w.n)) { locked[i] = true; stats.protectedWords += 1; }
  });
  for (const p of protectedPhrases) {
    for (let i = 0; i + p.words.length <= words.length; i += 1) {
      const hit = p.words.every((pw, k) => words[i + k].n === pw);
      if (hit) { for (let k = 0; k < p.words.length; k += 1) locked[i + k] = true; }
    }
  }

  const assigned = new Array(words.length).fill(null); // {len, value}
  // العبارات الأول (الأطول الأول)
  for (const p of phraseEntries) {
    for (let i = 0; i + p.words.length <= words.length; i += 1) {
      if (assigned[i]) continue;
      let free = true;
      for (let k = 0; k < p.words.length; k += 1) if (locked[i + k] || assigned[i + k]) { free = false; break; }
      if (!free) continue;
      if (!p.words.every((pw, k) => words[i + k].n === pw)) continue;
      assigned[i] = { len: p.words.length, value: p.value };
      for (let k = 1; k < p.words.length; k += 1) assigned[i + k] = { skip: true };
      stats.phrases += 1;
    }
  }
  // الكلمات المفردة
  words.forEach((w, i) => {
    if (locked[i] || assigned[i]) return;
    const v = wordMap.get(w.n);
    if (v && v !== w.raw) { assigned[i] = { len: 1, value: v }; stats.words += 1; }
  });

  let out = '';
  let cursor = 0;
  for (let i = 0; i < words.length; i += 1) {
    const a = assigned[i];
    if (!a) continue;
    if (a.skip) continue;
    out += plain.slice(cursor, words[i].start) + a.value;
    cursor = words[i + a.len - 1].end;
    i += a.len - 1;
  }
  out += plain.slice(cursor);
  return { text: out, stats };
}

// ── ٣) تركيب tts_text + قاعدة الفاصلة قبل التنصيص ────────────────────────────
const parts = splitProtected(displayText);
let tts = '';
const totals = { protectedWords: 0, phrases: 0, words: 0, quotedSpans: 0 };

for (const part of parts) {
  if (part.kind === 'quoted') {
    totals.quotedSpans += 1;
    if (RULES.pause_before_quote_comma !== false) {
      const tail = tts.replace(/\s+$/, '');
      if (tail && !/[،,.:؛!؟…«﴿"]$/.test(tail)) tts = tail + '، ';
    }
    tts += part.text;
    continue;
  }
  const res = applyLexicon(part.text);
  totals.protectedWords += res.stats.protectedWords;
  totals.phrases += res.stats.phrases;
  totals.words += res.stats.words;
  tts += res.text;
}
tts = tts.replace(/[ \t]{2,}/g, ' ').trim();

// ── ٤) تقطيع النفَس (مش جوّه التنصيص) ────────────────────────────────────────
const isQuoteChar = (ch) => PAIRS.some(([o, c]) => o === ch || c === ch);
function segmentText(text) {
  const segs = [];
  let buf = '';
  let depth = 0;
  for (const ch of text) {
    if (PAIRS.some(([o]) => o === ch)) depth += 1;
    buf += ch;
    if (PAIRS.some(([, c]) => c === ch) && depth > 0) { depth -= 1; continue; }
    if (depth === 0 && /[.!؟…،؛:]/.test(ch)) {
      const t = buf.trim();
      if (t) segs.push(t);
      buf = '';
    }
  }
  if (buf.trim()) segs.push(buf.trim());
  // تقسيم المقاطع الطويلة جدًا على أقرب مسافة
  const out = [];
  for (const s of segs) {
    if (s.length <= 120) { out.push(s); continue; }
    let rest = s;
    while (rest.length > 120) {
      let cut = rest.lastIndexOf(' ', 90);
      if (cut < 40) cut = rest.indexOf(' ', 90);
      if (cut < 0) break;
      out.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut + 1).trim();
    }
    if (rest) out.push(rest);
  }
  return out;
}

function kindOf(seg) {
  if (/﴿/.test(seg)) return 'ayah';
  if (/«|"/.test(seg)) return /قال النبي|قال الله|ﷺ|صلى الله/.test(seg) ? 'hadith' : 'quote';
  return 'colloquial';
}
const isScripture = (k) => k === 'hadith' || k === 'ayah' || k === 'quote';

const rawSegs = segmentText(tts);
const segments = rawSegs.map((text, i) => {
  const kind = kindOf(text);
  const next = rawSegs[i + 1] ? kindOf(rawSegs[i + 1]) : null;
  let pause = 0;
  if (i < rawSegs.length - 1) {
    if (/[،,؛:]$/.test(text)) pause = 180;
    else if (/[.!؟…]$/.test(text)) pause = 260;
    else pause = 150;
    if (isScripture(next)) pause = 300;   // وقفة ٣٠٠ms قبل الحديث/الآية
    if (isScripture(kind)) pause = Math.max(pause, 260);
  }
  return { index: i, kind, text, pause_after_ms: pause };
});

const ttsText = segments.map((s) => s.text).join(' ');
const ttsTextGemini = segments
  .map((s) => s.text + (s.pause_after_ms >= 300 ? ' <long pause>' : s.pause_after_ms >= 150 ? ' <short pause>' : ''))
  .join(' ')
  .trim();

const result = {
  schema_version: '1.0',
  generator: 'tts/prepare-egyptian.mjs',
  lexicon: { path: path.relative(ROOT, LEX_PATH), version: lexicon.version, dialect: lexicon.dialect },
  display_text: displayText,          // زي ما هو — للشاشة والكابشن والـSRT
  tts_text: ttsText,                  // لمحرك الصوت
  tts_text_gemini: ttsTextGemini,     // نفس النص + وسوم الوقفة اللي Gemini TTS بيفهمها
  segments,
  stats: {
    chars_display: displayText.length,
    chars_tts: ttsText.length,
    segments: segments.length,
    quoted_spans: totals.quotedSpans,
    protected_words: totals.protectedWords,
    phrase_replacements: totals.phrases,
    word_replacements: totals.words,
    pauses_ms: segments.reduce((a, s) => a + s.pause_after_ms, 0),
  },
};

if (has('--stdout')) {
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
} else {
  if (OUT_PATH) {
    fs.mkdirSync(path.dirname(path.resolve(OUT_PATH)), { recursive: true });
    fs.writeFileSync(OUT_PATH, JSON.stringify(result, null, 2) + '\n', 'utf8');
  }
  if (TEXT_OUT) {
    fs.mkdirSync(path.dirname(path.resolve(TEXT_OUT)), { recursive: true });
    fs.writeFileSync(TEXT_OUT, ttsText + '\n', 'utf8');
  }
  console.log('display_text: ' + result.stats.chars_display + ' حرف (ما اتلمسش)');
  console.log('tts_text: ' + result.stats.chars_tts + ' حرف · ' + result.stats.segments + ' مقطع · وقفات ' + result.stats.pauses_ms + 'ms');
  console.log('القاموس: ' + result.stats.word_replacements + ' كلمة · ' + result.stats.phrase_replacements + ' عبارة · ' + result.stats.protected_words + ' كلمة محمية · ' + result.stats.quoted_spans + ' نص منقول');
  if (OUT_PATH) console.log('اتحفظ: ' + OUT_PATH);
  if (TEXT_OUT) console.log('نص المحرك: ' + TEXT_OUT);
}
