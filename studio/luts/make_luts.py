#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""studio/luts/make_luts.py — يولّد LUTs بتاعتنا (33³ .cube).

    python3 studio/luts/make_luts.py

الملفين اللي بيطلعوا:
  zad-night-warm.cube  — ليلي دافئ: شادو أزرق بسيط + هايلايت دافئ + منحنى S خفيف
  zad-day-natural.cube — نهاري طبيعي: توازن أبيض محايد + رفع تشبّع طفيف + منحنى ناعم

مولّدين عندنا = مفيش أي سؤال ترخيص، ومفيش ملف من الإنترنت.
"""
import os

SIZE = 33
HERE = os.path.dirname(os.path.abspath(__file__))


def clamp(x):
    return 0.0 if x < 0 else (1.0 if x > 1 else x)


def s_curve(x, amount=0.06):
    """منحنى S خفيف حوالين 0.5."""
    return clamp(x + amount * (x - 0.5) * (1 - abs(2 * x - 1)))


def night_warm(r, g, b):
    # دفع الهايلايتس دافئ، وسحب الشادو للأزرق، مع الحفاظ على البشرة
    lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
    warm = 0.5 + 0.5 * (1 - abs(2 * lum - 1))  # أقوى في النص
    r2 = s_curve(r + 0.045 * warm - 0.010 * (1 - lum))
    g2 = s_curve(g + 0.012 * warm)
    b2 = s_curve(b - 0.040 * warm + 0.030 * (1 - lum))
    # رفع بسيط في اللون الكحلي اللي عندنا عشان يفضل كحلي مش أسود
    return clamp(r2), clamp(g2), clamp(b2)


def day_natural(r, g, b):
    lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
    # تشبّع طفيف حوالين اللوم
    sat = 1.06
    r2 = s_curve(lum + (r - lum) * sat, 0.04)
    g2 = s_curve(lum + (g - lum) * sat, 0.04)
    b2 = s_curve(lum + (b - lum) * sat, 0.04)
    # ميل بسيط للدفء في النهار (شمس) بدون أخضر
    return clamp(r2 + 0.008), clamp(g2 + 0.004), clamp(b2 - 0.006)


def write_cube(path, title, fn):
    lines = [f'TITLE "{title}"', f"LUT_3D_SIZE {SIZE}",
             "DOMAIN_MIN 0.0 0.0 0.0", "DOMAIN_MAX 1.0 1.0 1.0"]
    for bi in range(SIZE):
        for gi in range(SIZE):
            for ri in range(SIZE):
                r, g, b = fn(ri / (SIZE - 1), gi / (SIZE - 1), bi / (SIZE - 1))
                lines.append(f"{r:.6f} {g:.6f} {b:.6f}")
    with open(path, "w") as f:
        f.write("\n".join(lines) + "\n")
    return path, len(lines)


if __name__ == "__main__":
    for name, title, fn in [("zad-night-warm", "zad night warm", night_warm),
                            ("zad-day-natural", "zad day natural", day_natural)]:
        p, n = write_cube(os.path.join(HERE, name + ".cube"), title, fn)
        print(f"{p} — {n} سطر")
