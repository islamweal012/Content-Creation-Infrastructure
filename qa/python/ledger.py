#!/usr/bin/env python3
"""دفتر أخطاء وقواعد منع — يقرأ الدفتر ويحوّله لقواعد قابلة للتنفيذ.

الاتجاه (٢٦ ديسمبر ٢٠٢٦): **qa/failure_ledger.json هو المصدر**، وLibrary/errors.md
بقى نسخة مولّدة منه (السكربت qa/python/build_errors.py). عشان كده parse() بيفهم الصيغتين:
  (١) JSON فيه rows — دي الصيغة الحالية للاتنين
  (٢) markdown قديم: ## المجموعة + «N. **العنوان**» — لسه مدعوم لو رجع حد للصيغة دي

وbuild() **مش بينقص صف أبدًا**: لو المصدر فيه صفوف أقل من الدفتر الموجود على القرص،
بيعمل دمج بالـrule_id بدل ما يستبدل — إلا لو اتمرر allow_shrink=True صريح.
السبب (٢١–٢٣ ديسمبر ٢٠٢٦): الصيغة اتغيّرت لـJSON والسكربت فضل بيقرا markdown،
فبقى بيرجّع ٠ صف — وأي `gate.py ledger --build` كان هيمسح الدفتر كله (٢٠٣ صف).

كل سطر: {rule_id, group, no, title, severity, date, layer, check, pattern, example, source}
layer: text | spec | media | audio | manual
check: معرّف فحص قابل للتنفيذ، أو "manual" لو محتاج عين/ودن.
"""
import json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
# المسارات من qa/python: الدفتر في qa/ وerrors.md في Library/
# (كانوا ".." لوحدها فبيشاوروا على qa/Library و qa/python/failure_ledger.json — مسارات مش موجودة)
DEFAULT_MD = os.path.join(HERE, "..", "..", "Library", "errors.md")
DEFAULT_OUT = os.path.join(HERE, "..", "failure_ledger.json")

GROUPS = {
    "المحتوى والشرع": "content",
    "النص والكابشن": "text",
    "الفيديو والرندرة": "video",
    "الصوت": "audio",
    "الهوية واللوجو": "identity",
    "النشر والمنصات": "publish",
    "التواصل والتسليم": "delivery",
    "الأرشيف": "archive",
}

# خريطة الكلمات المفتاحية → معرّف الفحص القابل للتنفيذ.
# القاعدة: أصغر فحص يمنع الغلطة. اللي مش قابل للفحص الآلي = manual.
KEYWORD_CHECKS = [
    # (كلمة في العنوان, check, layer)
    ("موسيقى", "audio.no_instruments", "audio"),
    ("آلات", "audio.no_instruments", "audio"),
    ("إيقاع", "audio.no_instruments", "audio"),
    ("دف", "audio.no_instruments", "audio"),
    ("همهمة", "audio.no_instruments", "audio"),
    ("نشيد", "audio.no_instruments", "audio"),
    ("تشبع", "audio.no_clipping", "audio"),
    ("صدى", "audio.no_echo", "audio"),
    ("قطع", "audio.no_cut_words", "audio"),
    ("مقطوعة", "audio.no_cut_words", "audio"),
    ("تزامن", "audio.av_sync", "audio"),
    ("مصدر", "text.hadith_source", "text"),
    ("«»", "text.hadith_quotes", "text"),
    ("تشكيل", "text.hadith_tashkeel", "text"),
    ("إملاء", "text.spelling_consistency", "text"),
    ("همزة", "text.hamza", "text"),
    ("لاتينية", "text.no_latin", "text"),
    ("إنجليزي", "text.no_latin", "text"),
    ("كارت النهاية", "spec.endcard_rules", "spec"),
    ("سؤال", "spec.endcard_question", "spec"),
    ("منطقة آمنة", "spec.safe_zone", "spec"),
    ("تكرار", "shots.no_repeat", "media"),
    ("متكررة", "shots.no_repeat", "media"),
    ("متكرر", "shots.no_repeat", "media"),
    ("نفس اللقطات", "shots.no_repeat", "media"),
    ("اللقطة لا تطابق", "video.shot_matches_line", "media"),
    ("لا تخدم الجملة", "video.shot_matches_line", "media"),
    ("إضاءة", "video.lighting", "media"),
    ("أبيض وأسود", "video.no_bw", "media"),
    ("بكسل", "video.resolution", "media"),
    ("جودة", "video.resolution", "media"),
    ("لوجو", "identity.logo", "spec"),
    ("حجم اللوجو", "identity.logo_size", "spec"),
    ("الأنستا", "publish.instagram", "manual"),
    ("المنصات", "publish.all_platforms", "manual"),
    ("انشر", "publish.no_publish_without_approval", "manual"),
    ("مستني", "delivery.say_waiting", "manual"),
    ("بلغ", "delivery.report_done", "manual"),
    ("الرفع", "publish.verify_upload", "manual"),
    ("الجدولة", "publish.verify_schedule", "manual"),
]

SEVERITY_DROP = ("مُلغى", "ملغي", "مؤرشف", "اتلغى")


def load_doc(path):
    """يقرا الملف كدفتر JSON (فيه rows) — أو None لو مش بالصيغة دي."""
    try:
        with open(path, encoding="utf-8") as fh:
            doc = json.load(fh)
    except Exception:
        return None
    return doc if isinstance(doc, dict) and isinstance(doc.get("rows"), list) else None


def parse(path):
    """يرجّع صفوف قابلة للتنفيذ من أي صيغة معروفة (JSON أو markdown قديم)."""
    doc = load_doc(path)
    if doc is not None:
        return [r for r in doc["rows"] if isinstance(r, dict)]
    return _parse_markdown(path)


def _parse_markdown(path):
    with open(path, encoding="utf-8") as fh:
        text = fh.read()
    group = None
    entries = []
    for raw in text.splitlines():
        line = raw.strip()
        m = re.match(r"^##\s+(.+?)(?:\s*\(|$)", line)
        if m and m.group(1) in GROUPS:
            group = GROUPS[m.group(1)]
            continue
        if line.startswith("#") or not group:
            continue
        m = re.match(r"^(\d+)\.\s+\*\*(.+?)\*\*\s*(.*)$", line)
        if not m:
            continue
        no, title, body = m.group(1), m.group(2), m.group(3)
        dropped = any(w in body for w in SEVERITY_DROP) or any(w in title for w in SEVERITY_DROP)
        date = re.search(r"\((\d{1,2}\s+\w+\s+٢٠٢٦|\d+\s+ديسمبر\s+٢٠٢٦|[٠-٩]+\s+(?:نوفمبر|ديسمبر|يناير))\)", body)
        entries.append({"group": group, "no": int(no), "title": title.strip(),
                        "body": (title + " " + body).strip(),
                        "severity": "INFO" if dropped else "BLOCK",
                        "date": date.group(1) if date else "",
                        "source": "Library/errors.md"})
    return entries


def attach_checks(entries):
    seen = {}
    for e in entries:
        check, layer = "manual", "manual"
        blob = e["title"] + " " + e["body"]
        for kw, cid, lay in KEYWORD_CHECKS:
            if kw in blob:
                check, layer = cid, lay
                break
        base = f"ERR-{e['group'].upper()}-{e['no']:02d}"
        seen[base] = seen.get(base, 0) + 1
        rid = base if seen[base] == 1 else f"{base}b{seen[base]}"
        e.update({"rule_id": rid, "check": check, "layer": layer})
    return entries


def is_executable(rows):
    """كل صف عنده rule_id وpattern؟ يعني الصيغة التنفيذية مش markdown خام."""
    return bool(rows) and all(isinstance(r.get("rule_id"), str) and isinstance(r.get("pattern"), dict)
                              for r in rows)


def merge_rows(existing, incoming):
    """دمج بالـrule_id: الموجود بيفضل مكانه (وبيتحدّث لو نفس الـid)، والجديد بيتضاف.
    مفيش صف قديم بيتشال — عشان build() ما يمسحش قواعد موجودة بالغلط."""
    by_id = {r["rule_id"]: r for r in existing}
    order = [r["rule_id"] for r in existing]
    for r in incoming:
        rid = r.get("rule_id")
        if rid not in by_id:
            order.append(rid)
        by_id[rid] = r
    return [by_id[i] for i in order]


def tally(rows, with_family=True):
    """نفس شكل counts في الدفتر — بيتحسب من الصفوف، مفيش رقم بالإيد.
    with_family=False: بلاش by_family (الدفتر ما كانش فيه الحقل ده — مش بنغير شكله من غير داعي)."""
    sev, fam = {}, {}
    for r in rows:
        s = r.get("severity", "BLOCK")
        sev[s] = sev.get(s, 0) + 1
        f = r.get("family") or "unclassified"
        fam[f] = fam.get(f, 0) + 1
    out = {"total": len(rows), "by_severity": sev}
    if with_family:
        out["by_family"] = fam
    return out


def _rel(path):
    """مسار نسبي من جذر الريبو — عشان generated_from ما يبقاش مسار مطلق."""
    root = os.path.dirname(os.path.dirname(HERE))
    try:
        return os.path.relpath(os.path.abspath(path), root).replace(os.sep, "/")
    except Exception:
        return os.path.basename(path)


def build(md=DEFAULT_MD, out=DEFAULT_OUT, allow_shrink=False):
    rows = parse(md)
    if not rows:
        raise SystemExit(f"build: مفيش صفوف مقروءة من {md} — مفيش كتابة (fail closed)")
    if not is_executable(rows):
        rows = attach_checks(rows)

    existing = load_doc(out)
    merged = ""
    if existing and not allow_shrink:
        before = len(existing["rows"])
        rows = merge_rows(existing["rows"], rows)
        if len(rows) != before:
            merged = f"دمج: {before} → {len(rows)} صف (الصفوف القديمة اتسابت)"

    doc = dict(existing) if existing else {
        "schema_version": "1.0",
        "purpose": "دفتر أخطاء إلزامي — بوابة الرندر تقرأه وتوقف أي تعديل مخالف",
    }
    doc["generated_from"] = _rel(md)
    doc["rows"] = rows
    doc["counts"] = tally(rows, with_family="by_family" in (existing or {}).get("counts", {}))
    tmp = out + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        fh.write(json.dumps(doc, ensure_ascii=False, indent=2) + "\n")
    os.replace(tmp, out)
    if merged:
        print(merged)
    return doc


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser(description="بناء دفتر الأخطاء (مفيش صف بيتشال)")
    ap.add_argument("--md", default=DEFAULT_MD, help="المصدر (JSON أو markdown قديم)")
    ap.add_argument("--out", default=DEFAULT_OUT, help="الدفتر الناتج")
    ap.add_argument("--allow-shrink", action="store_true",
                    help="اسمح بحذف صفوف — لازم يتقال صريح، الافتراضي ممنوع")
    a = ap.parse_args()
    d = build(a.md, a.out, allow_shrink=a.allow_shrink)
    c = d["counts"]
    auto = sum(1 for r in d["rows"] if (r.get("pattern") or {}).get("kind") not in (None, "manual"))
    print(f"الدفتر: {c['total']} قاعدة · {c['by_severity'].get('BLOCK', 0)} BLOCK · "
          f"{auto} قابلة للفحص الآلي · {c['total'] - auto} محتاجة عين/ودن")
