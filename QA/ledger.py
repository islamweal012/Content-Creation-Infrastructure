#!/usr/bin/env python3
"""دفتر أخطاء وقواعد منع — يقرأ Library/errors.md ويحوّله لقواعد قابلة للتنفيذ.

كل سطر: {rule_id, group, no, title, severity, date, layer, check, pattern, example, source}
layer: text | spec | media | audio | manual
check: معرّف فحص قابل للتنفيذ، أو "manual" لو محتاج عين/ودن.
"""
import json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_MD = os.path.join(HERE, "..", "Library", "errors.md")
DEFAULT_OUT = os.path.join(HERE, "failure_ledger.json")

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


def parse(path):
    text = open(path, encoding="utf-8").read()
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


def build(md=DEFAULT_MD, out=DEFAULT_OUT):
    entries = attach_checks(parse(md))
    auto = [e for e in entries if e["check"] != "manual"]
    doc = {"version": 1, "built_from": os.path.basename(md),
           "total": len(entries),
           "blocking": len([e for e in entries if e["severity"] == "BLOCK"]),
           "automated": len(auto), "manual": len(entries) - len(auto),
           "entries": entries}
    json.dump(doc, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    return doc


if __name__ == "__main__":
    d = build()
    print(f"الدفتر: {d['total']} قاعدة · {d['blocking']} BLOCK · "
          f"{d['automated']} قابلة للفحص الآلي · {d['manual']} محتاجة عين/ودن")
