# Audio — الصوت

## الأدوات

| الأداة | بتعمل إيه | التكلفة |
|---|---|---|
| **edge-tts** | نص ← صوت عربي طبيعي (أصوات مايكروسوفت) | مجاني، بدون مفتاح |
| **Piper** | نص ← صوت أوفلاين على جهازك | مجاني، مفتوح المصدر (GPL-3.0) |
| **faster-whisper** | صوت ← نص + ترجمة SRT | مجاني، مفتوح المصدر (MIT) |
| **FFmpeg** | تسوية مستوى الصوت، تحويل الصيغ | مجاني |

## الأصوات المصرية في edge-tts
- `ar-EG-ShakirNeural` — راجل
- `ar-EG-SalmaNeural` — ست
- فيه كمان أصوات سعودية وخليجية وشامية: `ar-SA-HamedNeural` · `ar-SA-ZariyahNeural` · `ar-AE-HamdanNeural` · `ar-SY-LaithNeural`
- عايز تشوف القائمة كلها؟ `edge-tts --list-voices | grep ar-`

> edge-tts بيستخدم خدمة مايكروسوفت المجانية، فمحتاج إنترنت. لو النت قطع، استخدم Piper.

## الملفات

| الملف | بيعمل إيه |
|---|---|
| `tts_edge.py` | يحوّل ملف نص لملف صوت |
| `transcribe.py` | يفرّغ الصوت ويكتب ترجمة SRT |
| `normalize_audio.sh` | يظبط مستوى الصوت لمستوى النشر |

## الاستخدام

```bash
# صوت
python Audio/tts_edge.py --text-file out/script.md --voice ar-EG-ShakirNeural --out out/voice.mp3
python Audio/tts_edge.py --text-file out/script.md --rate -10% --pitch -2Hz

# ترجمة
python Audio/transcribe.py --audio out/voice.mp3 --out out/captions.srt
python Audio/transcribe.py --audio out/voice.mp3 --model small --language ar

# تسوية
bash Audio/normalize_audio.sh out/voice.mp3 out/voice_norm.mp3
```

## نصائح
- **التفريغ الآلي بيغلط في الآيات.** راجع الترجمة يدوياً قبل الحرق.
- **سيب وقفة قصيرة بين الجمل** عشان الترجمة تبان مريحة: حط سطر فاضي بين كل جملتين في السكريبت.
- **مستوى الصوت للنشر:** نستخدم `-16 LUFS` (المعيار في المنصات) وده اللي `normalize_audio.sh` بيعمله.
