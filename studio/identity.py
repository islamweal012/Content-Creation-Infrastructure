#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""أرقام الهوية — من الملفات، مش من الكود (قرار ٤٦٧ · ٤٨٧ بند ٤).

مصدرين بس، وكل رقم فيهم بيتقرا وقت التشغيل:
  · `Library/templates/visual-identity-v2.md` — الأرقام الأربعة + الخط + الذهبيات
  · `Library/endcard.json`                   — هندسة كارت النهاية لكل قالب

مفيش رقم هوية مكتوب في الباني. لو رقم مش اتقرا، الباني **يقف** ويقول الملف والبند،
ومش يرجع لقيمة افتراضية — القيمة الافتراضية هي اللي بتبني هوية قديمة في صمت
(نفس سبب قرار ٤٨٧ بند ٤: `build_name.py` كان بيقرا أرقام مدفونة).
"""
from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from pathlib import Path

AR_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")


class IdentityError(RuntimeError):
    """رقم هوية مش مقروء من مصدره — البناء بيقف."""


def _lat(s: str) -> str:
    return s.translate(AR_DIGITS)


def _nums(s: str) -> list[int]:
    return [int(n) for n in re.findall(r"\d+", _lat(s))]


def _row(md: str, label: str) -> str:
    """بند في جدول ماركداون بالعنوان العربي — بيرجع خلية القيمة."""
    for line in md.splitlines():
        if not line.startswith("|"):
            continue
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if cells and cells[0] == label:
            return cells[1] if len(cells) > 1 else ""
    raise IdentityError(f"مفيش بند «{label}» في ملف الهوية — الرقم ده مش مقروء، والبناء واقف")


@dataclass(frozen=True)
class Identity:
    """كل رقم بيحتاجه الباني، ومصدره."""

    canvas: tuple[int, int]
    fps: int
    logo_px: int
    logo_y: int
    caption_max_w: int
    caption_band: tuple[int, int]
    caption_font: str
    caption_font_px: int
    gold_identity: str
    gold_word: str
    safe_bottom: int | None
    source_visual: str
    source_endcard: str
    endcard_template: str
    endcard: dict = field(default_factory=dict)
    band_note: str = ""

    def as_dict(self) -> dict:
        return {
            "canvas": list(self.canvas),
            "fps": self.fps,
            "logo_px": self.logo_px,
            "logo_y": self.logo_y,
            "caption_max_w": self.caption_max_w,
            "caption_band": list(self.caption_band),
            "caption_font": f"{self.caption_font} {self.caption_font_px}",
            "gold_identity": self.gold_identity,
            "gold_word": self.gold_word,
            "safe_bottom": self.safe_bottom,
            "sources": {"visual": self.source_visual, "endcard": self.source_endcard},
            "endcard_template": self.endcard_template,
            "band_note": self.band_note,
        }


def load_identity(repo: Path, template: str, band_override: dict | None = None) -> Identity:
    """بيقرا الهوية من الملفات. `band_override` = باند معتمد بقرار أحدث من الملف."""
    repo = Path(repo)
    vpath = repo / "Library" / "templates" / "visual-identity-v2.md"
    epath = repo / "Library" / "endcard.json"
    for p in (vpath, epath):
        if not p.exists():
            raise IdentityError(f"ملف مصدر الهوية مش موجود: {p}")

    md = vpath.read_text(encoding="utf-8")

    # ١) اللوجو — الحجم والموضع
    logo_nums = _nums(_row(md, "اللوجو"))
    if len(logo_nums) < 2:
        raise IdentityError("بند اللوجو في ملف الهوية مفيهوش رقمين (الحجم وy)")
    logo_px, logo_y = logo_nums[0], logo_nums[1]

    # ٢) أقصى عرض سطر كابشن
    w_nums = _nums(_row(md, "أقصى عرض سطر كابشن"))
    if not w_nums:
        raise IdentityError("بند «أقصى عرض سطر كابشن» مفيهوش رقم")
    caption_max_w = w_nums[0]

    # ٣) باند الكابشن (+ بديل بقرار أحدث)
    band_nums = _nums(_row(md, "باند الكابشن"))
    if len(band_nums) < 2:
        raise IdentityError("بند «باند الكابشن» مفيهوش حدين (فوق/تحت)")
    band = (band_nums[0], band_nums[1])
    band_note = ""
    if band_override:
        top, bottom = int(band_override["top"]), int(band_override["bottom"])
        dec = band_override.get("decision")
        if not dec:
            raise IdentityError("باند بديل من غير رقم قرار — ممنوع رقم بلا قرار")
        if (top, bottom) != band:
            band_note = (f"ملف الهوية بيقول {band[0]}–{band[1]} · "
                         f"الباند المستخدم {top}–{bottom} (قرار {dec}) — تعارض مسجّل، مش متصلّح في الفرع ده")
        band = (top, bottom)

    # ٤) الخط — Cairo Black 78 مش Bold (قرار ٣٢١ · ٣٢٧)
    m = re.search(r"Cairo Black (\d+)", _lat(md))
    if not m:
        raise IdentityError("مش لاقي مقاس خط الكابشن «Cairo Black NN» في ملف الهوية")
    caption_font_px = int(m.group(1))

    # ٥) الذهبيات — لونين، كل واحد من بنده (قرار ٣١٨)
    gold_identity = re.search(r"#[0-9A-Fa-f]{6}", _row(md, "ذهبي الهوية (اللوجو والإطار والعناصر)"))
    gold_word = re.search(r"#[0-9A-Fa-f]{6}", _row(md, "ذهبي الكلمة المميزة جوه الكابشن"))
    if not gold_identity or not gold_word:
        raise IdentityError("الذهبيين مش مقروءين من بنودهم في ملف الهوية (قرار ٣١٨)")

    # ٦) الكادر
    cm = re.search(r"(\d+)\s*[×x]\s*(\d+)", md)
    if not cm:
        raise IdentityError("مفيش مقاس كادر في ملف الهوية")
    canvas = (int(cm.group(1)), int(cm.group(2)))

    # ٧) آخر بيكسل للكابشن = حد الباند السفلي (قرار ٤٨٨). الرقم ١٦٣٢ اللي في الملف
    # والمكتوب في رسالة البوابة قديم — الحد الحقيقي ١٤٧٤ (أمر main ٢٥ ديسمبر).
    sb = re.search(r"آخر بيكسل[^\d]{0,20}(\d{4})", _lat(md))
    stale = int(sb.group(1)) if sb else None
    safe_bottom = band[1]
    if stale and stale != band[1]:
        band_note = (band_note + " · " if band_note else "") + \
            f"الملف ورسالة البوابة بيقولوا آخر بيكسل ≤ {stale} — الحد الحقيقي {band[1]} (قرار ٤٨٨)"

    # ٨) كارت النهاية — من endcard.json لكل قالب فرعه (قرار ٣٧٧)
    ec = json.loads(epath.read_text(encoding="utf-8"))
    templates = ec.get("templates") or {}
    if template not in templates:
        raise IdentityError(f"القالب «{template}» مش في Library/endcard.json — "
                            f"المتاح: {', '.join(templates)}")
    card = dict(templates[template])
    missing = [k for k in ("gold_band", "share_button_band", "promise_band",
                           "platform_button_band", "button_rect") if k not in card]
    if missing:
        # القالب الناقص = FAIL في الإعداد نفسه، مش في الفيديو
        raise IdentityError(f"القالب «{template}» ناقص بنداته الخمسة: {', '.join(missing)}")
    card["card_from_end"] = ec.get("card_from_end")
    card["canvas"] = ec.get("canvas")
    card["template"] = template

    return Identity(
        canvas=canvas,
        fps=30,
        logo_px=logo_px,
        logo_y=logo_y,
        caption_max_w=caption_max_w,
        caption_band=band,
        caption_font="Cairo Black",
        caption_font_px=caption_font_px,
        gold_identity=gold_identity.group(0).upper(),
        gold_word=gold_word.group(0).upper(),
        safe_bottom=safe_bottom,
        source_visual=str(vpath.relative_to(repo)),
        source_endcard=str(epath.relative_to(repo)),
        endcard_template=template,
        endcard=card,
        band_note=band_note,
    )
