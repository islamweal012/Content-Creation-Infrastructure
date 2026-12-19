"""ترانسكريبت بتوقيت من Gemini — المرجع لفحص الكابشن والشوت."""
import json
import os

import gemini_client as G

SCHEMA = {
    "type": "object",
    "properties": {
        "segments": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "start": {"type": "number"},
                    "end": {"type": "number"},
                    "text": {"type": "string"},
                },
                "required": ["start", "end", "text"],
            },
        },
        "full_text": {"type": "string"},
    },
    "required": ["segments"],
}

Q = ("فرّغ الكلام المنطوق في الفيديو ده. قسّمه **جمل**، وكل جملة ليها وقت بداية ووقت نهاية بالثواني (أرقام عشرية).\n"
     "اكتب اللي اتقال بالحرف بالعامية المصرية زي ما هو مسموع، من غير تصحيح ولا تلخيص.\n"
     "لو فيه نشيد أو موسيقى من غير كلام، متعملهاش جملة.")


def timed(video, key_file, model="gemini-3.5-flash-lite", mime="video/mp4", wait=900):
    G.init(key_file)
    up = G.upload(video, mime=mime, display=os.path.basename(video))
    if isinstance(up, dict):
        name = up.get("name")
        uri = up.get("uri") or ("https://generativelanguage.googleapis.com/v1beta/" + str(name))
    else:
        name = up
        uri = "https://generativelanguage.googleapis.com/v1beta/" + str(up)
    G.wait_active(name)
    payload = {"model": model,
               "input": [{"type": "text", "text": Q},
                         {"type": "video", "uri": uri, "mime_type": mime}],
               "response_format": {"type": "text", "mime_type": "application/json",
                                   "schema": SCHEMA}}
    iid, _ = G.start(payload, log=lambda *a: None)
    d = json.loads(G.output_text(G.poll(iid, timeout=wait)))
    try:
        G.delete(name)
    except Exception:
        pass
    segs = sorted(d.get("segments", []), key=lambda s: s["start"])
    return segs


def at(segs, t):
    """الجملة اللي شغالة في الثانية t."""
    for s in segs:
        if s["start"] <= t <= s["end"]:
            return s
    return None


if __name__ == "__main__":
    import sys
    KEY = "/home/sandbox/.vault/gemini-api-key-005ffd/password"
    segs = timed(sys.argv[1], KEY)
    print(json.dumps(segs, ensure_ascii=False, indent=1))
