"""قرار ٢٨٤ — بوابة المؤثرات: كل مؤثر مستخدم لازم يكون في allowed أو contextual،
ومعاه sync_at، وunder_voiceover_db مطبّق، ومؤثر واحد لكل نقلة، والدرام مرة واحدة."""
import csv, json, os, sys

CSV = {"allowed": "qa/sfx-allowed.csv", "contextual": "qa/sfx-contextual.csv",
       "blocked": "qa/sfx-blocked.csv"}

def load(root):
    t = {}
    for k, p in CSV.items():
        fp = os.path.join(root, p)
        with open(fp, encoding="utf-8-sig") as fh:
            for row in csv.DictReader(fh):
                t[row["id"]] = (k, row)
    return t

def check(manifest_path, root="."):
    T = load(root)
    data = json.load(open(manifest_path, encoding="utf-8"))
    sfx = data.get("sfx")
    if sfx is None:
        return {"verdict": "معلّق", "why": "مفيش حقل sfx في المانيفست", "n": 0, "fails": []}
    fails, drums, per_trans = [], 0, {}
    for e in sfx:
        i = e.get("id") or e.get("file")
        kind = T.get(i, ("غير موجود", {}))[0]
        if kind == "blocked":
            fails.append((i, "المؤثر في قائمة الممنوع"))
        elif kind == "غير موجود":
            fails.append((i, "المؤثر مش في أي قائمة من الثلاثة"))
        if "sync_at" not in e or e["sync_at"] in (None, ""):
            fails.append((i, "مفيش sync_at"))
        if "under_voiceover_db" not in e:
            fails.append((i, "مفيش under_voiceover_db مطبّق"))
        if i == "cinematic-drum-big":
            drums += 1
        key = round(float(e.get("at", 0)), 1)
        per_trans.setdefault(key, []).append(i)
    for at, ids in per_trans.items():
        if len(ids) > 1:
            fails.append((f"{at}s", f"{len(ids)} مؤثرات على نقلة واحدة: {', '.join(ids)}"))
    if drums > 1:
        fails.append(("cinematic-drum-big", f"اتستخدم {drums} مرات (الحد ١)"))
    return {"verdict": "FAIL" if fails else "PASS", "n": len(sfx), "fails": fails}

if __name__ == "__main__":
    for m in sys.argv[1:]:
        print(m, check(m, root=os.environ.get("REPO", ".")))
