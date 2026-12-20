# tts/ — خط الصوت (نظام المسارين)

الصوت الرسمي: **Sadaltager** (عامية مصرية قاهرية). البروفايل والإعدادات في [`voice-profile.json`](voice-profile.json)، والقاموس في [`../Library/egyptian-lexicon.json`](../Library/egyptian-lexicon.json).

## المسار الكامل

```
سكريبت (display_text)
      │  node tts/prepare-egyptian.mjs
      ▼
prepared.json  ← فيه display_text زي ما هو + tts_text للمحرك + مقاطع نفَس
      │  node tts/synthesize.mjs --provider <id>
      ▼
صوت خام (raw)
      │  node tts/humanize-audio.mjs
      ▼
ماستر −14.0 LUFS / −1.5 dBTP  → بوابة النطق → المونتاج
```

1. **`prepare-egyptian.mjs`** — بيحفظ `display_text` زي ما هو (شاشة/كابشن/SRT) وبيولّد `tts_text` منفصل:
   - بيحمي أي نص جوّه «...» أو ﴿...﴾ أو "..."، وأي كلمة في `religious_protected`.
   - بيطبّق `phrase_map` الأول وبعده `colloquial_map`، بمطابقة الكلمة الكاملة بس، وبره التنصيص.
   - بيقسّم لمقاطع نفَس: ١٥٠–٢٦٠ms بين الأفكار، و٣٠٠ms قبل الحديث أو الآية.
   - بيطلّع كمان `tts_text_gemini` بنفس النص + وسوم `<short pause>` / `<long pause>`.
2. **`synthesize.mjs`** — واجهة موحّدة: `--provider gemini|edge|elevenlabs|minimax|fishaudio`.
3. **`humanize-audio.mjs`** — سلسلة FFmpeg: high-pass ٨٠Hz · دفء ٢١٠Hz · حضور ٢٫٨ك · de-esser · كومبريشن soft-knee · تقصير السكتات الميتة + صفر room tone + gate أرضية −٥٥dB · ماستر −١٤ LUFS/−١٫٥ dBTP. **صفر موسيقى وصفر آلات.**

## أوامر جاهزة

```bash
node tts/prepare-egyptian.mjs --in tts/test/paragraph-15s.json --out tts/test/prepared.json --text-out tts/test/tts_text.txt
node tts/synthesize.mjs --provider edge --in tts/test/prepared.json --out tts/test/raw-salma.mp3 --voice ar-EG-SalmaNeural --humanize tts/test/humanized-salma.wav
node tts/synthesize.mjs --provider gemini --in tts/test/prepared.json --out tts/test/raw-sadaltager.wav   # بيكتب ملف طلب لـmain
node tts/providers/index.mjs                                                                              # جدول المزودين
```

## قواعد ثابتة

- **مفيش موسيقى ولا آلات** في أي مسار: مفيش أي مسار مضاف — صفر موسيقى وصفر room tone.
- **`display_text` ما بيتلمسش أبدًا.** أي تعديل نطق بيحصل في `tts_text` بس.
- **أي كلمة تطلع غلط** تتضاف فورًا في `Library/egyptian-lexicon.json` — القاموس بيتوسّع، ما بيتصلحش يدوي في السكريبت.
- **مفيش تسجيل ولا دفع** من أي سكربت هنا. المفاتيح من الخزنة في البيئة، وأي اشتراك مدفوع محتاج موافقة اسلام الأول.
- **Gemini TTS** بيتنفّذ من أداة المنصة `speak` (main بس)، ومزوّد `gemini` هنا بيكتب الطلب الكامل اللي main بينفّذه.
