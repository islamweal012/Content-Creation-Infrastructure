"""كارت النهاية ممنوع فيه حديث — قفل انحدار (أمر main ٢١ ديسمبر ٢٠٢٦)."""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "python"))
import gate  # noqa: E402


def ctx(texts, platform="youtube"):
    return {"texts": texts, "platform": platform, "segments": []}


CLEAN = "مين محتاج يسمع ده؟ ابعته لحد بتحبه"


class TestEndcardHadith(unittest.TestCase):
    def test_clean_card_passes(self):
        ok, why = gate._chk_endcard(ctx([("endcard", CLEAN, "-")]))
        self.assertTrue(ok, why)

    def test_source_line_on_card_fails(self):
        ok, why = gate._chk_endcard(ctx([("endcard", CLEAN + " رواه البخاري", "-")]))
        self.assertFalse(ok)
        self.assertIn("رواه", why)

    def test_salawat_symbol_on_card_fails(self):
        ok, why = gate._chk_endcard(ctx([("endcard_text", "قال رسول الله ﷺ " + CLEAN, "-")]))
        self.assertFalse(ok)

    def test_full_salawat_phrase_on_card_fails(self):
        ok, why = gate._chk_endcard(ctx([("card_text", "صلى الله عليه وسلم " + CLEAN, "-")]))
        self.assertFalse(ok)

    def test_midvideo_hadith_card_not_flagged(self):
        # كارت الحديث وسط الفيديو (segment) مش كارت نهاية — ممنوع يترفض
        ok, why = gate._chk_endcard(ctx([("card", "كُلُّكُمْ رَاعٍ — رواه البخاري.", 3), ("endcard", CLEAN, "-")]))
        self.assertTrue(ok, why)

    def test_no_card_text_is_skipped(self):
        ok, _ = gate._chk_endcard(ctx([]))
        self.assertIsNone(ok)


if __name__ == "__main__":
    unittest.main()
