/**
 * tts/providers/base.mjs — العقد الموحّد لأي محرك صوت.
 * أي مزود جديد = ملف واحد بيصدّر defineProvider({...}) وبس. خط الإنتاج ما بيتلمسش.
 *
 * الشكل الإلزامي:
 * {
 *   id: 'gemini' | 'edge' | ...,
 *   label: 'اسم للعرض',
 *   needsKey: true|false,
 *   envKeys: ['ELEVENLABS_API_KEY'],
 *   voiceClone: { supported: bool, minSampleSeconds: number|null, note: '...' },
 *   egyptian: { level: 'verified'|'unknown'|'weak', note: '...', source: 'url' },
 *   cost: { freeTier: '...', paid: '...', source: 'url' },
 *   async synthesize({ text, instructions, voice, outPath, format }) -> { path, provider, voice, ms, manual? }
 * }
 */

export class ProviderError extends Error {
  constructor(message, code = 'PROVIDER_ERROR', extra = {}) {
    super(message);
    this.name = 'ProviderError';
    this.code = code;
    Object.assign(this, extra);
  }
}

export function defineProvider(spec) {
  const required = ['id', 'label', 'needsKey', 'voiceClone', 'egyptian', 'cost', 'synthesize'];
  const missing = required.filter((k) => !(k in spec));
  if (missing.length) throw new ProviderError('provider ناقص حقول: ' + missing.join(', '), 'BAD_PROVIDER');
  if (typeof spec.synthesize !== 'function') throw new ProviderError('synthesize لازم تكون دالة', 'BAD_PROVIDER');
  return Object.freeze(spec);
}

export function requireEnv(keys, providerId) {
  const missing = (keys || []).filter((k) => !process.env[k]);
  if (missing.length) {
    throw new ProviderError(
      'المزود «' + providerId + '» محتاج مفتاح في البيئة: ' + missing.join(' · ') +
      ' — المفتاح بيتحط من الخزنة، ما بيتكتبش في الكود ولا في الريبو.',
      'MISSING_KEY',
      { missing }
    );
  }
}
