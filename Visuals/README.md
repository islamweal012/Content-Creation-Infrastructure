# Visuals — الصور والخلفيات

## الأدوات

| الأداة | بتعمل إيه | الرخصة |
|---|---|---|
| **rembg** | يشيل خلفية أي صورة ويخليها شفافة | MIT |
| **Real-ESRGAN** | يكبّر الصورة ويحسّن تفاصيلها | BSD-3 |
| **Pillow + arabic-reshaper** | يعمل كروت نص عربي (آية، عنوان، خاتمة) | MIT / MIT |
| **ComfyUI** | توليد صور بالذكاء الاصطناعي على جهازك (اختياري) | GPL-3.0 |

## الملفات

| الملف | بيعمل إيه |
|---|---|
| `remove_bg.sh` | يشيل الخلفية (صورة واحدة أو مجلد) |
| `upscale.sh` | يكبّر الصورة 4 أضعاف |
| `make_card.py` | يعمل كارت نص عربي بخلفية شفافة |

## الاستخدام

```bash
# شيل الخلفية
bash Visuals/remove_bg.sh logo.png out/logo_cut.png

# كبّر
bash Visuals/upscale.sh out/logo_cut.png out/logo_big.png

# كارت نص عربي
python Visuals/make_card.py --text "وَمَن يَتَّقِ اللَّهَ يَجْعَل لَّهُ مَخْرَجًا" --out out/ayah.png
python Visuals/make_card.py --text "تابع للمزيد" --font fonts/Cairo-Bold.ttf --size 72 --color "#FFFFFF"
```

## تحذير من المكتبة (اقراه قبل ما تستخدم الكارت)
مكتبة القناة **بتمنع** رندر النص المشكول (حديث أو قول) بمكتبة نص أو محرك خط محلي، وبتمنع ASS لكارت الحديث. الطريقة المعتمدة: النص في صفحة متصفح بتكبير ٥x، سكرين شوت، وقص الحروف وتركيبها.
يعني `make_card.py` **للعناوين والـCTA البسيط بدون تشكيل بس** — مش لكروت الحديث.
(`Library/checklist.md` — النص ١٠، الفيديو ٢٠)

## مهم عن العربي
- الكارت النصي محتاج مكتبتين: `arabic-reshaper` و `python-bidi` (موجودين في `templates/requirements.txt`). من غيرهم الحروف هتطلع مقطّعة.
- محتاج **فونت عربي** (`.ttf`). حمّل Cairo أو Tajawal أو Amiri من [Google Fonts](https://fonts.google.com) وحطهم في `Visuals/fonts/`.
- **متحرقش الترجمة بكارت صورة.** الترجمة بتتحرق بـ FFmpeg/libass (شوف `Video_Automation/burn_subs.sh`) لأنه بيفهم العربي صح.
