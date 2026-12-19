#!/usr/bin/env python3
"""يولّد/يصحّح مانيفست الحلقة من الملفات نفسها (ffprobe) — ممنوع القيم بالإيد."""
import sys, os, json, hashlib, subprocess, tempfile, warnings
warnings.filterwarnings("ignore")
from PIL import Image

def probe(p):
    out = subprocess.run(["ffprobe","-v","error","-select_streams","v:0","-show_entries",
        "stream=width,height,r_frame_rate,codec_name","-show_entries","format=duration",
        "-of","json",p],capture_output=True,text=True).stdout
    d = json.loads(out or "{}")
    s = (d.get("streams") or [{}])[0]
    dur = float(d.get("format",{}).get("duration") or 0)
    aud = subprocess.run(["ffprobe","-v","error","-select_streams","a","-show_entries",
        "stream=index","-of","csv=p=0",p],capture_output=True,text=True).stdout.strip()
    return {"resolution":f"{s.get('width')}x{s.get('height')}","duration":round(dur,2),
            "fps":s.get("r_frame_rate",""),"codec":s.get("codec_name",""),"has_audio":bool(aud)}

def dhash(p,size=8):
    tmp=tempfile.mktemp(suffix=".jpg")
    dur=float(subprocess.run(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",p],
        capture_output=True,text=True).stdout.strip() or 0)
    subprocess.run(["ffmpeg","-v","quiet","-y","-ss",f"{max(dur*0.4,0.1):.2f}","-i",p,"-frames:v","1",
        "-vf",f"scale={size+1}:{size}","-q:v","3",tmp])
    im=Image.open(tmp).convert("L").resize((size+1,size)); os.remove(tmp)
    px=list(im.getdata()); b=0
    for r in range(size):
        for c in range(size): b=(b<<1)|(px[r*(size+1)+c]>px[r*(size+1)+c+1])
    return f"{b:016x}"

def run(folder):
    man = os.path.join(folder,"manifest.json")
    if not os.path.exists(man): print("SKIP no manifest:",folder); return
    data = json.load(open(man,encoding="utf-8"))
    changed = missing = 0
    for it in data:
        p = os.path.join(folder, it["file"])
        if not os.path.exists(p): print("MISSING", p); missing += 1; continue
        pr = probe(p)
        if it.get("resolution") != pr["resolution"] or it.get("duration") != pr["duration"]: changed += 1
        it.update(pr)
        it["md5"] = hashlib.md5(open(p,"rb").read()).hexdigest()
        it["dhash"] = dhash(p)
    json.dump(data, open(man,"w",encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"{os.path.basename(folder):12} entries={len(data):3} fixed={changed:3} missing={missing}")

for f in sys.argv[1:]: run(f)
