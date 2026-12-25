#!/usr/bin/env node
// م٣ — قفل نص الكابشن بعد الرندر (قرار ٤٨٦ — نافذ كـ WARN في النسخة الأولى)
//
// الفكرة: البصمة بتتقرا من **بكسلات الماستر** (باند الكابشن) مش من ملف الكابشن.
// لو النص المحروق اتغير بعد الرندر — أو مكانه أو توقيته — شكل الحبر بيتغير والبصمة بتختلف،
// وساعتها لازم اعتماد موثّق في qa/caption-exceptions.json.
//
//   node qa/caption-lock.mjs --write --video master.mp4 --episode <slug> --lock ep.caption-lock.json
//   node qa/caption-lock.mjs --video master.mp4 --lock ep.caption-lock.json [--exceptions qa/caption-exceptions.json] [--severity warn|fail]
//   node qa/caption-lock.mjs --selftest
//
// الحالات: PASS (البصمة مطابقة) · WARN (اختلاف في النسخة الأولى، أو اختلاف معتمد باستثناء) · FAIL (--severity fail) · N/A (مفيش قفل).
//
// قراءة الفيديو: **مرور ffmpeg واحد** بـ`fps=…,crop=…,scale=…,format=gray` والفريمات بتتقرا من stdout
// قطعة-قطعة (نفس أسلوب qa/band_empty_full.mjs) — مفيش عملية ffmpeg لكل عيّنة، وبنغطّي **كل ثانية** فيها حبر.
//
// الحدود (مهمة ومكتوبة عشان محدش يتفاجئ):
// · مفيش OCR عربي في الريبو (قرار ٣٢٣ بيمنع PyTorch التقيل)، فالبصمة **شكل الحبر** مش الحروف.
//   بتمسك أي تغيير في النص أو مكانه أو توقيته، ومش بتقول إيه اللي اتغير — ده شغل المراجعة البشرية.
// · السماحية (--tol) بتستوعب ضغط الترميز؛ مش بتستوعب تغيير كلمة.
// · الاستثناء مربوط ببصمة الماستر (render_sha256): أي رندر جديد بيغيّر البصمة فالاستثناء بينتهي أوتوماتيك.
// · الباند ومقاس الماسك وعتبة الحبر بيتقروا من ملف القفل في مرحلة الفحص — القفل مكتفي بذاته.
import fs from 'node:fs';
import crypto from 'node:crypto';
import {execFileSync, spawn} from 'node:child_process';

const args = process.argv.slice(2);
const arg = (k, d = null) => { const i = args.indexOf(k); return i > -1 ? args[i + 1] : d; };
const has = (k) => args.includes(k);
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

// افتراضيات الكتابة بس — الفحص بياخد كل حاجة من القفل
const DEFAULT_CFG = () => {
  const [top, bottom] = String(arg('--band') ?? '1344:1474').split(':').map(Number);
  return {
    band: [top, bottom],
    mask: {w: Number(arg('--mask-w') ?? 135), h: Number(arg('--mask-h') ?? 12), ink: Number(arg('--ink') ?? 170)},
  };
};
const EVERY = Math.max(1, Math.round(Number(arg('--every') ?? 1)));   // عيّنة كل كام ثانية
const TOL = Number(arg('--tol') ?? 0.02);                             // نسبة بكسلات مختلفة مسموحة (ضغط الترميز)
const SEVERITY = String(arg('--severity') ?? 'warn');

function duration(video) {
  return Number(execFileSync('ffprobe', ['-v','error','-show_entries','format=duration','-of','csv=p=0', video], {encoding:'utf8'}).trim());
}

// مرور واحد على الفيديو: كل ثانية → ماسك حبر للباند. بيرجع [{t, ink, bits}]
function masksFor(video, cfg, every) {
  return new Promise((resolve, reject) => {
    const [top, bottom] = cfg.band;
    const bandH = bottom - top + 1;
    const {w, h, ink} = cfg.mask;
    const SIZE = w * h;
    const vf = `fps=${every},crop=1080:${bandH}:0:${top},scale=${w}:${h},format=gray`;
    const p = spawn('ffmpeg', ['-v','error','-i',video,'-vf',vf,'-f','rawvideo','-'], {stdio:['ignore','pipe','pipe']});
    const out = [];
    let buf = Buffer.alloc(0), err = '';
    p.stderr.on('data', (d) => { err += d.toString(); });
    p.stdout.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      while (buf.length >= SIZE) {
        const f = buf.subarray(0, SIZE);
        buf = buf.subarray(SIZE);
        const bits = Buffer.alloc(Math.ceil(SIZE / 8));
        let cnt = 0;
        for (let i = 0; i < SIZE; i++) if (f[i] > ink) { bits[i >> 3] |= 1 << (i & 7); cnt++; }
        out.push({t: out.length * every, ink: +(cnt / SIZE).toFixed(4), bits});
      }
    });
    p.on('error', reject);
    p.on('close', (code) => {
      if (!out.length) return reject(new Error(`ffmpeg فشل (${code}): ${err.trim().slice(0, 300)}`));
      resolve(out);
    });
  });
}

// نسبة البتات المتطابقة بين بصمتين
function agreement(aB64, bB64) {
  const A = Buffer.from(aB64, 'base64'), B = Buffer.from(bB64, 'base64');
  if (!A.length || A.length !== B.length) return 0;
  let diff = 0;
  for (let i = 0; i < A.length; i++) { let x = A[i] ^ B[i]; while (x) { diff += x & 1; x >>= 1; } }
  return 1 - diff / (A.length * 8);
}

// الاستثناء لازم يطابق الحلقة + بصمة الماستر الحالية + يكون فيه اعتماد موثّق
function findException(excPath, episode, renderSha) {
  if (!excPath || !fs.existsSync(excPath)) return null;
  let db;
  try { db = JSON.parse(fs.readFileSync(excPath, 'utf8')); } catch { return null; }
  const list = Array.isArray(db.exceptions) ? db.exceptions : [];
  return list.find((e) => e && e.episode === episode && e.render_sha256 === renderSha
    && e.approved_by && (e.decision || e.approval_message)) || null;
}

// القرار النهائي من نتيجة العيّنات + الاستثناء + الشدة
function decide(rows, exc, severity) {
  const bad = rows.filter((r) => !r.ok);
  if (!bad.length) return {status: 'pass', exit: 0};
  if (exc) return {status: 'exception', exit: 0};
  return {status: severity === 'fail' ? 'fail' : 'warn', exit: severity === 'fail' ? 1 : 0};
}

// ---------------- selftest ----------------
if (has('--selftest')) {
  let bad = 0;
  const ok = (c, name, d) => { if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  selftest ${name} — ${d}`); };
  const b = (n, fill) => Buffer.alloc(n, fill).toString('base64');
  ok(agreement(b(8, 0xff), b(8, 0xff)) === 1, 'بصمتين متطابقتين', '١٠٠٪');
  ok(agreement(b(8, 0xff), b(8, 0xfe)) < 0.99, 'فرق بت واحد', `${(agreement(b(8,0xff), b(8,0xfe))*100).toFixed(2)}٪`);
  ok(agreement(b(8, 0xff), b(8, 0x00)) === 0, 'بصمتين مختلفتين', '٠٪');
  ok(agreement(b(8, 0xff), b(4, 0xff)) === 0, 'طول مختلف', '٠٪');
  const rowsOk = [{t: 1, ok: true}], rowsBad = [{t: 1, ok: false}];
  ok(decide(rowsOk, null, 'warn').status === 'pass', 'كله مطابق', 'PASS');
  ok(decide(rowsBad, null, 'warn').status === 'warn' && decide(rowsBad, null, 'warn').exit === 0, 'اختلاف في النسخة الأولى', 'WARN وexit ٠');
  ok(decide(rowsBad, null, 'fail').status === 'fail' && decide(rowsBad, null, 'fail').exit === 1, 'اختلاف بشدة fail', 'FAIL وexit ١');
  ok(decide(rowsBad, {episode: 'e', render_sha256: 'x', approved_by: 'اسلام', decision: 486}, 'fail').status === 'exception', 'اختلاف مع استثناء', 'استثناء معتمد وexit ٠');
  // الاستثناء مربوط ببصمة الماستر: رندر جديد = بصمة جديدة = الاستثناء مابيطابقش
  const tmp = `${process.env.TMPDIR || '/tmp'}/caption-exc-selftest.json`;
  fs.writeFileSync(tmp, JSON.stringify({exceptions: [
    {episode: 'ep1', render_sha256: 'aaa', approved_by: 'اسلام', decision: 486},
    {episode: 'ep1', render_sha256: 'bbb', approved_by: null, decision: 486},
  ]}));
  ok(!!findException(tmp, 'ep1', 'aaa'), 'استثناء مطابق', 'اتلقى');
  ok(!findException(tmp, 'ep1', 'ccc'), 'رندر جديد (بصمة تانية)', 'الاستثناء انتهى أوتوماتيك');
  ok(!findException(tmp, 'ep1', 'bbb'), 'استثناء من غير معتمِد', 'مرفوض');
  ok(!findException(tmp, 'ep2', 'aaa'), 'حلقة تانية', 'مرفوض');
  // القفل مكتفي بذاته: الإعدادات بتتقرا من القفل مش من الافتراضيات
  const lockCfg = (l) => ({band: Array.isArray(l.band) ? l.band : [1344, 1474], mask: l.mask && l.mask.w ? l.mask : {w: 135, h: 12, ink: 170}});
  const c1 = lockCfg({band: [1200, 1300], mask: {w: 200, h: 20, ink: 150}});
  ok(c1.band[0] === 1200 && c1.mask.w === 200 && c1.mask.ink === 150, 'الإعدادات من القفل', 'باند وماسك وعتبة من الملف');
  const c2 = lockCfg({});
  ok(c2.band[0] === 1344 && c2.mask.w === 135, 'قفل قديم من غير إعدادات', 'افتراضي آمن');
  console.log(bad === 0 ? '\nselftest عدّى ✓' : `\nselftest فشل — ${bad} حالة`);
  process.exit(bad === 0 ? 0 : 1);
}

// ---------------- write ----------------
if (has('--write')) {
  const video = arg('--video'), out = arg('--lock');
  if (!video || !out) { console.error('لازم --video و --lock'); process.exit(2); }
  if (!fs.existsSync(video)) { console.error(`مفيش ملف: ${video}`); process.exit(2); }
  const cfg = DEFAULT_CFG();
  const t0 = Date.now();
  let frames;
  try { frames = await masksFor(video, cfg, EVERY); }
  catch (e) { console.error(`مقدرتش أقرا الفيديو: ${String(e.message).split('\n')[0]}`); process.exit(2); }
  const ms = Date.now() - t0;
  if (!frames.length) { console.log('مش منطبق  — مفيش فريمات في الباند، مفيش بصمة تتكتب'); process.exit(3); }
  const cap = arg('--captions');
  const lock = {
    version: 1,
    episode: arg('--episode') || null,
    built_at: new Date().toISOString(),
    render_sha256: sha256(fs.readFileSync(video)),
    band: cfg.band,
    mask: cfg.mask,
    every: EVERY,
    duration: duration(video),
    captions_sha256: cap && fs.existsSync(cap) ? sha256(fs.readFileSync(cap)) : null,
    samples: frames.map((f) => ({t: f.t, ink: f.ink, mask: f.bits.toString('base64')})),
  };
  fs.writeFileSync(out, JSON.stringify(lock, null, 1) + '\n');
  const inked = frames.filter((f) => f.ink > 0.005).length;
  console.log(`قفل اتكتب: ${out} · حلقة ${lock.episode || '—'} · ${frames.length} عيّنة (${inked} فيها حبر) · باند ${cfg.band.join('–')} · مرور واحد ${ms}ms`);
  console.log(`بصمة الماستر: ${lock.render_sha256}`);
  process.exit(0);
}

// ---------------- verify ----------------
const video = arg('--video'), lockPath = arg('--lock');
if (!video || !lockPath) { console.error('usage: node qa/caption-lock.mjs --video <master.mp4> --lock <ep.caption-lock.json> [--exceptions qa/caption-exceptions.json] [--severity warn|fail]'); process.exit(2); }
if (!fs.existsSync(video)) { console.error(`مفيش ملف: ${video}`); process.exit(2); }
if (!fs.existsSync(lockPath)) { console.log(`مش منطبق  — مفيش قفل (${lockPath}): الماستر ده اتعمل قبل م٣`); process.exit(3); }

const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
// القفل مكتفي بذاته: الباند ومقاس الماسك وعتبة الحبر والفاصل من الملف نفسه
const cfg = {
  band: Array.isArray(lock.band) && lock.band.length === 2 ? lock.band : [1344, 1474],
  mask: lock.mask && lock.mask.w && lock.mask.h ? lock.mask : {w: 135, h: 12, ink: 170},
};
const every = Math.max(1, Math.round(Number(lock.every ?? 1)));
const renderSha = sha256(fs.readFileSync(video));
const t0 = Date.now();
let frames;
try { frames = await masksFor(video, cfg, every); }
catch (e) { console.error(`مقدرتش أقرا الفيديو: ${String(e.message).split('\n')[0]}`); process.exit(2); }
const ms = Date.now() - t0;

const rows = (lock.samples || []).map((s) => {
  const idx = Math.round(s.t / every);
  const f = frames[idx];
  if (!f) return {t: s.t, ok: false, agreement: 0, why: 'الفريم مش موجود (الماستر أقصر من القفل)'};
  const a = agreement(s.mask, f.bits.toString('base64'));
  return {t: s.t, ok: a >= 1 - TOL, agreement: a};
});
if (!rows.length) { console.log('مش منطبق  — القفل مفيهوش عيّنات'); process.exit(3); }
// ثواني جديدة فيها حبر ومش في القفل = كابشن اتضاف بعد الرندر
const newInked = frames.slice(lock.samples.length).filter((f) => f.ink > 0.005).length;
if (newInked) rows.push({t: `+${newInked}`, ok: false, agreement: 0, why: `${newInked} ثانية جديدة فيها حبر مش في القفل`});

const exc = findException(arg('--exceptions') ?? 'qa/caption-exceptions.json', lock.episode, renderSha);
const d = decide(rows, exc, SEVERITY);
const worst = rows.reduce((w, r) => (r.agreement < w.agreement ? r : w), rows[0]);
const sameRender = renderSha === lock.render_sha256;
const inked = rows.filter((r) => typeof r.t === 'number' && r.agreement > 0).length;

console.log(`قفل: ${lockPath} · حلقة ${lock.episode || '—'} · باند ${cfg.band.join('–')} · ماسك ${cfg.mask.w}×${cfg.mask.h}@${cfg.mask.ink} · ${rows.length} عيّنة · كل ${every}ث · سماحية ${(TOL * 100).toFixed(1)}٪ · مرور واحد ${ms}ms`);
console.log(`الماستر: ${sameRender ? 'نفس الماستر اللي اتقفل' : `ماستر مختلف (بصمة ${renderSha.slice(0, 12)}… بدل ${String(lock.render_sha256).slice(0, 12)}…)`}`);
if (d.status === 'pass') {
  console.log(`PASS  قفل نص الكابشن — ${rows.length}/${rows.length} عيّنة مطابقة · أضعف عيّنة ${(worst.agreement * 100).toFixed(1)}٪`);
} else if (d.status === 'exception') {
  console.log(`WARN  قفل نص الكابشن — ${rows.filter((r) => !r.ok).length} عيّنة مختلفة، بس فيه استثناء معتمد: ${exc.approved_by} · ${exc.decision ? 'قرار ' + exc.decision : 'رسالة ' + exc.approval_message} · ${exc.reason || 'بدون سبب مكتوب'}`);
} else {
  const badRow = rows.find((r) => !r.ok);
  console.log(`${d.status === 'fail' ? 'FAIL' : 'WARN'}  قفل نص الكابشن — ${rows.filter((r) => !r.ok).length}/${rows.length} عيّنة مختلفة (أضعف ${(worst.agreement * 100).toFixed(1)}٪${worst.why ? ' · ' + worst.why : ' عند ' + worst.t + 's'}) ومفيش استثناء معتمد للماستر ده`);
  if (d.status === 'warn') console.log('      النسخة الأولى WARN (قرار ٤٨٦) — بتتحول FAIL بعد تشغيل الباني الموحد.');
}
process.exit(d.exit);
