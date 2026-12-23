#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""اختبار انحدار — قرار ١١٤ + ١٤٢ + ٢٦٥ + الليدجر (fail closed + القرارات الملغية).

بيتشغّل من جذر الريبو:
    python3 -m unittest discover -s qa/tests -v
"""
import json
import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "qa", "python"))

import gate  # noqa: E402

FIX = os.path.join(HERE, "fixtures")


def ann(name):
    with open(os.path.join(FIX, name, "annotation.json"), encoding="utf-8") as fh:
        return json.load(fh)


class FacesAllowed(unittest.TestCase):
    """قرار ١١٤ + ١٤٢ + ٢٦٥: الوش نفسه مش مخالفة."""

    def test_face_frame_passes(self):
        ok, reasons = gate.check_people(ann("faces_ok"))
        self.assertTrue(ok, "وش ست ووش راجل عادي لازم يعدّي — الرفض ده كان false positive: %s" % reasons)
        self.assertEqual(reasons, [])

    def test_face_frame_file_exists(self):
        p = os.path.join(FIX, "faces_ok", "frame.png")
        self.assertTrue(os.path.getsize(p) > 1000)

    def test_forbidden_mark_fails(self):
        ok, reasons = gate.check_people(ann("mark_forbidden"))
        self.assertFalse(ok, "حلق في الودن لازم يترفض")
        self.assertTrue(any("علامة" in r for r in reasons), reasons)

    def test_closeup_woman_warns_pending(self):
        """قرار ٤٥٦ نسخ بند ١١٤ — النقطتين دول WARN معلّق، مش FAIL ومش إلزام."""
        a = ann("faces_ok")
        a["closeup_woman"] = True
        a["woman_is_subject"] = True
        ok, reasons = gate.check_people(a)
        self.assertTrue(ok, "مش FAIL — الحكم المفروض يعدّي: %s" % reasons)
        self.assertEqual(reasons, [])
        warns = gate.pending_warnings(a)
        self.assertEqual(len(warns), 2, warns)
        self.assertTrue(all(gate.PENDING_WARNING in w for w in warns), warns)
        self.assertTrue(any("كلوز-أب" in w for w in warns), warns)

    def test_pending_warning_absent_when_false(self):
        self.assertEqual(gate.pending_warnings(ann("faces_ok")), [])

    def test_modest_clothing_passes(self):
        a = ann("faces_ok"); a["clothing"] = ["modest", "long sleeves"]
        self.assertTrue(gate.check_people(a)[0])

    def test_revealing_clothing_fails(self):
        a = ann("faces_ok"); a["clothing"] = ["revealing"]
        self.assertFalse(gate.check_people(a)[0])


class LedgerGate(unittest.TestCase):
    """الليدجر بيتقرا وقت التشغيل، وfail closed، والقرارات الملغية بتوقف الحكم."""

    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.orig = gate.LEDGER

    def tearDown(self):
        gate.LEDGER = self.orig

    def test_missing_ledger_fails_closed(self):
        gate.LEDGER = os.path.join(self.tmp, "nope.json")
        with self.assertRaises(SystemExit):
            gate.load_ledger()

    def test_corrupt_ledger_fails_closed(self):
        p = os.path.join(self.tmp, "bad.json")
        with open(p, "w", encoding="utf-8") as fh:
            fh.write("{not json")
        gate.LEDGER = p
        with self.assertRaises(SystemExit):
            gate.load_ledger()

    def test_rule_citing_cancelled_decision_needs_review(self):
        p = os.path.join(self.tmp, "led.json")
        doc = {"rows": [{"rule_id": "ERR-X-01", "decision_ref": "قرار ١٥٦", "title": "بند قديم"}],
               "cancelled_decisions": [156]}
        with open(p, "w", encoding="utf-8") as fh:
            json.dump(doc, fh, ensure_ascii=False)
        gate.LEDGER = p
        review = gate.rows_needing_review()
        self.assertEqual(len(review), 1)
        self.assertEqual(review[0]["cancelled"], [156])

    def test_active_rule_not_flagged(self):
        p = os.path.join(self.tmp, "led2.json")
        doc = {"rows": [{"rule_id": "ERR-Y-01", "decision_ref": "قرار ١١٤ + ١٤٢ + ٢٦٥", "title": "بند ساري"}],
               "cancelled_decisions": [156]}
        with open(p, "w", encoding="utf-8") as fh:
            json.dump(doc, fh, ensure_ascii=False)
        gate.LEDGER = p
        self.assertEqual(gate.rows_needing_review(), [])

    def test_repo_ledger_loads_and_lists_review(self):
        gate.LEDGER = self.orig
        led = gate.load_ledger()
        self.assertGreater(len(led["rows"]), 100)
        self.assertIn(156, gate.cancelled_decisions(led))
        # البنود اللي لسه بتستشهد بقرارات ملغية لازم تظهر للمراجعة مش تتحسب حكم.
        # الفحص على المحتوى الفعلي مش على عدد أو قايمة ثابتة: كل صف مرفوع للمراجعة
        # لازم يكون موجود في الليجر فعلًا، وكل صف راجع لازم يستشهد بقرار ملغي.
        # (الليدجر بيتغيّر مع كل خطأ جديد، فالقايمة الثابتة كانت بتفشل كل شوية.)
        cancelled = set(gate.cancelled_decisions(led))
        real_ids = {r["rule_id"] for r in led["rows"]}
        review = gate.rows_needing_review(led)
        self.assertTrue(review, "rows_needing_review رجعت فاضية — الليدجر فيه صفوف بتستشهد بقرارات ملغية")
        for r in review:
            self.assertIn(r["rule_id"], real_ids, r["rule_id"])
            self.assertTrue(set(r.get("cancelled") or []) & cancelled, r["rule_id"])


if __name__ == "__main__":
    unittest.main()
