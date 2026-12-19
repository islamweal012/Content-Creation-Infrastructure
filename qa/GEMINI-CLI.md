# بوابة Gemini CLI — قرار ٢٩٢

> أداة: `gemini-api-cli` **v0.8.0** (جوجل، Apache-2.0) · مثبتة بالـtag مع مطابقة `checksums.txt`
> (SHA-256 `a16d6f0ce354afb81507a074a2f18434fab9680a348b9a067ae48b771048116e`).
> **ممنوع `@latest` وممنوع `scripts/install.sh`** (بيجيب آخر إصدار).

## الملفات

| ملف | إيه هو |
|---|---|
| `qa/python/gemini_cli.py` | الغلاف الآمن: كل القيود مفروضة **في الكود** مش في التعليمات |
| `qa/python/gemini_vcheck.py` | فحص ماستر حلقة قبل التسليم (رفع واحد → analyze + decide + transcribe) |
| `qa/python/cleanplate.py` | بوابة **Clean Plate** — ممنوع قفل حلقة من غير `clean_plate.mp4` + `clean_plate.wav` + مشروع Remotion |

## القيود المفروضة في `gemini_cli.py`

1. **إصدار مثبت:** أي بايناري مش `gemini-api 0.8.0` = BLOCK.
2. **`GEMINI_NO_KEYRING=true` + `--no-keyring`** في كل نداء (الـkeychain افتراضيًا بيتقرا).
3. **أوامر ممنوعة = BLOCK قبل التنفيذ:** `music` (Lyria) · `image` · `video` · `tts`.
4. **موديلات مدفوعة = BLOCK:** قايمة `FREE_TIER_MODELS` بس المسموحة.
5. **أي رسالة دفع/Billing = BLOCK فوري**، **ممنوع** أي retry بموديل تاني بعدها.
6. **٥٠٣ / ٤٢٩ / timeout = retry واحد** بموديل بديل مجاني (`hydrogen → helium`).
7. **كاش SHA-256:** نفس الملف بنفس السؤال مايتسألش مرتين.
8. **`--stream=false`** بيتحط لـ`agent` بس — باقي الأوامر بترفض العلم وبتستخدم `stream:false` في الـbody أصلًا.

## التشغيل

```bash
# المفتاح من الخزنة، وبيتمسح بعد الاستخدام
tools vault write-file --key password --name "GEMINI_API_KEY" --return-channel app_chat

export GEMINI_API_BIN=/usr/local/bin/gemini-api
python3 qa/python/gemini_vcheck.py \
  --video /path/master.mp4 --episode v17e \
  --srt /path/reference.srt \
  --out-md /path/v17e-gemini.md --out-json /path/v17e-gemini.json \
  --key-file /home/sandbox/.vault/gemini-api-key-XXXX/password
rm -rf /home/sandbox/.vault/gemini-api-key-XXXX
```

كود الخروج: `0` عدّى أو **متعذر** (عطل مؤقت) · `1` FAIL/BLOCK · `2` خطأ تشغيل.

## ما يسجّله التقرير (إلزامي — قرار ٢٩٢ بند ٢)

- **اسم الموديل اللي نفّذ كل مرحلة فعليًا** (مش المطلوب) + عدد المحاولات البديلة.
- **SHA-256** الماستر، والحجم، والتاريخ.
- نسبة اختلاف النص عن الـsrt المرجعي (WER).
- سبب كل رفض، أو سبب «متعذر».

## Clean Plate (من v17e ورايح)

```bash
python3 qa/python/cleanplate.py /path/episode_dir
```

لازم في مجلد الحلقة: `clean_plate.mp4` · `clean_plate.wav` · `remotion/package.json` (أو `remotion.json`).
ولما `ffprobe` متاح بيتحقق كمان إن الفيديو فيه مسار صورة، والصوت فيه مسار صوت، والمدة متقاربة (فرق ≤ ٠٫٢ ث).

**السبب:** أزمة v2d — الماستر اتحرق عليه الكابشن والشريط ومفيش نسخة نضيفة، فأي تعديل بقى ساعتين بدل ٥ دقايق.

## دروس من أول تشغيل حقيقي (v17e، ١٩ ديسمبر ٢٠٢٦)

- **`decide` مش كفاية كحكم على اللقطات الممنوعة:** سألناه «فيه ألعاب نارية على كلام عبادة؟» على ماستر فيه ألعاب نارية واضحة، ورجّع **٠٫٠٣ = لا**. الفحص البصري بالفريمات هو اللي كشفها → **قرار ٢٦٣: الحتمي أولاً، والموديل شاهد مش قاضي**.
- **٥٠٣ متكرر** على الموديلات الجديدة (`hydrogen` · `3.8-flash` · `3.7` · `3.6`) — لازم سلسلة بدائل، والـ`helium` و`3.5-flash` هما اللي اشتغلوا.
- **`transcribe` بيقبل صوت بس:** أي فيديو لازم يتعمله استخراج صوت (ffmpeg → 16 kHz mono) قبل الرفع؛ موديل الفيديو (`gemini-4-neon`) مدفوع وممنوع.
- **الحصة اليومية على مستوى المشروع:** ٥٠٠ طلب/يوم على بعض الموديلات، ومشتركة مع أي شغل تاني على نفس المفتاح.
