#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""يولّد Library/errors.md (وصفوف تاب «الأخطاء» في الشيت) من qa/failure_ledger.json.

الاتجاه (٢٦ ديسمبر ٢٠٢٦): **الدفتر qa/failure_ledger.json هو المصدر الوحيد**.
errors.md وصفوف الشيت بيتولّدوا منه — مفيش كتابة بالإيد، ومفيش رقم بيتحسب هنا.

  python3 qa/python/build_errors.py                  # يكتب Library/errors.md
  python3 qa/python/build_errors.py --check          # يفشل لو errors.md مش مطابق للدفتر
  python3 qa/python/build_errors.py --sheet-csv F    # يطلّع صفوف تاب الأخطاء CSV للاستيراد
  python3 qa/python/build_errors.py --stdout         # يطبع بدل ما يكتب

ليه: errors.md فضل ١٩١ صف والدفتر ٢٠٣ من ٢١–٢٣ ديسمبر ٢٠٢٦، وتاب الشيت اتولّد من
errors.md ففضل هو كمان ١٩١ — يعني نفس الغلطة في مكانين. السكربت ده بيقفل الباب ده.
"""
import argparse
import csv
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)

import ledger as L  # noqa: E402  (نفس الـtally، عشان العد يبقى من مكان واحد)

LEDGER = os.path.join(HERE, "..", "failure_ledger.json")
ERRORS_MD = os.path.join(ROOT, "Library", "errors.md")

STATUS = {"BLOCK": "ساري", "VOID": "ملغي", "ARCHIVE": "مؤرشف"}
SHEET_HEADER = ["#", "المجموعة", "الغلطة (القاعدة اللي اتعلمناها)",
                "إيه اللي حصل وإزاي اتصلحت", "الحالة", "التاريخ"]


def load_ledger(path=LEDGER):
    with open(path, encoding="utf-8") as fh:
        doc = json.load(fh)
    if not isinstance(doc, dict) or not isinstance(doc.get("rows"), list) or not doc["rows"]:
        raise SystemExit(f"build_errors: الدفتر مش صالح أو فاضي ({path}) — مفيش كتابة (fail closed)")
    return doc


def errors_doc(led):
    """نفس شكل الدفتر، بس منسوب للمصدر الصح."""
    return {
        "schema_version": led.get("schema_version", "1.0"),
        "purpose": led.get("purpose",
                           "دفتر أخطاء إلزامي — بوابة الرندر تقرأه وتوقف أي تعديل مخالف"),
        "generated_from": "qa/failure_ledger.json",
        "rows": led["rows"],
        "family_notes": led.get("family_notes", {}),
        "counts": L.tally(led["rows"]),
    }


def render(doc):
    return json.dumps(doc, ensure_ascii=False, indent=1)


def sheet_rows(led):
    out = []
    for i, r in enumerate(led["rows"], 1):
        out.append([
            i,
            r.get("group", ""),
            r.get("title", ""),
            r.get("example") or r.get("check") or "",
            STATUS.get(r.get("severity"), r.get("severity", "")),
            r.get("date", ""),
        ])
    return out


def check(led, path=ERRORS_MD):
    """errors.md لازم يطابق الدفتر صف بصف. يرجّع (ok, message)."""
    if not os.path.exists(path):
        return False, f"{path} مش موجود"
    try:
        with open(path, encoding="utf-8") as fh:
            cur = json.load(fh)
    except Exception as e:
        return False, f"{path} مش JSON مقروء ({e})"
    if not isinstance(cur, dict) or not isinstance(cur.get("rows"), list):
        return False, f"{path} مش بالصيغة (مفيش rows)"
    a = [r.get("rule_id") for r in led["rows"]]
    b = [r.get("rule_id") for r in cur["rows"]]
    if a == b:
        return True, f"errors.md مطابق للدفتر — {len(a)} صف"
    missing = [x for x in a if x not in set(b)]
    extra = [x for x in b if x not in set(a)]
    msg = [f"errors.md مش مطابق للدفتر: الدفتر {len(a)} صف · errors.md {len(b)} صف"]
    if missing:
        msg.append("ناقص من errors.md: " + " · ".join(missing[:12]) + ("…" if len(missing) > 12 else ""))
    if extra:
        msg.append("زيادة في errors.md: " + " · ".join(extra[:12]) + ("…" if len(extra) > 12 else ""))
    if not missing and not extra:
        msg.append("نفس الصفوف بترتيب مختلف — أعد التوليد")
    return False, "\n".join(msg)


def main():
    ap = argparse.ArgumentParser(description="يولّد errors.md وصفوف الشيت من الدفتر")
    ap.add_argument("--ledger", default=LEDGER)
    ap.add_argument("--out", default=ERRORS_MD)
    ap.add_argument("--check", action="store_true", help="يفحص بس، مفيش كتابة")
    ap.add_argument("--stdout", action="store_true", help="يطبع بدل ما يكتب")
    ap.add_argument("--sheet-csv", metavar="PATH", help="يكتب صفوف تاب الأخطاء CSV")
    a = ap.parse_args()

    led = load_ledger(a.ledger)
    doc = errors_doc(led)

    if a.sheet_csv:
        with open(a.sheet_csv, "w", encoding="utf-8-sig", newline="") as fh:
            w = csv.writer(fh)
            w.writerow(SHEET_HEADER)
            w.writerows(sheet_rows(led))
        print(f"صفوف الشيت: {len(led['rows'])} صف → {a.sheet_csv}")

    if a.check:
        ok, msg = check(led, a.out)
        print(msg)
        return 0 if ok else 1

    text = render(doc)
    if a.stdout:
        print(text)
        return 0
    tmp = a.out + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        fh.write(text + "\n")
    os.replace(tmp, a.out)
    c = doc["counts"]
    print(f"errors.md اتولّد من الدفتر: {c['total']} صف · "
          f"{c['by_severity'].get('BLOCK', 0)} BLOCK · {c['by_severity'].get('VOID', 0)} VOID · "
          f"{c['by_severity'].get('ARCHIVE', 0)} ARCHIVE → {a.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
