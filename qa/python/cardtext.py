"""قراءة نصوص كارت النهاية ومقارنتها بالنص المعتمد — حرف بحرف.

مرحلتين مستقلتين (فريم كامل + قص الفريم) ولازم يتفقوا، وإلا النتيجة «غير مؤكد».
"""
import base64
import json
import os
import re
import subprocess
import tempfile

import numpy as np
from PIL import Image

import btns
import gemini_client as G

SCHEMA = {
    "type": "object",
    "properties": {
        "promise_text": {"type": "string", "description": "سطر الوعد اللي بيبدأ بـ«ليصلك» بالحرف"},
        "closing_question": {"type": "string", "description": "سؤال القفلة زي ما هو مرسوم بالحرف، بدون أي تصحيح"},
        "share_text": {"type": "string", "description": "نص زر المشاركة بالحرف"},
        "button_text": {"type": "string", "description": "نص زرار المنصة بالحرف زي ما هو (اشترك / تم الاشتراك ...)"},
        "button_icon": {"type": "string", "description": "الأيقونة اللي جوه أو جنب الزرار (جرس/صح/حفظ/مفيش)"},
        "other_text": {"type": "string", "description": "أي نص تاني مرسوم على الكارت بالحرف"},
        "logo_visible": {"type": "string", "enum": ["yes", "no", "unsure"],
                         "description": "فيه لوجو أو ختم دائري ظاهر على الكارت؟"},
        "humans_in_background": {"type": "string", "enum": ["yes", "no", "unsure"]},
    },
    "required": ["promise_text", "closing_question", "share_text", "button_text"],
}

Q = ("اقرا النصوص المرسومة على كارت النهاية ده. **انسخ بالحرف** زي ما هي مرسومة، "
     "من غير أي تصحيح إملائي أو نحوي، ومن غير إضافة أو حذف. لو حرف مش واضح اكتبه بين علامتين استفهام.\n"
     "١) سطر الوعد (بيبدأ بـ«ليصلك»)\n"
     "٢) سؤال القفلة (السؤال اللي بيخاطب المشاهد)\n"
     "٣) نص زر المشاركة\n"
     "٤) نص زرار المنصة + الأيقونة اللي جواه\n"
     "٥) أي نص تاني على الكارت\n"
     "٦) فيه لوجو أو ختم دائري ظاهر على الكارت؟ (لو مش متأكد قول unsure)\n"
     "٧) فيه أي إنسان في خلفية الكارت؟")


def frame(video, t):
    tmp = tempfile.mktemp(suffix=".png")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(t), "-i", video,
                    "-frames:v", "1", tmp], capture_output=True)
    return tmp


def crop_panel(path, out_scale=2):
    c = btns.classify_card(path)
    im = Image.open(path)
    W, H = im.size
    if c["share_btn"] and c["platform_btn"]:
        top = min(c["share_btn"]["y0"], c["platform_btn"]["y0"])
        bot = max(c["share_btn"]["y1"], c["platform_btn"]["y1"])
        box = (0, int(H * max(0.0, top - 0.20)), W, int(H * min(1.0, bot + 0.08)))
    else:
        box = (0, int(H * 0.25), W, H)
    out = tempfile.mktemp(suffix=".png")
    im.crop(box).resize(((box[2] - box[0]) * out_scale, (box[3] - box[1]) * out_scale),
                        Image.LANCZOS).save(out)
    return out


def _ask(img_path, key_file, model, wait=240):
    G.init(key_file)
    b64 = base64.b64encode(open(img_path, "rb").read()).decode()
    payload = {"model": model,
               "input": [{"type": "text", "text": Q},
                         {"type": "image", "data": b64, "mime_type": "image/png"}],
               "response_format": {"type": "text", "mime_type": "application/json",
                                   "schema": SCHEMA}}
    iid, _ = G.start(payload, log=lambda *a: None)
    return json.loads(G.output_text(G.poll(iid, timeout=wait)))


def norm(s):
    s = (s or "").strip()
    s = s.replace("«", "").replace("»", "").replace("ـ", "")
    s = re.sub(r"\s+", "", s)
    return s


def diff(expected, got):
    e, g = norm(expected), norm(got)
    if e == g:
        return None
    for i in range(min(len(e), len(g))):
        if e[i] != g[i]:
            lo = max(0, i - 6)
            return {"pos": i, "expected": e[lo:i + 7], "got": g[lo:i + 7]}
    return {"pos": min(len(e), len(g)), "expected": e[len(g):len(g) + 13] or "(زيادة)",
            "got": g[len(e):len(e) + 13] or "(ناقص)"}


def read(video, dur, key_file, model, card_start=None, span=8.0, passes=2):
    if card_start is None:
        card_start, _ = btns.find_start(video, dur, span=span)
    if card_start is None:
        return {"ok": False, "why": "مش لاقي الكارت في آخر ٨ ثواني"}
    t = max(card_start + 0.3, dur - 0.4)
    p1 = frame(video, t)
    p2 = crop_panel(p1)
    a = _ask(p1, key_file, model)
    if passes < 2:
        return {"ok": True, "t": round(t, 2), "card_start": card_start,
                "pass1": a, "pass2": None,
                "agree": {k: None for k in ("promise_text", "closing_question", "share_text",
                                            "button_text", "logo_visible", "humans_in_background")},
                "texts": {k: a.get(k) for k in ("promise_text", "closing_question", "share_text",
                                                "button_text", "logo_visible", "humans_in_background")},
                "all_agree": None}
    b = _ask(p2, key_file, model)
    need = ("promise_text", "closing_question", "share_text", "button_text")
    if any(not norm(b.get(k)) for k in need):
        # قص الفريم فشل → قراءة تانية على فريم كامل في لحظة مختلفة (مستقلة برضه)
        p3 = frame(video, min(dur - 0.4, card_start + 2.6))
        b = _ask(p3, key_file, model)
    agree = {k: norm(a.get(k)) == norm(b.get(k)) for k in
             ("promise_text", "closing_question", "share_text", "button_text",
              "logo_visible", "humans_in_background")}
    out = {"ok": True, "t": round(t, 2), "card_start": card_start,
           "pass1": a, "pass2": b, "agree": agree,
           "texts": {k: (a.get(k) if agree[k] else f"{a.get(k)} ⟂ {b.get(k)}")
                     for k in ("promise_text", "closing_question", "share_text",
                               "button_text", "logo_visible", "humans_in_background")},
           "all_agree": all(agree.values())}
    return out
