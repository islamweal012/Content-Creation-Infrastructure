#!/usr/bin/env python3
"""كارت نص عربي بخلفية شفافة (PNG) — للعناوين والـCTA البسيط بس.

مهم: مكتبة القناة بتمنع رندر النص المشكول (حديث/قول) بمكتبة نص أو محرك خط محلي.
كارت الحديث بيتعمل بالطريقة المعتمدة: النص في المتصفح بتكبير، سكرين شوت، وتركيب.
شوف Library/checklist.md — النص ١٠ والفيديو ٢٠.

أمثلة:

أمثلة:
    python Visuals/make_card.py --text "وَمَن يَتَّقِ اللَّهَ" --out out/card.png
    python Visuals/make_card.py --text "تابع للمزيد" --size 72 --color "#FFFFFF" --bg "#00000000"
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

try:
    from PIL import Image, ImageDraw, ImageFont
except ImportError:
    print("محتاج مكتبة Pillow:\n    pip install pillow", file=sys.stderr)
    raise SystemExit(1)

try:
    import arabic_reshaper
    from bidi.algorithm import get_display
except ImportError:
    arabic_reshaper = None
    get_display = None


def shape(text: str) -> str:
    """يرتّب الحروف العربية صح. من غير المكتبتين بيرجّع النص زي ما هو."""
    if arabic_reshaper is None or get_display is None:
        print("تنبيه: عشان العربي يطلع صح ثبّت:\n    pip install arabic-reshaper python-bidi", file=sys.stderr)
        return text
    return get_display(arabic_reshaper.reshape(text))


def hex_color(value: str) -> tuple[int, int, int, int]:
    value = value.lstrip("#")
    if len(value) == 6:
        value += "FF"
    if len(value) != 8:
        raise ValueError(f"لون غير صالح: {value}")
    return tuple(int(value[i : i + 2], 16) for i in (0, 2, 4, 6))  # type: ignore[return-value]


def find_font(explicit: str | None) -> str | None:
    if explicit:
        return explicit
    for folder in (Path("Visuals/fonts"), Path("fonts"), Path(__file__).parent / "fonts"):
        if folder.is_dir():
            for f in sorted(folder.glob("*.ttf")):
                return str(f)
    return None


def wrap(draw: ImageDraw.ImageDraw, text: str, font, max_width: int) -> list[str]:
    words = text.split()
    lines: list[str] = []
    current = ""
    for word in words:
        candidate = f"{current} {word}".strip()
        width = draw.textbbox((0, 0), candidate, font=font)[2]
        if width <= max_width or not current:
            current = candidate
        else:
            lines.append(current)
            current = word
    if current:
        lines.append(current)
    return lines


def main() -> int:
    ap = argparse.ArgumentParser(description="كارت نص عربي")
    ap.add_argument("--text", required=True)
    ap.add_argument("--out", default="out/card.png")
    ap.add_argument("--width", type=int, default=1080)
    ap.add_argument("--height", type=int, default=1920)
    ap.add_argument("--size", type=int, default=64, help="حجم الخط")
    ap.add_argument("--color", default="#FFFFFF")
    ap.add_argument("--bg", default="#00000000", help="لون الخلفية (8 خانات، آخر خانتين للشفافية)")
    ap.add_argument("--font", default=None)
    ap.add_argument("--line-spacing", type=int, default=28)
    args = ap.parse_args()

    font_path = find_font(args.font)
    if font_path is None:
        print("مش لاقي فونت عربي (.ttf).", file=sys.stderr)
        print("حمّل Cairo أو Amiri من https://fonts.google.com وحطه في Visuals/fonts/", file=sys.stderr)
        print("أو حدد المسار: --font path/to/font.ttf", file=sys.stderr)
        return 1

    font = ImageFont.truetype(font_path, args.size)
    img = Image.new("RGBA", (args.width, args.height), hex_color(args.bg))
    draw = ImageDraw.Draw(img)

    shaped = shape(args.text)
    lines = wrap(draw, shaped, font, int(args.width * 0.85))

    line_h = args.size + args.line_spacing
    total_h = line_h * len(lines)
    y = (args.height - total_h) // 2

    for line in lines:
        box = draw.textbbox((0, 0), line, font=font)
        x = (args.width - (box[2] - box[0])) // 2
        draw.text((x, y), line, font=font, fill=hex_color(args.color))
        y += line_h

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    img.save(out)
    print(f"اتحفظ: {out} ({args.width}x{args.height})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
