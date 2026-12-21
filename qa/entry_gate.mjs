#!/usr/bin/env node
// بوابة دخول الكليبات — قاعدة ٢١ ديسمبر ٢٠٢٦ (قرار اسلام).
// مفيش ملف يدخل المكتبة غير وهو حامل: اسم شيخ/مصدر + slug + id في الاسم، ورابط مصدر، وتاريخ تحميل.
//   node qa/entry_gate.mjs --file <path> --kind preacher|stock --sheikh "<الاسم>" --source-url <url> --downloaded-at <YYYY-MM-DD> [--topic "..."]
// بيطبع PASS أو FAIL مع الأسباب. exit 1 لو فشل.
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };

const file = arg('--file');
const kind = (arg('--kind', 'preacher') || '').toLowerCase();
const sheikh = (arg('--sheikh') || '').trim();
const url = (arg('--source-url') || '').trim();
const dlAt = (arg('--downloaded-at') || '').trim();
const topic = (arg('--topic', '') || '').trim();

if (!file) { console.error('usage: node qa/entry_gate.mjs --file <path> --kind preacher|stock --sheikh "<name>" --source-url <url> --downloaded-at <YYYY-MM-DD>'); process.exit(2); }

const fails = [];
const warns = [];

// ١) الاسم: <sheikh>_<slug>_<id>.<ext> — كله ascii صغير وأرقام وشرطات
const base = path.basename(file);
const NAME_RE = /^([a-z0-9][a-z0-9-]{1,30})_([a-z0-9][a-z0-9-]{1,60})_([a-z0-9]{6,16})\.(mp4|mov|mkv|webm)$/;
const m = base.match(NAME_RE);
if (!m) fails.push(`اسم الملف مش بالشكل <sheikh>_<slug>_<id>.<ext> (مثال: samir-mostafa_threat-verse_303e442f.mp4) — الاسم الحالي: ${base}`);
if (/^video-[0-9a-f]{8}\./.test(base)) fails.push('اسم مجهول المصدر (video-<hash>) — ممنوع: الاسم لازم يحمل الشيخ والموضوع والـid');

// ٢) الاسم العربي للشيخ
if (kind === 'preacher' && !sheikh) fails.push('كليب واعظ من غير اسم الشيخ — ممنوع الدخول');
if (kind !== 'preacher' && kind !== 'stock') fails.push(`--kind لازم preacher أو stock (جاي: ${kind || 'فاضي'})`);

// ٣) رابط المصدر
if (!url) fails.push('مفيش --source-url');
else {
  if (!/^https?:\/\//i.test(url)) fails.push(`رابط المصدر مش http(s): ${url}`);
  const host = (() => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } })();
  const OK = ['pexels.com', 'pixabay.com', 'mixkit.co', 'youtube.com', 'youtu.be', 'm.youtube.com'];
  const BAD = ['videvo.net', 'zapsplat.com'];
  if (BAD.some((b) => host.endsWith(b))) fails.push(`مصدر ممنوع نهائيًا: ${host}`);
  else if (!OK.some((o) => host === o || host.endsWith('.' + o))) warns.push(`مصدر برّه القايمة المعتمدة (${host}) — يتأكد الإذن قبل التسجيل`);
}

// ٤) تاريخ التحميل
if (!dlAt) fails.push('مفيش --downloaded-at');
else if (!/^\d{4}-\d{2}-\d{2}$/.test(dlAt)) fails.push(`تاريخ التحميل مش YYYY-MM-DD: ${dlAt}`);
else {
  const t = Date.parse(dlAt + 'T00:00:00Z');
  if (Number.isNaN(t)) fails.push(`تاريخ غير صالح: ${dlAt}`);
  else if (t > Date.now() + 86400000) fails.push(`تاريخ التحميل في المستقبل: ${dlAt}`);
}

// ٥) الملف نفسه
if (!fs.existsSync(file)) fails.push(`الملف مش موجود: ${file}`);
else if (fs.statSync(file).size === 0) fails.push('الملف صفر بايت');

// ٦) الموضوع مطلوب للواعظ
if (kind === 'preacher' && !topic) warns.push('مفيش --topic (الموضوع) — بيسهّل الفلترة بعد كده');

for (const w of warns) console.error('WARN ' + w);
if (fails.length) {
  for (const f of fails) console.error('FAIL ' + f);
  console.error(`entry_gate: مرفوض — ${fails.length} سبب`);
  process.exit(1);
}
console.log(`entry_gate: PASS — ${base}${sheikh ? ' · ' + sheikh : ''}${topic ? ' · ' + topic : ''} · ${dlAt}`);
