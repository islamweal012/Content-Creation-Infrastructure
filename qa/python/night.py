"""قرار ٢٨٦-٢: ليل ولا نهار لكل لقطة — من سطوع الفريم (حساب، مش موديل)."""
import json, os, subprocess, sys, tempfile, shutil
import numpy as np
from PIL import Image

def luma(v, t, td, tag):
    o=os.path.join(td,tag+".png")
    subprocess.run(["ffmpeg","-v","error","-y","-ss",f"{t:.2f}","-i",v,"-frames:v","1",
                    "-vf","scale=64:114",o],capture_output=True)
    if not os.path.exists(o): return None
    a=np.asarray(Image.open(o).convert("L"),dtype=np.float32)
    return float(a.mean())

def classify(m, p95=None, bright=None):
    """٣ حالات بس: ليل مؤكد · نهار مؤكد · مشكوك (محتاج فريم).
    قاعدة القمر: أي قمر/سماء ليل/نجوم = ليل مهما كان السطوع — الحكم النهائي للفريم مش للرقم."""
    if m is None: return "غير مقيس"
    if m >= 75: return "نهار"
    if m < 45 and (bright is None or bright < 3.0):
        return "ليل"
    return "مشكوك — محتاج فريم"

def run(v):
    R=json.load(open("/tmp/qa/repeat.json"))
    key=[k for k in R if k in v or v.endswith(k)]
    td=tempfile.mkdtemp()
    try:
        b=R[key[0]]["bounds"] if key else None
        if not b:
            d=float(subprocess.run(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",v],
                                   capture_output=True,text=True).stdout.strip())
            n=max(1,int(d//3)); b=[(i*d/n,(i+1)*d/n) for i in range(n)]
        out=[]
        for i,(s,e) in enumerate(b):
            o=os.path.join(td,f"f{i:03d}.png")
            m=luma(v,(s+e)/2,td,f"f{i:03d}")
            p95=bright=None
            if os.path.exists(o):
                a=np.asarray(Image.open(o).convert("L"),dtype=np.float32)
                p95=float(np.percentile(a,95)); bright=float(100*(a>180).mean())
            out.append({"i":i,"start":round(s,1),"end":round(e,1),"luma":round(m,1) if m is not None else None,
                        "p95":round(p95,1) if p95 is not None else None,
                        "bright_pct":round(bright,2) if bright is not None else None,
                        "cls":classify(m,p95,bright)})
        return out
    finally:
        shutil.rmtree(td,ignore_errors=True)

if __name__=="__main__":
    res={}
    for v in sys.argv[1:]:
        r=run(v); res[os.path.basename(v)]=r
        from collections import Counter
        c=Counter(x["cls"] for x in r)
        print(f"== {os.path.basename(v)[:34]} لقطات={len(r)} " + " · ".join(f"{k}={n}" for k,n in c.items()))
        for x in r:
            print(f"   {x['start']:5.1f}–{x['end']:5.1f}ث  luma={x['luma']:6.1f}  {x['cls']}")
    json.dump(res,open("/tmp/qa/night.json","w"),ensure_ascii=False,indent=1)
