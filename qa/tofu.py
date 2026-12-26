#!/usr/bin/env python3
"""٣٣٧/٣٥٠ — رمز ﷺ مش tofu: يرسم فعليًا بخط Cairo Black (أو البديل)، مش مربع فاضي.
الاستخدام: python3 qa/tofu.py --text "ﷺ" --font /path/Cairo-Black.ttf [--size 64]
exit 0 = يرسم · exit 1 = tofu/فاضي · exit 3 = مش منطبق (الخط مش موجود)."""
import argparse, sys
ap = argparse.ArgumentParser()
ap.add_argument('--text', default='ﷺ')
ap.add_argument('--font', required=True)
ap.add_argument('--size', type=int, default=64)
a = ap.parse_args()
try:
    from PIL import Image, ImageDraw, ImageFont
except Exception as e:
    print(f'مش منطبق  — PIL مش متاح: {e}'); sys.exit(3)
import os
if not os.path.exists(a.font):
    print(f'مش منطبق  — الخط مش موجود على الجهاز: {a.font}'); sys.exit(3)
try:
    f = ImageFont.truetype(a.font, a.size)
except Exception as e:
    print(f'مش منطبق  — الخط مش قابل للتحميل: {e}'); sys.exit(3)
def ink(ch):
    img = Image.new('L', (a.size * 3, a.size * 3), 0)
    d = ImageDraw.Draw(img)
    d.text((a.size // 2, a.size // 2), ch, font=f, fill=255)
    pixels = img.get_flattened_data() if hasattr(img, 'get_flattened_data') else img.getdata()
    return sum(1 for p in pixels if p > 40)
real = ink(a.text)
# المرجع: جليف خاص (Private Use) لازم يرسم .notdef — لو الاتنين متساويين، يبقى الرمز مرسومش
missing = ink('\ue000')
blank_ok = real > max(20, missing * 0.25) and real != missing
print(f"{'PASS' if blank_ok else 'FAIL'}  «{a.text}» حبر {real}px · مرجع الجليف الغايب {missing}px · الخط {os.path.basename(a.font)} {a.size}px")
if not blank_ok:
    print('        الرمز بيرسم مربع فاضي (tofu) — لازم font fallback: Scheherazade New / Noto Kufi')
sys.exit(0 if blank_ok else 1)
