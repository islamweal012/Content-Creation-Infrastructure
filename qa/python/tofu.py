"""كشف مربع الحرف الناقص (tofu) — مستطيل ساطع أملس، حساب بحت بلا موديل.

الفكرة: الحرف العربي في الكابشن خطوط رفيعة. المربع الناقص مستطيل أملس:
حدود مستقيمة + جوّه فاضي (إطار) أو مليان. بنقيس استقامة الحدود ونسبة الملء.
"""
import glob, json, os, shutil, subprocess, sys, tempfile
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

def frames(v, fps=2, w=1080, y0=0.55, y1=0.95):
    td = tempfile.mkdtemp()
    H = int(1080*16/9)
    subprocess.run(["ffmpeg","-v","error","-y","-i",v,"-vf",
                    f"fps={fps},crop=1080:{int(H*(y1-y0))}:0:{int(H*y0)}",
                    os.path.join(td,"f%05d.png")], capture_output=True)
    return td, sorted(glob.glob(os.path.join(td,"f*.png")))

def candidates(path):
    a = np.asarray(Image.open(path).convert("L"), dtype=np.float32)
    mask = a > 205
    lab, n = ndi.label(mask)
    out = []
    for sl in ndi.find_objects(lab):
        if sl is None: continue
        h = sl[0].stop - sl[0].start; w = sl[1].stop - sl[1].start
        if not (16 <= w <= 90 and 20 <= h <= 95): continue
        sub = mask[sl]
        fill = sub.mean()
        # إطار: الحدود ساطعة والوسط فاضي
        edge = np.concatenate([sub[0,:], sub[-1,:], sub[:,0], sub[:,-1]])
        inner = sub[3:-3, 3:-3]
        if inner.size == 0: continue
        edge_ok = edge.mean() > 0.85
        inner_empty = inner.mean() < 0.25
        solid = fill > 0.80
        # استقامة: نسبة الصفوف/الأعمدة الممتلئة على الحد
        if (edge_ok and inner_empty) or solid:
            ar = w / h
            if 0.35 <= ar <= 2.0:
                out.append({"w": int(w), "h": int(h), "fill": round(float(fill),2),
                            "ar": round(float(ar),2), "solid": bool(solid),
                            "x": int(sl[1].start), "y": int(sl[0].start)})
    return out

def run(v, fps=2):
    td, fs = frames(v, fps)
    try:
        hits = []
        for i, f in enumerate(fs):
            c = candidates(f)
            if c:
                hits.append({"t": round(i/fps,2), "boxes": c})
        return hits, len(fs)
    finally:
        shutil.rmtree(td, ignore_errors=True)

if __name__ == "__main__":
    for v in sys.argv[1:]:
        hits, n = run(v)
        print(f"== {os.path.basename(v)}  فريمات={n}  لحظات فيها مرشح={len(hits)}")
        for h in hits[:20]:
            print(f"   {h['t']:6.2f}ث " + " · ".join(f"{b['w']}x{b['h']} ملء={b['fill']} solid={b['solid']}" for b in h["boxes"][:3]))
        json.dump(hits, open("/tmp/qa/tofu-hits.json","w"), ensure_ascii=False, indent=1)
