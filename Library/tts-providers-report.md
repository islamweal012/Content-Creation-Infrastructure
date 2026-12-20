---
id: tts-providers-report
type: library
aliases: [تقرير مزودين الصوت, TTS providers, محركات الصوت, voice clone]
---

# تقرير مزودين الصوت والاستنساخ — المسار (ب)

**التاريخ:** ٢٠ ديسمبر ٢٠٢٦ · **المنفّذ:** task agent (بريف اسلام ١٢:٤٥) · **الأرقام من صفحات المزودين نفسها، والروابط مع كل صف.**

الصوت المعتمد حاليًا: **Sadaltager** على Gemini TTS عن طريق أداة المنصة `speak`. كل اللي تحت بدائل أو توسيع، ومفيش حاجة منها متفعلة ولا مدفوعة.

## الجدول

| المزود | جودة العامية المصرية | استنساخ صوت | الباقة المجانية | التكلفة | المطلوب من اسلام |
| --- | --- | --- | --- | --- | --- |
| **Gemini TTS (speak) · Sadaltager** | **معتمد** — اسلام سمعه واعتمده ٢٠ ديسمبر | لأ | أداة المنصة، مفيش فاتورة API | مفيش | مفيش — شغال |
| **Edge Neural · ar-EG-ShakirNeural / ar-EG-SalmaNeural** | نطق مصري أصلي، لكن إحساس «مقروء» مش تمثيلي | لأ | مجاني بدون مفتاح | صفر | مفيش |
| **ElevenLabs · Instant Voice Cloning** | العربية مدعومة (multilingual v2 / v3 / v4)، واللهجة بتيجي من الصوت المختار — **مش متأكد** من جودة العامية المصرية قبل عينة | **أيوه** — من عينة ١٠ ثواني | ١٠ آلاف حرف/شهر (IVC مش على Free) | Starter ٦$/شهر (٣٠ ألف حرف + IVC) · Creator ٢٢$/شهر (١٢١ ألف حرف + PVC) | مفتاح API + عينة صوت بشري ١–٣ دقايق |
| **MiniMax Speech-02 (HD/Turbo)** | **مش متأكد** — قائمة اللغات المنشورة (٣٠+) ما بترجّحش العربية المصرية | أيوه — استنساخ سريع من ١٠ ثواني | مفيش باقة مجانية دائمة معلنة | ٠٫٠٦$/١٠٠٠ حرف (Turbo) · ٠٫١٠$/١٠٠٠ حرف (HD) · استنساخ ١٫٥٠$/صوت | مفتاح + Group ID + عينة |
| **Fish Audio** | **مش متأكد** من العامية المصرية | أيوه — استنساخ من عينة قصيرة | ٨٠٠٠ كردت/شهر (~٧ دقايق) · ٥٠٠ حرف للتوليد الواحد · ٣ خانات صوت | Plus ١٥$/شهر (~٢٠٠ دقيقة) | مفتاح + عينة |
| **Azure Speech (Neural)** | مرجع نطق مصري قوي (نفس أصوات Edge بجودة أعلى وSSML) | لأ في الخطة العادية (Custom Neural Voice = وصول محدود) | F0: ٥٠٠ ألف حرف/شهر Neural | ١٥$/مليون حرف | مفتاح Azure (اختياري) |
| **Habibi-TTS (مفتوح المصدر · MIT)** | نموذج عربي موحّد للهجات، فيه لهجة **EGY** صريحة (مبني على F5-TTS) | أيوه — من عينة قصيرة (zero-shot) | مجاني | تكلفة GPU فقط | عينة + جهاز/GPU |
| **NileTTS-XTTS (مصري)** | مدرَّب على ٣٨ ساعة مصري — **بحثي**، مش إنتاجي | أيوه — zero-shot | مجاني | GPU | عينة + GPU |
| **F5-TTS / XTTS-v2 نسخ مصرية (HuggingFace)** | نسخ مجتمعية مصرية، حالة «بحث وتجربة» صريحة | أيوه | مجاني | GPU | عينة + GPU |

**المصادر:** [elevenlabs.io/pricing](https://elevenlabs.io/pricing) · [ElevenLabs models](https://elevenlabs.io/docs/overview/models) · [fish.audio/pricing](https://fish.audio/pricing) · [Azure Speech pricing](https://azure.microsoft.com/en-us/pricing/details/cognitive-services/speech-services/) · [MiniMax speech-02-hd](https://replicate.com/minimax/speech-02-hd/readme) · [MiniMax pricing](https://pyai.com/blog/minimax-pricing) · [Habibi-TTS](https://github.com/SWivid/Habibi-TTS/) · [NileTTS-XTTS](https://huggingface.co/KickItLikeShika/NileTTS-XTTS) · [F5-TTS EGY](https://huggingface.co/MAdel121/f5-tts-egyptian-arabic)

## اللي اتقاس فعليًا النهاردة (مش تقديرات)

- **`prepare-egyptian.mjs`** على فقرة الاختبار (١٥٠ حرف): ٧ مقاطع نفَس · ١٣٦٠ms وقفات · ٥ كلمات من القاموس · ١ نص منقول محمي · `display_text` ما اتلمسش.
- **`humanize-audio.mjs`** على عينة Edge (١٦٫٠٦ ث خام): خرج ١٤٫٩١ ث بعد تقصير السكتات · **−١٤٫٠٧ LUFS** · **−١٫٥٢ dBTP** · صفر موسيقى.
- **Edge:** `ar-EG-SalmaNeural` اشتغل. `ar-EG-ShakirNeural` (الراجل) الخدمة قفلت الاتصال قبل ما تبعت صوت (`ConnectionClosedBeforeAudio`) — غالبًا حجب IP أو مشكلة خدمة، مش مشكلة في النص. محتاج محاولة تانية من شبكة تانية.
- **Gemini TTS** ما اتولدش من هنا: أداة `speak` للـmain بس، وأمر `tts` في `gemini-api-cli` ممنوع (قرار ٢٩٢). فالسكربت بيكتب ملف الطلب وmain بينفّذه.

## اللي محتاجينه من اسلام عشان أي مزود استنساخ يشتغل

1. **عينة صوت** ١–٣ دقايق، بصوت بشري مصري طبيعي (مش هو صوت اسلام إلا لو هو عايز كده)، تسجيل نضيف بدون موسيقى ولا صدى.
2. **قرار**: هل ندفع لـElevenLabs Starter (٦$/شهر) كنموذج استنساخ جدي، ولا نفضل على Gemini + Edge المجانيين؟
3. **المفاتيح** لو اتقرر: تتكتب في الخزنة وتوصل البيئة كمتغيرات، مش في الريبو.

**ملاحظة أمانة:** جودة العامية المصرية عند ElevenLabs / MiniMax / Fish Audio / المفتوحة المصدر **مش متأكد** منها — مفيش عينة سمعناها. أي رقم جودة من غير عينة هو تخمين، والتقرير ده ما بيدّعيش غير اللي اتقاس أو اللي منشور على صفحة المزود.
