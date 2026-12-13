# التثبيت من الصفر

المستودع ده بيشتغل بـ **Python** و **FFmpeg**. مش محتاج تعرف برمجة — بس تنسخ الأوامر وتلصقها.

## 1) بايثون

نزّل Python 3.10 أو أحدث من [python.org/downloads](https://www.python.org/downloads/).

- على **ويندوز**: في أول شاشة في التثبيت، علّم على ✓ **Add Python to PATH** قبل ما تدوس Install.
- على **ماك**: نزّل من نفس الموقع، أو `brew install python`.

اتأكد إنه اتثبت:

```bash
python --version
```

## 2) FFmpeg

| نظامك | الأمر |
|---|---|
| ويندوز | `winget install Gyan.FFmpeg` |
| ماك | `brew install ffmpeg` |
| لينكس (أوبنتو/دبيان) | `sudo apt install ffmpeg` |

اتأكد:

```bash
ffmpeg -version
```

> **ليه FFmpeg مهم؟** كل حاجة تقريباً بتمر عليه: قص، ضغط، حرق ترجمة، تسوية صوت. لو هو مش متثبت، باقي الأدوات هتشتغل ناقصة.

## 3) مكتبات بايثون

```bash
pip install -r templates/requirements.txt
```

المكتبات دي بتغطي: الصوت (edge-tts)، التفريغ (faster-whisper)، المونتاج (moviepy)، كروت النص العربي (pillow + arabic-reshaper + python-bidi).

## 4) اختياري — أدوات بتشتغل أوفلاين

- **Ollama** (كتابة سكريبت على جهازك): نزّله من [ollama.com](https://ollama.com)، وبعدها `ollama pull llama3.1`.
- **Piper** (صوت أوفلاين): `pip install piper-tts`.
- **Real-ESRGAN** (تكبير الصور): نزّل النسخة الجاهزة `realesrgan-ncnn-vulkan` من [صفحة الإصدارات](https://github.com/xinntao/Real-ESRGAN/releases) — ملف مضغوط، تفكّه وتستخدمه على طول.
- **ComfyUI** (توليد صور): محتاج كارت شاشة. [github.com/Comfy-Org/ComfyUI](https://github.com/Comfy-Org/ComfyUI).

## 5) اتأكد إن كل حاجة شغالة

```bash
bash templates/check-tools.sh
```

هيطلع لك جدول: ✓ يعني متثبت وشغال، ✗ يعني ناقص (ومعاه أمر التثبيت).

## لو حصلت مشكلة

شوف [`04-troubleshooting.md`](04-troubleshooting.md). أشهر مشكلة: `ffmpeg: command not found` — يعني FFmpeg متثبتش أو مش في PATH، وساعتها سجّل خروج ودخول تاني في الجهاز.
