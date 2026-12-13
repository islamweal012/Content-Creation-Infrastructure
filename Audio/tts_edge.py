#!/usr/bin/env python3
"""تحويل نص لصوت عربي باستخدام edge-tts (مجاني، بدون مفتاح).

أمثلة:
    python Audio/tts_edge.py --text-file out/script.md --out out/voice.mp3
    python Audio/tts_edge.py --text-file out/script.md --voice ar-EG-SalmaNeural --rate -10%
"""
from __future__ import annotations

import argparse
import asyncio
import sys
from pathlib import Path

try:
    import edge_tts
except ImportError:
    print("محتاج مكتبة edge-tts:\n    pip install edge-tts", file=sys.stderr)
    raise SystemExit(1)


async def speak(text: str, voice: str, out: Path, rate: str, pitch: str, volume: str) -> None:
    out.parent.mkdir(parents=True, exist_ok=True)
    communicate = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch, volume=volume)
    await communicate.save(str(out))


def main() -> int:
    ap = argparse.ArgumentParser(description="نص ← صوت عربي")
    src = ap.add_mutually_exclusive_group(required=True)
    src.add_argument("--text", help="النص مباشرة")
    src.add_argument("--text-file", help="ملف نصي (UTF-8)")
    ap.add_argument("--voice", default="ar-EG-ShakirNeural")
    ap.add_argument("--rate", default="+0%", help="سرعة الكلام، مثلاً -10%%")
    ap.add_argument("--pitch", default="+0Hz", help="طبقة الصوت، مثلاً -2Hz")
    ap.add_argument("--volume", default="+0%")
    ap.add_argument("--out", default="out/voice.mp3")
    args = ap.parse_args()

    text = args.text if args.text else Path(args.text_file).read_text(encoding="utf-8")
    text = text.strip()
    if not text:
        print("النص فاضي.", file=sys.stderr)
        return 1

    out = Path(args.out)
    print(f"بسجّل الصوت بصوت {args.voice} ...", file=sys.stderr)
    try:
        asyncio.run(speak(text, args.voice, out, args.rate, args.pitch, args.volume))
    except Exception as exc:  # noqa: BLE001 - رسالة واضحة أهم من نوع الخطأ
        print(f"فشل توليد الصوت: {exc}", file=sys.stderr)
        print("edge-tts محتاج إنترنت. بديل أوفلاين: Piper (شوف Audio/README.md).", file=sys.stderr)
        return 1

    size_kb = out.stat().st_size / 1024
    print(f"اتحفظ: {out} ({size_kb:.0f} كيلوبايت)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
