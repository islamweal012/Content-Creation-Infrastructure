# الأدوات: الرخصة، آخر تحديث، ونتيجة الفحص

كل الأرقام دي اتقرأت من GitHub API وPyPI يوم **١٣ ديسمبر ٢٠٢٦**. أي أداة مر عليها أكتر من سنة من غير تحديث متعلّم عليها.

| الأداة | المستودع | الرخصة | آخر إصدار | آخر تعديل | الحالة |
|---|---|---|---|---|---|
| FFmpeg | github.com/FFmpeg/FFmpeg | LGPL-2.1+ | (بيتوزّع كإصدارات نظام) | ١٣ ديسمبر ٢٠٢٦ | شغال |
| edge-tts | github.com/rany2/edge-tts | LGPL-3.0 | 7.4.2 — ٣٠ نوفمبر ٢٠٢٦ | ٨ ديسمبر ٢٠٢٦ | شغال |
| faster-whisper | github.com/SYSTRAN/faster-whisper | MIT | v1.2.1 — ٣١ أكتوبر ٢٠٢٥ | ٢٥ نوفمبر ٢٠٢٦ | شغال |
| whisper.cpp | github.com/ggml-org/whisper.cpp | MIT | v1.9.6 — ٢٣ نوفمبر ٢٠٢٦ | ١١ ديسمبر ٢٠٢٦ | شغال |
| MoviePy | github.com/Zulko/moviepy | MIT | v2.2.1 — ٢١ مايو ٢٠٢٥ | ٢٦ أغسطس ٢٠٢٦ | شغال |
| auto-editor | github.com/WyattBlue/auto-editor | Unlicense | 31.12.0 — ٧ ديسمبر ٢٠٢٦ | ١٣ ديسمبر ٢٠٢٦ | شغال |
| rembg | github.com/danielgatis/rembg | MIT | v2.0.92 — ١١ ديسمبر ٢٠٢٦ | ١٣ ديسمبر ٢٠٢٦ | شغال |
| Ollama | github.com/ollama/ollama | MIT | v0.40.22 — ٥ ديسمبر ٢٠٢٦ | ١٣ ديسمبر ٢٠٢٦ | شغال |
| Piper | github.com/OHF-Voice/piper1-gpl | GPL-3.0 | v1.9.1 — ١١ ديسمبر ٢٠٢٦ | ١٣ ديسمبر ٢٠٢٦ | شغال |
| ComfyUI | github.com/Comfy-Org/ComfyUI | GPL-3.0 | v0.48.0 — ٩ ديسمبر ٢٠٢٦ | ١٣ ديسمبر ٢٠٢٦ | شغال |
| Pillow | github.com/python-pillow/Pillow | HPND/MIT-CMU | 13.0.0 — ١٦ أكتوبر ٢٠٢٦ | ١٣ ديسمبر ٢٠٢٦ | شغال |
| arabic-reshaper | github.com/mpcabd/python-arabic-reshaper | MIT | 3.1.0 | — | شغال |
| python-bidi | github.com/MeirKriheli/python-bidi | LGPL-3.0 | v0.6.12 — ٢٠ أكتوبر ٢٠٢٦ | ٢٨ أكتوبر ٢٠٢٦ | شغال |
| libass (جوه FFmpeg) | github.com/libass/libass | ISC | — | — | شغال |
| **Real-ESRGAN** | github.com/xinntao/Real-ESRGAN | BSD-3 | v0.3.0 — ٢٠ سبتمبر ٢٠٢٢ | **٦ أغسطس ٢٠٢٤** | **متوقف** — معلّم عليه، والبديل Upscayl |
| Upscayl (بديل) | github.com/upscayl/upscayl | AGPL-3.0 | — | — | شغال، واجهة رسومية |

## ملاحظات على الرخصة

- **FFmpeg**: LGPL-2.1+ في التوزيع العادي. لو اتبنى مع مكتبات GPL (زي x264) بيبقى GPL. للاستخدام الشخصي مش مؤثر.
- **edge-tts**: LGPL-3.0 (ملف `srt.py` لوحده MIT). الأداة بتستخدم خدمة مايكروسوفت المجانية، فمحتاجة إنترنت.
- **Piper**: GPL-3.0 — لو هتوزّع برنامج بيستخدمه، خد بالك من شروط GPL.
- **Upscayl**: AGPL-3.0.
- **Real-ESRGAN**: BSD-3، بس المشروع نفسه متوقف عن التحديث، فاتحط في قسم «متوقف» ومش أساسي في اللاين.

## حاجة مهمة عن كارت الحديث
المكتبة بتمنع رندر النص المشكول (حديث/قول) بمكتبة نص أو محرك خط محلي، وبتمنع ASS لكارت الحديث. الطريقة المعتمدة: النص على صفحة في المتصفح بتكبير، سكرين شوت، وتركيب على الكارت. عشان كده `Visuals/make_card.py` **مش** بديل عن الطريقة دي — هو للعناوين والـCTA البسيط بدون تشكيل.
