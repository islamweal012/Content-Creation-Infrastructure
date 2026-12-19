"""تقطيع مشاهد من فريمات صغيرة: فرق RMSE بين كل فريمين متتاليين."""
import glob, os, shutil, subprocess, tempfile
import numpy as np
from PIL import Image

def frames(v, fps=4, w=64):
    td = tempfile.mkdtemp()
    subprocess.run(["ffmpeg","-v","error","-y","-i",v,"-vf",f"fps={fps},scale={w}:-2",
                    os.path.join(td,"f%05d.png")], capture_output=True)
    return td, sorted(glob.glob(os.path.join(td,"f*.png")))

def vecs(paths):
    out = []
    for p in paths:
        a = np.asarray(Image.open(p).convert("L"), dtype=np.float32)
        out.append((a - a.mean())/(a.std()+1e-6))
    return out

def jumps(v, fps=4, w=64):
    td, fs = frames(v, fps, w)
    try:
        V = vecs(fs)
        d = [float(np.sqrt(((V[i]-V[i-1])**2).mean())) for i in range(1,len(V))]
        return d, fps, len(V)
    finally:
        shutil.rmtree(td, ignore_errors=True)

if __name__ == "__main__":
    d, fps, n = jumps("/downloads/الخلوة — يوتيوب — v6 — faststart.mp4")
    print("فريمات:", n, "fps:", fps)
    known = [8.0, 14.1, 30.4, 41.6, 54.1]
    print("قيم عند القطعات المعروفة (thr0.10):")
    for k in known:
        i = int(round(k*fps))
        lo, hi = max(0,i-2), min(len(d), i+2)
        print(f"  t={k:5.1f}  " + " ".join(f"{d[j]:.2f}" for j in range(lo,hi)) + f"   (max {max(d[lo:hi]):.2f})")
    arr = np.array(d)
    print(f"\nتوزيع: وسيط={np.median(arr):.2f}  p90={np.percentile(arr,90):.2f}  p95={np.percentile(arr,95):.2f}  max={arr.max():.2f}")
    top = np.argsort(arr)[::-1][:18]
    print("أكبر ١٨ قفزة:", " ".join(f"{(i+1)/fps:.1f}s={arr[i]:.2f}" for i in sorted(top)))
