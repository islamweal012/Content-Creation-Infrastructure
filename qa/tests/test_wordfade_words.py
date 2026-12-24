# -*- coding: utf-8 -*-
"""اختبارات قياس بند «كلمة-كلمة» بعد إصلاح ٢٤ ديسمبر ٢٠٢٦ (قرار ٤٥٧).

القياس المعتمد بقى: بصمة أعمدة لكل كلمة من word_timestamps، ومقارنة التغيّرات اللي
ظهرت فعلًا في الرندر بالتغيّرات المتوقعة. الاختبارات دي بتبني فيديوهين صناعيين:
  (أ) الكلمات بتظهر واحدة ورا التانية  ⇒ PASS
  (ب) كل الكلمات ظهرت مرة واحدة      ⇒ FAIL (مفيش ظهور كلمة-كلمة)
و(ج) من غير تفريغ ⇒ المسار القديم، مش الفحص المعتمد.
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


def build_video(path, boxes):
    vf = ','.join(boxes)
    subprocess.run([
        'ffmpeg', '-v', 'error', '-y',
        '-f', 'lavfi', '-i', f'color=c=black:s={W}x{H}:d=5:r=12',
        '-vf', vf, '-pix_fmt', 'yuv420p', '-t', '5', path,
    ], check=True, capture_output=True, timeout=180)


def run(args):
    return subprocess.run(['node', SCRIPT] + args, capture_output=True, text=True, timeout=180)


class WordByWord(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix='wfw-')
        cls.seq = os.path.join(cls.tmp, 'seq.mp4')      # كلمة-كلمة
        cls.all = os.path.join(cls.tmp, 'all.mp4')      # كلهم مرة واحدة
        build_video(cls.seq, [_box(100, 200, 1, 4.5), _box(350, 300, 2, 4.5), _box(700, 250, 3, 4.5)])
        build_video(cls.all, [_box(100, 200, 1, 4.5), _box(350, 300, 1, 4.5), _box(700, 250, 1, 4.5)])
        cls.tr = os.path.join(cls.tmp, 'words.json')
        with open(cls.tr, 'w', encoding='utf-8') as fh:
            json.dump({"words": [{"word": "في", "start": 1.0},
                                 {"word": "من", "start": 2.0},
                                 {"word": "الله", "start": 3.0}]}, fh, ensure_ascii=False)

    def test_sequential_words_pass(self):
        r = run(['--video', self.seq, '--words', '3', '--from', '0.5', '--to', '4.5', '--transcript', self.tr])
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn('PASS', r.stdout)

    def test_all_at_once_fails(self):
        r = run(['--video', self.all, '--words', '3', '--from', '0.5', '--to', '4.5', '--transcript', self.tr])
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
        self.assertIn('FAIL', r.stdout)

    def test_without_transcript_uses_old_path(self):
        r = run(['--video', self.seq, '--words', '3', '--from', '0.5', '--to', '4.5'])
        self.assertIn('قياس قديم', r.stdout)


if __name__ == '__main__':
    unittest.main()
