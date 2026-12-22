#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""studio/lab/bench.py — باسلاين المعمل (مسودة، مش متكومتة).

بيقيس نفس الحاجة قبل وبعد أي تغيير، على كليب ١٠ ثواني:
  · زمن الرندر لكل إعداد x264 (veryfast / medium) وبتلوين LUT وبدونه
  · زمن رسم كابشن PIL لكل فريم + الذاكرة
  · زمن سلسلة الصوت + المستوى الناتج (LUFS / TP)
  · مواصفات السيرفر (أنوية / رام) عشان الأرقام تبقى قابلة للمقارنة

    python3 studio/lab/bench.py --clip clip10.mp4 --audio speech10.wav --out lab/baseline.json
"""
import argparse, json, os, platform, re, resource, subprocess, tempfile, time
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
STUDIO = os.path.dirname(HERE)


def sh(cmd):
    t = time.time()
    p = subprocess.run(cmd, shell=True, capture_output=True, text=True)
    return time.time() - t, p


def rss_mb():
    return round(resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss / 1024)


def server():
    mem = {}
    with open("/proc/meminfo") as f:
        for line in f:
            k, v = line.split(":", 1)
            if k in ("MemTotal", "MemAvailable", "SwapTotal"):
                mem[k] = int(v.split()[0]) // 1024
    return {"cpus": os.cpu_count(), "mem_total_mb": mem.get("MemTotal"),
            "mem_available_mb": mem.get("MemAvailable"), "swap_mb": mem.get("SwapTotal", 0),
            "python": platform.python_version(),
            "ffmpeg": sh("ffmpeg -version | head -1")[1].stdout.split()[2]}


def make_lut(path, size=33):
    lines = ["TITLE \"bench\"", f"LUT_3D_SIZE {size}", "DOMAIN_MIN 0.0 0.0 0.0", "DOMAIN_MAX 1.0 1.0 1.0"]
    for b in range(size):
        for g in range(size):
            for r in range(size):
                R, G, B = r / (size - 1), g / (size - 1), b / (size - 1)
                lines.append("%.6f %.6f %.6f" % (min(1, R * 1.02), G * 0.99, B * 0.94))
    open(path, "w").write("\n".join(lines) + "\n")


def bench_video(clip, out_dir):
    res = {}
    tmp = tempfile.mkdtemp()
    lut = os.path.join(tmp, "bench.cube")
    make_lut(lut)
    for label, vf, preset in [("veryfast_no_grade", None, "veryfast"),
                              ("medium_no_grade", None, "medium"),
                              ("medium_lut3d", f"lut3d={lut}", "medium"),
                              ("medium_lut3d_nearest", f"lut3d={lut}:interp=nearest", "medium")]:
        v = f"-vf \"{vf}\" " if vf else ""
        el, p = sh(f'ffmpeg -hide_banner -loglevel error -i "{clip}" {v}-c:v libx264 '
                   f'-preset {preset} -crf 20 -threads 1 -an "{os.path.join(tmp, label)}.mp4" -y')
        res[label] = {"seconds": round(el, 1), "ok": p.returncode == 0,
                      "err": p.stderr[-200:] if p.returncode else None}
    # كابشن PIL + RAQM
    font = os.path.join(STUDIO, "fonts", "Cairo-Black.ttf")
    if not os.path.exists(font):
        font = os.path.join(os.path.dirname(STUDIO), "fonts", "Cairo-Black.ttf")
    f = ImageFont.truetype(font, 64, layout_engine=ImageFont.Layout.RAQM)
    n = 300
    t = time.time()
    for _ in range(n):
        im = Image.new("RGBA", (1080, 1920), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        d.text((540, 1392), "من صلى عليّ صلاة صلى الله عليه بها عشرا", font=f, fill=(255, 255, 255),
               anchor="mm", stroke_width=5, stroke_fill=(0, 0, 0, 190), direction="rtl", language="ar")
        im.save(os.path.join(tmp, "f.png"))
    per = (time.time() - t) / n
    res["caption_pil"] = {"ms_per_frame": round(per * 1000, 1),
                          "per_60s_episode_s": round(per * 1800, 1)}
    return res


def bench_audio(audio, out_dir):
    res = {}
    chain = ("highpass=f=85,equalizer=f=250:t=q:w=1.2:g=-2,equalizer=f=3200:t=q:w=1.4:g=1.5,"
             "deesser,acompressor=threshold=0.125:ratio=3:attack=8:release=180,"
             "alimiter=limit=0.84,loudnorm=I=-14:TP=-1.5:LRA=11")
    tmp = tempfile.mkdtemp()
    el, p = sh(f'ffmpeg -hide_banner -loglevel error -i "{audio}" -af "{chain}" '
               f'-ar 48000 -ac 2 "{tmp}/master.wav" -y')
    res["master_chain_seconds"] = round(el, 2)
    el2, p2 = sh(f'ffmpeg -hide_banner -nostats -i "{tmp}/master.wav" -af ebur128=peak=true:framelog=quiet -f null -')
    i = re.findall(r"I:\s*(-?\d+\.\d+) LUFS", p2.stderr)
    tp = re.findall(r"Peak:\s*(-?\d+\.\d+) dBFS", p2.stderr)
    res["master_lufs"] = float(i[-1]) if i else None
    res["master_true_peak_dbtp"] = float(tp[-1]) if tp else None
    return res


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--clip", required=True, help="كليب ١٠ ثواني 1080×1920")
    ap.add_argument("--audio", required=True, help="صوت ١٠ ثواني 48k")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    t0 = time.time()
    report = {"server": server(), "clip": a.clip, "audio": a.audio,
              "video": bench_video(a.clip, os.path.dirname(a.out) or "."),
              "audio_bench": bench_audio(a.audio, os.path.dirname(a.out) or "."),
              "peak_rss_mb": rss_mb(), "wall_seconds": round(time.time() - t0, 1)}
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    json.dump(report, open(a.out, "w"), ensure_ascii=False, indent=2)
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
