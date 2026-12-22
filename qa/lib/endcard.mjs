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
  // ٢١ ديسمبر ٢٠٢٦: الفئة القديمة (G >= 110) كانت مستحيلة على اللون المعتمد #E1306C = (225,48,108) — G=48.
  instagram: { label: 'تدرج دافئ',     px: (R, G, B) => R >= 190 && G <= 90 && B >= 60 && B <= 150 && R - B > 80 },
  tiktok:    { label: 'غامق محايد',    px: (R, G, B) => Math.max(R, G, B) <= 40 && Math.abs(R - G) <= 20 && Math.abs(G - B) <= 20 },
};

// ── المواصفة الموحّدة لألوان كارت النهاية (قرار ٣٧٤ + أمر main ٢١ ديسمبر ٢٠٢٦، ٤:٠٢ م) ──
// سبب التوحيد: وكيل «١١:٥٩» عمل نسخة فاحص عنده لوحده (qa8.py) بمعيار مختلف —
// وكل نسخة بتقيس بمعيار مختلف معناها إن الفاحص مالهوش قيمة.
export const GOLD = [201, 162, 39];      // #C9A227 — الخط الذهبي تحت اسم القناة
export const GOLD_TOL = 10;              // ±١٠ لكل قناة (ترميز H.264 بيغيّر ٢–٣ درجات)
export const PRESSED = [80, 80, 80];     // #505050 — الحالة المضغوطة، من الكارت المرسوم (٢١ ديسمبر ٢٠٢٦)
export const PRESSED_TOL = 10;

// ألوان أزرار المنصات من المواصفة — مش «أحمر أو رمادي»
export const PLATFORM_SPEC = {
  youtube:   {base: [255, 23, 0],   tol: 10, border: false, label: 'يوتيوب'},   // #FF1700 — من الكارت المرسوم
  tiktok:    {base: [1, 1, 1],      tol: 10, border: true,  label: 'تيك توك', border_min: 240},
  instagram: {base: [225, 48, 108], tol: 10, border: false, label: 'إنستجرام'},
  // فيسبوك: موقوف من اسلام ١٦ ديسمبر (مش بينشر دلوقتي) — الرقم من main ٢١ ديسمبر ٢٠٢٦
  facebook:  {base: [24, 119, 242], tol: 10, border: false, label: 'فيسبوك'},
};

// النسخة تتعرف من اسم الملف — عشان محدش يقيس زرار تيك توك على أساس يوتيوب
export function detectPlatform(file) {
  const n = String(file || '').toLowerCase().split('/').pop();
  const hit = (re) => re.test(n);
  if (hit(/(^|[^a-z])(tt|tiktok|tik)[^a-z]/) || hit(/tiktok/)) return {platform: 'tiktok', src: 'اسم الملف'};
  if (hit(/insta|(^|[^a-z])ig([^a-z]|$)|reels/)) return {platform: 'instagram', src: 'اسم الملف'};
  if (hit(/youtube|(^|[^a-z])yt([^a-z]|$)|shorts/)) return {platform: 'youtube', src: 'اسم الملف'};
  if (hit(/facebook|(^|[^a-z])fb([^a-z]|$)/)) return {platform: 'facebook', src: 'اسم الملف'};
  return {platform: null, src: null};
}

export function nearTarget(c, target, tol) {
  return !!c && target.every((v, k) => Math.abs(c[k] - v) <= tol);
}

const median = (arr) => {
  const s = [...arr].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : null;
};

// لون الخط الذهبي: أوسع صفوف ذهبية **رفيعة** في الكادر (الخط)، مش الزرار الذهبي المليان
// تباين WCAG بين لونين
export function contrastRatio(a, b) {
  const lum = (c) => {
    const f = c.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); });
    return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
  };
  const L1 = lum(a), L2 = lum(b);
  const hi = Math.max(L1, L2), lo = Math.min(L1, L2);
  return (hi + 0.05) / (lo + 0.05);
}

// خلفية محلية حول الخط (صفوف فوق وتحت) — للتباين
export function localBackground(buf, W, H, y0, y1, pad = 12) {
  let r = 0, g = 0, b = 0, n = 0;
  const add = (y) => { if (y < 0 || y >= H) return; for (let x = 120; x < W - 120; x += 4) { const i = (y * W + x) * 3; r += buf[i]; g += buf[i + 1]; b += buf[i + 2]; n++; } };
  for (let y = y0 - pad; y < y0; y++) add(y);
  for (let y = y1 + 1; y <= y1 + pad; y++) add(y);
  return n ? [r / n, g / n, b / n] : null;
}

// band: [y0,y1] — موضع الخط الصح في الكارت. لو في أكتر من خط رفيع، الموقع هو اللي يحدده مش العرض
export function goldLineColor(buf, W, H, opts = {}) {
  const isGoldish = (r, g, b) => r > 140 && g > 90 && g < 230 && b < 130 && r - b > 60;
  const rows = [];
  for (let y = 0; y < H; y++) {
    let n = 0, minX = 1e9, maxX = -1;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      if (isGoldish(buf[i], buf[i + 1], buf[i + 2])) { n++; if (x < minX) minX = x; if (x > maxX) maxX = x; }
    }
    rows.push(n > 200 && (maxX - minX) > 250 ? {y, n, minX, maxX, w: maxX - minX} : null);
  }
  // مجموعات صفوف متتالية — نقبل الرفيعة بس (≤ 24 صف) = خط، مش زرار
  const groups = [];
  let cur = [];
  for (let y = 0; y < H; y++) {
    if (rows[y]) cur.push(rows[y]);
    else { if (cur.length) groups.push(cur); cur = []; }
  }
  if (cur.length) groups.push(cur);
  const thin = groups.filter((g) => g.length >= 1 && g.length <= 24);
  if (!thin.length) return null;
  let pool = thin;
  const band = opts.band;
  if (band) {
    const inBand = thin.filter((g) => g[0].y >= band[0] && g[g.length - 1].y <= band[1]);
    // الباند إلزامي لما يتبعت: مفيش خط جوه باند القالب = مفيش خط.
    // الرجوع لأي مجموعة تانية هو اللي خلّى شريط التقدم (y1786) يتقرا كخط ذهبي.
    if (!inBand.length) return null;
    pool = inBand;
  }
  pool.sort((a, b) => Math.max(...b.map((r) => r.w || 0)) - Math.max(...a.map((r) => r.w || 0)));
  const g = pool[0];
  const R = [], G = [], B = [];
  for (const row of g) {
    for (let x = row.minX; x <= row.maxX; x++) {
      const i = (row.y * W + x) * 3;
      const r = buf[i], gg = buf[i + 1], b = buf[i + 2];
      if (r > 140 && gg > 90 && gg < 230 && b < 130 && r - b > 60) { R.push(r); G.push(gg); B.push(b); }
    }
  }
  if (!R.length) return null;
  const color = [median(R), median(G), median(B)];
  const bg = opts.bg || localBackground(buf, W, H, g[0].y, g[g.length - 1].y);
  return {color, rows: g.length, y: g[0].y, y1: g[g.length - 1].y, width: Math.max(...g.map((r) => r.w || 0)),
    px: R.length, bg, contrast: bg ? contrastRatio(color, bg) : null,
    groups: groups.length, thin_groups: thin.length, in_band: !!band && pool !== thin};
}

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
  // مصفوفة [x,y,w,h] — الشكل اللي بيستخدمه endcard.json (كان بينكسر هنا فيروح على الاكتشاف)
  if (Array.isArray(v) && v.length === 4 && v.every((x) => Number.isFinite(Number(x)))) return v.map(Number);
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
// القالب من اسم الملف (v2 / v3 …) — أو الافتراضي من الإعداد (قرار ٣٧٧ على مستوى القالب)
export function detectTemplate(video, cfg) {
  const names = Object.keys(cfg.templates || {});
  if (!names.length) return {name: null, src: null};
  const base = String(video || '').split('/').pop().toLowerCase();
  const m = base.match(/(?:^|[^a-z0-9])v(\d{1,2})(?:[^0-9]|$)/);
  if (m && names.includes('v' + m[1])) return {name: 'v' + m[1], src: 'اسم الملف'};
  for (const n of names) {
    if (n !== 'v2' && n !== 'v3' && base.includes(n.toLowerCase())) return {name: n, src: 'اسم الملف'};
  }
  if (cfg.default_template && names.includes(cfg.default_template)) return {name: cfg.default_template, src: 'default_template'};
  return {name: names[0], src: 'أول قالب في الإعداد'};
}

export function loadConfig(video, explicit = null) {
  const cands = [];
  if (explicit) cands.push(explicit);
  if (process.env.ENDCARD_CONFIG) cands.push(process.env.ENDCARD_CONFIG);
  if (video) cands.push(path.join(path.dirname(path.resolve(video)), 'endcard.json'));
  cands.push(path.resolve('endcard.json'));
  cands.push(path.join(REPO, 'Library', 'endcard.json'));
  for (const c of cands) {
    if (!fs.existsSync(c)) continue;
    try {
      let cfg = JSON.parse(fs.readFileSync(c, 'utf8'));
      if (cfg.templates) {
        const pick = detectTemplate(video, cfg);
        const branch = cfg.templates[pick.name] || {};
        const {templates, default_template, ...root} = cfg;
        cfg = {...root, ...branch, _template: pick.name, _template_src: pick.src};
      }
      // قرار ٤٢٠: بلوك `buttons` مصدره القالب (Library/endcard.json). إعداد الحلقة ممكن ميكونش فيه
      // بلوك buttons خالص، فالحلقة تفشل على قرار اسلام من غير سبب. القالب بيملأ اللي ناقص **بس**:
      // أي بلوك أو حقل صريح في إعداد الحلقة بيكسب على القالب.
      try {
        const tplPath = path.join(REPO, 'Library', 'endcard.json');
        if (fs.existsSync(tplPath) && path.resolve(tplPath) !== path.resolve(c)) {
          const T = JSON.parse(fs.readFileSync(tplPath, 'utf8'));
          let tbtn = null, tsrc = null;
          if (T.templates) {
            const pick = detectTemplate(video, T);
            const tt = T.templates[pick.name] || T.templates[T.default_template] || {};
            tbtn = tt.buttons || null; tsrc = 'template:' + pick.name;
          } else if (T.buttons) { tbtn = T.buttons; tsrc = 'template:root'; }
          if (tbtn) {
            cfg.buttons = cfg.buttons || {};
            const filled = [];
            for (const [plat, blk] of Object.entries(tbtn)) {
              if (cfg.buttons[plat] === undefined) { cfg.buttons[plat] = blk; filled.push(plat); }
            }
            if (filled.length) { cfg._buttons_src = tsrc; cfg._buttons_filled = filled; }
          }
        }
      } catch (e) { console.error('⚠ القالب مش مقروء — الاعتماد على إعداد الحلقة وحده'); }
      return {config: cfg, src: c};
    }
    catch (e) { console.error(`WARN  ملف الإعداد ${c} مش JSON صالح — اتجاهل`); }
  }
  return {config: {}, src: null};
}

// بداية الكارت: --endcard-start ← config.card_start ← ديتكت (أول ظهور لزرار المنصة في آخر الفيديو)
// ← المدة − ٦. مفيش افتراض إن الكارت آخر ٦ ثواني بالظبط.
export function cardStart(video, explicit, config, cls = null) {
  const ex = explicit !== null && explicit !== undefined ? Number(explicit) : null;
  if (ex !== null && Number.isFinite(ex)) return {t: ex, src: '--endcard-start'};
  if (config && Number.isFinite(Number(config.card_start))) return {t: Number(config.card_start), src: 'endcard config (timestamp مطلق)'};
  const dur = duration(video);
  // الكارت آخر N ثانية — إعداد يشتغل على أي فيديو أي طول (أمر main ٢١ ديسمبر ٢٠٢٦)
  if (config && Number.isFinite(Number(config.card_from_end))) {
    const n = Number(config.card_from_end);
    return {t: Math.max(0, dur - n), src: `endcard config (card_from_end=${n}s · مدة الفيديو ${dur.toFixed(3)}s)`};
  }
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
