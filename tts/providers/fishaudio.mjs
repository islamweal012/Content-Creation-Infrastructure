/**
 * tts/providers/fishaudio.mjs — Fish Audio (استنساخ صوت من عينة قصيرة).
 * محتاج: FISH_AUDIO_API_KEY · اختياري: FISH_AUDIO_MODEL (reference_id لصوت مستنسخ).
 */
import fs from 'node:fs';
import path from 'node:path';
import { defineProvider, ProviderError, requireEnv } from './base.mjs';

export default defineProvider({
  id: 'fishaudio',
  label: 'Fish Audio · Voice Clone',
  needsKey: true,
  envKeys: ['FISH_AUDIO_API_KEY'],
  voiceClone: { supported: true, minSampleSeconds: 10, note: 'استنساخ من عينة قصيرة (Enhanced voice cloning حتى على Free)' },
  egyptian: { level: 'unknown', note: 'مش متأكد من جودة العامية المصرية — محتاج عينة تجربة', source: 'https://fish.audio/pricing' },
  cost: { freeTier: '8,000 كردت/شهر (~٧ دقايق) · ٥٠٠ حرف للتوليد الواحد · ٣ خانات صوت', paid: 'Plus $15/شهر (250k كردت ~٢٠٠ دقيقة)', source: 'https://fish.audio/pricing' },

  async synthesize({ text, voice, outPath, format = 'mp3' }) {
    requireEnv(['FISH_AUDIO_API_KEY'], 'fishaudio');
    if (!text || !text.trim()) throw new ProviderError('مفيش نص للتوليد', 'NO_TEXT');
    const ref = voice || process.env.FISH_AUDIO_MODEL;
    if (!ref) throw new ProviderError('لازم reference_id لصوت مستنسخ (--voice أو FISH_AUDIO_MODEL)', 'NO_VOICE');
    const t0 = Date.now();
    const res = await fetch('https://api.fish.audio/v1/tts', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + process.env.FISH_AUDIO_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ text, reference_id: ref, format, chunk_length: 200, normalize: true })
    });
    if (!res.ok) throw new ProviderError('Fish Audio رفض الطلب: HTTP ' + res.status + ' — ' + (await res.text()).slice(0, 300), 'HTTP_ERROR');
    fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
    fs.writeFileSync(outPath, Buffer.from(await res.arrayBuffer()));
    return { provider: 'fishaudio', voice: ref, path: outPath, ms: Date.now() - t0 };
  }
});
