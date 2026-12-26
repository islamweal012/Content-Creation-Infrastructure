# -*- coding: utf-8 -*-
"""اختبارات دفتر الأخطاء (٢٦ ديسمبر ٢٠٢٦) — قفل انحدار على المسح الصامت.

الخلفية: ١٩ ديسمبر ٢٠٢٦ الصيغة اتغيّرت لـJSON والسكربت فضل بيقرا markdown،
فبقى يرجّع **٠ صف** — وأي `gate.py ledger --build` كان هيمسح الـ٢٠٣ صف.
الاختبارات دي بتقفل الباب من تلات نوايح:
  ١) parse() بيفهم JSON (ومش بيكسر markdown القديم)
  ٢) build() مش بينقص صف حتى لو المصدر أقل من الدفتر
  ٣) errors.md مطابق للدفتر (مفيش نسخة تانية بتتكتب بالإيد)
"""
import json
import os
import shutil
import sys
import tempfile
import unittest

QA = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.dirname(QA)
sys.path.insert(0, os.path.join(QA, "python"))

import ledger  # noqa: E402
import build_errors  # noqa: E402

LEDGER = os.path.join(QA, "failure_ledger.json")
ERRORS = os.path.join(ROOT, "Library", "errors.md")


def read_rows(path):
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)["rows"]


class TestParse(unittest.TestCase):
    def test_json_ledger_is_parsed(self):
        rows = ledger.parse(ERRORS)
        self.assertGreater(len(rows), 0, "errors.md بقى JSON — parse لازم يقراه مش يرجّع صفر")
        self.assertTrue(ledger.is_executable(rows))

    def test_markdown_still_supported(self):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "errors.md")
            with open(p, "w", encoding="utf-8") as fh:
                fh.write("# دفتر\n\n## المحتوى والشرع\n\n"
                         "1. **عنوان تجريبي** شرح (١١ ديسمبر ٢٠٢٦)\n")
            rows = ledger.parse(p)
            self.assertEqual(len(rows), 1)
            self.assertEqual(rows[0]["group"], "content")
            self.assertEqual(rows[0]["title"], "عنوان تجريبي")


class TestBuild(unittest.TestCase):
    def test_build_never_drops_rows(self):
        """مصدر فيه ٥ صفوف بس فوق دفتر كامل ⇒ الدفتر يفضل كامل."""
        with tempfile.TemporaryDirectory() as d:
            out = os.path.join(d, "failure_ledger.json")
            shutil.copy(LEDGER, out)
            before = read_rows(out)

            partial = os.path.join(d, "partial.md")
            with open(partial, "w", encoding="utf-8") as fh:
                json.dump({"rows": before[:5]}, fh, ensure_ascii=False)

            doc = ledger.build(md=partial, out=out)
            after = {r["rule_id"] for r in doc["rows"]}
            self.assertGreaterEqual(len(doc["rows"]), len(before))
            for r in before:
                self.assertIn(r["rule_id"], after, f"الصف {r['rule_id']} اختفى من الدفتر")
            self.assertEqual(doc["counts"]["total"], len(doc["rows"]))
            self.assertEqual(sum(doc["counts"]["by_severity"].values()), len(doc["rows"]))

    def test_build_refuses_empty_source(self):
        """مصدر مش مقروء ⇒ مفيش كتابة خالص (fail closed) والدفتر ما بيتلمسش."""
        with tempfile.TemporaryDirectory() as d:
            out = os.path.join(d, "failure_ledger.json")
            shutil.copy(LEDGER, out)
            before = len(read_rows(out))
            empty = os.path.join(d, "empty.md")
            with open(empty, "w", encoding="utf-8") as fh:
                fh.write("مفيش صفوف هنا\n")
            with self.assertRaises(SystemExit):
                ledger.build(md=empty, out=out)
            self.assertEqual(len(read_rows(out)), before, "الدفتر اتغيّر رغم إن المصدر فاضي")

    def test_build_from_errors_md_keeps_total(self):
        with tempfile.TemporaryDirectory() as d:
            out = os.path.join(d, "failure_ledger.json")
            shutil.copy(LEDGER, out)
            doc = ledger.build(md=ERRORS, out=out)
            self.assertEqual(len(doc["rows"]), len(read_rows(LEDGER)))


class TestErrorsMd(unittest.TestCase):
    def test_errors_md_matches_ledger(self):
        ok, msg = build_errors.check(build_errors.load_ledger())
        self.assertTrue(ok, msg)

    def test_ledger_counts_match_rows(self):
        led = build_errors.load_ledger()
        self.assertEqual(led["counts"]["total"], len(led["rows"]))
        self.assertEqual(sum(led["counts"]["by_severity"].values()), len(led["rows"]))


if __name__ == "__main__":
    unittest.main()
