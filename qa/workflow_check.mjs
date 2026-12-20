#!/usr/bin/env node
// قرار ٣٦٠ — شرط أمني على أي workflow بيستخدم أسرار يوتيوب في ريبو عام
// node qa/workflow_check.mjs [--dir .github/workflows]
// الأربعة: (١) workflow_dispatch أو schedule بس · (٢) pull_request_target ممنوع · (٣) ممنوع طباعة/حفظ توكنات في اللوجز أو الملفات · (٤) صلاحية read-only.
// NOT_APPLICABLE (exit 3): مفيش workflows أو مفيش أي واحد فيهم أسرار يوتيوب.
import fs from 'node:fs';
import path from 'node:path';
const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const dir = arg('--dir', '.github/workflows');
if (!fs.existsSync(dir)) { console.log('مش منطبق  — مفيش مجلد workflows'); process.exit(3); }
const files = fs.readdirSync(dir).filter((f) => /\.ya?ml$/.test(f));
if (!files.length) { console.log('مش منطبق  — مفيش ملفات workflow'); process.exit(3); }
const SECRETS = /YT_CLIENT_ID|YT_CLIENT_SECRET|YT_REFRESH_TOKEN/;
const hits = files.map((f) => ({ f, s: fs.readFileSync(path.join(dir, f), 'utf8') })).filter((x) => SECRETS.test(x.s));
if (!hits.length) { console.log(`مش منطبق  — ${files.length} workflow ومفيش فيهم أسرار يوتيوب`); process.exit(3); }
let fail = 0;
for (const { f, s } of hits) {
  const problems = [];
  // (١) المشغّلات
  const onBlock = (s.match(/^on:([\s\S]*?)(?=^\w)/m) || [])[1] || '';
  const hasDispatch = /workflow_dispatch/.test(onBlock), hasSchedule = /schedule/.test(onBlock);
  if (!hasDispatch && !hasSchedule) problems.push('مفيش workflow_dispatch ولا schedule');
  if (/\bpush\b|\bpull_request\b(?!_target)|\bissues\b/.test(onBlock)) problems.push('فيه مشغّل غير مسموح (push/pull_request/issues)');
  // (٢) pull_request_target
  if (/pull_request_target/.test(s)) problems.push('pull_request_target ممنوع');
  // (٣) طباعة/حفظ أسرار
  if (/echo[^\n]*secrets\.|print[^\n]*secrets\.|>\s*\S*\.(env|txt|json)[^\n]*secrets\./i.test(s)) problems.push('طباعة/حفظ سر في اللوجز أو ملف');
  // (٤) الصلاحيات
  if (!/permissions:\s*\n\s*(contents:\s*read|read-all)/.test(s)) problems.push('مفيش permissions read-only');
  const ok = problems.length === 0;
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${f}: ${ok ? 'الأربعة متحققة' : problems.join(' · ')}`);
}
console.log(fail ? `\n${fail} workflow مخالف من ${hits.length}` : `\nكل الـ${hits.length} workflow فيهم الأسرار عدّوا`);
process.exitCode = fail ? 1 : 0;
