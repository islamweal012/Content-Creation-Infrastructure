#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""طبقة الصوت — قرار ٤٧٣ (٢٨ ديسمبر): layers.json · sidechain · Spectral Carving ·
Dramatic Drop · J/L-Cuts · audio_master.py مرورين.

كل حاجة بتتولّد من المانيفست + التايم لاين. مفيش مدة ولا مكان مؤثر مكتوب بالإيد:
مكان المؤثر بيتحسب من مرساته على البيت (`anchor` + `at_anchor` + `offset`).

ملاحظتان مقصودتان:
· **J/L-Cuts مش منطبقة على الحلقة دي** — الحلقة راوي بس ومفيش كليب شيخ يتداخل صوته مع
  اللقطة اللي بعده. البند بيتنفذ أول ما يبقى فيه كليب شيخ (وضع sermon-cinema).
· **الخلفية اختيارية** (خط أحمر ١٠): لو `audio.bed.path` فاضي، الباني بيكتب
  `background.mode = "none"` بدل ما يخترع نشيد. بند البوابة «الخلفية في allowlist»
  هيرجع FAIL في الحالة دي — تعارض مسجّل بين قرار ٤٠٤ (البند) وخط أحمر ١٠ (النشيد اختياري).
"""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

from studio import timeline as timeline_mod

BED_TARGET_LUFS = -38.0
BED_DUCK_DB = -45.0
CARVE_HZ = (300, 3000)
CARVE_GAIN_DB = (-5.0, -3.0)


def sfx_path(repo: Path, sfx_id: str, root: str | None = None) -> Path | None:
    """مسار ملف المؤثر من `qa/sfx-allowed.csv` — مفيش مسار مخترع ولا اسم ملف بالتخمين."""
    import csv
    for kind in ("allowed", "contextual"):
        p = Path(repo) / "qa" / f"sfx-{kind}.csv"
        if not p.exists():
            continue
        with p.open(encoding="utf-8-sig") as fh:
            for row in csv.DictReader(fh):
                if (row.get("id") or "").strip() != sfx_id:
                    continue
                raw = Path((row.get("file") or "").strip())
                if raw.exists():
                    return raw
                if root:  # جذر بديل لو الملفات على جهاز تاني
                    alt = Path(root) / raw.name
                    if alt.exists():
                        return alt
                return raw
    return None


def anchor_time(man: dict, timeline, anchor: str, at: str = "start", offset: float = 0.0) -> float:
    """مكان المؤثر = مرساته على بيت (قرار ٢٨٤: sync_at محسوب مش مكتوب)."""
    beat_id = anchor.replace("_end", "").replace("_start", "")
    beat = next((b for b in timeline.beats if b.id == beat_id), None)
    if beat is None:
        raise KeyError(f"مرساة المؤثر «{anchor}» مش على بيت معروف في المانيفست")
    base = beat.end if (at == "end" or anchor.endswith("_end")) else beat.start
    return round(max(0.0, base + offset), 3)


def place(man: dict, timeline, repo: Path = Path(".")) -> dict:
    """تخطيط الطبقات: السطور · المؤثرات · الخلفية — كله بأوقات مطلقة."""
    vo = man.get("voice") or {}
    plan_master = None
    if vo.get("source") == "archive-master":
        p = Path((vo.get("master") or {}).get("path") or "")
        plan_master = str(p if p.is_absolute() else Path(repo) / p)
    lines = []
    for ln in timeline.lines():
        lines.append({"id": ln.id, "start": ln.start, "dur": round(ln.dur, 3)})

    sfx = []
    for e in man.get("sfx") or []:
        at = anchor_time(man, timeline, e["anchor"], e.get("at_anchor", "start"), float(e.get("offset") or 0.0))
        # sync_at من الـCSV = اللحظة اللي لازم تقع على النقلة، فبداية الملف = at − sync_at
        start = round(max(0.0, at - float(e.get("sync_at") or 0.0)), 3)
        sfx.append({"id": e["id"], "at": at, "start": start,
                    "gain_db": float(e.get("under_voiceover_db") or 0.0),
                    "level_source": e.get("level_source", "")})

    audio = man.get("audio") or {}
    bed = audio.get("bed") or {}
    drop_at = None
    if (audio.get("dramatic_drop") or {}).get("at"):
        d = audio["dramatic_drop"]
        drop_at = anchor_time(man, timeline, d["at"], "start", 0.0)

    return {
        "lines": lines,
        "master": plan_master,
        "speech_end": timeline.speech_end,
        "sfx": sfx,
        "bed": bed.get("path"),
        "bed_note": bed.get("note", ""),
        "bed_standard": ({
            "lufs": float(bed.get("lufs") or BED_TARGET_LUFS),
            "duck_db": float(bed.get("duck_db") if bed.get("duck_db") is not None else -6.0),
            "attack_ms": float(bed.get("attack_ms") or 80.0),
            "release_ms": float(bed.get("release_ms") or 150.0),
            "mute_window": bed.get("mute_window") or None,
            "speech_threshold_db": float(bed.get("speech_threshold_db") or -45.0),
        } if bed.get("path") and bed.get("standard") else None),
        "drop": {"at": drop_at, "dur": float((audio.get("dramatic_drop") or {}).get("dur") or 0.0)},
        "carve": audio.get("spectral_carve") or {"band_hz": list(CARVE_HZ), "gain_db": list(CARVE_GAIN_DB)},
        "total": timeline.total,
    }


def bed_standard_wav(plan: dict, voice_dir: Path, out_path: Path) -> Path:
    """خلفية بالمعيار المعتمد (قرار ٥٢١): −31 LUFS · خفض ٦dB · attack ٨٠ · release ١٥٠ · كتم كامل في نافذة.

    بتتحسب من غلاف الراوي المقاس (١٠ms RMS) — مش sidechain مضغوط تقديري — وبعدها بتدخل
    الميكس بمستواها من غير أي معالجة تانية.
    """
    import numpy as np
    import subprocess

    SR = 48000
    cfg = plan["bed_standard"]
    # قاعدة اسلام (١ ديسمبر): الهمهمة بتكمل لحد آخر الفيديو تحت كارت النهاية
    total = float(plan.get("total") or plan["speech_end"])
    n = int(round(total * SR))
    speech = np.zeros(n, dtype=np.float32)
    for ln in plan["lines"]:
        p = Path(voice_dir) / f"{ln['id']}.wav"
        r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(p), "-f", "f32le",
                            "-ac", "1", "-ar", str(SR), "-"], capture_output=True)
        if r.returncode:
            raise RuntimeError(f"مش قادر أقرا {p}: {r.stderr.decode()[:200]}")
        w = np.frombuffer(r.stdout, dtype=np.float32)
        s0 = int(round(ln["start"] * SR))
        e0 = min(n, s0 + len(w))
        speech[s0:e0] += w[:e0 - s0]

    wl = int(SR * 0.010)
    m = n // wl
    frames = speech[:m * wl].reshape(m, wl)
    db = 20 * np.log10(np.sqrt((frames ** 2).mean(axis=1)) + 1e-12)
    act = (db > cfg["speech_threshold_db"]).astype(np.float32)

    duck = 10 ** (cfg["duck_db"] / 20.0)
    c_up = 1.0 - np.exp(-0.010 / (cfg["attack_ms"] / 1000.0))
    c_dn = 1.0 - np.exp(-0.010 / (cfg["release_ms"] / 1000.0))
    env = np.empty(m, dtype=np.float32)
    cur = act[0]
    for i in range(m):
        c = c_up if act[i] > cur else c_dn
        cur = act[i] + (cur - act[i]) * (1.0 - c)
        env[i] = cur
    gain = (1.0 - (1.0 - duck) * env).astype(np.float32)
    if cfg.get("mute_window"):
        a, b = float(cfg["mute_window"][0]), float(cfg["mute_window"][1])
        fade = int(0.10 / 0.010)
        idx = np.where((np.arange(m) * 0.010 >= a) & (np.arange(m) * 0.010 < b))[0]
        if len(idx):
            gain[idx] = 0.0
            for k in range(1, fade + 1):
                if idx[0] - k >= 0:
                    gain[idx[0] - k] = min(gain[idx[0] - k], k / fade)
                if idx[-1] + k < m:
                    gain[idx[-1] + k] = min(gain[idx[-1] + k], k / fade)

    # الخلفية: الملف كامل → تطبيع بالقياس → تكرار/قص لطول الكلام
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(plan["bed"]), "-f", "f32le",
                        "-ac", "1", "-ar", str(SR), "-"], capture_output=True)
    bed = np.frombuffer(r.stdout, dtype=np.float32).copy()
    if not len(bed):
        raise RuntimeError(f"الخلفية فاضية: {plan['bed']}")
    reps = int(np.ceil(n / len(bed)))
    bed = np.tile(bed, reps)[:n]

    import tempfile
    tmp = Path(tempfile.mkdtemp()) / "bed_meas.f32"
    bed.astype(np.float32).tofile(tmp)
    pr = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-f", "f32le", "-ar", str(SR),
                         "-ac", "1", "-i", str(tmp), "-af", "loudnorm=print_format=json",
                         "-f", "null", "-"], capture_output=True)
    txt = pr.stderr.decode()
    i = txt.rfind('"input_i"')
    if i < 0:
        raise RuntimeError("مفيش قياس loudnorm للخلفية")
    cur_lufs = float(txt[i:i + 60].split(":")[1].split(",")[0].strip().strip('"'))
    bed = bed * (10 ** ((cfg["lufs"] - cur_lufs) / 20.0))

    # fade out قصير في آخر ٠٫٣ ثانية (آخر الفيديو)
    fo = int(0.30 * SR)
    if fo < n:
        ramp = np.linspace(1.0, 0.0, fo, dtype=np.float32) ** 2
        gain = gain.copy()
        gf = int(round(fo / wl))
        if gf:
            gain[-gf:] = gain[-gf:] * np.linspace(1.0, 0.0, gf, dtype=np.float32)
    gain_s = np.repeat(gain, wl)
    if len(gain_s) < n:
        gain_s = np.concatenate([gain_s, np.full(n - len(gain_s), gain_s[-1] if len(gain_s) else 1.0,
                                                dtype=np.float32)])
    mixed = (bed * gain_s[:n]).astype(np.float32)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    raw = out_path.with_suffix(".f32")
    mixed.tofile(raw)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1",
                    "-i", str(raw), "-c:a", "pcm_s16le", str(out_path)], check=True)
    raw.unlink(missing_ok=True)
    return out_path


def graph(plan: dict, voice_dir: Path, out_wav: Path, repo: Path = Path("."),
          sfx_root: str | None = None) -> list[str]:
    """فلتر ffmpeg للطبقات — narration + sfx + bed مع sidechain وSpectral Carving."""
    inputs: list[str] = []
    filters: list[str] = []
    n_inputs = 0
    master = plan.get("master")

    if master:
        # التعليق المعتمد: صوت الماستر من ٠ لنهاية الكلام — مش إعادة تركيب سطور
        inputs += ["-i", str(master)]
        filters.append(f"[0:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=mono,"
                       f"atrim=0:{plan['speech_end']},asetpts=N/SR/TB[voice]")
        n_inputs = 1
        n = 1
    else:
        mix_labels: list[str] = []
        for i, ln in enumerate(plan["lines"]):
            inputs += ["-i", str(Path(voice_dir) / f"{ln['id']}.wav")]
            ms = int(round(ln["start"] * 1000))
            filters.append(f"[{i}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=mono,"
                           f"adelay={ms}|{ms}[l{i}]")
            mix_labels.append(f"[l{i}]")
            n_inputs += 1
        n = n_inputs
        filters.append("".join(mix_labels) + f"amix=inputs={n}:duration=longest:normalize=0[voice]")

    # ٢) المؤثرات: كل واحد بمستواه ومكانه
    sfx_labels = []
    for j, e in enumerate(plan["sfx"]):
        idx = n + j
        src = sfx_path(repo, e["id"], sfx_root)
        if src is None:
            raise FileNotFoundError(f"مؤثر مش معروف في qa/sfx-*.csv: {e['id']}")
        inputs += ["-i", str(src)]
        ms = int(round(e["start"] * 1000))
        filters.append(f"[{idx}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=mono,"
                       f"volume={e['gain_db']}dB,adelay={ms}|{ms}[s{j}]")
        sfx_labels.append(f"[s{j}]")

    # ٣) الخلفية: معيار ٥٢١ (جاهزة بمستواها) أو sidechain القديم
    if plan["bed"] and plan.get("bed_standard"):
        b = n + len(plan["sfx"])
        std_wav = Path(out_wav).parent / "_bed_standard.wav"
        bed_standard_wav(plan, Path(voice_dir), std_wav)
        inputs += ["-i", str(std_wav)]
        filters.append(f"[{b}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=mono,"
                       f"atrim=0:{plan.get('total') or plan['speech_end']},asetpts=N/SR/TB[bed1]")
        mix_labels_bed = "[voice][bed1]"
    elif plan["bed"]:
        b = n + len(plan["sfx"])
        # -stream_loop -1: النشيد بيتكرر لو أقصر من الكلام، وatrim بيقصّه عند نهاية الكلام بالظبط
        inputs += ["-stream_loop", "-1", "-i", plan["bed"]]
        lo, hi = plan["carve"]["band_hz"]
        g_hi, g_lo = plan["carve"]["gain_db"]
        filters.append(
            f"[{b}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=mono,"
            f"equalizer=f={lo}:width_type=h:width=1000:g={g_lo},"
            f"equalizer=f={hi}:width_type=h:width=2000:g={g_hi},"
            f"atrim=0:{plan['speech_end']},asetpts=N/SR/TB,"
            f"loudnorm=I={BED_TARGET_LUFS}:TP=-3:LRA=7[bed0]")
        # Dramatic Drop — على طبقة النشيد عند التوقيت المحدد (مش في place() بس)
        bed_tail = "[bed0]"
        drop = plan.get("drop") or {}
        if drop.get("at") is not None and float(drop.get("dur") or 0) > 0:
            a = float(drop["at"])
            d = float(drop["dur"])
            filters.append(
                f"[bed0]volume=volume='if(between(t,{a:.3f},{a + d:.3f}),0,1)':eval=frame[bed_drop]")
            bed_tail = "[bed_drop]"
        # الراوي بيتفرّع مرتين: مرة sidechain ومرة ميكس — من غير asplit بيتوصّل مرتين وffmpeg بيوقع
        filters.append("[voice]asplit=2[v_sc][v_mix]")
        filters.append(f"{bed_tail}[v_sc]sidechaincompress=threshold=0.05:ratio=8:attack=5:release=250[bed1]")
        mix_labels_bed = "[v_mix][bed1]"
    else:
        mix_labels_bed = "[voice]"
        if (plan.get("drop") or {}).get("at") is not None:
            plan.setdefault("warnings", []).append(
                "Dramatic Drop متسجل في المانيفست بس مفيش خلفية — مفيش طبقة يتطبق عليها")

    # ٤) الميكس النهائي
    parts = mix_labels_bed + "".join(sfx_labels)
    n_total = 1 + len(sfx_labels) + (1 if plan["bed"] else 0)
    filters.append(f"{parts}amix=inputs={n_total}:duration=longest:normalize=0[mix]")
    filters.append("[mix]alimiter=limit=0.89[out]")

    cmd = ["ffmpeg", "-v", "error", "-y", *inputs,
           "-filter_complex", ";".join(filters), "-map", "[out]",
           "-ar", "48000", "-ac", "1", str(out_wav)]
    return cmd


def layers_json(man: dict, timeline, plan: dict, master: Path, master_sha: str,
                captions_path: str = "") -> dict:
    """`layers.json` اللي البوابة بتقراه (قرار ٤٠٤ · ٤١٨ · ٤٠٦) — بيتكتب جنب الماستر."""
    bed = plan["bed"]
    shots = timeline_mod.assign_shots(timeline, man.get("shots") or [])
    return {
        "episode": man["id"],
        "master_sha256": master_sha,
        "format": man.get("mode"),
        "captions": {"renderer": (man.get("captions") or {}).get("renderer", "pil"),
                     "file": captions_path},
        "background": ({"path": bed, "sha256": ""} if bed else
                       {"mode": "none",
                        "rule": "خط أحمر ١٠ — النشيد اختياري؛ مفيش خلفية في الحلقة دي"}),
        "cuts": [{"t": b.start, "beat": b.id} for b in timeline.beats[1:]],
        "transitions": [{"t": s["start"], "kind": "cut"} for s in shots[1:]],
        "pops": [{"t": ln.start, "line": ln.id} for ln in timeline.lines()],
        "lines": [{"id": ln.id, "start": ln.start, "end": ln.end} for ln in timeline.lines()],
        "speech_spans": [[ln.start, ln.end] for ln in timeline.lines()],
        "quran_spans": [],
        "sheikh_spans": [],
        "hook_span": list(timeline.hook_span),
        "endcard_span": [timeline.endcard_start, timeline.total],
        "sfx": plan["sfx"],
        "dramatic_drop": plan["drop"],
        "jlcuts": {"applicable": False, "why": "حلقة راوي بس — مفيش كليب شيخ يتداخل صوته"},
    }


def write(path: Path, data: dict) -> None:
    Path(path).write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")


def run(cmd: list[str]) -> None:
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(f"ffmpeg فشل: {(r.stderr or '')[:800]}")
