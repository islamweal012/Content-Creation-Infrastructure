"""قياس أزرار كارت النهاية بالقياس (مش بالموديل).

شبكة خشنة → خلايا لونها موحّد → مكوّنات متصلة → الشرايط اللي شكلها زرار
(عرض كبير، ارتفاع صغير، نسبة أبعاد > ٢٫٥) → لون كل زرار بالاسم.
"""
import numpy as np
from PIL import Image

GW, GH = 96, 170          # أعمدة × صفوف الشبكة
STD_MAX = 14.0            # الخلية تعتبر موحّدة
DCOL = 24                 # أقصى فرق لون بين خليتين في نفس المكوّن
MIN_W = 0.20              # أقل عرض للزرار كنسبة من الكادر
MIN_H = 0.015             # أقل ارتفاع
MIN_AR = 2.2              # أقل نسبة أبعاد


def color_name(rgb):
    r, g, b = [float(v) for v in rgb]
    mx, mn = max(r, g, b), min(r, g, b)
    sat = mx - mn
    if mx < 60:
        return "black"
    if mn > 195 and sat < 30:
        return "white"
    if sat < 34:
        return "gray"
    if r > 135 and g < 105 and b < 105:
        return "red"
    if b > 105 and r < 115 and b >= g:
        return "blue"
    if r > 160 and b > 100 and g < 170 and b > g - 40:
        return "pink"
    if r > 150 and g > 110 and b < 175 and (r - b) > 55 and (g - b) > 30:
        return "gold"
    return "other"


def measure(path, y_from=0.30):
    im = np.asarray(Image.open(path).convert("RGB")).astype(np.float32)
    H, W, _ = im.shape
    y0 = int(H * y_from)
    im = im[y0:]
    h, w, _ = im.shape
    ch, cw = h // GH, w // GW
    cells = []
    for gy in range(GH):
        row = []
        for gx in range(GW):
            blk = im[gy * ch:(gy + 1) * ch, gx * cw:(gx + 1) * cw]
            m = blk.reshape(-1, 3).mean(axis=0)
            s = blk.reshape(-1, 3).std(axis=0).max()
            row.append((m, s <= STD_MAX))
        cells.append(row)

    seen = [[False] * GW for _ in range(GH)]
    blobs = []
    for gy in range(GH):
        for gx in range(GW):
            if seen[gy][gx] or not cells[gy][gx][1]:
                continue
            stack = [(gy, gx)]
            seen[gy][gx] = True
            comp = []
            base = cells[gy][gx][0]
            while stack:
                cy, cx = stack.pop()
                comp.append((cy, cx))
                for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < GH and 0 <= nx < GW and not seen[ny][nx] and cells[ny][nx][1]:
                        if np.abs(cells[ny][nx][0] - base).max() <= DCOL:
                            seen[ny][nx] = True
                            stack.append((ny, nx))
            ys = [c[0] for c in comp]
            xs = [c[1] for c in comp]
            bw = (max(xs) - min(xs) + 1) / GW
            bh = (max(ys) - min(ys) + 1) / GH
            fill = len(comp) / max(1.0, (max(xs) - min(xs) + 1) * (max(ys) - min(ys) + 1))
            rgb = [float(v) for v in np.mean([cells[c[0]][c[1]][0] for c in comp], axis=0)]
            blobs.append({"y0": round((min(ys) / GH), 3), "y1": round((max(ys) / GH), 3),
                          "x0": round(min(xs) / GW, 3), "x1": round(max(xs) / GW, 3),
                          "w": round(bw, 3), "h": round(bh, 3),
                          "ar": round(bw / max(1e-6, bh), 2), "fill": round(fill, 2),
                          "rgb": [int(v) for v in rgb], "color": color_name(rgb)})
    return blobs


def buttons(path, **kw):
    out = []
    for b in measure(path, **kw):
        if b["w"] >= MIN_W and b["h"] >= MIN_H and b["ar"] >= MIN_AR and b["fill"] >= 0.6:
            out.append(b)
    out.sort(key=lambda b: b["y0"])
    return out


if __name__ == "__main__":
    import sys
    for p in sys.argv[1:]:
        print(p)
        for b in buttons(p):
            print("   ", b)


def classify_card(path):
    """بصمة الكارت: زرار ذهبي (مشاركة) + زرار تاني (المنصة)."""
    bs = buttons(path)
    gold = [b for b in bs if b["color"] == "gold"]
    share = gold[0] if gold else None
    if share is None:
        share = outline_button(path)
    cand = [b for b in bs if b is not share and b["w"] >= 0.25
            and 0.030 <= b["h"] <= 0.14 and b["y1"] <= 0.99]
    plat = None
    if share:
        sc = (share["y0"] + share["y1"]) / 2
        below = [b for b in cand if (b["y0"] + b["y1"]) / 2 > sc]
        above = [b for b in cand if (b["y0"] + b["y1"]) / 2 < sc]
        if below:
            plat = min(below, key=lambda b: b["y0"])
        elif above:
            plat = max(above, key=lambda b: b["y1"])
    if plat is None and cand:
        plat = cand[0]
    return {"buttons": bs, "share_btn": share, "platform_btn": plat,
            "present": bool(share) and bool(plat)}


def find_start(video, dur, span=8.0, fps=5):
    """أول لحظة الكارت فيها موجود، بقياس الكارت نفسه مش بالقطع."""
    import glob
    import os
    import shutil
    import subprocess
    import tempfile
    td = tempfile.mkdtemp()
    t0 = max(0.0, dur - span)
    try:
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(t0), "-i", video,
                        "-vf", f"fps={fps},scale=540:-2", "-frames:v", str(int(span * fps) + 2),
                        os.path.join(td, "f%03d.png")], capture_output=True)
        fs = sorted(glob.glob(os.path.join(td, "f*.png")))
        flags = [classify_card(p)["present"] for p in fs]
        if not flags or not flags[-1]:
            return None, flags
        i = len(flags) - 1
        while i > 0 and flags[i - 1]:
            i -= 1
        return round(t0 + i / fps, 2), flags
    finally:
        shutil.rmtree(td, ignore_errors=True)


def logo_box(path, gold=(201, 162, 39), tol=95):
    """لوجو «زاد» = كتلة ذهبية مربعة تقريبًا (ختم دائري) — قياس مش سؤال للموديل."""
    im = np.asarray(Image.open(path).convert("RGB")).astype(np.float32)
    H, W, _ = im.shape
    d = np.sqrt(((im - np.array(gold, dtype=np.float32)) ** 2).sum(axis=2))
    m = d < tol
    # شبكة ٤٨×٤٨ عشان المكوّنات تبقى سريعة
    G = 48
    ch, cw = H // G, W // G
    cells = np.zeros((G, G), bool)
    for gy in range(G):
        for gx in range(G):
            cells[gy, gx] = m[gy * ch:(gy + 1) * ch, gx * cw:(gx + 1) * cw].mean() > 0.06
    seen = np.zeros((G, G), bool)
    best = None
    for gy in range(G):
        for gx in range(G):
            if not cells[gy, gx] or seen[gy, gx]:
                continue
            st = [(gy, gx)]
            seen[gy, gx] = True
            comp = []
            while st:
                cy, cx = st.pop()
                comp.append((cy, cx))
                for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < G and 0 <= nx < G and cells[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        st.append((ny, nx))
            ys = [c[0] for c in comp]
            xs = [c[1] for c in comp]
            bh = (max(ys) - min(ys) + 1) / G
            bw = (max(xs) - min(xs) + 1) / G
            ar = bw / max(1e-6, bh)
            if 0.055 <= bw <= 0.20 and 0.055 <= bh <= 0.20 and 0.7 <= ar <= 1.45:
                area = bw * bh
                if best is None or area > best["area"]:
                    best = {"y0": round(min(ys) / G, 3), "y1": round(max(ys) / G, 3),
                            "x0": round(min(xs) / G, 3), "x1": round(max(xs) / G, 3),
                            "w": round(bw, 3), "h": round(bh, 3), "area": round(area, 4)}
    return best


def outline_button(path, color=(201, 162, 39), tol=130):
    """زرار بإطار: نجيب صفوف فيها خط ذهبي أفقي طويل، ونجوّز اللي بينهم مسافة ارتفاع زرار."""
    im = np.asarray(Image.open(path).convert("RGB")).astype(np.float32)
    H, W, _ = im.shape
    d = np.sqrt(((im - np.array(color, dtype=np.float32)) ** 2).sum(axis=2))
    m = d < tol
    runs = []
    for y in range(H):
        row = m[y]
        if row.sum() < W * 0.10:
            continue
        best = 0
        cur = 0
        x0 = best_x0 = 0
        for x in range(W):
            if row[x]:
                if cur == 0:
                    x0 = x
                cur += 1
                if cur > best:
                    best, best_x0 = cur, x0
            else:
                cur = 0
        if best >= W * 0.15:
            runs.append((y, best_x0, best_x0 + best, best))
    if len(runs) < 2:
        return None
    best = None
    for a in range(len(runs)):
        for b in range(a + 1, len(runs)):
            h = runs[b][0] - runs[a][0]
            if not (int(H * 0.03) <= h <= int(H * 0.12)):
                continue
            ov = min(runs[a][2], runs[b][2]) - max(runs[a][1], runs[b][1])
            if ov < 0.8 * min(runs[a][3], runs[b][3]):
                continue
            w = ov / W
            if w < 0.15:
                continue
            area = w * (h / H)
            if best is None or area > best[0]:
                best = (area, runs[a][0], runs[b][0], max(runs[a][1], runs[b][1]),
                        min(runs[a][2], runs[b][2]))
    if best is None:
        return None
    _, y0, y1, x0, x1 = best
    return {"y0": round(y0 / H, 3), "y1": round(y1 / H, 3), "x0": round(x0 / W, 3),
            "x1": round(x1 / W, 3), "w": round((x1 - x0) / W, 3),
            "h": round((y1 - y0) / H, 3), "rgb": [int(v) for v in color],
            "color": "gold", "outline": True, "fill": None}
