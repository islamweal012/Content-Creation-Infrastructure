#!/usr/bin/env node
// فخ libass: سطر كابشن فيه أكتر من لون ممكن يترسم بترتيب كلمات مقلوب.
// البند قابل للقياس: بياخد ملف ASS + الفيديو، ويقارن موضع الكتلة الذهبية المرسومة
// بموضع الكلمة الذهبية في النص الأصلي (RTL: الكلمة الأولى على اليمين).
// node qa/caption_order.mjs --video f.mp4 --ass caps.ass [--band 1344:1474] [--tol 0.25]
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const video = arg('--video'), assPath = arg('--ass');
if (!video) { console.error('لازم --video'); process.exit(2); }
if (!assPath) { console.log('مش منطبق — مفيش --ass (مش عارفين نص السطر ولا الكلمة الذهبية)'); process.exit(3); }
if (!fs.existsSync(assPath)) { console.log(`مش منطبق — مفيش ملف ASS في ${assPath}`); process.exit(3); }
const [bandTop, bandBottom] = String(arg('--band') ?? '1344:1474').split(':').map(Number);
const tol = Number(arg('--tol') ?? 0.25);

// ── قراءة أسطر ASS متعددة الألوان
const raw = fs.readFileSync(assPath, 'utf8').split('\n');
const lines = [];
for (const l of raw) {
  if (!/^Dialogue:/.test(l)) continue;
  const parts = l.split(',');
  if (parts.length < 10) continue;
  const start = parts[1].trim(), text = parts.slice(9).join(',');
  // ألوان السطر: {\c&Hxxxxxx&} أو {\1c&H...&}
  const colorTags = [...text.matchAll(/\\(?:1c|c)&H([0-9A-Fa-f]{6})&/g)].map((m) => m[1].toUpperCase());
  const distinct = [...new Set(colorTags)];
  // «أكتر من لون» = فيه تاج لون + نص من غير تاج (لون الستايل) أو أكتر من لون صريح
  const untagged = text.replace(/\{[^}]*\}/g, '').trim().length > 0;
  if (distinct.length === 0) continue;
  if (distinct.length < 2 && !untagged) continue;
  // الكلمة الذهبية: افترض أن أول لون غير الأبيض (FFFFFF) هو المميّز
  const goldHex = distinct.find((c) => c !== 'FFFFFF') || distinct[0];
  // نص السطر من غير التاجات
  const plain = text.replace(/\{[^}]*\}/g, '').replace(/\\N/g, ' ').trim();
  const words = plain.split(/\s+/).filter(Boolean);
  if (words.length < 2) continue;
  // موضع أول كلمة ملوّنة بالذهبي في النص المنطقي
  const segs = [...text.matchAll(/\{([^}]*)\}([^{]*)/g)];
  let idx = null, seen = 0;
  for (const m of segs) {
    const w = m[2].trim().split(/\s+/).filter(Boolean);
    const isGold = new RegExp(`\\\\(?:1c|c)&H${goldHex}&`, 'i').test(m[1]);
    if (isGold && w.length) { idx = seen; break; }
    seen += w.length;
  }
  if (idx === null) continue;
  lines.push({ start: toSec(start), end: toSec(parts[2].trim()), words: words.length, idx, goldHex });
}
function toSec(t) { const m = t.match(/(\d+):(\d+):(\d+)\.(\d+)/); return m ? (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) + (+m[4]) / 100 : 0; }
if (!lines.length) { console.log('مش منطبق — مفيش سطر كابشن فيه أكتر من لون في ملف الـASS'); process.exit(3); }

// ── القياس على الفريم
const W = 540, H = 960, SC = 0.5;
function frameAt(t) {
  try {
    const b = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', video, '-frames:v', '1', '-vf', `scale=${W}:${H}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], {maxBuffer: 1 << 26});
    return b.length === W * H * 3 ? b : null;
  } catch { return null; }
}
const bad = [], measured = [];
for (const ln of lines) {
  const t = (ln.start + ln.end) / 2;
  const px = frameAt(t);
  if (!px) { measured.push({ ...ln, note: 'مفيش فريم' }); continue; }
  let gx = 0, gn = 0, wx = 0, wn = 0;
  for (let y = Math.round(bandTop * SC); y <= Math.round(bandBottom * SC); y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3, r = px[i], g = px[i + 1], b = px[i + 2];
      if (r > 140 && g > 95 && b < 120 && r - b > 60) { gx += x; gn++; }
      else if (r > 200 && g > 200 && b > 200) { wx += x; wn++; }
    }
  }
  if (!gn || !wn) { measured.push({ ...ln, note: `مفيش كتلة ${gn ? 'بيضاء' : 'ذهبية'} مقاسة` }); continue; }
  const gRatio = (gx / gn) / W;          // 0 = أقصى الشمال · 1 = أقصى اليمين
  const expect = 1 - (ln.idx + 0.5) / ln.words; // RTL: أول كلمة على اليمين
  const delta = gRatio - expect;
  const rec = { ...ln, gRatio: +gRatio.toFixed(2), expect: +expect.toFixed(2), delta: +delta.toFixed(2) };
  measured.push(rec);
  // فشل بس لو الجهة نفسها اختلفت (تقلب واضح) — مش فرق دقة
  const sideFlip = Math.abs(delta) > tol && ((expect >= 0.5) !== (gRatio >= 0.5));
  if (sideFlip) bad.push(rec);
}
const skipped = measured.filter((m) => m.note);
if (!measured.length) { console.log('مش منطبق — مقدرتش أقيس ولا سطر (مفيش فريمات)'); process.exit(3); }
if (bad.length) {
  console.log(`FAIL  ${bad.length} سطر متعدد الألوان ترتيبه مقلوب (من ${measured.length} سطر متعدد الألوان):`);
  for (const b of bad) console.log(`      · ${b.start.toFixed(2)}s · الكلمة الذهبية #${b.idx + 1}/${b.words} · المتوقع يمين ${b.expect} · المقاس ${b.gRatio} · فرق ${b.delta}`);
  process.exit(1);
}
console.log(`PASS  ${measured.length - skipped.length} سطر متعدد الألوان ترتيبه سليم (موضع الكتلة الذهبية مطابق لموضع الكلمة في النص)` + (skipped.length ? ` · ${skipped.length} مش مقيس` : ''));
if (skipped.length && skipped.length === measured.length) { console.log('مش منطبق — كل الأسطر مش مقيسة'); process.exit(3); }
