#!/usr/bin/env node
/**
 * tts/synthesize.mjs — تشغيل أي مزود على ملف prepared.json (اللي طالع من prepare-egyptian.mjs).
 *
 *   node tts/synthesize.mjs --provider edge --in tts/test/prepared.json --out tts/test/raw.wav
 *   node tts/synthesize.mjs --provider gemini --in tts/test/prepared.json --out tts/test/raw.wav
 *   node tts/synthesize.mjs --provider edge --in prepared.json --out raw.mp3 --humanize human.wav
 *
 * ملاحظة: gemini بيرجّع ملف طلب (manual) لأن أداة speak للـmain بس.
 */
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { getProvider } from './providers/index.mjs';

const argv = process.argv.slice(2);
const arg = (k, d = null) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : d; };

const providerId = arg('--provider');
const inPath = arg('--in');
const outPath = arg('--out');
const humanizeTo = arg('--humanize');
const voice = arg('--voice');
const useTags = !argv.includes('--no-tags');

if (!providerId || !inPath || !outPath) {
  console.error('الاستخدام: node tts/synthesize.mjs --provider <id> --in prepared.json --out raw.wav [--voice X] [--humanize human.wav]');
  process.exit(2);
}
const prepared = JSON.parse(fs.readFileSync(inPath, 'utf8'));
const text = providerId === 'gemini' && useTags ? prepared.tts_text_gemini : prepared.tts_text;
const provider = getProvider(providerId);

const res = await provider.synthesize({ text, voice, outPath, prepared });
if (res.manual) {
  console.log('طلب مكتوب (مش صوت): ' + res.requestPath);
  console.log('main بينفّذ tools speak بنفس text/instructions/voice، وبعدها يشغّل humanize-audio على اللي رجع.');
  process.exit(0);
}
console.log('اتولد: ' + res.path + ' · ' + res.provider + ' · ' + res.voice + ' · ' + res.ms + 'ms');

if (humanizeTo) {
  const r = spawnSync(process.execPath, ['tts/humanize-audio.mjs', '--in', res.path, '--out', humanizeTo], { stdio: 'inherit' });
  process.exit(r.status || 0);
}
