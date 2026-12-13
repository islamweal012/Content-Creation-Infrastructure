# مشاكل شائعة وحلولها

## `ffmpeg: command not found`
FFmpeg مش متثبت أو مش في PATH. ثبّته (شوف `01-install.md`) وبعدها سجّل خروج ودخول تاني.

## الترجمة العربية طالعة مقلوبة أو مقطّعة
- استخدم `burn_subs.sh` (بيحرق الترجمة بـ libass اللي بيفهم العربي). متستخدمش PIL لحرق الترجمة على الفيديو.
- اتأكد إن الفونت عربي: حط ملف `.ttf` عربي في `Video_Automation/fonts/`.
- لو المسار فيه مسافات، حطه بين علامتي تنصيص.

## `No module named edge_tts` أو أي مكتبة
```bash
pip install -r templates/requirements.txt
```
ولو لسه، اتأكد إنك بتستخدم نفس بايثون: `python -m pip install -r templates/requirements.txt`.

## edge-tts بيرجع خطأ في النت
الأداة محتاجة إنترنت (بتستخدم خدمة مايكروسوفت المجانية). لو النت قطع، استخدم Piper بدلها (أوفلاين):
```bash
echo "نص التجربة" | piper --model ar_JO-kareem-medium --output_file out/voice.wav
```

## faster-whisper بطيء جداً
- جرّب موديل أصغر: `--model small` أو `--model base`.
- لو عندك كارت شاشة إنفيديا: `--device cuda`.

## الفيديو طالع تقيل (حجم كبير)
خفّض الجودة شوية:
```bash
ffmpeg -i in.mp4 -c:v libx264 -crf 23 -preset slow -c:a aac -b:a 128k out.mp4
```

## MoviePy بيقول `moviepy.editor` مش موجود
دي نسخة 2. الكود في المستودع ده متوافق مع v2:
```python
from moviepy import *   # مش from moviepy.editor
```

## الصور بتطلع مقلوبة في make_card.py
محتاج المكتبتين:
```bash
pip install arabic-reshaper python-bidi
```
ولو لسه، اتأكد إن الفونت اللي بتستخدمه بيدعم العربي.

## GitHub Actions فشل
شوف `Actions` في المستودع وافتح آخر تشغيل. أغلب الأخطاء بتبقى في صياغة بايثون (`SyntaxError`) أو سطر في السكريبت.

## نسيت تحط مفتاح وحطيته في ملف
امسحه فوراً من الملف، وبعدها اعمل **revoke** للمفتاح من مكانه الأصلي (مثلاً من إعدادات الموقع). المفتاح اللي اترفع مرة على GitHub بيعتبر مكشوف، حتى لو مسحته بعد كده.
