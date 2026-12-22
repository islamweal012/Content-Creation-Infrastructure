#!/usr/bin/env python3
"""⚠ أداة طوارئ — مش المسار الرسمي.

المسار الرسمي للتفريغ هو **Groq** (`qa/transcribe_groq.mjs` · `qa/caption_sync.py`).
الملف ده faster-whisper محلي، وبيشتغل **بس** لما Groq يكون واقع، ولازم تفعّله بنفسك
بـ`--emergency` عشان مفيش حد يستخدمه بالغلط (قرار اسلام ٢٢ ديسمبر ٢٠٢٦).

أمثلة:
    python Audio/transcribe.py --audio out/voice.mp3 --out out/captions.srt
    python Audio/transcribe.py --audio out/voice.mp3 --model small --device cuda
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

try:
    from faster_whisper import WhisperModel
except ImportError:
    print("محتاج مكتبة faster-whisper:\n    pip install faster-whisper", file=sys.stderr)
    raise SystemExit(1)


def srt_time(seconds: float) -> str:
    if seconds < 0:
        seconds = 0.0
    ms = int(round(seconds * 1000))
    h, ms = divmod(ms, 3_600_000)
    m, ms = divmod(ms, 60_000)
    s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def main() -> int:
    ap = argparse.ArgumentParser(description="صوت ← ترجمة SRT")
    ap.add_argument("--audio", required=True)
    ap.add_argument("--out", default="out/captions.srt")
    ap.add_argument("--model", default="small", help="tiny / base / small / medium / large-v3")
    ap.add_argument("--device", default="cpu", help="cpu أو cuda")
    ap.add_argument("--compute-type", default="int8", help="int8 للـ CPU، float16 للـ GPU")
    ap.add_argument("--language", default="ar")
    ap.add_argument("--emergency", action="store_true",
                    help="لازم تفعّلها — بتقر إن Groq واقع وإن ده احتياطي طارئ")
    args = ap.parse_args()
    if not args.emergency:
        print("مرفوض: ده احتياطي طارئ مش المسار الرسمي.\n"
              "المسار الرسمي: node qa/transcribe_groq.mjs --audio <file> --out <json>\n"
              "لو Groq واقع فعلًا: زوّد --emergency.", file=sys.stderr)
        return 2

    audio = Path(args.audio)
    if not audio.exists():
        print(f"مفيش ملف بالمسار ده: {audio}", file=sys.stderr)
        return 1

    print(f"بحمّل الموديل {args.model} ...", file=sys.stderr)
    model = WhisperModel(args.model, device=args.device, compute_type=args.compute_type)

    print("بفرّغ ...", file=sys.stderr)
    segments, info = model.transcribe(
        str(audio), language=args.language, vad_filter=True, beam_size=5
    )

    lines: list[str] = []
    for i, seg in enumerate(segments, start=1):
        text = seg.text.strip()
        if not text:
            continue
        lines.append(
            f"{i}\n{srt_time(seg.start)} --> {srt_time(seg.end)}\n{text}\n"
        )

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text("\n".join(lines), encoding="utf-8")

    print(f"اتحفظ: {out} — {len(lines)} سطر ترجمة.")
    print(f"اللغة المكتشفة: {info.language} (ثقة {info.language_probability:.0%})")
    print("راجع الترجمة يدوياً، خصوصاً أسماء الآيات والأحاديث.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
