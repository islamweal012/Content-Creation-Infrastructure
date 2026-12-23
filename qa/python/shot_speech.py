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


# ── CLI (٢٤ ديسمبر ٢٠٢٦) — ربط البند بالبوابة ─────────────────────────────
# الأكواد: 0 = PASS · 4 = WARN · 3 = SKIP (مش منطبق/مدخلات ناقصة/تعذّر الفحص) · 1 = FAIL · 2 = خطأ تشغيل
# قاعدة صارمة: غياب المدخلات أو المفتاح أو الشبكة = SKIP مسجّل، **مش PASS**.
import argparse
import os
import sys


def load_segments(path):
    """JSON: إما [{start,end,text}] أو manifest فيه مفتاح segments/lines."""
    d = json.load(open(path, encoding="utf-8"))
    if isinstance(d, dict):
        d = d.get("segments") or d.get("lines") or []
    out = []
    for s in d:
        try:
            st, en = float(s["start"]), float(s["end"])
            tx = str(s.get("text", "")).strip()
        except (KeyError, TypeError, ValueError):
            continue
        if en > st and tx:
            out.append({"start": st, "end": en, "text": tx})
    return out


def verdict_code(s):
    """تحويل أحكام summary() لأربع خانات: PASS=0 · WARN=4 · SKIP=3 · FAIL=1.

    FAIL = لقطة مضادة أو نسبة جو فوق ٢٠٪ (قرار ٧٤).
    WARN = جو مسجّل تحت الحد أو حكم «غير مؤكد» — البند مش نضيف، بس مش FAIL (قرار ١٠٧).
    """
    if not s or not s.get("total"):
        return 3
    if s.get("مضاد", 0) > 0:
        return 1
    if s.get("نسبة_الجو", 0) > 0.20:
        return 1
    if s.get("جو", 0) > 0 or s.get("غير_مؤكد", 0) > 0:
        return 4
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description="الشوت مقابل الكلام — حكم بصري لكل جملة")
    ap.add_argument("--video", required=True)
    ap.add_argument("--segments", help="JSON للجمل [{start,end,text}] أو manifest فيه segments")
    ap.add_argument("--key-file", help="ملف مفتاح جيميني")
    ap.add_argument("--frame-from", help="فيديو تاني تتاخد منه الفريمات (افتراضي: --video)")
    ap.add_argument("--batch", type=int, default=6)
    # الموديل الافتراضي من قايمة الـFree tier المعتمدة في الريبو (qa/python/gemini_cli.py ·
    # FREE_TIER_MODELS، من صفحة أسعار Gemini API ١٩ ديسمبر ٢٠٢٦) — ونفس الاسم مستخدم في
    # caption.py وcelebcheck.py وct_run.py وgate_full.py. مفيش مفتاح في الساندبوكس عشان يتأكد
    # لايف، فالقرار مبني على القايمة المتكومتة؛ التغيير من SHOTSPEECH_MODEL.
    ap.add_argument("--model", default=os.environ.get("SHOTSPEECH_MODEL", "gemini-3.5-flash-lite"))
    ap.add_argument("--verdicts", help="أحكام جاهزة للاختبار بدون شبكة (نفس شكل مخرج check)")
    ap.add_argument("--json-out")
    a = ap.parse_args(argv)

    if not os.path.exists(a.video):
        print("SKIP الشوت مقابل الكلام — الفيديو مش موجود: " + a.video)
        return 3

    rows = None
    if a.verdicts:
        if not os.path.exists(a.verdicts):
            print("SKIP الشوت مقابل الكلام — ملف --verdicts مش موجود — مش PASS")
            return 3
        rows = json.load(open(a.verdicts, encoding="utf-8"))
        if isinstance(rows, dict):
            rows = rows.get("items", [])
    else:
        if not a.segments:
            print("SKIP الشوت مقابل الكلام — NOT_APPLICABLE: مفيش --segments (حدود الجمل من الـmanifest، قرار ٤١٨-ز) — مش PASS")
            return 3
        if not os.path.exists(a.segments):
            print("SKIP الشوت مقابل الكلام — ملف --segments مش موجود: " + a.segments + " — مش PASS")
            return 3
        segs = load_segments(a.segments)
        if not segs:
            print("SKIP الشوت مقابل الكلام — --segments فاضي أو مش مقروء — مش PASS")
            return 3
        key = a.key_file or os.environ.get("GEMINI_API_KEY_FILE")
        if not key or not os.path.exists(key):
            print("SKIP الشوت مقابل الكلام — مفيش مفتاح جيميني (--key-file) — الفحص ماعملش، مش PASS")
            return 3
        try:
            rows = check(a.video, segs, key, model=a.model, batch=a.batch, frame_from=a.frame_from)
        except Exception as exc:  # شبكة/مفتاح/موديل — مش حكم على المحتوى
            print("SKIP الشوت مقابل الكلام — الفحص ماقدرش يكمل: " + str(exc)[:200] + " — مش PASS")
            return 3

    s = summary(rows)
    code = verdict_code(s)
    tag = {0: "PASS", 4: "WARN", 3: "SKIP", 1: "FAIL"}[code]
    if a.json_out:
        json.dump({"summary": s, "items": rows, "verdict": tag},
                  open(a.json_out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    for r in rows:
        if r.get("verdict") in ("مضاد", "غير مؤكد"):
            print("  %ss «%s» → %s — %s" % (r.get("t"), r.get("text", ""), r.get("verdict"), r.get("why", "")))
    print("%s الشوت مقابل الكلام — %d جملة · حرفي %d · معنى %d · استعارة %d · جو %d (%d%%) · مضاد %d · غير مؤكد %d"
          % (tag, s["total"], s["حرفي"], s["معنى"], s["استعارة"], s["جو"],
             int(round(100 * s["نسبة_الجو"])), s["مضاد"], s["غير_مؤكد"]))
    return code


if __name__ == "__main__":
    sys.exit(main())
