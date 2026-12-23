#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""قياس median F0 (التردد الأساسي) لصوت الفيديو — لحارس بوابة «صوت بسرعة الضعف».

بيستخدم autocorrelation على فريمات ٤٠ مللي (خطوة ٢٠ مللي) بعد تحويل لإشارة ١٦ كيلوهرتز أحادية.
بيرجع JSON: {"median_f0": float|null, "median_raw": float|null, "octave_fixed": int,
             "voiced": int, "frames": int, "seconds": float}
median_raw = الوسيط قبل تصحيح الأوكتاف · octave_fixed = عدد الفريمات اللي اتصحّحت.

الاستخدام:
    python3 qa/f0_median.py --video master.mp4
    python3 qa/f0_median.py --video master.mp4 --min 85 --max 180    # بيرجع exit 1 لو بره النطاق (الحد الأدنى اتوسّع من ١٠٠ لـ٨٥ — ٢٤ ديسمبر ٢٠٢٦)

السبب: «كلمتان خفيفتان» (٢٢ ديسمبر ٢٠٢٦) نزل بصوت مضروب ×٢ (median F0 ≈ ٢٩١ هرتز بدل ~١٣٠)
وعدّى البوابة لأنها كانت بتقيس الجهارة والـTrue Peak بس.
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys

SR = 16000
FRAME = int(SR * 0.040)   # ٤٠ مللي
HOP = int(SR * 0.020)     # ٢٠ مللي
F0_MIN, F0_MAX = 60.0, 400.0


def decode(video: str) -> list[float]:
    cmd = [
        "ffmpeg", "-hide_banner", "-nostats", "-loglevel", "error",
        "-i", video, "-vn", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-",
    ]
    p = subprocess.run(cmd, capture_output=True)
    if p.returncode != 0:
        raise RuntimeError("ffmpeg فشل: " + p.stderr.decode("utf-8", "replace")[:300])
    raw = p.stdout
    try:
        import numpy as np  # type: ignore
        return np.frombuffer(raw, dtype="<f4").astype("float64")
    except Exception:
        import array
        a = array.array("f")
        a.frombytes(raw)
        return a


def median_f0(x) -> dict:
    try:
        import numpy as np  # type: ignore
    except Exception as exc:  # pragma: no cover
        raise RuntimeError("numpy مش متاح: " + str(exc))

    n = len(x)
    if n < FRAME * 2:
        return {"median_f0": None, "voiced": 0, "frames": 0, "seconds": n / SR}
    lag_min = int(SR / F0_MAX)
    lag_max = int(SR / F0_MIN)
    f0s = []
    frames = 0
    # حد الطاقة: مطلق (-40 dBFS) أو p90 − ١٢ dB — الأعلى.
    # السبب: نشيد خلفي على −31 LUFS بيرفع الفريمات الهادية فوق الحد المطلق
    # فكان بيتقاس بدل الراوي (٢٥٠ هرتز بدل ١٤٧ على ميكس سليم).
    all_rms = []
    for start in range(0, n - FRAME, HOP):
        fr = x[start:start + FRAME]
        all_rms.append(float(np.sqrt(np.mean(fr * fr))))
    pos = [v for v in all_rms if v > 0]
    thr = 0.01
    if pos:
        thr = max(thr, float(np.percentile(pos, 90)) * 10 ** (-12 / 20))
    for idx, start in enumerate(range(0, n - FRAME, HOP)):
        frames += 1
        fr = x[start:start + FRAME]
        rms = all_rms[idx]
        if rms < thr:           # صمت / نشيد خلفي واطي / كلام واطي جداً
            continue
        fr = fr - float(np.mean(fr))
        ac = np.correlate(fr, fr, mode="full")[FRAME - 1:]
        if ac[0] <= 0:
            continue
        ac = ac / ac[0]
        seg = ac[lag_min:lag_max]
        if len(seg) == 0:
            continue
        k = int(np.argmax(seg))
        peak = float(seg[k])
        if peak < 0.30:          # مفيش دورية واضحة (ضوضاء)
            continue
        lag = k + lag_min
        if lag <= 0:
            continue
        f0s.append(SR / lag)
    # ── تصحيح أوكتاف (قرار ٤٤٩): المقدّر بيطلع فريمات عند ضعف التردد الحقيقي
    #    (نشيد/نفَس/ضوضاء دورية) فبتشد الوسيط لفوق. مقاس على ماستر سليم: ٥٤ فريم
    #    عند ٣٥٠–٤٠٠ هرتز و١٤٩ عند ٢٠٠–٢٥٠ — الوسيط طلع ١٧٧٫٨ والحقيقي ~١٤٠.
    #    القاعدة: أي فريم > ١٫٦ × الوسيط الأولي يتقسم على ٢، بحد أقصى مرتين.
    raw = float(np.median(f0s)) if f0s else None
    fixed_n = 0
    if raw is not None and raw > 0:
        corrected = []
        for f in f0s:
            k = 0
            while f > 1.6 * raw and k < 2:
                f = f / 2.0
                k += 1
            if k:
                fixed_n += 1
            corrected.append(f)
        f0s = corrected
    med = float(np.median(f0s)) if f0s else None
    return {"median_f0": (round(med, 1) if med is not None else None),
            "median_raw": (round(raw, 1) if raw is not None else None),
            "octave_fixed": fixed_n,
            "voiced": len(f0s), "frames": frames, "seconds": round(n / SR, 3)}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--video", required=True)
    # الحدود الافتراضية جوّه الكود نفسه (٨٥–١٨٠) — مش في التعليق بس
    ap.add_argument("--min", type=float, default=85.0)
    ap.add_argument("--max", type=float, default=180.0)
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    try:
        r = median_f0(decode(a.video))
    except Exception as exc:
        print(json.dumps({"error": str(exc)[:300]}, ensure_ascii=False))
        return 2
    if a.json or a.min is not None:
        print(json.dumps(r, ensure_ascii=False))
    else:
        print(json.dumps(r, ensure_ascii=False))
    if a.min is not None and a.max is not None:
        med = r.get("median_f0")
        if med is None:
            return 1
        return 0 if a.min <= med <= a.max else 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
