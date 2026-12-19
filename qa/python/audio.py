#!/usr/bin/env python3
"""فحص الصوت: آلات/إيقاع + تشبّع + صدى.

مبدأ: القرار آلي وتقديري — بيتسجل بنسبه، مش «الصوت نضيف».
"""
import json, subprocess, tempfile, os
import numpy as np

SR = 22050


def load(path):
    tmp = tempfile.mktemp(suffix=".wav")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", path, "-ac", "1",
                    "-ar", str(SR), tmp], capture_output=True)
    import soundfile as sf
    y, sr = sf.read(tmp, dtype="float32")
    os.unlink(tmp)
    return y, sr


def clipping(y):
    peak = float(np.max(np.abs(y))) if len(y) else 0.0
    hard = np.abs(y) > 0.99
    frac = float(hard.mean()) if len(y) else 0.0
    # أطول رتل متصل
    longest = run = 0
    for b in hard:
        run = run + 1 if b else 0
        longest = max(longest, run)
    return {"peak": round(peak, 3), "clip_fraction": round(frac, 6),
            "longest_run": int(longest)}


def loudness(path):
    out = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-af",
                          "loudnorm=I=-16:TP=-1.5:print_format=json", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    try:
        j = json.loads(out[out.rindex("{"):out.rindex("}") + 1])
        return {"lufs": float(j["input_i"]), "true_peak": float(j["input_tp"]),
                "lra": float(j["input_lra"])}
    except Exception:
        return {}


def music_score2(y, sr):
    """مؤشرات أدق: نغمة مستمرة (tonal) + انتظام إيقاع (rhythm)."""
    import librosa
    y = librosa.util.normalize(y)
    harm, perc = librosa.effects.hpss(y)
    e_h = float(np.sum(harm ** 2)); e_p = float(np.sum(perc ** 2))
    h_ratio = e_h / max(1e-9, e_h + e_p)
    flat = float(np.mean(librosa.feature.spectral_flatness(y=harm + 1e-10)[0]))
    # انتظام الإيقاع: أوتوكوريلشن قوة البدايات، مع استبعاد الذروة عند الصفر
    on = librosa.onset.onset_strength(y=y, sr=sr)
    on = on - on.mean()
    ac = np.correlate(on, on, mode="full")[len(on) - 1:]
    if ac[0] <= 0:
        return {"h_ratio": 0, "flat": 0, "rhythm": 0}
    ac = ac / ac[0]
    lo, hi = 8, 60                      # ~ 2–17 إطار ≈ ٣٥–٢٦٠ نبضة/دقيقة
    band = ac[lo:hi] if len(ac) > hi else ac[lo:]
    rhythm = float(band.max()) if len(band) else 0.0
    return {"h_ratio": round(h_ratio, 3), "flat": round(flat, 5), "rhythm": round(rhythm, 2)}


def music_score(y, sr):
    """بيرجّع مؤشرات: إيقاع منتظم، طاقة إيقاعية، هارموني مستمر في السكتات."""
    import librosa
    if len(y) < sr:
        return {}
    y = librosa.util.normalize(y)
    harm, perc = librosa.effects.hpss(y)
    e_p = float(np.sum(perc ** 2)); e_h = float(np.sum(harm ** 2))
    perc_ratio = e_p / max(1e-9, e_p + e_h)

    # انتظام النبض: أوتوكوريلشن على قوة البدايات
    onset = librosa.onset.onset_strength(y=y, sr=sr)
    onset = onset - onset.mean()
    ac = np.correlate(onset, onset, mode="full")[len(onset) - 1:]
    ac = ac / max(1e-9, ac[0])
    lo, hi = int(sr / 200 / 512), int(sr / 40 / 512)   # 40–200 نبضة/دقيقة تقريبًا
    peak = float(np.max(ac[lo:hi])) if hi > lo else 0.0

    # طاقة في السكتات: الفريمات الهادية من الكلام
    rms = librosa.feature.rms(y=y, frame_length=2048, hop_length=512)[0]
    thr = np.percentile(rms, 25)
    quiet = rms <= thr
    quiet_energy = float(rms[quiet].mean() / max(1e-9, rms.mean())) if quiet.any() else 0.0

    flat = float(np.mean(librosa.feature.spectral_flatness(y=harm)[0]))
    return {"perc_ratio": round(perc_ratio, 3), "beat_strength": round(peak, 3),
            "quiet_energy": round(quiet_energy, 3), "harmonic_flatness": round(flat, 4)}


def echo_score(y, sr):
    """تقدير تقريبي للصدى: تناقص الطاقة بعد الذروات."""
    import librosa
    env = librosa.feature.rms(y=y, hop_length=512)[0]
    if len(env) < 10:
        return {}
    d = np.diff(env)
    decay = d[d < 0]
    tail = float(np.mean(np.abs(decay))) if len(decay) else 0.0
    return {"decay_rate": round(tail, 4)}


def analyze(path):
    y, sr = load(path)
    r = {"clipping": clipping(y), "loudness": loudness(path)}
    r.update(music_score(y, sr))
    r.update(echo_score(y, sr))
    return r
