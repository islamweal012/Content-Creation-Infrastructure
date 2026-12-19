#!/usr/bin/env python3
"""فحص تكرار اللقطات قبل أي حلقة — بصمة اسم (md5) + بصمة بصرية (dhash)."""
import sys, os, json, hashlib, glob, subprocess, tempfile
from PIL import Image

def dhash(path, size=8):
    tmp = tempfile.mktemp(suffix=".jpg")
    dur = float(subprocess.run(["ffprobe","-v","error","-show_entries","format=duration",
        "-of","csv=p=0",path],capture_output=True,text=True).stdout.strip() or 0)
    subprocess.run(["ffmpeg","-v","quiet","-y","-ss",f"{max(dur*0.4,0.1):.2f}","-i",path,
        "-frames:v","1","-vf",f"scale={size+1}:{size}","-q:v","3",tmp],check=False)
    try:
        im = Image.open(tmp).convert("L").resize((size+1, size))
    finally:
        if os.path.exists(tmp): os.remove(tmp)
    px = list(im.getdata()); bits = 0
    for r in range(size):
        for c in range(size):
            bits = (bits<<1) | (px[r*(size+1)+c] > px[r*(size+1)+c+1])
    return bits

def files_of(folder):
    for nm in ("MANIFEST.json","manifest.json"):
        man = os.path.join(folder, nm)
        if os.path.exists(man):
            data = json.load(open(man, encoding="utf-8"))
            if isinstance(data, dict): data = data.get("clips") or data.get("items") or []
            return [os.path.join(folder, x["file"]) for x in data if isinstance(x, dict) and x.get("file")]
    return sorted(glob.glob(os.path.join(folder, "*.mp4")))

def fp(path):
    return hashlib.md5(open(path,"rb").read()).hexdigest(), dhash(path)

def main():
    if len(sys.argv) < 2:
        print("usage: repeat_check.py NEW_DIR [--history d1 d2 ...]"); sys.exit(1)
    new_dir = sys.argv[1]
    hist = sys.argv[sys.argv.index("--history")+1:] if "--history" in sys.argv else []
    old = []
    for d in hist[-5:]:
        for f in files_of(d):
            if os.path.exists(f): old.append((f,)+fp(f))
    blocked, seen = 0, {}
    for f in files_of(new_dir):
        if not os.path.exists(f): continue
        md, dh = fp(f)
        if md in seen:
            print(f"BLOCK مكرر جوه نفس الحلقة: {os.path.basename(f)} = {seen[md]}"); blocked += 1
        seen[md] = os.path.basename(f)
        for of, omd, odh in old:
            if md == omd:
                print(f"BLOCK بصمة اسم: {os.path.basename(f)} == {os.path.relpath(of)}"); blocked += 1
            elif bin(dh ^ odh).count("1") <= 6:
                print(f"BLOCK بصمة بصرية (d={bin(dh^odh).count('1')}): {os.path.basename(f)} ≈ {os.path.relpath(of)}"); blocked += 1
    print(("FAIL " if blocked else "PASS ") + f"— {blocked} تكرار")
    sys.exit(1 if blocked else 0)

main()
