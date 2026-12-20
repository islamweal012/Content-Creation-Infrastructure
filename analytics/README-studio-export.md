# «Viewed vs Swiped Away» من YouTube Studio — المسار اليدوي الوحيد

**ليه:** الرقم ده **مش موجود في أي API من يوتيوب** (اتأكدنا من وثائق metrics/dimensions الرسمية، آخر تحديث ١٦ نوفمبر ٢٠٢٦، ومن مصدرين مستقلين). الـAnalytics API بيدي الاحتفاظ وengaged views، لكن نسبة «شاهد ولا مرّر» في Studio بس.

**مين بيعمله:** اسلام، مرة كل أسبوع. **ممنوع** أي قراءة آلية من Studio عبر المتصفح — قرار ٥٧ (البروفايل المصري للنشر بس).

## الخطوات (٥ دقايق)
1. `studio.youtube.com` → **Insights** (أو Analytics) → تبويب **Content**.
2. اختار شريحة **Shorts**.
3. دوس **Advanced Mode** (أو See more).
4. من **Metrics** ضيف: **Views** · **Engaged views** · **Shown in feed** · **Viewed (vs. swiped away)** · **Average percentage viewed** · **Average view duration** · **Watch time (hours)**.
5. اختار الفترة (الأسبوع اللي فات). التصدير بحد أقصى **٥٠٠ صف**.
6. **Export current view** → **Comma-separated values (.csv)**.

## بعد التصدير
```bash
# ١) الأول: يشوف الأعمدة ويعرف كل عمود هيتقرا ولا لأ (مفيش كتابة)
node analytics/import.mjs --file /path/export.csv --platform youtube --source yt-studio \
  --point weekly --data-through 2026-12-18T23:59+02:00 --list-columns

# ٢) بعد كده: يكتب في السجل
node analytics/import.mjs --file /path/export.csv --platform youtube --source yt-studio \
  --point weekly --data-through 2026-12-18T23:59+02:00
```
- `--data-through` إلزامي: آخر يوم في التصدير. رقم من غير تاريخ مرجعه = رقم مخترع، ومرفوض.
- الحلقة بتتعرف **أوتوماتيك** من عمود `Video` عبر `analytics/episodes.json` — مفيش ربط بالعنوان.
- عمود مش معروف: يتضاف بـ`--map '{"اسم العمود":"views"}'` أو يتساب (بيتطبع في «أعمدة اتجاهلت»).
- بيتكتب: `viewed_vs_swiped_pct` · `shown_in_feed` · `engaged_views` · `avg_view_pct` · `avg_watch_seconds` · `watch_time_seconds` · `views`
  في نفس ملفات السحب الآلي (`Library/analytics-log-YYYY-MM.json` · `analytics-summary.json` · `analytics-dashboard.csv`).

- **قبل الدمج:** بوابة `qa/tests` في الريبو لازم تكون خضراء — أي فشل فيها مش من `analytics/`، وبيتصلح في مكانه.
