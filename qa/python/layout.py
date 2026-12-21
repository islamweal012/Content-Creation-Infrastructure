"""مطابقة كارت النهاية للقالب المعتمد — قياس مواضع، مش رأي.

**مصدر الأرقام الوحيد: `Library/endcard.json`** (قرار ٣٧٩، ٢١ ديسمبر ٢٠٢٦).
كانت الأرقام مكتوبة هنا (462/556/600/838/996/1156) وهي **من مراجعة قالب أقدم** —
القياس على فريمات v12 وv13 الحقيقية أدّى: الخط ٦٢٢–٦٤١ · المشاركة ٨٠٠–٩١٠ ·
الوعد ٩٥٢–٩٨٨ · زرار المنصة ١٠٢٠–١١٣٠. الفروق مش إزاحة ثابتة (بتختلف في المقدار والاتجاه)،
يعني الرندر مش بينزل — الأرقام القديمة هي اللي بقت غلط.
"""
import numpy as np
from PIL import Image

import btns

H_REF = 1920
TOL = 45

import json as _json, os as _os
_CFG = _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '..', '..', 'Library', 'endcard.json')
try:
    with open(_CFG, encoding='utf-8') as _f:
        _cfg = _json.load(_f)
except Exception:
    _cfg = {}


def _band_mid(key, default):
    b = _cfg.get(key) or default
    return round((b[0] + b[1]) / 2)


# المواضع كلها من إعدادات القالب — مفيش رقم مكتوب هنا (قرار ٣٧٧ + ٣٧٩)
SPEC = {
    "rule": _band_mid("gold_band", [600, 690]),
    "share": _band_mid("share_button_band", [800, 910]),
    "promise": _band_mid("promise_band", [945, 995]),
    "platform": _band_mid("platform_button_band", [1020, 1130]),
}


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
    # زر المشاركة = أوسع بلوك ذهبي سميك (مش الشريط الرفيع) · زرار المنصة = بلوك رمادي عريض
    gold_block = None
    gc = None
    for y in range(H):
        on = rowfrac[y] >= 0.25
        if on:
            gc = [y, y] if gc is None else [gc[0], y]
        elif gc:
            if gc[1] - gc[0] >= 30 and (gold_block is None or gc[1] - gc[0] > gold_block[1] - gold_block[0]):
                gold_block = gc
            gc = None
    if gc and gc[1] - gc[0] >= 30:
        gold_block = gc
    out["share"] = _norm((gold_block[0] + gold_block[1]) // 2, H) if gold_block else None

    grey = None
    gr = None
    for y in range(H):
        row = im[y]
        m = row.mean(axis=1)
        neutral = (np.abs(row[:, 0] - row[:, 1]) < 14) & (np.abs(row[:, 1] - row[:, 2]) < 14) & (m > 60) & (m < 130)
        on = neutral.mean() > 0.5
        if on:
            gr = [y, y] if gr is None else [gr[0], y]
        elif gr:
            if gr[1] - gr[0] >= 8:
                grey = gr
            gr = None
    if gr and gr[1] - gr[0] >= 8:
        grey = gr
    out["platform"] = _norm((grey[0] + grey[1]) // 2, H) if grey else None
    out["promise"] = None
    for (y0, y1) in lines:
        if y0 <= SPEC["promise"] + TOL and y1 >= SPEC["promise"] - TOL:
            out["promise"] = (y0 + y1) // 2
            break
    return out


def verdict(m):
    """مقارنة المواضع بالقالب. بيرجع (الحكم, [فروق])."""
    diffs = []
    for k in ("rule", "share", "promise", "platform"):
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
