import json, os, sys
from multiprocessing import Pool
from repeat import check
files = [l.strip() for l in open("/tmp/episodes.txt", encoding="utf-8") if l.strip()]
def job(v):
    try:
        r = check(v)
        return (os.path.basename(v), r)
    except Exception as e:
        return (os.path.basename(v), {"error": str(e)})
if __name__ == "__main__":
    with Pool(4) as p:
        res = dict(p.map(job, files))
    json.dump(res, open("/tmp/qa/repeat.json","w"), ensure_ascii=False, indent=1)
    for k, r in res.items():
        if "error" in r:
            print(f"{k[:38]:40s} خطأ {r['error']}"); continue
        print(f"{k[:38]:40s} {r['duration']:6.1f}ث لقطات={r['shot_count']:3d} متوسط={r['avg']:5.1f}ث أطول={r['longest']:5.1f}ث مكرر={len(r['dups'])}")
        for d in r["dups"][:6]:
            print(f"      مكرر: {d['a']}s ≈ {d['b']}s rmse={d['rmse']} ham={d['ham']}")
