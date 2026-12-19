#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""arabic_pdf — طباعة عربي + إنجليزي في نفس السطر في PDF بـreportlab.

المشكلة: reportlab بيرسم الحروف من الشمال لليمين ومن غير وصل الحروف،
فالعربي بيطلع مقطّع (كل حرف لوحده) ومقلوب (آخر الكلمة الأول).

الحل: وصل الحروف بـarabic-reshaper، وترتيب الاتجاه بـpython-bidi،
والرسم بخط DejaVu Sans لأنه فيه العربي واللاتيني مع بعض — فالسطر
المخلوط (عربي + إنجليزي + أرقام) بيطلع بخط واحد من غير تبديل.

الاستخدام السريع:
    import arabic_pdf
    arabic_pdf.register_font()
    c = canvas.Canvas("out.pdf", pagesize=A4)
    arabic_pdf.write_paragraph(c, "زاد في دقيقة — Zad in a Minute", 500, 800)
    c.showPage(); c.save()

أو من غير كود:  python3 arabic_pdf.py --demo /tmp/arabic-demo.pdf

المتطلبات: reportlab · arabic-reshaper · python-bidi · خط DejaVu Sans.
"""

from __future__ import annotations

import argparse
import os
import re
import sys
from pathlib import Path

import arabic_reshaper
from bidi.algorithm import get_display
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

FONT_NAME = "DejaVuSans"
FONT_NAME_BOLD = "DejaVuSans-Bold"

# مسارات الخط المعتادة (لينكس / ماك / فولدر fonts في الريبو)
FONT_SEARCH = [
    os.environ.get("ARABIC_PDF_FONT", ""),
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/local/share/fonts/DejaVuSans.ttf",
    "/Library/Fonts/DejaVuSans.ttf",
    "/System/Library/Fonts/Supplemental/DejaVuSans.ttf",
    str(Path(__file__).resolve().parents[3] / "fonts" / "DejaVuSans.ttf"),
]
BOLD_SEARCH = [
    os.environ.get("ARABIC_PDF_FONT_BOLD", ""),
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/local/share/fonts/DejaVuSans-Bold.ttf",
    "/Library/Fonts/DejaVuSans-Bold.ttf",
    "/System/Library/Fonts/Supplemental/DejaVuSans-Bold.ttf",
]

_RESHAPER = arabic_reshaper.ArabicReshaper(
    configuration={"delete_harakat": False, "support_ligatures": True}
)

# أرقام مربوطة بعلامة (1080×1920 · 30-60 · 4:3): bidi بيقلب ترتيب الرقمين في سطر عربي،
# فبنحط عليهم علامة LRM (U+200E) عشان يفضلوا من الشمال لليمين. DejaVu Sans بيرسمها بعرض صفر.
LRM = "\u200e"
_NUM_PAIR = re.compile(
    r"([0-9\u0660-\u0669]+(?:\s*[×xX*:/÷.,\u066b\u066c\u2013\u2014-]\s*[0-9\u0660-\u0669]+)+)"
)
# رقم عليه إشارة سالب/موجب (−14 · +3): الإشارة لوحدها بتتحسب نص محايد وبتتقفل على اليمين
_SIGNED = re.compile(r"([\u2212+-]\s?[0-9\u0660-\u0669]+(?:[.,][0-9\u0660-\u0669]+)?)")


def protect_ltr(text: str) -> str:
    """يلف الأرقام المربوطة بعلامة (1080×1920) والأرقام بإشارة (−14) بـLRM عشان ترتيبها مايتقلبش."""
    text = _NUM_PAIR.sub(lambda m: LRM + m.group(1) + LRM, text)
    return _SIGNED.sub(lambda m: LRM + m.group(1) + LRM, text)


def _first_existing(paths: list[str]) -> str:
    for p in paths:
        if p and Path(p).is_file():
            return p
    raise FileNotFoundError(
        "مفيش خط DejaVu Sans. نزّله (Debian/Ubuntu: apt-get install fonts-dejavu-core) "
        "أو حدد المسار في ARABIC_PDF_FONT."
    )


def register_font(regular: str | None = None, bold: str | None = None) -> str:
    """يسجّل خط DejaVu Sans (عادي + عريض) ويرجّع اسم الخط الجاهز للرسم."""
    reg = regular or _first_existing(FONT_SEARCH)
    pdfmetrics.registerFont(TTFont(FONT_NAME, reg))
    try:
        pdfmetrics.registerFont(TTFont(FONT_NAME_BOLD, bold or _first_existing(BOLD_SEARCH)))
    except FileNotFoundError:
        pass  # العريض اختياري — العادي يكفي
    return FONT_NAME


def shape(text: str) -> str:
    """وصل الحروف + ترتيب الاتجاه. النتيجة جاهزة للرسم بخط واحد."""
    if not text:
        return ""
    return get_display(_RESHAPER.reshape(protect_ltr(text)))


def text_width(text: str, size: float, font: str = FONT_NAME) -> float:
    return pdfmetrics.stringWidth(shape(text), font, size)


def wrap(text: str, size: float, max_width: float, font: str = FONT_NAME) -> list[str]:
    """تقسيم الفقرة لسطور بحيث كل سطر ياخد في اعتباره وصل الحروف والاتجاه."""
    lines: list[str] = []
    for raw_line in text.split("\n"):
        words = raw_line.split(" ")
        current = ""
        for word in words:
            candidate = f"{current} {word}".strip()
            if text_width(candidate, size, font) <= max_width or not current:
                current = candidate
            else:
                lines.append(current)
                current = word
        lines.append(current)
    return lines


def draw_line(
    c: canvas.Canvas,
    x: float,
    y: float,
    text: str,
    size: float = 12,
    font: str = FONT_NAME,
    align: str = "right",
    color=None,
) -> None:
    """سطر واحد. align: right (افتراضي للعربي) · left · center — x هو مرساة المحاذاة."""
    c.setFont(font, size)
    if color is not None:
        c.setFillColor(color)
    shaped = shape(text)
    width = pdfmetrics.stringWidth(shaped, font, size)
    if align == "right":
        c.drawRightString(x, y, shaped)
    elif align == "center":
        c.drawCentredString(x, y, shaped)
    else:
        c.drawString(x, y, shaped)
    del width  # مفيش استخدام — سايبين الحساب لو احتجناه لاحقًا


def write_paragraph(
    c: canvas.Canvas,
    text: str,
    x: float,
    y: float,
    size: float = 12,
    max_width: float = 480,
    leading: float | None = None,
    font: str = FONT_NAME,
    align: str = "right",
) -> float:
    """فقرة كاملة (بتلف لوحدها). يرجّع y اللي بعد آخر سطر."""
    leading = leading or size * 1.6
    for line in wrap(text, size, max_width, font):
        draw_line(c, x, y, line, size=size, font=font, align=align)
        y -= leading
    return y


def build_pdf(out_path: str, blocks: list[dict], page_size=A4, margin: float = 56) -> str:
    """بناء PDF من بلوكات: {"text", "size", "align", "gap"} — للتقارير السريعة."""
    register_font()
    width, height = page_size
    max_width = width - 2 * margin
    c = canvas.Canvas(out_path, pagesize=page_size)
    y = height - margin
    for block in blocks:
        text = block.get("text", "")
        size = block.get("size", 12)
        align = block.get("align", "right")
        anchor_x = margin if align == "left" else (width / 2 if align == "center" else width - margin)
        for line in wrap(text, size, max_width):
            if y < margin + size:
                c.showPage()
                y = height - margin
            draw_line(c, anchor_x, y, line, size=size, align=align)
            y -= size * 1.6
        y -= block.get("gap", 8)
    c.showPage()
    c.save()
    return out_path


def _demo(out_path: str) -> str:
    """اختبار: عربي وإنجليزي في نفس السطر + أرقام عربية ولاتينية + فقرة ملتفّة."""
    register_font()
    width, height = A4
    c = canvas.Canvas(out_path, pagesize=A4)
    y = height - 70

    c.setFont(FONT_NAME, 16)
    draw_line(c, width - 56, y, "اختبار الخط العربي — عربي و English في نفس السطر", 16)
    y -= 34
    draw_line(c, width - 56, y, "زاد في دقيقة · Zad in a Minute · 1080×1920 · ٤ فيديوهات/أسبوع", 13)
    y -= 28
    draw_line(c, width - 56, y, "أرقام: ١٢٣٤٥٦٧٨٩٠ و 1234567890 — نسبة ٩٩٪ vs 99%", 13)
    y -= 28
    draw_line(c, width - 56, y, "علامات: (قوس) [قوس] «نص بين علامتين» — شرطة - وحدة", 13)
    y -= 40
    y = write_paragraph(
        c,
        "دي فقرة عربية طويلة بتلف لوحدها: لازم الحروف تكون موصولة، والاتجاه من اليمين "
        "للشمال، والكلمات الإنجليزية اللي جوّاها زي Zubenelgenubi و 4K و −14 LUFS تفضل "
        "مقروءة من الشمال لليمين في مكانها الصح جوه السطر.",
        width - 56,
        y,
        size=12,
        max_width=width - 112,
    )
    y -= 10
    draw_line(c, 56, y, "Left aligned line / سطر من الشمال", 12, align="left")
    c.showPage()
    c.save()
    return out_path


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="توليد PDF عربي/إنجليزي سليم من reportlab")
    ap.add_argument("--demo", metavar="OUT.pdf", help="يعمل PDF اختبار")
    ap.add_argument("--text", help="نص يتكتب في PDF")
    ap.add_argument("--out", default="/tmp/arabic_pdf_out.pdf")
    args = ap.parse_args()

    if args.demo:
        path = _demo(args.demo)
    elif args.text:
        path = build_pdf(args.out, [{"text": args.text, "size": 13}])
    else:
        ap.print_help()
        sys.exit(0)
    print(path)
