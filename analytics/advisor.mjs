#!/usr/bin/env node
// مستشار الانتشار — تحليل حتمي للأرقام الموجودة فعلًا. مفيش كلام إنشائي ومفيش أرقام مخترعة.
//
// بيقرا Library/analytics-log-*.json ويطلع تقرير: مقارنة الحلقات · معدل التفاعل ·
//   اتجاه النمو بين النقاط · أقوى/أضعف حلقة · واقتراحات مبنية على قواعد صريحة.
//
// اللي بيتعطّل صريح لحد ما YouTube Analytics API يشتغل:
//   - قاعدة «Viewed vs Swiped Away < ٦٥٪ = مشكلة هوك»
//   - قاعدة «نسبة الإكمال < ٧٥٪ = تحديد الثانية»
//   - معدل الانتشار بـ(Saves + Shares ÷ Views) على يوتيوب (الـData API مابيديش حفظ ولا مشاركة)
//   - عبارات البحث اللي جابت مشاهدات
// التعطيل بيتكتب في التقرير نفسه — مفيش قاعدة بتشتغل على رقم غايب.
//
// ممنوع: أي تعديل على المكتبة أو القرارات. المستشار بيقترح، واسلام هو اللي يعتمد.
//
//   node analytics/advisor.mjs                    # تقرير لكل الحلقات
//   node analytics/advisor.mjs --episode v17f     # حلقة واحدة
//   node analytics/advisor.mjs --out Library/advisor-report.md
//   node analytics/advisor.mjs --llm              # (اختياري) صياغة بجيميني — معطّل افتراضيًا

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const args = process.argv.slice(2);
const arg = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const flag = (k) => args.includes(k);

const POINTS = ['T24', 'T48', 'T7'];
const RULES = {
  // القواعد اللي شغالة فعلًا على اللي عندنا
  engagement_min_pct: 3,      // (إعجابات + تعليقات) ÷ مشاهدات
  growth_min_pct: 20,         // نمو المشاهدات من T24 لـT48 أقل من كده = الفيديو مش بيتدفع
  duration_max_sec: 60,       // حد المكتبة: ٣٠–٦٠ ثانية
  min_views_for_judgement: 50, // أقل من كده الأرقام مش بتقول حاجة — مفيش حكم
  // القواعد اللي اتفعّلت بعد ربط YouTube Analytics API (٢١ ديسمبر ٢٠٢٦)
  vvs_min_pct: 65,            // Viewed vs Swiped Away أقل من كده = مشكلة في أول ٣ ثواني (قرار اسلام)
  avg_view_pct_min: 75        // نسبة المشاهدة أقل من كده = الاحتفاظ بيقع
};

// ── قراءة السجل ─────────────────────────────────────────────────────────────
function readLog() {
  const dir = path.join(ROOT, 'Library');
  const rows = [];
  let names = [];
  try { names = fs.readdirSync(dir); } catch { return rows; }
  for (const n of names) {
    if (!/^analytics-log-(\d{4}-\d{2})\.json$/.test(n) && n !== 'analytics-log.json') continue;
    try { rows.push(...(JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')).rows || [])); } catch {}
  }
  return rows;
}

// أحدث قيمة لكل (حلقة · منصة · مقياس · نقطة) — الأحدث بـdata_through
function latest(rows) {
  const m = new Map();
  for (const r of rows) {
    const k = [r.episode, r.platform, r.metric, r.point].join('|');
    const cur = m.get(k);
    if (!cur || Date.parse(r.data_through) >= Date.parse(cur.data_through)) m.set(k, r);
  }
  return m;
}

const pct = (a, b) => (b > 0 ? (a / b) * 100 : null);

// أحدث قيمة لمقياس مهما كانت نقطته (T24/T48/T7/weekly/manual) — الأحدث بـdata_through
function anyPoint(L, ep, metric) {
  let best = null;
  for (const p of [...POINTS, 'weekly', 'manual', 'snapshot']) {
    const r = L.get(`${ep}|youtube|${metric}|${p}`);
    if (r && (!best || Date.parse(r.data_through) >= Date.parse(best.data_through))) best = r;
  }
  return best ? { value: best.value, point: best.point, data_through: best.data_through, source: best.source } : null;
}
const fmt = (n, d = 0) => (n === null || n === undefined ? '—' : Number(n).toLocaleString('en-US', { maximumFractionDigits: d }));

// ── بناء التقرير ────────────────────────────────────────────────────────────
function build(rows, onlyEpisode) {
  const L = latest(rows);
  const episodes = new Set();
  for (const r of rows) if (r.episode && r.episode !== '__channel__') episodes.add(r.episode);
  const list = [...episodes].filter((e) => !onlyEpisode || e === onlyEpisode).sort();

  const out = [];
  out.push(`# تقرير المستشار — ${new Date().toLocaleString('ar-EG', { timeZone: 'Africa/Cairo' })}`);
  out.push('');
  out.push(`**المصدر:** ${rows.length} صف من سجل الأرقام · **الحلقات:** ${list.length}`);
  out.push('');

  const blocked = [];
  blocked.push('**قاعدة الهوك (Viewed vs Swiped Away < ٦٥٪)** — بتشتغل لما رقم Studio الأسبوعي يدخل بـ`import.mjs`؛ من غيره بتستخدم احتفاظ أول ٣ ثواني من الـAPI كبديل، وبتقول إنه بديل.');
  blocked.push('**قاعدة الاحتفاظ (< ٧٥٪)** — شغالة على `avg_view_pct` من Analytics API.');
  blocked.push('**عبارات البحث اللي جابت مشاهدات** — شغالة: `Library/search-terms/<video>.json` من Analytics API.');
  blocked.push('**الانطباعات و CTR** — معطّلة: مش في Analytics API؛ محتاجة YouTube Reporting API (ملف يومي، تأخير ~٤٨ ساعة).');
  blocked.push('**معدل الانتشار (Saves + Shares ÷ Views)** — معطّل جزئيًا: يوتيوب بيدي `shares` بس، مفيش `saves`.');

  // لمحة القناة
  const chSubs = L.get('__channel__|youtube|subscribers_total|snapshot');
  const chViews = L.get('__channel__|youtube|views_total|snapshot');
  if (chSubs || chViews) {
    out.push('## لمحة القناة');
    out.push(`- مشتركين: **${fmt(chSubs?.value)}** · إجمالي مشاهدات: **${fmt(chViews?.value)}** — من لمحة ${chSubs?.data_through?.slice(0, 10) || chViews?.data_through?.slice(0, 10)}`);
    out.push('');
  }

  if (!list.length) {
    out.push('## مفيش حلقات مربوطة');
    out.push('مفيش صفوف مربوطة بكود حلقة. السبب الأشهر: `analytics/episodes.json` فاضي أو الفيديوهات مش مربوطة.');
    out.push('');
    out.push('## قواعد معطّلة');
    for (const b of blocked) out.push(`- ${b}`);
    return out.join('\n') + '\n';
  }

  // جدول المقارنة
  out.push('## مقارنة الحلقات (يوتيوب)');
  out.push('| الحلقة | T24 مشاهدات | T48 | T7 | إعجابات | تعليقات | تفاعل٪ | مدة | مشاهدة٪ | Viewed vs Swiped٪ | احتفاظ ٣ث٪ |');
  out.push('|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|');
  const perEp = [];
  for (const ep of list) {
    const v = (p) => L.get(`${ep}|youtube|views|${p}`)?.value ?? null;
    const likes = L.get(`${ep}|youtube|likes|T48`)?.value ?? L.get(`${ep}|youtube|likes|T24`)?.value ?? null;
    const comments = L.get(`${ep}|youtube|comments|T48`)?.value ?? L.get(`${ep}|youtube|comments|T24`)?.value ?? null;
    const dur = L.get(`${ep}|youtube|duration_seconds|T24`)?.value ?? L.get(`${ep}|youtube|duration_seconds|T48`)?.value ?? null;
    const baseViews = v('T48') ?? v('T24') ?? v('T7');
    const eng = (likes !== null || comments !== null) && baseViews ? pct((likes || 0) + (comments || 0), baseViews) : null;
    const avp = anyPoint(L, ep, 'avg_view_pct');
    const vvs = anyPoint(L, ep, 'viewed_vs_swiped_pct');
    const r3 = anyPoint(L, ep, 'retention_first3s_pct');
    const engRatio = anyPoint(L, ep, 'engaged_ratio_pct');
    perEp.push({ ep, t24: v('T24'), t48: v('T48'), t7: v('T7'), likes, comments, eng, dur, baseViews,
      avp: avp?.value ?? null, vvs: vvs?.value ?? null, r3: r3?.value ?? null, engRatio: engRatio?.value ?? null,
      hookBasis: vvs ? 'studio' : (r3 ? 'api-first3s' : null),
      hookPct: vvs ? vvs.value : (r3 ? r3.value : null) });
    out.push(`| ${ep} | ${fmt(v('T24'))} | ${fmt(v('T48'))} | ${fmt(v('T7'))} | ${fmt(likes)} | ${fmt(comments)} | ${eng === null ? '—' : eng.toFixed(1)} | ${dur ? dur + 'ث' : '—'} | ${avp ? avp.value.toFixed(1) : '—'} | ${vvs ? vvs.value.toFixed(1) : '—'} | ${r3 ? r3.value.toFixed(1) : '—'} |`);
  }
  out.push('');

  // أقوى/أضعف — بس لو الأرقام كفاية
  const judgeable = perEp.filter((e) => (e.baseViews || 0) >= RULES.min_views_for_judgement);
  if (judgeable.length >= 2) {
    const sorted = [...judgeable].sort((a, b) => b.baseViews - a.baseViews);
    out.push('## أقوى وأضعف');
    out.push(`- **أقوى:** ${sorted[0].ep} بـ${fmt(sorted[0].baseViews)} مشاهدة`);
    out.push(`- **أضعف:** ${sorted[sorted.length - 1].ep} بـ${fmt(sorted[sorted.length - 1].baseViews)} مشاهدة`);
    const excluded = perEp.filter((e) => !judgeable.includes(e)).map((e) => `${e.ep} (${fmt(e.baseViews)})`);
    if (excluded.length) out.push(`- **مستبعدة من الحكم** (أقل من ${RULES.min_views_for_judgement} مشاهدة — الأرقام مش بتفرّق): ${excluded.join(' · ')}`);
    out.push('');
  } else {
    out.push('## أقوى وأضعف');
    out.push(`- **مفيش حكم:** أقل من حلقتين عندهم ${RULES.min_views_for_judgement} مشاهدة أو أكتر. الأرقام الصغيرة مش بتفرّق بين حلقة وحلقة.`);
    out.push('');
  }

  // اتجاه النمو والاقتراحات
  const sug = [];
  for (const e of perEp) {
    if (e.t24 !== null && e.t48 !== null && e.t24 >= RULES.min_views_for_judgement) {
      const g = pct(e.t48 - e.t24, e.t24);
      if (g !== null && g < RULES.growth_min_pct) sug.push(`${e.ep}: النمو من T24 لـT48 = **${g.toFixed(0)}٪** (أقل من ${RULES.growth_min_pct}٪) — الفيديو مش بيتدفع بعد أول يوم. الشغل على العنوان والهوك، مش على الهاشتاج.`);
    }
    if (e.eng !== null && e.eng < RULES.engagement_min_pct) sug.push(`${e.ep}: التفاعل **${e.eng.toFixed(1)}٪** (أقل من ${RULES.engagement_min_pct}٪) — النداء للفعل ضعيف. جرّب سؤال مباشر في آخر ٣ ثواني.`);
    if (e.hookPct !== null && e.hookPct !== undefined && e.hookPct < RULES.vvs_min_pct) {
      const src = e.hookBasis === 'studio' ? 'Viewed vs Swiped من Studio' : 'احتفاظ أول ٣ ثواني من الـAPI (بديل — الرقم الرسمي محتاج تصدير Studio)';
      sug.push(`${e.ep}: الهوك **${e.hookPct.toFixed(1)}٪** ${src} (أقل من ${RULES.vvs_min_pct}٪) — المشكلة في أول ٣ ثواني: اللقطة الأولى أو أول جملة أو أول نص على الشاشة. جرّب ٣ بدائل للهوك في الحلقة الجاية.`);
    }
    if (e.avp !== null && e.avp < RULES.avg_view_pct_min) sug.push(`${e.ep}: نسبة المشاهدة **${e.avp.toFixed(1)}٪** (أقل من ${RULES.avg_view_pct_min}٪) — الاحتفاظ بيقع. شوف منحنى الاحتفاظ في \`Library/retention/<videoId>.json\` وحدد الثانية اللي الوقع فيها واربطها بإيقاع المونتاج.`);
    if (e.dur !== null && e.dur > RULES.duration_max_sec) sug.push(`${e.ep}: المدة **${e.dur}ث** فوق حد المكتبة (${RULES.duration_max_sec}ث) — قرار ٦٨.`);
  }

  out.push('## اقتراحات (للعرض والموافقة فقط — مفيش تعديل على أي قاعدة)');
  if (sug.length) for (const s of sug) out.push(`- ${s}`);
  else out.push('- مفيش اقتراح بيتحقق شرطه من الأرقام الموجودة. **ده مش معناه إن الشغل تمام** — معناه إن الأرقام اللي عندنا مش كفاية للحكم.');
  out.push('');

  out.push('## حالة القواعد');
  for (const b of blocked) out.push(`- ${b}`);
  out.push('');
  out.push('> ملاحظة: الاقتراحات مبنية على قواعد رقمية صريحة في أول `analytics/advisor.mjs` — مش على موديل لغوي. تعديل أي حد = تعديل سطر واحد.');
  return out.join('\n') + '\n';
}

// ── main ───────────────────────────────────────────────────────────────────
const rows = readLog();
if (!rows.length) { console.error('مفيش سجل أرقام — شغّل fetch.mjs أو import.mjs الأول'); process.exit(1); }
const report = build(rows, arg('--episode'));
const outFile = arg('--out');
if (flag('--llm')) {
  console.error('--llm معطّل في النسخة دي: الاقتراحات حتمية، وصياغة جيميني محتاجة مفتاح وعدّاد طلبات. هيتضاف لما القرار يتاخد.');
  process.exit(3);
}
if (outFile) { fs.writeFileSync(path.join(ROOT, outFile), report); console.log(`اتكتب: ${outFile}`); }
else process.stdout.write(report);
