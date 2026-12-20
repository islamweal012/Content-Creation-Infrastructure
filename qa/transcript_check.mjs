#!/usr/bin/env node
// بوابة التفريغ — مفيش شطر يسقط (ERR-A-26)
// الاستخدام: node qa/transcript_check.mjs --script script.txt --transcript t.txt [--min 0.8] [--floor 0.5]
//
// قاعدة ٢٠ ديسمبر ٢٠٢٦ (main): المقارنة الحرفية على نص عربي خارج من ASR = FAIL كاذب مضمون.
// بنطبّع العربي الأول (تشكيل/تطويل · أإآٱ→ا · ى→ي · ة→ه · ؤ→و · ئ→ي · مسافات)
// وبنطابق كل كلمة بمسافة تحرير ≤ ٢، والشطر بيمر بتغطية ≥ min (٨٠٪).
// الشطر اللي تغطيته < floor (٥٠٪) = فشل حقيقي. بينهم = مراجعة بشرية (مش فشل).
// وبنطبع دايمًا الكلمات غير المطابقة — الحكم النهائي بعين بشر.
import {readFileSync} from 'node:fs';

const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const scriptPath = arg('--script'), tPath = arg('--transcript');
const minCov = Number(arg('--min', '0.8'));
const floorCov = Number(arg('--floor', '0.5'));
if (!scriptPath || !tPath) { console.error('لازم --script و --transcript'); process.exit(2); }

const norm = (s) => s
  .replace(/[\u064B-\u0652\u0670\u0640]/g, '')        // تشكيل + تطويل
  .replace(/[أإآٱ]/g, 'ا')
  .replace(/ى/g, 'ي').replace(/ئ/g, 'ي')
  .replace(/ة/g, 'ه')
  .replace(/ؤ/g, 'و')
  .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
  .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
  .replace(/[^\p{L}\p{N}\s]/gu, ' ')
  .replace(/\s+/g, ' ')
  .trim();

// مسافة تحرير محدودة (بترجع >max كرقم كبير بدل ما تحسب للآخر)
function ed(a, b, max = 2) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({length: b.length + 1}, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (cur[j] < rowMin) rowMin = cur[j];
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

const trWords = [...new Set(norm(readFileSync(tPath, 'utf8')).split(' ').filter(Boolean))];
// فهرسة بالمحرف الأول لتقليل المقارنات
const buckets = new Map();
for (const w of trWords) {
  const k = w[0] || '';
  if (!buckets.has(k)) buckets.set(k, []);
  buckets.get(k).push(w);
}
// تشابه = طول أطول تسلسل مشترك / أطول الكلمتين
function lcsSim(a, b) {
  const n = a.length, m = b.length;
  let prev = new Array(m + 1).fill(0), cur = new Array(m + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
    }
    [prev, cur] = [cur, prev];
    cur.fill(0);
  }
  return prev[m] / Math.max(n, m);
}

// ASR بيقسّم/بيلزّق الكلمات: «عرفناش» ← «معرف ناس نه». فبنفهرس كمان وصل ٢–٣ كلمات متتالية.
const joined = [];
for (let i = 0; i < trWords.length; i++) {
  joined.push(trWords[i]);
  if (i + 1 < trWords.length) joined.push(trWords[i] + trWords[i + 1]);
  if (i + 2 < trWords.length) joined.push(trWords[i] + trWords[i + 1] + trWords[i + 2]);
}
const matchCache = new Map();
function matched(word) {
  if (matchCache.has(word)) return matchCache.get(word);
  let best = null, bestD = 3;
  for (const cand of (buckets.get(word[0] || '') || [])) {
    const d = ed(word, cand, 2);
    if (d < bestD) { bestD = d; best = cand; if (d === 0) break; }
  }
  if (bestD <= 2) { const r = {hit: true, via: best, d: bestD, approx: false}; matchCache.set(word, r); return r; }
  // طبقة تانية: تشابه حروفي (LCS) — بتغطي اللي ASR بيقلب فيه حرف أو بيبلع واو/همزة
  if (word.length >= 4) {
    let bestC = null, bestSim = 0;
    for (let ci = 0; ci < joined.length && ci < 6000; ci++) {
      const c = joined[ci];
      if (c.length < 3) continue;
      const sim = lcsSim(word, c);
      if (sim > bestSim) { bestSim = sim; bestC = c; if (sim === 1) break; }
    }
    if (bestSim >= 0.6) { const r = {hit: true, via: bestC, d: null, approx: true}; matchCache.set(word, r); return r; }
  }
  const r = {hit: false, via: null, d: null, approx: false};
  matchCache.set(word, r);
  return r;
}

const raw = readFileSync(scriptPath, 'utf8');
const sentences = raw.split(/[\n.؟!]+/).map((x) => x.trim()).filter((x) => x.length > 2);

let fails = 0, reviews = 0;
sentences.forEach((s, i) => {
  const words = norm(s).split(' ').filter((w) => w.length > 1);
  if (!words.length) return;
  const misses = [];
  let hit = 0, approx = 0;
  for (const w of words) { const m = matched(w); if (m.hit) { hit++; if (m.approx) approx++; } else misses.push(w); }
  const cov = hit / words.length;
  const state = cov >= minCov ? 'PASS' : cov < floorCov ? 'FAIL' : 'REVIEW';
  if (state === 'FAIL') fails++;
  if (state === 'REVIEW') reviews++;
  const shown = (approx ? `(${approx} مطابقة تقريبية) ` : '') + misses.slice(0, 8).join(' · ') + (misses.length > 8 ? ` … (+${misses.length - 8})` : '');
  console.log(`${state}  شطر ${i + 1}: تغطية ${(cov * 100).toFixed(0)}% (${hit}/${words.length}) — ${s.slice(0, 55)}${misses.length ? `\n        كلمات مش مطابقة: ${shown}` : ''}`);
});

const tail = fails ? `\nالتفريغ ناقص — ${fails} شطر فشل حقيقي (تغطية < ${(floorCov * 100).toFixed(0)}%)` + (reviews ? ` · ${reviews} شطر مراجعة بشرية (${(floorCov * 100).toFixed(0)}–${(minCov * 100).toFixed(0)}%)` : '')
  : `\nالتفريغ كامل ✓` + (reviews ? ` — بس ${reviews} شطر محتاج مراجعة بشرية (تغطية ${(floorCov * 100).toFixed(0)}–${(minCov * 100).toFixed(0)}%)` : '');
console.log(tail);
process.exitCode = fails ? 1 : 0;
