"""آية قرآنية على أي كارت = FAIL — قفل انحدار (قرار ١٥٥ · أمر main ٢١ ديسمبر ٢٠٢٦)."""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "python"))
import gate  # noqa: E402


def ctx(texts):
    return {"texts": texts, "platform": "youtube", "segments": []}


class TestCardQuran(unittest.TestCase):
    def test_hadith_card_passes(self):
        ok, why = gate._chk_card_no_quran(ctx([("hadith", "كُلُّكُمْ رَاعٍ وَكُلُّكُمْ مَسْؤُولٌ عَنْ رَعِيَّتِهِ", 3)]))
        self.assertTrue(ok, why)

    def test_verse_flag_text_fails(self):
        ok, why = gate._chk_card_no_quran(ctx([("card", "إِنَّ عِدَّةَ الشُّهُورِ عِندَ اللَّهِ اثْنَا عَشَرَ شَهْرًا", 3)]))
        self.assertFalse(ok)
        self.assertIn("قرآني", why)

    def test_verse_attribution_fails(self):
        ok, why = gate._chk_card_no_quran(ctx([("card", "قال سبحانه وتعالى: إن عدة الشهور", 3)]))
        self.assertFalse(ok)

    def test_quran_brackets_fail(self):
        ok, why = gate._chk_card_no_quran(ctx([("endcard", "﴿فلا تظلموا فيهن أنفسكم﴾", "-")]))
        self.assertFalse(ok)

    def test_known_verse_without_marks_fails(self):
        ok, why = gate._chk_card_no_quran(ctx([("card", "فلا تظلموا فيهن أنفسكم", 5)]))
        self.assertFalse(ok)

    def test_quote_card_passes(self):
        ok, why = gate._chk_card_no_quran(ctx([("card", "يقول ابن القيم: الذنوب جراحات", 3)]))
        self.assertTrue(ok, why)


if __name__ == "__main__":
    unittest.main()
