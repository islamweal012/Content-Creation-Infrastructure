"""تكرار اللقطات جوّه الحلقة — قفزات RMSE عند 4fps (عتبة 0.8) + بصمة اللقطة."""
import glob, json, os, shutil, subprocess, sys, tempfile
import numpy as np
from PIL import Image

def dur_of(v):
    p = subprocess.run(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",v],
                       capture_output=True, text=True)
    return float(p.stdout.strip())

def frames(v, fps=4, w=64):
    td = tempfile.mkdtemp()
    subprocess.run(["ffmpeg","-v","error","-y","-i",v,"-vf",f"fps={fps},scale={w}:-2",
                    os.path.join(td,"f%05d.png")], capture_output=True)
    return td, sorted(glob.glob(os.path.join(td,"f*.png")))

def vec(p):
    a = np.asarray(Image.open(p).convert("L"), dtype=np.float32)
    return (a - a.mean())/(a.std()+1e-6)

def dhash(p):
    b = np.asarray(Image.open(p).convert("L").resize((17,16), Image.LANCZOS), dtype=np.int16)
    bits = 0
    for x in (b[:,1:] > b[:,:-1]).flatten():
        bits = (bits << 1) | int(x)
    return bits

def check(v, fps=4, jump=0.8, rmax=0.70, hmax=24):
    td, fs = frames(v, fps)
    try:
        V = [vec(p) for p in fs]
        D = dur_of(v)
        cs = [ (i+1)/fps for i in range(1,len(V))
               if float(np.sqrt(((V[i]-V[i-1])**2).mean())) >= jump ]
        cs = [c for c in cs if c > 0.4 and c < D-0.4]
        b = [0.0] + cs + [D]
        sh = [(b[i], b[i+1]) for i in range(len(b)-1) if b[i+1]-b[i] > 0.3]
        mid = [min(len(fs)-1, max(0, int(round((s+(e-s)/2)*fps))-1)) for s,e in sh]
        S = [(V[m], dhash(fs[m])) for m in mid]
        dups = []
        for i in range(len(sh)):
            for j in range(i+2, len(sh)):
                r = float(np.sqrt(((S[i][0]-S[j][0])**2).mean()))
                h = bin(S[i][1]^S[j][1]).count("1")
                if r <= rmax and h <= hmax:
                    dups.append({"a": round(sh[i][0],1), "b": round(sh[j][0],1),
                                 "rmse": round(r,2), "ham": h})
        lens = [round(e-s,1) for s,e in sh]
        return {"duration": round(D,2), "shot_count": len(sh), "shot_lens": lens,
                "cuts": [round(c,1) for c in cs],
                "bounds": [(round(s,1), round(e,1)) for s,e in sh],
                "dups": dups, "avg": round(sum(lens)/len(lens),1), "longest": max(lens),
                "verdict": "FAIL" if dups else "PASS"}
    finally:
        shutil.rmtree(td, ignore_errors=True)

if __name__ == "__main__":
    for v in sys.argv[1:]:
        r = check(v)
        print(f"{os.path.basename(v)[:40]:42s} {r['duration']:6.1f}ث لقطات={r['shot_count']:3d} متوسط={r['avg']:5.1f}ث أطول={r['longest']:5.1f}ث مكرر={len(r['dups'])}")
        for d in r["dups"][:8]:
            print(f"      {d['a']}s ≈ {d['b']}s rmse={d['rmse']} ham={d['ham']}")
