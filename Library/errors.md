{
 "schema_version": "1.0",
 "purpose": "دفتر أخطاء إلزامي — بوابة الرندر تقرأه وتوقف أي تعديل مخالف",
 "generated_from": "qa/failure_ledger.json",
 "rows": [
  {
   "rule_id": "ERR-C-01",
   "group": "المحتوى والشرع",
   "title": "مفيش تجسيد لله",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «مفيش تجسيد لله» (ERR-C-01) ضد بنود المحتوى والشرع"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#C/1",
   "date": "27 نوفمبر",
   "example": "الرجوع لله · لا مش هينفع تظهر ايد ربنا",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-C-02",
   "group": "المحتوى والشرع",
   "title": "مفيش إيحاء إن ربنا بعيد",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «مفيش إيحاء إن ربنا بعيد» (ERR-C-02) ضد بنود المحتوى والشرع"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#C/2",
   "date": "28 نوفمبر",
   "example": "ربنا بيدعنك · ربنا مبيبقاش بيبعد عن حد، احنا اللي بعاد عنه",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-C-03",
   "group": "المحتوى والشرع",
   "title": "مفيش إيحاء إن ربنا نسي الذنب",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «مفيش إيحاء إن ربنا نسي الذنب» (ERR-C-03) ضد بنود المحتوى والشرع"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#C/3",
   "date": "30 نوفمبر",
   "example": "الذنب اللي بتفتكره بالليل... ربنا نسيه من زمان · غلط غلط غلط",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-C-04",
   "group": "المحتوى والشرع",
   "title": "الأثر يتقال أثر مش حديث",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «الأثر يتقال أثر مش حديث» (ERR-C-04) ضد بنود المحتوى والشرع"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#C/4",
   "date": "30 نوفمبر",
   "example": "لو يعلم المدبرون عني",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-C-05",
   "group": "المحتوى والشرع",
   "title": "مفيش موسيقى ولا آلات",
   "pattern": {
    "kind": "audio_scan",
    "target": "final_mix",
    "require": "instruments_detected == false"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#C/5",
   "date": "27 نوفمبر، 2 و3 ديسمبر",
   "example": "الموسيقي مش عاوزها · موسيقي صريحه وده ممنوع",
   "check": "qa/audio_scan.mjs --file <final_mix> --expect no_instruments",
   "family": "no_instruments",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-C-06",
   "group": "المحتوى والشرع",
   "title": "الآيات تتقسم على القصة",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «الآيات تتقسم على القصة» (ERR-C-06) ضد بنود المحتوى والشرع"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#C/8",
   "date": "1 ديسمبر",
   "example": "الآيات طويلة... قسم الآيات بناء على الفيديو · الشيخ يبدأ بجزء بسيط وتخش بالآيات",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-C-07",
   "group": "المحتوى والشرع",
   "title": "متكتبش اسم شيخ مش متوثق",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «متكتبش اسم شيخ مش متوثق» (ERR-C-07) ضد بنود المحتوى والشرع"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#C/9",
   "date": "4 ديسمبر",
   "example": "الشيخ هيثم الدخين · الأحوط إنك متكتبش اسمه عشان متتحملش نسبة صوت غير متأكد منها",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-C-08",
   "group": "المحتوى والشرع",
   "title": "مفيش فتوى في الردود",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «مفيش فتوى في الردود» (ERR-C-08) ضد بنود المحتوى والشرع"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#C/10",
   "date": "27 نوفمبر",
   "example": "مفيش فتوى في الردود — قاعدة من أول يوم: الردود على التعليقات بدون أحكام شرعية، وأي سؤال شرعي يتبعتلك قبل الرد. (٢٧ نوفمبر)",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-C-09",
   "group": "المحتوى والشرع",
   "title": "الوجوه بزي شرعي كامل",
   "pattern": {
    "kind": "manual",
    "gate_step": "المحتوى والشرع ٩ + قرار ١٤٢"
   },
   "severity": "VOID",
   "source": "Library/errors.md#C/11",
   "date": "30 نوفمبر، 1 ديسمبر",
   "example": "ولو في وجوه ماشي بس في التزام بالزي الشرعي بالكامل · تكون بحجاب ما تكونش بشعرها",
   "check": "human frame review",
   "family": "void_or_archived",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-C-10",
   "group": "المحتوى والشرع",
   "title": "البشر مسموحين بملامحهم — الممنوع بس: لبس مخالف شرعي · تبرّج لافت · رقص/إغراء · كلوز-أب على وش ست · الست محور اللقطة · علامات على الرجالة (حلق/أسورة/إكسسوار) · تجسيد الأنبياء والصحابة والله",
   "pattern": {
    "kind": "manual",
    "gate_step": "المحتوى والشرع ٩ + قرار ١٤٢"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#C/13",
   "date": "9 ديسمبر",
   "example": "وش ست أو راجل عادي واضح الملامح = مسموح، مش مخالفة (قرار ٩٩ · ١١٤ · ١٤٢ · ١٥٦ ملغي · ٢٦٥). الرفض على اللبس العاري أو الضيق الفاضح، التبرّج، الرقص، الكلوز-أب على وش ست، أو الست تكون محور اللقطة، أو علامات زي حلق ودان/أسورة على الرجالة.",
   "check": "human frame review — راجع اللبس والحركة والعلامات ومحور اللقطة، مش وجود الوش نفسه",
   "family": "no_faces",
   "decision_ref": "قرار 114 + 142 + 265",
   "merged_with": "ERR-C-09",
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-C-11",
   "group": "المحتوى والشرع",
   "title": "فكرة واحدة لكل فيديو",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «فكرة واحدة لكل فيديو» (ERR-C-11) ضد بنود المحتوى والشرع"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#C/14",
   "date": "9 ديسمبر",
   "example": "فكرة واحدة للفيديو، مش ستة",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": "قرار 9",
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-T-01",
   "group": "النص والكابشن",
   "title": "كابشن وهاشتاج مع كل فيديو",
   "pattern": {
    "kind": "manifest_required",
    "target": "delivery",
    "require": "caption non-empty AND hashtags >= 3 for every platform"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#T/1",
   "date": "26، 29، 30 نوفمبر",
   "example": "الكابشن والهشتاج فين · الهشتاج والكابشن فين",
   "check": "qa/delivery_manifest.mjs --require caption,hashtags --min-hashtags 3",
   "family": "caption_specific",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-T-02",
   "group": "النص والكابشن",
   "title": "النص المكتوب يطابق المنطوق",
   "pattern": {
    "kind": "transcript_diff",
    "target": "audio_transcript vs script",
    "require": "diff == 0 words"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#T/2",
   "date": "1 و3 ديسمبر",
   "example": "٠:٣٥ اختلاف الكلام المكتوب عن المنطوق · حادثة ١٩ ديسمبر ٢٠٢٦: «أي رب» مكتوبة بدل «أي ربي» — النص على الشاشة لازم يطابق المنطوق بالحرف، والفحص الآلي بيقارن النص بالتفريغ.",
   "check": "qa/transcript_diff.mjs --script <script> --transcript <asr.json>",
   "family": "transcript_vs_script",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-T-03",
   "group": "النص والكابشن",
   "title": "تشكيل وترتيب الحديث",
   "pattern": {
    "kind": "text_diff",
    "target": "hadith_text vs source_text",
    "require": "identical after tashkeel normalization (same riwaya)"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#T/3",
   "date": "4 ديسمبر",
   "example": "وابتكر وبكّر · ولم يَلغُ",
   "check": "qa/text_diff.mjs --a <screen_text> --b <source_text> --normalize tashkeel",
   "family": "caption_specific",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-T-04",
   "group": "النص والكابشن",
   "title": "الكابشن مش معكوس",
   "pattern": {
    "kind": "ordering",
    "target": "caption_blocks",
    "require": "block start times strictly increasing and follow script order"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#T/4",
   "date": "30 نوفمبر",
   "example": "الكابشنين معكوسين ورقم حديث مسلم فيه غلطة مطبعية",
   "check": "qa/caption_order.mjs --captions <captions.json>",
   "family": "caption_specific",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-T-05",
   "group": "النص والكابشن",
   "title": "إملاء ونطق المنقول",
   "pattern": {
    "kind": "spellcheck",
    "target": "script+caption+screen_text",
    "require": "no unknown tokens vs glossary"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#T/7",
   "date": "26 و28 نوفمبر",
   "example": "تفتكرنا · تفكرنا",
   "check": "qa/spell.mjs --glossary Library/language.md",
   "family": "spelling",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-T-06",
   "group": "النص والكابشن",
   "title": "مفيش نص ثابت على خلفية فاضية",
   "pattern": {
    "kind": "manual",
    "gate_step": "المحتوى والشرع ٩ + قرار ١٤٢"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#T/8",
   "date": "1 و2 ديسمبر",
   "example": "رب أعني · ابيض واسود ايه؟",
   "check": "human frame review",
   "family": "no_faces",
   "decision_ref": null,
   "merged_with": "ERR-C-09",
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-T-07",
   "group": "النص والكابشن",
   "title": "كابشن لكل فيديو لوحده",
   "pattern": {
    "kind": "uniqueness",
    "target": "caption per video",
    "require": "no caption hash reused across videos"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#T/9",
   "date": "2 ديسمبر",
   "example": "أنا عاوز كل كابشن لوحده",
   "check": "qa/unique.mjs --field caption --scope all-videos",
   "family": "caption_specific",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-T-08",
   "group": "النص والكابشن",
   "title": "كابشن وهاشتاج يخدم الريتش",
   "pattern": {
    "kind": "manual",
    "gate_step": "قراءة الكابشن كامل قبل النشر: أول ١٢٥ حرف بتحمل موضوع الفيديو + ٣ هاشتاجات على الأقل — حكم بشري مكتوب"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#T/10",
   "date": "3 ديسمبر",
   "example": "اعمله كابشن وهشتاج محترم... حاجة عليا تجيب ريتش",
   "check": "human read of the caption before scheduling",
   "family": "caption_specific",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-T-09",
   "group": "النص والكابشن",
   "title": "صيغة موحدة للنص على الشاشة",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «صيغة موحدة للنص على الشاشة» (ERR-T-09) ضد بنود النص والكابشن"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#T/11",
   "date": "4 ديسمبر",
   "example": "صيغة موحدة للنص على الشاشة — نص الصلاة على النبي ظهر بصيغتين مختلفتين في نفس اللقطة (سطر كبير وسطر صغير). (٤ ديسمبر)",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-T-10",
   "group": "النص والكابشن",
   "title": "مفيش نص أو لوجو مصدر",
   "pattern": {
    "kind": "regex",
    "target": "screen_text",
    "regex": "رواه (البخاري|مسلم)",
    "require": "match required in screen_text: رواه (البخاري|مسلم)"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#T/12",
   "date": "30 نوفمبر، 1 ديسمبر",
   "example": "شيل اللينك... أو شيل اللوجو اللي ظاهر · أقطع الفيديو من ناحية اللوجو",
   "check": "qa/regex_check.mjs --target screen_text --regex \"رواه (البخاري|مسلم)\"",
   "family": "source_citation",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-T-11",
   "group": "النص والكابشن",
   "title": "التشكيل يترندر بطريقة المتصفح",
   "pattern": {
    "kind": "spellcheck",
    "target": "script+caption+screen_text",
    "require": "no unknown tokens vs glossary"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#T/13",
   "date": "11 ديسمبر 2026، اتلقط في المراجعة — `docs/production-guide-v2.md`",
   "example": "التشكيل يترندر بطريقة المتصفح — التشكيل بأي مكتبة نص أو محرك خط محلي فكّ الحراكات عن الحروف وخلّاها طافية على سطر لوحدها، وده بيحصل مع كل الخطوط وكل المحركات. الطريقة المعتمدة: النص على صفحة حقيقية في المتصفح بتكبير ٥x،",
   "check": "qa/spell.mjs --glossary Library/language.md",
   "family": "spelling",
   "decision_ref": null,
   "merged_with": "ERR-T-05",
   "status": "active"
  },
  {
   "rule_id": "ERR-T-12",
   "group": "النص والكابشن",
   "title": "حديث من غير مصدر مكتوب",
   "pattern": {
    "kind": "gate_item",
    "gate": "النص ١٦"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#T/14",
   "date": "16 ديسمبر 2026، 2:54 ص — ملاحظات اسلام على فيديو «النظرة»",
   "example": "رواه البخاري · رواه مسلم",
   "check": "run the named gate item check",
   "family": "gate_item",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-T-13",
   "group": "النص والكابشن",
   "title": "نص حديث من غير «» ومن غير تشكيل",
   "pattern": {
    "kind": "gate_item",
    "gate": "النص ١٦ + النص ٢٠"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#T/15",
   "date": "16 ديسمبر 2026، 2:54 ص",
   "example": "نص حديث من غير «» ومن غير تشكيل — الحل: النص بين «» وبالتشكيل الكامل، والمصدر تحته. (١٦ ديسمبر ٢٠٢٦، ٢:٥٤ ص) → بند الفحص: النص ١٦ + النص ٢٠.",
   "check": "run the named gate item check",
   "family": "gate_item",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-T-14",
   "group": "النص والكابشن",
   "title": "شرحنا مدموج مع نص الحديث",
   "pattern": {
    "kind": "gate_item",
    "gate": "النص ١٦"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#T/16",
   "date": "16 ديسمبر 2026، 2:54 ص",
   "example": "شرحنا مدموج مع نص الحديث — الشرح كان لازق في نص الحديث فمش باين إيه كلام النبي ﷺ وإيه كلامنا. الحل: فصل بصري — لون أو خط مختلف، أو الشرح برة الكارت. (١٦ ديسمبر ٢٠٢٦، ٢:٥٤ ص) → بند الفحص: النص ١٦.",
   "check": "run the named gate item check",
   "family": "gate_item",
   "decision_ref": null,
   "merged_with": "ERR-T-12",
   "status": "active"
  },
  {
   "rule_id": "ERR-T-15",
   "group": "النص والكابشن",
   "title": "كابشن صغير أو نازل تحت زراير المنصات",
   "pattern": {
    "kind": "gate_item",
    "gate": "النص ٢٨ + الفيديو ٢٩"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#T/17",
   "date": "16 ديسمبر 2026، 2:54 ص",
   "example": "كابشن صغير أو نازل تحت زراير المنصات — الحل: خط أكبر يتقري على الموبايل، والكابشن جوّه المنطقة الآمنة فوق زراير المنصات. (١٦ ديسمبر ٢٠٢٦، ٢:٥٤ ص) → بند الفحص: النص ٢٨ + الفيديو ٢٩.",
   "check": "run the named gate item check",
   "family": "gate_item",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-T-16",
   "group": "النص والكابشن",
   "title": "كابشن بلوكات ثابتة ٥–٨ ثواني",
   "pattern": {
    "kind": "gate_item",
    "gate": "النص ٢٨"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#T/18",
   "date": "16 ديسمبر 2026، 2:54 ص",
   "example": "كابشن بلوكات ثابتة ٥–٨ ثواني — الحل: الكابشن بيتغيّر سطر بسطر متزامن مع الكلام، مش بلوك ثابت. (١٦ ديسمبر ٢٠٢٦، ٢:٥٤ ص) → بند الفحص: النص ٢٨.",
   "check": "run the named gate item check",
   "family": "gate_item",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-T-17",
   "group": "النص والكابشن",
   "title": "جملتين في كابشن واحد",
   "pattern": {
    "kind": "gate_item",
    "gate": "النص ٢٩ (بند جديد)"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#T/19",
   "date": "16 ديسمبر 2026، 2:54 ص",
   "example": "جملتين في كابشن واحد — الحل: كل جملة في كابشن مستقل. (١٦ ديسمبر ٢٠٢٦، ٢:٥٤ ص) → بند الفحص: النص ٢٩ (بند جديد).",
   "check": "run the named gate item check",
   "family": "gate_item",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-T-18",
   "group": "النص والكابشن",
   "title": "إملاء غير موحّد («بايدك» بدل «بإيدك»)",
   "pattern": {
    "kind": "gate_item",
    "gate": "النص ٣٠ (بند جديد)"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#T/20",
   "date": "16 ديسمبر 2026، 2:54 ص",
   "example": "إملاء غير موحّد («بايدك» بدل «بإيدك») — الحل: توحيد الهمزة في كل النص، والكلمة تتكتب بنفس الشكل في الكابشن والكارت واللي على الشاشة. (١٦ ديسمبر ٢٠٢٦، ٢:٥٤ ص) → بند الفحص: النص ٣٠ (بند جديد).",
   "check": "run the named gate item check",
   "family": "gate_item",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-T-19",
   "group": "النص والكابشن",
   "title": "كابشن تحت المنطقة الآمنة — «الصحبة»",
   "pattern": {
    "kind": "bbox",
    "target": "caption_bbox",
    "require": "bottom <= 1632"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#T/20",
   "date": "اتكشف 18 ديسمبر 2026",
   "example": "كابشن تحت المنطقة الآمنة — «الصحبة» (اتكشف ١٨ ديسمبر ٢٠٢٦): الكابشن عند ١٦٣٥–١٨٠٠ في ١٦٣٢، يعني جوه شريط واجهة يوتيوب شورتس وتيك توك. الخلوة سليمة (النص ١٥٩٤، الصندوق ١٦١٩ — الظل بس اللي بينزل)، وشعبان ورأس السنة سليمين.",
   "check": "qa/safe_area.mjs --file <render.json> --max-bottom 1632",
   "family": "safe_area",
   "decision_ref": "قرار 205",
   "status": "active"
  },
  {
   "rule_id": "ERR-T-20",
   "group": "النص والكابشن",
   "title": "كارت دعاء الكرب — الكارت سليم، والكابشن محتاج فحص",
   "pattern": {
    "kind": "manual",
    "gate_step": "قراءة الكارت والكابشن بالحجم الكامل قبل تسجيل أي خطأ (قرار ١٩٣) — ممنوع التسجيل من نقل"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#T/21",
   "date": "اتصحح 18 ديسمبر 2026، 7:26 م",
   "example": "…رَبُّ السَّمَاوَاتِ **وَرَبُّ** الْأَرْضِ **وَرَبُّ** الْعَرْشِ الْكَرِيمِ · وَرَبُّ",
   "check": "human read at full size",
   "family": "caption_specific",
   "decision_ref": "قرار 193",
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-01",
   "group": "الفيديو والرندرة",
   "title": "مفيش لقطة متكررة ولا مقطع بيرجع يبدأ",
   "pattern": {
    "kind": "phash_dedup",
    "target": "shots",
    "require": "hamming<=6 within last 5 episodes -> reject"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/1",
   "date": "4 ديسمبر",
   "example": "فيه رندرة وفيه مقاطع بترجع تاني... راجعنا بنفس المشاهد بتاعة الأول خالص",
   "check": "qa/phash.mjs --shots <dir> --window 5 --max-hamming 6",
   "family": "duplicate_shot",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-02",
   "group": "الفيديو والرندرة",
   "title": "شكل الشخصية ثابت",
   "pattern": {
    "kind": "manual",
    "gate_step": "المحتوى والشرع ٩ + قرار ١٤٢"
   },
   "severity": "VOID",
   "source": "Library/errors.md#V/2",
   "date": "4 ديسمبر",
   "example": "شكل الغلام بيتغير وشكل الراهب بيتغير وشكل الساحر... انت دخلت الفيديوهات كلها في بعض · شخصية واحدة مستمرة",
   "check": "human frame review",
   "family": "void_or_archived",
   "decision_ref": null,
   "merged_with": "ERR-C-09",
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-03",
   "group": "الفيديو والرندرة",
   "title": "خد أحسن حاجة من كل مصدر",
   "pattern": {
    "kind": "regex",
    "target": "screen_text",
    "regex": "رواه (البخاري|مسلم)",
    "require": "match required in screen_text: رواه (البخاري|مسلم)"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/3",
   "date": "4 ديسمبر",
   "example": "شخصية الملك متجسدة أحسن تجسيد هاخدها... أنا باخد من كل حاجة أنضف ما فيها وأعلى ما فيها وبجمعهم كلهم في فيديو واحد",
   "check": "qa/regex_check.mjs --target screen_text --regex \"رواه (البخاري|مسلم)\"",
   "family": "source_citation",
   "decision_ref": null,
   "merged_with": "ERR-T-10",
   "status": "active"
  },
  {
   "rule_id": "ERR-V-04",
   "group": "الفيديو والرندرة",
   "title": "مفيش تقطيع ولا شاشة سودة",
   "pattern": {
    "kind": "ffprobe",
    "target": "final_mix",
    "require": "no black frame >= 0.1s, no gap"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/4",
   "date": "3 و4 ديسمبر",
   "example": "الفيديو مقطع والشاشة بتقلب سودة · الفيديو بيقطع · حادثة ١٩ ديسمبر ٢٠٢٦: ثانية ٠٠:١٤–٠٠:١٦ بمتوسط لمعان ٦٫٥٩ (اسلام رفضها) — الفحص بقى متوسط اللمعان لكل ثانية، وأي ثانية mean < ٢٠ (ما عدا الـfade الأخير) = FAIL مع التوقيت والرقم.",
   "check": "ffmpeg -vf blackdetect=d=0.1",
   "family": "black_frames",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-05",
   "group": "الفيديو والرندرة",
   "title": "جودة عالية مش مبكسلة",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «جودة عالية مش مبكسلة» (ERR-V-05) ضد بنود الفيديو والرندرة"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/5",
   "date": "1 و2 ديسمبر",
   "example": "الفيديو مبكسل كله... صحح اللي انت عملته",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-06",
   "group": "الفيديو والرندرة",
   "title": "الشخصيات تتحرك مش صور",
   "pattern": {
    "kind": "manual",
    "gate_step": "المحتوى والشرع ٩ + قرار ١٤٢"
   },
   "severity": "VOID",
   "source": "Library/errors.md#V/6",
   "date": "4 ديسمبر",
   "example": "ليه مخلتش الشخصيات بتتكلم أو بتتحرك؟ انت عبارة عن صور وكلام بس · متعملش صور متحركة",
   "check": "human frame review",
   "family": "void_or_archived",
   "decision_ref": null,
   "merged_with": "ERR-C-09",
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-07",
   "group": "الفيديو والرندرة",
   "title": "كادر عمودي نضيف",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «كادر عمودي نضيف» (ERR-V-07) ضد بنود الفيديو والرندرة"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/7",
   "date": "29 نوفمبر",
   "example": "كادر عمودي نضيف — كليب جاهز بترجمة محروقة وكادر أفقي دخل في شورت واتطلب قصه. (٢٩ نوفمبر)",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-08",
   "group": "الفيديو والرندرة",
   "title": "جغرافيا المكان صح",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «جغرافيا المكان صح» (ERR-V-08) ضد بنود الفيديو والرندرة"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/8",
   "date": "3 ديسمبر",
   "example": "جغرافيا المكان صح — لقطة سطح أفقها أفق الرياض في مشهد مصري. (٣ ديسمبر)",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-09",
   "group": "الفيديو والرندرة",
   "title": "الراوي يفتح ويقفل",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «الراوي يفتح ويقفل» (ERR-V-09) ضد بنود الفيديو والرندرة"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/9",
   "date": "1 و2 ديسمبر",
   "example": "ليه الراوي مش بادئ في أول الفيديو زي ما إحنا بنعمل؟ أنت بتنسى ليه؟ · فين الشغل بتاعنا الراوي في البداية والنهاية",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-10",
   "group": "الفيديو والرندرة",
   "title": "هوك في أول ثانيتين",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «هوك في أول ثانيتين» (ERR-V-10) ضد بنود الفيديو والرندرة"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/10",
   "date": "29 نوفمبر",
   "example": "هوك في أول ثانيتين — نظام الحلقة المغلقة اللي اعتمدته: كلمة بحث وهوك من ٠٠:٠٠، لقطة جديدة كل ٤–٥ ثواني، ومفيش شاشة فاضية. (٢٩ نوفمبر)",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-11",
   "group": "الفيديو والرندرة",
   "title": "الصور تدل على الكلام بالحرف",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «الصور تدل على الكلام بالحرف» (ERR-V-11) ضد بنود الفيديو والرندرة"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/11",
   "date": "30 نوفمبر",
   "example": "مش عايز مناظر طبيعية بس... أم يبقى في أم، أب يبقى أب، فلوس يبقى فلوس كتير",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-12",
   "group": "الفيديو والرندرة",
   "title": "اللوجو مش في طريق الشخصية",
   "pattern": {
    "kind": "manual",
    "gate_step": "المحتوى والشرع ٩ + قرار ١٤٢"
   },
   "severity": "VOID",
   "source": "Library/errors.md#V/12",
   "date": "4 ديسمبر",
   "example": "شخصية واحدة مستمرة",
   "check": "human frame review",
   "family": "void_or_archived",
   "decision_ref": null,
   "merged_with": "ERR-C-09",
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-13",
   "group": "الفيديو والرندرة",
   "title": "اللقطة لا تطابق سطر الراوي",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «اللقطة لا تطابق سطر الراوي» (ERR-V-13) ضد بنود الفيديو والرندرة"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/13",
   "date": "4 ديسمبر",
   "example": "اللقطة لا تطابق سطر الراوي — قلت إن ده بيتكرر كتير: اللقطة بتظهر والراوي بيقول حاجة تانية (سطر الفيل من غير فيل، سطر الطيور من غير طيور، الولادة، الأصنام). القاعدة: اللقطة تتحط بس لو محتواها بيطابق الكلام بالعين. (٤ ديسم",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-14",
   "group": "الفيديو والرندرة",
   "title": "كل لقطة تنتمي للقصة",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «كل لقطة تنتمي للقصة» (ERR-V-14) ضد بنود الفيديو والرندرة"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/14",
   "date": "4 ديسمبر",
   "example": "كل لقطة تنتمي للقصة — في فيديو الأخدود دخلت لقطات من قصة تانية (أبرهة والفيل والطير الأبابيل) بالغلط. (٤ ديسمبر)",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-15",
   "group": "الفيديو والرندرة",
   "title": "استمرارية الشخصية والتسلسل الزمني",
   "pattern": {
    "kind": "manual",
    "gate_step": "المحتوى والشرع ٩ + قرار ١٤٢"
   },
   "severity": "VOID",
   "source": "Library/errors.md#V/15",
   "date": "4 ديسمبر",
   "example": "شخصية واحدة مستمرة",
   "check": "human frame review",
   "family": "void_or_archived",
   "decision_ref": null,
   "merged_with": "ERR-C-09",
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-16",
   "group": "الفيديو والرندرة",
   "title": "اهتزاز الصورة",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «اهتزاز الصورة» (ERR-V-16) ضد بنود الفيديو والرندرة"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/16",
   "date": "4 ديسمبر",
   "example": "اهتزاز الصورة — ظهر اهتزاز في الصورة. الفحص الجديد: رندر بضعف الدقة وتصغير، ومراجعة اللقطات. (٤ ديسمبر)",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-17",
   "group": "الفيديو والرندرة",
   "title": "خلفيات المصدر أقل من جودة التسليم",
   "pattern": {
    "kind": "regex",
    "target": "screen_text",
    "regex": "رواه (البخاري|مسلم)",
    "require": "match required in screen_text: رواه (البخاري|مسلم)"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/17",
   "date": "4 ديسمبر",
   "example": "خلفيات المصدر أقل من جودة التسليم — خلفية مصدر أقل من دقة التسليم بتبان مبكسلة. المطلوب: الخلفيات بجودة التسليم على الأقل. (٤ ديسمبر)",
   "check": "qa/regex_check.mjs --target screen_text --regex \"رواه (البخاري|مسلم)\"",
   "family": "source_citation",
   "decision_ref": null,
   "merged_with": "ERR-T-10",
   "status": "active"
  },
  {
   "rule_id": "ERR-V-18",
   "group": "الفيديو والرندرة",
   "title": "مدة وإيقاع الشورت",
   "pattern": {
    "kind": "audio_scan",
    "target": "final_mix",
    "require": "instruments_detected == false"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/18",
   "date": "4 ديسمبر",
   "example": "المدة الطويلة على إيقاع الشورتس السريع",
   "check": "qa/audio_scan.mjs --file <final_mix> --expect no_instruments",
   "family": "no_instruments",
   "decision_ref": null,
   "merged_with": "ERR-C-05",
   "status": "active"
  },
  {
   "rule_id": "ERR-V-19",
   "group": "الفيديو والرندرة",
   "title": "سؤال سهل في النهاية",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «سؤال سهل في النهاية» (ERR-V-19) ضد بنود الفيديو والرندرة"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/19",
   "date": "27 نوفمبر",
   "example": "ضيف سؤال سهل في نهاية كل فيديو",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-20",
   "group": "الفيديو والرندرة",
   "title": "كابشن قديم اتعاد استخدامه من رندر سابق",
   "pattern": {
    "kind": "artifact_freshness",
    "target": "all_media",
    "require": "every asset hash/mtime generated inside this build"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/20",
   "date": "11 ديسمبر 2026، 7:52 م",
   "example": "إزاي البيت يبني الثقة",
   "check": "qa/artifact_freshness.mjs --build <build_id>",
   "family": "caption_specific",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-21",
   "group": "الفيديو والرندرة",
   "title": "لقطة بإضاءة صناعية أو زرقاء",
   "pattern": {
    "kind": "gate_item",
    "gate": "الفيديو ٢٧ (٢)"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/21",
   "date": "16 ديسمبر 2026، 2:54 ص",
   "example": "لقطة بإضاءة صناعية أو زرقاء — الحل: إضاءة طبيعية، وأي لقطة فيها نيون أو أضواء ملوّنة تتشال. (١٦ ديسمبر ٢٠٢٦، ٢:٥٤ ص) → بند الفحص: الفيديو ٢٧ (٢).",
   "check": "run the named gate item check",
   "family": "gate_item",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-22",
   "group": "الفيديو والرندرة",
   "title": "لقطة أبيض وأسود في فيديو ملوّن",
   "pattern": {
    "kind": "gate_item",
    "gate": "الفيديو ٢١ + الهوية ١٢"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/22",
   "date": "16 ديسمبر 2026، 2:54 ص",
   "example": "لقطة أبيض وأسود في فيديو ملوّن — الحل: لقطات ملوّنة بس، والأبيض والأسود ممنوع. (١٦ ديسمبر ٢٠٢٦، ٢:٥٤ ص) → بند الفحص: الفيديو ٢١ + الهوية ١٢.",
   "check": "run the named gate item check",
   "family": "gate_item",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-23",
   "group": "الفيديو والرندرة",
   "title": "نفس اللقطة أو نفس الشخصية متكررة في الفيديو",
   "pattern": {
    "kind": "gate_item",
    "gate": "الفيديو ١"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/23",
   "date": "16 ديسمبر 2026، 2:54 ص",
   "example": "نفس اللقطة أو نفس الشخصية متكررة في الفيديو — الحل: ممنوع التكرار — اللقطة أو الشخصية اللي ظهرت أكتر من مرة تتشال. (١٦ ديسمبر ٢٠٢٦، ٢:٥٤ ص) → بند الفحص: الفيديو ١.",
   "check": "run the named gate item check",
   "family": "gate_item",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-24",
   "group": "الفيديو والرندرة",
   "title": "لقطة لا تخدم الجملة اللي بتتقال",
   "pattern": {
    "kind": "gate_item",
    "gate": "الفيديو ٨ و٩ و١٠"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/24",
   "date": "16 ديسمبر 2026، 2:54 ص",
   "example": "لقطة لا تخدم الجملة اللي بتتقال — الحل: كل شوت يطابق الكلام، والمراجعة شوت شوت قصاد السيناريو قبل الرندر وبعده. (١٦ ديسمبر ٢٠٢٦، ٢:٥٤ ص) → بند الفحص: الفيديو ٨ و٩ و١٠.",
   "check": "run the named gate item check",
   "family": "gate_item",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-25",
   "group": "الفيديو والرندرة",
   "title": "شاشة أبيض وأسود في نسخة «رب أعني»",
   "pattern": {
    "kind": "gate_item",
    "gate": "الفيديو ٢١ + الهوية ١٢"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/25",
   "date": "1 و2 ديسمبر — مسجّل على الصفحة من الأول، واتضاف للسجل المرقّم 16 ديسمبر 2026 عشان الأرقام تتوحد على 107",
   "example": "رب أعني · ابيض واسود ايه؟",
   "check": "run the named gate item check",
   "family": "gate_item",
   "decision_ref": null,
   "merged_with": "ERR-V-22",
   "status": "active"
  },
  {
   "rule_id": "ERR-V-26",
   "group": "الفيديو والرندرة",
   "title": "تصحيح نص حديث من غير مصدر مطبوع — «باسم الله» اتصلّحت غلط لـ«بسم الله»",
   "pattern": {
    "kind": "regex",
    "target": "screen_text",
    "regex": "رواه (البخاري|مسلم)",
    "require": "match required in screen_text: رواه (البخاري|مسلم)"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/21",
   "date": "18 ديسمبر 2026، 1:34 م",
   "example": "رقية العين · باسم",
   "check": "qa/regex_check.mjs --target screen_text --regex \"رواه (البخاري|مسلم)\"",
   "family": "source_citation",
   "decision_ref": null,
   "merged_with": "ERR-T-10",
   "status": "active"
  },
  {
   "rule_id": "ERR-V-27",
   "group": "الفيديو والرندرة",
   "title": "اسم ملف مضلّل: اللقطة اسمها «موبايل مضيء على الأرض» واللي فيها غابة",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «اسم ملف مضلّل: اللقطة اسمها «موبايل مضيء على الأرض» واللي في» (ERR-V-27) ضد بنود الفيديو والرندرة"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/28",
   "date": "من باني الصحبة، 18 ديسمبر 2026",
   "example": "اسم ملف مضلّل: اللقطة اسمها «موبايل مضيء على الأرض» واللي فيها غابة — `ضلمة-موبايل-03-موبايل-مضيء-على-الأرض.mp4` (من باني الصحبة، ١٨ ديسمبر ٢٠٢٦). الاسم بيضلّل اللي بيختار لقطة، فالمطلوب يتصحح اسم الملف أو يتشال من الفهر",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-A-01",
   "group": "الصوت",
   "title": "خلفية صوتية في كل فيديو",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «خلفية صوتية في كل فيديو» (ERR-A-01) ضد بنود الصوت"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#A/1",
   "date": "30 نوفمبر",
   "example": "قلت لك عايزين يبقى في باك جراوند... انت ما عملتش كده ليه؟",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-A-02",
   "group": "الصوت",
   "title": "تنويع مش نفس النشيد",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «تنويع مش نفس النشيد» (ERR-A-02) ضد بنود الصوت"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#A/2",
   "date": "30 نوفمبر، 2 ديسمبر",
   "example": "ما يبقاش كله بنفس الأنشودة... ما تبقى حاجة واحدة ستاندرد · ليه كلها نفس الصوت في الخلفية ليه مفيش تنويع",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-A-03",
   "group": "الصوت",
   "title": "همهمة أو موسيقى مرفوضة",
   "pattern": {
    "kind": "audio_scan",
    "target": "final_mix",
    "require": "instruments_detected == false"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#A/3",
   "date": "2 ديسمبر",
   "example": "ولا واحد منهم... مش هيومان فويس ولا أناشيد دينية هادية من غير موسيقى ولا همهمة",
   "check": "qa/audio_scan.mjs --file <final_mix> --expect no_instruments",
   "family": "no_instruments",
   "decision_ref": null,
   "merged_with": "ERR-C-05",
   "status": "active"
  },
  {
   "rule_id": "ERR-A-04",
   "group": "الصوت",
   "title": "متشيلش خلفية المصدر لو حلوة",
   "pattern": {
    "kind": "regex",
    "target": "screen_text",
    "regex": "رواه (البخاري|مسلم)",
    "require": "match required in screen_text: رواه (البخاري|مسلم)"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#A/4",
   "date": "2 ديسمبر",
   "example": "ماتشيلش الـbackground اللي في الفيديو، الـvoice اللي موجود في الفيديو جميل",
   "check": "qa/regex_check.mjs --target screen_text --regex \"رواه (البخاري|مسلم)\"",
   "family": "source_citation",
   "decision_ref": null,
   "merged_with": "ERR-T-10",
   "status": "active"
  },
  {
   "rule_id": "ERR-A-05",
   "group": "الصوت",
   "title": "الجملة تتقفل كاملة",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «الجملة تتقفل كاملة» (ERR-A-05) ضد بنود الصوت"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#A/5",
   "date": "2 و3 ديسمبر",
   "example": "الجملة تتقفل كاملة — آخر كلمة في جملة الربط مقطوعة عند ٠٠:٥٧، و٧ قطعات صوتية مش نضيفة في حلقة كاملة. (٢ و٣ ديسمبر)",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-A-06",
   "group": "الصوت",
   "title": "تزامن الصوت والصورة",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «تزامن الصوت والصورة» (ERR-A-06) ضد بنود الصوت"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#A/6",
   "date": "2 ديسمبر",
   "example": "الصوت سابق الصورة بكتير، ده مش راكب على ده",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-A-07",
   "group": "الصوت",
   "title": "سرعة الكلام متوازنة",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «سرعة الكلام متوازنة» (ERR-A-07) ضد بنود الصوت"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#A/7",
   "date": "26 نوفمبر",
   "example": "محتاج يهدي من السرعة... بحيث ميبقاش اللي بيسمع يحس إنه بيجري في الكلام",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-A-08",
   "group": "الصوت",
   "title": "نطق الفصحى في المنقول",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «نطق الفصحى في المنقول» (ERR-A-08) ضد بنود الصوت"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#A/8",
   "date": "28 نوفمبر–2 ديسمبر",
   "example": "ذراع وليس دراع · ولم يَلغُ",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-A-09",
   "group": "الصوت",
   "title": "مؤثرات طبيعية وهادية",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «مؤثرات طبيعية وهادية» (ERR-A-09) ضد بنود الصوت"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#A/9",
   "date": "27 و29 نوفمبر",
   "example": "زي قطرة الندى · تك تك",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-A-10",
   "group": "الصوت",
   "title": "صوت النهاية يتغير",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «صوت النهاية يتغير» (ERR-A-10) ضد بنود الصوت"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#A/10",
   "date": "29 نوفمبر",
   "example": "مش عاجبني خالص نهايات الفيديو... خلي في صوت تاني أحلى",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-A-11",
   "group": "الصوت",
   "title": "قارئ حقيقي للآيات",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «قارئ حقيقي للآيات» (ERR-A-11) ضد بنود الصوت"
   },
   "severity": "VOID",
   "source": "Library/errors.md#A/11",
   "date": "30 نوفمبر",
   "example": "قارئ حقيقي للآيات — الآية تتقرأ بصوت قارئ (المنشاوي، البنا، الدوسري، عبد الرحمن مسعد) مش بصوت الراوي. (٣٠ نوفمبر) — مُلغى بقرار أحدث (١١ ديسمبر ٢٠٢٦): التلاوة بصوت إسلام نفسه مسجلة منه، وممنوع تسجيل قارئ تجاري (Content I",
   "check": "human review against the gate item",
   "family": "void_or_archived",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-A-12",
   "group": "الصوت",
   "title": "الراوي فوق الخلفية",
   "pattern": {
    "kind": "audio_scan",
    "target": "final_mix",
    "require": "instruments_detected == false"
   },
   "severity": "VOID",
   "source": "Library/errors.md#A/12",
   "date": "3 ديسمبر",
   "example": "أصواتي",
   "check": "qa/audio_scan.mjs --file <final_mix> --expect no_instruments",
   "family": "void_or_archived",
   "decision_ref": null,
   "merged_with": "ERR-C-05",
   "status": "active"
  },
  {
   "rule_id": "ERR-A-13",
   "group": "الصوت",
   "title": "الصحبة طلعت بموسيقى بدل مؤثرات صوتية",
   "pattern": {
    "kind": "audio_scan",
    "target": "final_mix",
    "require": "instruments_detected == false"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#A/13",
   "date": "11 ديسمبر 2026، 5:40 م",
   "example": "القواعد مكتوبة بس مش موجودة في الفيديوهات",
   "check": "qa/audio_scan.mjs --file <final_mix> --expect no_instruments",
   "family": "no_instruments",
   "decision_ref": null,
   "merged_with": "ERR-C-05",
   "status": "active"
  },
  {
   "rule_id": "ERR-A-14",
   "group": "الصوت",
   "title": "ذنب الخلوات مفيهوش غير النشيد",
   "pattern": {
    "kind": "manual",
    "gate_step": "المحتوى والشرع ٩ + قرار ١٤٢"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#A/14",
   "date": "11 ديسمبر 2026، 5:40 م",
   "example": "ذنب الخلوات مفيهوش غير النشيد — ولا مؤثر واحد؛ الفيديو صوت ونشيد بس. نفس البند: مؤثرات طبيعية فعلية ومسموعة، والفحص بالسمع مش بالورق. (١١ ديسمبر ٢٠٢٦، ٥:٤٠ م)",
   "check": "human frame review",
   "family": "no_faces",
   "decision_ref": null,
   "merged_with": "ERR-C-09",
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-A-15",
   "group": "الصوت",
   "title": "فيديو منشور من غير تراك النشيد البشري",
   "pattern": {
    "kind": "audio_scan",
    "target": "final_mix",
    "require": "instruments_detected == false"
   },
   "severity": "VOID",
   "source": "Library/errors.md#A/15",
   "date": "11 ديسمبر 2026، 7:00 م",
   "example": "فيديو منشور من غير تراك النشيد البشري — المؤثرات الطبيعية المربوطة بالصورة مش بديل عن النشيد. القرار (١١ ديسمبر ٢٠٢٦، ٧:٠٠ م): تراك نشيد بشري طول الفيديو بدون آلات، تحت الراوي بفارق مسموع، Fade-in قصير وFade-out للصفر، و",
   "check": "qa/audio_scan.mjs --file <final_mix> --expect no_instruments",
   "family": "void_or_archived",
   "decision_ref": null,
   "merged_with": "ERR-C-05",
   "status": "active"
  },
  {
   "rule_id": "ERR-A-16",
   "group": "الصوت",
   "title": "تراك اسمه نشيد طلع موسيقى مُنتجة",
   "pattern": {
    "kind": "audio_scan",
    "target": "final_mix",
    "require": "instruments_detected == false"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#A/16",
   "date": "11 ديسمبر 2026، 7:58 م",
   "example": "الصحبة · conscious-nasheed (Remix)",
   "check": "qa/audio_scan.mjs --file <final_mix> --expect no_instruments",
   "family": "no_instruments",
   "decision_ref": null,
   "merged_with": "ERR-C-05",
   "status": "active"
  },
  {
   "rule_id": "ERR-A-17",
   "group": "الصوت",
   "title": "خلفية صوتية عالية في كارت النهاية",
   "pattern": {
    "kind": "gate_item",
    "gate": "الصوت ٣٢ (بند جديد)"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#A/17",
   "date": "16 ديسمبر 2026، 2:54 ص",
   "example": "خلفية صوتية عالية في كارت النهاية — الحل: fade-out ناعم للخلفية مع دخول الكارت، وصوت الكليك والجرس يبانوا فوقها. (١٦ ديسمبر ٢٠٢٦، ٢:٥٤ ص) → بند الفحص: الصوت ٣٢ (بند جديد).",
   "check": "run the named gate item check",
   "family": "gate_item",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-A-18",
   "group": "الصوت",
   "title": "الأناشيد دف وصوت بشري بس",
   "pattern": {
    "kind": "gate_item",
    "gate": "الفيديو ٢٨ + الصوت ٧"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#A/18",
   "date": "30 نوفمبر — مسجّل على الصفحة من الأول، واتضاف للسجل المرقّم 16 ديسمبر 2026 عشان الأرقام تتوحد على 107",
   "example": "الأناشيد فيها دف عادي... إنما تشغل آلات موسيقية وبيانو أو كمانجا وكده لا",
   "check": "run the named gate item check",
   "family": "gate_item",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-A-19",
   "group": "الصوت",
   "title": "مراجعة نطق على السكربت مش على الصوت",
   "pattern": {
    "kind": "transcript_diff",
    "target": "audio_transcript vs script",
    "require": "diff == 0 words"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#A/33",
   "date": "18 ديسمبر 2026، 1:38 م",
   "example": "رقية العين · اشتكي",
   "check": "qa/transcript_diff.mjs --script <script> --transcript <asr.json>",
   "family": "transcript_vs_script",
   "decision_ref": null,
   "merged_with": "ERR-T-02",
   "status": "active"
  },
  {
   "rule_id": "ERR-A-20",
   "group": "الصوت",
   "title": "هوك راوي أطول من ٧ ثواني (Sadaltager ≤ ٧ث مسموح)",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «هوك بصوت راوي في «رأس السنة»» (ERR-A-20) ضد بنود الصوت"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#A/19",
   "date": "اتصلح 18 ديسمبر 2026",
   "example": "هوك بصوت راوي في «رأس السنة» (اتصلح ١٨ ديسمبر ٢٠٢٦): الفيديو بدأ بصوت راوي بدل صوت الشيخ. **التصحيح النهائي (قرار ٢٨٨، ١٩ ديسمبر ٢٠٢٦):** ممنوع فتح الحلقة بصوت راوي أطول من ٧ ثواني؛ هوك Sadaltager ≤ ٧ ث (جملة أو جملتين) قبل كليب الشيخ مسموح. كليب الشيخ نفسه مايتلمسش. ممنوع إعادة بناء حلقة لمجرد إنها بتبدأ بالراوي؛ إعادة البناء للهوية القديمة أو لصوت غير Sadaltager بس.",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": "قرار 288 (حل محل 206)",
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-I-01",
   "group": "الهوية واللوجو",
   "title": "الهوية البصرية في كل فيديو",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «الهوية البصرية في كل فيديو» (ERR-I-01) ضد بنود الهوية واللوجو"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#I/1",
   "date": "3 ديسمبر",
   "example": "ظبط الفيديو ده... وفين الهوية البصرية بتاعتنا",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-I-02",
   "group": "الهوية واللوجو",
   "title": "القالب المعتمد يتطبق",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «القالب المعتمد يتطبق» (ERR-I-02) ضد بنود الهوية واللوجو"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#I/2",
   "date": "2 ديسمبر",
   "example": "انت نسيت",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-I-03",
   "group": "الهوية واللوجو",
   "title": "شاشة سودا فاضية عليها نص أبيض ممنوعة",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «شاشة سودا فاضية عليها نص أبيض ممنوعة» (ERR-I-03) ضد بنود الهوية واللوجو"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#I/3",
   "date": "1 ديسمبر",
   "example": "رب أعني · ابيض واسود ايه؟",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-I-04",
   "group": "الهوية واللوجو",
   "title": "اللوجو في كل فيديو وثابت",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «اللوجو في كل فيديو وثابت» (ERR-I-04) ضد بنود الهوية واللوجو"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#I/4",
   "date": "26 نوفمبر",
   "example": "اللوجو في كل فيديو وثابت — من أول يوم: اللوجو على كل فيديو وفوق كل الطبقات. (٢٦ نوفمبر)",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-I-05",
   "group": "الهوية واللوجو",
   "title": "كارت النهاية",
   "pattern": {
    "kind": "text_len",
    "target": "end_card_text",
    "require": "len(chars) <= 60"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#I/5",
   "date": "1 ديسمبر",
   "example": "كارت النهاية — لوجو واسم الصفحة ومتابعة وسؤال ختام، والخلفية الصوتية مكملة للنهاية. (١ ديسمبر)",
   "check": "qa/endcard.mjs --text <end_card_text> --max-chars 60",
   "family": "end_card_len",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-I-06",
   "group": "الهوية واللوجو",
   "title": "ستايل القناة",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «ستايل القناة» (ERR-I-06) ضد بنود الهوية واللوجو"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#I/6",
   "date": "2 ديسمبر",
   "example": "ستايل القناة — أسود وذهبي، تظليل الكلام بالذهبي، شريط تقدم، وإطار الهوية. (٢ ديسمبر) — مؤرشف (مش ساري) بقرار ١٢ ديسمبر ٢٠٢٦: الشكل بقى قالب v3 — لقطات ملوّنة سينمائية وبيلز ذهبية وإطار ولوجو زي ما هما (بند الفيديو ٢١). ا",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": "قرار 12",
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-I-07",
   "group": "الهوية واللوجو",
   "title": "مفيش loop-back في النهاية",
   "pattern": {
    "kind": "text_len",
    "target": "end_card_text",
    "require": "len(chars) <= 60"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#I/7",
   "date": "11 ديسمبر 2026، اتلقط في المراجعة — `docs/production-guide-v2.md`",
   "example": "مفيش loop-back في النهاية — بيلد قديم خلص بكارت النهاية وبعده ٠.٨ ثانية من فريم البداية، وإسلام قرا ده إن هوية القناة ناقصة من النهاية. القاعدة: الفيديو يقف على كارت النهاية ٢.٠ ثانية بالظبط، وبحد أقصى ٢.٥ ثانية، وآخر فر",
   "check": "qa/endcard.mjs --text <end_card_text> --max-chars 60",
   "family": "end_card_len",
   "decision_ref": null,
   "merged_with": "ERR-I-05",
   "status": "active"
  },
  {
   "rule_id": "ERR-I-08",
   "group": "الهوية واللوجو",
   "title": "مقاس اللوجو مش موحّد بين الفيديوهات",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «مقاس اللوجو مش موحّد بين الفيديوهات» (ERR-I-08) ضد بنود الهوية واللوجو"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#I/8",
   "date": "11 ديسمبر 2026، 5:43 م — إسلام",
   "example": "مقاس اللوجو مش موحّد بين الفيديوهات — الصحبة ١٦٧ بكسل، ذنب الخلوات ١١١، فالق الإصباح ١٨٨ (كلها على عرض ١٠٨٠). القرار: ١٥٠ بكسل قطر (١٣.٩٪ من العرض) لكل الفيديوهات الجاية. (١١ ديسمبر ٢٠٢٦، ٥:٤٣ م — إسلام)",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-I-09",
   "group": "الهوية واللوجو",
   "title": "مفيش عناصر غريبة أو بقايا على البرواز",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «مفيش عناصر غريبة أو بقايا على البرواز» (ERR-I-09) ضد بنود الهوية واللوجو"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#I/9",
   "date": "إسلام، 11 ديسمبر 2026، 7:05 م",
   "example": "مفيش عناصر غريبة أو بقايا على البرواز (نقطة، كرسور، شارد) — فحص إلزامي قبل التسليم. (إسلام، ١١ ديسمبر ٢٠٢٦، ٧:٠٥ م)",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-I-10",
   "group": "الهوية واللوجو",
   "title": "لوجو مكرر في كارت النهاية",
   "pattern": {
    "kind": "gate_item",
    "gate": "الهوية ١٣ (بند جديد)"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#I/10",
   "date": "16 ديسمبر 2026، 2:54 ص",
   "example": "لوجو مكرر في كارت النهاية — لوجو صغير فوق يمين + لوجو كبير في النص. الحل: لوجو واحد بس في كارت النهاية. (١٦ ديسمبر ٢٠٢٦، ٢:٥٤ ص) → بند الفحص: الهوية ١٣ (بند جديد).",
   "check": "run the named gate item check",
   "family": "gate_item",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-I-11",
   "group": "الهوية واللوجو",
   "title": "الفيديو بيبدأ بتجريد قبل أول صورة معبّرة",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «الفيديو بيبدأ بتجريد قبل أول صورة معبّرة» (ERR-I-11) ضد بنود الهوية واللوجو"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#I/11",
   "date": "18 ديسمبر 2026؛ اتصلحت في v3 — المسجد بقى أول فريم.",
   "example": "الخلوة",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-I-12",
   "group": "الهوية واللوجو",
   "title": "حلقتين متتاليتين بنفس اللقطات",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «حلقتين متتاليتين بنفس اللقطات» (ERR-I-12) ضد بنود الهوية واللوجو"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#I/12",
   "date": "كلام اسلام 18 ديسمبر 2026، 11:03 ص: «بردوا مفيش تنويع في الشوتات»",
   "example": "أذكار دخول المسجد · أذكار الجمعة",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": "قرار 192",
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-I-13",
   "group": "الهوية واللوجو",
   "title": "قاعدة اتقلبت ٣ مرات في يوم واحد وكلّفت ٨ رندرات زيادة",
   "pattern": {
    "kind": "text_len",
    "target": "end_card_text",
    "require": "len(chars) <= 60"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#I/12",
   "date": "16 ديسمبر 11:53 م",
   "example": "باستمرار",
   "check": "qa/endcard.mjs --text <end_card_text> --max-chars 60",
   "family": "end_card_len",
   "decision_ref": "قرار 241 (حل محل 210 و219)",
   "merged_with": "ERR-I-05",
   "status": "active"
  },
  {
   "rule_id": "ERR-I-14",
   "group": "الهوية واللوجو",
   "title": "أسئلة كروت النهاية المسجلة في المكتبة مش مطابقة للفريمات — ٣ حالات",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «أسئلة كروت النهاية المسجلة في المكتبة مش مطابقة للفريمات — ٣» (ERR-I-14) ضد بنود الهوية واللوجو"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#I/12",
   "date": "اتكشفت 18 ديسمبر 2026، 8:19 م",
   "example": "أسئلة كروت النهاية المسجلة في المكتبة مش مطابقة للفريمات — ٣ حالات (اتكشفت ١٨ ديسمبر ٢٠٢٦، ٨:١٩ م): الـmain كتب أسئلة الكروت من السجل، ولما فتح الفريمات طلعت مختلفة:",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-P-01",
   "group": "النشر والمنصات",
   "title": "الأنستا مش بتتنسي",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «الأنستا مش بتتنسي» (ERR-P-01) ضد بنود النشر والمنصات"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#P/1",
   "date": "2 و3 ديسمبر",
   "example": "ما نشرتش على الأنستا ولا ايه؟ · والأنستا",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-P-02",
   "group": "النشر والمنصات",
   "title": "كل المنصات نفس الوقت",
   "pattern": {
    "kind": "schedule_check",
    "target": "publish_plan",
    "require": "all platforms published within +-5 min of each other"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#P/2",
   "date": "1 ديسمبر",
   "example": "النشر على المنصات كلها في نفس الوقت ونفس الجدولة، واختلاف النهاية اللي تناسب كل منصة",
   "check": "qa/schedule.mjs --plan <plan.json> --max-skew 5",
   "family": "caption_specific",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-P-03",
   "group": "النشر والمنصات",
   "title": "نهاية مختلفة لكل منصة",
   "pattern": {
    "kind": "manual",
    "gate_step": "المحتوى والشرع ٩ + قرار ١٤٢"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#P/3",
   "date": "1 ديسمبر",
   "example": "نهاية مختلفة لكل منصة — يوتيوب: اشترك وفعل الجرس. فيسبوك وإنستا: متابعة وشير ولك الأجر. (١ ديسمبر)",
   "check": "human frame review",
   "family": "no_faces",
   "decision_ref": null,
   "merged_with": "ERR-C-09",
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-P-04",
   "group": "النشر والمنصات",
   "title": "الفيس ريلز بس",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «الفيس ريلز بس» (ERR-P-04) ضد بنود النشر والمنصات"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#P/4",
   "date": "3 ديسمبر",
   "example": "خليك ريلزات عشان انتشارها أعلى خصوصا واحنا معندناش متابعين",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-P-05",
   "group": "النشر والمنصات",
   "title": "الجروبات",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «الجروبات» (ERR-P-05) ضد بنود النشر والمنصات"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#P/5",
   "date": "3 ديسمبر",
   "example": "شير الريلز والمنشورات في الجروبات أنا ضيفت الصفحة في جروبات كبيرة",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-P-06",
   "group": "النشر والمنصات",
   "title": "جودة الرفع الأصلية",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «جودة الرفع الأصلية» (ERR-P-06) ضد بنود النشر والمنصات"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#P/6",
   "date": "30 نوفمبر، 1 ديسمبر",
   "example": "جودة الرفع الأصلية — الرفع من ملفاتنا الأصلية بأعلى جودة، مش نسخة مضغوطة من واتساب. (٣٠ نوفمبر، ١ ديسمبر)",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-P-07",
   "group": "النشر والمنصات",
   "title": "ميعاد النشر حسب الموضوع",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «ميعاد النشر حسب الموضوع» (ERR-P-07) ضد بنود النشر والمنصات"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#P/7",
   "date": "30 نوفمبر–3 ديسمبر",
   "example": "ميعاد النشر حسب الموضوع — الصبح رجاء وتوبة وحسن ظن، بالليل قيام ليل وذنوب وقبر، والجمعة الدعاء بعد العصر للمغرب. (٣٠ نوفمبر–٣ ديسمبر)",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-P-08",
   "group": "النشر والمنصات",
   "title": "الرد على التعليقات بسرعة وبصح",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «الرد على التعليقات بسرعة وبصح» (ERR-P-08) ضد بنود النشر والمنصات"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#P/8",
   "date": "3 ديسمبر",
   "example": "الرد على التعليقات بسرعة وبصح — منشور عدّى عليه ساعتين ومردتش، ورد فيه معلومة غلط على فيديو حسن الظن. (٣ ديسمبر)",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-P-09",
   "group": "النشر والمنصات",
   "title": "يوتيوب: الفيديو المرتبط",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «يوتيوب: الفيديو المرتبط» (ERR-P-09) ضد بنود النشر والمنصات"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#P/9",
   "date": "3 ديسمبر",
   "example": "فعّل الفيديو المرتبط في كل شورت",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-P-10",
   "group": "النشر والمنصات",
   "title": "التريلر قبل الحلقة",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «التريلر قبل الحلقة» (ERR-P-10) ضد بنود النشر والمنصات"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#P/10",
   "date": "1 ديسمبر",
   "example": "التريلر قبل الحلقة — بخمس أو ست ساعات قبل الحلقة. (١ ديسمبر)",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-P-11",
   "group": "النشر والمنصات",
   "title": "مفيش نشر من غير «انشر»",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «مفيش نشر من غير «انشر»» (ERR-P-11) ضد بنود النشر والمنصات"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#P/11",
   "date": "27 نوفمبر",
   "example": "مفيش نشر من غير «انشر» — القاعدة زي ما هي: مفيش نشر ولا جدولة من غير موافقة على الفيديو ده. (٢٧ نوفمبر)",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-P-12",
   "group": "النشر والمنصات",
   "title": "تقييد وصول على إنستجرام بسبب محتوى مصنّف مكرر/غير أصلي",
   "pattern": {
    "kind": "phash_dedup",
    "target": "shots",
    "require": "hamming<=6 within last 5 episodes -> reject"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#P/12",
   "date": "11 ديسمبر 2026، 10:55 م",
   "example": "الثقة ح١ · محتوى مكرر أو محتوى لا تملك حقوقًا له",
   "check": "qa/phash.mjs --shots <dir> --window 5 --max-hamming 6",
   "family": "duplicate_shot",
   "decision_ref": null,
   "merged_with": "ERR-V-01",
   "status": "active"
  },
  {
   "rule_id": "ERR-P-13",
   "group": "النشر والمنصات",
   "title": "كلمة «حفظ» في نسخة يوتيوب",
   "pattern": {
    "kind": "gate_item",
    "gate": "النشر ٦"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#P/13",
   "date": "16 ديسمبر 2026، 2:54 ص",
   "example": "حفظ · اشترك",
   "check": "run the named gate item check",
   "family": "gate_item",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-P-14",
   "group": "النشر والمنصات",
   "title": "التحقق من الجدولة بإعادة فتح نافذة الفيديو وغلطها بـ Escape بيلغي الجدولة",
   "pattern": {
    "kind": "phash_dedup",
    "target": "shots",
    "require": "hamming<=6 within last 5 episodes -> reject"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#P/14",
   "date": "18 ديسمبر 2026 — يوتيوب `c7V0H7y9kN4`.",
   "example": "خاص · مجدوَل",
   "check": "qa/phash.mjs --shots <dir> --window 5 --max-hamming 6",
   "family": "duplicate_shot",
   "decision_ref": null,
   "merged_with": "ERR-V-01",
   "status": "active"
  },
  {
   "rule_id": "ERR-D-01",
   "group": "التواصل والتسليم",
   "title": "قول لما تكون مستني مني",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «قول لما تكون مستني مني» (ERR-D-01) ضد بنود التواصل والتسليم"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#D/1",
   "date": "27 نوفمبر",
   "example": "طب مش المفروض تبعتلي انك منتظرني",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-D-02",
   "group": "التواصل والتسليم",
   "title": "بلغ باللي عملته",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «بلغ باللي عملته» (ERR-D-02) ضد بنود التواصل والتسليم"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#D/2",
   "date": "27 نوفمبر، 1 ديسمبر",
   "example": "وقولتلك تبلغني باللي انت عملته · ومبعتس ليه باللي انت عملته",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-D-03",
   "group": "التواصل والتسليم",
   "title": "مفيش تأخير",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «مفيش تأخير» (ERR-D-03) ضد بنود التواصل والتسليم"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#D/3",
   "date": "26–30 نوفمبر",
   "example": "بقيت بتتاخر · انت مكنتش بتتأخر عليا في الفيديو",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-D-04",
   "group": "التواصل والتسليم",
   "title": "متقوليش بعت للمنفذ",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «متقوليش بعت للمنفذ» (ERR-D-04) ضد بنود التواصل والتسليم"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#D/4",
   "date": "3 ديسمبر",
   "example": "ليه كل ما أكلمك تقولي بعتها للمنفذ... انت ليه بقيت طريقتك معايا كده وبتتأخر جامد قوي عليا",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-D-05",
   "group": "التواصل والتسليم",
   "title": "استخدم الحسابات المسجلة",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «استخدم الحسابات المسجلة» (ERR-D-05) ضد بنود التواصل والتسليم"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#D/5",
   "date": "2 ديسمبر",
   "example": "انت مسجل بحسابي في الموقع مبتسحبش انت ليه بقي",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-D-06",
   "group": "التواصل والتسليم",
   "title": "مفيش استعجال",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «مفيش استعجال» (ERR-D-06) ضد بنود التواصل والتسليم"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#D/6",
   "date": "4 ديسمبر",
   "example": "مش عايز استعجال تاني. اشتغل على مهلك بس تطلع الفيديو من غير ولا غلطة",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-D-07",
   "group": "التواصل والتسليم",
   "title": "التسليم هنا وعلى اللينك",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «التسليم هنا وعلى اللينك» (ERR-D-07) ضد بنود التواصل والتسليم"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#D/7",
   "date": "2 ديسمبر",
   "example": "ابعت هنا بقي وارفع بردوا علي اللينك",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-D-08",
   "group": "التواصل والتسليم",
   "title": "افتكر الاتفاقات",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «افتكر الاتفاقات» (ERR-D-08) ضد بنود التواصل والتسليم"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#D/8",
   "date": "1 و2 ديسمبر",
   "example": "انت نسيت",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-D-09",
   "group": "التواصل والتسليم",
   "title": "البحث مش تسليم",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «البحث مش تسليم» (ERR-D-09) ضد بنود التواصل والتسليم"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#D/9",
   "date": "16 ديسمبر 2026، 6:25 م",
   "example": "المصادر موجودة · المادة موجودة",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-D-10",
   "group": "التواصل والتسليم",
   "title": "التحقق من الرفع من القائمة مش من رسالة النجاح",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «التحقق من الرفع من القائمة مش من رسالة النجاح» (ERR-D-10) ضد بنود التواصل والتسليم"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#D/10",
   "date": "16 ديسمبر 2026 — يوتيوب وتيك توك",
   "example": "تم الحفظ",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-D-11",
   "group": "التواصل والتسليم",
   "title": "الكابشن يتكتب كامل بذيل كل منصة قبل الجدولة، مش بعدها",
   "pattern": {
    "kind": "manifest_required",
    "target": "delivery",
    "require": "caption + per-platform tail present BEFORE scheduling"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#D/11",
   "date": "16 ديسمبر 2026",
   "example": "Scheduled posts cannot be edited",
   "check": "qa/delivery_manifest.mjs --require caption,platform_tail --before schedule",
   "family": "caption_specific",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-D-12",
   "group": "التواصل والتسليم",
   "title": "الـsaving browser lease مايحجزش نشر مجدول",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «الـsaving browser lease مايحجزش نشر مجدول» (ERR-D-12) ضد بنود التواصل والتسليم"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#D/12",
   "date": "16 ديسمبر 2026",
   "example": "الـsaving browser lease مايحجزش نشر مجدول — الـlease بتاع بروفايل واحد اتقفل قدام رفع فيديو مستعجل. القاعدة: أي شغل مش مستعجل يسيب الـlease، والنشر المستعجل أولوية. (١٦ ديسمبر ٢٠٢٦)",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-D-13",
   "group": "التواصل والتسليم",
   "title": "تصحيح قاعدة اتبعت للوكلاء غلط، مبني على المكتبة بدل رسالة اسلام",
   "pattern": {
    "kind": "text_len",
    "target": "end_card_text",
    "require": "len(chars) <= 60"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#D/12",
   "date": "18 ديسمبر 2026، 2:20 م — الخطأ من الـmain",
   "example": "كل يوم · باستمرار",
   "check": "qa/endcard.mjs --text <end_card_text> --max-chars 60",
   "family": "end_card_len",
   "decision_ref": "قرار 95",
   "merged_with": "ERR-I-05",
   "status": "active"
  },
  {
   "rule_id": "ERR-D-14",
   "group": "التواصل والتسليم",
   "title": "بلاغ غلط على كارت «الصحبة» بسبب قراءة ثامبنيل",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «بلاغ غلط على كارت «الصحبة» بسبب قراءة ثامبنيل» (ERR-D-14) ضد بنود التواصل والتسليم"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#D/13",
   "date": "18 ديسمبر 2026، 7:08 م",
   "example": "الرجل على دين خليله",
   "check": "human review against the gate item",
   "family": "manual",
   "decision_ref": "قرار 193",
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-X-01",
   "group": "الأرشيف — أخطاء مشاريع تانية",
   "title": "الاعتماد على رسالة أقدم من غير تدوير على أحدث منها",
   "pattern": {
    "kind": "text_len",
    "target": "end_card_text",
    "require": "len(chars) <= 60"
   },
   "severity": "ARCHIVE",
   "source": "Library/errors.md#X/14",
   "date": "19 ديسمبر 2026",
   "example": "كل يوم · باستمرار",
   "check": "qa/endcard.mjs --text <end_card_text> --max-chars 60",
   "family": "void_or_archived",
   "decision_ref": null,
   "merged_with": "ERR-I-05",
   "status": "active"
  },
  {
   "rule_id": "ERR-X-02",
   "group": "الأرشيف — أخطاء مشاريع تانية",
   "title": "تأكيد إصلاح بمراجعة ملف واحد بدل جذر الريبو كله",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «تأكيد إصلاح بمراجعة ملف واحد بدل جذر الريبو كله» (ERR-X-02) ضد بنود الأرشيف — أخطاء مشاريع تانية"
   },
   "severity": "ARCHIVE",
   "source": "Library/errors.md#X/15",
   "date": "19 ديسمبر 2026",
   "example": "كل يوم",
   "check": "human review against the gate item",
   "family": "void_or_archived",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-X-03",
   "group": "الأرشيف — أخطاء مشاريع تانية",
   "title": "اعتماد تسليم «رأس السنة v4» من جريد ٩ فريمات",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «اعتماد تسليم «رأس السنة v4» من جريد ٩ فريمات» (ERR-X-03) ضد بنود الأرشيف — أخطاء مشاريع تانية"
   },
   "severity": "ARCHIVE",
   "source": "Library/errors.md#X/16",
   "date": "19 ديسمبر 2026",
   "example": "فين الإضاءة في الكلام وفين الشوتات مع كلام الشيخ والصوت بتاع الشوتات انت نسيت",
   "check": "human review against the gate item",
   "family": "void_or_archived",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-X-04",
   "group": "الأرشيف — أخطاء مشاريع تانية",
   "title": "«انتشر التصحيح لكل الملفات» — والتصحيح كان في ملفات الحكم بس",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: ««انتشر التصحيح لكل الملفات» — والتصحيح كان في ملفات الحكم بس» (ERR-X-04) ضد بنود الأرشيف — أخطاء مشاريع تانية"
   },
   "severity": "ARCHIVE",
   "source": "Library/errors.md#X/17",
   "date": "19 ديسمبر 2026",
   "example": "كل يوم",
   "check": "human review against the gate item",
   "family": "void_or_archived",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-X-05",
   "group": "الأرشيف — أخطاء مشاريع تانية",
   "title": "قراءة كلمة من جريد صغير بدل الصوت",
   "pattern": {
    "kind": "manual",
    "gate_step": "مشروع مؤرشف — مش على القناة؛ لو رجع يتعمل له فحص آلي وقتها"
   },
   "severity": "ARCHIVE",
   "source": "Library/errors.md#X/18",
   "date": "19 ديسمبر 2026",
   "example": "ربنا يهديهم قولوا آمين · يوجعهم",
   "check": "not applied to channel",
   "family": "caption_specific",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-X-06",
   "group": "الأرشيف — أخطاء مشاريع تانية",
   "title": "مفيش تقليد صوت شيخ",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «مفيش تقليد صوت شيخ» (ERR-X-06) ضد بنود الأرشيف — أخطاء مشاريع تانية"
   },
   "severity": "ARCHIVE",
   "source": "Library/errors.md#X/7",
   "date": "29 نوفمبر",
   "example": "بئر رومة",
   "check": "human review against the gate item",
   "family": "void_or_archived",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-X-07",
   "group": "الأرشيف — أخطاء مشاريع تانية",
   "title": "مفيش أسعار",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «مفيش أسعار» (ERR-X-07) ضد بنود الأرشيف — أخطاء مشاريع تانية"
   },
   "severity": "ARCHIVE",
   "source": "Library/errors.md#X/12",
   "date": "2 ديسمبر",
   "example": "مش هنعرض اسعار خالص",
   "check": "human review against the gate item",
   "family": "void_or_archived",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-X-08",
   "group": "الأرشيف — أخطاء مشاريع تانية",
   "title": "اسم الشيخ الصح",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «اسم الشيخ الصح» (ERR-X-08) ضد بنود الأرشيف — أخطاء مشاريع تانية"
   },
   "severity": "ARCHIVE",
   "source": "Library/errors.md#X/5",
   "date": "29 نوفمبر، 2 ديسمبر",
   "example": "احنا عدلنا اسم الشيخ انت نسيت · اسم الشيخ محمد رفعت هو الدكتور احمد العربي",
   "check": "human review against the gate item",
   "family": "void_or_archived",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-X-09",
   "group": "الأرشيف — أخطاء مشاريع تانية",
   "title": "أسماء الأماكن والأرقام",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية مكتوبة: «أسماء الأماكن والأرقام» (ERR-X-09) ضد بنود الأرشيف — أخطاء مشاريع تانية"
   },
   "severity": "ARCHIVE",
   "source": "Library/errors.md#X/6",
   "date": "2 ديسمبر",
   "example": "لاخميين · الاخميين",
   "check": "human review against the gate item",
   "family": "void_or_archived",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-T-22",
   "group": "النص والكابشن",
   "title": "مصدر حديث برّة القائمة المسموحة",
   "pattern": {
    "kind": "gate_item",
    "gate": "النص ٢١ — مصدر الحديث لازم يكون من القائمة المسموحة اللي في checklist.md"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#T/22",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "حديث على الشاشة بمصدر مش في القائمة المسموحة",
   "check": "node qa/hadith_source.mjs --file <screen_text>",
   "family": "gate_item",
   "status": "active"
  },
  {
   "rule_id": "ERR-X-10",
   "group": "الأرشيف — أخطاء مشاريع تانية",
   "title": "فحص كان بيدي FAIL كاذب واتصلح",
   "pattern": {
    "kind": "manual",
    "gate_step": "أي FAIL من سكربت فحص لازم يتأكد بصريًا قبل ما يتحسب FAIL — الفحص الكاذب خطير زي الناقص (قرار ٢٦٣)"
   },
   "severity": "ARCHIVE",
   "source": "Library/errors.md#X/19",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "check-endcard-text.py رفض فريمين سليمين (تيك توك ٥px وبيلّي إنستجرام ٩٦px)",
   "check": "human confirm every automated FAIL before counting it",
   "family": "void_or_archived",
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-X-11",
   "group": "الأرشيف — أخطاء مشاريع تانية",
   "title": "كارت اسم الشيخ — الاسم المتوثّق لا يعني نسبة المقطع له",
   "pattern": {
    "kind": "manual",
    "gate_step": "اسم الشيخ المتوثّق مش دليل إن المقطع ليه — يتأكد المصدر قبل الكارت (أرشيف)"
   },
   "severity": "ARCHIVE",
   "source": "Library/errors.md#X/20",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "كارت باسم شيخ متوثق على مقطع مش متأكد إنه ليه",
   "check": "human check of attribution before the card",
   "family": "void_or_archived",
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-T-23",
   "group": "النص والكابشن",
   "title": "تصحيح مش خطأ — الفاصل بين كارت الحديث والكابشن",
   "pattern": {
    "kind": "gate_item",
    "gate": "card_vs_caption >= 24px (تصحيح مش خطأ — القياس الأول كان على ظل الكارت)"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#T/23",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "الفاصل ١٦٩px بعد ما القياس الأول (٥٨px) كان على ظل الكارت",
   "check": "qa/caption_gap.mjs --min-gap 24",
   "family": "gate_item",
   "status": "active"
  },
  {
   "rule_id": "ERR-V-29",
   "group": "الفيديو والرندرة",
   "title": "نص محروق في اللقطات",
   "pattern": {
    "kind": "gate_item",
    "gate": "أي نص عربي محروق في اللقطة يتفحص وقت اختيار الكليب — مش متحقّق منه؟ اللقطة ترفض"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/29",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "26_mosque_arches فيها لوحة خط ويافطة «HANİFE HATUN CAMİİ»",
   "check": "qa/burned_text.mjs --clip <clip> (OCR + human confirm)",
   "family": "gate_item",
   "status": "active"
  },
  {
   "rule_id": "ERR-S-01",
   "group": "فحص اللقطات",
   "title": "فحص اللقطات على الفريم بالحجم الكامل، مش على الثمبنيل",
   "pattern": {
    "kind": "manual",
    "gate_step": "فتح كل لقطة على الفريم الكامل ومراجعتها قبل الاختيار — العلامات المحفورة والستيكرات والنص اللاتيني الباهت مش بيبانوا في الثمبنيل"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#S",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "BUDGET · Steadfast محفورة · أوراق نقدية بنص لاتيني · زجاجات كحول",
   "check": "human full-frame review at clip selection",
   "family": "manual",
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-S-02",
   "group": "فحص اللقطات",
   "title": "العلامة التجارية أو النص الأجنبي في لقطة = رفض اللقطة، مش تغطيتها",
   "pattern": {
    "kind": "gate_item",
    "gate": "علامة تجارية أو نص أجنبي في لقطة → رفض اللقطة (زي النص العربي المحروق)"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#S",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "علامة تجارية أو نص أجنبي ظاهر في لقطة",
   "check": "qa/burned_text.mjs --clip <clip> --reject-on brand,foreign_text",
   "family": "gate_item",
   "status": "active"
  },
  {
   "rule_id": "ERR-P-15",
   "group": "النشر والمنصات",
   "title": "محرر إنستجرام بيضيف هاشتاج من عنده",
   "pattern": {
    "kind": "text_len",
    "target": "caption",
    "require": "length after editing == length before editing (no auto hashtag)"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#P",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "إنستجرام: هاشتاج مضاف من المحرر · Share مش بينشر · كابشن متكرر",
   "check": "qa/text_len.mjs --field caption --expect-unchanged",
   "family": "publish_ops",
   "status": "active"
  },
  {
   "rule_id": "ERR-P-16",
   "group": "النشر والمنصات",
   "title": "زرار Share بيرد على الإحداثيات مش على العنصر",
   "pattern": {
    "kind": "manual",
    "gate_step": "بعد Share: لازم يظهر «Sharing» وعدّاد البوستات يزيد — clicked=true مش نشر"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#P",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "إنستجرام: هاشتاج مضاف من المحرر · Share مش بينشر · كابشن متكرر",
   "check": "page result check, not tool return",
   "family": "publish_ops",
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-P-17",
   "group": "النشر والمنصات",
   "title": "تعبئة الكابشن بتتكرر مرتين",
   "pattern": {
    "kind": "text_len",
    "target": "caption",
    "require": "field length == intended length after fill (no duplication)"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#P",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "إنستجرام: هاشتاج مضاف من المحرر · Share مش بينشر · كابشن متكرر",
   "check": "qa/text_len.mjs --field caption --expect-exact",
   "family": "publish_ops",
   "status": "active"
  },
  {
   "rule_id": "ERR-P-18",
   "group": "النشر والمنصات",
   "title": "المسار الكامل اللي اشتغل على إنستجرام خطوة خطوة",
   "pattern": {
    "kind": "manual",
    "gate_step": "اتّبع المسار المسجل حرفيًا: Escape ← كليك محايد ← مقارنة الطول ← Share بالإحداثيات ← تأكيد «Sharing»"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#P",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "إنستجرام: هاشتاج مضاف من المحرر · Share مش بينشر · كابشن متكرر",
   "check": "follow the recorded runbook",
   "family": "publish_ops",
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-S-03",
   "group": "فحص اللقطات",
   "title": "الاسم مش دليل — الملف هو الدليل",
   "pattern": {
    "kind": "phash_dedup",
    "target": "shots",
    "require": "md5 on file + dhash distance <= 6 vs last 5 episodes = BLOCK; missing file/hash = «متحققش» not PASS"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#S",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "٥ مصادر مكررة بالأسماء · ١٢ مصدر و٢٠ استخدام زايد بالملفات · تبديل خلق تكرار dhash ٢",
   "check": "python qa/python/repeat_check.py <shots_dir>",
   "family": "duplicate_shot",
   "status": "active"
  },
  {
   "rule_id": "ERR-S-04",
   "group": "فحص اللقطات",
   "title": "حتى الإصلاح محتاج فحص بعد",
   "pattern": {
    "kind": "phash_dedup",
    "target": "shots",
    "require": "re-run repeat_check after any shot swap/replacement before render"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#S",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "٥ مصادر مكررة بالأسماء · ١٢ مصدر و٢٠ استخدام زايد بالملفات · تبديل خلق تكرار dhash ٢",
   "check": "python qa/python/repeat_check.py <shots_dir> --after-swap",
   "family": "duplicate_shot",
   "status": "active"
  },
  {
   "rule_id": "ERR-S-05",
   "group": "فحص اللقطات",
   "title": "المانيفست بيتولّد من ffprobe على الملف، مش يتكتب بالإيد",
   "pattern": {
    "kind": "manifest_required",
    "target": "manifest.shots[*]",
    "require": "md5 and dhash present and generated by ffprobe; manual resolution/duration = untrusted"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#S",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "مانيفست «أذكار الجمعة»: ٨ من ٩ لقطات دقة ومدة غلط",
   "check": "python qa/python/manifest_from_files.py <episode> && node qa/validate.mjs",
   "family": "manifest",
   "status": "active"
  },
  {
   "rule_id": "ERR-V-30",
   "group": "الفيديو والرندرة",
   "title": "إيد ست / مانيكير في الكادر",
   "pattern": {
    "kind": "manual",
    "gate_step": "أي فريم فيه إيد بإظفر طويل أو لمّاع أو لون مانيكير = BLOCK ومنع الكليب؛ والقائمة الآمنة تتفحص فريمات مش وصف"
   },
   "severity": "VOID",
   "source": "Library/errors.md#V/30",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "8069057 اتشال · 4630696 (البديل «الآمن») فيه إيدين متشابكين وإظفر وردي",
   "check": "frame review with evidence: frames_checked + clip id + frame number",
   "family": "visual_manual",
   "frames_checked": null,
   "clip": "8069057, 4630696",
   "void_reason": "main طبّق قاعدة ١١ ديسمبر الملغية النهاردة — الرفض لازم يكون على مؤشر حسي مكتوب (قرار ٢٦٥)، و«فيه وش» أو «فيه ست» لوحدهم مش سبب رفض",
   "status": "active"
  },
  {
   "rule_id": "ERR-V-31",
   "group": "الفيديو والرندرة",
   "title": "ست في الكادر (وش / بروفايل / سيلويت / إيد)",
   "pattern": {
    "kind": "manual",
    "gate_step": "أي كادر فيه ست (وش/بروفايل/سيلويت/إيد) = BLOCK؛ السيلويت مش تبرير — البروفايل والشعر والإيد كفاية لتحديد النوع"
   },
   "severity": "VOID",
   "source": "Library/errors.md#V",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "كارت نهاية حلقة ١: شعر في كعكة · نضارة · بروفايل أنثوي · إيد رفيعة",
   "check": "frame review: clip + frame number + the element that identified gender",
   "family": "visual_manual",
   "frames_checked": null,
   "clip": "حلقة ١ — كارت النهاية",
   "void_reason": "main طبّق قاعدة ١١ ديسمبر الملغية النهاردة — الرفض لازم يكون على مؤشر حسي مكتوب (قرار ٢٦٥)، و«فيه وش» أو «فيه ست» لوحدهم مش سبب رفض",
   "status": "active"
  },
  {
   "rule_id": "ERR-V-32",
   "group": "الفيديو والرندرة",
   "title": "نص زرار غلط في كارت النهاية",
   "pattern": {
    "kind": "gate_item",
    "gate": "النص الثابت في كارت النهاية يطابق القالب حرفيًا — زرار الاشتراك «اشترك» مش «تم الاشتراك»"
   },
   "severity": "VOID",
   "source": "Library/errors.md#V",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "كارت حلقة ١: «تم الاشتراك» بدل «اشترك» · حادثة ١٩ ديسمبر ٢٠٢٦: الزرار فضل أحمر بعد الضغط في كارت النهاية — المعتمد: رمادي غامق #272727 بنص أبيض «تم الاشتراك ✓» + جرس أبيض، والفحص بقياس متوسط RGB في مستطيل الزرار بعد الضغط بعشر فريمات (gate.mjs).",
   "check": "qa/endcard_text.mjs --expect \"اشترك\"",
   "family": "gate_item",
   "frames_checked": null,
   "clip": "حلقة ١",
   "void_reason": "مش خطأ — «اشترك» أول ٠٫٥٥ ث ثم «تم الاشتراك ✓» + جرس: أنيميشن مقصود",
   "status": "active"
  },
  {
   "rule_id": "ERR-V-33",
   "group": "الفيديو والرندرة",
   "title": "نفس الكليب مرتين في نفس الحلقة",
   "pattern": {
    "kind": "phash_dedup",
    "target": "episode_shots",
    "require": "no clip repeated within one episode (incl. end-card background != hook clip)"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "20488159 في الهوك وفي الكارت · 8426053 في سطر ٨ وسطر ١٠ · حادثة ١٩ ديسمبر ٢٠٢٦: لقطات مكررة من حلقة v17e + تكرار جوه نفس الحلقة — الفحص بقى بصمة dHash لكل لقطة: أي hamming ≤ ١٠ جوه الحلقة أو ضد آخر ٥ حلقات = FAIL (gate.mjs --hashes).",
   "check": "python qa/python/repeat_check.py <episode_manifest> --within-episode",
   "family": "visual_manual",
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-34",
   "group": "الفيديو والرندرة",
   "title": "وش ابن آدم ظاهر في الكادر",
   "pattern": {
    "kind": "manual",
    "gate_step": "أي وش بشري واضح ولو لثانية = BLOCK؛ حالة الكليب الافتراضية «غير مفحوص» مش «آمن»"
   },
   "severity": "VOID",
   "source": "Library/errors.md",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "كليب 10505854: وشوش ظاهرة من ٢٫٦ ث، واتستخدم في حلقتين",
   "check": "frame review: clip + frame + seconds where the face appears",
   "family": "visual_manual",
   "frames_checked": null,
   "void_reason": "main طبّق قاعدة ١١ ديسمبر الملغية النهاردة — الرفض لازم يكون على مؤشر حسي مكتوب (قرار ٢٦٥)، و«فيه وش» أو «فيه ست» لوحدهم مش سبب رفض",
   "status": "active"
  },
  {
   "rule_id": "ERR-P-19",
   "group": "النشر والمنصات",
   "title": "شيت فريمات من غير بصمة الماستر",
   "pattern": {
    "kind": "gate_item",
    "gate": "شيت الفريمات لازم يحمل md5 الماستر + توقيت التوليد على الصورة نفسها"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "شيت اتبنى ٧:١٦:١٥ والماستر اتعدّل ٧:١٦:٣٠ — مراجعة على صورة قديمة",
   "check": "qa/framesheet.mjs --require master_md5,generated_at",
   "family": "process",
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-P-20",
   "group": "النشر والمنصات",
   "title": "كليب بيدخل البناء من غير تسجيل",
   "pattern": {
    "kind": "gate_item",
    "gate": "أي كليب يدخل الرندر لازم يكون متسجل «آمن» في Library/clips/allow-list.csv (md5 + canonical + aliases) وبصمة فريم أول من Library/shots-fingerprints.md؛ source_type: library-clip|stock|generated-still"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#P/20",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "٣ كليبات «آمنة» في حلقة مرفوضة بالعين: إيد ست بأظافر لمّاعة · إيد ست بأظافر مدببة · وشوش من ٢٫٦ ث",
   "check": "node qa/allowlist_gate.mjs --clips <list.txt|manifest.json> (المقارنة على md5 + المسار + الـaliases) · و`qa/gate.mjs` بيفحص **البصمات المحظورة** تلقائيًا من `qa/blocked-shots.json` (مسافة ≤ ١٢ = BLOCK) + **إضاءة نيون/وردية مشبعة > ٣٪ = WARN**",
   "family": "process",
   "status": "active"
  },
  {
   "rule_id": "ERR-P-21",
   "group": "النشر والمنصات",
   "title": "ناس في الكليب",
   "pattern": {
    "kind": "manual",
    "gate_step": "شخص أو اتنين صغيرين بدون ملامح = مسموح؛ ٣ أفراد أو أكتر = BLOCK؛ استثناء «رجالة بس واضحين» يتسجل سببه"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#P/21",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "1_mosque_trees: ٨ أفراد → مرفوض · 34_sunrise: شخص بعيد بلا وش → مسموح",
   "check": "frame review: count people per frame + evidence",
   "family": "visual_manual",
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-S-06",
   "group": "فحص اللقطات",
   "title": "اسم الكليب مش دليل على محتواه — مشهد ديني يتأكد من ٣ فريمات",
   "pattern": {
    "kind": "gate_item",
    "gate": "أي كليب اسمه بيوعد بمشهد ديني: ٣ فريمات على الأقل قبل التسجيل؛ الاسم مش دليل"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#S/6",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "city_mosques = كنيس يهودي (كيباه وتاليت) · mosque_chandelier = مطر على زجاج",
   "check": "frame review (>=3 frames) for any clip whose name promises a religious scene",
   "family": "visual_manual",
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-35",
   "group": "الهوية واللوجو",
   "title": "اللوجو SVG مرسوم في القالب بدل الملف الرسمي",
   "pattern": {
    "kind": "manual",
    "gate_step": "اللوجو لازم يكون الملف الرسمي logo_512.png — مش SVG مرسوم بالكود (قرار ٢٨٣)"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/35",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "zad-template ١.١.٢: Logo.jsx بيرسم دايرة ذهبية بكلمة «زاد» بالكود بدل تحميل logo_512.png — كل وكيل بيستخدم القالب بيطلع لوجو مخالف لقرار ١١٢/٢٣٨",
   "check": "grep Logo.jsx for inline SVG; assert the component loads logo_512.png from assets/branding",
   "family": "manual",
   "decision_ref": "قرار ٢٨٣",
   "status": "active"
  },
  {
   "rule_id": "ERR-T-24",
   "group": "النص والكابشن",
   "title": "كابشن ناقص كلمات عن التفريغ الفعلي للصوت",
   "pattern": {
    "kind": "manual",
    "gate_step": "كل كلمة في الترانسكريبت لازم تكون في الكابشن — مطابقة كلمة بكلمة مع الصوت (قاعدة أ، ١٩ ديسمبر ٢٠٢٦)"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#T/24",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "إسقاط «اليسير ورقة شفافة» · إسقاط «فيفض خاتم الورقة» · تحريف «فيتعجب» إلى «فاعجب» — حلقة «البطاقة»",
   "check": "diff transcript words against caption words; any missing or altered word = FAIL",
   "family": "transcript_vs_script",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-36",
   "group": "الفيديو والرندرة",
   "title": "لقطات ممنوعة في مشاهد يوم القيامة والرقائق",
   "pattern": {
    "kind": "manual",
    "gate_step": "ممنوع الستائر الرمادي · الطائرات · ناطحات السحاب الحديثة في مشاهد يوم القيامة والرقائق (قاعدة ب، ١٩ ديسمبر ٢٠٢٦)"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/36",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "لقطة ستارة رمادي أو طيارة أو برج حديث في مشهد رقائق = رفض، مش تفضيل",
   "check": "frame review of every shot in judgement-day / raqa'iq scenes against the banned list",
   "family": "manual",
   "decision_ref": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-37",
   "group": "الفيديو والرندرة",
   "title": "لقطة احتفال/مركب/ألعاب نارية على كلام عبادة أو دعاء",
   "pattern": {
    "kind": "manual",
    "gate_step": "اللقطة من فئة الجملة — ممنوع احتفال/مركب/ألعاب نارية على عبادة أو دعاء أو تواضع (قرار ٢٨٦)"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/37",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "«ليلة رأس السنة ٢٠٢٧ — الشيخ أمجد سمير»: لقطة مركب ترفيهي على كلام عبادة",
   "check": "classify sentence (عبادة/غفلة/احتفال/عذاب/دعاء) then check shot category matches",
   "family": "manual",
   "decision_ref": "قرار ٢٨٦",
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-38",
   "group": "الفيديو والرندرة",
   "title": "لقطة نهارية على كلام عن الليل أو قيام الليل",
   "pattern": {
    "kind": "manual",
    "gate_step": "الكلام عن الليل أو قيام الليل = لقطة ليل — ممنوع نهاري (قرار ٢٨٦)"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/38",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "نفس الحلقة: سبحة وبدلة رمادي في لقطة نهارية على كلام قيام الليل",
   "check": "day/night of shot vs day/night of spoken sentence",
   "family": "manual",
   "decision_ref": "قرار ٢٨٦",
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-T-25",
   "group": "النص والكابشن",
   "title": "جملة منطوقة بدون كابشن متزامن",
   "pattern": {
    "kind": "manual",
    "gate_step": "كل جملة منطوقة لازم كابشن متزامن — ممنوع جملة بدون كابشن (قرار ٢٨٦)"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#T/25",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "جملة الخاتمة في «ليلة رأس السنة ٢٠٢٧» نزلت بدون كابشن",
   "check": "every spoken sentence has a caption covering its time range",
   "family": "caption_present",
   "decision_ref": "قرار ٢٨٦",
   "status": "active"
  },
  {
   "rule_id": "ERR-A-21",
   "group": "الصوت",
   "title": "فجوة صامتة بين الهوك وكلام الشيخ أكبر من ٠٫٤ ث",
   "pattern": {
    "kind": "manual",
    "gate_step": "الفجوة الصامتة بين الهوك وكلام الشيخ ≤ ٠٫٤ ث (قرار ٢٨٦)"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#A/21",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "فراغ صامت ١٫٧ ث في «ليلة رأس السنة ٢٠٢٧»",
   "check": "measure silence gap between hook end and sheikh speech start; > 0.4s = FAIL",
   "family": "manual",
   "decision_ref": "قرار ٢٨٦",
   "status": "active"
  },
  {
   "rule_id": "ERR-A-22",
   "group": "الصوت",
   "title": "ماستر مش على −١٤ LUFS / −١٫٥ dBTP",
   "pattern": {
    "kind": "manual",
    "gate_step": "قياس الماستر النهائي: −١٤ LUFS (±٠٫٣) والذروة ≤ −١٫٥ dBTP — أي رقم تاني = FAIL (قرار ٢٢٣ · ٢٧٨)"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#A/22",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "الخلوة v3.3 −16.8 LUFS · رأس السنة v17b −16.0 LUFS · الصحبة v3.1 −14.7 LUFS وبيك −3.8 dBTP — التلاتة اتحاددوا لاسلام كده ومش على المواصفة",
   "check": "ffmpeg loudnorm/ebur128 on the final master; FAIL if integrated LUFS outside −14±0.3 or true peak > −1.5 dBTP",
   "family": "manual",
   "decision_ref": "قرار ٢٢٣ · ٢٧٨",
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-T-26",
   "group": "النص والكابشن",
   "title": "كابشن على بوكس أسود أو الكلمة المنطوقة مش ذهبية",
   "pattern": {
    "kind": "bbox",
    "target": "caption_region",
    "require": "no opaque/translucent panel behind the caption text (decision 327 — بيلغي ٢٣٣) AND the spoken word filled #E8C15A (decision 327 · 216)"
   },
   "severity": "BLOCK",
   "source": "Library/checklist.md#28 (قرار ٣٢٧ — بيلغي ٢٣٣) + spec-zad-style-v1.md سطر ٩٢/١٠٥",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "الكابشن المعتمد: Cairo Black ٧٨ أبيض #FFFFFF + Stroke ٤–٥px + ظل ناعم، والكلمة المنطوقة ذهبي #E8C15A، من غير أي بوكس خلف النص (قرار ٣٢٧ يلغي ٢٣٣)",
   "check": "python qa/python/caption_style.py <frame|video> — يكشف بوكس معتم خلف النص ونسبة الذهبي #E8C15A في نطاق الكابشن",
   "family": "caption_specific",
   "decision_ref": "قرار ٣٢٧ · ٢١٦ (٢٣٣ ملغي)",
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-39",
   "group": "الفيديو والرندرة",
   "title": "خلفية كارت النهاية سوداء سادة أو سؤال القفلة مش مطابق للمانيفست",
   "pattern": {
    "kind": "manifest_required",
    "target": "manifest.end_card",
    "require": "end-card background not solid #000 (dark_frac>0.85 AND lum_std<12) AND closing_question == manifest.closing_question (non-empty)"
   },
   "severity": "BLOCK",
   "source": "أمر الـmain ١٩ ديسمبر ٢٠٢٦ ٤:١٣ م (بنص اسلام) · قالب ٢٢٠",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "كارت بخلفية سوداء سادة = BLOCK؛ وكارت نصّه مش نص سؤال القفلة اللي في مانيفست الحلقة = BLOCK",
   "check": "python qa/python/endcard_manifest.py <card_frame> <episode_manifest.json> — FAIL لو الخلفية سادة أو المانيفست مفيهوش closing_question",
   "family": "gate_item",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-A-23",
   "group": "الصوت",
   "title": "ترحيل بين تفريغ الماستر الفعلي وملف الـSRT أكبر من ٠٫٥ ث",
   "pattern": {
    "kind": "transcript_diff",
    "target": "master_transcript_vs_srt",
    "require": "max |asr_start - srt_start| <= 0.5s per matched cue (ASR generated by the gate itself, never trusted from the written timings)"
   },
   "severity": "BLOCK",
   "source": "أمر الـmain ١٩ ديسمبر ٢٠٢٦ ٤:١٣ م (بنص اسلام) · قرار ١٠٥ (SRT عربي إلزامي)",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "SRT مكتوب بتوقيتات مش من الماستر النهائي — البوابة تفرّغ الماستر بنفسها وتقارن، مش تثق بالمكتوب",
   "check": "python qa/python/srt_desync.py <master.mp4> <file.srt> — FAIL لو أقصى فرق بداية > ٠٫٥ ث",
   "family": "transcript_vs_script",
   "decision_ref": "قرار ١٠٥",
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-P-22",
   "group": "النشر والمنصات",
   "title": "الرفع على فيسبوك من جلسة IP أمريكي بدل مصري",
   "pattern": {
    "kind": "gate_item",
    "gate": "قبل أي رفع على أي منصة: قِس الـIP من جوّه المتصفح نفسه (مش من إعدادات البروكسي) وسجّل البلد في تقرير التسليم — البلد لازم EG، وإلا BLOCK"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#P/22",
   "date": "١٩ ديسمبر ٢٠٢٦",
   "example": "جلسة إدارة صفحة فيسبوك (config-h) كانت ببروفايل شخصي + IP أمريكي (نيويورك، Comcast AS7922)، فكل ريل فيسبوك نزل من الجلسة دي خرج من أمريكا مش من مصر — آخرها ريل «الصدقة» ١٩ ديسمبر ٧:٠٠ ص. اتكشف ١٩ ديسمبر ٩:٣١ م والنشر اتوقف.",
   "check": "qa/python/gate.py: قراءة IP من داخل جلسة المتصفح (ipify/ipinfo) وتسجيل البلد في تقرير التسليم — بلد ≠ EG = BLOCK",
   "family": "process",
   "decision_ref": "قرار ١٣٨ (مسار الـIP المصري) · ٢٨٢",
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-40",
   "group": "الفيديو والرندرة",
   "title": "بصمة الشكل عدّت شوت بنفسجي من زاوية تانية — البصمة لوحدها مش كفاية",
   "pattern": {
    "kind": "gate_item",
    "gate": "فحص ألوان HSV مستقل في qa/gate.mjs: hue ٢٧٠–٣٤٠ · تشبّع > ٠٫٢ · سطوع > ٧٠ · وسط الفريم · FAIL > ٤٪ · WARN ١–٤٪"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/40",
   "date": "٢٠ ديسمبر ٢٠٢٦",
   "example": "ماستر «الأيام البيض»: مسجد سليمية بإضاءة بنفسجية عند ٦٫٧٣–٩٫٧٧ ث. قائمة الحظر ما مسكتوش لأن مسافة dHash = ١٩ أكبر من حد ١٢ (زاوية تانية لنفس المسجد). اتكشف ببند الألوان الجديد: FAIL ١٦٫٧٪ @٤٣ ث على v17e · FAIL ١٤٫٧٪ @٩ ث على ماستر الأيام البيض. الشوت اتبدّل بجامع عثماني دافئ، ٩١ فريم مطابقة.",
   "check": "qa/gate.mjs — بند «إضاءة نيون/وردية مشبعة»: HSV hue ٢٧٠–٣٤٠ + تشبّع > ٠٫٢ + سطوع > ٧٠ على وسط الفريم؛ > ٤٪ FAIL · ١–٤٪ WARN (كوميت 2819f92)",
   "family": "gate_item",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-41",
   "group": "الفيديو والرندرة",
   "title": "بوابة قاست الزرار في لحظة تلاشي الكارت فطلعت لون مختلط — FAIL كاذب على كارت سليم",
   "pattern": {
    "kind": "gate_item",
    "gate": "العيّنة تتاخد على هضبة لون مستقرة (فرق ≤ ١٢ بين القراءات المتتالية) بعد ما الكارت يستقر، والضغط = آخر قفزة لون بتهبط على رمادي ٤٠–٨٠ — مش أي لحظة جوّه التلاشي"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/41",
   "date": "٢٠ ديسمبر ٢٠٢٦",
   "example": "تشغيل «الأيام البيض» ٢٠ ديسمبر: تيك توك وفيسبوك طلعوا FAIL على بند «الزرار بعد الضغط» بـ#11181f و#112d4a→#114687 — دي ألوان مختلطة بين الخلفية والزرار لأن العيّنة وقعت في تلاشي فتح الكارت (٢٩٫٧٧→٣٠٫٣). القياس في نفس الصندوق بعد الاستقرار: #373939 عند ٣٢٫٠–٣٢٫٦ في الأربع منصات.",
   "check": "qa/gate.mjs: كشف الضغط من آخر الفيديو لورا = آخر قفزة لون ≥ ٢٥ بتهبط على هضبة رمادية ٤٠–٨٠ مستقرة (فرق ≤ ١٢)، ولو العيّنة وقعت على منحدر تتقدّم لحد ما تستقر",
   "family": "assumes_one_shape",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-42",
   "group": "الفيديو والرندرة",
   "title": "WARN تكرار مقبول — البصمة بتقيس ضد حلقة غير منشورة",
   "pattern": {
    "kind": "gate_item",
    "gate": "WARN التكرار (٧–١٢) مقبول لو الحلقة المرجعية مش منشورة — يتكتب السبب في التقرير ومش يتغير الشوت"
   },
   "severity": "ARCHIVE",
   "source": "Library/errors.md#V/42",
   "date": "٢٠ ديسمبر ٢٠٢٦",
   "example": "نسختا تيك توك وفيسبوك لماستر «الأيام البيض»: WARN تكرار بمسافة ١٠ ضد شوت في v17e عند ٨٫٣ ث. v17e عمره ما اتنشر، فالجمهور مش شايفه — مفيش تكرار في نظر حد. استثناء قبله main ٢٠ ديسمبر ٢٠٢٦، ٩:٥١ ص.",
   "check": "qa/gate.mjs — WARN ٧–١٢ محتاج فحص بصري؛ الاستثناء: المرجع غير منشور = يتسجل في التقرير ومش يتغير الشوت",
   "family": "duplicate_shot",
   "decision_ref": null,
   "frames_checked": null,
   "status": "accepted"
  },
  {
   "rule_id": "ERR-V-43",
   "group": "الفيديو والرندرة",
   "title": "بند كشف الأرقام بيفحص الأرقام الإنجليزية بس — العربية-الهندية بتعدّي",
   "pattern": {
    "kind": "gate_item",
    "gate": "كشف الأرقام لازم يغطي [0-9٠-٩۰-۹] مع استثناء التواريخ الهجرية والميلادية — رقم عربي-هندي في الكابشن مش معناه إن الفحص عدّى"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/43",
   "date": "٢٠ ديسمبر ٢٠٢٦",
   "example": "كابشن «الأيام البيض» فيه «٢٢ و٢٣ و٢٤ ديسمبر ٢٠٢٦» و«١٣–١٥ رجب» بأرقام عربي-هندي، وبند «مفيش رقم حديث» طلع PASS وهو بيدوّر على \\d الإنجليزي بس. النتيجة سليمة بالحظ مش بالفحص — البند بيقول PASS وهو مش قادر يشوف.",
   "check": "qa/gate.mjs — بند «مفيش رقم حديث»: يستخدم [0-9٠-٩۰-۹] بدل \\d، ويستثني صيغ التاريخ (هجري/ميلادي) قبل الحكم",
   "family": "gate_item",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-44",
   "group": "الفيديو والرندرة",
   "title": "بند النيون بيقيس على مستطيل الزرار وبيعاقب تدرج المنصة الرسمي",
   "pattern": {
    "kind": "gate_item",
    "gate": "فحص النيون يستثني مستطيل الزرار — تدرج المنصة الرسمي (زرار إنستجرام) مش إضاءة صناعية"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/44",
   "date": "٢٠ ديسمبر ٢٠٢٦",
   "example": "ماستر إنستجرام «الأيام البيض»: WARN نيون 3.5% عند ٣٠–٣١ ث، وكل البكسل البنفسجي في صندوق واحد x ٤٩٢–٧٦٢ · y ١١٤٦–١٢٤٢ = زرار «متابعة» بتدرج إنستجرام الرسمي. نفس الزرار عدّى كـ«تدرج دافئ» #f0a369 عند ٣١٫٧٥ ث. البند بيقبل طرف الزرار ويرفض طرفه التاني في نفس الفريم.",
   "check": "qa/gate.mjs — بند النيون: استثناء مستطيل الزرار (من --button-rect أو الأوتو-ديتكت) من منطقة الفحص",
   "family": "assumes_one_shape",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-45",
   "group": "الفيديو والرندرة",
   "title": "فحص التكرار بيقارن ضد نسخ غير منشورة — WARN مسافة صفر على نفس الحلقة",
   "pattern": {
    "kind": "gate_item",
    "gate": "فحص التكرار يقارن ضد آخر ٥ حلقات منشورة بس — أي نسخة غير منشورة تتنحّى من ملف المرجع"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/45",
   "date": "٢٠ ديسمبر ٢٠٢٦",
   "example": "v17g طلع WARN تكرار بمسافة ٠ مع v17e — وv17e هو نفس الحلقة قبل التعديل وعمره ما اتنشر. البند بيقارن ضد «آخر ٥ حلقات» من غير ما يسأل هي منشورة ولا لأ. الدرس المشترك: بند بيفترض شكل واحد وبيكسر على أي شكل تاني (ERR-V-41 · V-44 · V-45/46).",
   "check": "qa/clip-hashes.json + qa/gate.mjs — ملف المرجع يستثني كل نسخة غير منشورة قبل المقارنة",
   "family": "assumes_one_shape",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-46",
   "group": "الفيديو والرندرة",
   "title": "أوتو-ديتكت الزرار بيفشل لو نافذة الأحمر قصيرة — FAIL كاذب",
   "pattern": {
    "kind": "gate_item",
    "gate": "لو مفيش أحمر ملحوظ، متفترضش إن مفيش زرار — حدّد حالة الزرار من موقعه في الكارت مش من طول نافذة الأحمر"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/46",
   "date": "٢٠ ديسمبر ٢٠٢٦",
   "example": "كارت v17g الأحمر ٢١ فريم بس (٠٫٧ ث)؛ البوابة ما لقتش أحمر فراحت على الحالة الرمادية وطلعت FAIL كاذب. اشتغل بـ--click-at 52.0 وعدّى. الدرس المشترك: بند بيفترض شكل واحد وبيكسر على أي شكل تاني (ERR-V-41 · V-44 · V-45/46).",
   "check": "qa/gate.mjs — كشف الزرار: نافذة أولى من الكارت + الحالة من الموقع، مش من طول الأحمر",
   "family": "assumes_one_shape",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-47",
   "group": "الفيديو والرندرة",
   "title": "المسار اليدوي --click-at بيرمي استثناء بدل ما يقيس — tFirstGray فاضي",
   "pattern": {
    "kind": "gate_item",
    "gate": "أي مسار بياخد توقيت يدوي (--click-at) لازم يشتق حالة الزرار من اللون نفسه مش من وقت التحول — غياب tFirstGray مش سبب لاستثناء"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/47",
   "date": "٢٠ ديسمبر ٢٠٢٦",
   "example": "تشغيل البوابة بـ--click-at: بند الزرار بعد الضغط بيرمي «Cannot read properties of null (reading 'toFixed')» لأن tFirstGray بيفضل null لما التوقيت يدوي. البند مش بيرجّع FAIL — بيرمي error، وأي سكربت بيشغّل البوابة ممكن ياخد الاستثناء كـ«مفيش نتيجة» ويحط حكم تاني مكانه. المسار اليدوي هو المستخدم لكل منصة غير يوتيوب.",
   "check": "qa/gate.mjs — فرع الزرار: لو clickAt موجود، اشتق الحالة واللون من العيّنة نفسها، ومتطبعش أي حقل من tFirstGray من غير فحص null",
   "family": "assumes_one_shape",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-48",
   "group": "الفيديو والرندرة",
   "title": "حد التكرار ٦ بيعدّي نفس اللقطة من زاويتين — بصمة فريم واحد مش كفاية",
   "pattern": {
    "kind": "gate_item",
    "gate": "حد «نفس اللقطة» ١٨ (بلوك) وحد «نفس الفريم» ٦، والفحص ياخد ٣ فريمات من كل لقطة (أول · وسط · آخر) ويقارن أقل مسافة — لو أي واحد منهم تحت الحد دي نفس اللقطة"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/48",
   "date": "٢٠ ديسمبر ٢٠٢٦",
   "example": "v17g يوتيوب: لقطة عند ١٧ ث ولقطة عند ٤٨ ث — نفس الراجل بنفس الكوفية ونفس وضع الإيد ونفس الإضاءة، والفرق كادر أوسع مقابل كروب أقرب. dHash بينهم ١٢ (قياسي؛ main قاس ١٣) فعدّت البوابة كإنها لقطة جديدة. الدرس: بصمة الفريم الواحد مش كافية لحكم على لقطة متحركة — أول فريم من زاوية تانية ممكن يبعد.",
   "check": "qa/gate.mjs — بند التكرار: ٣ فريمات لكل لقطة (أول · وسط · آخر) وأقل مسافة هي الحكم؛ حد ١٨ لنفس اللقطة و٦ لنفس الفريم",
   "family": "assumes_one_shape",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-A-24",
   "group": "الصوت",
   "title": "كلمة اتنطقت غلط في الصحبة — «بتمشي» — اتكشفت بأذن اسلام بعد التسليم",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة سماعية للكلام المنطوق كلمة بكلمة من الماستر النهائي، وتدوين أي كلمة ليها أكتر من نطق، وتشكيلها على الكلمة بس قبل التسليم"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#A/24",
   "date": "٢٠ ديسمبر ٢٠٢٦",
   "example": "اسلام سمع «الصحبة» بأذنه بعد التسليم وقال إن في كلمة في «اللي بتمشي معاهم» بتنطق غلط. السطر محروق في الماستر بدون أي تشكيل: «وإنت بتاخد من اللي بتمشي معاهم» (٦٫٢٠–٨٫٧٠ ث) — فالصوت خمّن القراءة. «بتمشي» بدون تشكيل تتحمل تلاتة: بِتِمْشِي (الصح) · بِتْمَشِّي (بشدّة = تخلّي حد يمشي) · بَتَمْشي (بفتحة = هي بتمشي). التصييد كان لازم يحصل بالأذن قبل التسليم، مش بعده.",
   "check": "سماع الماستر كلمة بكلمة قبل أي تسليم + أي كلمة ليها احتمالين تتكتب بتشكيل على الكلمة بس (مش السطر كله — التشكيل الكامل بيعمل الصوت متقطع) + الكلمة المشتبه فيها تتبعت لاسلام بالنص والتوقيت قبل التسليم",
   "family": "process",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-V-49",
   "group": "الفيديو والرندرة",
   "title": "إعدادات البناء بتتمسح مع /tmp — صوت الحلقة ورقم إصداره لازم يتسجلوا في المانيفست",
   "pattern": {
    "kind": "manual",
    "gate_step": "قبل التسليم: المانيفست لازم يحتوي اسم الصوت + رقم إصداره + مسار نصوص الحلقة وملفات الصوت المستخدمة — وإلا الحلقة مش جاهزة لأي إعادة تسجيل لسطر"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#V/49",
   "date": "٢٠ ديسمبر ٢٠٢٦",
   "example": "«الصحبة» اتبنت في /tmp/gen/YOM (cues.json + قطع الكابشن + sh_voice.wav) والمجلد اتمسح، فمفيش أي سجل لاسم الصوت اللي اتسجلت بيه ولا لإصداره — ولما احتجنا نعيد تسجيل سطر واحد مكانش قدامنا غير تخمين. ولا spec ولا مانيفست في /tmp/gen فيه حقل صوت، والفحص الصوتي طلع تعادل (Sadaltager 0.931 مقابل Alnilam 0.930) يعني مش دليل.",
   "check": "المانيفست يتكتب فيه: الصوت + إصداره + النص المستخدم + ملفات الصوت + مسار مجلد البناء، ويتحفظ جوه /downloads/ep_<الحلقة>/ مش في /tmp",
   "family": "manifest",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-A-25",
   "group": "الصوت",
   "title": "محرك الصوت اتغير بين ١٩ و٢٠ ديسمبر — كل التوليد الجديد أغمق ٧–٨ dB في ٦–١٠ كيلو",
   "pattern": {
    "kind": "manual",
    "gate_step": "قبل أي إعادة تسجيل سطر: قِس طيف الملف الجديد مقابل الماستر على الباندات (0-300 · 300-1k · 1-3k · 3-6k · 6-10k · 10-14k) نسبةً لباند الصوت الأساسي، وأي فرق أكتر من ٢ dB يتعوّض بـEQ قبل اللحمة"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#A/25",
   "date": "٢٠ ديسمبر ٢٠٢٦",
   "example": "إعادة تسجيل سطر «بتمشي» في «الصحبة» بصوت Sadaltager: الملف الجديد (٢٤ كيلو مونو، نفس أداة كل التسجيلات) طلع أغمق من تسجيلات ١٩ ديسمبر — ٦–١٠ كيلو ناقص ٥–٩ dB و١٠–١٤ كيلو ناقص ٦–٩ dB. التلاتة اللي اتجربوا (الإعدادات الرسمية · بدون كلام مايك · بزيادة «واضح بهوا») طلعوا نفس الدرجة، فالمشكلة في إصدار المحرك مش في الـinstructions. الجهارة والسرعة متطابقتين — الفرق في الـtilt بس. التعويض اللي رجّع كل الباندات جوّه ٢ dB: +٤٫٥ تحت ٢٠٠ هرتز · +٣٫٦ عند ٤ كيلو · +٨٫٣ عند ٧ · +١٣٫٢ عند ١١ وفوق. مفيش hiss بعد التعويض (السكتة −73.0 → −73.5 dB).",
   "check": "قياس tilt على ٦ باندات قبل أي لحمة + تعويض EQ لحد ما كل باند يبقى جوّه ٢ dB من الماستر + فحص hiss في السكتات + فحص True Peak",
   "family": "process",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-A-26",
   "group": "الصوت",
   "title": "ملف TTS سليم الشكل بيسقط شطر كامل من النص الديني — «وَرَبُّ الْأَرْضِ» من البخاري ٦٣٤٦",
   "pattern": {
    "kind": "manual",
    "gate_step": "قبل استخدام أي ملف TTS لنص ديني (آية/حديث/ذكر): تفريغ آلي للملف + مطابقة كلمة بكلمة بالنص المشكول + مقارنة عدد الكلمات؛ أي كلمة ساقطة أو مغيّرة = الملف يترفض"
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#A/26",
   "date": "٢٠ ديسمبر ٢٠٢٦",
   "example": "«دعاء الكرب»: تسريع الإيقاع على نص مشكول طلّع ملف ٦٫٤ ث بدل ٩٫٤٤ — الطول والجهارة مطابقين ومعقولين والكارت مكتوب صح، لكن التفريغ طلع «لا إله إلا الله رب السماوات ورب العرش الكريم»: «وَرَبُّ الْأَرْضِ» سقط بالكامل. القياس الصوتي (مدة/جهارة/True Peak) عدّى الملف؛ التفريغ هو اللي كشفه.",
   "check": "تفريغ آلي (qa/python/transcribe.py) + مطابقة كلمة بكلمة بالنص المشكول + عدد الكلمات؛ أي اختلاف = FAIL",
   "family": "transcript_vs_script",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-I-15",
   "group": "الهوية واللوجو",
   "title": "كارت نهاية مخالف عدّى بند الكارت في البوابة — البوابة مش بتقيس اللوجو ولا نوع الخلفية/التعتيم ولا سطر الوعد",
   "pattern": {
    "kind": "manual",
    "gate_step": "مقترح — **مش مفعّل في qa/gate.mjs** (بانتظار قرار main). على كارت النهاية التلاتة دول: (١) صفر مكوّن لوجو في المنطقة العلوية، (٢) متوسط إضاءة الخلفية = ٦٤٪ من الأصل (تعتيم ٣٦٪) على مسجد محايد مغبش، (٣) نص سطر الوعد مطابق حرفيًا «ليصلك زاد جديد كل يوم» و«باستمرار» ملغي. لحد التفعيل: مراجعة بشرية على فريم الكارت."
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#I/15",
   "date": "٢٠ ديسمبر ٢٠٢٦",
   "example": "وكيل البناء طلّع كارت نهاية فيه لوجو، وخلفية مش مطابقة للمواصفة، وسطر وعد بصيغة ملغية — وعدّى بند الكارت في البوابة ١٨/١٨. السبب: بند الكارت الحالي بيقيس لون الزرار وتوقيته والـfade بس، ومش بيقيس التلاتة دول خالص.",
   "check": "human review على فريم الكارت لحد ما البند الآلي يتفعّل بقرار من main",
   "family": "end_card_spec",
   "decision_ref": null,
   "frames_checked": null,
   "status": "active"
  },
  {
   "rule_id": "ERR-C-12",
   "group": "المحتوى والشرع",
   "title": "سيلويت امرأة بلبس قصير (ذراع وساق مكشوفة) عدّى البوابة في B-roll عند 00:07.0–00:07.5 خلف كينيتك «علشان فيه حاجة» — البوابة مش بتفحص محتوى اللقطات أصلاً",
   "pattern": {
    "kind": "manual",
    "gate_step": "مقترح — **مش مفعّل بالكامل**: (أ) آلي ممكن: أي لقطة في `qa/blocked-shots.json` ببصمة dHash ٢٥٦-بت تتقارن مع فريمات المخرج (موجود بـ٦٤-بت — يترقّى) · (ب) آلي ممكن: أي صف في `Library/clips/registry.csv` حالته BLOCK يتوقف التسليم لو اسمه/بصمته ظهرت في `--source-map` · (ج) **مستحيل يتأتمت**: الحكم على محتوى لقطة جديدة أول مرة (لبس/سيلويت/رمز) — مراجعة بصرية بشرية إلزامية قبل دخول السجل."
   },
   "severity": "BLOCK",
   "source": "Library/errors.md#C/12",
   "status": "active",
   "date": "٢١ ديسمبر ٢٠٢٦",
   "decision_ref": "362",
   "example": "بروفة ULTRA Cinema v2 عند 00:07.0–00:07.5: سيلويت امرأة بلبس قصير (ذراع وساق مكشوفة) بتفتح ستارة شباك، ورا الكينيتك «علشان فيه حاجة»",
   "check": "مراجعة بصرية بشرية إلزامية لكل لقطة B-roll جديدة قبل دخول السجل + مطابقة البصمات آليًا بعد كده",
   "family": "manual",
   "frames_checked": "manual"
  },
  {
   "rule_id": "ERR-V-50",
   "group": "الفيديو والرندرة",
   "title": "[00:00.0–00:02.5] كارت الهوك الزجاجي: ٤–٦ كلمات، ٢٫٥ ث بالظبط",
   "pattern": {
    "kind": "manual",
    "gate_step": "افتح أول ٢٫٥ ث: الكارت زجاجي · عدد الكلمات ٤–٦ · يقف عند ٢٫٥ ث (قرار ٣١٤)."
   },
   "severity": "BLOCK",
   "source": "مراجعة اسلام لحلقة «١١:٥٩» v8 — ٢١ ديسمبر ٢٠٢٦ (تليجرام عبر main)",
   "date": "٢١ ديسمبر ٢٠٢٦",
   "example": "[00:00.0–00:02.5] كارت هوك زجاجي ٤–٦ كلمات ٢٫٥ ث",
   "check": "مراجعة بصرية على الفريم المذكور بالتوقيت — مفيش «قريب كفاية»",
   "family": "الفيديو",
   "decision_ref": "314",
   "frames_checked": "",
   "status": "active"
  },
  {
   "rule_id": "ERR-V-51",
   "group": "الفيديو والرندرة",
   "title": "[00:04.0] لافتة «HOTEL» ظاهرة في الكادر — مش مقصودة",
   "pattern": {
    "kind": "manual",
    "gate_step": "شوف الفريم عند 00:04.0: أي لافتة/كلمة أجنبية في الكادر = FAIL (نص لاتيني غير مقصود)."
   },
   "severity": "BLOCK",
   "source": "مراجعة اسلام لحلقة «١١:٥٩» v8 — ٢١ ديسمبر ٢٠٢٦ (تليجرام عبر main)",
   "date": "٢١ ديسمبر ٢٠٢٦",
   "example": "[00:04.0] لافتة «HOTEL»",
   "check": "مراجعة بصرية على الفريم المذكور بالتوقيت — مفيش «قريب كفاية»",
   "family": "الفيديو",
   "decision_ref": "",
   "frames_checked": "",
   "status": "active"
  },
  {
   "rule_id": "ERR-V-52",
   "group": "الفيديو والرندرة",
   "title": "[00:10–00:23] و[00:30–00:41] تمييز السطر المنطوق ١٠٠٪ والباقي ٥٥–٦٠٪",
   "pattern": {
    "kind": "manual",
    "gate_step": "قِس شدة/سطوع الكابشن: السطر المنطوق ١٠٠٪، غير المنطوق ٥٥–٦٠٪ — مفيش سطرين بنفس الشدة."
   },
   "severity": "BLOCK",
   "source": "مراجعة اسلام لحلقة «١١:٥٩» v8 — ٢١ ديسمبر ٢٠٢٦ (تليجرام عبر main)",
   "date": "٢١ ديسمبر ٢٠٢٦",
   "example": "[00:10–00:23] + [00:30–00:41] تمييز السطر المنطوق ١٠٠٪ والباقي ٥٥–٦٠٪",
   "check": "مراجعة بصرية على الفريم المذكور بالتوقيت — مفيش «قريب كفاية»",
   "family": "الفيديو",
   "decision_ref": "",
   "frames_checked": "",
   "status": "active"
  },
  {
   "rule_id": "ERR-V-53",
   "group": "الفيديو والرندرة",
   "title": "[00:29.0–00:29.5] «شايفة.» لازم تبقى «شايفاه.»",
   "pattern": {
    "kind": "manual",
    "gate_step": "اقرا الكلمة على الشاشة وطابقها مع النص المعتمد — «شايفة» ≠ «شايفاه»."
   },
   "severity": "BLOCK",
   "source": "مراجعة اسلام لحلقة «١١:٥٩» v8 — ٢١ ديسمبر ٢٠٢٦ (تليجرام عبر main)",
   "date": "٢١ ديسمبر ٢٠٢٦",
   "example": "[00:29.0–00:29.5] «شايفة.»←«شايفاه.»",
   "check": "مراجعة بصرية على الفريم المذكور بالتوقيت — مفيش «قريب كفاية»",
   "family": "الفيديو",
   "decision_ref": "",
   "frames_checked": "",
   "status": "active"
  },
  {
   "rule_id": "ERR-V-54",
   "group": "الفيديو والرندرة",
   "title": "[00:29.0–00:29.5] بوكس الحديث ظاهر فاضي",
   "pattern": {
    "kind": "manual",
    "gate_step": "أي بوكس حديث/اقتباس لازم يكون فيه نص — بوكس فاضي = FAIL."
   },
   "severity": "BLOCK",
   "source": "مراجعة اسلام لحلقة «١١:٥٩» v8 — ٢١ ديسمبر ٢٠٢٦ (تليجرام عبر main)",
   "date": "٢١ ديسمبر ٢٠٢٦",
   "example": "[00:29.0–00:29.5] بوكس حديث فاضي",
   "check": "مراجعة بصرية على الفريم المذكور بالتوقيت — مفيش «قريب كفاية»",
   "family": "الفيديو",
   "decision_ref": "",
   "frames_checked": "",
   "status": "active"
  },
  {
   "rule_id": "ERR-V-55",
   "group": "الفيديو والرندرة",
   "title": "[00:30–00:39] خلفية مكتب أبيض/AirPods — مش من عالم الحلقة",
   "pattern": {
    "kind": "manual",
    "gate_step": "راجع الخلفية: أي عنصر حديث (مكتب أبيض · AirPods) في حلقة تاريخية = FAIL."
   },
   "severity": "BLOCK",
   "source": "مراجعة اسلام لحلقة «١١:٥٩» v8 — ٢١ ديسمبر ٢٠٢٦ (تليجرام عبر main)",
   "date": "٢١ ديسمبر ٢٠٢٦",
   "example": "[00:30–00:39] خلفية مكتب أبيض/AirPods",
   "check": "مراجعة بصرية على الفريم المذكور بالتوقيت — مفيش «قريب كفاية»",
   "family": "الفيديو",
   "decision_ref": "",
   "frames_checked": "",
   "status": "active"
  },
  {
   "rule_id": "ERR-V-56",
   "group": "الفيديو والرندرة",
   "title": "[00:42–00:45] الكابشن محتاج scrim + stroke — مش واضح على الخلفية",
   "pattern": {
    "kind": "manual",
    "gate_step": "قِس التباين: الكابشن على خلفية مشغولة لازم يكون عليه scrim + stroke؛ غيابهم = FAIL."
   },
   "severity": "BLOCK",
   "source": "مراجعة اسلام لحلقة «١١:٥٩» v8 — ٢١ ديسمبر ٢٠٢٦ (تليجرام عبر main)",
   "date": "٢١ ديسمبر ٢٠٢٦",
   "example": "[00:42–00:45] scrim+stroke على الكابشن",
   "check": "مراجعة بصرية على الفريم المذكور بالتوقيت — مفيش «قريب كفاية»",
   "family": "الفيديو",
   "decision_ref": "",
   "frames_checked": "",
   "status": "active"
  },
  {
   "rule_id": "ERR-V-57",
   "group": "الفيديو والرندرة",
   "title": "[00:52.5–00:53.5] كلمة «تعليق» لازم تظهر كاملة — مش مقصوصة",
   "pattern": {
    "kind": "manual",
    "gate_step": "افتح الفريم: أي كلمة مقصوصة عند حرف = FAIL."
   },
   "severity": "BLOCK",
   "source": "مراجعة اسلام لحلقة «١١:٥٩» v8 — ٢١ ديسمبر ٢٠٢٦ (تليجرام عبر main)",
   "date": "٢١ ديسمبر ٢٠٢٦",
   "example": "[00:52.5–00:53.5] كلمة «تعليق» كاملة",
   "check": "مراجعة بصرية على الفريم المذكور بالتوقيت — مفيش «قريب كفاية»",
   "family": "الفيديو",
   "decision_ref": "",
   "frames_checked": "",
   "status": "active"
  },
  {
   "rule_id": "ERR-V-58",
   "group": "الفيديو والرندرة",
   "title": "[00:54.0–00:57.5] كارت النهاية: سطر «ليصلك» فوق الزرار",
   "pattern": {
    "kind": "manual",
    "gate_step": "راجع ترتيب الكارت: «ليصلك زاد جديد كل يوم» فوق زرار الاشتراك، مش تحته."
   },
   "severity": "BLOCK",
   "source": "مراجعة اسلام لحلقة «١١:٥٩» v8 — ٢١ ديسمبر ٢٠٢٦ (تليجرام عبر main)",
   "date": "٢١ ديسمبر ٢٠٢٦",
   "example": "[00:54.0–00:57.5] ترتيب كارت النهاية (سطر «ليصلك» فوق الزرار)",
   "check": "مراجعة بصرية على الفريم المذكور بالتوقيت — مفيش «قريب كفاية»",
   "family": "الفيديو",
   "decision_ref": "",
   "frames_checked": "",
   "status": "active"
  },
  {
   "rule_id": "ERR-V-59",
   "group": "الفيديو والرندرة",
   "title": "[00:54.0–00:57.5] زرار «ابعته لحد بتحبه» بدون أيقونة",
   "pattern": {
    "kind": "manual",
    "gate_step": "الزرار نص بس — أي أيقونة جواه = FAIL."
   },
   "severity": "BLOCK",
   "source": "مراجعة اسلام لحلقة «١١:٥٩» v8 — ٢١ ديسمبر ٢٠٢٦ (تليجرام عبر main)",
   "date": "٢١ ديسمبر ٢٠٢٦",
   "example": "[00:54.0–00:57.5] زرار «ابعته لحد بتحبه» بدون أيقونة",
   "check": "مراجعة بصرية على الفريم المذكور بالتوقيت — مفيش «قريب كفاية»",
   "family": "الفيديو",
   "decision_ref": "",
   "frames_checked": "",
   "status": "active"
  },
  {
   "rule_id": "ERR-V-60",
   "group": "الفيديو والرندرة",
   "title": "[00:54.0–00:57.5] يوتيوب: «تم الاشتراك ✓» رمادي + الجرس بعد ١٫٥ ث",
   "pattern": {
    "kind": "manual",
    "gate_step": "على نسخة يوتيوب: حالة الزرار بعد الضغط رمادية (قاعدة لون الزرار) · الجرس يظهر بعد ١٫٥ ث، مش مع الزرار."
   },
   "severity": "BLOCK",
   "source": "مراجعة اسلام لحلقة «١١:٥٩» v8 — ٢١ ديسمبر ٢٠٢٦ (تليجرام عبر main)",
   "date": "٢١ ديسمبر ٢٠٢٦",
   "example": "[00:54.0–00:57.5] يوتيوب رمادي «تم الاشتراك ✓» + جرس بعد ١٫٥ ث",
   "check": "مراجعة بصرية على الفريم المذكور بالتوقيت — مفيش «قريب كفاية»",
   "family": "الفيديو",
   "decision_ref": "",
   "frames_checked": "",
   "status": "active"
  },
  {
   "rule_id": "ERR-V-61",
   "group": "الفيديو والرندرة",
   "title": "زحف الكابشن: طبقة الكابشن مبنية بـconcat بمدد مقرّبة بدل فريم-بفريم — الخطأ بيتراكم خطيًا مع طول الفيديو",
   "pattern": {
    "kind": "manual",
    "gate_step": "افتح الفيديو **النهائي** وقيس التزامن في **٣ نقاط على الأقل** (بداية · وسط · آخر الفيديو) بمقارنة ظهور الكلمة على الشاشة مع نطقها. الإصلاح في الباني: `n = round(TOTAL*30)` · لكل فريم الحالة اللي `start <= t < end` · سيملينك `f_%05d.png` بـ`-framerate 30`. **ممنوع** concat بمدد مقرّبة."
   },
   "severity": "BLOCK",
   "source": "بانيان مستقلان — «رأس السنة v18» و«الاستعجال في الدعاء v3.1» — ٢١ ديسمبر ٢٠٢٦",
   "date": "٢١ ديسمبر ٢٠٢٦",
   "example": "v18: زحف **١٫٨ ث عند ٥١ ث** · v3.1: زحف **٣ ث عند ٤٧ ث**. السبب واحد: مدد مقرّبة في concat فالخطأ بيتراكم خطيًا.",
   "check": "قياس تزامن على الفيديو النهائي في ٣ نقاط + وجود `-framerate 30` وسيملينك فريمات في الباني",
   "family": "الفيديو",
   "decision_ref": "",
   "frames_checked": "",
   "status": "active"
  },
  {
   "rule_id": "ERR-T-27",
   "group": "النص والكابشن",
   "title": "تزامن الكابشن مع النطق: مفيش قياس — الكابشن بيتوقّت بالإيد على الخريطة فبيزحف لحد ٦٫٦ ث",
   "pattern": {
    "kind": "transcript_diff",
    "target": "caption_srt_vs_audio",
    "require": "qa/caption_sync.py --audio <master> --srt <srt> → PASS (زحف ≤٠٫٥ ث في كل كايدة)"
   },
   "severity": "BLOCK",
   "source": "«رجب ١» — ٢١ ديسمبر ٢٠٢٦: `build_ep01_map.py` بلوكات بالإيد + توزيع حروف، مفيش snap → ٤٥ كايدة من ٥٣ خارج الـ٠٫٥ ث، أقصاها ٦٫٦٤ ث",
   "date": "٢١ ديسمبر ٢٠٢٦",
   "example": "«رجب ١»: زحف ٦٫٦٤ ث · بعد التصحيح بـ`caption_sync.py`: ٤٩ كايدة ≤٠٫٠٢ ث · ٢ كايدة «مش قادر أتحقق» · ١ كايدة (#٣١) غلط ٤ ث بسبب دمج كلام سريع في التفريغ",
   "check": "python3 qa/caption_sync.py --audio <master> --srt <srt> --out <srt_corrected> --json <report> --repair — والحكم FAIL لو أي كايدة زحفها > ٠٫٥ ث أو أقل من ٥٠٪ من كلماتها اتطابقت. وأي كايدة الأداة حرّكتها > ٢ ث تتسمع بالودن قبل القبول (الأداة بتقيس مقابل التفريغ، مش مقابل الحقيقة).",
   "family": "caption_specific",
   "decision_ref": "",
   "frames_checked": "",
   "status": "active"
  },
  {
   "rule_id": "ERR-T-28",
   "group": "النص والكابشن",
   "title": "اسم شيخ على كارت أو كابشن من غير توثيق من كلام اسلام في سياق الفيديو — الاسم جه من رسالة main عمّمت اسم من حلقة تانية",
   "pattern": {
    "kind": "manual",
    "gate_step": "مراجعة بشرية إلزامية قبل أي كارت أو كابشن فيه اسم شيخ: لازم صف موثق في Library/clips-inventory.md (عمود speaker + confidence = confirmed-by-islam من كلام اسلام في سياق الفيديو ده). الاسم من سياق حلقة تانية مش دليل. غير كده FAIL والكارت «الشيخ» بس بدون اسم."
   },
   "severity": "BLOCK",
   "source": "«استجابة الدعاء» — ٢١ ديسمبر ٢٠٢٦: الكارت اتكتب عليه «الشيخ عبد الرحمن الصاوي» بدل «الشيخ أحمد العربي». الاسم الغلط جه من رسالة main اللي عمّمت اسم قاله اسلام في سياق حلقة تانية، والفريق بنى عليه. الفيديو ما اتنشرش، بس الاسم محروق في ماستر v3.2 وفي نسختين على درايف مشاركين بـ«أي حد عنده اللينك».",
   "date": "٢١ ديسمبر ٢٠٢٦",
   "example": "«استجابة الدعاء»: `Library/clips-inventory.md` ما كانش فيه عمود متكلم خالص (٨ كليبات بالموضوع والاقتباس بس)، فأول مصدر للاسم كان `uploader` بتاع قناة إعادة نشر — وده مش المتكلم. الاسم اترجع لـ`unconfirmed`، والكارت «الشيخ» بس.",
   "check": "قبل أي كارت أو كابشن فيه اسم شيخ: لازم صف في `Library/clips-inventory.md` بـ`speaker` موثق (`confirmed-by-islam` من كلام اسلام في سياق الفيديو ده). الاسم من سياق حلقة تانية مش دليل. غير كده FAIL والكارت يتكتب «الشيخ» بس بدون اسم.",
   "family": "source_citation",
   "decision_ref": "",
   "frames_checked": "",
   "status": "active"
  },
  {
   "status": "active",
   "decision_ref": "",
   "frames_checked": "",
   "example": "وكيل Cinetic جرد zad-fi-daqqa ولقى Visuals/ وVideo_Automation/ وLibrary/skills/ = 404 فاستنتج إن الكود مش مرفوع — وهو على CCI main بالكامل.",
   "check": "human review — مسار الملف بالكامل من `git ls-tree origin/main` في الريبو الصح",
   "rule_id": "ERR-P-23",
   "group": "النشر والمنصات",
   "family": "process",
   "severity": "BLOCK",
   "title": "وكيل افترض إن كود الإنتاج في zad-fi-daqqa وهو في CCI — استنتاجات متضاربة عن نفس الملفات",
   "pattern": {
    "kind": "manual",
    "gate_step": "قبل أي استنتاج عن ملف إنتاج: حدّد الريبو بالمسارات المطلقة (`git ls-tree origin/main`). كود الإنتاج (Visuals/ · Video_Automation/ · Library/skills/ · qa/ · RULES/) في **Content-Creation-Infrastructure**. zad-fi-daqqa مالوش علاقة بكود البوابة."
   },
   "source": "٢٢ ديسمبر ٢٠٢٦: وكيل Cinetic جرد zad-fi-daqqa ولقى Visuals/ وVideo_Automation/ وLibrary/skills/ كلهم 404، واستنتج إن الكود مش مرفوع — وهو كله على CCI main (make_card.py 2c1a2483 · textlayer_pil.py 774b1d89 · arabic_pdf.py 5dccb70f).",
   "date": "2026-12-22"
  },
  {
   "status": "active",
   "decision_ref": "",
   "frames_checked": "",
   "example": "`arabic_reshaper.reshape()` + `get_display()` في Visuals/make_card.py سطور ٢٦–٣٩ قبل الرسم بـCairo Black = مربعات فاضية (قرار ٣٨٦).",
   "check": "human review — فحص الكارت الناتج: صفر مربع فاضٍ + `grep arabic_reshaper Visuals/make_card.py` لازم يتشال من المسار",
   "rule_id": "ERR-T-29",
   "group": "النص والكابشن",
   "family": "transcript_vs_script",
   "severity": "BLOCK",
   "title": "Visuals/make_card.py بيولّد Presentation Forms (U+FE70–FEFF) بـarabic_reshaper قبل الرسم — مربعات فاضية مع Cairo Black",
   "pattern": {
    "kind": "manual",
    "gate_step": "أي كارت بيتولد بـmake_card.py: لو الخط Cairo (أي وزن) لازم يتحول لـPIL + RAQM (`layout_engine=ImageFont.Layout.RAQM`) زي Video_Automation/textlayer_pil.py سطر ٥٣، أو لخط عنده الـ١٤١ شكل كاملة (Noto Kufi). مسار `arabic_reshaper` + `python-bidi` (سطور ٢٦–٣٩) ممنوع مع Cairo."
   },
   "source": "قياس ٢٢ ديسمبر ٢٠٢٦ + قرار ٣٨٦: Cairo Black ناقصه ٥٢ شكل من ١٤١ Presentation Forms؛ arabic_reshaper بيولّد الأشكال دي بالظبط قبل ما الراسم يشوفها.",
   "date": "2026-12-22"
  },
  {
   "status": "active",
   "decision_ref": "",
   "frames_checked": "",
   "example": "`_RESHAPER = arabic_reshaper.ArabicReshaper(...)` سطر ٥٩ في arabic_pdf.py = نفس المربعات على مسار الـPDF.",
   "check": "human review — تأكيد إن التقرير اتولد من كروم (HTML→PDF) مش من arabic_pdf.py",
   "rule_id": "ERR-T-30",
   "group": "النص والكابشن",
   "family": "transcript_vs_script",
   "severity": "BLOCK",
   "title": "Library/skills/openai/local/arabic_pdf.py بيولّد Presentation Forms بـarabic_reshaper + python-bidi — أي PDF عربي بـCairo معرّض للمربعات",
   "pattern": {
    "kind": "manual",
    "gate_step": "أي تقرير PDF عربي: اتأكد إنه مش بيعدي على arabic_pdf.py وهو مع Cairo. المسار الآمن هو كروم (HTML → PDF) اللي بيعمل الشيبنج بنفسه بـHarfBuzz."
   },
   "source": "قياس ٢٢ ديسمبر ٢٠٢٦: `_RESHAPER = arabic_reshaper.ArabicReshaper(...)` سطر ٥٩ + `get_display` — نفس مشكلة ERR-T-29 على مسار الـPDF.",
   "date": "2026-12-22"
  },
  {
   "rule_id": "ERR-V-62",
   "group": "فحص اللقطات",
   "family": "assumes_one_shape",
   "severity": "BLOCK",
   "title": "فحص فجوة الكابشن بيستنتج الغياب من جدول الكيوهات بدل بكسلات الفريم المرندَر",
   "pattern": {
    "kind": "manual",
    "gate_step": "أي فحص بيقول «الكابشن مش موجود» لازم يقيس **بكسلات الفريم المرندَر** (سطور الحبر داخل الباند) — مش يستنتج من جدول الكيوهات/التوقيتات. صفر حبر مقاس = دليل؛ غياب صف في الجدول = مش دليل."
   },
   "source": "٢٢ ديسمبر ٢٠٢٦: ١٣١ فريم اتقاسوا — صفر فاضيين، والباند فيه ٥٫٩–١٠٪ بكسلات ساطعة. الفحص كان بيستنتج الفجوة من الجدول فكان بيفشّل فيديو سليم.",
   "date": "2026-12-22",
   "example": "باند ٧٠–٧٥٪ فيه حبر مقاس في كل الفريمات الـ١٣١، والفحص قال «فجوة» لأنه قرا الجدول.",
   "check": "human review — عدّ بكسلات الحبر في الفريم، مفيش استنتاج من الجدول",
   "decision_ref": "",
   "frames_checked": "131",
   "status": "active"
  },
  {
   "rule_id": "ERR-V-63",
   "group": "فحص اللقطات",
   "family": "assumes_one_shape",
   "severity": "BLOCK",
   "title": "فحص «الباند فاضي» كان بيعدّ الحبر الأبيض بس — كيو بكلمة ذهبية واحدة بيتحسب فاضي",
   "pattern": {
    "kind": "manual",
    "gate_step": "أي فحص «باند فاضي» لازم يقرا rgb24 ويحسب الحبر **الأبيض أو الذهبي** (#FFFFFF · #E8C15A · أي ذهبي)، مش قناة سطوع واحدة بعتبة >٢٢٥."
   },
   "source": "٢٢ ديسمبر ٢٠٢٦ (وكيل سلسلة رجب): بعد الإصلاح — rgb24 + أبيض أو ذهبي — صفر فريم فاضي في ٣٠٣٣ فريم.",
   "date": "2026-12-22",
   "example": "كيو كلمته الوحيدة ذهبية = كان بيطلع «باند فاضي» غلط.",
   "check": "human review — عدّ الحبر الأبيض والذهبي على rgb24",
   "decision_ref": "",
   "frames_checked": "3033",
   "status": "active"
  },
  {
   "rule_id": "ERR-X-12",
   "group": "الأرشيف — أخطاء مشاريع تانية",
   "family": "process",
   "severity": "BLOCK",
   "title": "تعارض بين عدّاد القرارات الملغية وقايمة superseded-decisions.json — ١٥٦ و٢٣٣",
   "pattern": {
    "kind": "manual",
    "gate_step": "العدّاد بيقرا `status: void` من صفوف السجل، والقايمة ملف منفصل — لازم المجموعتين يتطابقوا حرفيًا. أي قرار في واحدة ومش في التانية = تعارض يتسوّى في البيانات، مش في التقرير."
   },
   "source": "٢٢ ديسمبر ٢٠٢٦: ١٥٦ كان في القايمة ومش موسوم في صفه (ألغاه ١٤٢) · ٢٣٣ كان موسوم void ومش في القايمة (ألغاه ٣٢٧). الاتنين اتسوّوا — المجموعتين بقوا ٢٢ = ٢٢.",
   "date": "2026-12-22",
   "example": "الاتحاد كان ٢٢ والتقاطع ٢٠ — قرار ملغي بيتحسب ساري.",
   "check": "human review — مقارنة المجموعتين من السجل والقايمة",
   "decision_ref": "قرار ١٤٢ · ٣٢٧",
   "frames_checked": "",
   "status": "active"
  },
  {
   "rule_id": "ERR-P-24",
   "group": "النشر والمنصات",
   "family": "publish_ops",
   "severity": "BLOCK",
   "title": "جدولة حلقة بفاصل ١٠ ساعات عن اللي قبلها — أقل من فاصل ٤٨–٧٢ ساعة (قرار ٤١٩)",
   "pattern": {
    "kind": "manual",
    "gate_step": "قبل أي جدولة: احسب الفاصل عن آخر حلقة منشورة. أقل من ٤٨ ساعة = FAIL — سكربت فحص مستقل (قرار ٤٣٠) والـdiff قبل أي تعديل في gate.mjs (قرار ٣٨٣)."
   },
   "source": "٢٢ ديسمبر ٢٠٢٦: «تربية الأبناء» ٢١/١٢ ٩:٠٠ م ← «كلمتان خفيفتان» ٢٢/١٢ ٧:٠٠:١٣ ص = ١٠ ساعات.",
   "date": "2026-12-22",
   "example": "فاصل ١٠ ساعات بين حلقتين — المطلوب ٤٨–٧٢.",
   "check": "human review — فرق الوقت بين آخر نشر والجدولة الجديدة",
   "decision_ref": "قرار ٤١٩ · ٤٣٠",
   "frames_checked": "",
   "status": "active"
  },
  {
   "rule_id": "ERR-X-13",
   "group": "الأرشيف — أخطاء مشاريع تانية",
   "family": "process",
   "severity": "BLOCK",
   "title": "`.gitignore` اتبدل بـ٣ سطور بدل ٣٩ لمدة ١٩ دقيقة — `.env` و`*.key` و`*.pem` و`secrets/` كانوا مكشوفين",
   "pattern": {
    "kind": "manual",
    "gate_step": "قبل أي رفع لملف موجود: اتأكد إن المحتوى الجديد **بيضيف** مش **بيستبدل** — أي رفع بيستبدل الملف كله. ملفات الحماية (`.gitignore` · `.gitattributes` · `.env.example`) ممنوع تترفع من غير مقارنة بعدد السطور الأصلي."
   },
   "source": "٢٢ ديسمبر ٢٠٢٦: رفع `.gitignore` من ٣ سطور على CCI (كوميت 9b34f95) مسح ٣٨ سطر من ٣٩ — `.env` · `.env.*` · `*.key` · `*.pem` · `secrets/` بقوا غير محميين ١٩ دقيقة (١٧:٢٩→١٧:٤٨). رجع في `ccedc6b` (٣٩ سطر). فحص `--diff-filter=A` على المدى: **صفر ملف أسرار اتضاف** — مفيش تسريب مؤكد.",
   "date": "2026-12-22",
   "example": "`.gitignore` | 2 +, 38 − — الرقم ده هو اللي كشف الغلطة.",
   "check": "human review — مقارنة عدد سطور الملف قبل وبعد أي رفع",
   "decision_ref": "",
   "frames_checked": "",
   "status": "active"
  },
  {
   "rule_id": "ERR-T-31",
   "group": "النص والكابشن",
   "title": "تقسيم الكيوبات بتوزيع عدد الحروف بدل word_timestamps من Groq — توقيت تقديري",
   "pattern": {
    "kind": "transcript_diff",
    "target": "caption_cube_timing",
    "require": "كل كلمة في الكيوب ليها بداية ونهاية من Groq word_timestamps؛ غيابها = ValueError صريح مش تقدير. والتوزيع بالحروف مسموح في وضع اختبار صريح بس (flag مقفول افتراضيًا)"
   },
   "severity": "BLOCK",
   "source": "قرار ٤٣٥ (٢٢ ديسمبر ٢٠٢٦، نص اسلام عبر main — رسالة 221484990) · الحالة المسجلة: «رجب ١» `build_ep01_map.py` وزّع الوقت بالحروف → ٤٥ كايدة من ٥٣ خارج الـ٠٫٥ ث (ERR-T-27)",
   "date": "٢٢ ديسمبر ٢٠٢٦",
   "example": "«رجب ١»: توزيع حروف بدون snap → زحف لحد ٦٫٦٤ ث · بعد `caption_sync.py`: ٤٩ كايدة ≤٠٫٠٢ ث",
   "check": "بند بوابة لسه مش مضاف — سكريبتات QA مجمدة لحد موافقة اسلام. لحد ساعتها الفحص يدوي: كود تقسيم الكيوبات لازم ياخد word_timestamps ويرمي ValueError عند غيابها.",
   "family": "caption_specific",
   "decision_ref": "قرار ٤٣٥ · ERR-T-27",
   "frames_checked": "",
   "status": "active"
  },
  {
   "rule_id": "ERR-T-32",
   "group": "النص والكابشن",
   "title": "تصدير PDF لتقرير الحلقة بـwkhtmltopdf: تداخل عربي داخل خلايا الجداول وقص على يمين الخانة — 1159_v31_report.pdf",
   "pattern": {
    "kind": "manual",
    "target": "episode_report_pdf",
    "require": "أي PDF عربي للتقرير: عربي قابل للاستخراج · صفر تداخل · صفر قص · هوامش محفوظة. ممنوع توليد تقرير عربي بـwkhtmltopdf — يتولّد بـheadless Chromium (--print-to-pdf) أو reportlab بالمسار الصحيح.",
    "gate_step": "مراجعة بشرية مكتوبة للـPDF + الفحص الآلي التلاتة (ERR-T-32)"
   },
   "severity": "BLOCK",
   "source": "«١١:٥٩» v31 — ٢٣ ديسمبر ٢٠٢٦: 1159_v31_report.pdf فيه تداخل نصوص عربية وقص في الحافة اليمين. اتحقق بالقياس: المنتج wkhtmltopdf 0.12.6 · Qt 5.15.3 · صفحة واحدة A4 595×842pt · pdftotext -bbox بيرجّع ٥ كلمات بس وصفر كلمة عربية — العربي مرسوم كجليفات من غير خريطة يونيكود. قرار islam: مش محتاج إعادة تصدير للحلقة دي — يتصلح لتقارير الحلقات الجاية.",
   "date": "٢٣ ديسمبر ٢٠٢٦",
   "example": "صفر عربي قابل للاستخراج · التداخل في خلايا الجداول اللي فيها عربي + لاتيني + أرقام · القص على يمين الخانة (هامش الصفحة اليمين موجود ~٤مم فالقص مش على حافة الورقة) · التقرير الطويل كله على صفحة واحدة بلا فواصل.",
   "check": "مراجعة بصرية للـPDF قبل أي إرسال + فحص آلي: (١) عدد الكلمات العربية المستخرجة بـpdftotext -bbox > ٠ (صفر = العربي مرسوم كجليفات مش نص) · (٢) صفر تداخل بين صناديق كلمات على نفس السطر · (٣) مفيش حبر برّه الهوامش.",
   "family": "manual",
   "decision_ref": "قرار islam ٢٣ ديسمبر ٢٠٢٦ · المولّد wkhtmltopdf 0.12.6",
   "frames_checked": "",
   "status": "active"
  },
  {
   "rule_id": "ERR-S-07",
   "group": "فحص اللقطات",
   "title": "دمج صفوف الفهرس بالبصمة (md5) بيسيب basis — ٨ صفوف فقدوا license_read بعد دمج #39",
   "pattern": {
    "kind": "manual",
    "target": "assets_index_merge",
    "require": "أي دمج صفوف في الفهرس بالـmd5 لازم ينقل معاه basis ودليل الرخصة. الأصل اللي عنده license_read مايتغطّاش بصف تاني basis=unknown — الحكم الأشد بيكسب في status، لكن basis لازم يتحفظ.",
    "gate_step": "مراجعة بشرية لصفوف الفهرس المتدمجة + مقارنة basis قبل/بعد أي تحديث لـ Library/clips/registry.csv (سكريبتات QA مجمدة لحد موافقة اسلام — قرار ٣٨٣/٣٩٨)"
   },
   "severity": "BLOCK",
   "source": "دمج #39 (401e0c9، ٢٦ ديسمبر ٢٠٢٦): ١٢ صف اتدمجوا بالـmd5. ٨ منهم كان لهم صف Pexels بـbasis=license_read والصف الباقي basis=unknown، فالفهرس بقى يقول unknown. اكتُشف في مراجعة الـdiff بين 1e8db9a (441 أصل) و401e0c9 (435 أصل).",
   "date": "٢٦ ديسمبر ٢٠٢٦",
   "example": "phone_hand_wall.mp4 · warm_window.mp4 · window_light.mp4 · 12_walking_legs_34913017_4K_from_8K.mp4 · sal_out/sal_05_جامع-ليل-عمودي.mp4 · lib2-16-زقاق-دش-39733692.mp4 · friday_out/fri_09_حوش-باب-خشب.mp4 · kil_out/kil_05_باب-خشب.mp4",
   "check": "اتصلح في نفس الباتش: basis رجع license_read في صفوف الـregistry للـ8 (من صف Pexels بنفس الـmd5) والفهرس اتولّد من جديد. تغيير منطق الدمج في qa/assets_index.mjs نفسه محتاج موافقة اسلام قبل التعديل (قرار ٣٨٣/٣٩٨).",
   "family": "assets_index",
   "decision_ref": "",
   "frames_checked": "",
   "status": "active"
  },
  {
   "rule_id": "ERR-D-15",
   "group": "التواصل والتسليم",
   "title": "كوميت فاضي مكرر على main (1e8db9a) من رفعة مكررة لنفس الملف — خطأ مسجل وملغي",
   "pattern": {
    "kind": "manual",
    "target": "repo_commit_hygiene",
    "require": "مفيش كوميت فاضي أو مكرر على main. أي رفعة ملف لازم تتحقق من نتيجتها (diff فعلي) قبل إعادة المحاولة، والرفع المكرر لنفس المحتوى ممنوع.",
    "gate_step": "مراجعة سجل الكوميتات بعد أي رفعة: كل كوميت لازم يكون فيه تغيير فعلي (git show --stat غير فاضي)"
   },
   "severity": "VOID",
   "source": "٢٦ ديسمبر ٢٠٢٦: رفعت Library/decisions/log-061-120.md (بند فرعي لقرار ٨٢) مرتين — الرفعة الأولى أنتجت 2796e41، والتانية أنتجت 1e8db9a بدون أي تغيير (git show --stat فاضي). اكتُشف في مراجعة الأرقام، والملف على main سليم (محتوى واحد). أمر main: يتسجل كخطأ مكرر/ملغى، ممنوع أي revert.",
   "date": "٢٦ ديسمبر ٢٠٢٦",
   "example": "2796e41 (التغيير الحقيقي) · 1e8db9a (فاضي — نفس الشجرة بالظبط)",
   "check": "مسجّل وملغي — مفيش إجراء تصحيحي على الريبو (أمر main: ممنوع revert). الفحص المستقبلي: أي كوميت جديد لازم يبان في git show --stat.",
   "family": "repo_process",
   "decision_ref": "",
   "frames_checked": "",
   "status": "void"
  }
 ],
 "family_notes": {
  "assumes_one_shape": "البوابة بتفشل لما الفيديو يخرج عن الشكل اللي البند اتبنى عليه: منطقة عيّنة ثابتة (V-41 · V-44)، نافذة لون ثابتة (V-46)، مجموعة مرجع فيها نسخ غير منشورة (V-45)، أرقام بنطاق واحد (V-43). القاعدة: كل بند يقول هو بيفترض إيه، ويفشل بوضوح لما الافتراض ما ينطبقش — مش يطلّع FAIL كاذب ولا PASS كاذب."
 },
 "counts": {
  "total": 205,
  "by_severity": {
   "BLOCK": 180,
   "VOID": 13,
   "ARCHIVE": 12
  },
  "by_family": {
   "manual": 69,
   "no_instruments": 5,
   "void_or_archived": 18,
   "no_faces": 4,
   "caption_specific": 13,
   "transcript_vs_script": 7,
   "spelling": 2,
   "source_citation": 6,
   "gate_item": 24,
   "safe_area": 1,
   "duplicate_shot": 6,
   "black_frames": 1,
   "end_card_len": 4,
   "publish_ops": 5,
   "manifest": 2,
   "visual_manual": 6,
   "process": 8,
   "caption_present": 1,
   "assumes_one_shape": 8,
   "end_card_spec": 1,
   "الفيديو": 12,
   "assets_index": 1,
   "repo_process": 1
  }
 }
}
