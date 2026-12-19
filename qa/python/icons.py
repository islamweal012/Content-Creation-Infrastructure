"""تمييز أيقونة زرار يوتيوب: جرس ولا bookmark — بقياس شكل، مش موديل.

الجرس: قبة عريضة فوق + ساق/لسان صغير في النص تحت (العمود الأوسط مليان، الجناب فاضيين).
الـbookmark: مستطيل بفتحة V في القاعدة (النص تحت فاضي، الجناب مليانين).
"""
import numpy as np
from PIL import Image
from scipy import ndimage


def icon_mask(path, box):
    im = Image.open(path).convert("RGB")
    W, H = im.size
    im = im.crop((int(box[0] * W), int(box[1] * H), int(box[2] * W), int(box[3] * H)))
    a = np.asarray(im).astype(np.float32)
    lum = a.mean(axis=2)
    # الأيقونة فاتحة على زرار ملوّن
    m = lum > 150
    lab, n = ndimage.label(m)
    if n == 0:
        return None
    sizes = ndimage.sum(m, lab, range(1, n + 1))
    objs = ndimage.find_objects(lab)
    # الأيقونة على طرف النص: نجيب المكوّن الأقصى يمين/شمال اللي بينه وبين جاره فراغ
    comps = []
    for i in range(n):
        sl = objs[i]
        h = sl[0].stop - sl[0].start
        w = sl[1].stop - sl[1].start
        if h < 10 or w < 6 or sizes[i] < 40:
            continue
        if h > (im.size[1] * 0.55):
            continue
        comps.append({"sl": sl, "size": sizes[i], "x0": sl[1].start, "x1": sl[1].stop,
                      "w": w, "h": h})
    if not comps:
        return None
    comps.sort(key=lambda c: c["x0"])
    cand = []
    for idx in (0, len(comps) - 1):
        c = comps[idx]
        if len(comps) == 1:
            gap = 999
        elif idx == 0:
            gap = comps[1]["x0"] - c["x1"]
        else:
            gap = c["x0"] - comps[-2]["x1"]
        ar = c["w"] / c["h"]
        if 0.4 <= ar <= 1.9:
            cand.append((gap, c))
    if not cand:
        return None
    cand.sort(key=lambda t: -t[0])
    best = (cand[0][1]["size"], cand[0][1]["sl"])
    sl = best[1]
    sub = m[sl[0].start:sl[0].stop, sl[1].start:sl[1].stop]
    h, w = sub.shape
    third = max(1, w // 3)
    bot = sub[int(h * 0.75):]
    mid = sub[int(h * 0.45):int(h * 0.7)]
    def colfill(block):
        left = block[:, :third].mean()
        center = block[:, third:2 * third].mean()
        right = block[:, 2 * third:].mean()
        return left, center, right
    bl, bc, br = colfill(bot)
    ml, mc, mr = colfill(mid)
    feat = {"w": w, "h": h, "ar": round(w / h, 2), "fill": round(float(sub.mean()), 2),
            "bottom": [round(bl, 2), round(bc, 2), round(br, 2)],
            "mid": [round(ml, 2), round(mc, 2), round(mr, 2)]}
    # الحكم: النص تحت فاضي والجناب مليانين → bookmark · النص تحت مليان والجناب فاضيين → جرس
    if bc < 0.25 and (bl > 0.5 or br > 0.5):
        feat["shape"] = "bookmark"
    elif bc >= 0.35 and bl < 0.4 and br < 0.4:
        feat["shape"] = "bell"
    elif mc >= 0.6 and bl < 0.35 and br < 0.35:
        feat["shape"] = "bell"
    else:
        feat["shape"] = "مش واضح"
    return feat


if __name__ == "__main__":
    import sys
    import btns
    for p in sys.argv[1:]:
        c = btns.classify_card(p)
        pl = c["platform_btn"]
        if not pl:
            print(p.split("/")[-1][:34], "مفيش زرار منصة")
            continue
        # الأيقونة على جنب النص: نجرب النص كله وبعدين النص الشمال
        f = icon_mask(p, (pl["x0"], pl["y0"], pl["x1"], pl["y1"]))
        print(p.split("/")[-1][:34], pl["color"], f)
