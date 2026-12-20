/**
 * tts/providers/gemini.mjs — Gemini TTS (أداة المنصة speak) — الصوت المعتمد Sadaltager.
 *
 * ملاحظة صلاحية: أداة speak متاحة للـmain agent بس، ومش متاحة لسكربتات الريبو ولا للـCI.
 * فالمزود ده بيكتب «ملف طلب» كامل (النص + الـinstructions الرسمية + الصوت) وmain بينفّذه.
 * كمان أمر tts في gemini-api-cli ممنوع (قرار ٢٩٢) فمفيش مسار تاني مدفوع.
 */
import fs from 'node:fs';
import path from 'node:path';
import { defineProvider, ProviderError } from './base.mjs';

const ROOT = process.cwd();
const PROFILE = path.join(ROOT, 'tts/voice-profile.json');

function loadProfile() {
  try { return JSON.parse(fs.readFileSync(PROFILE, 'utf8')); }
  catch (e) { throw new ProviderError('tts/voice-profile.json مش موجود أو مش صالح: ' + e.message, 'NO_PROFILE'); }
}

export default defineProvider({
  id: 'gemini',
  label: 'Gemini TTS (speak) · Sadaltager',
  needsKey: false,
  envKeys: [],
  voiceClone: { supported: false, minSampleSeconds: null, note: 'مفيش استنساخ صوت في أداة speak' },
  egyptian: { level: 'verified', note: 'الصوت المعتمد رسميًا ٢٠ ديسمبر ٢٠٢٦ (اسلام سمع Sadaltager واعتمده)', source: 'tts/voice-profile.json' },
  cost: { freeTier: 'أداة المنصة — مفيش فاتورة API', paid: 'مفيش', source: 'tts/voice-profile.json' },

  async synthesize({ text, instructions, voice, outPath, useTags = true, prepared = null }) {
    const profile = loadProfile();
    const body = text && text.trim()
      ? text
      : (prepared && (useTags ? prepared.tts_text_gemini : prepared.tts_text)) || '';
    if (!body) throw new ProviderError('مفيش نص للتوليد', 'NO_TEXT');
    const request = {
      provider: 'gemini',
      voice: voice || profile.voice.name,
      instructions: instructions || profile.instructions.text,
      instructions_id: profile.instructions.id,
      text: body,
      how_to_run: 'main: tools speak — نفس text ونفس instructions ونفس voice. الملف ده هو الطلب الكامل.',
      created_at: new Date().toISOString()
    };
    const reqDir = path.join(ROOT, 'tts/requests');
    fs.mkdirSync(reqDir, { recursive: true });
    const reqPath = outPath
      ? outPath.replace(/\.[^.]+$/, '') + '.speak.json'
      : path.join(reqDir, 'speak-' + Date.now() + '.json');
    fs.writeFileSync(reqPath, JSON.stringify(request, null, 2) + '\n', 'utf8');
    return {
      manual: true,
      provider: 'gemini',
      voice: request.voice,
      path: null,
      requestPath: reqPath,
      note: 'أداة speak مش متاحة من السكربت — main بينفّذ الطلب ويحط ملف الصوت اللي رجع.'
    };
  }
});
