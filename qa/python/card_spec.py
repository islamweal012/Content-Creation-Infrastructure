"""فحص كارت النهاية على الأرقام الرسمية بس (٢٦٩ · ٢٦٨ · ٢٧٠ · ٢٥٣ · ٢٢٠/٢٣٨ · المناطق الآمنة)."""
import numpy as np
from PIL import Image

import btns
import seal as SEAL

H_REF = 1920
SAFE_BOTTOM = 1440          # y ممنوع من ١٤٤٠ لتحت
SAFE_X = (162, 918)         # الجناب المتاحة
MIN_FONT = 44               # على ١٠٨٠


def _lines(im, thr=185):
    H, W, _ = im.shape
    lum = im.mean(axis=2)
    b = lum > thr
    prof = b.sum(axis=1) / W
    out, cur = [], None
    for y in range(H):
        if prof[y] > 0.015:
            cur = [y, y] if cur is None else [cur[0], y]
        elif cur:
            if cur[1] - cur[0] >= H * 0.006:
                out.append(tuple(cur))
            cur = None
    return out


def check(path, platform="youtube"):
    im = np.asarray(Image.open(path).convert("RGB")).astype(np.float32)
    H, W, _ = im.shape
    out = {"file": path.split("/")[-1], "h": H, "w": W}
    c = btns.classify_card(path)
    sh, pl = c["share_btn"], c["platform_btn"]

    # ١) المدة — بتتقاس برا (من الفيديو)
    # ٢) الختم ٢٢٠/٢٣٨
    s = SEAL.detect(path)
    out["seal"] = {"score": s["score"], "verdict": "FAIL" if s["score"] >= 0.60 else "PASS"}

    # ٣) اسم القناة ٢٦٨ — أبيض + خط ذهبي
    ls = _lines(im)
    name_ok, name_note = False, "مفيش سطر اسم"
    if ls:
        y0, y1 = ls[0]
        m = im[y0:y1 + 1].mean(axis=2) > 185
        rgb = im[y0:y1 + 1][m].mean(axis=0) if m.sum() > 30 else np.array([0, 0, 0])
        white = bool(rgb[0] > 195 and rgb[1] > 195 and rgb[2] > 180)
        gold = bool(rgb[0] > 150 and rgb[1] > 110 and rgb[2] < 130)
        d = np.sqrt(((im - np.array([201, 162, 39])) ** 2).sum(axis=2))
        rule = any(0.06 <= (d[y] < 90).sum() / W <= 0.45 for y in range(y1 + 2, min(H, y1 + int(H * 0.06))))
        name_ok = white and rule
        name_note = f"لون={[int(v) for v in rgb]} أبيض={white} ذهبي={gold} خط_تحته={rule}"
    out["name"] = {"verdict": "PASS" if name_ok else "FAIL", "note": name_note}

    # ٤) شكل زرار المشاركة ٢٧٠ — ذهبي مليان + مفيش أيقونة
    if sh:
        filled = not sh.get("outline")
        out["share_btn"] = {"color": sh["color"], "filled": filled,
                            "verdict": "PASS" if (sh["color"] == "gold" and filled) else "FAIL"}
    else:
        out["share_btn"] = {"verdict": "FAIL", "note": "مفيش زرار مشاركة"}

    # ٥) المنطقة الآمنة — الكارت يخلص عند ١٤٤٠
    box = None
    d = np.sqrt(((im - np.array([201, 162, 39])) ** 2).sum(axis=2))
    g = d < 95
    if g.sum() > 500:
        ys, xs = np.where(g)
        y0b, y1b = np.percentile(ys, [0.5, 99.5])
        x0b, x1b = np.percentile(xs, [0.5, 99.5])
        box = (y0b, y1b, x0b, x1b)
    if box:
        bottom = box[1] / H * H_REF
        left = box[2] / W * 1080
        right = box[3] / W * 1080
        safe = bottom <= SAFE_BOTTOM and left >= SAFE_X[0] - 2 and right <= SAFE_X[1] + 2
        out["safe_zone"] = {"bottom_y": round(bottom), "left_x": round(left), "right_x": round(right),
                            "verdict": "PASS" if safe else "FAIL"}
    else:
        out["safe_zone"] = {"verdict": "غير قابل للقياس"}

    # ٦) مقاس الخط ٢٥٣ — ارتفاع حبر أطول سطر (بالبكسل على ١٠٨٠)
    heights = []
    for y0, y1 in ls[:6]:
        heights.append(round((y1 - y0 + 1) / H * H_REF))
    out["line_heights"] = heights
    out["font"] = {"max_ink_h": max(heights) if heights else None,
                   "verdict": "PASS" if heights and max(heights) >= MIN_FONT else "FAIL"}

    # ٧) لون زرار المنصة
    out["platform_btn"] = {"color": pl["color"] if pl else None,
                           "rgb": pl["rgb"] if pl else None}
    return out


if __name__ == "__main__":
    import json, sys
    for p in sys.argv[1:]:
        print(json.dumps(check(p), ensure_ascii=False), flush=True)
