/**
 * tts/providers/elevenlabs.mjs — ElevenLabs (Instant Voice Cloning من عينة ١٠ ثواني).
 * محتاج مفتاح: ELEVENLABS_API_KEY (من الخزنة — ما بيتكتبش في الريبو).
 * مفيش أي تسجيل أو دفع من السكربت: من غير مفتاح بيرمي MISSING_KEY وبيقول إيه المطلوب.
 */
import fs from 'node:fs';
import path from 'node:path';
import { defineProvider, ProviderError, requireEnv } from './base.mjs';

const API = 'https://api.elevenlabs.io/v1';

export default defineProvider({
  id: 'elevenlabs',
  label: 'ElevenLabs · Instant Voice Cloning',
  needsKey: true,
  envKeys: ['ELEVENLABS_API_KEY'],
  voiceClone: { supported: true, minSampleSeconds: 10, note: 'Instant Voice Cloning من ١٠ ثواني؛ الصوت المصري في الـVoice Library مكتوب عليه Egyptian' },
  egyptian: { level: 'unknown', note: 'العربية مدعومة (multilingual v2 / v3 / v4)، واللهجة بتيجي من الصوت المختار — محتاج عينة مصرية نسمعها قبل الاعتماد', source: 'https://elevenlabs.io/docs/overview/models' },
  cost: { freeTier: '10k حرف/شهر (خطة Free) — IVC مش متاح على Free', paid: 'Starter $6/شهر (30k حرف + IVC) · Creator $22/شهر (121k حرف + PVC)', source: 'https://elevenlabs.io/pricing' },

  async synthesize({ text, voice, outPath, model = 'eleven_multilingual_v2', stability = 0.45, similarity = 0.8 }) {
    requireEnv(['ELEVENLABS_API_KEY'], 'elevenlabs');
    if (!text || !text.trim()) throw new ProviderError('مفيش نص للتوليد', 'NO_TEXT');
    if (!voice) throw new ProviderError('لازم voice_id (صوت مصري أو صوت مستنسخ)', 'NO_VOICE');
    const t0 = Date.now();
    const res = await fetch(API + '/text-to-speech/' + encodeURIComponent(voice) + '?output_format=mp3_44100_128', {
      method: 'POST',
      headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ text, model_id: model, voice_settings: { stability, similarity_boost: similarity } })
    });
    if (!res.ok) throw new ProviderError('ElevenLabs رفض الطلب: HTTP ' + res.status + ' — ' + (await res.text()).slice(0, 300), 'HTTP_ERROR');
    fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
    fs.writeFileSync(outPath, Buffer.from(await res.arrayBuffer()));
    return { provider: 'elevenlabs', voice, path: outPath, ms: Date.now() - t0 };
  },

  async cloneVoice({ name, files }) {
    requireEnv(['ELEVENLABS_API_KEY'], 'elevenlabs');
    const form = new FormData();
    form.append('name', name || 'zad-egyptian');
    for (const f of files) form.append('files', new Blob([fs.readFileSync(f)]), path.basename(f));
    const res = await fetch(API + '/voices/add', { method: 'POST', headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY }, body: form });
    if (!res.ok) throw new ProviderError('استنساخ الصوت فشل: HTTP ' + res.status + ' — ' + (await res.text()).slice(0, 300), 'HTTP_ERROR');
    return await res.json();
  }
});
