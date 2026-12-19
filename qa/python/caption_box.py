"""كشف بوكس الكابشن بطريقة الحدود: نطاق النص نفسه + استقامة الحدّ + تجانس جوّه.

الفرق عن المحاولة القديمة: مش بنقيس متوسط الصفوف على الفريم كله — بنحدد نطاق النص
الأول، وبعدين بندوّر على حدّ رأسي مستقيم على شماله ويمينه، وبنتأكد إن اللي جوّه
أغمق وأكثر تجانسًا من اللي برّه.
"""
import glob, json, os, shutil, subprocess, sys
import numpy as np
from PIL import Image

def band_of(a):
    h = a.shape[0]
    return a[int(h*0.55):int(h*0.95), :]

def text_box(lum, thr=190):
    m = lum > thr
    ys, xs = np.nonzero(m)
    if len(ys) < 120:            # مفيش نص كفاية
        return None
    # نستبعد اللوجو فوق: النص في النص التاني من الشريط
    h = lum.shape[0]
    keep = ys > h*0.25
    ys, xs = ys[keep], xs[keep]
    if len(ys) < 120:
        return None
    return int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())

def edge_strength(prof, i, r=2):
    if i-r < 0 or i+r >= len(prof): return 0.0
    return abs(prof[i+r] - prof[i-r])

def check(path, min_step=9.0, max_inner_std=16.0, min_straight=0.55):
    a = np.asarray(Image.open(path).convert("L"), dtype=np.float32)
    band = band_of(a)
    H, W = band.shape
    tb = text_box(band)
    if tb is None:
        return {"frame": os.path.basename(path), "verdict": "غير قابل للقياس",
                "why": "مفيش نص كابشن في الكادر", "score": 0.0}
    x0, x1, y0, y1 = tb
    rows = slice(max(0, y0-6), min(H, y1+7))
    prof = band[rows, :].mean(axis=0)
    best = {"score": 0.0, "verdict": "PASS"}
    for side, rng in (("left", range(max(2, x0-160), max(3, x0-8))),
                      ("right", range(min(W-3, x1+9), min(W-2, x1+160)))):
        for i in rng:
            step = edge_strength(prof, i)
            if step < min_step:
                continue
            inside = prof[i+3:i+40] if side == "left" else prof[max(0,i-40):i-3]
            outside = prof[max(0,i-60):i-6] if side == "left" else prof[i+6:i+60]
            if len(inside) < 8 or len(outside) < 8:
                continue
            if inside.mean() > outside.mean() - min_step:
                continue
            # استقامة: نفس الحدّ في كام صف
            col = band[rows, i]
            coln = band[rows, i-4]
            straight = float((np.abs(col - coln) > min_step).mean())
            inner_std = float(inside.std())
            if straight < min_straight or inner_std > max_inner_std:
                continue
            score = min(1.0, (step/40.0) * straight)
            if score > best["score"]:
                best = {"score": round(score,3), "verdict": "FAIL",
                        "side": side, "x": int(i), "step": round(float(step),1),
                        "straight": round(straight,2), "inner_std": round(inner_std,1)}
    return {"frame": os.path.basename(path), **best}

if __name__ == "__main__":
    out = []
    for p in sys.argv[1:]:
        r = check(p); out.append(r)
        print(f"{r['frame']:12s} {r['verdict']:16s} score={r.get('score')} "
              f"{r.get('side','')} step={r.get('step','')} straight={r.get('straight','')} inner_std={r.get('inner_std','')}")
    json.dump(out, open("/tmp/qa/box_cal.json","w"), ensure_ascii=False, indent=1)
