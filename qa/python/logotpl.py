"""كشف ختم «زاد» بمطابقة قالب — نسبة رقمية، مش سؤال موديل."""
import numpy as np
from PIL import Image
from scipy.signal import fftconvolve

TPL_PATH = "/downloads/logo-ref-seal.png"
WORK_W = 270          # نعرض الكادر لـ270px للسرعة


def _gray(im, w=WORK_W):
    im = im.convert("L")
    h = int(im.size[1] * w / im.size[0])
    return np.asarray(im.resize((w, h), Image.LANCZOS)).astype(np.float32)


def _ncc(img, tpl):
    """أقصى ارتباط متقاطع مُعيَّر بين القالب والصورة."""
    ih, iw = img.shape
    th, tw = tpl.shape
    if th >= ih or tw >= iw:
        return -1.0, None
    t = tpl - tpl.mean()
    tn = np.sqrt((t * t).sum())
    if tn < 1e-6:
        return -1.0, None
    ones = np.ones((th, tw), np.float32)
    s1 = fftconvolve(img, ones, mode="valid")
    s2 = fftconvolve(img * img, ones, mode="valid")
    n = th * tw
    var = s2 - s1 * s1 / n
    var[var < 1e-4] = 1e-4
    cross = fftconvolve(img, t[::-1, ::-1], mode="valid")
    ncc = cross / (np.sqrt(var) * tn)
    i = int(np.unravel_index(np.argmax(ncc), ncc.shape)[0])
    j = int(np.unravel_index(np.argmax(ncc), ncc.shape)[1])
    return float(ncc.max()), (i, j)


def detect(path, band=(0.08, 0.40), scales=(0.85, 1.0, 1.15)):
    card = Image.open(path).convert("RGB")
    W, H = card.size
    region = card.crop((0, int(H * band[0]), W, int(H * band[1])))
    img = _gray(region)
    tpl0 = Image.open(TPL_PATH)
    best = (-1.0, None, None)
    for sc in scales:
        tw = max(8, int(round(tpl0.size[0] * WORK_W / W * sc)))
        th = max(8, int(round(tpl0.size[1] * WORK_W / W * sc)))
        tpl = np.asarray(tpl0.resize((tw, th), Image.LANCZOS).convert("L")).astype(np.float32)
        v, loc = _ncc(img, tpl)
        if v > best[0]:
            best = (v, sc, loc)
    return {"ncc": round(best[0], 3), "scale": best[1], "at": best[2]}


if __name__ == "__main__":
    import sys
    for p in sys.argv[1:]:
        print(p.split("/")[-1][:36], detect(p), flush=True)
