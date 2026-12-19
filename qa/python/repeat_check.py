#!/usr/bin/env python3
"""فحص تكرار اللقطات — md5 + dhash. بيقرأ القيم من المانيفست لو موجودة، ويحسبها لو لأ."""
import sys, os, json, hashlib, glob, subprocess, tempfile, warnings
warnings.filterwarnings("ignore")
from PIL import Image

def dhash(path, size=8):
    tmp = tempfile.mktemp(suffix=".jpg")
    dur = float(subprocess.run(["ffprobe","-v","error","-show_entries","format=duration",
        "-of","csv=p=0",path],capture_output=True,text=True).stdout.strip() or 0)
    subprocess.run(["ffmpeg","-v","quiet","-y","-ss",f"{max(dur*0.4,0.1):.2f}","-i",path,
        "-frames:v","1","-vf",f"scale={size+1}:{size}","-q:v","3",tmp])
    im = Image.open(tmp).convert("L").resize((size+1, size)); os.remove(tmp)
    px = list(im.getdata()); b = 0
    for r in range(size):
        for c in range(size):
            b = (b<<1) | (px[r*(size+1)+c] > px[r*(size+1)+c+1])
    return b

def entries(folder):
    for nm in ("manifest.json","MANIFEST.json"):
        man = os.path.join(folder, nm)
        if os.path.exists(man):
            data = json.load(open(man, encoding="utf-8"))
            if isinstance(data, dict): data = data.get("clips") or data.get("items") or []
            return [(os.path.join(folder, x["file"]), x) for x in data if isinstance(x, dict) and x.get("file")]
    return [(f, {}) for f in sorted(glob.glob(os.path.join(folder, "*.mp4")))]

def fp(path, meta):
    md = meta.get("md5") or hashlib.md5(open(path,"rb").read()).hexdigest()
    dh = meta.get("dhash")
    dh = int(dh,16) if dh else dhash(path)
    return md, dh

def main():
    if len(sys.argv) < 2:
        print("usage: repeat_check.py NEW_DIR [--history d1 d2 ...]"); sys.exit(1)
    new_dir = sys.argv[1]
    hist = sys.argv[sys.argv.index("--history")+1:] if "--history" in sys.argv else []
    old = []
    for d in hist[-5:]:
        for f, meta in entries(d):
            if os.path.exists(f): old.append((f,)+fp(f,meta))
    blocked, seen = 0, {}
    for f, meta in entries(new_dir):
        if not os.path.exists(f): continue
        md, dh = fp(f, meta)
        if md in seen:
            print(f"BLOCK مكرر جوه نفس الحلقة: {os.path.basename(f)} = {seen[md]}"); blocked += 1
        seen[md] = os.path.basename(f)
        for of, omd, odh in old:
            if md == omd:
                print(f"BLOCK بصمة اسم: {os.path.basename(f)} == {os.path.relpath(of)}"); blocked += 1
            elif bin(dh ^ odh).count("1") <= 6:
                print(f"BLOCK بصمة بصرية (d={bin(dh^odh).count('1')}): {os.path.basename(f)} ~ {os.path.relpath(of)}"); blocked += 1
    print(("FAIL " if blocked else "PASS ") + f"— {blocked} تكرار")
    sys.exit(1 if blocked else 0)

main()
