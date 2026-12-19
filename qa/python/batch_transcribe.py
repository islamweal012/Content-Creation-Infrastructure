import json, os, sys
from concurrent.futures import ThreadPoolExecutor
import transcribe as T
KEY="/home/sandbox/.vault/gemini-api-key-005ffd/password"
def one(item):
    name, path = item
    out = f"/tmp/segs/{name}.json"
    if os.path.exists(out) and os.path.getsize(out) > 50:
        return name, "موجود"
    try:
        segs = T.timed(path, KEY)
        json.dump(segs, open(out,"w"), ensure_ascii=False, indent=1)
        return name, f"{len(segs)} جملة"
    except Exception as e:
        return name, f"خطأ {e}"
if __name__=="__main__":
    items=[l.strip().split("|") for l in open("/tmp/todo_segs.txt",encoding="utf-8") if l.strip()]
    with ThreadPoolExecutor(3) as ex:
        for name, st in ex.map(one, items):
            print(f"{name:28s} {st}", flush=True)
