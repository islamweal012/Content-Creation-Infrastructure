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
NEXT = (255, 255, 255, 255)   # قرار ٣٢٧ (حسم ٢٢ ديسمبر ٢٠٢٦): الكلمة الجاية أبيض كامل ٢٥٥، مش ١٤٠
STROKE = 5   # قرار ٣٢٧: ٤–٥px
MAX_W = 1000
# أرضية التصغير — قرار ٢٩١: ارتفاع حبر الكابشن ≥ ٥٥px على ١٠٨٠×١٩٢٠.
# قياس فعلي بخط Cairo Black (٢١ ديسمبر ٢٠٢٦): ٧٨px → ٧٥px حبر · ٦٠px → ٥٨px (آخر مقاس آمن) ·
# ٥٠px → ٤٩px ❌ · ٤٤px → ٤٢px ❌ (الأرضية القديمة ٤٤ كانت بتطلع مخالفة).
# متترجعش لـ٤٤ تاني: أي مقاس تحت ٦٠ بيكسر قرار ٢٩١.
MIN_SIZE = 60

# مسار الخط: /workspace بيفضل بعد إعادة بناء البيئة، والباقي مسارات تثبيت عادية.
# الأولوية: متغير بيئة صريح → /workspace/fonts → ~/.local/share/fonts → Library/fonts → ~/.fonts
FONT_CANDIDATES = [
    os.environ.get("CAPTION_FONT", ""),
    "/workspace/fonts/Cairo-Black.ttf",
    os.path.expanduser("~/.local/share/fonts/Cairo-Black.ttf"),
    os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                 "Library", "fonts", "Cairo-Black.ttf"),
    os.path.expanduser("~/.fonts/Cairo-Black.ttf"),
]


def resolve_font():
    """أول ملف خط موجود فعلاً. لو مفيش ولا واحد → فشل بصوت عالي، مفيش شغل بالحظ."""
    for cand in FONT_CANDIDATES:
        if cand and os.path.exists(cand):
            return os.path.abspath(cand)
    raise RuntimeError(
        "خط الكابشن Cairo-Black.ttf مش موجود في أي مسار معروف:\n  "
        + "\n  ".join(c for c in FONT_CANDIDATES if c)
        + "\nشغّل: bash /workspace/setup_env.sh — أو حدد CAPTION_FONT بمسار الخط."
    )


FONT_PATH = None   # بيتحدد أول مرة بـresolve_font()


def _font(size):
    global FONT_PATH
    if FONT_PATH is None:
        FONT_PATH = resolve_font()
    return ImageFont.truetype(FONT_PATH, size, layout_engine=ImageFont.Layout.RAQM)


def _line_width(words, font, gap):
    return sum(font.getlength(w) for w in words) + gap * (len(words) - 1)


def render(words, active, out_path, size=78, gap=14):
    """كلمة-كلمة: اللي قبلها أبيض، اللي بتتقال ذهبي، اللي جاية أبيض شفاف."""
    font = _font(size)
    while _line_width(words, font, gap) > MAX_W and size > MIN_SIZE:
        size -= 2
        font = _font(size)
    total = _line_width(words, font, gap)
    if total > MAX_W:
        # مفيش تصغير تحت الأرضية: نرفض ونقول السطر وعرضه والحد (قرار ٢٩١ + ٣٢٧)
        raise ValueError(
            f"سطر الكابشن عريض: عرضه {total:.0f}px > الحد {MAX_W}px عند {size}px "
            f"(أرضية {MIN_SIZE}px) — السطر: «{' '.join(words)}» · "
            f"الحل: قسّم السطر ٢–٤ كلمات (قرار ٣٢٧)، متصغّرش تحت {MIN_SIZE}px"
        )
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
