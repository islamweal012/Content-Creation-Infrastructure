# studio/ — استوديو زاد في دقيقة

إعدادات معيارية محفوظة بالكود، عشان أي حلقة جديدة تتنفذ بأمر واحد بجودة ثابتة.

| الملف | إيه ده |
|---|---|
| `presets.json` | القوالب: T1-SHEIKH · T2-STORY · T3-AYAH + الكانفس والماستر |
| `camera_looks.json` | 1080×1920 · 30fps · 35–50مم · الهوية اللونية · CAM-01…CAM-06 · قاعدة القطع |
| `motion_kit.json` | الكابشن (PIL+RAQM، ٧٠–٧٥٪) · الهوية العلوية · كروت الحديث · كروت النهاية · المؤثرات |
| `audio_rack.json` | الماستر −١٤ LUFS / −١٫٥ dBTP · الطبقات · النشيد −٣٨ LUFS · جدول SFX · T3 |
| `guardrails.json` | ١٨ قاعدة قطعية + الفحص الآلي لكل واحدة |
| `build.py` | حلقة واحدة بأمر واحد: manifest → كابشن → تجميع → صوت → قياس |
| `lab/bench.py` | باسلاين المعمل: زمن الرندر والتلوين والرام والمستوى الصوتي |
| `lab/baseline.json` | أرقام السيرفر الحالية كخط أساس للمقارنة |
| `luts/make_luts.py` | يولّد `zad-night-warm.cube` و`zad-day-natural.cube` (بتاعتنا) |

## التشغيل

```bash
python3 studio/build.py --manifest episodes/<slug>/manifest.json --out out/<slug>
python3 studio/lab/bench.py --clip clip10.mp4 --audio speech10.wav --out studio/lab/baseline.json
python3 studio/luts/make_luts.py
```

`build.py` بيوقف قبل أي رندر لو أي قاعدة في `guardrails.json` اتنقضت، وبيعمل `build_report.json` فيه القياسات وحصيلة البوابات.

## المتطلبات
Python 3 + Pillow (RAQM) + ffmpeg. مفيش حزم تانية، ومفيش أي أداة مدفوعة.

## قرارات مثبّتة (٢٢ ديسمبر ٢٠٢٦)
- الماسترينج بـffmpeg مباشرة — pedalboard وffmpeg-normalize ملغيين.
- التوقيت من Groq word timestamps مباشرة — مفيش forced alignment محلي.
- الإنتاج على Pillow — لا Remotion، وskia-python لتجربة معمل بس.
- mediapipe مش متثبتة — القص يدوي/موجّه.
- مصادر: Pexels + Pixabay بتراخيصهم التجارية المجانية، وFreesound بفلتر CC0 للـSFX.
- كارت يوتيوب: «اشترك» أحمر ثابت لآخر فريم (قرار ١١ ديسمبر ملغي).
