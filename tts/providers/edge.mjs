/**
 * tts/providers/edge.mjs — Edge Neural TTS (مجاني، بدون مفتاح) — مرجع نطق مصري.
 * الأصوات: ar-EG-ShakirNeural (رجل) · ar-EG-SalmaNeural (ست).
 * ما بيدعمش instructions ولا استنساخ صوت — للتجارب والمقارنة، مش للماستر الرسمي.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { defineProvider, ProviderError } from './base.mjs';

const PY = process.env.PYTHON_BIN || 'python3';
const SCRIPT = [
  'import asyncio, sys, edge_tts',
  'async def main():',
  '    text = open(sys.argv[2], encoding="utf-8").read()',
  '    await edge_tts.Communicate(text, sys.argv[1], rate=sys.argv[4]).save(sys.argv[3])',
  'asyncio.run(main())'
].join('\n');

export default defineProvider({
  id: 'edge',
  label: 'Edge Neural TTS · ar-EG-ShakirNeural / ar-EG-SalmaNeural',
  needsKey: false,
  envKeys: [],
  voiceClone: { supported: false, minSampleSeconds: null, note: 'مفيش استنساخ صوت' },
  egyptian: { level: 'verified', note: 'صوت مصري أصلي (ar-EG) من مايكروسوفت، بيقرأ العامية صح لكن بإحساس مقروء مش تمثيلي', source: 'https://learn.microsoft.com/azure/ai-services/speech-service/language-support' },
  cost: { freeTier: 'مجاني بدون مفتاح (خدمة قراءة Edge)', paid: 'مفيش', source: 'https://github.com/rany2/edge-tts' },

  async synthesize({ text, voice, outPath, rate = '+0%' }) {
    if (!text || !text.trim()) throw new ProviderError('مفيش نص للتوليد', 'NO_TEXT');
    const v = voice || 'ar-EG-ShakirNeural';
    const tmpText = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'edge-')), 'text.txt');
    fs.writeFileSync(tmpText, text, 'utf8');
    const ext = path.extname(outPath) || '.mp3';
    const media = ext === '.mp3' ? outPath : outPath.replace(/\.[^.]+$/, '.mp3');
    fs.mkdirSync(path.dirname(path.resolve(media)), { recursive: true });
    const t0 = Date.now();
    const r = spawnSync(PY, ['-c', SCRIPT, v, tmpText, media, rate], { encoding: 'utf8' });
    if (r.status !== 0) {
      throw new ProviderError('edge-tts فشل: ' + ((r.stderr || '').trim().split('\n').pop() || 'خطأ غير معروف'), 'EDGE_FAIL');
    }
    if (ext !== '.mp3') {
      const c = spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', media, '-ar', '48000', '-c:a', 'pcm_s24le', outPath], { encoding: 'utf8' });
      if (c.status !== 0) throw new ProviderError('تحويل الـWAV فشل: ' + (c.stderr || '').trim(), 'FFMPEG_FAIL');
    }
    return { provider: 'edge', voice: v, path: outPath, ms: Date.now() - t0 };
  }
});
