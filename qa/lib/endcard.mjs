// qa/lib/endcard.mjs — مشترك بين بوابات كارت النهاية (buttons.mjs · endcard_check.mjs)
// الهدف (قرار ٣٢١ + ملاحظة اسلام ٢١ ديسمبر ٢٠٢٦): مفيش إحداثيات كارت مكتوبة في كود البوابة.
// الترتيب: --flag صريح ← ملف إعداد الكارت (endcard config) ← ديتكت من الفيديو نفسه (لون + مستطيل).
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };

const HERE = path.dirname(fileURLToPath(import.meta.url)); // qa/lib
const REPO = path.resolve(HERE, '..', '..');

// فئة لون الزرار لكل منصة — نفس فئات Library/endcard-spec.md (قرار ٣٠٧)
export const CLASSES = {
  youtube:   { label: 'أحمر',          px: (R, G, B) => R > 150 && G < 60 && B < 60 },
  facebook:  { label: 'أزرق',          px: (R, G, B) => B >= 150 && R <= 80 },
  instagram: { label: 'تدرج دافئ',     px: (R, G, B) => R >= 170 && G >= 110 && B <= 160 && R - B > 60 },
  tiktok:    { label: 'غامق محايد',    px: (R, G, B) => Math.max(R, G, B) <= 40 && Math.abs(R - G) <= 20 && Math.abs(G - B) <= 20 },
};

export function probeSize(file) {
  const st = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height', '-of', 'json', file], {encoding: 'utf8'})).streams[0];
  return {W: st.width, H: st.height};
}

export function duration(file) {
  return Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration',
    '-of', 'csv=p=0', file]).toString().trim());
}

export function grabFrame(file, t) {
  const {W, H} = probeSize(file);
  const buf = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1',
    '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], {maxBuffer: 512 * 1024 * 1024});
  return {W, H, buf};
}

// مستطيل: "x,y,w,h" أو {x,y,w,h}
export function rect(v) {
  if (!v) return null;
  if (typeof v === 'string') { const a = v.split(',').map(Number); return a.length === 4 && a.every(Number.isFinite) ? a : null; }
  if (typeof v === 'object' && ['x', 'y', 'w', 'h'].every((k) => Number.isFinite(Number(v[k])))) {
    return [Number(v.x), Number(v.y), Number(v.w), Number(v.h)];
  }
  return null;
}

// زوج أرقام: "y0,y1" أو [y0,y1]
export function pair(v) {
  if (!v) return null;
  if (typeof v === 'string') { const a = v.split(',').map(Number); return a.length === 2 && a.every(Number.isFinite) ? a : null; }
  if (Array.isArray(v) && v.length === 2 && v.every((x) => Number.isFinite(Number(x)))) return v.map(Number);
  return null;
}

// ملف إعداد الكارت — بحث بالترتيب: --endcard-config ← ENDCARD_CONFIG ← endcard.json جوه فولدر الفيديو
// ← endcard.json في مجلد التشغيل ← Library/endcard.json في الريبو.
// الشكل: {"button_rect":"x,y,w,h","promise_band":"y0,y1","logo_rect":"x,y,w,h","card_start":ث,"bg_corners":[[x0,y0,x1,y1],...]}
export function loadConfig(video, explicit = null) {
  const cands = [];
  if (explicit) cands.push(explicit);
  if (process.env.ENDCARD_CONFIG) cands.push(process.env.ENDCARD_CONFIG);
  if (video) cands.push(path.join(path.dirname(path.resolve(video)), 'endcard.json'));
  cands.push(path.resolve('endcard.json'));
  cands.push(path.join(REPO, 'Library', 'endcard.json'));
  for (const c of cands) {
    if (!fs.existsSync(c)) continue;
    try { return {config: JSON.parse(fs.readFileSync(c, 'utf8')), src: c}; }
    catch (e) { console.error(`WARN  ملف الإعداد ${c} مش JSON صالح — اتجاهل`); }
  }
  return {config: {}, src: null};
}

// بداية الكارت: --endcard-start ← config.card_start ← ديتكت (أول ظهور لزرار المنصة في آخر الفيديو)
// ← المدة − ٦. مفيش افتراض إن الكارت آخر ٦ ثواني بالظبط.
export function cardStart(video, explicit, config, cls = null) {
  const ex = explicit !== null && explicit !== undefined ? Number(explicit) : null;
  if (ex !== null && Number.isFinite(ex)) return {t: ex, src: '--endcard-start'};
  if (config && Number.isFinite(Number(config.card_start))) return {t: Number(config.card_start), src: 'endcard config'};
  const dur = duration(video);
  if (cls) {
    const hit = findClassTime(video, Math.max(0, dur - 12), cls);
    if (hit) return {t: Math.max(0, hit.t - 0.2), src: `ديتكت (زرار ${cls.label} ظهر عند ${hit.t.toFixed(2)}s)`};
  }
  return {t: Math.max(0, dur - 6), src: 'المدة − ٦ (تقدير)'};
}

// أول لحظة فيها لون فئة الزرار — على مصغّر سريع (مفيش قرار بكسل هنا، بس مكان الزمن)
export function findClassTime(file, start, cls, {rate = 4, tw = 180, th = 320, minPx = 80} = {}) {
  const buf = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(start), '-i', file,
    '-vf', `scale=${tw}:${th},fps=${rate}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
    {maxBuffer: 512 * 1024 * 1024});
  const frame = tw * th * 3;
  for (let i = 0; (i + 1) * frame <= buf.length; i++) {
    let n = 0;
    for (let k = i * frame; k < (i + 1) * frame; k += 3) if (cls.px(buf[k], buf[k + 1], buf[k + 2])) n++;
    if (n > minPx) return {t: start + i / rate, n};
  }
  return null;
}

// مستطيل الزرار على الفريم الكامل: حدود كل البكسل اللي فئة لونه
export function classBBox(file, t, cls, {minPx = 500} = {}) {
  const {W, H, buf} = grabFrame(file, t);
  let minX = 1e9, minY = 1e9, maxX = -1, maxY = -1, n = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 3;
    if (cls.px(buf[i], buf[i + 1], buf[i + 2])) {
      n++;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
  }
  if (n < minPx) return null;
  return {x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1, n};
}

// باند سطر الوعد: أقرب باند فيه حبر كفاية فوق الزرار (مفيش رقم مكتوب في السكربت)
export function findInkBandAbove(buf, W, buttonTop, {x0 = 120, x1 = null, minInk = 800, minContrast = 90, maxGap = 260} = {}) {
  const right = x1 === null ? W - 120 : x1;
  const ink = (y) => {
    let k = 0, min = 255, max = 0;
    for (let x = x0; x < right; x++) {
      const i = (y * W + x) * 3;
      const l = (buf[i] + buf[i + 1] + buf[i + 2]) / 3;
      if (l > 200) k++;
      if (l < min) min = l;
      if (l > max) max = l;
    }
    return {k, min, max};
  };
  let y = buttonTop - 1, gap = 0, bandEnd = -1;
  while (y > 0 && gap <= maxGap) {
    const r = ink(y);
    if (r.k > 0) { if (bandEnd < 0) bandEnd = y; }
    else if (bandEnd > 0) gap++;
    if (bandEnd > 0 && r.k > 0) { bandEnd = y; }
    y--;
  }
  if (bandEnd < 0) return null;
  // وسّع الباند لفوق لحد أول صف فاضي
  let top = bandEnd;
  while (top > 0 && ink(top - 1).k > 0) top--;
  let bottom = bandEnd;
  while (bottom < buttonTop - 1 && ink(bottom + 1).k > 0) bottom++;
  let sum = 0, min = 255, max = 0;
  for (let yy = top; yy <= bottom; yy++) { const r = ink(yy); sum += r.k; if (r.min < min) min = r.min; if (r.max > max) max = r.max; }
  if (sum < minInk || max - min < minContrast) return null;
  return {band: [top, bottom + 1], ink: sum, contrast: max - min};
}
