#!/usr/bin/env python3
"""بوابة «Clean Plate» — BLOCK قبل قفل أي حلقة (قرار ٢٩٢، بند Clean Plate).

مفيش حلقة تتقفل من غير تلات حاجات في مجلدها:
  ١) `clean_plate.mp4` — الماستر من غير كابشن محروق ولا شريط ولا كارت نهاية.
  ٢) `clean_plate.wav` — الصوت منفصل.
  ٣) سكريبت/مشروع بناء قابل لإعادة التشغيل — بأي أداة (FFmpeg+PIL أو Remotion أو غيرها):
     `build.py` / `build.sh` / `render.py` / `render.sh` / `Makefile` / `build/` فيه سكريبت،
     أو مشروع Remotion (`remotion.json` أو `remotion/package.json`).

السبب: أزمة v2d — الماستر اتحرق عليه الكابشن والشريط ومفيش نسخة نضيفة،
فأي تعديل بقى ساعتين بدل ٥ دقايق. القاعدة سارية **من v17e ورايح**.

الاستخدام:
  python3 cleanplate.py <مجلد الحلقة> [--json]

كود الخروج: 0 = عدّى · 1 = مرفوض (BLOCK) · 2 = خطأ استخدام.
"""
import argparse
import json
import os
import shutil
import subprocess
import sys

MP4 = "clean_plate.mp4"
WAV = "clean_plate.wav"
# مشروع/سكريبت بناء قابل لإعادة التشغيل — بأي أداة (قرار ٢٩٣ بعد تعديل اسلام: مش Remotion بالاسم)
PROJECT_MARKERS = ("remotion.json", os.path.join("remotion", "package.json"),
                   os.path.join("remotion-project", "package.json"),
                   "build.py", "build.sh", "build.mjs", "build.js", "build.ts",
                   "render.py", "render.sh", "render.mjs", "make_episode.py", "Makefile")


def _probe(path):
    """يرجّع dict فيه streams لو ffprobe موجود، وإلا None."""
    if not shutil.which("ffprobe"):
        return None
    p = subprocess.run(
        ["ffprobe", "-v", "error", "-print_format", "json",
         "-show_format", "-show_streams", path],
        capture_output=True, text=True, timeout=120)
    if p.returncode != 0:
        return {"_error": (p.stderr or "").strip()[:300]}
    try:
        return json.loads(p.stdout or "{}")
    except json.JSONDecodeError:
        return {"_error": "ffprobe مخرج مش JSON"}


def check(episode_dir):
    """يرجّع (ok: bool, problems: list[str], facts: dict)."""
    problems = []
    facts = {"episode_dir": os.path.abspath(episode_dir)}

    if not os.path.isdir(episode_dir):
        return False, ["مجلد الحلقة مش موجود: %s" % episode_dir], facts

    mp4 = os.path.join(episode_dir, MP4)
    wav = os.path.join(episode_dir, WAV)

    if not os.path.exists(mp4):
        problems.append("مفيش %s — ممنوع القفل من غيره (قرار ٢٩٢)" % MP4)
    elif os.path.getsize(mp4) < 1024:
        problems.append("%s حجمه صفر/تالف (%d بايت)" % (MP4, os.path.getsize(mp4)))
    else:
        facts["clean_plate_mp4_bytes"] = os.path.getsize(mp4)

    if not os.path.exists(wav):
        problems.append("مفيش %s — الصوت لازم يكون منفصل" % WAV)
    elif os.path.getsize(wav) < 1024:
        problems.append("%s حجمه صفر/تالف (%d بايت)" % (WAV, os.path.getsize(wav)))
    else:
        facts["clean_plate_wav_bytes"] = os.path.getsize(wav)

    project = None
    for marker in PROJECT_MARKERS:
        cand = os.path.join(episode_dir, marker)
        if os.path.exists(cand):
            project = marker
            break
    if not project:
        for d in ("build", "scripts"):
            cand = os.path.join(episode_dir, d)
            if os.path.isdir(cand) and any(
                    f.endswith((".py", ".sh", ".mjs", ".js", ".ts", "Makefile")) for f in os.listdir(cand)):
                project = cand + "/"
                break
    if not project:
        problems.append("مفيش سكريبت/مشروع بناء قابل لإعادة التشغيل (build.py · build.sh · render.py · Makefile · مشروع Remotion)")
    else:
        facts["build_project"] = project

    # تحقق تقني لما ffprobe متاح: فيديو فيه مسار صورة، صوت فيه مسار صوت، والمدة متقاربة
    if facts.get("clean_plate_mp4_bytes") and facts.get("clean_plate_wav_bytes"):
        mi, wi = _probe(mp4), _probe(wav)
        if mi and not mi.get("_error"):
            kinds = {s.get("codec_type") for s in mi.get("streams", [])}
            facts["mp4_streams"] = sorted(k for k in kinds if k)
            if "video" not in kinds:
                problems.append("%s مفيهوش مسار صورة" % MP4)
            facts["mp4_duration"] = float(mi.get("format", {}).get("duration", 0) or 0)
        if wi and not wi.get("_error"):
            kinds = {s.get("codec_type") for s in wi.get("streams", [])}
            facts["wav_streams"] = sorted(k for k in kinds if k)
            if "audio" not in kinds:
                problems.append("%s مفيهوش مسار صوت" % WAV)
            facts["wav_duration"] = float(wi.get("format", {}).get("duration", 0) or 0)
        if facts.get("mp4_duration") and facts.get("wav_duration"):
            d = abs(facts["mp4_duration"] - facts["wav_duration"])
            facts["duration_delta_s"] = round(d, 3)
            if d > 0.2:
                problems.append("مدة الصورة والصوت مختلفة بـ%.2f ث — لازم يتطابقوا" % d)

    return (not problems), problems, facts


def main():
    ap = argparse.ArgumentParser(description="بوابة Clean Plate (قرار ٢٩٢)")
    ap.add_argument("episode_dir")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()

    if not os.path.isdir(a.episode_dir):
        print("مفيش مجلد: %s" % a.episode_dir, file=sys.stderr)
        return 2

    ok, problems, facts = check(a.episode_dir)
    if a.json:
        print(json.dumps({"ok": ok, "problems": problems, "facts": facts},
                         ensure_ascii=False, indent=1))
    else:
        print("BLOCK — Clean Plate" if not ok else "عدّى — Clean Plate")
        for p in problems:
            print(" - %s" % p)
        print("الحقائق: %s" % json.dumps(facts, ensure_ascii=False))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
