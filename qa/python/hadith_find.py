"""لاقي كارت الحديث في الفيديو: لوحة فيها ٣ سطور نص أو أكتر في نص الكادر."""
import glob, os, shutil, subprocess, tempfile
import numpy as np
from PIL import Image


def frames(video, fps=1, scale=360):
    td = tempfile.mkdtemp()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", video, "-vf",
                    f"fps={fps},scale={scale}:-2", os.path.join(td, "f%04d.png")],
                   capture_output=True)
    return td, sorted(glob.glob(os.path.join(td, "f*.png")))


def score(path):
    im = np.asarray(Image.open(path).convert("L")).astype(np.float32)
    H, W = im.shape
    band = im[int(H * 0.12):int(H * 0.88)]
    bright = band > 175
    prof = bright.sum(axis=1) / W
    lines, cur = 0, None
    for y in range(len(prof)):
        if prof[y] > 0.03:
            cur = [y, y] if cur is None else [cur[0], y]
        elif cur:
            if cur[1] - cur[0] >= 3:
                lines += 1
            cur = None
    if cur:
        lines += 1
    return lines


def find_static(video, fps=2, static_thr=1.2, min_len=2.0):
    """كارت الحديث = ثبات (فرق فريمات صغير) + ٣ سطور نص أو أكتر."""
    td, fs = frames(video, fps=fps)
    try:
        arrs = [np.asarray(Image.open(p).convert("L")).astype(np.float32) for p in fs]
        diffs = [0.0] + [float(np.abs(arrs[i] - arrs[i - 1]).mean()) for i in range(1, len(arrs))]
        runs, cur = [], None
        for i, d in enumerate(diffs):
            if d <= static_thr:
                cur = [i, i] if cur is None else [cur[0], i]
            elif cur:
                runs.append(cur)
                cur = None
        if cur:
            runs.append(cur)
        need = int(min_len * fps)
        cands = []
        for a, b in runs:
            if b - a + 1 < need:
                continue
            mid = (a + b) // 2
            sc = score(fs[mid])
            cands.append({"t": round(mid / fps, 2), "lines": sc,
                          "span": (round(a / fps, 2), round(b / fps, 2)),
                          "len": round((b - a + 1) / fps, 1)})
        cands.sort(key=lambda c: (-c["lines"], -c["len"]))
        return cands[:5]
    finally:
        shutil.rmtree(td, ignore_errors=True)


def find(video, fps=1):
    td, fs = frames(video, fps=fps)
    try:
        sc = [score(p) for p in fs]
        best = max(range(len(sc)), key=lambda i: sc[i]) if sc else None
        if best is None:
            return None
        # أطول مقطع متصل فيه ٣ سطور أو أكتر
        runs, cur = [], None
        for i, s in enumerate(sc):
            if s >= 3:
                cur = [i, i] if cur is None else [cur[0], i]
            elif cur:
                runs.append(cur)
                cur = None
        if cur:
            runs.append(cur)
        if not runs:
            return {"t": best / fps, "lines": sc[best], "len": 0}
        r = max(runs, key=lambda x: x[1] - x[0])
        mid = (r[0] + r[1]) // 2
        return {"t": round(mid / fps, 2), "lines": sc[mid],
                "span": (round(r[0] / fps, 2), round(r[1] / fps, 2))}
    finally:
        shutil.rmtree(td, ignore_errors=True)


if __name__ == "__main__":
    import sys
    for v in sys.argv[1:]:
        print(v.split("/")[-1], find(v), flush=True)
