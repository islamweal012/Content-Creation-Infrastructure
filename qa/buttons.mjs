#!/usr/bin/env node
// بوابة أزرار المنصة — إصلاح ERR-V-41 · 44 · 46 · 47
// ٤١: العيّنة على هضبة لون مستقرة (فرق ≤١٢) مش جوّه تلاشي
// ٤٤: بيرجّع مستطيل الزرار عشان بند النيون يستثنيه
// ٤٦: الحالة من موقع الزرار جوه الكارت، مش من طول نافذة الأحمر
// ٤٧: المسار اليدوي --click-at بيشتق الحالة من اللون، ومفيش أي طباعة من tFirstGray من غير فحص null
// ٢١ ديسمبر ٢٠٢٦ (اسلام): مستطيل الزرار مش رقم مكتوب في الكود — بييجي من ملف إعداد الكارت،
// ولو مفيش، البوابة بتلاقي الزرار بنفسها (لون + حدود) وبتطبع اللي لقيته. الأمر الافتراضي لازم يعدّي.
import {execFileSync} from 'node:child_process';
import {arg, CLASSES, duration, cardStart, loadConfig, rect as toRect,
  findClassTime, classBBox, PLATFORM_SPEC, PRESSED, PRESSED_TOL, detectPlatform, nearTarget} from './lib/endcard.mjs';

// --selftest: فحص المنطق من غير فيديو (بند انحدار إلزامي في CI)
if (arg('--selftest') !== null) {
  const cases = [
    ['يوتيوب #FF1700 (الكارت)', [255,23,0], 'youtube', true],
    ['يوتيوب #F81800 (جوّه السماحية)', [248,18,0], 'youtube', true],
    ['يوتيوب #CC0000 (المواصفة القديمة)', [204,0,0], 'youtube', false],
    ['يوتيوب #E8C15A (الفاتح القديم)', [232,193,90], 'youtube', false],
    ['تيك توك #010101', [1,1,1], 'tiktok', true],
    ['تيك توك #2A2A2A (رمادي غامق)', [42,42,42], 'tiktok', false],
    ['إنستجرام #E1306C', [225,48,108], 'instagram', true],
    ['المضغوط #505050', [80,80,80], 'youtube', false],
    ['إنستجرام #FF1700 (أحمر يوتيوب)', [255,23,0], 'instagram', false],
    ['ثابت: آخر عيّنة أحمر يوتيوب (قرار ٤٢٠)', [255,23,0], 'youtube', true],
    ['ثابت: آخر عيّنة رمادي #5A5959 (مرفوض)', [90,89,89], 'youtube', false],
  ];
  let bad = 0;
  for (const [name, c, plat, want] of cases) {
    const got = nearTarget(c, PLATFORM_SPEC[plat].base, PLATFORM_SPEC[plat].tol);
    const ok = got === want;
    if (!ok) bad++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  selftest ${name} — ${plat} → ${got ? 'مطابق' : 'مرفوض'}`);
  }
  // اختبار عيّنة الإطار: مستطيل 200×100 بحواف بيضاء ٣px وداخل أسود وأركان مدورة
  {
    const Wt = 200, Ht = 100;
    const bb = new Uint8Array(Wt * Ht * 3);
    const r = 12;
    for (let y = 0; y < Ht; y++) for (let x = 0; x < Wt; x++) {
      const i = (y * Wt + x) * 3;
      const cornerOut = (x < r && y < r && Math.hypot(x - r, y - r) > r) ||
                        (x >= Wt - r && y < r && Math.hypot(x - (Wt - r), y - r) > r) ||
                        (x < r && y >= Ht - r && Math.hypot(x - r, y - (Ht - r)) > r) ||
                        (x >= Wt - r && y >= Ht - r && Math.hypot(x - (Wt - r), y - (Ht - r)) > r);
      const edge = !cornerOut && (x < 4 || y < 4 || x >= Wt - 4 || y >= Ht - 4);
      const v = edge ? 255 : 10;
      bb[i] = bb[i+1] = bb[i+2] = v;
    }
    const f = borderWhiteFraction(bb, Wt, Ht, [0, 0, Wt, Ht], r, 240);
    const okB = f >= 0.85;   // الأركان المدورة مستثناة — المرجع على الكارت الحقيقي: مستقيم ١٠٠٪ · المحيط الكامل ٨٦٫٦٪
    if (!okB) bad++;
    console.log(`${okB ? 'PASS' : 'FAIL'}  selftest عيّنة الإطار الأبيض — ${(f*100).toFixed(1)}% (المتوقع ≥ ٨٥٪ — الأركان مستثناة)`);
  }
  // rect(): المصفوفة [x,y,w,h] — ده اللي ضرب فعليًا (كان بيرجع null فيروح على الاكتشاف)
  {
    const cases = [
      ['مصفوفة', toRect([165, 1020, 751, 111]), '165,1020,751,111'],
      ['نص', toRect('165,1020,751,111'), '165,1020,751,111'],
      ['كائن', toRect({x: 165, y: 1020, w: 751, h: 111}), '165,1020,751,111'],
    ];
    for (const [name, got, want] of cases) {
      const okR = Array.isArray(got) && got.join(',') === want;
      if (!okR) bad++;
      console.log(`${okR ? 'PASS' : 'FAIL'}  selftest rect() — ${name} → ${got ? got.join(',') : 'null'}`);
    }
  }
  const d1 = detectPlatform('EP_tt_v3.mp4').platform, d2 = detectPlatform('episode_yt.mp4').platform, d3 = detectPlatform('reels-ig.mp4').platform;
  const dOk = d1 === 'tiktok' && d2 === 'youtube' && d3 === 'instagram';
  if (!dOk) bad++;
  console.log(`${dOk ? 'PASS' : 'FAIL'}  selftest اكتشاف النسخة من الاسم — ${d1}/${d2}/${d3}`);
  console.log(bad === 0 ? '\nselftest عدّى ✓' : `\nselftest فشل — ${bad} حالة`);
  process.exit(bad === 0 ? 0 : 1);
}

const video = arg('--video');
if (!video) { console.error('لازم --video'); process.exit(2); }
const {config, src: cfgSrc} = loadConfig(video, arg('--endcard-config'));
// النسخة تتعرف من اسم الملف تلقائيًا (أمر main ٢١ ديسمبر ٢٠٢٦) — جزء من الـFAILs كان سببه
// إن الوكيل ممرّرش نوع النسخة فقاس زرار تيك توك على أساس يوتيوب.
const det = detectPlatform(video);
const platformSrc = arg('--platform') ? '--platform'
  : (det.platform ? det.src : (config.platform ? 'endcard config' : 'افتراضي youtube'));
const platform = (arg('--platform') || det.platform || config.platform || 'youtube').toLowerCase();
const spec = PLATFORM_SPEC[platform];
const cls = CLASSES[platform] || CLASSES.youtube;
if (!spec) { console.error(`--platform «${platform}» مش معروف (${Object.keys(PLATFORM_SPEC).join('|')})`); process.exit(2); }
const hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

// نفس سطر القالب اللي endcard_check بيطبعه — عشان لو اختلفوا يبان فورًا
console.log(`config: ${cfgSrc || 'مفيش'}${config._template ? ` · قالب: ${config._template} (${config._template_src})` : ''}`);
const cs = cardStart(video, arg('--auto') !== null ? null : arg('--endcard-start'), config, cls);
const start = cs.t;
const dur = duration(video);
const clickAt = arg('--click-at');

// (١) المستطيل: --button-rect ← config.button_rect ← ديتكت من الفيديو
let rect = toRect(arg('--button-rect')) , rectSrc = '--button-rect';
if (!rect) { rect = toRect(config.button_rect); if (rect) rectSrc = `endcard config (${cfgSrc})`; }
if (!rect) {
  const hit = findClassTime(video, start, cls);
  const bb = hit ? classBBox(video, hit.t, cls) : null;
  if (bb) { rect = [bb.x, bb.y, bb.w, bb.h]; rectSrc = `ديتكت (${bb.n}px ${cls.label} @${hit.t.toFixed(2)}s)`; }
}
if (!rect) {
  console.log(`FAIL  ٠) مستطيل الزرار  —  ملقاش الزرار ${cls.label} جوه الكارت. مرّر --button-rect أو حط button_rect في endcard.json`);
  console.log('\nالأزرار مرفوضة — 1 شرط');
  process.exit(1);
}

// قرار ٤٢٠ (٢٢ ديسمبر ٢٠٢٦): المقاس كان مثبت ١٠٨٠ — أي معاينة 720p كانت بتتقاس بإحداثيات غلط
// (طلعت #NaNNaNNaN و«مالقاش أحمر» على s3x_review 720×1280). المقاس بقى من الفيديو نفسه.
const _probe = execFileSync('ffprobe', ['-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','csv=p=0', video]).toString().trim().split(',');
const W = Number(_probe[0]) || 1080, H = Number(_probe[1]) || 1920;
// مستطيل الزرار من الإعداد بيتحسب على كانفس الإعداد — لو الفيديو مقاسه مختلف بيتحجّم.
if (rectSrc.startsWith('endcard config')) {
  const _cv = config.canvas || {};
  const _sx = W / (Number(_cv.w || _cv.width) || 1080), _sy = H / (Number(_cv.h || _cv.height) || 1920);
  if (_sx !== 1 || _sy !== 1) { rect = [Math.round(rect[0]*_sx), Math.round(rect[1]*_sy), Math.round(rect[2]*_sx), Math.round(rect[3]*_sy)]; rectSrc += ` · محجّم ×${_sx.toFixed(2)}/${_sy.toFixed(2)}`; }
}
const rate = 4;
// الزرار اللي ليه إطار (تيك توك): المتوسط من مستطيل متقلّص ٦px جوه —
// الإطار الأبيض جزء من المواصفة، فلو دخل في المتوسط بيطلّع FAIL كاذب (باج اتلقط على m12_tt)
// ٢١ ديسمبر ٢٠٢٦ (باني «١١:٥٩» من m14): متوسط المستطيل كله بيتلوّث بالنص الأبيض والجرس و✓.
// الحل: رقعتين فاضيتين جوّه الزرار — ١٠٠px من اليمين و١٠٠px من الشمال — مش المستطيل كله.
const inset = spec.border ? 6 : 0;
const PATCH = 100;
const patchW = Math.max(20, Math.min(PATCH, Math.floor((rect[2] - 2 * inset) / 4)));
const patches = [
  [rect[0] + inset, rect[1] + inset, patchW, rect[3] - 2 * inset],
  [rect[0] + rect[2] - inset - patchW, rect[1] + inset, patchW, rect[3] - 2 * inset],
];
const sampleAt = (t) => {
  const b = execFileSync('ffmpeg', ['-v','error','-ss',String(t),'-i',video,'-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','-'], {maxBuffer: 1<<27});
  let r=0,g=0,bl=0,n=0; const R=[],G=[],B=[];
  for (const p of patches) {
    for (let y=p[1]; y<p[1]+p[3]; y+=2) for (let x=p[0]; x<p[0]+p[2]; x+=2) {
      const i=(y*W+x)*3; r+=b[i]; g+=b[i+1]; bl+=b[i+2]; n++; R.push(b[i]); G.push(b[i+1]); B.push(b[i+2]);
    }
  }
  if (!n) return [0,0,0];
  const _med = (a) => { const s2 = a.slice().sort((x,y) => x-y); return s2[Math.floor(s2.length/2)]; };
  // ٦ قيم: المتوسط (٠–٢) للهضبة، والوسيط (٣–٥) للحكم على الرمادي
  return [r/n, g/n, bl/n, _med(R), _med(G), _med(B)];
};
// **الحكم بالمعنى، والرقم مرجع** (قرار ٣٠٧ + أمر main ٢١ ديسمبر ٢٠٢٦):
// قبل الضغط = فئة لون المنصة · بعدها = رمادي محايد غامق بصفر بكسل أحمر. والرقم من القالب يُطبع مرجعًا.
const hexToRgb = (h) => { const s = String(h || '').replace('#',''); return s.length === 6 ? [0,2,4].map((i) => parseInt(s.slice(i,i+2),16)) : null; };
const _btnRef = (config.buttons && config.buttons[platform]) || {};
const refBefore = hexToRgb(_btnRef.before);
const refAfter = hexToRgb(_btnRef.after);
// قرار ٤٢٠ (٢٢ ديسمبر ٢٠٢٦): الزر ثابت بلون المنصة لآخر فريم — الحالة الرمادية مش مطلوبة على المنصة دي.
const STATIC_BTN = String(_btnRef.state_policy || '') === 'static_before';
// إعداد القالب لازم يوافق المعنى — قالب بيقول أحمر لمنصة تانية = إعداد غلط مش فيديو غلط
if (refBefore && !cls.px(refBefore[0], refBefore[1], refBefore[2])) {
  console.error(`FAIL  إعداد القالب مخالف للمعنى — buttons.${platform}.before ${_btnRef.before} مش فئة «${cls.label}»`);
  process.exit(1);
}
const isBase = (c) => cls.px(c[0], c[1], c[2]);
// ٢١ ديسمبر ٢٠٢٦ (قرار ٣٨٨ · بإذن اسلام الصريح): الحكم على وسيط البكسل مش متوسطه.
// السبب: مستطيل الزرار فيه النص الأبيض «تم الاشتراك» + ✓ + الجرس، فالمتوسط بيتلوّن بالبكسل الفاتح
// (متوسط المستطيل الفعلي ١١٤ والتعبئة نفسها ٩٠) — والوسيط بيقيس لون الزرار الحقيقي.
// التعبئة المعتمدة #5A5959 (وسيط ٩٠) · المدى ٤٠–١١٠ بيسيب الرمادي الغامق ويرفض الفاتح.
const isGrey = (c) => {
  const g3 = c.length >= 6 ? [c[3], c[4], c[5]] : c;
  const m = (g3[0] + g3[1] + g3[2]) / 3;
  return Math.abs(g3[0]-g3[1]) <= 8 && Math.abs(g3[1]-g3[2]) <= 8 && m >= 40 && m <= 110;
};

// عيّنات عبر الكارت كله (ERR-V-46: من موقع الزرار، مش من الأحمر)
const samples = [];
// ٢١ ديسمبر ٢٠٢٦: نافذة العيّنات كانت بتقف عند dur-0.05 — جوّه الـfade-out، فآخر عيّنة رمادي معتّم مش #505050.
// النافذة بقت ٣ ث من بداية الكارت وبحد أقصى dur-0.5.
// قرار ٤٢٠: لو الزر ثابت، لازم العيّنات تغطي لآخر فريم — مش ٣ ث بس.
const sampleEnd = Math.min(dur - 0.5, STATIC_BTN ? Math.max(start + 3.0, dur - 0.5) : start + 3.0);
for (let t = start + 0.2; t < sampleEnd; t += 1 / rate) samples.push({t, c: sampleAt(t)});

// هضبة مستقرة (ERR-V-41): أطول سلسلة متتالية فرقها ≤١٢ — مش أي عيّنة جوّه التلاشي
const longestRun = (pred, pool = samples) => {
  let best = {len: 0, from: -1, to: -1}, cur = {len: 0, from: -1, to: -1};
  for (let i = 0; i < pool.length; i++) {
    const c = pool[i].c, prev = pool[i - 1]?.c;
    const close = !prev || c.every((v, k) => Math.abs(v - prev[k]) <= 12);
    if (pred(c) && close) {
      if (cur.len === 0) cur.from = i;
      cur.len++; cur.to = i;
      if (cur.len > best.len) best = {...cur};
    } else if (!pred(c)) { cur = {len: 0, from: -1, to: -1}; }
    else { cur = {len: 1, from: i, to: i}; if (best.len === 0) best = {...cur}; }
  }
  if (best.len === 0) return null;
  return {len: best.len, sample: pool[Math.floor((best.from + best.to) / 2)], fromT: pool[best.from].t, toT: pool[best.to].t};
};

// قرار ٤٢٠: الزر الثابت لازم يكون لون المنصة في آخر عيّنة كمان
function staticButtonOk(last, isBaseFn) { return !!last && isBaseFn(last.c); }
const lastSample = samples.length ? samples[samples.length - 1] : null;
const redRun = longestRun(isBase);
// الحالة الرمادية معناها «بعد الضغط» — البحث عنها يبدأ بعد آخر عيّنة حمراء، مش أي رمادي في الكادر
const greyRun = redRun ? longestRun(isGrey, samples.filter((s) => s.t > redRun.toT)) : null;
const redStable = !!redRun && redRun.len >= 2;
const greyStable = !!greyRun && greyRun.len >= 2;
const firstRed = redRun?.sample ?? null;
const lastGrey = greyRun?.sample ?? null;

const fmt = (c) => `#${c.slice(0,3).map((v) => Math.round(v).toString(16).padStart(2,'0')).join('')}`;
const rows = [
  [`١) زرار ${spec.label} قبل الضغط (نسخة: ${platform} · المصدر: ${platformSrc})`, !!firstRed && redStable,
    firstRed ? `${fmt(firstRed.c)} @${firstRed.t.toFixed(2)}s · هضبة ${redRun.len} عيّنة · المرجع من القالب ${_btnRef.before || '—'}` : `مالقاش فئة «${cls.label}»`],
  // قرار ٤٢٠ (٢٢ ديسمبر ٢٠٢٦): الزر ثابت أحمر لآخر فريم — التحوّل الرمادي «تم الاشتراك» ملغي.
  // الصف القديم بيتسجل **N/A** (مش PASS ولا FAIL ولا SKIP — نفس أسلوب صفوف N/A في قرار ٤١٨)،
  // وبدله بند حقيقي: الزر بلون المنصة في آخر عيّنة.
  ...(STATIC_BTN
    ? [[`٢) الزر ثابت بلون المنصة لآخر فريم (قرار ٤٢٠)`, staticButtonOk(lastSample, isBase),
        lastSample ? `${fmt(lastSample.c)} @${lastSample.t.toFixed(2)}s (آخر عيّنة) · المرجع ${_btnRef.before || '—'}` : 'مفيش عيّنة'],
       [`٣) الحالة المضغوطة (رمادي «تم الاشتراك») — N/A`, null,
        'ملغية بقرار ٤٢٠: مفيش تحوّل رمادي على يوتيوب. صف N/A مش PASS']]
    : [[`٢) الحالة المضغوطة رمادي محايد`, !!lastGrey && greyStable,
        lastGrey ? `${fmt(lastGrey.c)} @${lastGrey.t.toFixed(2)}s · هضبة ${greyRun.len} عيّنة · المرجع من القالب ${_btnRef.after || '—'}` : 'مالقاش رمادي محايد']]),
  ['٤) مستطيل الزرار لبند النيون',
   // قرار main ٢٢ ديسمبر ٢٠٢٦: مستطيل الزرار بيتقاس من الفريم. القالب اللي مستطيله مش مقيس
   // ما يعدّيش بـconfig — لازم --button-rect، والتقرير يقول «غير مقيس» مش PASS كاذب.
   !(config.button_rect_unverified && !String(rectSrc).startsWith('--button-rect')),
   `x ${rect[0]}–${rect[0]+rect[2]} · y ${rect[1]}–${rect[1]+rect[3]} (ERR-V-44) · `
   + (String(rectSrc).startsWith('--button-rect')
      ? 'مستطيل الزرار غير مقيس — مُمرَّر يدويًا (--button-rect)'
      : (config.button_rect_unverified ? 'مستطيل الزرار غير مقيس واتمرّر من الإعداد — مرفوض، مرّر --button-rect' : `المصدر: ${rectSrc}`))],
];
// تيك توك: الزرار أسود فمحتاج إطار أبيض يتحقق.
// العيّنة **للداخل** (rect+d) — الحلقات اللي كانت بره الزرار كانت بتقع في الخلفية الغامقة فطلع FAIL كدب.
// والأركان المدورة (radius 30) بتتستثنى: الإطار فيها مش مستقيم.
function borderWhiteFraction(buf, W, H, rect, radius = 30, minWhite = 240, depth = 3) {
  const [x0, y0, w, h] = rect;
  const corners = [[x0 + radius, y0 + radius], [x0 + w - radius, y0 + radius],
                   [x0 + radius, y0 + h - radius], [x0 + w - radius, y0 + h - radius]];
  const inCorner = (x, y) => corners.some(([cx, cy]) => Math.hypot(x - cx, y - cy) < radius);
  let white = 0, tot = 0;
  const hit = (x, y) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    if (inCorner(x, y)) return;
    const i = (y * W + x) * 3;
    tot++;
    if (buf[i] >= minWhite && buf[i+1] >= minWhite && buf[i+2] >= minWhite) white++;
  };
  for (let d = 0; d < depth; d++) {
    for (let x = x0 + d; x < x0 + w - d; x++) { hit(x, y0 + d); hit(x, y0 + h - 1 - d); }
    for (let y = y0 + d; y < y0 + h - d; y++) { hit(x0 + d, y); hit(x0 + w - 1 - d, y); }
  }
  return tot ? white / tot : 0;
}

if (spec.border && firstRed) {
  const b = execFileSync('ffmpeg', ['-v','error','-ss',String(firstRed.t),'-i',video,'-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','-'], {maxBuffer: 1<<27});
  const Hh = Math.round(b.length / (W * 3));
  const frac = borderWhiteFraction(b, W, Hh, rect, 30, spec.border_min);
  rows.push([`٥) إطار أبيض حول زرار تيك توك (≥ ${spec.border_min}) — عيّنة للداخل، الأركان المدورة مستثناة`, frac >= 0.85, `${(frac*100).toFixed(1)}% من الإطار المستقبم أبيض`]);
}
let fail = 0, na = 0;
for (const [n, ok, d] of rows) {
  if (ok === null) { na++; console.log(`N/A  ${n}  —  ${d}`); continue; }   // N/A = بند ملغي بقرار، مش PASS
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  —  ${d}`);
}

// المسار اليدوي (ERR-V-47): لازم ما يرميش استثناء، ويستنتج من اللون
if (clickAt !== null && clickAt !== undefined) {
  const t = Number(clickAt);
  const c = sampleAt(t);
  const state = isBase(c) ? spec.label : isGrey(c) ? 'مضغوط (رمادي)' : 'لون مختلط';
  console.log(`${state === 'لون مختلط' ? 'WARN' : 'PASS'}  ٦) المسار اليدوي --click-at ${t}s  —  ${fmt(c)} → ${state} (مفيش استثناء)`);
  if (state === 'لون مختلط') fail++;
}
console.log(fail === 0 ? `\nالأزرار عدّت ✓${na ? ` (${na} صف N/A — ملغي بقرار، مش PASS)` : ''}` : `\nالأزرار مرفوضة — ${fail} شرط`);
process.exitCode = fail === 0 ? 0 : 1;
