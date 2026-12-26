#!/usr/bin/env python3
"""اختبار وقفة الكابشن — قرار اسلام ٢٦ ديسمبر ٢٠٢٦.

القاعدة: أي وقفة ≥ pause_break_s (افتراضي ٠٫٤٥ث) بتفتح سطر جديد قبل الكلمة اللي بعدها.
الحالة المرجعية: «وَسَلَّمَ:» بيقف لوحده قبل «كُلُّ» بعد وقفة المتن.

التشغيل: python3 qa/caption_pause_selftest.py   (كود خروج ٠ = PASS)
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from studio.timeline import _chunk_words  # noqa: E402

W = lambda t, s, e: {"t": t, "s": s, "e": e}  # noqa: E731
fails = []


def check(name, got, want):
    ok = got == want
    print(("PASS  " if ok else "FAIL  ") + name)
    if not ok:
        print(f"      متوقع: {want}")
        print(f"      طلع  : {got}")
        fails.append(name)


# ١) وقفة المتن: «وَسَلَّمَ:» لوحده، و«كُلُّ» سطر جديد بعد الوقفة
words = [
    W("قال", 10.00, 10.30), W("رسول", 10.30, 10.62), W("الله", 10.62, 10.90),
    W("صلى", 10.90, 11.15), W("الله", 11.15, 11.40), W("عليه", 11.40, 11.66),
    W("وَسَلَّمَ:", 11.66, 12.10),
    W("كُلُّ", 14.30, 14.55), W("خطوة", 14.55, 14.90), W("أجر", 14.90, 15.20),
]
got = [[g["t"] for g in c] for c in _chunk_words(words, 4, 22, 0.45)]
check("وقفة ٢٫٢ث بتكسّر قبل «كُلُّ»",
      [[c[-1] for c in got], [c[0] for c in got]],
      [["صلى", "وَسَلَّمَ:", "أجر"], ["قال", "الله", "كُلُّ"]])
# الشرط الحقيقي: «وَسَلَّمَ:» آخر كلمة في سطرها و«كُلُّ» أول كلمة في السطر اللي بعده
idx_ws = next(i for i, c in enumerate(got) if c[-1] == "وَسَلَّمَ:")
check("«كُلُّ» بتبدأ سطر جديد بعد «وَسَلَّمَ:»",
      got[idx_ws + 1][0], "كُلُّ")

# ٢) مفيش وقفة: نفس التقسيم القديم بالعدد/الحروف
flat = [W(f"ك{i}", i * 0.30, i * 0.30 + 0.25) for i in range(9)]
got2 = [[g["t"] for g in c] for c in _chunk_words(flat, 3, 22, 0.45)]
check("بدون وقفات: ٣ كلمات للسطر", [len(c) for c in got2], [3, 3, 3])

# ٣) وقفة صغيرة (٠٫٢ث) مش بتكسّر
small = [W("أ", 0.0, 0.2), W("ب", 0.4, 0.6), W("ج", 0.8, 1.0)]
got3 = [[g["t"] for g in c] for c in _chunk_words(small, 4, 22, 0.45)]
check("وقفة ٠٫٢ث مش بتكسّر", got3, [["أ", "ب", "ج"]])

# ٤) حد الحروف لسه شغال
longw = [W("كلمةطويلة", 0.0, 0.3), W("كلمةطويلة", 0.3, 0.6), W("كلمةطويلة", 0.6, 0.9)]
got4 = [[g["t"] for g in c] for c in _chunk_words(longw, 4, 22, 0.45)]
check("حد الحروف ٢٢ لسه بيكسّر", [len(c) for c in got4], [2, 1])

print()
print(("كل الاختبارات عدّت ✓" if not fails else f"{len(fails)} فشل: " + ", ".join(fails)))
sys.exit(0 if not fails else 1)
