/**
 * tts/providers/minimax.mjs — MiniMax Speech-02 (HD / Turbo) + Voice Cloning.
 * محتاج: MINIMAX_API_KEY + MINIMAX_GROUP_ID.
 * تنبيه أمانة: قائمة اللغات المنشورة للموديل (٣٠+ لغة) مش بتذكر العربية صريح — لازم اختبار فعلي قبل الاعتماد.
 */
import fs from 'node:fs';
import path from 'node:path';
import { defineProvider, ProviderError, requireEnv } from './base.mjs';

export default defineProvider({
  id: 'minimax',
  label: 'MiniMax Speech-02-HD / Turbo',
  needsKey: true,
  envKeys: ['MINIMAX_API_KEY', 'MINIMAX_GROUP_ID'],
  voiceClone: { supported: true, minSampleSeconds: 10, note: 'استنساخ سريع من ١٠ ثواني (Rapid Voice Cloning)' },
  egyptian: { level: 'unknown', note: 'مش متأكد — قائمة اللغات المنشورة ما بترجّحش العربية المصرية، محتاج عينة تجربة', source: 'https://replicate.com/minimax/speech-02-hd/readme' },
  cost: { freeTier: 'مفيش باقة مجانية دائمة معلنة', paid: '$0.06/١٠٠٠ حرف (Turbo) · $0.10/١٠٠٠ حرف (HD) · استنساخ صوت $1.50', source: 'https://pyai.com/blog/minimax-pricing' },

  async synthesize({ text, voice, outPath, model = 'speech-02-hd', speed = 1.0 }) {
    requireEnv(['MINIMAX_API_KEY', 'MINIMAX_GROUP_ID'], 'minimax');
    if (!text || !text.trim()) throw new ProviderError('مفيش نص للتوليد', 'NO_TEXT');
    const t0 = Date.now();
    const res = await fetch('https://api.minimax.io/v1/t2a_v2?GroupId=' + encodeURIComponent(process.env.MINIMAX_GROUP_ID), {
      method: 'POST',
      headers: { authorization: 'Bearer ' + process.env.MINIMAX_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({
        model,
        text,
        stream: false,
        voice_setting: { voice_id: voice || 'male-qn-qingse', speed, vol: 1, pitch: 0 },
        audio_setting: { sample_rate: 32000, bitrate: 128000, format: 'mp3' }
      })
    });
    const j = await res.json().catch(() => null);
    if (!res.ok || !j || !j.data || !j.data.audio) {
      throw new ProviderError('MiniMax رفض الطلب: HTTP ' + res.status + ' — ' + JSON.stringify(j || {}).slice(0, 300), 'HTTP_ERROR');
    }
    fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
    fs.writeFileSync(outPath, Buffer.from(j.data.audio, 'hex'));
    return { provider: 'minimax', voice: voice || 'male-qn-qingse', path: outPath, ms: Date.now() - t0 };
  }
});
