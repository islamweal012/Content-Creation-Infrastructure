"""طبقة الصورة — المرحلة ٣ من الباني الموحّد (قرار ٤٧٢).

كل رقم بيتقرا من مصدره، مش مكتوب هنا:
  · الباند · أقصى عرض · اللوجو · خط الكابشن  → Library/templates/visual-identity-v2.md
  · هندسة كارت النهاية                        → Library/endcard.json (قالب esteglal)
  · نصوص الكارت والكابشن                      → episodes/<id>/manifest.json
  · أرقام قرار ٣٨٥ اللي مش في الملف           → CARD_GEOM: اسم القناة · خط ذهبي ٢٠px · استدارة ١٤px · نص الزر ٥٥px

قرارات مطبّقة: ٢٨٣ (لوجو ١٥٠px @ x=540 · y=134) · ٣٢٧ (Cairo Black 78 · بدون بوكس · Stroke ٤–٥px)
              · ٣٤٠ · ٢٢٠ · ٢٣٨ (كارت النهاية بدون لوجو) · ٣٨٥ (هندسة الكارت) · ٤٢٠ (زر يوتيوب ثابت أحمر)
              · ٤٨٨ (باند الكابشن ١٣٤٤–١٤٧٤)

قاعدة صارمة (أمر main ٢٥ ديسمبر): اللوجو مش موجود أو بصمته اتغيّرت أو مقاسه غلط ⇒ **وقف فورًا**.
ممنوع أي تخطّي صامت — ده اللي طلّع فيديوهات من غير لوجو قبل كده.
"""

from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass, field
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO = Path(__file__).resolve().parent.parent

# ── اللوجو الرسمي (قرار ٢٨٣ · ملف من درايف — الصور مش بتتكومّت) ──────────────
LOGO_REL = "assets/branding/logo_512.png"
LOGO_SHA256 = "b9c855ce1f1e66a278f753d778c4199a8f72a9af616e818a2b27d67e4cede05f"
LOGO_SIZE = (512, 512)
LOGO_MODE = "RGBA"
# منطقة فحص الوجود في الفريم: ١٥٠px مركزها x=540 · y=134 (قرار ٢٨٣)
LOGO_RECT = (465, 59, 150, 150)

CAPTION_FONT_FILE = "Library/fonts/Cairo-Black.ttf"
HADITH_FONT_FILE = "Library/fonts/ScheherazadeNew-Regular.ttf"
STROKE_PX = 5  # قرار ٣٢٧: ٤–٥px

# قرار ٣٨٥ (CARD_GEOM) — أرقام مش في Library/endcard.json
CARD_RADIUS = 14
CARD_BTN_TEXT_PX = 55
CARD_GOLD_LINE_PX = 20
CARD_NAME_PX = 66
CARD_QUESTION_PX = 78
CARD_PROMISE_PX = 48
SHARE_CTA = "ابعته لحد بتحبه"  # نص الزرار الذهبي — تصحيح إملائي بأمر اسلام ٢٥ ديسمبر ٢٠٢٦ (كان «إبعته لحد يتحبه»)
SAVE_CTA = "احفظه عشان ترجعله"  # سطر تحت صف الحفظ/المشاركة — كارت v14/v31 المعتمد
BUTTON_BORDER_PX = 4  # سُمك الإطار الأبيض — qa/buttons.mjs بيقيس أول ٣px من الحافة
PLATFORM_BORDER = {"tiktok": True}  # تيك توك بس: الزر أسود فعشان يتحقق لازم إطار أبيض (v31)
AFTER_COLOR = {"tiktok": "#5A5959"}  # الرمادي المحايد بعد الضغط (قرار ٣٨٥) — qa/buttons.mjs بيدوّر على #505050 ±١٠
PRESS_DELAY = 0.6   # ثانية قبل الضغطة
PRESS_FADE = 0.5    # مدة التحوّل (٠٫٤–٠٫٦ حسب v31)

# كارت الحديث — مقيس من الماستر المعتمد (فريم ٧٣٫٨ث) مش من التخمين
HADITH_GEOM = {
    "x0": 64, "x1": 1017, "top": 1061, "bottom": 1841,
    "radius": 26, "line_height": 88, "pad": 56, "border_px": 3,
    "src_px": 44, "src_line_height": 54, "font_px": 56,
    "source": "مقيس من الماستر المعتمد (f738) — المانيفست كان بيقول ارتفاع ٣٥٠ وده مخالف للفريم",
    "font_note": "٥٦ مش ٧٢: السطر الأول في الفريم المعتمد عرضه ٥٩٣px؛ بـ٧٢ بيطلع ٧٧٩px ويلزق في الإطار",
}


class VisualError(RuntimeError):
    """خطأ بيوقف الرندر — مش تحذير."""


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


# ───────────────────────────────────────────────────────────── اللوجو: تحقق إجباري
@dataclass
class LogoInfo:
    path: str
    sha256: str
    size: tuple[int, int]
    mode: str
    drawn_px: int
    drawn_rect: tuple[int, int, int, int]

    def as_dict(self) -> dict:
        return {
            "path": self.path, "sha256": self.sha256, "source_size": list(self.size),
            "mode": self.mode, "drawn_px": self.drawn_px, "drawn_rect": list(self.drawn_rect),
        }


def verify_logo(repo: Path = REPO, path: str | Path | None = None,
                ident=None) -> tuple[Image.Image, LogoInfo]:
    """بيفتح اللوجو ويتحقق منه — أي انحراف = VisualError، مفيش رندر من غيره."""
    p = Path(path) if path else Path(repo) / LOGO_REL
    if not p.exists():
        raise VisualError(f"اللوجو مش موجود: {p} — ممنوع الرندر من غيره (قرار ٢٨٣ · أمر main ٢٥ ديسمبر)")
    digest = sha256_file(p)
    if digest != LOGO_SHA256:
        raise VisualError(f"اللوجو اتغيّر: البصمة {digest[:16]}… مش {LOGO_SHA256[:16]}… — وقف (قرار ٢٨٣)")
    img = Image.open(p)
    if img.size != LOGO_SIZE:
        raise VisualError(f"مقاس اللوجو {img.size} مش {LOGO_SIZE} — وقف (قرار ٢٨٣)")
    if img.mode != LOGO_MODE:
        raise VisualError(f"صيغة اللوجو {img.mode} مش {LOGO_MODE} — وقف (قرار ٢٨٣)")
    px = int(getattr(ident, "logo_px", 0) or LOGO_RECT[2])
    cy = int(getattr(ident, "logo_y", 0) or 134)
    canvas_w = int(ident.canvas[0]) if ident is not None else 1080
    rect = (int(canvas_w / 2 - px / 2), int(cy - px / 2), px, px)
    return img.convert("RGBA").resize((px, px), Image.LANCZOS), LogoInfo(
        path=str(p), sha256=digest, size=LOGO_SIZE, mode=LOGO_MODE, drawn_px=px, drawn_rect=rect)


# ─────────────────────────────────────────────────────────────────── رسم النص
def _text_layer(text: str, font: ImageFont.FreeTypeFont, fill, stroke: int = 0,
                stroke_fill=(0, 0, 0, 255), pad: int = 24):
    """طبقة RGBA فيها النص بس. بيرجّع (الصورة, صندوق الحبر جوّه الصورة)."""
    probe = ImageDraw.Draw(Image.new("L", (8, 8)))
    box = probe.textbbox((0, 0), text, font=font, stroke_width=stroke,
                         direction="rtl", language="ar")
    w, h = max(1, box[2] - box[0]), max(1, box[3] - box[1])
    img = Image.new("RGBA", (w + 2 * pad, h + 2 * pad), (0, 0, 0, 0))
    ImageDraw.Draw(img).text((pad - box[0], pad - box[1]), text, font=font, fill=fill,
                             stroke_width=stroke, stroke_fill=stroke_fill,
                             direction="rtl", language="ar")
    return img, img.getbbox()


def load_fonts(repo: Path = REPO, ident=None) -> dict:
    cap_px = int(getattr(ident, "caption_font_px", 0) or 78)
    out = {}
    for key, rel, px in (("caption", CAPTION_FONT_FILE, cap_px),
                         ("ui", CAPTION_FONT_FILE, CARD_BTN_TEXT_PX),
                         ("hadith", HADITH_FONT_FILE, int(HADITH_GEOM["font_px"]))):
        p = Path(repo) / rel
        if not p.exists():
            raise VisualError(f"الخط مش موجود: {p}")
        out[key] = ImageFont.truetype(str(p), px)
    return out


@dataclass
class CaptionMetrics:
    text: str
    width: int
    ink_top: int
    ink_bottom: int
    band: tuple[int, int]
    x: int
    font_px: int

    def as_dict(self) -> dict:
        return {"text": self.text, "width": self.width, "ink": [self.ink_top, self.ink_bottom],
                "band": list(self.band), "x": self.x, "font_px": self.font_px}


def caption_layer(line: str, ident, font) -> tuple[Image.Image, CaptionMetrics]:
    """سطر كابشن واحد: Cairo Black · أبيض · Stroke ٥px · بدون بوكس · جوّه الباند بالظبط."""
    if not line.strip():
        raise VisualError("سطر كابشن فاضي")
    layer, ink = _text_layer(line, font, (255, 255, 255, 255), stroke=STROKE_PX)
    if ink is None:
        raise VisualError(f"سطر كابشن مفيهوش حبر: «{line}»")
    width = ink[2] - ink[0]
    band_top, band_bot = ident.caption_band
    band_h = band_bot - band_top
    if width > ident.caption_max_w:
        raise VisualError(f"سطر الكابشن أعرض من الحد: {width}px > {ident.caption_max_w}px — «{line}»")
    ink_h = ink[3] - ink[1]
    if ink_h > band_h:
        raise VisualError(f"حبر الكابشن أطول من الباند: {ink_h}px > {band_h}px — «{line}»")
    y = band_top + (band_h - ink_h) // 2 - ink[1]
    x = (ident.canvas[0] - width) // 2 - ink[0]
    m = CaptionMetrics(line, width, y + ink[1], y + ink[3], (band_top, band_bot), x, font.size)
    return layer, m


# ─────────────────────────────────────────────────────────────── كارت الحديث
def _clauses(text: str) -> list[str]:
    """تقسيم الحديث عند فواصل الجُمل (، .) — الفريم المعتمد مقطّع بالجُمل مش بالعرض."""
    parts = re.split(r"(?<=[،.؛])\s+", text.strip())
    return [p.strip() for p in parts if p.strip()]


def _wrap_measured(text: str, font, max_w: int) -> list[str]:
    """لف الكلمات على عرض مقيس — مش على عدد حروف."""
    draw = ImageDraw.Draw(Image.new("L", (8, 8)))
    words, lines, cur = text.split(), [], []
    for w in words:
        cand = " ".join(cur + [w])
        box = draw.textbbox((0, 0), cand, font=font, direction="rtl", language="ar")
        if cur and (box[2] - box[0]) > max_w:
            lines.append(" ".join(cur))
            cur = [w]
        else:
            cur.append(w)
    if cur:
        lines.append(" ".join(cur))
    return lines


def hadith_card(man: dict, ident, font_text, font_src, geom: dict | None = None,
                text: str | None = None, src_override: str | None = None) -> tuple[Image.Image, dict]:
    """كارت الحديث: #191510 متدرّج + إطار #C9A227 + Scheherazade New ٧٢ بالتشكيل الكامل."""
    had = man.get("hadith") or {}
    body = (text if text is not None else (had.get("card_text") or "")).strip()
    src_line = (src_override if src_override is not None else (had.get("on_screen_source") or "")).strip()
    if not body:
        raise VisualError("متن الحديث فاضي في المانيفست")
    g = dict(HADITH_GEOM)
    g.update(geom or {})
    w = g["x1"] - g["x0"]
    h = g["bottom"] - g["top"]
    inner_w = w - 2 * g["pad"]

    # الجُمل الأول: كل جملة سطر (لو داخلة)، والطويلة بتتلف على عرض الكارت
    lines: list[str] = []
    for clause in _clauses(body):
        lines.extend(_wrap_measured(clause, font_text, inner_w))
    # منع السطر اليتيم: كلمة واحدة في الآخر بتنسحب من السطر اللي قبلها
    if len(lines) > 1 and len(lines[-1].split()) == 1:
        prev = lines[-2].split()
        if len(prev) > 2:
            lines[-2] = " ".join(prev[:-1])
            lines[-1] = prev[-1] + " " + lines[-1]
    src_lines = _wrap_measured(src_line, font_src, inner_w) if src_line else []
    need = len(lines) * g["line_height"] + (len(src_lines) * g["src_line_height"] + 24 if src_lines else 0)
    if need > h - 2 * g["pad"]:
        raise VisualError(
            f"كارت الحديث مش داخل: محتاج {need}px والمتاح {h - 2 * g['pad']}px "
            f"({len(lines)} سطر متن + {len(src_lines)} سطر مصدر)")

    card = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(card)
    # خلفية #191510 بتدرّج خفيف (صفر أسود مصمت — الهوية بند ٨٠)
    bg0, bg1 = (25, 21, 16), (34, 28, 21)
    for i in range(h):
        t = i / max(1, h - 1)
        d.line([(0, i), (w, i)], fill=tuple(int(bg0[k] + (bg1[k] - bg0[k]) * t) for k in range(3)) + (238,))
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, w - 1, h - 1), radius=g["radius"], fill=255)
    card.putalpha(mask)
    d.rounded_rectangle((0, 0, w - 1, h - 1), radius=g["radius"], outline=(201, 162, 39, 255),
                        width=g["border_px"])

    # توهج ذهبي خفيف تحت الإطار
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(glow).rounded_rectangle((0, 0, w - 1, h - 1), radius=g["radius"],
                                           outline=(201, 162, 39, 70), width=8)
    glow = glow.filter(ImageFilter.GaussianBlur(9))
    card = Image.alpha_composite(glow, card)

    block_h = len(lines) * g["line_height"] + (len(src_lines) * g["src_line_height"] + 24 if src_lines else 0)
    y = (h - block_h) // 2
    for ln in lines:
        layer, ink = _text_layer(ln, font_text, (247, 244, 238, 255), pad=6)
        card.alpha_composite(layer, ((w - (ink[2] - ink[0])) // 2 - ink[0],
                                     y + (g["line_height"] - (ink[3] - ink[1])) // 2 - ink[1]))
        y += g["line_height"]
    if src_lines:
        y += 24
        for ln in src_lines:
            layer, ink = _text_layer(ln, font_src, (201, 162, 39, 255), pad=6)
            card.alpha_composite(layer, ((w - (ink[2] - ink[0])) // 2 - ink[0],
                                         y + (g["src_line_height"] - (ink[3] - ink[1])) // 2 - ink[1]))
            y += g["src_line_height"]

    metrics = {"lines": lines, "source_lines": src_lines, "rect": [g["x0"], g["top"], w, h],
               "need_px": need, "available_px": h - 2 * g["pad"], "geometry": g}
    return card, metrics


def hadith_text_matches_audio(man: dict) -> dict:
    """المتن لازم يطابق اللي بيتقال في الماستر (أمر main: مش مطابق ⇒ FAIL)."""
    had = (man.get("hadith") or {})
    card = _norm(had.get("card_text") or "")
    segs = ((man.get("voice") or {}).get("segments") or [])
    spoken = _norm(segs[-1]["text"]) if segs else ""
    same = bool(card) and (card == spoken or card in spoken or spoken in card)
    return {"match": same, "card_len": len(card), "spoken_len": len(spoken),
            "card_head": card[:40], "spoken_head": spoken[:40]}


def _norm(s: str) -> str:
    s = re.sub(r"[\u064B-\u0652\u0670\u06D6-\u06ED\u0640]", "", s)  # تشكيل + تطويل
    s = re.sub(r"[^\w\s]", "", s)
    return re.sub(r"\s+", " ", s).strip()


# ──────────────────────────────────────────────────────────── كارت النهاية
PLATFORM_TEXT = {
    "youtube": {"before": "اشترك", "after": "اشترك", "color": "#FD0000", "state": "static_before"},
    "tiktok": {"before": "متابعة", "after": "تمت المتابعة ✓", "color": "#000000", "state": "before"},
    "instagram": {"before": "متابعة", "after": "تمت المتابعة ✓", "color": "#000000", "state": "after"},
    "facebook": {"before": "متابعة", "after": "تمت المتابعة ✓", "color": "#000000", "state": "after"},
}


def _hex(c: str) -> tuple[int, int, int]:
    c = c.lstrip("#")
    return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))


def _icon(d: ImageDraw.ImageDraw, cx: int, cy: int, kind: str, color, size: int = 46) -> None:
    """أيقونات صف تيك توك — مشاركة ↗ · إعادة ↻ · حفظ 🔖 (٤٦px زي الجرس في قرار ٣٨٥)."""
    s = size / 46.0
    w = max(3, int(5 * s))
    if kind == "share":
        d.line([(cx - 13 * s, cy + 13 * s), (cx + 13 * s, cy - 13 * s)], fill=color, width=w)
        d.line([(cx - 2 * s, cy - 13 * s), (cx + 13 * s, cy - 13 * s)], fill=color, width=w)
        d.line([(cx + 13 * s, cy - 13 * s), (cx + 13 * s, cy + 2 * s)], fill=color, width=w)
    elif kind == "repost":
        d.arc((cx - 16 * s, cy - 16 * s, cx + 16 * s, cy + 16 * s), 205, 500, fill=color, width=w)
        d.polygon([(cx + 17 * s, cy - 4 * s), (cx + 17 * s, cy + 9 * s), (cx + 6 * s, cy + 3 * s)], fill=color)
    elif kind == "bookmark":
        d.line([(cx - 12 * s, cy - 16 * s), (cx + 12 * s, cy - 16 * s),
                (cx + 12 * s, cy + 16 * s), (cx, cy + 5 * s), (cx - 12 * s, cy + 16 * s),
                (cx - 12 * s, cy - 16 * s)], fill=color, width=w, joint="curve")


def endcard_image(platform: str, man: dict, ident, fonts: dict, state: str | None = None) -> tuple[Image.Image, dict]:
    """كارت النهاية — قالب esteglal: اسم القناة · خط ذهبي ٢٠px · السؤال · زر مشاركة · الوعد · زر المنصة.

    بدون لوجو (قرار ٢٢٠ · ٢٣٨ · ٣٤٠).
    """
    plat = PLATFORM_TEXT.get(platform)
    if not plat:
        raise VisualError(f"منصة مش معروفة: {platform}")
    per = ((man.get("endcard") or {}).get("per_platform") or {}).get(platform) or {}
    tpl = ident.endcard or {}
    canvas_w, canvas_h = ident.canvas
    img = Image.new("RGBA", (canvas_w, canvas_h), _hex(tpl.get("background") or "#272727") + (255,))
    d = ImageDraw.Draw(img)

    # ١) اسم القناة — أبيض (قرار ٣٨٥)
    name = "زاد في دقيقة"
    layer, ink = _text_layer(name, ImageFont.truetype(str(REPO / CAPTION_FONT_FILE), CARD_NAME_PX),
                             (255, 255, 255, 255), pad=6)
    name_w = ink[2] - ink[0]
    gold_band = tpl.get("gold_band") or [684, 703]
    name_y = gold_band[0] - (ink[3] - ink[1]) - 26
    img.alpha_composite(layer, ((canvas_w - name_w) // 2 - ink[0], name_y - ink[1]))

    # ٢) الخط الذهبي — جوّه gold_band بالكامل بهامش 2px ضد تسرب YUV 4:2:0 (قرار ٣٧٤)
    gb_top, gb_bot = int(gold_band[0]), int(gold_band[1])
    gb_h = max(1, gb_bot - gb_top + 1)
    inset = 2 if gb_h >= 12 else 0
    bar_y0 = gb_top + inset
    bar_y1 = min(gb_bot - inset, bar_y0 + CARD_GOLD_LINE_PX - 1)
    bar_h = max(1, bar_y1 - bar_y0 + 1)
    d.rounded_rectangle((((canvas_w - name_w) // 2), bar_y0, ((canvas_w + name_w) // 2), bar_y1),
                        radius=bar_h // 2, fill=_hex("#C9A227") + (255,))

    # ٣) سؤال الإغلاق — بين الخط الذهبي وزر المشاركة، بمقاس يتلاءم مع المساحة المتاحة
    question = (man.get("endcard") or {}).get("closing_question") or ""
    share_band = tpl.get("share_button_band") or [838, 945]
    q_top, q_bot = gold_band[1] + 10, share_band[0] - 10
    q_lines, q_font, q_pitch, q_px = [], None, 0, 0
    # السؤال المنطوق في الماستر بيتكتب بنصه الكامل: «المنطوق = المكتوب» أهم من شكل السطر الواحد،
    # فيسمح بسطرين بمقاس ٧٨→٦٨. السؤال المكتوب بس يفضل سطر واحد زي الأصل.
    spoken = bool((man.get("endcard") or {}).get("question_spoken"))
    max_lines = 2 if spoken else 1
    min_px = 48 if spoken else 40
    for px in range(CARD_QUESTION_PX, min_px - 1, -2):
        cand = ImageFont.truetype(str(REPO / CAPTION_FONT_FILE), px)
        lines = _wrap_measured(question, cand, 900) if question else []
        pitch = int(px * 1.18)
        if len(lines) <= max_lines and len(lines) * pitch <= (q_bot - q_top):
            q_lines, q_font, q_pitch, q_px = lines, cand, pitch, px
            break
    if question and q_font is None:
        raise VisualError(f"سؤال الإغلاق مش داخل {max_lines} سطر بين {q_top} و{q_bot} بأي مقاس من {CARD_QUESTION_PX} لـ{min_px}")
    q_h = len(q_lines) * q_pitch
    qy = q_top + ((q_bot - q_top) - q_h) // 2
    q_ink = None
    for ln in q_lines:
        layer, ink = _text_layer(ln, q_font, (255, 255, 255, 255), pad=6)
        img.alpha_composite(layer, ((canvas_w - (ink[2] - ink[0])) // 2 - ink[0], qy - ink[1]))
        box = (((canvas_w - (ink[2] - ink[0])) // 2), qy, ink[2] - ink[0], ink[3] - ink[1])
        q_ink = box if q_ink is None else (min(q_ink[0], box[0]), min(q_ink[1], box[1]),
                                          max(q_ink[0] + q_ink[2], box[0] + box[2]) - min(q_ink[0], box[0]),
                                          max(q_ink[1] + q_ink[3], box[1] + box[3]) - min(q_ink[1], box[1]))
        qy += q_pitch

    # ٤) زر المشاركة الذهبي
    btn_rect = tpl.get("button_rect") or [210, 1156, 660, 108]
    bx, by, bw, bh = btn_rect
    d.rounded_rectangle((bx, share_band[0], bx + bw, share_band[0] + 107), radius=CARD_RADIUS,
                        fill=_hex("#C9A227") + (255,))
    ui_font = ImageFont.truetype(str(REPO / CAPTION_FONT_FILE), CARD_BTN_TEXT_PX)
    layer, ink = _text_layer(SHARE_CTA, ui_font, _hex("#191510") + (255,), pad=6)
    img.alpha_composite(layer, (canvas_w // 2 - (ink[2] - ink[0]) // 2 - ink[0],
                                share_band[0] + 53 - (ink[3] - ink[1]) // 2 - ink[1]))

    # ٥) الوعد
    promise = (man.get("endcard") or {}).get("promise") or ""
    p_band = tpl.get("promise_band") or [1035, 1088]
    p_font = ImageFont.truetype(str(REPO / CAPTION_FONT_FILE), CARD_PROMISE_PX)
    layer, ink = _text_layer(promise, p_font, (255, 255, 255, 255), pad=6)
    img.alpha_composite(layer, (canvas_w // 2 - (ink[2] - ink[0]) // 2 - ink[0],
                                (p_band[0] + p_band[1]) // 2 - (ink[3] - ink[1]) // 2 - ink[1]))

    # ٦) زر المنصة — يوتيوب أحمر ثابت (قرار ٤٢٠)
    st = state or per.get("state_policy") or plat["state"]
    if st == "static_before":
        st = "before"
    label = per.get("after") if st == "after" and per.get("after") else (per.get("button") or plat["before"])
    color = _hex(per.get("color") or plat["color"]) if per.get("color") else _hex(plat["color"])
    if platform == "youtube":
        color = _hex("#FD0000")
    elif st == "after" and AFTER_COLOR.get(platform):
        color = _hex(AFTER_COLOR[platform])
    p_band2 = tpl.get("platform_button_band") or [1156, 1263]
    d.rounded_rectangle((bx, p_band2[0], bx + bw, p_band2[0] + 108), radius=CARD_RADIUS,
                        fill=color + (255,))
    # إطار أبيض حوالين زر تيك توك (قالب v31) — بند الإطار في qa/buttons.mjs بيقيس أول ٣px من الحافة
    if PLATFORM_BORDER.get(platform):
        d.rounded_rectangle((bx, p_band2[0], bx + bw, p_band2[0] + 108), radius=CARD_RADIUS,
                            outline=(255, 255, 255, 255), width=BUTTON_BORDER_PX)
    # العلامة ✓ مش في خط Cairo — بترسم متجه، مش حرف (كانت بتطلع مربع فاضي)
    has_check = "✓" in label
    label_txt = label.replace("✓", "").strip()
    layer, ink = _text_layer(label_txt, ui_font, (255, 255, 255, 255), pad=6)
    tw = ink[2] - ink[0]
    shift = -22 if has_check else 0
    img.alpha_composite(layer, (canvas_w // 2 - tw // 2 - ink[0] + shift,
                                p_band2[0] + 54 - (ink[3] - ink[1]) // 2 - ink[1]))
    if has_check:
        cx = canvas_w // 2 + tw // 2 + 26
        cy = p_band2[0] + 54
        d.line([(cx - 14, cy), (cx - 4, cy + 11)], fill=(255, 255, 255, 255), width=7)
        d.line([(cx - 4, cy + 11), (cx + 16, cy - 13)], fill=(255, 255, 255, 255), width=7)

    metrics = {"platform": platform, "state": st, "label": label,
               "name_ink_w": name_w, "gold_band": gold_band,
               "question_lines": q_lines, "question_px": q_px, "question_band": [q_top, q_bot],
               "question_ink": list(q_ink) if q_ink else None,
               "check_vector": bool("✓" in label), "label_text": label.replace("✓", "").strip(),
               "button_rect": [bx, p_band2[0], bw, 108],
               "share_rect": [bx, share_band[0], bw, 107], "logo": False,
               "platform_border_px": BUTTON_BORDER_PX if PLATFORM_BORDER.get(platform) else 0}

    # ٧) صف الحفظ/المشاركة — تيك توك بس (مانيفست: share_row · والفريم المعتمد v14)
    if per.get("share_row") or platform == "tiktok":
        icons_y = p_band2[0] + 108 + 62
        text_y = icons_y + 62
        icon_color = (232, 232, 232, 255)
        for cx, kind in ((canvas_w // 2 - 250, "share"), (canvas_w // 2, "repost"),
                         (canvas_w // 2 + 250, "bookmark")):
            _icon(d, cx, icons_y, kind, icon_color)
        row_font = ImageFont.truetype(str(REPO / CAPTION_FONT_FILE), 44)
        layer, ink = _text_layer(SAVE_CTA, row_font, icon_color, pad=6)
        img.alpha_composite(layer, (canvas_w // 2 - (ink[2] - ink[0]) // 2 - ink[0], text_y - ink[1]))
        metrics["save_share_row"] = {"icons_y": icons_y, "text_y": text_y, "text": SAVE_CTA}

    return img, metrics


# ───────────────────────────────────────────────────── التحقق على الفريم الناتج
def _non_bg_ratio(img: Image.Image, rect: tuple[int, int, int, int], bg=None, tol: int = 60) -> float:
    x, y, w, h = rect
    crop = img.convert("RGB").crop((x, y, x + w, y + h))
    px = crop.load()
    if bg is None:
        bg = px[0, 0]
    hit = 0
    for yy in range(0, crop.height, 2):
        for xx in range(0, crop.width, 2):
            r, g, b = px[xx, yy]
            if abs(r - bg[0]) + abs(g - bg[1]) + abs(b - bg[2]) > tol:
                hit += 1
    total = len(range(0, crop.height, 2)) * len(range(0, crop.width, 2))
    return hit / max(1, total)


def _logo_match(img: Image.Image, logo: Image.Image, rect: tuple[int, int, int, int],
                tol: int = 60) -> tuple[float, tuple[int, int, int, int]]:
    """مطابقة اللوجو نفسه في الفريم — مش «فيه حاجة مش خلفية».

    الخلفية في الفريمات الحقيقية صورة مش لون مسطح، فقياس «غير الخلفية» بيدّي إيجابيات كاذبة.
    هنا بنقارن بكسلات اللوجو غير الشفافة بالمنطقة اللي المفروض هو فيها.
    """
    x, y, w, h = rect
    region = img.convert("RGBA").crop((x, y, x + w, y + h))
    tpl = logo.convert("RGBA").resize((w, h), Image.LANCZOS)
    rp, tp, ap = region.load(), tpl.load(), tpl.split()[3].load()
    hit = total = 0
    for yy in range(h):
        for xx in range(w):
            if ap[xx, yy] < 200:
                continue
            total += 1
            r1, g1, b1, _ = rp[xx, yy]
            r2, g2, b2, _ = tp[xx, yy]
            if abs(r1 - r2) + abs(g1 - g2) + abs(b1 - b2) <= tol:
                hit += 1
    return (hit / total if total else 0.0), rect


def _text_iou(img: Image.Image, rect: tuple[int, int, int, int], text: str, font,
              dark_thr: int = 100) -> float:
    """تقاطع/اتحاد بين حبر النص في الفريم وحبر النص المتوقع — إثبات إن المحروق هو النص الصح."""
    x, y, w, h = rect
    crop = img.convert("RGB").crop((x, y, x + w, y + h))
    px = crop.load()
    actual = Image.new("L", (w, h), 0)
    ap = actual.load()
    for yy in range(h):
        for xx in range(w):
            r, g, b = px[xx, yy]
            if (r * 299 + g * 587 + b * 114) // 1000 < dark_thr:
                ap[xx, yy] = 255
    want = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(want)
    probe = ImageDraw.Draw(Image.new("L", (8, 8)))
    bb = probe.textbbox((0, 0), text, font=font, direction="rtl", language="ar")
    tw, th = bb[2] - bb[0], bb[3] - bb[1]
    d.text(((w - tw) // 2 - bb[0], (h - th) // 2 - bb[1]), text, font=font, fill=255,
           direction="rtl", language="ar")
    inter = union = 0
    wp, apx = want.load(), actual.load()
    for yy in range(h):
        for xx in range(w):
            a, b2 = wp[xx, yy] > 128, apx[xx, yy] > 128
            if a or b2:
                union += 1
                if a and b2:
                    inter += 1
    return (inter / union) if union else 0.0


def _ink_band(img: Image.Image, y0: int, y1: int, x0: int = 0, x1: int | None = None,
              thr: int = 200) -> tuple[int, int, int]:
    """أول وآخر صف فيه حبر فاتح + عدد البكسلات — لقياس الكابشن جوّه الباند."""
    x1 = x1 if x1 is not None else img.width
    px = img.convert("RGB").load()
    rows = []
    for y in range(y0, y1):
        n = sum(1 for x in range(x0, x1, 2) if min(px[x, y]) > thr)
        rows.append((y, n))
    lit = [y for y, n in rows if n > 4]
    total = sum(n for _, n in rows)
    return (lit[0] if lit else -1), (lit[-1] if lit else -1), total


def _press_clip(before: Image.Image, after: Image.Image, out: Path,
                delay: float = PRESS_DELAY, fade: float = PRESS_FADE,
                total: float = 4.0, fps: int = 30) -> Path:
    """كليب الكارت: قبل الضغط → تحوّل ٠٫٥ث → رمادي «تمت المتابعة ✓» لحد الآخر."""
    import subprocess
    import tempfile

    tmp = Path(tempfile.mkdtemp())
    b, a = tmp / "b.png", tmp / "a.png"
    before.convert("RGB").save(b)
    after.convert("RGB").save(a)
    vf = (f"[0:v]fps={fps},scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[b0];"
          f"[1:v]fps={fps},scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[a0];"
          f"[b0][a0]xfade=transition=fade:duration={fade}:offset={delay}[v]")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-loop", "1", "-t", str(total), "-i", str(b),
                    "-loop", "1", "-t", str(total), "-i", str(a),
                    "-filter_complex", vf, "-map", "[v]", "-t", str(total),
                    "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-threads", "1",
                    "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
                    "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(out)], check=True)
    return out


def verify_frame(img: Image.Image, kind: str, expect: dict | None = None) -> list[dict]:
    """قياسات على الفريم الناتج — «مرسوم» مش «الدالة اتنفذت».

    kind: content (كابشن + لوجو) · hadith (كارت الحديث) · endcard (كارت النهاية بدون لوجو)
    """
    expect = expect or {}
    out: list[dict] = []

    def add(ok: bool, name: str, detail: str, numbers: dict | None = None):
        out.append({"ok": ok, "check": name, "detail": detail, "numbers": numbers or {}})

    if kind in ("content", "hadith"):
        ratio, rect = 0.0, LOGO_RECT
        if expect.get("logo") is not None:
            ratio, rect = _logo_match(img, expect["logo"][0], expect["logo"][1])
        add(ratio >= 0.85, "اللوجو مرسوم في الفريم (قرار ٢٨٣)",
            f"مطابقة قالب اللوجو في x{rect[0]}–{rect[0]+rect[2]} · y{rect[1]}–{rect[1]+rect[3]} · "
            f"{ratio*100:.1f}% من بكسلات اللوجو مطابقة", {"logo_ratio": round(ratio, 4)})

    if kind == "content":
        band = expect.get("band") or (1344, 1474)
        top, bot, total = _ink_band(img, band[0] - 40, band[1] + 40)
        inside = top >= band[0] and bot <= band[1] and total > 0
        add(inside, "حبر الكابشن جوّه الباند (قرار ٤٨٨)",
            f"حبر {top}–{bot} · الباند {band[0]}–{band[1]} · بكسلات {total}",
            {"ink_top": top, "ink_bottom": bot, "band": list(band)})

    if kind == "hadith":
        rect = expect.get("card_rect") or [HADITH_GEOM["x0"], HADITH_GEOM["top"],
                                           HADITH_GEOM["x1"] - HADITH_GEOM["x0"],
                                           HADITH_GEOM["bottom"] - HADITH_GEOM["top"]]
        ratio = _non_bg_ratio(img, tuple(rect), bg=(0, 0, 0), tol=40)
        add(ratio >= 0.60, "كارت الحديث ظاهر في الفريم",
            f"المستطيل {rect} · نسبة البكسلات غير السوداء {ratio*100:.1f}%", {"card_ratio": round(ratio, 4)})
        top, bot, total = _ink_band(img, rect[1], rect[1] + rect[3], rect[0], rect[0] + rect[2], thr=150)
        add(total > 500, "متن الحديث مرسوم جوّه الكارت",
            f"أول صف حبر {top} · آخر صف {bot} · بكسلات {total}", {"ink_total": total})
        m = hadith_text_matches_audio(expect["man"]) if expect.get("man") else {"match": False}
        add(bool(m.get("match")), "متن الكارت مطابق للمنطوق في الماستر",
            f"المتن {m.get('card_len')} حرف · المنطوق {m.get('spoken_len')} حرف", m)

    if kind == "endcard":
        absent = expect.get("logo_absent_rect") or [460, 59, 160, 150]
        ratio = _non_bg_ratio(img, tuple(absent), bg=_hex("#272727"), tol=40)
        add(ratio <= 0.02, "كارت النهاية بدون لوجو (قرار ٢٢٠ · ٢٣٨ · ٣٤٠)",
            f"منطقة الغياب {absent} · نسبة الحبر {ratio*100:.2f}%", {"logo_ratio": round(ratio, 4)})
        if expect.get("button_rect"):
            bx, by, bw, bh = expect["button_rect"]
            crop = img.convert("RGB").crop((bx + 10, by + 10, bx + bw - 10, by + bh - 10))
            cols = crop.getcolors(maxcolors=1 << 20) or []
            cols.sort(reverse=True)
            got = cols[0][1] if cols else (0, 0, 0)
            want = tuple(expect.get("button_color") or (0, 0, 0))
            close = sum(abs(a - b) for a, b in zip(got, want)) <= 24
            add(close, "زر المنصة بلون القرار",
                f"اللون المقيس {got} · المتوقع {want}", {"color": list(got)})
        top, bot, total = _ink_band(img, expect.get("question_band", [703, 838])[0],
                                    expect.get("question_band", [703, 838])[1], thr=180)
        add(total > 200, "سؤال الإغلاق مرسوم على الكارت",
            f"حبر {top}–{bot} · بكسلات {total}", {"ink_total": total})
        # السؤال المنطوق مسموح سطرين (باجفيكس تحت قرار ٥١٨) — غير كده سطر واحد
        _qmax = int(expect.get("question_max_lines") or 1)
        add(1 <= len(expect.get("question_lines") or [1]) <= _qmax,
            "سؤال الإغلاق في حدود السطور المسموحة",
            f"عدد السطور {len(expect.get('question_lines') or [1])} (الحد {_qmax})",
            {"lines": len(expect.get("question_lines") or [1]), "max": _qmax})
        q_ink, sh = expect.get("question_ink"), expect.get("share_rect")
        if q_ink and sh:
            ox = max(0, min(q_ink[0] + q_ink[2], sh[0] + sh[2]) - max(q_ink[0], sh[0]))
            oy = max(0, min(q_ink[1] + q_ink[3], sh[1] + sh[3]) - max(q_ink[1], sh[1]))
            add(ox == 0 or oy == 0, "صفر تداخل بين سؤال الإغلاق والزر الذهبي",
                f"سؤال {q_ink} · زر {sh} · التداخل {ox}×{oy}px", {"overlap": [ox, oy]})
        # نص زر المشاركة المحروق = النص المعتمد بالحرف (مش «الدالة اتنفذت»)
        if sh and expect.get("share_cta"):
            font = ImageFont.truetype(str(REPO / CAPTION_FONT_FILE), CARD_BTN_TEXT_PX)
            iou = _text_iou(img, tuple(sh), expect["share_cta"], font)
            add(iou >= 0.80, f"نص زر المشاركة = «{expect['share_cta']}» بالحرف",
                f"تقاطع/اتحاد {iou*100:.1f}% (الحد ٨٠٪)", {"share_iou": round(iou, 4)})
    return out


# ──────────────────────────────────────────────────────── إخراج المرحلة كاملة
def parse_srt(path: Path) -> list[dict]:
    """كابشنات الخطة (build/captions.srt) — مصدر التوقيت الوحيد، مش حساب تاني هنا."""
    cues, cur = [], {}
    for raw in Path(path).read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line:
            if cur.get("text"):
                cues.append(cur)
            cur = {}
            continue
        m = re.match(r"(\d+):(\d+):(\d+),(\d+)\s*-->\s*(\d+):(\d+):(\d+),(\d+)", line)
        if m:
            g = list(map(int, m.groups()))
            cur["start"] = g[0] * 3600 + g[1] * 60 + g[2] + g[3] / 1000
            cur["end"] = g[4] * 3600 + g[5] * 60 + g[6] + g[7] / 1000
        elif not line.isdigit():
            cur["text"] = (cur.get("text", "") + " " + line).strip()
    if cur.get("text"):
        cues.append(cur)
    return cues


def _master_frame(master: Path, t: float, out: Path) -> Path:
    import subprocess
    out.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{t:.3f}", "-i", str(master),
                    "-frames:v", "1", str(out)], check=True)
    return out


def render_all(repo: Path = REPO, man: dict | None = None, out_dir: Path | None = None,
               master: Path | None = None) -> dict:
    """بيرندر كل عناصر طبقة الصورة وبيتحقق منها على الفريم الناتج. بيرجّع تقرير أرقام."""
    from studio import identity as identity_mod

    repo = Path(repo)
    man = man or json.loads((repo / "episodes/ajr-sana/manifest.json").read_text(encoding="utf-8"))
    ident = identity_mod.load_identity(repo, (man.get("identity") or {}).get("endcard_template", "esteglal"),
                                       band_override=(man.get("identity") or {}).get("caption_band"))
    fonts = load_fonts(repo, ident)
    logo_img, logo = verify_logo(repo, ident=ident)
    out = Path(out_dir) if out_dir else repo / "episodes/ajr-sana/build"
    out.mkdir(parents=True, exist_ok=True)
    master = Path(master) if master else repo / "episodes/ajr-sana/master/master.mp4"

    report = {"logo": logo.as_dict(), "identity": ident.as_dict(), "items": [], "checks": []}

    def item(name: str, path: Path, checks: list[dict], extra: dict | None = None):
        report["items"].append({"name": name, "path": str(path),
                                "pass": all(c["ok"] for c in checks), **(extra or {})})
        report["checks"].extend({"item": name, **c} for c in checks)

    # ١) كابشنات — كل سطر لوحده، وأسوأ سطر بيتحقق على فريم حقيقي من الماستر
    cues = parse_srt(out / "captions.srt")
    if not cues:
        raise VisualError(f"مفيش كابشنات في {out / 'captions.srt'} — شغّل plan الأول")
    # قرار ٣٣٩ + أمر اسلام ٢٦ ديسمبر ٢٠٢٦ ٨:١٣ م: الكابشن مخفي جوه نافذة كارت الحديث
    card_win = (man.get("hadith") or {}).get("card_window")
    if card_win:
        win0, win1 = float(card_win[0]), float(card_win[1])
        report["card_window"] = [win0, win1]
        _in = lambda c: win0 - 1e-6 <= c["start"] < win1 - 1e-6
        report["cues_hidden_by_card"] = [{"start": c["start"], "end": c["end"], "text": c["text"]}
                                         for c in cues if _in(c)]
        cues = [c for c in cues if not _in(c)]
        if not cues:
            raise VisualError("كل الكابشنات جوه نافذة الكارت — مفيش سطر يترندر")
    cap_dir = out / "frames"
    cap_dir.mkdir(parents=True, exist_ok=True)
    worst = None
    for i, cue in enumerate(cues, 1):
        layer, m = caption_layer(cue["text"], ident, fonts["caption"])
        layer.save(cap_dir / f"cap-{i:03d}.png")
        if worst is None or m.width > worst[1].width:
            worst = (i, m, cue)

    idx, wm, wcue = worst
    if master.exists():
        base = Image.open(_master_frame(master, (wcue["start"] + wcue["end"]) / 2,
                                        out / "frames/_base.png")).convert("RGBA")
        base.alpha_composite(logo_img, (logo.drawn_rect[0], logo.drawn_rect[1]))
        layer, _ = caption_layer(wcue["text"], ident, fonts["caption"])
        _, ink = _text_layer(wcue["text"], fonts["caption"], (255, 255, 255, 255), stroke=STROKE_PX)
        base.alpha_composite(layer, (wm.x, wm.ink_top - ink[1]))
        full = cap_dir / "caption-worst-full.png"
        base.convert("RGB").save(full)
        checks = verify_frame(base, "content", {"band": ident.caption_band, "man": man,
                                                "logo": (logo_img, logo.drawn_rect)})
        item("كابشن أسوأ سطر + لوجو على فريم الماستر", full, checks,
             {"caption": wm.as_dict(), "cue": wcue})

    # ٢) كارت الحديث — كارت واحد، أو كارتين متزامنين مع الصوت (hadith.cards)
    font_src_obj = ImageFont.truetype(str(repo / HADITH_FONT_FILE), HADITH_GEOM["src_px"])
    cards = (man.get("hadith") or {}).get("cards") or None
    (out / "card").mkdir(parents=True, exist_ok=True)
    card_metrics = []
    if cards:
        # تقسيم المتن على أكتر من كارت (سابقة أمر «اصرف»: «أو تقسيمه على كارتين متزامنين مع الصوت»)
        # المصدر بيتكتب على الكارت الأخير بس — عشان ما يتكررش على الشاشة
        for i, entry in enumerate(cards, 1):
            txt = entry.get("text") if isinstance(entry, dict) else str(entry)
            src_line = (man.get("hadith") or {}).get("on_screen_source") if i == len(cards) else ""
            card, cm = hadith_card(man, ident, fonts["hadith"], font_src_obj, text=txt, src_override=src_line or "")
            cm["font_px"] = HADITH_GEOM["font_px"]
            cm["index"] = i
            cm["text"] = txt
            cm["widest_line"] = max(
                (ImageDraw.Draw(Image.new("L", (8, 8))).textbbox((0, 0), ln, font=fonts["hadith"],
                                                                  direction="rtl", language="ar")[2]
                 for ln in cm["lines"]), default=0)
            card.save(out / "card" / f"hadith-{i}.png")
            card_metrics.append(cm)
            if master.exists():
                base = Image.open(_master_frame(master, 73.8, out / "frames/_base_card.png")).convert("RGBA")
                base.alpha_composite(logo_img, (logo.drawn_rect[0], logo.drawn_rect[1]))
                base.alpha_composite(card, (cm["rect"][0], cm["rect"][1]))
                cfull = out / "card" / f"hadith-{i}-on-master.png"
                base.convert("RGB").save(cfull)
                item(f"كارت الحديث {i} من {len(cards)} على فريم الماستر", cfull,
                     verify_frame(base, "hadith", {"card_rect": cm["rect"], "man": man,
                                                    "logo": (logo_img, logo.drawn_rect)}), cm)
        cmetrics = card_metrics
    else:
        card, cmetrics = hadith_card(man, ident, fonts["hadith"], font_src_obj)
        cmetrics["font_px"] = HADITH_GEOM["font_px"]
        cmetrics["widest_line"] = max(
            (ImageDraw.Draw(Image.new("L", (8, 8))).textbbox((0, 0), ln, font=fonts["hadith"],
                                                              direction="rtl", language="ar")[2]
             for ln in cmetrics["lines"]), default=0)
        card.save(out / "card" / "hadith.png")
        if master.exists():
            base = Image.open(_master_frame(master, 73.8, out / "frames/_base_card.png")).convert("RGBA")
            base.alpha_composite(logo_img, (logo.drawn_rect[0], logo.drawn_rect[1]))
            base.alpha_composite(card, (cmetrics["rect"][0], cmetrics["rect"][1]))
            cfull = out / "card" / "hadith-on-master.png"
            base.convert("RGB").save(cfull)
            item("كارت الحديث على فريم الماستر", cfull,
                 verify_frame(base, "hadith", {"card_rect": cmetrics["rect"], "man": man,
                                                "logo": (logo_img, logo.drawn_rect)}), cmetrics)

    # ٣) كروت النهاية — منصة منصة (إنستجرام: قبل/بعد)
    ec_dir = out / "endcard"
    ec_dir.mkdir(parents=True, exist_ok=True)
    tpl = ident.endcard or {}
    for plat in (man.get("platforms") or ["tiktok", "youtube", "instagram"]):
        states = ["before", "after"] if plat in ("instagram", "facebook") else [None]
        for st in states:
            img, em = endcard_image(plat, man, ident, fonts, state=st)
            suffix = f"-{st}" if st else ""
            p = ec_dir / f"{plat}{suffix}.png"
            img.convert("RGB").save(p)
            checks = verify_frame(img, "endcard", {
                "logo_absent_rect": tpl.get("logo_absent_rect"),
                "button_rect": em["button_rect"],
                "button_color": _hex("#FD0000") if plat == "youtube" else _hex(PLATFORM_TEXT[plat]["color"]),
                "question_band": [tpl.get("gold_band", [684, 703])[1],
                                  tpl.get("share_button_band", [838, 945])[0]],
                "question_lines": em.get("question_lines"),
                "question_ink": em.get("question_ink"),
                "share_rect": em.get("share_rect"),
                "share_cta": SHARE_CTA,
                "question_max_lines": 2 if (man.get("endcard") or {}).get("question_spoken") else 1,
                "question_max_lines": 2 if (man.get("endcard") or {}).get("question_spoken") else 1,
            })
            item(f"كارت نهاية {plat}{suffix}", p, checks, em)

    # كليب تيك توك: قبل الضغط → تحوّل → رمادي «تمت المتابعة ✓»
    before, bm = endcard_image("tiktok", man, ident, fonts, state="before")
    after, am = endcard_image("tiktok", man, ident, fonts, state="after")
    before.convert("RGB").save(ec_dir / "tiktok-before.png")
    after.convert("RGB").save(ec_dir / "tiktok-after.png")
    clip = _press_clip(before, after, ec_dir / "tiktok-press.mp4")
    tpl2 = ident.endcard or {}
    for label, im, em, col, name in (
            ("قبل الضغط", before, bm, "#000000", "tiktok-before.png"),
            ("بعد الضغط", after, am, AFTER_COLOR.get("tiktok", "#5A5959"), "tiktok-after.png")):
        checks = verify_frame(im, "endcard", {
            "logo_absent_rect": tpl2.get("logo_absent_rect"),
            "button_rect": em["button_rect"],
            "button_color": _hex(col),
            "question_band": [tpl2.get("gold_band", [684, 703])[1],
                              tpl2.get("share_button_band", [838, 945])[0]],
            "question_lines": em.get("question_lines"),
            "question_ink": em.get("question_ink"),
            "share_rect": em.get("share_rect"),
            "share_cta": SHARE_CTA,
            "question_max_lines": 2 if (man.get("endcard") or {}).get("question_spoken") else 1,
        })
        item(f"كارت تيك توك — {label}", ec_dir / name, checks, em)
    report["press_clip"] = {"path": str(clip), "delay": PRESS_DELAY, "fade": PRESS_FADE,
                            "after_color": AFTER_COLOR.get("tiktok"), "border_px": BUTTON_BORDER_PX}

    (out / "visual-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=1),
                                            encoding="utf-8")
    return report
