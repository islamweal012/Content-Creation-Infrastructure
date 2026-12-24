# -*- coding: utf-8 -*-
"""اختبارات استثناءات ERR-A-26 (٢٤ ديسمبر ٢٠٢٦).

البند `qa/caption_audio_check.mjs` لازم:
  (أ) من غير استثناء ⇒ FAIL (exit 1)
  (ب) باستثناء معتمد (approved_by مليان) ⇒ WARN (exit 4) والسبب يظهر
  (ج) بملف استثناءات من غير اعتماد (approved_by فاضي) ⇒ FAIL زي دلوقتي
"""
import json
import os
import subprocess
import sys
import tempfile
import unittest

QA = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCRIPT = os.path.join(QA, 'caption_audio_check.mjs')

# الشاشة فيها «تباركت» مش منطوقة، والصوت بيقول «تبارك»
TRANSCRIPT = {"words": [
    {"word": "تبارك", "start": 0.20},
    {"word": "الله", "start": 0.60},
    {"word": "وبحمده", "start": 1.00},
]}
RENDER = "[0.10] تباركت الله\n[0.90] وبحمده\n"


def run(args):
    return subprocess.run(['node', SCRIPT] + args, capture_output=True, text=True, timeout=60)


class CaptionExceptions(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix='errcase-')
        self.tr = os.path.join(self.tmp, 't.json')
        self.rr = os.path.join(self.tmp, 'r.txt')
        with open(self.tr, 'w', encoding='utf-8') as fh:
            json.dump(TRANSCRIPT, fh, ensure_ascii=False)
        with open(self.rr, 'w', encoding='utf-8') as fh:
            fh.write(RENDER)

    def _exc(self, name, approved_by, entries):
        p = os.path.join(self.tmp, name)
        with open(p, 'w', encoding='utf-8') as fh:
            json.dump({"schema": "caption-corrections/1", "approved_by": approved_by,
                       "approved_at": "2026-12-24T00:00:00+02:00", "note": "اختبار",
                       "entries": entries}, fh, ensure_ascii=False)
        return p

    def test_no_exception_is_fail(self):
        r = run(['--transcript', self.tr, '--render', self.rr])
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
        self.assertIn('FAIL', r.stdout)

    def test_approved_exception_is_warn(self):
        exc = self._exc('ok.json', 'اسلام', [
            {"rendered": "تباركت", "reference": "تبارك",
             "reason": "الصوت «تبارك» والكلمة على الشاشة «تباركت» — اعتماد اسلام",
             "approved_by": "اسلام", "approved_at": "2026-12-24T00:00:00+02:00"}])
        r = run(['--transcript', self.tr, '--render', self.rr, '--exceptions', exc])
        self.assertEqual(r.returncode, 4, r.stdout + r.stderr)
        self.assertIn('مستثنى باعتماد', r.stdout)
        self.assertIn('WARN', r.stdout)
        self.assertNotIn('FAIL —', r.stdout)

    def test_unapproved_file_stays_fail(self):
        exc = self._exc('no.json', '', [
            {"rendered": "تباركت", "reference": "تبارك", "reason": "بدون اعتماد"}])
        r = run(['--transcript', self.tr, '--render', self.rr, '--exceptions', exc])
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
        self.assertIn('FAIL', r.stdout)


# ── باج ٢٤ ديسمبر ٢٠٢٦ (تحت قرار ٤٥٧): المدخل المعتمد مش على أول كلمة في السطر
# سطر «بالرخيص ومشي فرحان» بدايته 20.38 وأقرب كلمة منطوقة «بالرخيص» 20.10، والمدخل
# «ومشي»←«ومش» عند 21.02 (جوّه السطر). المطابقة القديمة (أقرب كلمة لبداية السطر بس)
# كانت بتطلع FAIL مع إنه معتمد. البحث بقى على أي كلمة منطوقة جوّه السطر.
MID_TRANSCRIPT = {"words": [
    {"word": "بالرخيص", "start": 20.10},
    {"word": "ومش", "start": 21.02},
    {"word": "فرحان", "start": 21.60},
]}
MID_RENDER = "[20.38] بالرخيص ومشي فرحان\n"


class ExceptionNotOnFirstWord(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix='errmid-')
        self.tr = os.path.join(self.tmp, 't.json')
        self.rr = os.path.join(self.tmp, 'r.txt')
        with open(self.tr, 'w', encoding='utf-8') as fh:
            json.dump(MID_TRANSCRIPT, fh, ensure_ascii=False)
        with open(self.rr, 'w', encoding='utf-8') as fh:
            fh.write(MID_RENDER)

    def _exc(self, entries):
        p = os.path.join(self.tmp, 'e.json')
        with open(p, 'w', encoding='utf-8') as fh:
            json.dump({"schema": "caption-corrections/1", "approved_by": "اسلام",
                       "approved_at": "2026-12-24T00:00:00+02:00", "note": "اختبار",
                       "entries": entries}, fh, ensure_ascii=False)
        return p

    def test_exception_inside_line_is_warn(self):
        exc = self._exc([{"rendered": "ومشي", "reference": "ومش",
                          "reason": "الصوت «ومش» والكلمة على الشاشة «ومشي»",
                          "approved_by": "اسلام", "approved_at": "2026-12-24T00:00:00+02:00"}])
        r = run(['--transcript', self.tr, '--render', self.rr, '--exceptions', exc])
        self.assertEqual(r.returncode, 4, r.stdout + r.stderr)
        self.assertIn('مستثنى باعتماد', r.stdout)
        self.assertNotIn('FAIL —', r.stdout)

    def test_reference_not_spoken_in_line_stays_fail(self):
        # مفيش ترخية: المرجع لازم يكون منطوق فعلاً جوّه السطر
        exc = self._exc([{"rendered": "ومشي", "reference": "كلمةمشمنطوقة",
                          "reason": "مرجع مش منطوق",
                          "approved_by": "اسلام", "approved_at": "2026-12-24T00:00:00+02:00"}])
        r = run(['--transcript', self.tr, '--render', self.rr, '--exceptions', exc])
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
        self.assertIn('FAIL', r.stdout)


# ── باج تالت ٢٤ ديسمبر ٢٠٢٦ (تحت قرار ٤٥٧): الهامش على الناحيتين
# السطر «هتصرفها» بدايته 49.269 والصوت «حتصرفها» 49.22 — أي **قبل** بداية السطر.
# النافذة القديمة كانت بتبدأ من بداية السطر فالكلمة كانت بره. الهامش بقى ٢ ث على الناحيتين.
LEFT_RENDER = "[49.269] هتصرفها\n"


class ExceptionLeftMargin(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix='errleft-')
        self.rr = os.path.join(self.tmp, 'r.txt')
        with open(self.rr, 'w', encoding='utf-8') as fh:
            fh.write(LEFT_RENDER)

    def _run(self, ref_start):
        tr = os.path.join(self.tmp, 't.json')
        with open(tr, 'w', encoding='utf-8') as fh:
            json.dump({"words": [{"word": "كلمة", "start": 49.25},
                                 {"word": "حتصرفها", "start": ref_start}]}, fh, ensure_ascii=False)
        exc = os.path.join(self.tmp, 'e.json')
        with open(exc, 'w', encoding='utf-8') as fh:
            json.dump({"schema": "caption-corrections/1", "approved_by": "اسلام",
                       "approved_at": "2026-12-24T00:00:00+02:00", "note": "اختبار",
                       "entries": [{"rendered": "هتصرفها", "reference": "حتصرفها",
                                    "reason": "الصوت «حتصرفها» والكلمة على الشاشة «هتصرفها»",
                                    "approved_by": "اسلام",
                                    "approved_at": "2026-12-24T00:00:00+02:00"}]},
                      fh, ensure_ascii=False)
        return run(['--transcript', tr, '--render', self.rr, '--exceptions', exc])

    def test_reference_before_line_start_is_warn(self):
        # 49.05 = ٠٫٢٢ ث قبل بداية السطر — جوّه الهامش الشمال
        r = self._run(49.05)
        self.assertEqual(r.returncode, 4, r.stdout + r.stderr)
        self.assertIn('مستثنى باعتماد', r.stdout)

    def test_reference_outside_margin_stays_fail(self):
        # 46.90 = ٢٫٣٧ ث قبل بداية السطر — بره الهامش ⇒ لازم يفضل FAIL
        r = self._run(46.90)
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
        self.assertIn('FAIL', r.stdout)


if __name__ == '__main__':
    unittest.main()
