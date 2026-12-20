/**
 * tts/providers/index.mjs — سجل المزودين. أي مزود جديد بيتضاف هنا بسطر واحد.
 * node tts/providers/index.mjs  → يطبع جدول المزودين
 */
import gemini from './gemini.mjs';
import edge from './edge.mjs';
import elevenlabs from './elevenlabs.mjs';
import minimax from './minimax.mjs';
import fishaudio from './fishaudio.mjs';

export const PROVIDERS = { gemini, edge, elevenlabs, minimax, fishaudio };

export function getProvider(id) {
  const p = PROVIDERS[id];
  if (!p) throw new Error('مزود غير معروف: ' + id + ' — المتاح: ' + Object.keys(PROVIDERS).join(' · '));
  return p;
}

export function listProviders() {
  return Object.values(PROVIDERS).map((p) => ({
    id: p.id,
    label: p.label,
    key: p.needsKey ? (p.envKeys || []).join(' + ') : 'بدون مفتاح',
    clone: p.voiceClone && p.voiceClone.supported ? 'أيوه' : 'لأ',
    egyptian: p.egyptian ? p.egyptian.level : '?',
    free: p.cost ? p.cost.freeTier : ''
  }));
}

if (import.meta.url === 'file://' + process.argv[1]) {
  const rows = listProviders();
  const head = ['المزود', 'المفتاح', 'استنساخ', 'العامية المصرية', 'الباقة المجانية'];
  console.log(head.join(' | '));
  for (const r of rows) console.log([r.id, r.key, r.clone, r.egyptian, r.free].join(' | '));
}
