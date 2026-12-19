#!/usr/bin/env python3
"""يبني فيديو عمودي من ملف إعداد (صور + صوت + لوجو).

أمثلة:
    python Video_Automation/render_episode.py --config templates/episode.example.json
    python Video_Automation/render_episode.py --config ep.json --dry-run
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

try:
    from moviepy import (
        AudioFileClip,
        ColorClip,
        CompositeVideoClip,
        ImageClip,
        concatenate_videoclips,
    )
except ImportError:
    print("محتاج مكتبة moviepy (نسخة 2 أو أحدث):\n    pip install 'moviepy>=2.0'", file=sys.stderr)
    raise SystemExit(1)


GATE = Path(__file__).resolve().parent.parent / "qa" / "allowlist_gate.mjs"


def allowlist_gate(config_path: Path) -> int:
    """بوابة الكليبات (ERR-P-20): مفيش رندر بكليب مش مسموح."""
    if not GATE.exists():
        print("بوابة الكليبات مش موجودة — الرندر متوقف (ERR-P-20)", file=sys.stderr)
        return 1
    return subprocess.run(["node", str(GATE), "--clips", str(config_path)]).returncode


def load_config(path: Path) -> dict:
    with path.open(encoding="utf-8") as fh:
        return json.load(fh)


def build(cfg: dict, dry_run: bool, config_path: Path | None = None) -> int:
    if config_path is not None:
        rc = allowlist_gate(config_path)
        if rc != 0:
            print("الرندر اتوقف: كليب مش في الـallow-list.", file=sys.stderr)
            return 1
    size = tuple(cfg.get("size", [1080, 1920]))
    fps = int(cfg.get("fps", 30))
    scenes = cfg.get("scenes") or []

    if not scenes:
        print("ملف الإعداد مفيهوش scenes.", file=sys.stderr)
        return 1

    missing = [s["image"] for s in scenes if not Path(s["image"]).exists()]
    if missing:
        print("صور مش موجودة:", file=sys.stderr)
        for m in missing:
            print(f"  - {m}", file=sys.stderr)
        return 1

    audio_path = cfg.get("audio")
    if audio_path and not Path(audio_path).exists():
        print(f"ملف الصوت مش موجود: {audio_path}", file=sys.stderr)
        return 1

    total = sum(float(s.get("duration", 3)) for s in scenes)
    print(f"الحلقة: {cfg.get('title', cfg.get('id', 'بدون عنوان'))}")
    print(f"عدد المشاهد: {len(scenes)} — المدة التقديرية: {total:.1f} ثانية")

    if dry_run:
        for i, s in enumerate(scenes, 1):
            print(f"  {i}. {s['image']}  ({s.get('duration', 3)}s)")
        print("dry-run: مفيش رندر.")
        return 0

    background = ColorClip(size=size, color=(0, 0, 0)).with_duration(0.1)
    clips = []
    for scene in scenes:
        duration = float(scene.get("duration", 3))
        clip = ImageClip(scene["image"]).with_duration(duration).resized(width=size[0])
        if clip.h > size[1]:
            clip = clip.resized(height=size[1])
        clips.append(CompositeVideoClip([background.with_duration(duration), clip.with_position("center")], size=size))

    video = concatenate_videoclips(clips, method="chain")

    logo_path = cfg.get("logo")
    if logo_path and Path(logo_path).exists():
        logo = (
            ImageClip(logo_path)
            .with_duration(video.duration)
            .resized(width=int(size[0] * 0.18))
            .with_position(("center", int(size[1] * 0.06)))
        )
        video = CompositeVideoClip([video, logo], size=size)

    if audio_path:
        audio = AudioFileClip(audio_path)
        if audio.duration > video.duration + 0.05:
            print(
                f"تنبيه: الصوت ({audio.duration:.1f}s) أطول من الصور ({video.duration:.1f}s). "
                "هيتقص آخر الصوت. زوّد مدة المشاهد أو عددها.",
                file=sys.stderr,
            )
            audio = audio.subclipped(0, video.duration)
        elif video.duration > audio.duration + 0.05:
            print(
                f"تنبيه: الصور ({video.duration:.1f}s) أطول من الصوت ({audio.duration:.1f}s). "
                "آخر الفيديو هيبقى ساكت.",
                file=sys.stderr,
            )
        video = video.with_audio(audio)

    out = Path(cfg.get("output", "out/rough.mp4"))
    out.parent.mkdir(parents=True, exist_ok=True)

    print(f"برندر ... {out}", file=sys.stderr)
    video.write_videofile(
        str(out),
        fps=fps,
        codec="libx264",
        audio_codec="aac",
        preset="medium",
        ffmpeg_params=["-pix_fmt", "yuv420p", "-movflags", "+faststart"],
        threads=4,
    )
    print(f"تم: {out}")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description="رندر حلقة من ملف إعداد")
    ap.add_argument("--config", required=True, help="مسار ملف episode.json")
    ap.add_argument("--dry-run", action="store_true", help="يتأكد من الملفات من غير رندر")
    args = ap.parse_args()

    cfg_path = Path(args.config)
    if not cfg_path.exists():
        print(f"مفيش ملف إعداد بالمسار ده: {cfg_path}", file=sys.stderr)
        return 1
    return build(load_config(cfg_path), args.dry_run, cfg_path)


if __name__ == "__main__":
    raise SystemExit(main())
