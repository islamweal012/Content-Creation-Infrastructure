#!/usr/bin/env node
// qa/deliver-gate.mjs — التسليم ممنوع إلا لو qa/gate.mjs خرج بـ0.
//
// السبب (٢٤ ديسمبر ٢٠٢٦): v15 عدّى للمراجعة والتسليم والبوابة كانت فيه ١٨ FAIL مسجّلة —
// لأن مفيش سكربت ولا CI بيقرا كود خروج البوابة. الملف ده هو المسار الوحيد المسموح للتسليم:
// بيشغّل البوابة، ولو الكود مش 0 مابيلمسش الماستر ومابيكتبش أي ملف تسليم.
//
// الاستخدام:
//   node qa/deliver-gate.mjs --video master.mp4 --to /downloads/ep.mp4 -- --caption cap.txt --srt ep.srt ...
//   node qa/deliver-gate.mjs --video master.mp4 --dry-run -- ...   # بوابة بس، بدون نسخ
//
// كل اللي بعد `--` بيتنقل للبوابة زي ما هو (--video بيتحط لوحده من --video).
// الخروج: 0 = اتسلّم · 1 = البوابة رفضت · 2 = البوابة مجموعها مش مطابق (خطأ عد) · 3 = خطأ استخدام.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const argv = process.argv.slice(2);
const arg = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const video = arg('--video');
const to = arg('--to');
const dry = argv.includes('--dry-run');
const sep = argv.indexOf('--');
const passthrough = sep >= 0 ? argv.slice(sep + 1) : [];

if (!video) {
  console.error('usage: node qa/deliver-gate.mjs --video <master.mp4> --to <delivery.mp4> [--dry-run] [-- <gate args>]');
  process.exit(3);
}
if (!fs.existsSync(video)) {
  console.error('deliver-gate: الماستر مش موجود: ' + video);
  process.exit(3);
}
if (!dry && !to) {
  console.error('deliver-gate: مفيش --to — التسليم محتاج مسار. (لو عايز البوابة بس استخدم --dry-run)');
  process.exit(3);
}

const gate = path.join(path.dirname(new URL(import.meta.url).pathname), 'gate.mjs');
const r = spawnSync('node', [gate, '--video', video, ...passthrough], { stdio: 'inherit' });
const code = r.status === null ? 1 : r.status;

if (code !== 0) {
  console.log(`\nDELIVERY: BLOCKED — البوابة خرجت ${code}. الماستر مااتنسخش ولا اتحرك.`);
  process.exit(code === 2 ? 2 : 1);
}

if (dry) {
  console.log('\nDELIVERY: ALLOWED — البوابة خرجت 0 (--dry-run: مفيش نسخ).');
  process.exit(0);
}

fs.mkdirSync(path.dirname(path.resolve(to)), { recursive: true });
fs.copyFileSync(video, to);
const sha = createHash('sha256').update(fs.readFileSync(to)).digest('hex');
const bytes = fs.statSync(to).size;
console.log(`\nDELIVERY: ALLOWED — البوابة خرجت 0. اتنسخ: ${to} · ${bytes} بايت · sha256 ${sha}`);
