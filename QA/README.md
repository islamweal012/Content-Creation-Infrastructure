# QA — بوابة فحص المحتوى قبل التسليم

كل أمر بيرجع **كود خروج 0 = عدّى · 1 = مرفوض · 2 = خطأ**.

## الأوامر

```bash
# الطبقة أ — تكرار اللقطات قبل الرندر
python3 QA/gate.py pre --spec spec.json --shots-dir shots/ --episode "اسم الحلقة" \
        --pool library/ --apply --out-spec spec.gated.json --md report.md

# بعد اعتماد الحلقة (مش بعد الرندر)
python3 QA/gate.py record --spec spec.gated.json --shots-dir shots/ --episode "اسم الحلقة"

# دفتر الأخطاء + الفحوص التنفيذية (نص + spec + صورة)
python3 QA/gate.py ledger --spec spec.json --video final.mp4 --platform yt

# الفيديو النهائي عبر Gemini
python3 QA/gate.py post --video final.mp4 --spec spec.json --platform يوتيوب \
        --md gemini.md --json gemini.json

# معدل خطأ البوابة (FAIL حقيقي / مختلق / PASS كاذب)
python3 QA/gate.py review --episode "..." --item a_visual_match --status false_negative
python3 QA/gate.py stats
```

## المبدأ

1. **الحكم الحتمي أولاً.** أي بند يتحول لفحص محلي (نيون، فريم أسود، منطقة آمنة، تكرار، نص لاتيني، مصدر حديث) يتحول.
2. **الموديل شاهد مش قاضي.** أي FAIL من Gemini لازم معاه اقتباس + فريم، ويتأكد بصريًا قبل ما يتقال. اللي مش بيتأكد = «غير مؤكد» مش FAIL.
3. **PASS من الموديل مش دليل.** ممنوع يعتبر نجاح لأي بند بصري.
4. **الأرقام من المكتبة.** `spec.safe_zone` بيقرا الرقم من `Library/decisions-log.md`. لو الرقم مش موجود → «مش موجود في المصدر»، مش PASS.
5. **قاعدة بباترن منسوخ = invalid.** أي سطر في `qa/failure_ledger.json` باترنه `#|.{40,}` بيتم رفضه ومش بيتحسب ناجح.

## المعايرة الفعلية (١٩ ديسمبر ٢٠٢٦)

| الفحص | سليم | مدسوس |
| --- | --- | --- |
| تكرار لقطة | مسافة ١٨–٣٣ · تطابق ٠٪ | تطابق ١٠٠٪ · مسافة ٠ |
| نيون | ٤ حلقات: أقصى ١٫٣٪ · صفر فريم فوق ٢٪ | ٥٫٩٪ في ٥ فريم |

**ثغرة معروفة:** لقطة معاد استخدامها بقص/تكبير كبير مع تغيير الاتجاه (أفقي→عمودي) ممكن تعدّي البصمة.
**حد كشف الآلات:** تقديري — بيتسجل «الفحص الآلي عدّى، مش ضمان، محتاج ودن».
