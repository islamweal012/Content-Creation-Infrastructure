#!/usr/bin/env node
// qa/tests/regress.mjs — اختبار انحدار لباتش البوابة (٢٤ ديسمبر ٢٠٢٦).
//
// بيولّد العينات في /tmp (مش في الريبو) ويشغّل البنود على حالات فاشلة معروفة،
// وكل تأكيد بيتطبع سطر: PASS/FAIL + الرقم المقاس. الخروج 0 لو كل التأكيدات نجحت.
//
// الاستخدام:
//   node qa/tests/regress.mjs                 # يولّد العينات + يشغّل كل حاجة
//   node qa/tests/regress.mjs --skip-fixtures # لو العينات متولدة قبل كده
//   node qa/tests/regress.mjs --fixtures-only
//   node qa/tests/regress.mjs --skip-fixtures --only 2,3   # أقسام محددة (كل تشغيل بوابة ≈ ٤٥ ث)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { makeFixtures, OUT_DIR } from './make-fixtures.mjs';

const argv = process.argv.slice(2);
const has = (k) => argv.includes(k);
const arg = (k, d = null) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const ONLY = String(arg('--only', '')).split(',').map((s) => s.trim()).filter(Boolean);
const want = (n) => !ONLY.length || ONLY.includes(String(n));
const QA = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const fx = (n) => path.join(OUT_DIR, n);

if (!has('--skip-fixtures')) {
  process.stdout.write('توليد العينات في ' + OUT_DIR + ' … ');
  makeFixtures();
  console.log('تم');
}
if (has('--fixtures-only')) process.exit(0);

let pass = 0, fail = 0;
const check = (ok, name, evidence) => {
  if (ok) { pass++; console.log(`PASS ${name} — ${evidence}`); }
  else { fail++; console.log(`FAIL ${name} — ${evidence}`); }
};
const runNode = (file, args) => spawnSync('node', [path.join(QA, file), ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const runPy = (file, args) => spawnSync('python3', [path.join(QA, file), ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const out = (r) => ((r.stdout || '') + (r.stderr || '')).trim();

// ── ١) الفريم الواقف: الحالة الفاشلة والضابط والاستثناء والـWARN ──────────
if (want(1)) {
  const r = runNode('frozen_frame.mjs', ['--video', fx('frozen8.mp4'), '--endcard-start', '16']);
  check(r.status === 1 && /8\.00ث/.test(out(r)), 'فريم واقف: تجمّد ٨ ثواني = FAIL',
    `exit ${r.status} · ${(out(r).split('\n').filter(Boolean).pop() || '').slice(0, 150)}`);
  const m = runNode('frozen_frame.mjs', ['--video', fx('moving20.mp4'), '--endcard-start', '16']);
  check(m.status === 0, 'فريم واقف: فيديو متحرك = PASS (مفيش FAIL كاذب)', `exit ${m.status}`);
  const e = runNode('frozen_frame.mjs', ['--video', fx('frozen8.mp4'), '--endcard-start', '16', '--exempt', '5-15']);
  check(e.status === 0 && /مستثنى/.test(out(e)), 'فريم واقف: شوت المتكلم مستثنى = PASS',
    `exit ${e.status} · ${/مستثنى[^·]*/.exec(out(e))?.[0] || ''}`);
  const w = runNode('frozen_frame.mjs', ['--video', fx('frozen8.mp4'), '--endcard-start', '16', '--max-frozen', '12', '--max-still', '100']);
  check(w.status === 4, 'فريم واقف: تحت الحد وفوق نصه = WARN (exit 4، مش PASS)', `exit ${w.status}`);
}

// ── ٢) v15: F0 ≈ ٢٩٠ وصمت ≈ ٦٠٪ + قفل الإثبات النصي ─────────────────────
if (want(2)) {
  const r = runNode('gate.mjs', ['--video', fx('v15like.mp4'), '--endcard-start', '16',
    '--template-baseline', '21dec', '--template-proof', 'حلقة على قالب ٢١ ديسمبر']);
  const o = out(r);
  const f0 = (o.match(/FAIL median F0[^\n]*/) || o.match(/median F0[^\n]*/) || [''])[0];
  const sil = (o.match(/FAIL نسبة الصمت الرقمي[^\n]*/) || o.match(/نسبة الصمت الرقمي[^\n]*/) || [''])[0];
  check(r.status === 1 && /FAIL median F0/.test(f0) && /29\d(\.\d)?\s*هرتز/.test(f0), 'v15: median F0 ≈ ٢٩٠ = FAIL', f0.slice(0, 120));
  check(/FAIL نسبة الصمت الرقمي/.test(sil) && /60\.\d%/.test(sil), 'v15: الصمت ≈ ٦٠٪ = FAIL', sil.slice(0, 120));
  check(/مقفول/.test(o) && /نص حر/.test(o), 'قالب ٢١ ديسمبر: نص حر بدون ملف = مقفول', (o.match(/N\/A قالب[^\n]*/) || [''])[0].slice(0, 140));
}

// ── ٣) v2c: لقطة مكررة + إثبات متحقق يفتح الـN/A ─────────────────────────
if (want(3)) {
  const script = 'builds/kalimatan_v15.py';
  const sha = spawnSync('sha256sum', [path.join(QA, '..', script)], { encoding: 'utf8' }).stdout.split(' ')[0];
  const proof = path.join(OUT_DIR, 'proof.json');
  fs.writeFileSync(proof, JSON.stringify({ baseline: '21dec', episode: 'regress', script, script_sha256: sha }, null, 1));
  const r = spawnSync('node', [path.join(QA, 'gate.mjs'), '--video', fx('v2clike.mp4'), '--endcard-start', '14',
    '--episode', 'regress', '--template-baseline', '21dec', '--template-proof-file', proof],
  { cwd: path.join(QA, '..'), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const o = out(r);
  const rep = (o.match(/FAIL تكرار جوه الحلقة[^\n]*/) || o.match(/تكرار جوه الحلقة[^\n]*/) || [''])[0];
  check(/FAIL تكرار جوه الحلقة/.test(rep), 'v2c: نفس اللقطة مرتين = FAIL (ERR-V-33)', rep.slice(0, 120));
  check(/مفعّل/.test(o) && /N\/A fade/.test(o), 'قالب ٢١ ديسمبر: إثبات متحقق = مفعّل', (o.match(/N\/A قالب[^\n]*/) || [''])[0].slice(0, 140));
}

// ── ٤) shot_speech: الأربع خانات ─────────────────────────────────────────
if (want(4)) {
  const rows = (n, verdict) => Array.from({ length: n }, (_, i) => ({ t: i + 1, text: 'جملة ' + (i + 1), verdict, why: 'اختبار' }));
  const files = {
    pass: path.join(OUT_DIR, 'v-pass.json'),
    warn: path.join(OUT_DIR, 'v-warn.json'),
    fail: path.join(OUT_DIR, 'v-fail.json'),
  };
  fs.writeFileSync(files.pass, JSON.stringify(rows(3, 'حرفي')));
  fs.writeFileSync(files.warn, JSON.stringify([...rows(5, 'حرفي'), ...rows(1, 'جو')]));
  fs.writeFileSync(files.fail, JSON.stringify([...rows(1, 'حرفي'), ...rows(1, 'مضاد')]));
  const codes = {};
  for (const k of Object.keys(files)) codes[k] = runPy('python/shot_speech.py', ['--video', fx('moving20.mp4'), '--verdicts', files[k]]).status;
  const skip = runPy('python/shot_speech.py', ['--video', fx('moving20.mp4')]).status;
  check(codes.pass === 0 && codes.warn === 4 && codes.fail === 1 && skip === 3,
    'shot_speech: PASS=0 · WARN=4 · FAIL=1 · SKIP=3', `pass ${codes.pass} · warn ${codes.warn} · fail ${codes.fail} · skip ${skip}`);
}

// ── ٥) humanize: استثناء الجملة القصيرة + تسجيل المعدل ───────────────────
if (want(5)) {
  const a = runNode('../tts/humanize-audio.mjs', ['--in', fx('short12.wav'), '--out', fx('o12.wav'), '--sample-rate', '48000']);
  const b = runNode('../tts/humanize-audio.mjs', ['--in', fx('short32.wav'), '--out', fx('o32.wav'), '--sample-rate', '48000']);
  check(a.status === 0 && /استثناء جملة قصيرة/.test(out(a)), 'humanize: سطر ١٫٢ ث = PASS باستثناء مسجّل', `exit ${a.status}`);
  check(b.status === 1, 'humanize: سطر ٣٫٢ ث = FAIL (فوق الحد)', `exit ${b.status}`);
  check(/معدل العيّنات: 24000Hz → 48000Hz/.test(out(a)), 'humanize: معدل المدخل بيتسجل في كل تشغيل', (/معدل العيّنات[^\n]*/.exec(out(a)) || [''])[0].slice(0, 80));
}

// ── ٦) F0 ٨٥: صوت ٩٠ هرتز يعدّي ─────────────────────────────────────────
if (want(6)) {
  const r = runPy('f0_median.py', ['--video', fx('voice90.mp4'), '--json']);
  const j = JSON.parse(out(r).split('\n').filter(Boolean).pop() || '{}');
  check(r.status === 0 && j.median_f0 > 85 && j.median_f0 < 95, 'F0: صوت ٩٠ هرتز = PASS على الحد ٨٥', `median ${j.median_f0} · exit ${r.status}`);
}

// ── ٧) التسليم ممنوع مع FAIL ─────────────────────────────────────────────
if (want(7)) {
  const target = path.join(OUT_DIR, 'delivered.mp4');
  try { fs.unlinkSync(target); } catch { /* مش موجود */ }
  const r = runNode('deliver-gate.mjs', ['--video', fx('v2clike.mp4'), '--to', target, '--', '--endcard-start', '14']);
  check(r.status !== 0 && !fs.existsSync(target) && /BLOCKED/.test(out(r)),
    'deliver-gate: FAIL = التسليم متوقف والمخرج مش مكتوب', `exit ${r.status} · ملف ${fs.existsSync(target) ? 'موجود' : 'مش موجود'}`);
}

console.log(`\nالنتيجة: ${pass} PASS · ${fail} FAIL من ${pass + fail} تأكيد`);
process.exit(fail ? 1 : 0);
