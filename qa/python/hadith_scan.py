"""لاقي كارت الحديث واقراه: ١٠ فريمات في نداء واحد، وبعدين قراءة دقيقة للفريم المختار."""
import base64
import json
import subprocess
import tempfile

import gemini_client as G

SCHEMA = {
    "type": "object",
    "properties": {
        "hadith_index": {"type": "integer", "description": "رقم الصورة اللي فيها كارت حديث، أو -1"},
        "hadith_text": {"type": "string", "description": "نص الحديث زي ما هو مرسوم بالحرف"},
        "source_line": {"type": "string", "description": "سطر المصدر زي ما هو (رواه البخاري/مسلم + رقم لو موجود)"},
        "other_text": {"type": "string", "description": "أي نص تاني على الكارت"},
    },
    "required": ["hadith_index"],
}

Q = ("دي صور من فيديو إسلامي. في واحدة منهم (أو أكتر) كارت **حديث** — نص حديث مكتوب على لوحة، "
     "ومعاه سطر مصدر زي «رواه البخاري» أو «رواه مسلم».\n"
     "١) رقم الصورة اللي فيها كارت الحديث (١ للأولى). لو مفيش، اكتب -1.\n"
     "٢) انسخ نص الحديث **بالحرف** زي ما هو مرسوم — من غير تصحيح ولا تشكيل من عندك.\n"
     "٣) انسخ سطر المصدر بالحرف.")


def frames(video, n=10):
    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                                "-of", "csv=p=0", video], capture_output=True, text=True).stdout.strip())
    out = []
    for i in range(n):
        t = round(dur * (i + 0.5) / n, 2)
        tmp = tempfile.mktemp(suffix=".png")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(t), "-i", video,
                        "-frames:v", "1", tmp], capture_output=True)
        out.append((t, tmp))
    return dur, out


def scan(video, key_file, model, n=10):
    dur, fr = frames(video, n)
    G.init(key_file)
    parts = [{"type": "text", "text": Q}]
    for t, p in fr:
        b64 = base64.b64encode(open(p, "rb").read()).decode()
        parts.append({"type": "text", "text": f"صورة {len([x for x in parts if x['type']=='image'])+1} (عند {t}ث)"})
        parts.append({"type": "image", "data": b64, "mime_type": "image/png"})
    payload = {"model": model, "input": parts,
               "response_format": {"type": "text", "mime_type": "application/json", "schema": SCHEMA}}
    iid, _ = G.start(payload, log=lambda *a: None)
    d = json.loads(G.output_text(G.poll(iid, timeout=300)))
    idx = int(d.get("hadith_index", -1))
    d["frame_time"] = fr[idx - 1][0] if 1 <= idx <= len(fr) else None
    d["duration"] = dur
    return d


if __name__ == "__main__":
    import sys
    KEY = "/home/sandbox/.vault/gemini-api-key-005ffd/password"
    for v in sys.argv[1:]:
        r = scan(v, KEY, "gemini-3.5-flash-lite")
        print(v.split("/")[-1], json.dumps(r, ensure_ascii=False), flush=True)
