#!/usr/bin/env node
// بند ٣٣٢ — RTL + الكلمة الذهبية على كل سطر (مش سطر واحد)
// node qa/rtl_gold.mjs --config caption-check.json
// الإعداد: { "approved": ["..."], "lines": [{"script":"النص المنطوق", "rendered":"النص المرسوم", "golden":["الكلمة"]}] }
// PASS: ترتيب الكلمات RTL مطابق لتسلسل السكريبت (مقارنة تسلسل مش set) + كل كلمة ذهبية من القائمة المعتمدة.
// NOT_APPLICABLE (exit 3): مفيش --config أو مفيش سطور فيها كلمة ذهبية.
import {readFileSync} from 'node:fs';
const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const cfgPath = arg('--config');
if (!cfgPath) { console.log('مش منطبق  — مفيش --config (مفيش سطور كابشن للفحص)'); process.exit(3); }
let cfg; try { cfg = JSON.parse(readFileSync(cfgPath, 'utf8')); } catch (e) { console.log(`مش منطبق  — --config مش JSON صالح: ${e.message}`); process.exit(3); }
const norm = (s) => String(s)
  .replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا')
  .replace(/ى|ئ/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و')
  .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const toks = (s) => norm(s).split(' ').filter(Boolean);
const approved = new Set((cfg.approved || []).map(norm));
const lines = (cfg.lines || []).filter((l) => (l.golden || []).length);
if (!lines.length) { console.log('مش منطبق  — مفيش سطر فيه كلمة ذهبية في --config'); process.exit(3); }

let fail = 0;
lines.forEach((l, i) => {
  const sc = toks(l.script || ''), rd = toks(l.rendered || '');
  const gold = (l.golden || []).map(norm);
  // (١) الكلمة الذهبية من القائمة المعتمدة
  const badGold = gold.filter((g) => !approved.has(g));
  // (٢) ترتيب RTL — مطابقة تسلسل: كل كلمة في السكريبت لازم تظهر بنفس الترتيب في المرسوم
  let j = 0; const missing = [];
  for (const w of sc) { const k = rd.indexOf(w, j); if (k >= 0) j = k + 1; else missing.push(w); }
  const seqOk = missing.length === 0;
  const ok = seqOk && badGold.length === 0;
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  سطر ${i + 1}: ترتيب ${seqOk ? 'مطابق' : 'مكسور'} · ذهبي ${badGold.length ? 'غير معتمد' : 'معتمد'} — ${String(l.rendered).slice(0, 45)}`);
  if (!seqOk) console.log(`        كلمات مش في ترتيبها: ${missing.slice(0, 8).join(' · ')}`);
  if (badGold.length) console.log(`        كلمات ذهبية مش في القائمة المعتمدة: ${badGold.join(' · ')}`);
});
console.log(fail ? `\n${fail} سطر فاشل من ${lines.length}` : `\nكل السطور (${lines.length}) عدّت`);
process.exitCode = fail ? 1 : 0;
