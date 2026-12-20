"""اختبارات انحدار للقواعد الخمس اللي اتكسرت قبل كده.
كل اختبار بيقرا الملفات الحقيقية — مش نسخة — عشان يفشل لو القاعدة رجعت غلط."""
import json
import os
import re
import subprocess
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
AR = '٠١٢٣٤٥٦٧٨٩'


def read(rel):
    # البوابة مقسومة (قرار ٢٤٣): الملف الأصلي + Library/checklist/*.md مع بعض
    if rel == 'Library/checklist.md':
        files = ['Library/checklist.md']
        lib = os.path.join(ROOT, 'Library')
        files += sorted('Library/' + f for f in os.listdir(lib)
                        if f.startswith('checklist-') and f.endswith('.md') and f != 'checklist-history.md')
        out = []
        for f in files:
            with open(os.path.join(ROOT, f), encoding='utf-8') as fh:
                out.append(fh.read())
        return '\n'.join(out)
    with open(os.path.join(ROOT, rel), encoding='utf-8') as f:
        return f.read()


def en(s):
    return ''.join(str(AR.index(c)) if c in AR else c for c in s)


def decision(n):
    """نص قرار برقمه من ملفات السجل."""
    for rel in ['Library/decisions-log.md'] + sorted(
            'Library/decisions/' + f for f in os.listdir(os.path.join(ROOT, 'Library/decisions'))):
        text = read(rel)
        for line in text.split('\n'):
            m = re.match(r'^\| ([٠-٩]+) \|', line)
            if m and int(en(m.group(1))) == n:
                return line
    return ''


def ledger_row(rule_id):
    led = json.loads(read('qa/failure_ledger.json'))
    for row in led['rows']:
        if row['rule_id'] == rule_id:
            return row
    return None


def central():
    return json.loads(read('Library/superseded-decisions.json'))


class FacesRule(unittest.TestCase):
    """(أ) ERR-C-10 — الوشوش مسموحة، والرفض على اللبس والمحتوى مش على الوش."""

    def test_err_c_10_allows_faces(self):
        row = ledger_row('ERR-C-10')
        self.assertIsNotNone(row, 'ERR-C-10 مش موجود في الليدجر')
        self.assertEqual(row.get('status', 'active'), 'active')
        text = ' '.join(str(row.get(k, '')) for k in ('rule', 'example', 'title'))
        self.assertIn('مسموح', text)
        self.assertTrue('وش ست' in text or 'الملامح' in text)
        self.assertIn('142', en(str(row['decision_ref'])))

    def test_checklist_faces_item_exists(self):
        chk = read('Library/checklist.md')
        self.assertIn('الوشوش مسموحة', chk)

    def test_no_active_face_ban(self):
        led = json.loads(read('qa/failure_ledger.json'))
        for row in led['rows']:
            if row.get('status', 'active') != 'active':
                continue
            text = ' '.join(str(row.get(k, '')) for k in ('rule', 'example', 'title'))
            if re.search(r'ممنوع[^.]{0,20}(الوشوش|الوجوه|وش ست)', text):
                self.assertIn('ملغي', text, f"{row['rule_id']} لسه بيمنع الوشوش")


class NarratorHookRule(unittest.TestCase):
    """(ب) ٢٨٨ — هوك الراوي Sadaltager مسموح ≤ ٧ ثواني قبل كليب الشيخ."""

    def test_288_exists_and_widens(self):
        d = decision(288)
        self.assertTrue(d, 'قرار ٢٨٨ مش موجود')
        self.assertIn('Sadaltager', d)
        self.assertIn('٧', d)
        self.assertIn('١٣٠', d)
        self.assertIn('٢٠٦', d)

    def test_old_bans_are_cancelled(self):
        c = central()
        self.assertIn(130, c['superseded'])
        self.assertIn(206, c['superseded'])

    def test_stale_ban_row_follows_288(self):
        """ERR-A-20 اتحسم ١٩ ديسمبر على صيغة ٢٨٨: المنع على > ٧ ثواني بس."""
        row = ledger_row('ERR-A-20')
        self.assertIsNotNone(row)
        self.assertEqual(row.get('status', 'active'), 'active')
        ref = en(str(row.get('decision_ref', '')))
        self.assertIn('288', ref)
        self.assertTrue(ref.startswith('قرار 288'), ref)
        text = str(row.get('example', '')) + str(row.get('title', ''))
        self.assertIn('٧', text)
        self.assertIn('Sadaltager', text)


class SfxRule(unittest.TestCase):
    """(ج) ٢٨٤ بدل ٢٨٥ — مكتبة SFX النهائية."""

    def test_284_is_the_live_one(self):
        d = decision(284)
        self.assertTrue(d, 'قرار ٢٨٤ مش موجود')
        self.assertIn('CC0', d)
        self.assertTrue('٣٢١' in d or '321' in d)

    def test_285_is_void(self):
        self.assertIn(285, central()['void'])

    def test_checklist_sfx_cites_284(self):
        chk = en(read('Library/checklist.md'))
        self.assertIn('284', chk)


class LogoRule(unittest.TestCase):
    """(د) ٢٨٣ بدل ٢٢٦ — اللوجو ١٥٠px وملف logo_512.png."""

    def test_283_sets_150px(self):
        d = decision(283)
        self.assertTrue(d, 'قرار ٢٨٣ مش موجود')
        self.assertIn('١٥٠', d)
        self.assertIn('logo_512.png', d)
        self.assertIn('٢٢٦', d)

    def test_checklist_150_cites_283(self):
        chk = read('Library/checklist.md')
        for line in chk.split('\n'):
            if 'logo_512.png' in line and '١٥٠' in line:
                self.assertTrue('٢٨٣' in line or '283' in en(line),
                                'بند اللوجو ١٥٠px لسه مش مستشهد بـ٢٨٣')


class HadithSourcesRule(unittest.TestCase):
    """(هـ) ٢٧١ — مصادر الحديث: البخاري · مسلم · الترمذي · ابن ماجه."""

    def test_271_widens_sources(self):
        d = decision(271)
        self.assertTrue(d, 'قرار ٢٧١ مش موجود')
        for s in ('البخاري', 'مسلم', 'الترمذي', 'ابن ماجه'):
            self.assertIn(s, d)

    def test_no_active_bukhari_muslim_only(self):
        led = json.loads(read('qa/failure_ledger.json'))
        for row in led['rows']:
            if row.get('status', 'active') != 'active':
                continue
            text = ' '.join(str(row.get(k, '')) for k in ('rule', 'example', 'title'))
            if re.search(r'(البخاري ومسلم فقط|الصحيحين فقط)', text):
                self.assertIn('ملغي', text, f"{row['rule_id']} لسه بيقصر الحديث على الصحيحين")


class LintGate(unittest.TestCase):
    """البوابة نفسها: lint-rules لازم يعدي."""

    def test_lint_rules_passes(self):
        r = subprocess.run(['node', 'qa/lint-rules.mjs'], cwd=ROOT,
                           capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)


if __name__ == '__main__':
    unittest.main()
