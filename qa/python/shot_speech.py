"""مطابقة الشوت للكلام — كل جملة بتوقيتها + الفريم اللي على الشاشة في نفس اللحظة."""
import base64
import json
import subprocess
import tempfile

import gemini_client as G

SCHEMA = {
    "type": "object",
    "properties": {
        "items": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "n": {"type": "integer"},
                    "verdict": {"type": "string", "enum": ["حرفي", "معنى", "استعارة", "جو", "مضاد", "غير مؤكد"]},
                    "key_element": {"type": "string", "description": "أهم عنصر بصري بتذكره الجملة"},
                    "frame_shows": {"type": "string", "description": "اللي على الشاشة فعلاً"},
                    "why": {"type": "string"},
                },
                "required": ["n", "verdict", "why"],
            },
        }
    },
    "required": ["items"],
}

Q = ("لكل صورة: دي لحظة من فيديو إسلامي، ومعاها **الجملة اللي بتتقال في نفس اللحظة**.\n"
     "صنّف علاقة الصورة بالجملة:\n"
     "١) `حرفي` — الصورة بتقول الكلمة نفسها (الجملة عن الأكل والصورة فيها أكل · عن المسجد وفيها مسجد).\n"
     "٢) `معنى` — نفس المشهد أو نفس المعنى مباشرة (عن السحور والصورة فيها فجر/بيت قبل الفجر).\n"
     "٣) `استعارة` — الصورة **رمز واضح مقصود** لمعنى الجملة: طريق ضلمة وماشي لوحده = المقاطعة/الوحدة · "
     "باب مقفول = الانقطاع · دخان بيتصاعد = الفناء · شمعة في الضلمة = الأمل. "
     "لازم الرمز يبقى **واضح ومقصود**، مش أي حاجة غامضة.\n"
     "٤) `جو` — لقطة مالهاش أي علاقة بالجملة.\n"
     "**أمثلة معايرة (من صاحب القناة):**\n"
     "- `استعارة`: شعاع نور في أوضة ضلمة قصاد «دعا وما طلبش حاجة» · طريق طويل فاضي قصاد «فهممت بمقاطعتهم» · "
     "باب مقفول من بره قصاد «ترك شروط الصداقة».\n"
     "- `جو` صريح: ستارة · كوباية شاي على طاولة · شجر صنوبر قصاد «السحور مش وجبة زيادة» · أشجار غابة · قطرات على زجاج.\n"
     "الفرق: الاستعارة **رمز واحد واضح بيربط بالكلمة**. الجو **أي حاجة حلوة مالهاش علاقة**.\n"
     "٥) `مضاد` — الصورة بتناقض الجملة.\n"
     "٦) `غير مؤكد` — الصورة مش واضحة.\n"
     "**مهم: النص المحروق على الشاشة (الكابشن) مش شوت — متحسبهوش. احكم على الصورة/الخلفية ورا النص بس.**\n"
     "واكتب `key_element` (العنصر اللي الجملة بتطلبه أو «مفيش») و`frame_shows` وسبب قصير.")


def frame(video, t):
    tmp = tempfile.mktemp(suffix=".png")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(t), "-i", video,
                    "-frames:v", "1", "-vf", "scale=480:-2", tmp], capture_output=True)
    return tmp


def check(video, segments, key_file, model="gemini-3.5-flash-lite", batch=6, frame_from=None):
    G.init(key_file)
    out = []
    for i in range(0, len(segments), batch):
        chunk = segments[i:i + batch]
        parts = [{"type": "text", "text": Q}]
        for k, s in enumerate(chunk, 1):
            mid = (s["start"] + s["end"]) / 2
            p = frame(frame_from or video, mid)
            b64 = base64.b64encode(open(p, "rb").read()).decode()
            parts.append({"type": "text", "text": f"صورة {k} — عند {mid:.1f}ث — الجملة: «{s['text']}»"})
            parts.append({"type": "image", "data": b64, "mime_type": "image/png"})
        payload = {"model": model, "input": parts,
                   "response_format": {"type": "text", "mime_type": "application/json",
                                       "schema": SCHEMA}}
        iid, _ = G.start(payload, log=lambda *a: None)
        d = json.loads(G.output_text(G.poll(iid, timeout=300)))
        by_n = {it["n"]: it for it in d.get("items", [])}
        for k, s in enumerate(chunk, 1):
            it = by_n.get(k, {"verdict": "غير مؤكد", "why": "الموديل مردّش على الصورة دي"})
            out.append({"t": round((s["start"] + s["end"]) / 2, 1), "text": s["text"],
                        "verdict": it["verdict"], "why": it["why"],
                        "key_element": it.get("key_element"), "frame_shows": it.get("frame_shows")})
    return out


def summary(rows):
    """قرار ١٠٧: حرفي ← معنى ← جو (حل أخير مسجّل) · مضاد = FAIL."""
    from collections import Counter
    c = Counter(r["verdict"] for r in rows)
    n = len(rows) or 1
    jo = c.get("جو", 0)
    return {"total": len(rows), "حرفي": c.get("حرفي", 0), "معنى": c.get("معنى", 0),
            "استعارة": c.get("استعارة", 0),
            "جو": jo, "مضاد": c.get("مضاد", 0), "غير_مؤكد": c.get("غير مؤكد", 0),
            "نسبة_الجو": round(jo / n, 2),
            "verdict": ("FAIL — في لقطة مضادة" if c.get("مضاد")
                        else ("FAIL — نسبة الجو %d%% فوق الحد ٢٠%% (قرار ٧٤)" % round(100 * jo / n)
                              if jo / n > 0.20
                              else ("PASS — جو %d%% مسجّل في المراجعة" % round(100 * jo / n) if jo
                                    else "PASS")))}
