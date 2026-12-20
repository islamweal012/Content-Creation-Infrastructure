#!/usr/bin/env node
// بوابة التفريغ — مفيش شطر يسقط (ERR-A-26: شطر كامل سقط من دعاء الكرب)
// الاستخدام: node qa/transcript_check.mjs --script script.txt --transcript t.txt [--min 0.8]
import {readFileSync} from 'node:fs';

const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const scriptPath = arg('--script'), tPath = arg('--transcript'), minCov = Number(arg('--min', '0.8'));
if (!scriptPath || !tPath) { console.error('لازم --script و --transcript'); process.exit(2); }

const norm = (s) => s
  .replace(/[\u064B-\u0652\u0670\u0640]/g, '')   // تشكيل + تطويل
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
  .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
  .replace(/[^\p{L}\p{N}\s]/gu, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const script = norm(readFileSync(scriptPath, 'utf8'));
const tr = norm(readFileSync(tPath, 'utf8'));
const trSet = new Set(tr.split(' '));

// الشطر = جملة (نقطة/سطر جديد)
const sentences = readFileSync(scriptPath, 'utf8')
  .split(/[\n.؟!]+/)
  .map((x) => x.trim())
  .filter((x) => x.length > 2);

let fail = 0;
sentences.forEach((s, i) => {
  const words = norm(s).split(' ').filter((w) => w.length > 1);
  if (!words.length) return;
  const hit = words.filter((w) => trSet.has(w)).length;
  const cov = hit / words.length;
  const ok = cov >= minCov;
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  شطر ${i + 1}: تغطية ${(cov * 100).toFixed(0)}% (${hit}/${words.length}) — ${s.slice(0, 60)}`);
});
console.log(fail === 0 ? '\nالتفريغ كامل ✓' : `\nالتفريغ ناقص — ${fail} شطر`);
process.exitCode = fail === 0 ? 0 : 1;
