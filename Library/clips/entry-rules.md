# قواعد دخول الكليب للمكتبة — ٢١ ديسمبر ٢٠٢٦

قرار اسلام بعد حادثة الـ٤ كليبات: **الاسم مش بيضيع لو اتكتب وقت التحميل.** أي كليب بيدخل من هنا ورايح لازم يعدّي البوابة دي.

## ١) شكل اسم الملف إلزامي

```
<sheikh>_<slug>_<id>.<ext>
مثال: samir-mostafa_threat-verse_303e442f.mp4
مثال B-roll: pexels_fireworks-sky_19732710.mp4
```

- `sheikh`: الاسم الإنجليزي للشيخ (أو المصدر للـB-roll: `pexels` / `pixabay` / `mixkit`) — حروف صغيرة وأرقام وشرطات بس.
- `slug`: موضوع الكليب بالإنجليزي، ٢–٦٠ حرف.
- `id`: ٦–١٦ حرف/رقم من المصدر (رقم فيديو Pexels، أو id المقطع عند الشيخ).

**ممنوع** `video-<hash>.mp4` — ده الاسم اللي ضيّع نسب ٤ كليبات.

## ٢) الحقول الإلزامية وقت التحميل

| الحقل | إمتى | فين بيتسجل |
| --- | --- | --- |
| اسم الشيخ (عربي) | كليب واعظ | `download-log.csv` + `registry.csv` |
| `source_url` | دائمًا | `download-log.csv` + `registry.csv` |
| `downloaded_at` (YYYY-MM-DD) | دائمًا | `download-log.csv` + `registry.csv` |
| الموضوع | كليب واعظ (إلزامي)، B-roll (مستحسن) | `download-log.csv` |
| md5 + المقاس + المدة | دائمًا، **مقاسة من الملف** | `download-log.csv` + `registry.csv` |

## ٣) الطريق الوحيد للتحميل

```
node qa/download.mjs --url <url> --kind preacher|stock \
  --sheikh "سمير مصطفى" --name-ascii samir-mostafa \
  --topic "ترهيب: عاقبة الظلم" --id 303e442f
```

السكربت بيعمل كل حاجة: يحمّل، يسمّي بالشكل الصح، يقيس md5 والمقاس والمدة من الملف، يشغّل بوابة الدخول، ويكتب سطر في `Library/clips/download-log.csv`. لو البوابة رفضت، الملف بيتسجل `gate=FAIL` والاسكربت بيرجع بكود خطأ.

**تحميل يدوي من المتصفح ممنوع** — ده اللي خلى ٢٢٤ صف من غير مصدر.

## ٤) البوابة

```
node qa/entry_gate.mjs --file <path> --kind preacher|stock \
  --sheikh "<name>" --source-url <url> --downloaded-at <YYYY-MM-DD> [--topic "..."]
```

بترفض: اسم مش بالشكل · اسم `video-<hash>` · كليب واعظ من غير اسم شيخ · رابط ناقص أو مش http · مصدر ممنوع (videvo · zapsplat) · تاريخ ناقص أو في المستقبل · ملف مش موجود أو صفر بايت.

## ٥) مصادر ممنوعة نهائيًا

`videvo.net` (بقى Magnific/Freepik بريميوم) · `zapsplat.com` (إلزامي ذكر ZapSplat).

## ٦) المصادر المرشحة

`pexels.com` · `pixabay.com` · `mixkit.co` — **مصدر مرشح ≠ لقطة معتمدة**: كل لقطة بتاخد فحص الشريعة والجودة كامل قبل `ALLOW`.
