#!/usr/bin/env node
// سكربت التحميل الموحّد — قاعدة ٢١ ديسمبر ٢٠٢٦.
// أي كليب جديد بيدخل من هنا بس. هو اللي بيسمّي الملف ويسجّل السطر في download-log.csv.
//   node qa/download.mjs --url <url> --sheikh "سمير مصطفى" --name-ascii samir-mostafa \
//        --topic "ترهيب: عاقبة الظلم" --id 303e442f --kind preacher [--out /downloads/lib_new] [--dry-run]
// بيطبع: المسار · المقاس · المدة · md5 · نتيجة entry_gate.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const flag = (k) => args.includes(k);

const url = (arg('--url') || '').trim();
const sheikh = (arg('--sheikh') || '').trim();
const ascii = (arg('--name-ascii') || '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '');
const topic = (arg('--topic', '') || '').trim();
const id = (arg('--id') || '').trim().toLowerCase();
const kind = (arg('--kind', 'preacher') || '').toLowerCase();
const outDir = arg('--out', '/downloads/lib_new');
const dry = flag('--dry-run');

const die = (msg) => { console.error('download: ' + msg); process.exit(1); };
if (!url) die('محتاج --url');
if (!ascii) die('محتاج --name-ascii (حروف إنجليزي صغيرة، مثل samir-mostafa)');
if (!id || !/^[a-z0-9]{6,16}$/.test(id)) die('محتاج --id (6–16 حرف/رقم من المصدر، مثل 303e442f أو رقم فيديو Pexels)');
if (kind === 'preacher' && !sheikh) die('كليب واعظ لازم --sheikh');
if (kind !== 'preacher' && kind !== 'stock') die('--kind لازم preacher أو stock');

const slug = (topic || 'clip').toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, '-')
  .replace(/[\u0600-\u06FF]/g, '')      // الاسم الإنجليزي هو اللي في الملف؛ العربي في السجل
  .replace(/-+/g, '-').replace(/^-|-$/g, '') || 'clip';
const ext = (path.extname(new URL(url).pathname) || '.mp4').toLowerCase();
const safeSlug = (slug || 'clip').slice(0, 60);
const fileName = `${ascii}_${safeSlug}_${id}${ext}`;
const dest = path.join(outDir, fileName);

if (dry) { console.log(JSON.stringify({ would_save_as: dest, sheikh, topic, url }, null, 1)); process.exit(0); }

fs.mkdirSync(outDir, { recursive: true });
if (fs.existsSync(dest)) die(`الملف موجود بالفعل: ${dest} — مش هنحمّل تاني`);

// تحميل (curl — بيشتغل مع Pexels/Pixabay/Mixkit ومش بيتعامل مع صفحات محمية)
try {
  execFileSync('curl', ['-sSL', '-A', 'Mozilla/5.0', '-o', dest, url], { stdio: ['ignore', 'ignore', 'inherit'] });
} catch (e) { die('التحميل فشل: ' + e.message); }
if (!fs.existsSync(dest) || fs.statSync(dest).size < 2000) die(`الملف صغير/فاضي: ${dest}`);

// بصمة ومقاسات — من الملف نفسه
const md5 = crypto.createHash('md5').update(fs.readFileSync(dest)).digest('hex');
let dur = '', wh = '';
try {
  dur = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', dest]).toString().trim();
  wh = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0:s=x', dest]).toString().trim().split('\n')[0];
} catch { /* المقاسات اختيارية */ }

// بوابة الدخول
let gateOk = true, gateOut = '';
try {
  gateOut = execFileSync('node', ['qa/entry_gate.mjs', '--file', dest, '--kind', kind, '--sheikh', sheikh, '--source-url', url, '--downloaded-at', new Date().toISOString().slice(0, 10), '--topic', topic]).toString().trim();
} catch (e) {
  gateOk = false;
  gateOut = (e.stdout ? e.stdout.toString() : '') + (e.stderr ? e.stderr.toString() : '');
}

// السطر في السجل
const log = 'Library/clips/download-log.csv';
const head = 'file,sheikh,topic,kind,source_url,downloaded_at,md5,resolution,duration_sec,gate';
if (!fs.existsSync(log)) fs.writeFileSync(log, head + '\n', 'utf8');
const row = [fileName, sheikh, topic.replace(/,/g, '،'), kind, url, new Date().toISOString().slice(0, 10), md5, wh, dur ? Number(dur).toFixed(2) : '', gateOk ? 'PASS' : 'FAIL']
  .map((v) => String(v).replace(/\r?\n/g, ' ')).join(',');
fs.appendFileSync(log, row + '\n', 'utf8');

console.log(`download: ${dest}`);
console.log(`  md5=${md5} · ${wh} · ${dur ? Number(dur).toFixed(2) + 's' : 'مدة؟'} · gate=${gateOk ? 'PASS' : 'FAIL'}`);
console.log('  ' + gateOut.replace(/\n/g, '\n  '));
if (!gateOk) process.exit(1);
