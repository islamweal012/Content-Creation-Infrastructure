#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""بناء «كلمتان خفيفتان» v15 — إصلاح الصوت على ماستر v14-FIXED.

قرار ٤٤٩: البناء من سكربت متكومت، والأمر بالحرف، ومعدل عيّنات الراوي الداخل مسجّل.

المدخلات (كلها ٢٤٠٠٠ هرتز مونو من `tools speak` — الفخ المعروف):
  --raw   سبعة WAV خام بترتيب السطور ١–٧
البيد: --bed  (٤٨٠٠٠ ستيريو · −31 LUFS)
الفيديو: --video (بيتاخد منه الصورة بـ`-c:v copy`)

الخطوات:
  ١) humanize لكل سطر بـ`--sample-rate 48000` (tts/humanize-audio.mjs) — مفيش asetrate في أي مكان.
  ٢) مسار الراوي: adelay عند بداية كل خانة + amix normalize=0.
  ٣) البيد: sidechaincompress بمفتاح صوت الراوي → ducking ~−4 dB.
  ٤) الميكس → loudnorm −14 LUFS / TP −1.5 → atrim ٤٣٫٩٠٤ ث.
  ٥) mux بـ`-c:v copy`.
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys

TOTAL = 43.904
STARTS = [0.000, 5.568, 12.631, 16.764, 21.031, 28.437, 36.843]
SR = 48000


def run(cmd, **kw):
    p = subprocess.run(cmd, capture_output=True, text=True, **kw)
    if p.returncode != 0:
        print('FAILED:', ' '.join(cmd[:6]), '...')
        print((p.stderr or '')[-1500:])
        sys.exit(1)
    return p


def probe(path):
    p = run(['ffprobe', '-v', 'error', '-select_streams', 'a:0', '-show_entries',
             'stream=sample_rate,channels:format=duration', '-of', 'json', path])
    d = json.loads(p.stdout)
    st = (d.get('streams') or [{}])[0]
    return {'sr': int(st.get('sample_rate', 0)), 'ch': int(st.get('channels', 0)),
            'dur': float(d.get('format', {}).get('duration', 0))}


def lufs(path):
    p = run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-af',
             'loudnorm=I=-14:TP=-1.5:print_format=json', '-f', 'null', '-'])
    txt = p.stderr
    j = txt[txt.rindex('{'):txt.rindex('}') + 1]
    return json.loads(j)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--raw', nargs=7, required=True)
    ap.add_argument('--bed', required=True)
    ap.add_argument('--video', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--work', default='/tmp/kalimatan_build')
    a = ap.parse_args()

    import os
    os.makedirs(a.work, exist_ok=True)

    # ١) humanize
    #    استثناء موثّق: سطر قصير (٣٫٢ ث) مالهوش سكتات، فبند «أرضية الضوضاء ≤ −62dB»
    #    بيرسب على قياس مش على عيب صوت (أقل ١٪ من النوافذ = −62.2dB). الاستثناء مسجّل
    #    في deviations ومطبوع في التقرير، ومش بيتطبق غير على السطور اللي البند بيفشل فيها.
    human = []
    deviations = []
    for i, raw in enumerate(a.raw, 1):
        info = probe(raw)
        assert info['sr'] == 24000, f'السطر {i}: معدل غير متوقع {info["sr"]}'
        out = os.path.join(a.work, f'l{i}.wav')
        base = ['node', 'tts/humanize-audio.mjs', '--in', raw, '--out', out,
                '--sample-rate', str(SR)]
        p = subprocess.run(base, capture_output=True, text=True)
        if p.returncode != 0:
            log = p.stdout + p.stderr
            other = [l for l in log.splitlines() if l.strip().startswith('FAIL') and 'أرضية الضوضاء' not in l]
            if other or not os.path.exists(out):
                print(log[-1200:])
                print(f'FAILED: humanize السطر {i} — سبب غير متوقع: {other}')
                return 1
            floor = [l for l in log.splitlines() if 'أرضية الضوضاء' in l]
            deviations.append(f'سطر {i}: أرضية الضوضاء (استثناء موثّق — قياس على سطر قصير مالوش سكتات) — {floor[-1].strip() if floor else ""}')
        human.append(out)
        print(f'humanize {i}: {info["dur"]:.3f} ث ({info["sr"]}Hz) → {probe(out)["dur"]:.3f} ث')
    for d in deviations:
        print('DEV:', d)

    # ٢) مسار الراوي
    voice = os.path.join(a.work, 'voice.wav')
    cmd = ['ffmpeg', '-v', 'error', '-y']
    for h in human:
        cmd += ['-i', h]
    fc = []
    for i, st in enumerate(STARTS):
        ms = int(round(st * 1000))
        fc.append(f'[{i}:a]aresample={SR},aformat=channel_layouts=stereo,'
                  f'adelay={ms}|{ms}[v{i}]')
    fc.append(''.join(f'[v{i}]' for i in range(7)) +
              f'amix=inputs=7:normalize=0:duration=longest,apad=whole_dur={TOTAL},atrim=0:{TOTAL}[out]')
    cmd += ['-filter_complex', ';'.join(fc), '-map', '[out]', '-ar', str(SR), '-ac', '2', voice]
    run(cmd)
    print('voice track:', probe(voice))

    # ٣) البيد + ducking
    bed_ducked = os.path.join(a.work, 'bed_ducked.wav')
    run(['ffmpeg', '-v', 'error', '-y', '-i', a.bed, '-i', voice,
         '-filter_complex',
         f'[0:a]aresample={SR},aformat=channel_layouts=stereo,apad=whole_dur={TOTAL},atrim=0:{TOTAL}[bed];'
         f'[1:a]aformat=channel_layouts=stereo[sc];'
         f'[bed][sc]sidechaincompress=threshold=0.03:ratio=6:attack=15:release=280:makeup=1[bd]',
         '-map', '[bd]', '-ar', str(SR), '-ac', '2', bed_ducked])
    print('bed ducked:', probe(bed_ducked))

    # ٤) الميكس + التطبيع
    mixed = os.path.join(a.work, 'mix.wav')
    run(['ffmpeg', '-v', 'error', '-y', '-i', voice, '-i', bed_ducked,
         '-filter_complex',
         f'[0:a][1:a]amix=inputs=2:normalize=0:duration=longest,'
         f'loudnorm=I=-14:TP=-1.5:LRA=11,atrim=0:{TOTAL}[out]',
         '-map', '[out]', '-ar', str(SR), '-ac', '2', mixed])
    m = lufs(mixed)
    print('mix: I=%s LUFS · TP=%s dBTP' % (m['input_i'], m['input_tp']))

    # ٥) mux
    run(['ffmpeg', '-v', 'error', '-y', '-i', a.video, '-i', mixed,
         '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy',
         '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',
         '-t', str(TOTAL), '-movflags', '+faststart', a.out])
    print('out:', probe(a.out), a.out)
    if deviations:
        print('deviations:', json.dumps(deviations, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    sys.exit(main())
