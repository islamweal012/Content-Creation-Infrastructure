#!/usr/bin/env node
// السجل الموحّد + Hash Invalidation (HARNESS أولوية ١ — قرار ٣٨١)
// القاعدة: تقرير الفحص مربوط ببصمة الملفات المستهلكة بس (الفيديو · الصوت · الكابشن · الإعداد)،
// مش بالمكتبة كلها. أي مدخل يتغير → كل تقارير الحلقة تبقى لاغية تلقائيًا.
//
// الاستخدام:
//   node qa/harness.mjs --register --episode "الأيام البيض" --final master.mp4 \
//        --input audio=voice.wav --input captions=caps.ass --input settings=ep.json
//   node qa/harness.mjs --check --episode "الأيام البيض"
//   node qa/harness.mjs --report --episode "الأيام البيض" --kind gate --file gate-report.json
//   node qa/harness.mjs --list
//
// الخروج: 0 = سليم · 1 = لاغي/مختلف · 2 = خطأ استخدام
import fs from 'node:fs';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';

const REG = process.env.HARNESS_REG || 'Library/episodes-registry.json';
const args = process.argv.slice(2);
const flag = (k) => args.includes(k);
const arg = (k, d = null) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const argAll = (k) => args.reduce((acc, a, i) => (a === k ? [...acc, args[i + 1]] : acc), []);

const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const load = () => (fs.existsSync(REG) ? JSON.parse(fs.readFileSync(REG, 'utf8')) : { version: 1, rule: 'قرار ٣٨١ — تقرير مربوط ببصمة المدخلات المستهلكة بس', episodes: [] });
const save = (db) => fs.writeFileSync(REG, JSON.stringify(db, null, 1) + '\n');
const find = (db, name) => db.episodes.find((e) => e.episode === name);

// بصمة المدخلات = SHA-256 لخريطة {اسم: هاش} مرتبة — مش محتوى المكتبة
const inputsHash = (inputs) => {
  const canon = Object.keys(inputs).sort().map((k) => `${k}:${inputs[k]}`).join('|');
  return crypto.createHash('sha256').update(canon).digest('hex');
};

const probe = (p) => {
  try {
    const j = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', p], { encoding: 'utf8' }));
    return { duration: Number(j.format.duration), bytes: Number(j.format.size) };
  } catch { return {}; }
};

function register() {
  const name = arg('--episode'), final = arg('--final');
  if (!name || !final) { console.error('لازم --episode و --final'); process.exit(2); }
  if (!fs.existsSync(final)) { console.error(`مفيش ملف نهائي: ${final}`); process.exit(2); }
  const inputs = {};
  for (const kv of argAll('--input')) {
    const [k, p] = kv.split('=');
    if (!p || !fs.existsSync(p)) { console.error(`مدخل ناقص: ${kv}`); process.exit(2); }
    inputs[k] = sha(p);
  }
  const db = load();
  const rec = {
    episode: name,
    final: { path: final, sha256: sha(final), ...probe(final) },
    inputs,
    inputs_hash: inputsHash(inputs),
    reports: {},
    registered_at: new Date().toISOString(),
  };
  db.episodes = db.episodes.filter((e) => e.episode !== name).concat([rec]);
  save(db);
  console.log(`اتسجلت «${name}»: ${rec.final.sha256.slice(0, 16)}… · ${rec.final.bytes ?? '?'} بايت · ${(rec.final.duration ?? 0).toFixed(2)}s · ${Object.keys(inputs).length} مدخل`);
  return 0;
}

function check() {
  const name = arg('--episode');
  const db = load();
  const e = find(db, name);
  if (!e) { console.error(`مفيش حلقة مسجلة بالاسم ده: ${name}`); process.exit(2); }
  let ok = true;
  // ١) الملف النهائي نفسه
  if (!fs.existsSync(e.final.path)) { ok = false; console.log(`FAIL  الملف النهائي مش موجود: ${e.final.path}`); }
  else {
    const now = sha(e.final.path);
    if (now !== e.final.sha256) { ok = false; console.log(`FAIL  الملف النهائي اتغير — ${e.final.sha256.slice(0, 12)}… → ${now.slice(0, 12)}…`); }
    else console.log(`PASS  الملف النهائي زي ما هو (${now.slice(0, 12)}…)`);
  }
  // ٢) المدخلات المستهلكة
  let stale = 0;
  for (const [k, h] of Object.entries(e.inputs)) {
    const p = (argAll('--input').find((x) => x.startsWith(k + '=')) || '').split('=')[1];
    if (!p) continue;                       // المسار مش ممرر → مش هنخمّن
    const now = fs.existsSync(p) ? sha(p) : 'MISSING';
    if (now !== h) { ok = false; stale++; console.log(`FAIL  المدخل «${k}» اتغير — التقارير القديمة بقت لاغية`); }
    else console.log(`PASS  المدخل «${k}» زي ما هو`);
  }
  // ٣) حالة التقارير
  const reps = Object.entries(e.reports || {});
  if (!reps.length) console.log('مفيش تقارير مربوطة بالحلقة');
  for (const [kind, r] of reps) {
    const valid = r.inputs_hash === e.inputs_hash && ok;
    console.log(`${valid ? 'PASS' : 'FAIL'}  تقرير ${kind} ${valid ? 'ساري' : 'لاغي (المدخلات اتغيرت أو الملف اتغير)'} — مربوط ببصمة ${r.inputs_hash.slice(0, 12)}…`);
    if (!valid) ok = false;
  }
  return ok ? 0 : 1;
}

function attach() {
  const name = arg('--episode'), kind = arg('--kind'), file = arg('--file');
  if (!name || !kind || !file) { console.error('لازم --episode و --kind و --file'); process.exit(2); }
  if (!fs.existsSync(file)) { console.error(`مفيش تقرير: ${file}`); process.exit(2); }
  const db = load();
  const e = find(db, name);
  if (!e) { console.error(`مفيش حلقة مسجلة: ${name}`); process.exit(2); }
  e.reports[kind] = {
    inputs_hash: e.inputs_hash,
    report_sha256: sha(file),
    report_path: file,
    attached_at: new Date().toISOString(),
  };
  save(db);
  console.log(`اتربط تقرير ${kind} بالحلقة «${name}» على بصمة ${e.inputs_hash.slice(0, 12)}… — أي تغيير في أي مدخل يلغيه`);
  return 0;
}

function list() {
  const db = load();
  if (!db.episodes.length) { console.log('السجل فاضي'); return 0; }
  for (const e of db.episodes) {
    const reps = Object.keys(e.reports || {});
    console.log(`${e.episode} · ${e.final.sha256.slice(0, 12)}… · ${(e.final.duration ?? 0).toFixed(2)}s · ${Object.keys(e.inputs).length} مدخل · تقارير: ${reps.length ? reps.join(',') : '—'}`);
  }
  return 0;
}


// ── بوابة ما قبل الرندر: بند ٥٦ + بند ٥٥ + الجهارة (قرار ٣٠٥) — أي FAIL = ممنوع الرندر
function preRender() {
  const video = arg('--video'), ass = arg('--ass'), transcript = arg('--transcript');
  const captions = arg('--captions'), band = arg('--band');
  if (!video || !ass || !transcript || !captions) {
    console.error('لازم --video و --ass و --transcript و --captions');
    return 2;
  }
  const run = (cmd, argv) => {
    const r = spawnSync(cmd, argv, { encoding: 'utf8' });
    return { code: r.status, out: ((r.stdout || '') + (r.stderr || '')).trim() };
  };
  const steps = [];
  steps.push(['بند ٥٦ — تطابق الكابشن مع الصوت', run('node', ['qa/caption_match.mjs', '--transcript', transcript, '--captions', captions])]);
  steps.push(['بند ٥٥ — ترتيب الكلمات متعددة الألوان', run('node', ['qa/caption_order.mjs', '--video', video, '--ass', ass, ...(band ? ['--band', band] : [])])]);
  steps.push(['الجهارة و True Peak (قرار ٣٠٥)', run('python3', ['Video_Automation/audio_master.py', '--verify', video])]);
  steps.push(['زحف الكابشن عن الصوت النهائي', run('node', ['qa/word_timing_check.mjs', '--video', video, '--transcript', transcript])]);
  let ok = true;
  for (const [name, r] of steps) {
    // exit 3 = مش منطبق (مثال: كلمات أقل من اللي تكفي لقياس الزحف) — يتخطى بصراحة، مش فشل
    const skip = r.code === 3;
    const pass = r.code === 0;
    if (!pass && !skip) ok = false;
    console.log(`${skip ? 'SKIP' : pass ? 'PASS' : 'FAIL'}  ${name}`);
    if (!pass) console.log('      ' + r.out.split('\n').slice(0, 6).join('\n      '));
  }
  console.log(ok ? 'البوابة عدّت — الرندر مسموح' : 'البوابة مردودة — الرندر متوقف');
  return ok ? 0 : 1;
}

let rc = 0;
if (flag('--register')) rc = register();
else if (flag('--check')) rc = check();
else if (flag('--report')) rc = attach();
else if (flag('--list')) rc = list();
else if (flag('--pre-render')) rc = preRender();
else { console.error('استخدم --register أو --check أو --report أو --list أو --pre-render'); rc = 2; }
process.exit(rc);
