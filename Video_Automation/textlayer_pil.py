# -*- coding: utf-8 -*-
"""كابشن PIL + raqm — المسار اللي بيوصي بيه بند ٥٥ (libass بيقلب ترتيب الكلمات).

كل كلمة بتترسم لوحدها بالـraqm (تشكيل صح)، والترتيب من اليمين للشمال بإيدينا،
والألوان لكل كلمة على حدة — فمفيش قلب ترتيب زي libass.
"""
import os
from PIL import Image, ImageDraw, ImageFont

W, H = 1080, 180
GOLD = (232, 193, 90, 255)   # #E8C15A — قرار ٣٢٧
WHITE = (255, 255, 255, 255)
NEXT = (255, 255, 255, 140)
FONT_PATH = os.path.expanduser("~/.fonts/Cairo-Black.ttf")   # قرار ٣٢٧ + بند ٤٧
STROKE = 5   # قرار ٣٢٧: ٤–٥px
MAX_W = 1000


def _font(size):
    return ImageFont.truetype(FONT_PATH, size, layout_engine=ImageFont.Layout.RAQM)


def _line_width(words, font, gap):
    return sum(font.getlength(w) for w in words) + gap * (len(words) - 1)


def render(words, active, out_path, size=78, gap=14):
    """كلمة-كلمة: اللي قبلها أبيض، اللي بتتقال ذهبي، اللي جاية أبيض شفاف."""
    font = _font(size)
    while _line_width(words, font, gap) > MAX_W and size > 44:
        size -= 2
        font = _font(size)
    total = _line_width(words, font, gap)
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    x = (W + total) / 2                      # نبدأ من اليمين ونمشي شمال
    for i, w in enumerate(words):
        color = WHITE if i < active else (GOLD if i == active else NEXT)
        adv = font.getlength(w)
        d.text((x - adv, H / 2), w, font=font, fill=color, anchor="lm",
               stroke_width=STROKE, stroke_fill=(0, 0, 0, 150))
        x -= adv + gap
    img.save(out_path)
    return out_path


def render_states(states, prefix, outdir):
    paths = []
    for i, st in enumerate(states):
        p = os.path.join(outdir, f"{prefix}_{i:03d}.png")
        render(st["words"], st["active"], p)
        paths.append(p)
    return paths


if __name__ == "__main__":
    render(["استجابة", "الدعاء…", "دعيت", "ربنا"], 2, "/downloads/pil_cap.png")
    print("ok")
