"""قرار ٢٨٦-٤: فجوة صامتة أكبر من ٠٫٤ث — من الصوت نفسه (silencedetect)."""
import json, os, re, subprocess, sys
from multiprocessing import Pool

def gaps(v, db=-32, mind=0.30):
    p = subprocess.run(["ffmpeg","-v","info","-i",v,"-af",f"silencedetect=noise={db}dB:d={mind}",
                        "-f","null","-"], capture_output=True, text=True)
    e = p.stderr
    starts = [float(x) for x in re.findall(r"silence_start: ([0-9.]+)", e)]
    ends = [float(x) for x in re.findall(r"silence_end: ([0-9.]+)", e)]
    D = float(subprocess.run(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",v],
                             capture_output=True,text=True).stdout.strip())
    out=[]
    for i,s in enumerate(starts):
        en = ends[i] if i < len(ends) else D
        if s <= 0.05 or en >= D-0.15:   # صمت في الأول/الآخر مش فجوة
            continue
        out.append((round(s,2), round(en,2), round(en-s,2)))
    return out, D

def job(v):
    try:
        g, D = gaps(v)
        return os.path.basename(v), {"dur": round(D,2), "gaps": g,
                                     "over": [x for x in g if x[2] > 0.4]}
    except Exception as ex:
        return os.path.basename(v), {"error": str(ex)}

if __name__ == "__main__":
    files=[l.strip() for l in open("/tmp/episodes.txt",encoding="utf-8") if l.strip()]
    with Pool(4) as p: res=dict(p.map(job, files))
    json.dump(res, open("/tmp/qa/gaps.json","w"), ensure_ascii=False, indent=1)
    for k,r in res.items():
        if "error" in r: print(k,"خطأ",r["error"]); continue
        o=r["over"]
        print(f"{k[:36]:38s} {r['dur']:6.1f}ث فجوات>٠٫٤={len(o)}  " +
              (" · ".join(f"{a}–{b} ({c}ث)" for a,b,c in o[:5]) if o else "نضيف"))
