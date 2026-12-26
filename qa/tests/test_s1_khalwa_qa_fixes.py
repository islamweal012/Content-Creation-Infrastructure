"""Regression tests for the 4 s1-khalwa QA/visual audit fixes."""
from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))

from studio import identity as identity_mod  # noqa: E402
from studio import visual as vis  # noqa: E402


class TestS1KhalwaQAFixes(unittest.TestCase):
    def test_endcard_gold_bar_inside_gold_band_and_logo_absent(self):
        man = json.loads((REPO / "episodes/s1-khalwa/manifest.json").read_text(encoding="utf-8"))
        ident = identity_mod.load_identity(REPO, "esteglal", band_override=man["identity"]["caption_band"])
        fonts = vis.load_fonts(REPO, ident)
        _, logo_info = vis.verify_logo(REPO, ident=ident)
        self.assertEqual(logo_info.drawn_px, 150)
        self.assertTrue(logo_info.sha256.startswith("b9c855ce"))

        img, em = vis.endcard_image("tiktok", man, ident, fonts, state="before")
        self.assertFalse(em["logo"])
        gb_top, gb_bot = ident.endcard["gold_band"]
        rgb = img.convert("RGB")
        gold_ys = []
        for y in range(gb_top - 10, gb_bot + 11):
            hits = 0
            for x in range(200, 880):
                r, g, b = rgb.getpixel((x, y))
                if r > 140 and 90 < g < 230 and b < 130 and (r - b) > 60:
                    hits += 1
            if hits > 100:
                gold_ys.append(y)
        self.assertTrue(gold_ys, "Expected gold bar pixels inside gold_band")
        self.assertGreaterEqual(min(gold_ys), gb_top)
        self.assertLessEqual(max(gold_ys), gb_bot)

    def test_registry_gate_proof_modes_and_strict_rejects(self):
        csv_text = "\n".join([
            "md5,canonical,aliases,status,reason,date,basis,library_copy_date,verified_by,verified_at",
            "aaa111,clip_a.mp4,,ALLOW,ok,,eye,2026-12-26,,",
            "bbb222,clip_b.mp4,,ALLOW,راجعه: احمد · 2026-12-20,,,,,",
            "ccc333,clip_c.mp4,,ALLOW,ok,,,,islam,2026-12-26",
            "ddd444,clip_d.mp4,,ALLOW,ok,2026-12-20,unknown,,,",
            "eee555,clip_e.mp4,,ALLOW,ok,,,,,",
            "fff666,clip_f.mp4,,BLOCK,banned,,eye,2026-12-26,islam,2026-12-26",
        ]) + "\n"
        with tempfile.TemporaryDirectory() as td:
            p = Path(td) / "reg.csv"
            p.write_text(csv_text, encoding="utf-8")
            for cid in ("aaa111", "bbb222", "ccc333"):
                r = subprocess.run(
                    ["node", "qa/registry_gate.mjs", "--clips", cid, "--file", str(p)],
                    cwd=REPO, capture_output=True, text=True, check=False,
                )
                self.assertEqual(r.returncode, 0, f"{cid} should PASS: {r.stdout}{r.stderr}")
            for cid in ("ddd444", "eee555", "fff666", "missing999"):
                r = subprocess.run(
                    ["node", "qa/registry_gate.mjs", "--clips", cid, "--file", str(p)],
                    cwd=REPO, capture_output=True, text=True, check=False,
                )
                self.assertEqual(r.returncode, 1, f"{cid} should FAIL: {r.stdout}{r.stderr}")

    def test_tofu_no_deprecation_warning(self):
        r = subprocess.run(
            [sys.executable, "-W", "error::DeprecationWarning", "qa/tofu.py",
             "--font", "Library/fonts/ScheherazadeNew-Regular.ttf"],
            cwd=REPO, capture_output=True, text=True, check=False,
        )
        self.assertEqual(r.returncode, 0, f"tofu.py failed: {r.stdout}{r.stderr}")
        self.assertIn("PASS", r.stdout)

    def test_registry_sources_passes_on_main_csv(self):
        r = subprocess.run(
            ["node", "qa/registry_sources.mjs"],
            cwd=REPO, capture_output=True, text=True, check=False,
        )
        self.assertEqual(r.returncode, 0, f"registry_sources failed: {r.stdout}{r.stderr}")


if __name__ == "__main__":
    unittest.main()
