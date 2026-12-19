"""قرار جديد — ترحيل بين تفريغ الماستر الفعلي وملف الـSRT أكبر من ٠٫٥ ث.

البوابة بتفرّغ الماستر بنفسها (Gemini، نفس transcribe.py) وبتقارن كل كيوب بالـSRT.
مفيش ثقة في التوقيتات المكتوبة.
"""
import difflib, json, re, sys
import caption as C
import transcribe as T

KEY = "/home/sandbox/.vault/gemini-api-key-005ffd/password"
LIMIT = 0.5

def parse_srt(path):
    txt = open(path, encoding="utf-8-sig").read().replace("\r", "")
    out = []
    for blk in re.split(r"\n\s*\n", txt):
        lines = [l for l in blk.split("\n") if l.strip()]
        if len(lines) < 2: continue
        m = re.search(r"(\d+):(\d+):(\d+)[,.](\d+)\s*-->\s*(\d+):(\d+):(\d+)[,.](\d+)", blk)
        if not m: continue
        g = list(map(int, m.groups()))
        st = g[0]*3600 + g[1]*60 + g[2] + g[3]/1000
        en = g[4]*3600 + g[5]*60 + g[6] + g[7]/1000
        text = " ".join(lines[2:]) if len(lines) > 2 else ""
        out.append({"start": round(st,3), "end": round(en,3), "text": text})
    return out

def compare(video, srt_path):
    asr = T.timed(video, KEY)
    srt = parse_srt(srt_path)
    rows, worst = [], 0.0
    for s in srt:
        n = C.norm(s["text"])
        if not n: continue
        best = max(asr, key=lambda a: difflib.SequenceMatcher(None, n, C.norm(a["text"])).ratio())
        r = difflib.SequenceMatcher(None, n, C.norm(best["text"])).ratio()
        d = round(best["start"] - s["start"], 3)
        rows.append({"srt_start": s["start"], "asr_start": round(best["start"],2),
                     "offset": d, "match": round(r,2), "srt": s["text"][:40]})
        if r >= 0.5: worst = max(worst, abs(d))
    verdict = "FAIL" if worst > LIMIT else "PASS"
    return {"cues": len(rows), "max_offset": round(worst,3), "limit": LIMIT, "verdict": verdict, "rows": rows}

if __name__ == "__main__":
    r = compare(sys.argv[1], sys.argv[2])
    print(json.dumps({k: r[k] for k in ("cues","max_offset","limit","verdict")}, ensure_ascii=False))
    for x in r["rows"][:8]:
        print("  ", x)
