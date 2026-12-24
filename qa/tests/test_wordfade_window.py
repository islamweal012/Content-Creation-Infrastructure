# -*- coding: utf-8 -*-
"""تست حالة العدّ اللي بدايته جوه النافذة (باج ٢٤ ديسمبر ٢٠٢٦ تحت قرار ٤٥٧).

الحالة الحقيقية: كلمة بدأت عند ٢٫٨٨ ث (قبل نافذة ٣–٨ ث) + ٧ كلمات جوّه النافذة،
والبوابة كانت بتقول ٨ كلمات فالبند يفشل رغم إن الرندر سليم. العدّ الصح = ٧.
"""
import json
import os
import subprocess
import tempfile
import unittest

QA = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCRIPT = os.path.join(QA, 'wordfade.mjs')

W, H = 1080, 1920
BAND_Y, BAND_H = 1300, 80


def _box(x, w, t0, t1):
    return (f"drawbox=x={x}:y={BAND_Y}:w={w}:h={BAND_H}:color=white:t=fill:"
            f"enable='between(t,{t0},{t1})'")


class WindowCount(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix='wfw-win-')
        # ٨ كلمات: الأولى عند ٢٫٨٨ (قبل النافذة)، والباقي ٣٫٢ … ٦٫٢ (جوّه ٣–٨)
        starts = [2.88] + [3.2 + 0.5 * i for i in range(7)]
        self.tr = os.path.join(self.tmp, 'words.json')
        with open(self.tr, 'w', encoding='utf-8') as fh:
            json.dump({"words": [{"word": f"ك{i+1}", "start": s} for i, s in enumerate(starts)]}, fh, ensure_ascii=False)
        # الرندر: كلمة جديدة بتظهر مع كل بداية من الـ٧ اللي جوّه النافذة
        boxes = [_box(60 + 120 * i, 100, starts[i + 1], 7.8) for i in range(7)]
        self.video = os.path.join(self.tmp, 'words.mp4')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi',
                        '-i', f'color=c=black:s={W}x{H}:d=8:r=12', '-vf', ','.join(boxes),
                        '-pix_fmt', 'yuv420p', '-t', '8', self.video],
                       check=True, capture_output=True, timeout=180)

    def test_intersecting_word_not_counted(self):
        # البوابة كانت بتمرّر ٨ (الكلمة اللي بدايتها ٢٫٨٨ متقاطعة) — المفروض العدّ ٧
        r = subprocess.run(['node', SCRIPT, '--video', self.video, '--words', '8',
                            '--from', '3', '--to', '8', '--transcript', self.tr],
                           capture_output=True, text=True, timeout=180)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn('7 كلمة في النافذة', r.stdout)


if __name__ == '__main__':
    unittest.main()
