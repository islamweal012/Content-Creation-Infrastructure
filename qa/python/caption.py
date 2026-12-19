"""الكابشن مقابل الكلام — قراءة الكابشن من الفريم ومقارنته بنص الجملة حرفيًا."""
import base64, difflib, json, os, re, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
import gemini_client as G

KEY = "/home/sandbox/.vault/gemini-api-key-005ffd/password"
MODEL = os.environ.get("CAPMODEL","gemini-3.5-flash-lite")
SCHEMA = {"type": "object",
          "properties": {"caption_text": {"type": "string",
                        "description": "كل الكلام العربي المرسوم على الشاشة، منسوخ بالحرف، سطر لكل سطر. لو مفيش كلام: فراغ."}},
          "required": ["caption_text"]}
Q = ("اقرا الكلام العربي المرسوم على الشاشة في الصورة دي (الكابشن اللي بيتقال). "
     "انسخه بالحرف زي ما هو مرسوم، من غير تصحيح إملائي أو نحوي، ومن غير أي إضافة. "
     "سيبه وانت بتقرا: اسم القناة اللي جوه اللوجو الدائري. "
     "متكتبش أي حاجة عن الصورة نفسها. لو مفيش كابشن مرسوم، رجّع نص فاضي.")

TASHKEEL = re.compile(r"[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]")

def norm(s):
    s = TASHKEEL.sub("", s or "")
    s = re.sub(r"[^\u0621-\u064a0-9 ]", " ", s)
    s = s.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا").replace("ى", "ي").replace("ة", "ه")
    s = s.replace("\u06cc", "ي").replace("\u06a9", "ك").replace("\u06c1", "ه")
    return re.sub(r"\s+", " ", s).strip()

def frame(video, t, td, tag):
    o = os.path.join(td, tag + ".png")
    subprocess.run(["ffmpeg","-v","error","-y","-ss",f"{max(0,t):.2f}","-i",video,
                    "-frames:v","1",o], capture_output=True)
    return o

def band(path, td, tag):
    im = Image.open(path).convert("RGB")
    W, H = im.size
    c = im.resize((540, int(H*540/W)), Image.LANCZOS)
    o = os.path.join(td, tag + "_band.png")
    c.save(o)
    return o

def ask(img, tries=4):
    b64 = base64.b64encode(open(img,"rb").read()).decode()
    payload = {"model": MODEL,
               "input": [{"type":"text","text":Q},{"type":"image","data":b64,"mime_type":"image/png"}],
               "response_format": {"type":"text","mime_type":"application/json","schema":SCHEMA}}
    for a in range(tries):
        try:
            iid, _ = G.start(payload, log=lambda *x: None)
            return json.loads(G.output_text(G.poll(iid, timeout=300))).get("caption_text","").strip()
        except Exception as e:
            if a == tries-1:
                return f"__ERR__{e}"
            G.backoff(a)

def judge(cap, said):
    c, s = norm(cap), norm(said)
    if not c:
        return "غير مؤكد", 0.0, "مفيش كابشن مقروء"
    r = difflib.SequenceMatcher(None, c, s).ratio()
    sub = (c in s) and len(c) >= 12
    if sub or r >= 0.92:
        return "مطابق", round(r,2), ""
    sm = difflib.SequenceMatcher(None, c, s)
    frag = []
    for op, i1, i2, j1, j2 in sm.get_opcodes():
        if op != "equal":
            frag.append(f"{c[i1:i2] or '∅'} ↔ {s[j1:j2] or '∅'}")
    v = "فروق إملائية" if r >= 0.80 else "مختلف"
    return v, round(r,2), " · ".join(frag[:3])

def run(video, segs, out, workers=5):
    G.init(KEY)
    td = tempfile.mkdtemp()
    jl = out + ".jsonl"
    done = {}
    if os.path.exists(jl):
        for line in open(jl, encoding="utf-8"):
            try:
                r = json.loads(line); done[r["i"]] = r
            except Exception:
                pass
    def one(i_s):
        i, s = i_s
        t = max(s["start"] + 0.1, s["end"] - 0.2)
        f = frame(video, t, td, f"c{i:03d}")
        cap = ask(band(f, td, f"c{i:03d}")) if os.path.exists(f) else ""
        if cap.startswith("__ERR__"):
            return {"i": i, "t": round(t,1), "said": s["text"], "caption": None,
                    "verdict": "غير مؤكد", "ratio": 0.0, "diff": cap[:80], "frame": f}
        v, r, d = judge(cap, s["text"])
        return {"i": i, "t": round(t,1), "said": s["text"], "caption": cap,
                "verdict": v, "ratio": r, "diff": d, "frame": f}
    todo = [(i, s) for i, s in enumerate(segs) if i not in done]
    def wrapped(x):
        r = one(x)
        with open(jl, "a", encoding="utf-8") as fh:
            fh.write(json.dumps(r, ensure_ascii=False) + "\n")
        print(f"{r['t']:6.1f}ث {r['verdict']} {r['ratio']:.2f} | {str(r['caption'])[:50]!r}", flush=True)
        return r
    with ThreadPoolExecutor(workers) as ex:
        new = list(ex.map(wrapped, todo))
    res = [done[i] if i in done else None for i in range(len(segs))]
    for r in new:
        res[r["i"]] = r
    json.dump(res, open(out,"w"), ensure_ascii=False, indent=1)
    for r in res:
        print(f"{r['t']:6.1f}ث {r['verdict']:14s} {r['ratio']:.2f} | شاشة: {str(r['caption'])[:60]!r} | صوت: {r['said'][:50]!r} {r['diff']}")
    from collections import Counter
    print("ملخص:", dict(Counter(r["verdict"] for r in res)))

if __name__ == "__main__":
    video, segf, out = sys.argv[1], sys.argv[2], sys.argv[3]
    segs = json.load(open(segf, encoding="utf-8"))
    run(video, segs, out)
