"""مطابقة كارت النهاية للقالب المعتمد — قياس مواضع، مش رأي.

القالب الرسمي على 1080×1920 (من main):
  «زاد في دقيقة» ٤٦٢ · الخط الذهبي ٥٥٦ · سؤال القفلة ٦٠٠ · زر المشاركة ٨٣٨ ·
  «ليصلك زاد جديد كل يوم» ٩٩٦ · زرار المنصة ١١٥٦
"""
import numpy as np
from PIL import Image

import btns

H_REF = 1920
SPEC = {"header": 462, "rule": 556, "closing": 600, "share": 838, "promise": 996, "platform": 1156}
TOL = 45


def _norm(y, H):
    return round(y / H * H_REF)


def measure(path):
    im = np.asarray(Image.open(path).convert("RGB")).astype(np.int16)
    H, W, _ = im.shape
    c = btns.classify_card(path)
    out = {"h": H, "w": W}
    # الخط الذهبي تحت العنوان: شريط ذهبي رفيع عريضه ~150px
    d = np.sqrt(((im.astype(np.float32) - np.array([201, 162, 39])) ** 2).sum(axis=2))
    gold = d < 90
    rowfrac = gold.sum(axis=1) / W
    rule = None
    for y in range(int(H * 0.20), H):
        if 0.10 <= rowfrac[y] <= 0.45 and rowfrac[max(0, y - 3):y + 4].max() >= 0.10:
            rule = y
            break
    out["rule"] = _norm(rule, H) if rule else None
    # سطور النص الأبيض جوه اللوحة
    lum = im.mean(axis=2)
    white = lum > 190
    prof = white.sum(axis=1) / W
    lines, cur = [], None
    for y in range(int(H * 0.22), H):
        if prof[y] > 0.02:
            cur = [y, y] if cur is None else [cur[0], y]
        elif cur:
            if cur[1] - cur[0] >= int(H * 0.008):
                lines.append((_norm(cur[0], H), _norm(cur[1], H)))
            cur = None
    if cur:
        lines.append((_norm(cur[0], H), _norm(cur[1], H)))
    out["text_lines"] = lines[:8]
    sh = c["share_btn"]
    pl = c["platform_btn"]
    out["share"] = _norm(sh["y0"] * H, H) if sh else None
    out["platform"] = _norm(pl["y0"] * H, H) if pl else None
    out["share_color"] = sh["color"] if sh else None
    out["platform_color"] = pl["color"] if pl else None
    out["platform_rgb"] = pl["rgb"] if pl else None
    return out


def verdict(m):
    """مقارنة المواضع بالقالب. بيرجع (الحكم, [فروق])."""
    diffs = []
    for k in ("rule", "share", "platform"):
        if m.get(k) is None:
            diffs.append(f"{k}: مش موجود")
        elif abs(m[k] - SPEC[k]) > TOL:
            diffs.append(f"{k}: {m[k]} بدل {SPEC[k]}")
    return ("FAIL" if diffs else "PASS"), diffs


if __name__ == "__main__":
    import glob
    for p in sorted(glob.glob("/tmp/qa/cards/*.png")):
        n = p.split("/")[-1]
        if n.startswith(("zoom", "nc_", "z_")):
            continue
        m = measure(p)
        v, d = verdict(m)
        print(f"{n[:38]:40s} {v:4s} rule={m['rule']} share={m['share']} plat={m['platform']} "
              f"share_c={m['share_color']} plat_c={m['platform_color']} {' · '.join(d)}")
