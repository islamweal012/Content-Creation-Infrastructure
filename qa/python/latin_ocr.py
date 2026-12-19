#!/usr/bin/env python3
"""كشف النص اللاتيني المقروء في كليب — OCR على عدة فريمات.

الاستخدام:
    python3 latin_ocr.py VIDEO [VIDEO ...]
    python3 latin_ocr.py --frames 5 --minlen 3 --conf 40 VIDEO

لكل فريم: بيكبّر الصورة لعرض 1600، بيحوّلها رمادي، بيشغّل tesseract (psm 11 = نص متفرق)،
وبيطبع كل كلمة لاتينية من ٣ حروف أو أكتر بثقة >= conf.
كود الخروج: 1 لو فيه أي كلمة لاتينية في أي فريم (يعني مرفوض)، 0 لو نضيف.

ملاحظة: العربي مش بيتقرا هنا (اللغة eng بس متسطبة)، فالحروف العربية مش هتطلع كضجيج.
الزخرفة المعمارية العربية مش هتتقرا كلمات لاتينية.
"""
import argparse, json, os, re, subprocess, sys, tempfile

LAT = re.compile(r'[A-Za-z]{3,}')
# كلمات إنجليزي شائعة بتطلع من ضجيج الفيديو (مش نص حقيقي)
NOISE = {
    'THE', 'AND', 'FOR', 'YOU', 'ARE', 'NOT', 'BUT', 'ALL', 'CAN', 'HAS', 'WAS',
}


def frames(video, n):
    dur = float(subprocess.run(
        ['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', video],
        capture_output=True, text=True).stdout or 0)
    if not dur:
        return []
    out = []
    for i in range(n):
        f = (i + 0.5) / n
        p = os.path.join(tempfile.mkdtemp(), f'f{i}.png')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(dur * f), '-i', video,
                        '-frames:v', '1', '-vf', 'scale=1600:-1', p], check=False)
        if os.path.exists(p):
            out.append((round(dur * f, 2), p))
    return out


def ocr(png, conf, minlen):
    r = subprocess.run(['tesseract', png, 'stdout', '-l', 'eng', '--psm', '11', 'tsv'],
                       capture_output=True, text=True)
    hits = []
    for line in r.stdout.splitlines()[1:]:
        c = line.split('\t')
        if len(c) < 12:
            continue
        try:
            cf = float(c[10])
        except ValueError:
            continue
        txt = c[11].strip()
        if cf >= conf and LAT.fullmatch(txt) and len(txt) >= minlen and txt.upper() not in NOISE:
            hits.append((txt, round(cf)))
    return hits


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('videos', nargs='+')
    ap.add_argument('--frames', type=int, default=5)
    ap.add_argument('--conf', type=float, default=40)
    ap.add_argument('--minlen', type=int, default=3)
    ap.add_argument('--json', action='store_true')
    a = ap.parse_args()

    report = {}
    dirty = 0
    for v in a.videos:
        per = []
        for t, png in frames(v, a.frames):
            h = ocr(png, a.conf, a.minlen)
            if h:
                per.append({'t': t, 'words': h})
        report[os.path.basename(v)] = per
        if per:
            dirty += 1
        if not a.json:
            if per:
                print(f'✘ {os.path.basename(v)} — نص لاتيني:')
                for f in per:
                    print(f'    {f["t"]}s: ' + ', '.join(f'{w} ({c})' for w, c in f['words'][:8]))
            else:
                print(f'✔ {os.path.basename(v)} — نضيف')
    if a.json:
        print(json.dumps(report, ensure_ascii=False, indent=1))
    sys.exit(1 if dirty else 0)


if __name__ == '__main__':
    main()
