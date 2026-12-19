"""اسم القناة: أبيض + خط ذهبي تحته (قرار ٢٦٨)."""
import numpy as np
from PIL import Image

import btns


def check(path):
    im = np.asarray(Image.open(path).convert("RGB")).astype(np.float32)
    H, W, _ = im.shape
    c = btns.classify_card(path)
    sh = c["share_btn"]
    top_limit = int(H * (sh["y0"] - 0.02)) if sh else int(H * 0.9)
    lum = im.mean(axis=2)
    bright = lum > 170
    prof = bright.sum(axis=1) / W
    lines, cur = [], None
    for y in range(int(H * 0.20), top_limit):
        if prof[y] > 0.02:
            cur = [y, y] if cur is None else [cur[0], y]
        elif cur:
            if cur[1] - cur[0] >= H * 0.008:
                lines.append(tuple(cur))
            cur = None
    if not lines:
        return {"verdict": "غير قابل للقياس", "why": "مفيش سطر نص فوق زر المشاركة"}
    y0, y1 = lines[0]
    band = im[y0:y1 + 1]
    m = bright[y0:y1 + 1]
    if m.sum() < 50:
        return {"verdict": "غير قابل للقياس", "why": "السطر الأول مش واضح"}
    rgb = band[m].mean(axis=0)
    r, g, b = rgb
    is_gold = (r > 150 and g > 110 and b < 130)
    is_white = (r > 195 and g > 195 and b > 185)
    # الخط الذهبي: شريط رفيع تحت السطر
    d = np.sqrt(((im - np.array([201, 162, 39])) ** 2).sum(axis=2))
    gold = d < 90
    rule = None
    for y in range(y1 + 2, min(H, y1 + int(H * 0.06))):
        frac = gold[y].sum() / W
        if 0.06 <= frac <= 0.45:
            rule = y
            break
    out = {"name_rgb": [int(v) for v in rgb], "name_line": [y0, y1],
           "name_color": "gold" if is_gold else ("white" if is_white else "other"),
           "rule_y": rule, "rule": bool(rule)}
    ok = is_white and rule
    out["verdict"] = "PASS" if ok else "FAIL"
    out["why"] = ("أبيض + خط ذهبي" if ok else
                  ("اسم ذهبي مش أبيض" if is_gold else "مفيش خط ذهبي تحت الاسم" if is_white
                   else f"لون الاسم مش أبيض ولا ذهبي ({[int(v) for v in rgb]})"))
    return out


if __name__ == "__main__":
    import sys
    for p in sys.argv[1:]:
        r = check(p)
        print(f"{p.split('/')[-1][:34]:36s} {r['verdict']:18s} {r.get('why')} rule_y={r.get('rule_y')}")
