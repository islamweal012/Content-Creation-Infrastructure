#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""ماستر الصوت — كسب **محسوب** + ليمِتر سريع، بقياس مزدوج (loudnorm + ebur128).

**الطريقة (بأمر main ٢٥ ديسمبر ٢٠٢٦):**
1. قياس الدخل: `input_i` · `input_tp` · `input_lra` من loudnorm، و`ebur128` مستقل للتأكيد.
2. الكسب **حسابي**: `gain = target_lufs − input_i` — مرة واحدة، مش حلقة.
3. ليمِتر صريح بعد الكسب. **السر في الـrelease:** ليمِتر بـrelease ٥٠ms بيسحب ~١dB جهارة
   من الصوت ده لأن كل قمة بتحبس اللي بعدها، والصوت أصلاً مضغوط (LRA ٣٫٦).
   بـattack ٠٫٥ms وrelease ٢ms وceil −٢٫٠dBFS: خفض القمم ٣٫٨٨dB والجهارة **−١٤٫٠٠** وLRA **٣٫٧**.
4. تصحيح واحد مقيس بس لو المخرج طلع برة المدى بعد الليمِتر.

**حدود القبول الأربعة (كلهم لازم يتحققوا عشان PASS):**
TP ≤ −١٫٥ · I بين −١٤٫٣ و−١٣٫٧ · خفض القمم ≤ ٤dB · LRA ≥ ٢٫٥.
أي واحد يفشل → REVIEW مع السبب، مفيش PASS ولا اختيار من دماغ الباني.
"""
from __future__ import annotations

import json
import re
import subprocess
from dataclasses import dataclass
from pathlib import Path

TARGET_LUFS = -14.0
TARGET_TP = -1.8
GATE_TP = -1.5
LUFS_MIN, LUFS_MAX = -14.3, -13.7
MAX_PEAK_REDUCTION = 4.0
MIN_LRA = 2.5
CEILING_DB = -2.0
ATTACK_MS = 0.5
RELEASE_MS = 2.0
METHOD = "analytic-gain+fast-limiter(0.5ms/2ms, ceil -2.0)"


@dataclass
class Measure:
    lufs: float
    tp: float
    lra: float
    thresh: float = 0.0


def measure(path: Path) -> Measure:
    """loudnorm — بيرجع input_i/input_tp/input_lra/input_thresh."""
    out = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af",
                          f"loudnorm=I={TARGET_LUFS}:TP={TARGET_TP}:LRA=11:print_format=json",
                          "-f", "null", "-"], capture_output=True, text=True).stderr
    m = re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", out, re.S)
    if not m:
        raise RuntimeError("loudnorm مارجعش JSON من القياس")
    d = json.loads(m.group(0))
    return Measure(float(d["input_i"]), float(d["input_tp"]), float(d["input_lra"]),
                   float(d["input_thresh"]))


def ebur128(path: Path) -> Measure:
    """قياس مستقل — ebur128 (I · LRA · true peak) للتأكيد المزدوج."""
    out = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path),
                          "-af", "ebur128=peak=true", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    tail = out[out.rfind("Summary:"):]
    i = re.search(r"I:\s*(-?[\d.]+) LUFS", tail)
    lra = re.search(r"LRA:\s*(-?[\d.]+) LU", tail)
    tp = re.search(r"True peak:\s*Peak:\s*(-?[\d.]+) dBFS", tail)
    return Measure(float(i.group(1)) if i else float("nan"),
                   float(tp.group(1)) if tp else float("nan"),
                   float(lra.group(1)) if lra else float("nan"))


def _render(src: Path, dst: Path, gain_db: float) -> None:
    af = (f"volume={gain_db:.2f}dB,"
          f"alimiter=limit={10 ** (CEILING_DB / 20):.4f}"
          f":attack={ATTACK_MS}:release={RELEASE_MS}:level=0")
    r = subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-af", af,
                        "-ar", "48000", "-ac", "1", "-c:a", "aac", "-b:a", "256k", str(dst)],
                       capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(f"الماستر فشل: {(r.stderr or '')[:400]}")


def master(src: Path, dst: Path, target_lufs: float = TARGET_LUFS,
           gate_tp: float = GATE_TP) -> dict:
    before = measure(src)
    before_ebur = ebur128(src)
    gain = round(target_lufs - before.lufs, 2)
    tp_after_gain = round(before.tp + gain, 2)

    _render(src, dst, gain)
    after = ebur128(dst)
    corrected = False
    # تصحيح واحد مقيس لو المخرج برة المدى (مش حلقة)
    if not (LUFS_MIN <= after.lufs <= LUFS_MAX):
        gain = round(gain + (target_lufs - after.lufs), 2)
        _render(src, dst, gain)
        after = ebur128(dst)
        corrected = True

    ln_after = measure(dst)
    peak_reduction = round(tp_after_gain - after.tp, 2)
    checks = {
        "tp_ok": after.tp <= gate_tp,
        "lufs_ok": LUFS_MIN <= after.lufs <= LUFS_MAX,
        "peak_reduction_ok": peak_reduction <= MAX_PEAK_REDUCTION,
        "lra_ok": after.lra >= MIN_LRA,
    }
    why = []
    if not checks["tp_ok"]:
        why.append(f"TP {after.tp:.2f} فوق سقف البوابة {gate_tp}")
    if not checks["lufs_ok"]:
        why.append(f"الجهارة {after.lufs:.2f} بره [{LUFS_MIN}, {LUFS_MAX}]")
    if not checks["peak_reduction_ok"]:
        why.append(f"خفض القمم {peak_reduction:.2f}dB > {MAX_PEAK_REDUCTION}dB")
    if not checks["lra_ok"]:
        why.append(f"LRA {after.lra:.1f} نزل تحت {MIN_LRA} (الأصل {before.lra:.1f})")

    return {
        "method": METHOD,
        "input_i": before.lufs, "input_tp": before.tp, "input_lra": before.lra,
        "input_thresh": before.thresh,
        "input_i_ebur": before_ebur.lufs,
        "gain_db": gain, "tp_after_gain": tp_after_gain,
        "limiter": {"ceiling_db": CEILING_DB, "attack_ms": ATTACK_MS, "release_ms": RELEASE_MS},
        "output_i": after.lufs, "output_tp": after.tp, "output_lra": after.lra,
        "output_i_loudnorm": ln_after.lufs,
        "peak_reduction_db": peak_reduction,
        "corrected_once": corrected,
        "before": {"lufs": before.lufs, "tp": before.tp, "lra": before.lra},
        "after": {"lufs": after.lufs, "tp": after.tp, "lra": after.lra},
        "target": {"lufs": target_lufs, "range": [LUFS_MIN, LUFS_MAX],
                   "tp": TARGET_TP, "gate_tp": gate_tp, "max_peak_reduction": MAX_PEAK_REDUCTION,
                   "min_lra": MIN_LRA},
        "checks": checks,
        "verdict": "PASS" if all(checks.values()) else "REVIEW",
        "why": " · ".join(why),
    }
