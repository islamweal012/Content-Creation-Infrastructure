#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""مانيفست الحلقة — التحقق قبل أي بناء (قرار ٤٣٣: مفيش حلقة من غير مانيفست).

المانيفست هو مصدر الحلقة الوحيد: التايم لاين · اللقطات · الأصوات · المؤثرات · الكارت.
والحقول اللي البوابة بتقراها من ملفات المخرجات (`layers.json` · `closing_question` ·
`sfx` · `ai_disclosure`) كلها بتتولد من هنا — مش من إعدادات متفرقة.
"""
from __future__ import annotations

import csv
import json
import re
from dataclasses import dataclass
from pathlib import Path

SCHEMA = "zad.episode/1"
MODES = {"calm-luxury", "sermon-cinema"}
PLATFORMS = {"tiktok", "youtube", "instagram", "facebook"}
PROMISE_DEFAULT = "ليصلك زاد جديد كل يوم"          # قرار ٢٤١ — النص الحرفي
HADITH_SOURCES = ("البخاري", "مسلم", "الترمذي", "ابن ماجه", "أحمد")   # قرار ٢٧١


@dataclass
class Check:
    ok: bool
    name: str
    detail: str = ""
    decision: str = ""
    warn: bool = False

    def line(self) -> str:
        tag = "PASS" if self.ok and not self.warn else ("WARN" if self.ok else "FAIL")
        d = f"  [{self.decision}]" if self.decision else ""
        return f"{tag}  {self.name}{(' — ' + self.detail) if self.detail else ''}{d}"


class Validator:
    def __init__(self, repo: Path):
        self.repo = Path(repo)
        self.checks: list[Check] = []

    def add(self, ok: bool, name: str, detail: str = "", decision: str = "", warn: bool = False):
        self.checks.append(Check(ok, name, detail, decision, warn))

    @property
    def failed(self) -> list[Check]:
        return [c for c in self.checks if not c.ok]


def _sfx_index(repo: Path) -> dict[str, str]:
    """كل مؤثر معروف ووضعه: allowed / contextual / blocked (قرار ٢٨٤)."""
    out: dict[str, str] = {}
    for kind in ("allowed", "contextual", "blocked"):
        p = repo / "qa" / f"sfx-{kind}.csv"
        if not p.exists():
            continue
        with p.open(encoding="utf-8-sig") as fh:
            for row in csv.DictReader(fh):
                out.setdefault((row.get("id") or "").strip(), kind)
    return out


def _assets(repo: Path) -> dict[str, dict]:
    p = repo / "Library" / "assets.index.json"
    if not p.exists():
        return {}
    d = json.loads(p.read_text(encoding="utf-8"))
    idx: dict[str, dict] = {}
    for it in d.get("assets", []):
        for name in [it.get("registry_row"), it.get("drive_path"), *(it.get("aliases") or [])]:
            if not name:
                continue
            key = str(name).split("/")[-1]
            idx.setdefault(key, it)
            idx.setdefault(key.rsplit(".", 1)[0], it)
    return idx


def load(path: Path) -> dict:
    return json.loads(Path(path).read_text(encoding="utf-8"))


def validate(man: dict, ident, repo: Path) -> Validator:
    """كل بند هنا وراه قرار — والرسالة بتقول القرار عشان المراجع يفتحه."""
    repo = Path(repo)
    v = Validator(repo)

    # ── الشكل العام
    v.add(man.get("schema") == SCHEMA, "schema", str(man.get("schema")), "قرار ٤٣٣")
    for key in ("id", "title", "mode", "platforms", "identity", "voice", "beats",
                "shots", "sfx", "captions", "endcard", "ai_disclosure"):
        v.add(key in man, f"حقل مطلوب: {key}", "" if key in man else "ناقص", "قرار ٤٣٣")

    # ── الوضع (قرار ٤٥٩)
    mode = man.get("mode")
    v.add(mode in MODES, "وضع القالب", str(mode), "قرار ٤٥٩")

    # ── المنصات
    plats = man.get("platforms") or []
    bad = [p for p in plats if p not in PLATFORMS]
    v.add(bool(plats) and not bad, "المنصات", ",".join(plats) + (f" — غير معروف: {bad}" if bad else ""))

    # ── الكادر من الهوية
    canvas = tuple((man.get("identity") or {}).get("canvas") or ())
    v.add(canvas == ident.canvas, "الكادر مطابق للهوية",
          f"{canvas} مقابل {ident.canvas}", "قرار ٣٢١")

    # ── الكارت: المدة والوعد والسؤال
    ec = man.get("endcard") or {}
    target = float(ident.endcard.get("card_from_end") or 0) or 4.0
    dur = float(ec.get("duration") or 0)
    v.add(abs(dur - target) <= 0.2, "مدة الكارت ٤±٠٫٢", f"{dur} (الهدف {target})", "GAP-01 · قرار ٤٧٠")
    v.add(ec.get("promise") == PROMISE_DEFAULT, "سطر الوعد حرفي",
          f"«{ec.get('promise')}»", "قرار ٢٤١")
    q = (ec.get("closing_question") or "").strip()
    v.add(bool(q) and len(q) <= 60, "سؤال القفلة ≤ ٦٠ حرف",
          f"{len(q)} حرف" if q else "فاضي", "قرار ٢٥٣")

    # ── الحديث: مصدر واحد، بدون رقم، من القائمة المسموحة (قرار ٢٧١ · ١٠ · ٥٦)
    had = man.get("hadith") or {}
    if had:
        src = (had.get("on_screen_source") or "").strip()
        m = re.fullmatch(r"رواه\s+([^.\s]+)\.", src)
        v.add(bool(m) and m.group(1) in HADITH_SOURCES, "مصدر الحديث على الشاشة",
              f"«{src}»", "قرار ٢٧١ · ٥٦")
        joined = f"{src} {had.get('card_text', '')}"
        v.add(not re.search(r"[0-9٠-٩]", joined), "مفيش رقم حديث على الشاشة", "", "قرار ١٠ · ٢٧١")
        v.add(bool(had.get("card_text")), "نص الحديث موجود على الكارت", "", "قرار ٤٥")
        v.add(bool(had.get("grading")), "درجة الحديث مسجّلة", str(had.get("grading", "")), "قرار ٢٧١")

    # ── ممنوع قرآن (خط أحمر ١)
    beats = man.get("beats") or []
    v.add(all(b.get("kind") != "quran" for b in beats), "مفيش آيات قرآنية في الحلقة", "", "المحتوى ١٧")

    # ── الهوك واحد (قرار ٢٨٨) — مدته بتتقاس في timeline
    hook = [b for b in beats if b.get("role") == "hook"]
    v.add(len(hook) == 1, "هوك واحد بس", f"{len(hook)}", "قرار ٢٨٨")

    # ── اللقطات: في الفهرس ومسموحة، ومفيش تكرار (قرار ١٤٣ · ERR-P-20 · ١٥٠)
    shots = man.get("shots") or []
    v.add(len(shots) >= 6, "عدد اللقطات كافي لمدة الحلقة", f"{len(shots)}", "قرار ١٤٣")
    idx = _assets(repo)
    seen: set[str] = set()
    for s in shots:
        key = (s.get("clip") or "").split("/")[-1]
        hit = idx.get(key) or idx.get(key.rsplit(".", 1)[0] if key else "")
        if hit is None:
            v.add(False, f"لقطة في الفهرس: {key[:28]}", "مش في Library/assets.index.json", "ERR-P-20")
        else:
            v.add(hit.get("status") == "ALLOW", f"لقطة مسموحة: {key[:28]}", str(hit.get("status")), "ERR-P-20")
        base = key.rsplit(".", 1)[0]
        v.add(base not in seen, f"مفيش لقطة مكررة: {key[:28]}", "", "قرار ١٥٠")
        seen.add(base)
        d = float(s.get("dur") or 0)
        v.add(0 < d <= 3.0, f"مدة اللقطة ≤ ٣ ث: {key[:24]}", f"{d}", "قرار ١٤٣")

    # ── المؤثرات (قرار ٢٨٤ · ٤٤٢)
    sfx = man.get("sfx") or []
    table = _sfx_index(repo)
    drums = 0
    per_anchor: dict[str, list[str]] = {}
    for e in sfx:
        i = (e.get("id") or "").strip()
        kind = table.get(i, "غير موجود")
        v.add(kind in ("allowed", "contextual"), f"مؤثر مسموح: {i}", kind, "قرار ٢٨٤")
        v.add(bool(e.get("sync_at")), f"مؤثر ليه sync_at: {i}", "", "قرار ٢٨٤")
        v.add("under_voiceover_db" in e, f"مؤثر ليه under_voiceover_db: {i}", "", "قرار ٢٨٤")
        drums += 1 if i == "cinematic-drum-big" else 0
        per_anchor.setdefault(str(e.get("anchor")), []).append(i)
    v.add(drums <= 1, "الدرام مرة واحدة بالكتير", str(drums), "قرار ٢٨٤")
    for a, ids in per_anchor.items():
        v.add(len(ids) <= 1, f"مؤثر واحد على النقلة: {a}", ", ".join(ids), "قرار ٢٨٤")

    # ── الكابشن (قرار ٣٢٧ · ٤١٨)
    cap = man.get("captions") or {}
    v.add(cap.get("renderer") in ("pil", "ass"), "مسار الكابشن معلن", str(cap.get("renderer")), "قرار ٤١٨")
    v.add(1 <= int(cap.get("max_words_per_line") or 0) <= 4, "٢–٤ كلمات في السطر",
          str(cap.get("max_words_per_line")), "قرار ٣٢٧")

    # ── الصوت (قرار ٤٦٨ · ٤٧٦)
    vo = man.get("voice") or {}
    v.add(vo.get("source") in ("archive-master", "tts"), "مصدر الصوت معلن",
          str(vo.get("source")), "قرار ٤٧٢")
    v.add(bool(vo.get("provider")) and bool(vo.get("voice")), "الراوي والصوت معلنين",
          f"{vo.get('provider')} · {vo.get('voice')}", "قرار ٤٦٨")
    v.add(float(vo.get("rate_chars_per_sec") or 0) > 0, "معدل النطق للتقدير موجود",
          str(vo.get("rate_chars_per_sec")), "قرار ٤٧٣")
    segs = vo.get("segments") or []
    if vo.get("source") == "archive-master":
        m = vo.get("master") or {}
        v.add(bool(m.get("path")), "مسار الماستر المعتمد معلن", str(m.get("path")), "قرار ٤٣٣")
        v.add(bool(m.get("md5")) and len(str(m.get("md5"))) == 32, "بصمة الماستر مسجّلة",
              str(m.get("md5"))[:12], "قرار ٤٣٣")
        v.add(len(segs) == len(beats), "عدد المقاطع المعتمدة = عدد البيوت",
              f"{len(segs)} مقابل {len(beats)}", "قرار ٤١٨-ز")
        v.add(all(float(s.get("approved_dur") or 0) > 0 for s in segs), "كل مقطع له طول معتمد",
              "", "قرار ٤٣٣")
    else:
        v.add(all(b.get("lines") for b in beats), "كل بيت له سطور نص",
              "", "قرار ٤٣٣")

    # ── الحديث على الكارت = المنطوق بالحرف (قرار ٢٩٠: المحبوس مش مصدر النص)
    if had and segs:
        import re as _re

        def _norm(s):
            return _re.sub(r"[\s\u060c\u061b.,،؛]", "", s or "")

        # الحديث بيتقارن بالمقطع اللي بيخصه هو (مش بآخر مقطع في الحلقة).
        # المرجع في المانيفست: hadith.segment — معرّف واحد أو قائمة معرّفات.
        # لو المرجع ناقص أو مش موجود ⇒ FAIL واضح بيطلبه، مش سقوط على آخر مقطع.
        ref = had.get("segment") or had.get("segment_id") or had.get("segments")
        if isinstance(ref, str):
            ref = [ref]
        ref = [str(x) for x in (ref or []) if str(x).strip()]
        by_id = {str(s.get("id")): s for s in segs}
        if not ref:
            v.add(False, "مرجع مقطع الحديث معلن (hadith.segment)", "ناقص — اكتب معرّف المقطع أو قائمة المعرّفات", "قرار ٢٩٠")
        else:
            missing = [r for r in ref if r not in by_id]
            v.add(not missing, "مرجع مقطع الحديث موجود", f"مش موجود: {missing}" if missing else "موجود", "قرار ٢٩٠")
            spoken = " ".join(by_id[r].get("text") or "" for r in ref if r in by_id)
            v.add(_norm(had.get("card_text")) == _norm(spoken), "متن الكارت = المنطوق بالحرف",
                  "مطابق" if _norm(had.get("card_text")) == _norm(spoken) else f"مختلف عن مقطع الحديث ({', '.join(ref)})",
                  "قرار ٢٩٠")

    # ── النشر: كابشن لكل منصة والتوكن {source} (قرار ٣٥٧ · ١٠)
    pub = man.get("publishing") or {}
    for p in plats:
        entry = pub.get(p) or {}
        cap = entry.get("caption") or ""
        v.add(bool(cap), f"كابشن منصة: {p}", "" if cap else "ناقص", "قرار ٣٥٧")
        v.add("{source}" in cap, f"كابشن {p} بيستخدم توكن المصدر", "", "قرار ٢٧١")
        v.add(not re.search(r"[0-9٠-٩]", cap.replace("#", "")), f"كابشن {p} بدون أرقام", "", "قرار ١٠")
        # قرار ٣٠٤ · تشيك ليست ٦ بند ٦: ٣ هاشتاجات بالظبط (زاد_في_دقيقة + ٢ بحث)، وبدون #shorts
        tags = re.findall(r"#\S+", cap)
        v.add(len(tags) == 3, f"كابشن {p}: ٣ هاشتاجات بالظبط",
              f"{len(tags)} هاشتاج — {' '.join(tags)}", "قرار ٣٠٤")
        v.add("#shorts" not in cap.lower(), f"كابشن {p} بدون #shorts", "", "قرار ٣٠٤")
    ep = man.get("endcard") or {}
    per = ep.get("per_platform") or {}
    for p in plats:
        v.add(p in per, f"نهاية خاصة بمنصة: {p}", "", "قرار ٣٥٧")

    # ── الإفصاح (deliver.py بيقف لو الحقل ناقص)
    v.add(isinstance(man.get("ai_disclosure"), bool), "إفصاح AI معلن",
          str(man.get("ai_disclosure")), "قرار ١٤١")

    # ── الباند: البوابة هي الحكم، بس نعلن التعارض لو الهوية والمانيفست مختلفين
    if ident.band_note:
        v.add(True, "باند الكابشن", ident.band_note, "قرار ٤٨٨", warn=True)

    return v
