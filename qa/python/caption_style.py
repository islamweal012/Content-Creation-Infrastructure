"""قرار ٢٣٣ · ٢١٦ — الكابشن من غير بوكس أسود، والكلمة المنطوقة ذهبية #C9A227.

بيشتغل على فريم واحد أو على فيديو (بياخد فريم من نص كل جملة).
١) بوكس أسود: مستطيل معتم واسع ورا النص (سطوع منخفض + تغطية مساحة).
٢) الكلمة الذهبية: بكسلات قريبة من #C9A227 داخل نطاق الكابشن.
"""
import glob, os, subprocess, sys, tempfile, shutil
import numpy as np
from PIL import Image

GOLD = np.array([201, 162, 39])

def caption_band(a):
    h = a.shape[0]
    return a[int(h*0.62):int(h*0.92), :, :]

def black_box_score(a):
    """بوكس = حدّ أفقي حاد ومستقيم بعرض الفريم، وجوّه أغمق من برّه.
    مشهد ضلمة مالهوش حدّ أفقي مستقيم بعرض ٦٠٪ من الصورة."""
    band = caption_band(a).astype(np.float32)
    lum = band.mean(axis=2)
    H, W = lum.shape
    row_mean = lum.mean(axis=1)
    # استقامة الصف: نسبة البكسل القريبة من متوسط الصف
    row_flat = (np.abs(lum - row_mean[:, None]) < 18).mean(axis=1)
    best = 0.0
    for i in range(3, H-3):
        step = abs(row_mean[i+1] - row_mean[i-1])
        if step < 14:            # مفيش خطوة سطوع
            continue
        if row_flat[i] < 0.75:   # الحدّ مش مستقيم بعرض الفريم
            continue
        inside = row_mean[i-1] if row_mean[i+1] > row_mean[i-1] else row_mean[i+1]
        outside = row_mean[i+1] if row_mean[i+1] > row_mean[i-1] else row_mean[i-1]
        if outside - inside < 14:
            continue
        best = max(best, min(1.0, (outside - inside) / 60.0))
    return round(best, 3)


def gold_frac(a):
    band = caption_band(a).astype(np.int16)
    d = np.sqrt(((band - GOLD) ** 2).sum(axis=2))
    return float((d < 60).mean())

def check_frame(path, box_thr=0.30, gold_min=0.0008):
    a = np.asarray(Image.open(path).convert("RGB"))
    b = black_box_score(a)
    g = gold_frac(a)
    box = "FAIL" if b >= box_thr else "PASS"
    gold = "PASS" if g >= gold_min else "FAIL"
    return {"frame": os.path.basename(path), "box_score": round(b,3), "box": box,
            "gold_frac": round(g,6), "gold": gold,
            "verdict": "FAIL" if (box == "FAIL" or gold == "FAIL") else "PASS"}

def frames(video, fps=1):
    td = tempfile.mkdtemp()
    subprocess.run(["ffmpeg","-v","error","-y","-i",video,"-vf",f"fps={fps}",
                    os.path.join(td,"f%04d.png")],capture_output=True)
    return td, sorted(glob.glob(os.path.join(td,"f*.png")))

if __name__ == "__main__":
    for p in sys.argv[1:]:
        if p.lower().endswith((".mp4",".mov",".mkv")):
            td, fs = frames(p)
            try:
                res = [check_frame(f) for f in fs]
                bad_box = [r for r in res if r["box"]=="FAIL"]
                no_gold = [r for r in res if r["gold"]=="FAIL"]
                print(f"{os.path.basename(p)}: فريمات={len(res)} · بوكس أسود في {len(bad_box)} · مفيش ذهبي في {len(no_gold)}")
                for r in (bad_box+no_gold)[:5]: print("   ", r)
            finally:
                shutil.rmtree(td, ignore_errors=True)
        else:
            print(check_frame(p))
