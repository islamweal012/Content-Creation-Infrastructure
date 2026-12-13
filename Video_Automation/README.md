# Video_Automation — المونتاج

## الأدوات

| الأداة | بتعمل إيه | الرخصة |
|---|---|---|
| **FFmpeg** | تجميع، قص، ضغط، حرق ترجمة، تحويل 9:16 | LGPL/GPL |
| **MoviePy** | تجميع الفيديو بكود بايثون (صور + صوت + لوجو) | MIT |
| **auto-editor** | يقطع فترات السكوت أوتوماتيك | Unlicense |

## الملفات

| الملف | بيعمل إيه |
|---|---|
| `render_episode.py` | يبني فيديو كامل من ملف `episode.json` |
| `burn_subs.sh` | يحرق الترجمة على الفيديو (عربي صح) |
| `cut_silence.sh` | يشيل السكوت |
| `make_vertical.sh` | يحوّل أي فيديو لـ 1080×1920 |

## الاستخدام

```bash
# 1) الفيديو من الإعداد
python Video_Automation/render_episode.py --config templates/episode.example.json

# 2) حرق الترجمة
bash Video_Automation/burn_subs.sh out/rough.mp4 out/captions.srt out/final.mp4
bash Video_Automation/burn_subs.sh out/rough.mp4 out/captions.srt out/final.mp4 Video_Automation/fonts

# 3) قطع السكوت
bash Video_Automation/cut_silence.sh out/final.mp4 out/final_cut.mp4

# 4) تحويل لأي فيديو لـ 9:16
bash Video_Automation/make_vertical.sh in.mp4 out/vertical.mp4
```

## ملاحظات مهمة
- **الترجمة اللي بتتحرق هي كلام الراوي بالعامية بلا تشكيل.** كارت الحديث/القول **ممنوع** يتعمل بـ ASS (قاعدة المكتبة: النص ١٠، الفيديو ٢٠) — بيتعمل سكرين شوت من المتصفح وتركيب.
- **الترجمة العربية بتتحرق بـ FFmpeg مش بـ MoviePy.** libass اللي جوه FFmpeg بيفهم تشكيل الحروف العربية واتجاهها من اليمين للشمال.
- **حط فونت عربي في `Video_Automation/fonts/`** (Cairo أو Amjad أو أي فونت عربي `.ttf`).
- **MoviePy v2**: الاستيراد بقى `from moviepy import *` — `moviepy.editor` اتشال.
- **النص على الفيديو مش في MoviePy**: بنجهّز كروت النص بـ `Visuals/make_card.py` كصور، وبعدها MoviePy بيركّبها. كده مش محتاجين ImageMagick.
