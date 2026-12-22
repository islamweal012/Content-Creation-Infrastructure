#!/usr/bin/env node
// بروتوكول «صفر ذاكرة» — أول أمر في أي مهمة. كل حاجة من القرص والـgit، مفيش كتابة يدوية.
// الاستخدام: node qa/boot.mjs --task <build|review|publish|research> [--write-start-here]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const args = process.argv.slice(2);
const arg = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const task = arg('--task') || 'build';
const TASKS = { build: ['الفيديو والرندرة', 'الصوت', 'المحتوى والشرع'],
  review: ['النص والكابشن', 'الهوية واللوجو', 'الفيديو والرندرة'],
  publish: ['النشر والمنصات', 'التواصل والتسليم', 'الخواتم حسب'],
  research: ['المحتوى والشرع', 'النص والكابشن'] };

const git = (...a) => { try { return execFileSync('git', ['-C', ROOT, ...a], { encoding: 'utf8' }).trim(); } catch { return ''; } };
const sha256 = (p) => { try { return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex'); } catch { return null; } };
const line = (c = '─') => c.repeat(64);

// (أ) git
console.log(line());
console.log('BOOT — بروتوكول صفر ذاكرة · مهمة: ' + task);
console.log(line());
console.log('HEAD: ' + (git('rev-parse', 'HEAD') || 'غير متاح'));
console.log('الفرع: ' + (git('rev-parse', '--abbrev-ref', 'HEAD') || '?'));
console.log('\nآخر ٥ كوميتات:');
for (const l of (git('log', '-5', '--pretty=%h · %ad · %s', '--date=short') || '').split('\n').filter(Boolean)) console.log('  ' + l);

// (أ-٢) الملفات المرجعية الإلزامية — رادار المصادر + بروفايل الصوت + الـblueprint
// قاعدة: مفيش ملف إلزامي غير لو اتولد واترفع فعلًا. الحاجة اللي لسه بتتولد تبقى اختياري.
console.log('\n' + line());
const sortDeep = (v) => Array.isArray(v) ? v.map(sortDeep)
  : (v && typeof v === 'object') ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortDeep(v[k])])) : v;
const canonHash = (o) => crypto.createHash('sha256').update(JSON.stringify(sortDeep(o))).digest('hex');
let hardFail = [];

// قرار ٤١٥: المقارنة مع HEAD الريموت الحقيقي على GitHub (ls-remote) — مش مع origin المحلي
{
  const localHead = git('rev-parse', 'HEAD');
  const remoteHead = (() => { const r = git('ls-remote', 'origin', 'HEAD'); return r ? r.split(/\s+/)[0] : ''; })();
  if (!remoteHead) console.log('HEAD الريموت: غير متحقق (ls-remote فشل — مفيش شبكة؟) — مش دليل على التطابق');
  else if (remoteHead === localHead) console.log('HEAD الريموت: مطابق (' + remoteHead.slice(0, 8) + ')');
  else hardFail.push('الكلون المحلي مش عند HEAD الريموت: محلي ' + (localHead || '?').slice(0, 8) + ' · GitHub ' + remoteHead.slice(0, 8) + ' — اعمل git pull قبل أي شغل');
}
// الرادار — إلزامي
try {
  const radarPath = path.join(ROOT, 'Library/sources-radar.json');
  const rj = JSON.parse(fs.readFileSync(radarPath, 'utf8'));
  const full = canonHash(rj);
  console.log(`radar: ${full.slice(0, 8)} · ${rj.approved_to_clip.length} معتمد · ${rj.watch_only.length} مراقبة · ${rj.reference_only.length} مرجع · ${rj.blocked_content_id.length} محظور`);
  const pinPath = path.join(ROOT, 'Library/radar-mirror.sha256');
  const pin = fs.readFileSync(pinPath, 'utf8').trim();
  if (pin !== full) hardFail.push(`بصمة الرادار (${full.slice(0, 8)}) مش مطابقة لبصمة المزامنة (${pin.slice(0, 8)}) — عدّل نسخة من النسختين؟ زامن قبل أي شغل`);
  const mirror = process.env.RADAR_MIRROR || arg('--radar-mirror');
  if (mirror && fs.existsSync(mirror)) {
    const mh = canonHash(JSON.parse(fs.readFileSync(mirror, 'utf8')));
    if (mh !== full) hardFail.push(`نسخة zad (${mh.slice(0, 8)}) والنسخة المحلية (${full.slice(0, 8)}) مختلفين — زامن قبل أي شغل`);
    else console.log(`radar-mirror: ${mh.slice(0, 8)} مطابق`);
  }
} catch (e) {
  hardFail.push('sources-radar.json ناقص أو مش JSON صالح: ' + e.message);
}
// بروفايل الصوت — إلزامي
try {
  const vp = JSON.parse(fs.readFileSync(path.join(ROOT, 'tts/voice-profile.json'), 'utf8'));
  console.log(`voice: ${vp.voice.name} · ${vp.pacing.pace} · وقفة الحديث ${vp.pacing.hadith_rule.pause_seconds} ث`);
} catch (e) { hardFail.push('tts/voice-profile.json ناقص أو مش JSON صالح: ' + e.message); }
// الـblueprint — الأصل في zad، ونسخة CCI بتتولد منه. بصمة المزامنة لازم تطابق.
// قرار ٢٠ ديسمبر ٢٠٢٦: الـblueprint إلزامي في CCI — ناقص = hard fail (البوت بيقف). لو بصمة المزامنة ناقصة كمان = hard fail.
try {
  const bpBuf = fs.readFileSync(path.join(ROOT, 'Library/production-master-blueprint.md'));
  const bpH = crypto.createHash('sha256').update(bpBuf).digest('hex');
  console.log(`blueprint: ${bpH.slice(0, 8)} · ${bpBuf.toString('utf8').split('\n').length} سطر`);
  try {
    const bPin = fs.readFileSync(path.join(ROOT, 'Library/blueprint-mirror.sha256'), 'utf8').trim();
    if (bPin !== bpH) hardFail.push(`بصمة الـblueprint (${bpH.slice(0, 8)}) مش مطابقة لبصمة المزامنة (${bPin.slice(0, 8)}) — الأصل في zad اتغيّر؟ زامن نسخة CCI`);
  } catch { hardFail.push('Library/blueprint-mirror.sha256 ناقص — مفيش بصمة مزامنة، مش قادر أتحقق من التطابق'); }
} catch { hardFail.push('Library/production-master-blueprint.md ناقص — النسخة المرجعية إلزامية في CCI'); }
// الـlexicon — اختياري لحد ما يتولد ويرتفع
try {
  const lx = JSON.parse(fs.readFileSync(path.join(ROOT, 'Library/egyptian-lexicon.json'), 'utf8'));
  console.log(`lexicon: ${Object.keys(lx).length} مفتاح`);
} catch { console.log('lexicon: missing (اختياري — بيتولد في دفعة الليل)'); }
if (hardFail.length) {
  console.error('\n!! BOOT متوقف — ملفات مرجعية إلزامية فيها مشكلة:');
  for (const f of hardFail) console.error('   - ' + f);
  process.exit(3);
}

// (ب) حالة الأدوات
console.log('\n' + line());
console.log('حالة الأدوات (من Library/tools-status.json — الحالة من فحص فعلي)');
const tsPath = path.join(ROOT, 'Library/tools-status.json');
let tools = [];
try { const j = JSON.parse(fs.readFileSync(tsPath, 'utf8')); tools = j.tools || []; console.log('آخر فحص للجدول: ' + (j.checked_at || '?')); }
catch { console.log('!! Library/tools-status.json مش موجود أو مش صالح'); }
// الحالة تتحسب «متحققة» لو بدأت بـشغال / معتمد / مقيس — والجدول فيه صيغ حالة متعددة،
// والاعتماد على «شغال» بالحرف كان بيصنّف أدوات معتمدة ومقيسة كإنها مش مسجلة.
// الحالة الأصلية بتتطبع بنصها جانب الاسم — الرمز لوحده مش معلومة.
const isVerified = (st) => { const v = String(st || '').trim();
  // «شغال» لازم تكون لوحدها — أي وصف بعدها (جزئي · بحجب متقطع · …) = تحذير مش اعتماد
  return v === 'شغال' || /^(معتمد|مقيس)/.test(v); };
for (const t of tools) {
  console.log(`  ${isVerified(t.status) ? '✓' : '?'} ${t.name}: ${t.status} · ${t.access || ''} · آخر فحص: ${t.last_checked || 'مفيش'}`);
}
const unverified = tools.filter((t) => !isVerified(t.status)).map((t) => t.name);
if (unverified.length) console.log('  ⚠ غير متحقق: ' + unverified.join(' · '));

// (ج) حالة الحلقات + بصمات
console.log('\n' + line());
console.log('حالة الحلقات (من episodes-status.md و ops.md)');
for (const f of ['Library/episodes-status.md', 'Library/ops.md']) {
  const p = path.join(ROOT, f);
  if (!fs.existsSync(p)) { console.log(`  !! ${f} مش موجود`); continue; }
  const txt = fs.readFileSync(p, 'utf8');
  const heads = txt.split('\n').filter((l) => /^#{2,3} /.test(l)).map((l) => l.replace(/^#+ /, '').trim());
  console.log(`  ${f}: ${heads.slice(0, 6).join(' · ')}`);
  const paths = [...txt.matchAll(/(\/downloads\/[^\s`)\]]+|Library\/[^\s`)\]]+\.(?:md|json|csv|pdf|mp4))/g)].map((m) => m[1]);
  for (const rel of [...new Set(paths)].slice(0, 8)) {
    const full = path.isAbsolute(rel) ? rel : path.join(ROOT, rel);
    const h = sha256(full);
    console.log(`    ${rel} → ${h ? 'sha256:' + h.slice(0, 16) + '…' : 'الملف مش موجود في مساحة الوكيل (بصمة غير متحققة)'}`);
  }
}

// (د) البنود النشطة للمهمة + الملغية
console.log('\n' + line());
console.log(`البنود النشطة للمهمة (${task}): ${(TASKS[task] || []).join(' · ')}`);
let chk = '';
try { chk = fs.readFileSync(path.join(ROOT, 'Library/checklist.md'), 'utf8'); } catch {}
for (const f of fs.readdirSync(path.join(ROOT, 'Library')).filter((x) => x.startsWith('checklist-') && x.endsWith('.md') && x !== 'checklist-history.md').sort()) {
  chk += '\n' + fs.readFileSync(path.join(ROOT, 'Library', f), 'utf8');
}
for (const g of TASKS[task] || []) {
  const m = new RegExp('^### ' + g.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'm').exec(chk);
  if (!m) { console.log(`  !! مجموعة «${g}» مش موجودة`); continue; }
  const rest = chk.slice(m.index + 4);
  const j = rest.indexOf('\n### '); const k = rest.indexOf('\n## ');
  const seg = rest.slice(0, Math.min(j < 0 ? rest.length : j, k < 0 ? rest.length : k));
  const n = (seg.match(/^\d+\. /gm) || []).length;
  console.log(`  ${g}: ${n} بند — التفاصيل في Library/checklist.md`);
}
try {
  const sup = JSON.parse(fs.readFileSync(path.join(ROOT, 'Library/superseded-decisions.json'), 'utf8'));
  const all = [...(sup.void || []), ...(sup.superseded || [])];
  // ملغية بسب أخذ البديل — مش أرقام عريانة (عشان محدش يقرا رقم ويطبّق قاعدة قديمة)
  const notes = {};
  const AR = '٠١٢٣٤٥٦٧٨٩';
  const en = (x) => x.replace(/[٠-٩]/g, (c) => AR.indexOf(c));
  const files = ['Library/decisions-log.md', ...fs.readdirSync(path.join(ROOT, 'Library/decisions'))
    .filter((f) => f.startsWith('log-')).sort().map((f) => 'Library/decisions/' + f)];
  for (const f of files) {
    for (const ln of fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n')) {
      const m = /^\|\s*([٠-٩]+)\s*\|/.exec(ln);
      if (!m) continue;
      const cells = ln.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
      const note = ((cells[3] || '') + ' ' + (cells[cells.length - 1] || '')).replace(/\*\*/g, '');
      const rep = /حل محله:?[\s]*([٠-٩]+)/.exec(note);
      if (rep) notes[Number(en(m[1]))] = 'حل محله ' + rep[1];
      else {
        const alt = /(?:بقرار|التنفيذ على|البديل)\s*([٠-٩]+)/.exec(note);
        const st = /status:\s*(void|superseded|partial)[^—|]*[—|]?\s*([^.]{0,110})/.exec(note);
        const body = (st ? st[2] : note).replace(/\s+/g, ' ').trim();
        notes[Number(en(m[1]))] = (alt ? 'البديل ' + alt[1] + ' · ' : '') + (body ? '«' + body.slice(0, 100) + '»' : 'السبب مش مكتوب — محتاج مراجعة');
      }
    }
  }
  console.log('\nقرارات ملغية/مستبدلة (متعتمدش عليها):');
  for (const n of all) console.log(`  ${n} — ${notes[n] || 'السبب مش مقروء من السجل'}`);
  console.log('  ⚠ ملاحظة: «٩١» و«١٣٦» ملغيين في **سلطة النشر** (حل محلهم ٢٨٢: النشر اليدوي من جهاز اسلام) — **مش** في قاعدة الـIP المصري. قاعدة الـIP سارية من ١٣٨ وبند النشر ٤٢.');
  // حارس: قرارات حيوية ممنوع تظهر في قائمة الملغية
  const VITAL = { 138: 'الـIP المصري لتيك توك', 282: 'النشر اليدوي من جهاز اسلام',
    287: 'شريط التقدم', 292: 'gemini Free Tier', 293: 'Clean Plate' };
  const bad = Object.keys(VITAL).map(Number).filter((n) => all.includes(n));
  if (bad.length) {
    console.log('\nFAIL حارس القرارات الحيوية: ' + bad.map((n) => `${n} (${VITAL[n]})`).join(' · ') + ' ظهرت في قائمة الملغية — راجع التصنيف قبل أي شغل');
    process.exitCode = 1;
  } else {
    console.log('PASS حارس القرارات الحيوية: مفيش قرار حيوي في قائمة الملغية');
  }
} catch { console.log('!! superseded-decisions.json مش متاح'); }

console.log('\n' + line());
console.log('الإيصال: اذكر HEAD + مخرج boot + مخرج gate.mjs مع كل تسليم. أي رقم مش مقاس = «غير متحقق».');
console.log(line());

// توليد START-HERE من نفس المصدر
if (args.includes('--write-start-here')) {
  const rules = [
    '٣ هاشتاجات بالظبط في كل كابشن منصة.',
    'الكابشن بيتبني على كلمات بحث من vidIQ / Metricool / Windsor **في المتصفح** — مش من الذاكرة (بند النشر ٤٣).',
    'كل رفع من **IP مصري** — قِسه من **جوّه المتصفح** قبل الرفع (بند النشر ٤٢).',
    '**ممنوع** أي فيديو على قناة يوتيوب الحية غير الفيديو النهائي اللي اسلام بيرفعه بنفسه (قرار ٢٩٥ ملحق أ).',
    '**موافقة اسلام لكل فيديو** قبل النشر، بكلمة «انشر» ووقت (قرار ٢٨٢).',
    '**«اتأكدت» = فيه رقم.** أي جواب فيه «اتأكدت» لازم معاه الرقم والطريقة، وإلا يتكتب «مش متحقق».',
    '**قبل ما تقول «مش موجود» أو «مش متوصل»**: دوّر في `tools find` وفي جلسات المتصفح.',
    '**مفيش رقم قرار جديد** من غير موافقة اسلام على نصه ورقمه.',
    '**قِس اللمعان واللون والبصمة — مش بعينك.**',
    '**أي تسليم يعدّي `node qa/boot.mjs --task <...>` و`node qa/gate.mjs`** — والاتنين بأرقام وexit code.',
  ];
  const body = ['---', 'id: START-HERE', 'type: library', 'aliases: [ابدأ من هنا, كارت التشغيل, START-HERE]',
    'generated: true', 'generator: qa/boot.mjs --write-start-here', '---',
    '# ابدأ من هنا — كارت تشغيل', '',
    '> **الملف ده متولّد آليًا من `qa/boot.mjs` — ممنوع تعديله بالإيد.** أي تعديل يدوي يتلغي في التوليد الجاي.',
    '> أول ملف يتقرا في أي شغل. المرجع الكامل في المكتبة.', ''];
  rules.forEach((r, i) => body.push(`${i + 1}. ${r}`));
  body.push('', '**المرجع الكامل:** `Library/checklist.md` + أجزاؤه · `Library/decisions-log.md` · `qa/failure_ledger.json` · `Library/counts.md` · `Library/tools-status.json`.', '');
  fs.writeFileSync(path.join(ROOT, 'Library/START-HERE.md'), body.join('\n'), 'utf8');
  console.log('اتولّد: Library/START-HERE.md (آليًا)');
}
