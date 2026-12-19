#!/usr/bin/env python3
"""فحص ألوان كارت الحديث/النهاية: خلفية #191510 شبه شفافة + حدود ذهبية #C9A227."""
import numpy as np
from PIL import Image

BG = (25, 21, 16)      # #191510
GOLD = (201, 162, 39)  # #C9A227


def measure(path, box=None):
    """box = (x0,y0,x1,y1) نسبي 0..1. الافتراضي: منطقة كارت الحديث."""
    im = Image.open(path).convert("RGB")
    W, H = im.size
    if box is None:
        box = (0.10, 0.58, 0.90, 0.75)      # نطاق كارت الحديث (حول y=1250)
    x0, y0, x1, y1 = [int(v * s) for v, s in zip(box, (W, H, W, H))]
    a = np.asarray(im.crop((x0, y0, x1, y1))).astype(np.int16)

    # الخلفية: أغمق ٤٠٪ من بكسلات المنطقة (النص مش خلفية)
    lum = a.mean(axis=2)
    dark = a[lum <= np.percentile(lum, 40)]
    mean = dark.mean(axis=0) if len(dark) else np.zeros(3)

    # الذهبي: مسافة لونية أقل من ٤٥
    d = np.sqrt(((a - np.array(GOLD)) ** 2).sum(axis=2))
    gold = float((d < 45).mean())

    # الحياد الدافي: R ≥ G ≥ B تقريبًا (خلفية #191510 دافية)
    warm = bool(mean[0] >= mean[1] >= mean[2] - 2)

    return {"bg_mean": [int(v) for v in mean],
            "lum": round(float(mean.mean()), 1),
            "std": round(float(dark.std()), 1),
            "gold_frac": round(gold, 4),
            "warm_dark": warm,
            "size": [W, H]}


def is_card(m):
    """الكارت = مستطيل غامق موحّد، مش مشهد عادي غامق."""
    return m["lum"] <= 60 and m["std"] <= 28


def verdict(m):
    """القرار: خلفية غامقة دافية + حدود ذهبية ظاهرة."""
    errs = []
    if m["lum"] > 70:
        errs.append(f"الخلفية فاتحة (سطوع {m['lum']}) — المفروض غامقة #191510")
    if not m["warm_dark"]:
        errs.append(f"الخلفية مش دافية زي #191510 (RGB {m['bg_mean']})")
    if m["gold_frac"] < 0.001:
        errs.append("مفيش حدود ذهبية #C9A227 ظاهرة")
    if m["gold_frac"] > 0.10:
        errs.append(f"ذهبي أكتر من اللازم ({m['gold_frac']:.1%}) — يمكن النص كله ذهبي")
    return (not errs, " · ".join(errs))
