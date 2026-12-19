# البنية التحتية لصناعة المحتوى — ومكتبة القناة

المستودع ده فيه حاجتين:

1. **الأدوات والقوالب** — كل حاجة محتاجينها عشان نطلّع فيديو من الفكرة للنشر، ببلاش وبمصدر مفتوح.
2. **المكتبة** — قواعد القناة، الخطوط الحمراء، الشيك ليست الإلزامية، وسجل الأخطاء (مجلد [`Library/`](Library/)).

**المستودع عام (Public).** مفيش فيه أي مفتاح أو كلمة سر أو رقم تليفون.

---

## الفهرس

| عايز إيه؟ | افتح |
|---|---|
| **القرارات اللي اتاخدت (بالتواريخ)** | [`Library/decisions-log.md`](Library/decisions-log.md) |
| **قواعد القناة والخطوط الحمراء** | [`Library/red-lines.md`](Library/red-lines.md) |
| **الشيك ليست الإلزامية** (الأعداد الرسمية في [`Library/counts.md`](Library/counts.md)) | [`Library/checklist.md`](Library/checklist.md) |
| **سجل الأخطاء** (العدد الرسمي في [`Library/counts.md`](Library/counts.md)) | [`Library/errors.md`](Library/errors.md) |
| فهرس المكتبة كامل | [`Library/README.md`](Library/README.md) |
| **تركيب الأدوات من الصفر** | [`docs/01-install.md`](docs/01-install.md) |
| **دورة الشغل كاملة (فكرة ← فيديو)** | [`docs/02-pipeline.md`](docs/02-pipeline.md) |

> **المرجع الأساسي هو `Library/` — مش الملف ده.** خريطة المكتبة وكل ملفاتها في [`Library/README.md`](Library/README.md)، والأرقام المعتمدة في [`Library/counts.md`](Library/counts.md) بس — مفيش رقم مكتوب هنا (قرار ٢٤٧). أي رقم في أي ملف تاني أو رسالة قديمة بيخالف الأرقام دي = لاغي (قرار ٦٠).
| **الأدوات: الرخصة وآخر تحديث ونتيجة الفحص** | [`docs/03-tools.md`](docs/03-tools.md) |
| مشكلة بتقابلك | [`docs/04-troubleshooting.md`](docs/04-troubleshooting.md) |
| كتابة السكريبت | [`Scripts/README.md`](Scripts/README.md) |
| الصوت والترجمة | [`Audio/README.md`](Audio/README.md) |
| الصور والكروت | [`Visuals/README.md`](Visuals/README.md) |
| المونتاج والحرق | [`Video_Automation/README.md`](Video_Automation/README.md) |
| القوالب الجاهزة | [`templates/`](templates) |

---

## الدورة في أربع خطوات

```
فكرة وسكريبت  →  صوت وترجمة  →  صور وكروت  →  مونتاج وحرق الترجمة  →  الفيديو
   Scripts          Audio          Visuals         Video_Automation
```

---

## الأدوات — كلها مجانية ومفتوحة المصدر

كل أداة اتفحصت يوم **١٣ ديسمبر ٢٠٢٦**: صفحة المستودع، آخر تحديث، آخر إصدار، والرخصة. التفاصيل والأرقام في [`docs/03-tools.md`](docs/03-tools.md).

### 1) FFmpeg — الأساس
بيقص، بيضغط، بيحوّل، بيحرق ترجمة، وبيظبط الصوت. أي حاجة تانية بتستخدمه من جوه.
```bash
winget install Gyan.FFmpeg     # ويندوز (أو: brew install ffmpeg / sudo apt install ffmpeg)
ffmpeg -i in.mp4 -c:v libx264 -crf 20 out.mp4
```
الرخصة: LGPL-2.1+ · آخر تحديث: ١٣ ديسمبر ٢٠٢٦

### 2) edge-tts — نص ← صوت عربي
صوت مصري طبيعي من غير مفتاح ولا اشتراك.
```bash
pip install edge-tts
edge-tts --voice ar-EG-ShakirNeural --text "جملة تجربة" --write-media out.mp3
```
الرخصة: LGPL-3.0 · آخر إصدار: 7.4.2 (٣٠ نوفمبر ٢٠٢٦)

### 3) faster-whisper — صوت ← ترجمة
بيفرّغ الكلام ويكتب ملف SRT.
```bash
pip install faster-whisper
python Audio/transcribe.py --audio out/voice.mp3 --out out/captions.srt
```
الرخصة: MIT · آخر إصدار: v1.2.1 (٣١ أكتوبر ٢٠٢٥)

### 4) MoviePy — تجميع الفيديو بكود
بيركّب الصور والصوت واللوجو في فيديو واحد.
```bash
pip install "moviepy>=2.0"
python Video_Automation/render_episode.py --config templates/episode.example.json
```
الرخصة: MIT · آخر إصدار: v2.2.1 (٢١ مايو ٢٠٢٥)

### 5) rembg — شيل الخلفية
```bash
pip install "rembg[cpu,cli]"
rembg i logo.png logo_cut.png
```
الرخصة: MIT · آخر إصدار: v2.0.92 (١١ ديسمبر ٢٠٢٦)

### 6) auto-editor — قطع السكوت
```bash
pip install auto-editor
auto-editor in.mp4 --edit audio:threshold=-35dB -o out.mp4
```
الرخصة: Unlicense · آخر إصدار: 31.12.0 (٧ ديسمبر ٢٠٢٦)

### 7) Ollama — كتابة السكريبت على جهازك
```bash
# من ollama.com
ollama pull llama3.1
python Scripts/generate_script.py --idea "فضل الصبر" --out out/script.md
```
الرخصة: MIT · آخر إصدار: v0.40.22 (٥ ديسمبر ٢٠٢٦)

### 8) Piper — صوت أوفلاين (اختياري)
```bash
pip install piper-tts
```
الرخصة: GPL-3.0 · آخر إصدار: v1.9.1 (١١ ديسمبر ٢٠٢٦)

### 9) whisper.cpp — تفريغ خفيف (اختياري)
```bash
# بناء من المصدر: github.com/ggml-org/whisper.cpp
```
الرخصة: MIT · آخر إصدار: v1.9.6 (٢٣ نوفمبر ٢٠٢٦)

### 10) ComfyUI — توليد صور (اختياري، محتاج كارت شاشة)
الرخصة: GPL-3.0 · آخر إصدار: v0.48.0 (٩ ديسمبر ٢٠٢٦)

### 11) Pillow + arabic-reshaper + python-bidi — كروت نص بسيطة
```bash
pip install pillow arabic-reshaper python-bidi
```
الرخصة: HPND/MIT · MIT · LGPL-3.0

### أدوات متوقفة عن التحديث — معلّم عليها
| الأداة | الحالة | البديل |
|---|---|---|
| [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) (تكبير الصور) | **متوقف**: آخر إصدار سبتمبر ٢٠٢٢، آخر تعديل أغسطس ٢٠٢٤. لسه بيشتغل، بس مش بيتحدث. | [Upscayl](https://github.com/upscayl/upscayl) (واجهة، AGPL-3.0) |

---

## قواعد الأمان

- **مفيش أي مفتاح أو توكن أو كلمة سر في المستودع.** لو أداة محتاجة مفتاح، بيتحط في ملف `.env` على جهازك، والملف ده مستثنى في `.gitignore`.
- `.env.example` موجود كقالب — القيم فيه فاضية.
- العملية بتتفحص أوتوماتيك مع كل تعديل: `.github/workflows/check.yml` بيرفض أي تعديل فيه ملف `.env`.

---

## اللي مش موجود هنا وليه

- **أدوات مدفوعة أو تجريبية**: مفيش. أي أداة بتخلص تجربتها أو بتطلب كارت مكانها مش هنا.
- **مفاتيح واشتراكات**: مفيش، ومكانها `.env` على جهازك.
- **أرقام تليفونات وبيانات تواصل**: متشالة من كل الملفات.
- **كود مستودع الإنتاج**: `zad-fi-daqqa` مستودع تاني ومنفصل، وده مش بيلمسه.

---

آخر تحديث: ١٣ ديسمبر ٢٠٢٦
