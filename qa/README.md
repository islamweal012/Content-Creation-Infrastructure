# qa/ — بوابة الرندر

**قاعدة المكتبة (قرار ٢٦١):** أي تعديل في الكود أو القالب بيضيف بند تحقق مقابل `qa/failure_ledger.json`. الصح والغلط نظام ملفات إلزامي، مش ذاكرة ولا شرح نظري. وأي قاعدة جديدة تتكتب بأصغر شكل يمنع الغلطة (قاعدة بونيتيل).


## التخطيط (بعد التوحيد)

```
qa/
├── failure_ledger.json   دفتر الأخطاء الآلي
├── validate.mjs          التحقق (يفشل على أي تعارض أو باترن عام)
├── counts.mjs            مولّد أرقام counts.md
├── hadith_source.mjs     بوابة مصدر الحديث (القائمة من checklist.md)
├── allowlist_gate.mjs    بوابة الكليبات (exit 1 لو كليب مش في allow-list)
├── manual-review.md      جدول السطور اللي لسه manual
├── README.md             الملف ده
└── python/               البوابة نفسها (Python)
    ├── gate.py           gate_v2 — البوابة الكاملة (pre/record/audio/index/post/report/review/stats)
    ├── shots.py          بصمات اللقطات
    ├── gemini_client.py  عميل الموديل (المفتاح من الفولت وقت التشغيل)
    ├── ledger.py         سجل النتائج
    └── repeat_check.py   تكرار اللقطات (md5 + dhash ≤ ٦)
```

**قاعدة:** مفيش مجلد تاني باسم قريب (`QA/` اتشال). أي ملف بيسكن هنا بس.

## الملفات

| ملف | إيه هو |
|---|---|
| `failure_ledger.json` | دفتر الأخطاء الآلي: كل خطأ من الـ١٢٩ اللي في `Library/errors.md` بقى سطر قابل للفحص، ومربوط بقرار المكتبة الأصلي |
| `validate.mjs` | بيتأكد إن كل سطر كامل، الـ`rule_id` مش مكرر، وكل `regex` بيشتغل |

## شكل السطر

```json
{
  "rule_id": "ERR-A-05",
  "group": "الصوت",
  "title": "همهمة أو موسيقى مرفوضة",
  "pattern": { "kind": "audio_scan", "target": "final_mix", "require": "instruments_detected == false" },
  "severity": "BLOCK",
  "source": "Library/errors.md#A/3",
  "date": "٢ ديسمبر",
  "example": "«...»",
  "check": "qa/audio_scan.mjs --file <final_mix> --expect no_instruments",
  "family": "no_instruments",
  "decision_ref": "قرار ١٢"
}
```

- `severity`: **BLOCK** = الرندر يتوقف · **VOID** = اتلغى بقرار أحدث (السطر بيفضل للتاريخ، مش بيمنع) · **ARCHIVE** = مشروع تاني مش على القناة.
- `pattern.kind`:
  - `gate_item` — الفحص هو بند البوابة المسمّى في `gate`.
  - `audio_scan` · `loudness` · `phash_dedup` · `bbox` · `text_len` · `regex` · `spellcheck` · `transcript_diff` · `ffprobe` — فحص آلي على أصل مسمّى.
  - `manual` — الحكم بصري/سمعي، والخطوة في `gate_step`. السطر ده بيمنع لحد ما حد يعدّيه بنتيجة مكتوبة.

## التشغيل

```
node qa/validate.mjs
```

## اللي لسه مفتوح

٦٠ سطر لسه `manual` — محتاجين يتحولوا لفحص آلي على مراحل (لقطات، لوجو، هوك، إيقاع). لحد ما يحصلوا، البوابة بتوقفهم بمراجعة بشرية مكتوبة، مش بتعديهم بالسكوت.

## الخطأ الجديد

أي خطأ جديد — من مراجعة اسلام أو من بوابة الفحص — بيتسجل سطر في `failure_ledger.json` بـ`rule_id` جديد، ومربوط بقرار مرقّم في `Library/decisions-log.md`. مفيش خطأ من غير رقم، ومفيش رقم من غير سطر.
