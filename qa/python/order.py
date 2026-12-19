"""ترتيب عناصر الكارت — قرار ٢٦٩ (من فوق لتحت):
اسم القناة + الخط الذهبي ← سؤال القفلة ← زر المشاركة ← «ليصلك زاد جديد كل يوم» ← زرار المنصة

الفحص القاطع: لازم يكون فيه سطر نص بين زر المشاركة وزرار المنصة (سطر الوعد).
لو مفيش → الترتيب غلط.
"""
import numpy as np
from PIL import Image

import btns


def lines(path, thr=185, min_h=0.006):
    im = np.asarray(Image.open(path).convert("RGB")).astype(np.float32)
    H, W, _ = im.shape
    lum = im.mean(axis=2)
    bright = lum > thr
    prof = bright.sum(axis=1) / W
    out, cur = [], None
    for y in range(H):
        if prof[y] > 0.015:
            cur = [y, y] if cur is None else [cur[0], y]
        elif cur:
            if cur[1] - cur[0] >= H * min_h:
                out.append((cur[0] / H, cur[1] / H))
            cur = None
    if cur:
        out.append((cur[0] / H, cur[1] / H))
    return out


def _surround_dark(im, y0, y1, pad=8):
    """هل النص ده مرسوم على خلفية الكارت الغامقة ولا جوه زرار ملوّن؟"""
    H, W, _ = im.shape
    a = max(0, y0 - pad - 6)
    b = min(H, y0 - 2)
    c = min(H, y1 + 8)
    d = min(H, y1 + pad + 8)
    bands = []
    if b > a:
        bands.append(im[a:b])
    if d > c:
        bands.append(im[c:d])
    if not bands:
        return False, None
    px = np.concatenate([x.reshape(-1, 3) for x in bands], axis=0).astype(np.float32)
    mean = px.mean(axis=0)
    sat = float(px.max(axis=1).mean() - px.min(axis=1).mean())
    lum = float(mean.mean())
    return (lum < 75 and sat < 40), [int(v) for v in mean]


def check(path):
    """قرار ٢٦٩ مبسّط: سطر الوعد لازم يكون تحت زر المشاركة ومرسوم على خلفية الكارت."""
    im = np.asarray(Image.open(path).convert("RGB")).astype(np.float32)
    H, W, _ = im.shape
    c = btns.classify_card(path)
    sh = c["share_btn"]
    ls = lines(path)
    res = {"share": sh and (round(sh["y0"], 3), round(sh["y1"], 3))}
    if not sh:
        res["verdict"] = "غير قابل للقياس"
        res["why"] = "مفيش زر مشاركة"
        return res
    sc = (sh["y0"] + sh["y1"]) / 2
    below = [l for l in ls if (l[0] + l[1]) / 2 > sc]
    res["lines_below"] = [(round(a, 3), round(b, 3)) for a, b in below[:4]]
    for a, b in below:
        if a - sh["y1"] > 0.06:
            break
        ok, col = _surround_dark(im, int(a * H), int(b * H))
        if ok:
            res["verdict"] = "PASS"
            res["promise_line"] = (round(a, 3), round(b, 3))
            res["why"] = f"سطر الوعد لازق تحت زر المشاركة (فرق {round(a - sh['y1'], 3)}) على خلفية الكارت {col}"
            return res
    res["verdict"] = "FAIL"
    res["why"] = ("مفيش سطر وعد تحت زر المشاركة على خلفية الكارت — الترتيب مخالف لقرار ٢٦٩"
                  if below else "مفيش أي نص تحت زر المشاركة")
    return res


if __name__ == "__main__":
    import glob
    for p in sorted(glob.glob("/tmp/qa/cards/*.png")):
        n = p.split("/")[-1]
        if n.startswith(("zoom", "nc_", "z_")):
            continue
        r = check(p)
        print(f"{n[:36]:38s} {r['verdict']:18s} share={r.get('share')} plat={r.get('platform')} "
              f"between={r.get('between')} above={r.get('above_count')}")
