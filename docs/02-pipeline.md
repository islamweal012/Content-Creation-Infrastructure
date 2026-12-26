# الدورة الكاملة: من الفكرة للفيديو

> **تنبيه (٢٦ ديسمبر ٢٠٢٦):** الملف ده هو سقالة ١٣ ديسمبر ومش المرجع. المرجع الحاكم هو `Library/` — البوابة (`Library/checklist.md`) والقرارات (`Library/decisions-log.md`) والهوية (`Library/templates/visual-identity-v2.md`)، والباني الموحّد `studio/build.py`. التصحيحات اللي اتعملت هنا: **مفيش رقم حديث** (قرار ١٠ · ١٤٧) · **مفيش آية ولا كارت آية** (المحتوى ١٧) · **الراوي Sadaltager عبر Gemini TTS** (قرار ٢٧٧) مش edge-tts · **ماستر −14 LUFS ±0.3** (قرار ٢٢٣).
>
> **قبل أي حاجة:** اقرا [`../Library/red-lines.md`](../Library/red-lines.md) و[`../Library/checklist.md`](../Library/checklist.md).
> الأدوات بتنفّذ الشغل، لكن اللي بيحدد الفيديو مسموح ولا لأ هو المكتبة. الفيديو مايطلعش غير لما يعدي كل بند.

## الخطوات

### 1) الفكرة والسكريبت

افتح `Scripts/prompts/script-template.md`، وعدّل الفكرة. بعدها:

```bash
python Scripts/generate_script.py --idea "فضل الصبر على البلاء" --out out/script.md
```

- لو عندك **Ollama** شغال، هيكتب لك السكريبت أوتوماتيك.
- لو مش عندك، هيسألك تلصق السكريبت بنفسك ويحفظه في نفس الملف.

**اقرا السكريبت قبل ما تكمّل.** أي حديث أو أثر لازم يكون متأكد منه ومصدره مكتوب، **ومن غير رقم على الشاشة** (قرار ١٠ · ١٤٧). مفيش آيات قرآنية في الفيديو خالص (المحتوى ١٧). الأداة بتكتب، مش بتتحقق.

### 2) الصوت

```bash
python Audio/tts_edge.py --text-file out/script.md --voice ar-EG-ShakirNeural --out out/voice.mp3
```

- الراوي المعتمد **Sadaltager** عبر Gemini TTS (`tts/voice-profile.json` · قرار ٢٧٧). `edge-tts` للـ`ar-EG` **للمقارنة والمرجع بس** — مش للماستر الرسمي.
- عايز أبطأ شوية؟ زوّد `--rate -10%`.

بعد كده ظبّط مستوى الصوت:

```bash
bash Audio/normalize_audio.sh out/voice.mp3 out/voice_norm.mp3
```

### 3) الترجمة

```bash
python Audio/transcribe.py --audio out/voice_norm.mp3 --out out/captions.srt
```

بيطلع ملف `.srt`. عدّله لو فيه كلمة غلط (التفريغ الآلي بيغلط في الأسماء والآيات).

### 4) الصور

```bash
bash Visuals/remove_bg.sh input.png out/cut.png      # شيل الخلفية
bash Visuals/upscale.sh input.png out/big.png        # كبّر وحسّن
python Visuals/make_card.py --text "عنوان الحلقة" --out out/card.png   # عنوان أو CTA بسيط — مش كارت حديث
```

### 5) المونتاج

```bash
python Video_Automation/render_episode.py --config templates/episode.example.json
```

بيقرا ملف الإعداد (`episode.json`) اللي فيه الصور ومدة كل صورة والصوت، ويطلع فيديو عمودي 1080×1920.

### 6) حرق الترجمة

```bash
bash Video_Automation/burn_subs.sh out/rough.mp4 out/captions.srt out/final.mp4
```

### 7) اختياري: اقطع السكوت

```bash
bash Video_Automation/cut_silence.sh out/final.mp4 out/final_cut.mp4
```

---

## ملف الحلقة (episode.json)

```json
{
  "id": "ep-001",
  "title": "عنوان الحلقة",
  "audio": "out/voice_norm.mp3",
  "size": [1080, 1920],
  "fps": 30,
  "logo": "",
  "scenes": [
    {"image": "Visuals/out/scene1.png", "duration": 3.0},
    {"image": "Visuals/out/scene2.png", "duration": 4.5}
  ],
  "output": "out/rough.mp4"
}
```

- `scenes`: كل صورة ومدتها بالثواني.
- `logo`: مسار اللوجو (سيبه فاضي لو مش عايزه).
- `output`: مكان الفيديو النهائي.

---

## نصائح من الشغل الحقيقي

0. **مفيش آيات قرآنية في الفيديو، ومفيش آلات موسيقية، وكل حديث بنصه ومن غير رقم — المصدر بالاسم بس «رواه مسلم.»** (المكتبة: المحتوى ٣ و٧ و١٧، الصوت ٧ و١٠، قرار ١٠ و١٤٧)
1. **الترجمة العربية محتاجة فونت عربي.** حط الفونت في `Video_Automation/fonts/` واستخدم `FONTS=Video_Automation/fonts` مع `burn_subs.sh`.
2. **اختبر على 10 ثواني الأول** قبل ما تستنى رندر كامل.
3. **السكوت الطويل بيقتل الاحتفاظ بالمشاهد.** استخدم `cut_silence.sh`.
4. **الأداة بتكتب، انت بتراجع.** أي آية أو حديث لازم يكون من مصدر موثوق.
