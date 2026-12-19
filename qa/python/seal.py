"""كشف الختم الدائري الذهبي على الكارت — هندسة مش قالب.

الختم = حلقة ذهبية دائرية: نسبة عالية من الزوايا عند نصف قطر واحد فيها بكسل ذهبي.
بندور على أفضل (cx, cy, r) في الشريط العلوي، ونرجّع نسبة التغطية.
"""
import numpy as np
from PIL import Image

W_WORK = 640


def _gold_mask(im):
    a = np.asarray(im.convert("RGB")).astype(np.float32)
    r, g, b = a[:, :, 0], a[:, :, 1], a[:, :, 2]
    m = (r > 110) & (g > 85) & (b < 175) & ((r - b) > 30) & ((g - b) > 12)
    return m


def detect(path, band=(0.05, 0.45), rmin=0.045, rmax=0.105, angles=48, thr=0.55):
    im = Image.open(path)
    w0, h0 = im.size
    scale = W_WORK / w0
    im = im.resize((W_WORK, int(h0 * scale)), Image.LANCZOS)
    m = _gold_mask(im)
    H, W = m.shape
    y0, y1 = int(H * band[0]), int(H * band[1])
    ang = np.linspace(0, 2 * np.pi, angles, endpoint=False)
    ca, sa = np.cos(ang), np.sin(ang)
    best = {"score": 0.0, "r": None, "cx": None, "cy": None}
    for r in range(max(6, int(W * rmin)), int(W * rmax) + 1, 1):
        dx = (r * ca).round().astype(int)
        dy = (r * sa).round().astype(int)
        ys, xs = np.mgrid[y0:y1, r:W - r]
        ok = np.zeros(ys.shape, np.float32)
        valid = np.ones(ys.shape, bool)
        for k in range(angles):
            yy = ys + dy[k]
            xx = xs + dx[k]
            inb = (yy >= 0) & (yy < H) & (xx >= 0) & (xx < W)
            valid &= inb
            yy2 = np.clip(yy, 0, H - 1)
            xx2 = np.clip(xx, 0, W - 1)
            ok += m[yy2, xx2]
        score = np.where(valid, ok / angles, 0.0)
        i = int(np.unravel_index(np.argmax(score), score.shape)[0])
        j = int(np.unravel_index(np.argmax(score), score.shape)[1])
        s = float(score[i, j])
        if s > best["score"]:
            best = {"score": s, "r": r, "cx": int(j + r), "cy": int(i + y0)}
    b = best
    b["score"] = round(b["score"], 3)
    if b["r"]:
        b["r_frac"] = round(b["r"] / W, 3)
        b["center_frac"] = (round(b["cx"] / W, 3), round(b["cy"] / H, 3))
    b["verdict"] = ("FAIL — ختم ظاهر" if b["score"] >= thr
                    else ("PASS — مفيش ختم" if b["score"] < thr - 0.12 else "معلّق — قريب من الحد"))
    return b


if __name__ == "__main__":
    import sys
    for p in sys.argv[1:]:
        print(f"{p.split('/')[-1][:34]:36s}", detect(p), flush=True)
