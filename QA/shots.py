#!/usr/bin/env python3
"""بصمات اللقطات: استخراج فريمات + dhash + مطابقة تكرار."""
import glob, hashlib, json, os, shutil, subprocess, tempfile

import imagehash
from PIL import Image

FRAME_FPS = 2          # فريم كل نص ثانية
HASH_THR = 8           # مسافة هامنج القصوى لاعتبار الفريمين نفس المشهد
DUP_RATIO = 0.5        # نسبة فريمات اللقطة اللي لازم تلاقي قرين عشان تعتبر مكررة


def md5(path, chunk=1 << 20):
    h = hashlib.md5()
    with open(path, "rb") as f:
        for b in iter(lambda: f.read(chunk), b""):
            h.update(b)
    return h.hexdigest()


def probe(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries",
                          "format=duration:stream=width,height", "-of", "json", path],
                         capture_output=True, text=True).stdout
    try:
        d = json.loads(out)
        dur = float(d.get("format", {}).get("duration") or 0)
        w = h = 0
        for s in d.get("streams", []):
            if s.get("width"):
                w, h = s["width"], s["height"]
                break
        return dur, w, h
    except Exception:
        return 0.0, 0, 0


def hashes(path, fps=FRAME_FPS):
    """[(dhash, dhash_mirrored), ...] — الفريم + نسخته المعكوسة."""
    tmp = tempfile.mkdtemp(prefix="qa-frames-")
    try:
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", path, "-vf",
                        f"fps={fps},scale=256:256:force_original_aspect_ratio=increase,crop=256:256",
                        os.path.join(tmp, "f%04d.png")], capture_output=True)
        out = []
        for f in sorted(glob.glob(os.path.join(tmp, "*.png"))):
            im = Image.open(f).convert("L")
            out.append((str(imagehash.dhash(im, 8)),
                        str(imagehash.dhash(im.transpose(Image.FLIP_LEFT_RIGHT), 8))))
        return out
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def _hamming(a, b):
    return bin(int(a, 16) ^ int(b, 16)).count("1")


def match_ratio(a, b, thr=HASH_THR):
    """نسبة فريمات a اللي ليها قرين في b (بالمعكوس كمان)."""
    if not a or not b:
        return 0.0
    b_all = [h for pair in b for h in pair]
    hit = 0
    for pair in a:
        if min(min(_hamming(h, x) for x in b_all) for h in pair) <= thr:
            hit += 1
    return hit / len(a)


def best_match(a, b):
    """أقل مسافة + نسبة المطابقة."""
    if not a or not b:
        return 64, 0.0
    b_all = [h for pair in b for h in pair]
    ds = [min(min(_hamming(h, x) for x in b_all) for h in pair) for pair in a]
    return min(ds), match_ratio(a, b)


def fingerprint(path, cache=None):
    """بصمة لقطة واحدة + بياناتها، مع كاش على القرص."""
    st = os.stat(path)
    key = f"{path}:{st.st_size}:{int(st.st_mtime)}"
    if cache is not None and key in cache:
        return cache[key]
    dur, w, h = probe(path)
    fp = {"file": os.path.basename(path), "path": path, "md5": md5(path),
          "duration": round(dur, 2), "width": w, "height": h,
          "orientation": "vertical" if h and h > w else "horizontal",
          "hashes": hashes(path)}
    if cache is not None:
        cache[key] = fp
    return fp
