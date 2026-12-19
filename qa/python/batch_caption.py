import json, os, sys
from concurrent.futures import ThreadPoolExecutor
import caption as C
def one(item):
    name, path = item
    segf=f"/tmp/segs/{name}.json"; out=f"/tmp/qa/cap-{name.replace(' ','_')}.json"
    if not os.path.exists(segf): return name,"مفيش ترانسكريبت"
    try:
        segs=json.load(open(segf,encoding="utf-8"))
        C.run(path, segs, out, workers=4)
        R=json.load(open(out,encoding="utf-8"))
        from collections import Counter
        return name, f"{len(R)} جملة " + " ".join(f"{k}={v}" for k,v in Counter(r['verdict'] for r in R).items())
    except Exception as e:
        return name, f"خطأ {e}"
if __name__=="__main__":
    items=[l.strip().split("|") for l in open(sys.argv[1],encoding="utf-8") if l.strip()]
    with ThreadPoolExecutor(3) as ex:
        for n,s in ex.map(one, items): print(f"{n:22s} {s}", flush=True)
