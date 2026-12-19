"""عدّ النقط بالكود — يفصل ب عن ي عن ت عن ث عن د.

نقط الحروف = مكوّنات صغيرة منفصلة عن جسم الحرف. بنعدّها فوق وتحت خط الأساس.
مش محتاج موديل ولا مصدر — بيقطع الشك في «بتحبه / يتحبه» و«ابعته / ابعده».
"""
import numpy as np
from PIL import Image
from scipy import ndimage

# عدد نقط كل حرف: (فوق, تحت)
DOTS = {"ا": (0, 0), "أ": (0, 0), "إ": (0, 0), "ب": (0, 1), "ت": (2, 0), "ث": (3, 0),
        "ج": (0, 1), "ح": (0, 0), "خ": (0, 1), "د": (0, 0), "ذ": (1, 0), "ر": (0, 0),
        "ز": (1, 0), "س": (0, 0), "ش": (3, 0), "ص": (0, 0), "ض": (1, 0), "ط": (0, 0),
        "ظ": (1, 0), "ع": (0, 0), "غ": (1, 0), "ف": (1, 0), "ق": (2, 0), "ك": (0, 0),
        "ل": (0, 0), "م": (0, 0), "ن": (1, 0), "ه": (0, 0), "ة": (2, 0), "و": (0, 0),
        "ي": (0, 2), "ى": (0, 2), "ء": (0, 0), "ئ": (0, 1), "ؤ": (1, 0), "آ": (1, 0)}


def expected(text):
    up = dn = 0
    for ch in text:
        u, d = DOTS.get(ch, (0, 0))
        up += u
        dn += d
    return up, dn


def count(path, box=None, dark_below=115):
    """box=(x0,y0,x1,y1) كنسب من الكادر. بيرجع (فوق, تحت, تفاصيل)."""
    im = Image.open(path).convert("RGB")
    W, H = im.size
    if box:
        im = im.crop((int(box[0] * W), int(box[1] * H), int(box[2] * W), int(box[3] * H)))
    a = np.asarray(im).astype(np.float32)
    lum = a.mean(axis=2)
    dark = lum < dark_below
    if dark.sum() < 30:
        return None, None, {"why": "مفيش بكسلات غامقة كفاية (لون النص مش غامق؟)"}
    lab, n = ndimage.label(dark)
    if n == 0:
        return 0, 0, {"why": "مفيش مكوّنات"}
    sizes = ndimage.sum(dark, lab, range(1, n + 1))
    objs = ndimage.find_objects(lab)
    big = sizes.max()
    letters = [(i, objs[i]) for i in range(n) if sizes[i] >= big * 0.12]
    if not letters:
        return None, None, {"why": "مفيش حروف"}
    tops = [s[0].start for _, s in letters]
    bots = [s[0].stop for _, s in letters]
    top, bot = min(tops), max(bots)
    lh = bot - top
    up = dn = 0
    dots = []
    for i in range(n):
        if sizes[i] >= big * 0.12:
            continue
        sl = objs[i]
        h = sl[0].stop - sl[0].start
        w = sl[1].stop - sl[1].start
        if not (2 <= sizes[i] <= max(60, lh * 2.2)) or h > lh * 0.45 or w > lh * 0.45:
            continue
        if 0.45 <= w / max(1, h) <= 2.2:
            cy = (sl[0].start + sl[0].stop) / 2
            if cy < top + lh * 0.45:
                up += 1
            elif cy > bot - lh * 0.12:
                dn += 1
            dots.append((int(sl[1].start), int(cy), int(sizes[i])))
    return up, dn, {"letters": len(letters), "letter_h": lh, "dots": dots[:40]}
