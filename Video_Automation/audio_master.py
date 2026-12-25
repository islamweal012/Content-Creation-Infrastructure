#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""تسوية الصوت بالقياس — loudnorm مرورين + True Peak، جوه الباني (مش ميكس بالسمع).

الهدف الافتراضي: −١٤٫٠ LUFS ±٠٫٣ · **TP هدف −١٫٨ dBTP** (قرار ٣٤٦) · **سقف البوابة −١٫٥ dBTP** (قرار ٣٠٥) · LRA ١١.

الاستخدام:
    python3 Video_Automation/audio_master.py --in mix.wav --out master.m4a
    python3 Video_Automation/audio_master.py --in mix.wav --out master.wav --i -14 --tp -1.8 --gate-tp -1.5
    python3 Video_Automation/audio_master.py --verify master.m4a      # قياس بس

الطريقة:
  مرور ١: قياس (input_i · input_tp · input_lra · thresh · offset) بـffmpeg loudnorm print_format=json.
  مرور ٢: نفس الفلتر بالقيم المقاسة + linear=true (تعديل خطي، مش ضغط ديناميكي) على 48kHz.
  تحقق: إعادة قياس المخرج — لو |LUFS + 14| > 0.3 أو TP > سقف البوابة (−1.5 افتراضيًا) → exit 1 (ممنوع التسليم).
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys

FFMPEG = shutil.which("ffmpeg") or "ffmpeg"


def measure(path: str, i: float, tp: float, lra: float) -> dict:
    """مرور القياس — بيرجع قيم loudnorm المقاسة."""
    cmd = [FFMPEG, "-hide_banner", "-nostats", "-i", path, "-af",
           f"loudnorm=I={i}:TP={tp}:LRA={lra}:print_format=json", "-f", "null", "-"]
    p = subprocess.run(cmd, capture_output=True, text=True)
    if p.returncode != 0:
        raise RuntimeError(f"ffmpeg فشل في القياس: {p.stderr.strip()[:400]}")
    txt = p.stderr
    m = re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", txt, re.S)
    if not m:
        raise RuntimeError("مفيش JSON من loudnorm في مخرجات ffmpeg")
    d = json.loads(m.group(0))
    return {
        "lufs": float(d["input_i"]), "tp": float(d["input_tp"]), "lra": float(d["input_lra"]),
        "thresh": float(d["input_thresh"]), "offset": float(d["target_offset"]),
    }


def apply_two_pass(src: str, dst: str, i: float, tp: float, lra: float) -> dict:
    """مرور ١ قياس + مرور ٢ تعديل خطي، وبعدها تحقق على المخرج."""
    m = measure(src, i, tp, lra)
    af = (f"loudnorm=I={i}:TP={tp}:LRA={lra}"
          f":measured_I={m['lufs']}:measured_TP={m['tp']}:measured_LRA={m['lra']}"
          f":measured_thresh={m['thresh']}:offset={m['offset']}:linear=true")
    cmd = [FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", src,
           "-af", af, "-ar", "48000", "-c:a", "aac", "-b:a", "256k", dst]
    p = subprocess.run(cmd, capture_output=True, text=True)
    if p.returncode != 0:
        raise RuntimeError(f"ffmpeg فشل في التعديل: {p.stderr.strip()[:400]}")
    out = measure(dst, i, tp, lra)
    return {"before": m, "after": out}


def verdict(after: dict, i: float, tp: float, tol: float = 0.3, gate_tp: float = -1.5) -> tuple[bool, list[str]]:
    msgs = []
    ok = True
    if abs(after["lufs"] - i) > tol:
        ok = False
        msgs.append(f"FAIL  الجهارة {after['lufs']:.1f} LUFS بره الهدف {i} ±{tol}")
    else:
        msgs.append(f"PASS  الجهارة {after['lufs']:.1f} LUFS (الهدف {i} ±{tol})")
    # الهدف (tp) وسقف البوابة (gate_tp) حاجتين مختلفتين — قرار ٣٤٦ (هدف −١٫٨) و٣٠٥ (سقف −١٫٥)
    if after["tp"] > gate_tp:
        ok = False
        msgs.append(f"FAIL  True Peak {after['tp']:.1f} dBTP أعلى من سقف البوابة {gate_tp}")
    else:
        msgs.append(f"PASS  True Peak {after['tp']:.1f} dBTP (الهدف {tp} · سقف البوابة {gate_tp})")
    return ok, msgs


def main() -> int:
    ap = argparse.ArgumentParser(description="تسوية الصوت مرورين + true peak")
    ap.add_argument("--in", dest="src", help="ملف الصوت الداخل (الميكس)")
    ap.add_argument("--out", dest="dst", help="ملف الصوت الخارج (الماستر)")
    ap.add_argument("--verify", help="قياس ملف بس (من غير تعديل)")
    ap.add_argument("--i", type=float, default=-14.0, help="الجهارة الهدف LUFS (افتراضي −١٤٫٠)")
    ap.add_argument("--tp", type=float, default=-1.8, help="هدف True Peak (افتراضي −١٫٨ — قرار ٣٤٦)")
    ap.add_argument("--gate-tp", type=float, default=-1.5, help="سقف البوابة للـTrue Peak (افتراضي −١٫٥ — قرار ٣٠٥)")
    ap.add_argument("--lra", type=float, default=11.0, help="مدى الجهارة (افتراضي ١١)")
    ap.add_argument("--tol", type=float, default=0.3, help="سماحية الجهارة (افتراضي ٠٫٣)")
    a = ap.parse_args()

    if a.verify:
        m = measure(a.verify, a.i, a.tp, a.lra)
        ok, msgs = verdict(m, a.i, a.tp, a.tol, a.gate_tp)
        print(f"قياس {a.verify}: {m['lufs']:.1f} LUFS · TP {m['tp']:.1f} dBTP · LRA {m['lra']:.1f}")
        for s in msgs:
            print(s)
        return 0 if ok else 1

    if not a.src or not a.dst:
        ap.error("لازم --in و --out (أو --verify <ملف>)")

    r = apply_two_pass(a.src, a.dst, a.i, a.tp, a.lra)
    b, af = r["before"], r["after"]
    print(f"قبل:  {b['lufs']:.1f} LUFS · TP {b['tp']:.1f} dBTP · LRA {b['lra']:.1f}")
    print(f"بعد:  {af['lufs']:.1f} LUFS · TP {af['tp']:.1f} dBTP · LRA {af['lra']:.1f}")
    ok, msgs = verdict(af, a.i, a.tp, a.tol, a.gate_tp)
    for s in msgs:
        print(s)
    if not ok:
        print("المخرج مش مطابق للمعيار — ممنوع التسليم", file=sys.stderr)
        return 1
    print(f"تم: {a.dst}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
