#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""الباني الموحّد لحلقات «زاد في دقيقة» — قرار ٤٧٢.

الباني الوحيد في الريبو: بيقرا `episodes/<slug>/manifest.json` وبيبني منه،
ومفيش رقم هوية أو تايم لاين مكتوب جوه الكود (قرار ٤٦٧ · ٤٨٧ بند ٤).

المراحل (قرار ٤٧٢ · ٤٧٣ · ٤٧٤ · ٤٦٣):
  validate  التحقق من المانيفست مقابل الهوية والمكتبة — مفيش بناء قبل ما يعدي
  plan      التايم لاين + توزيع اللقطات + srt + segments.json
  audio     طبقة الصوت: layers.json · sidechain · Spectral Carving · Dramatic Drop · J/L-Cuts
  visual    الكابشن والكارت واللوجو (٢٩ ديسمبر)
  render    ترميز واحد بس + تحقق (moov · مدة · حجم · sha256) — قرار ٤٦٣
  seal      الختم: mux.command · ffmpeg/x264 · threads · sha256 — قرار ٤١٥ · ٤٧٤

الاستخدام:
    python3 studio/build.py validate --episode episodes/ajr-sana/manifest.json
    python3 studio/build.py plan     --episode episodes/ajr-sana/manifest.json
    python3 studio/build.py render   --self-test
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO))

from studio import identity as identity_mod          # noqa: E402
from studio import manifest as manifest_mod          # noqa: E402
from studio import timeline as timeline_mod          # noqa: E402

AR_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")


class StagePending(RuntimeError):
    """مرحلة من خطة الموجة ٢ لسه موعدها مجاش."""


def _sh(cmd, dry: bool = False) -> None:
    line = " ".join(str(c) for c in cmd)
    if dry:
        print(f"  $ {line}")
        return
    r = subprocess.run([str(c) for c in cmd], capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(f"الأمر فشل ({r.returncode}): {line}\n{(r.stderr or '')[:600]}")


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with Path(path).open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def _load(args):
    man = manifest_mod.load(args.episode)
    band = ((man.get("identity") or {}).get("caption_band") or {}) or None
    tpl = (man.get("identity") or {}).get("endcard_template") or "esteglal"
    ident = identity_mod.load_identity(REPO, tpl, band)
    return man, ident


# ────────────────────────────────────────────────────────────── المرحلة ١: تحقق
def cmd_validate(args) -> int:
    man, ident = _load(args)
    v = manifest_mod.validate(man, ident, REPO)
    for c in v.checks:
        print(c.line())
    print(f"\n{len(v.checks)} بند · {len(v.failed)} FAIL")
    return 0 if not v.failed else 1


# ─────────────────────────────────────────────────────────────── المرحلة ١: خطة
def cmd_plan(args) -> int:
    rc = cmd_validate(args)
    if rc != 0:
        print("\nالمانيفست مش عدي — مفيش خطة ولا بناء.")
        return rc

    man, ident = _load(args)
    ep_dir = Path(args.episode).resolve().parent
    voice_dir = REPO / (man.get("voice") or {}).get("files_dir", "")
    tl = timeline_mod.build(man, voice_dir, repo=REPO)
    shots = timeline_mod.assign_shots(tl, man.get("shots") or [])
    try:
        timing = timeline_mod.dump(tl, man, ep_dir / "build", repo=REPO,
                                   allow_char_timing=args.allow_char_timing)
    except ValueError as e:
        print(f"\nFAIL  كابشن: {e}")
        return 1

    print(f"\n■ التايم لاين" + ("  (تقديري — مفيش صوت مقاس)" if tl.estimated else "  (مقاس من الماستر)"))
    print(f"{'البيت':10s} {'من':>7s} {'لـ':>7s} {'مدة':>6s}  الدور")
    for b in tl.beats:
        print(f"{b.id:10s} {b.start:7.2f} {b.end:7.2f} {b.dur:6.2f}  {b.role} · {b.kind}")
    if tl.endcard_dur:
        print(f"{'كارت':10s} {tl.endcard_start:7.2f} {tl.total:7.2f} {tl.endcard_dur:6.2f}  endcard")
    else:
        print("كارت       — مش متضمن (endcard.included = false) — نسخة مطابقة للمعتمد")
    print(f"الطول: كلام {tl.speech_end:.2f}ث · بإجمالي {tl.total:.2f}ث"
          + (f" · من غير كارت {tl.speech_only_total:.2f}ث" if not tl.endcard_dur else ""))
    if tl.hook_speech:
        h = tl.hook_speech
        print(f"هوك: نطق {h[0]:.2f}→{h[1]:.2f}ث = {h[1] - h[0]:.2f}ث (قرار ٢٨٨ ≤ ٧ث)")
    for n in tl.notes:
        print("  " + n)

    print(f"\n■ اللقطات ({len(shots)})")
    for s in shots:
        flag = "  ← انزياح" if abs(s["drift"]) > 0.4 else ""
        print(f"  {s['n']:2d}. {s['start']:6.2f}→{s['end']:6.2f} ({s['dur']:4.2f}ث) "
              f"{s['clip'][:40]}{flag}")

    # ── بوابات التايم لاين (قرار ٢٨٨ · ٤١٩ · GAP-01)
    problems = []
    if tl.hook_speech:
        hook_len = tl.hook_speech[1] - tl.hook_speech[0]
    else:
        a, b2 = tl.hook_span
        hook_len = b2 - a
    if hook_len > 7.0:
        problems.append(f"FAIL الهوك {hook_len:.2f}ث > ٧ث (قرار ٢٨٨)")
    if tl.endcard_dur and abs(tl.endcard_dur - 4.0) > 0.2:
        problems.append(f"FAIL مدة الكارت {tl.endcard_dur} (GAP-01)")
    if tl.total > 60.0:
        exc = next((e for e in (man.get("exceptions") or []) if e.get("id") == "duration"), None)
        if exc:
            problems.append(f"EXCEPTION المدة {tl.total:.2f}ث > ٦٠ث — {exc['reason']}")
        else:
            problems.append(f"WARN المدة {tl.total:.1f}ث فوق الدقيقة (قرار ٤١٩)")
    # تغطية كل بيت بلقطات — بيت من غير لقطة = شاشة سايبة (قرار ٤٠٧)
    covered = {s["beat"] for s in shots}
    for b in tl.beats:
        if b.kind != "hadith_card" and b.id not in covered:
            problems.append(f"FAIL بيت من غير لقطة: {b.id}")
    for s in shots:
        if s["dur"] > 3.0:
            problems.append(f"FAIL لقطة {s['dur']:.2f}ث > ٣ث — لازم تقسيم ({s['clip'][:28]})")
    # الانزياح بيتقاس بعد الصوت بس — التقدير مش دليل
    if not tl.estimated:
        worst = max(shots, key=lambda s: abs(s["drift"])) if shots else None
        if worst and abs(worst["drift"]) > 0.4:
            problems.append(f"WARN انزياح لقطة {worst['drift']:+.2f}ث عن المخطط ({worst['clip'][:30]})")
    for p in problems:
        print(p)

    plan = {
        "episode": man["id"],
        "estimated": tl.estimated,
        "total": tl.total,
        "speech_end": tl.speech_end,
        "hook_span": list(tl.hook_span),
        "endcard_span": [tl.endcard_start, tl.total],
        "identity": ident.as_dict(),
        "shots": shots,
        "beats": timing["beats"],
        "problems": problems,
    }
    (ep_dir / "build" / "plan.json").write_text(
        json.dumps(plan, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"\n■ المخرجات: {ep_dir / 'build'}/plan.json · timing.json · segments.json · captions.srt")
    # أي عنصر مخالفة يتطبع مهما كان نوعه (باجفيكس: كان بيفترض dict وبيسقط على str)
    for e in man.get("exceptions") or []:
        if isinstance(e, dict):
            print(f"EXCEPTION  {e.get('id', '—')} — {e.get('value', '')} · {e.get('rule', '')}")
        else:
            print(f"EXCEPTION  {e}")
    return 1 if any(p.startswith("FAIL") for p in problems) else 0


# ──────────────────────────────────────────────────────────────── المرحلة ٢: الصوت
def cmd_audio(args) -> int:
    from studio import audio as audio_mod

    man, _ = _load(args)
    voice_dir = REPO / (man.get("voice") or {}).get("files_dir", "")
    tl = timeline_mod.build(man, voice_dir, repo=REPO)
    plan = audio_mod.place(man, tl, repo=REPO)
    out_dir = Path(args.episode).resolve().parent / "build"
    out_dir.mkdir(parents=True, exist_ok=True)
    audio_mod.write(out_dir / "audio-plan.json", plan)

    print("■ تخطيط الطبقات")
    for ln in plan["lines"]:
        print(f"  راوي  {ln['id']:10s} {ln['start']:7.2f} + {ln['dur']:5.2f}ث")
    for e in plan["sfx"]:
        print(f"  مؤثر  {e['id']:24s} on {e['at']:7.2f} (يبدأ {e['start']:6.2f}) {e['gain_db']:+.1f}dB")
    print(f"  خلفية {'—' if not plan['bed'] else plan['bed']}")
    print(f"  Dramatic Drop عند {plan['drop']['at']} · {plan['drop']['dur']}ث")

    # مصدر الصوت: archive-master ⇒ الماستر نفسه هو اللي بيتحقق، مش <beat>.<n>.wav
    vo = man.get("voice") or {}
    if vo.get("source") == "archive-master":
        mp = Path((vo.get("master") or {}).get("path") or "")
        master_path = mp if mp.is_absolute() else REPO / mp
        if not master_path.exists():
            print(f"FAIL  الماستر مش موجود: {master_path}")
            print("  voice.source = archive-master ⇒ الباني بيقرا الماستر نفسه، مش ملفات <beat>.<n>.wav")
            return 2
        print(f"  صوت: الماستر {master_path} · {master_path.stat().st_size:,} بايت")
        missing = []
    else:
        missing = [ln.id for ln in tl.lines() if not (voice_dir / f"{ln.id}.wav").exists()]
    try:
        cmd = audio_mod.graph(plan, voice_dir, out_dir / "mix.wav", repo=REPO, sfx_root=args.sfx_root)
    except FileNotFoundError as e:
        print(f"FAIL  ملف مؤثر مش موجود: {e}")
        print("  المسارات في qa/sfx-*.csv — لو مكتبة المؤثرات على جهاز تاني مرّر --sfx-root")
        return 2
    if missing or args.dry_run:
        print("\n■ أمر الميكس (dry-run)")
        print("  " + " ".join(cmd))
        if missing:
            print("\nالصوت مش متولّد لسه:")
            for m in missing:
                print(f"  {voice_dir / (m + '.wav')}")
            print("التوليد بأداة المنصة `speak` (قرار ٤٦٨ · ٤٧٦) — ملف WAV لكل سطر باسم <beat>.<n>.wav.")
            return 2
        return 0

    raise StagePending("الصوت موجود — الميكس والماستر في المرحلة اللي بعدها: `python3 studio/build.py mix`")


# ──────────────────────────────────────────── المرحلة ٢: الميكس والماستر (قرار ٤٧٣)
def cmd_mix(args) -> int:
    from studio import audio as audio_mod

    man, _ = _load(args)
    tl = timeline_mod.build(man, REPO / (man.get("voice") or {}).get("files_dir", ""), repo=REPO)
    plan = audio_mod.place(man, tl, repo=REPO)
    out_dir = Path(args.episode).resolve().parent / "build"
    out_dir.mkdir(parents=True, exist_ok=True)

    if args.allow_no_sfx:
        plan = {**plan, "sfx": []}
        print("WARN  مفيش مؤثرات في الميكس (--allow-no-sfx) — الماستر بيطلع كلام بس")
    try:
        cmd = audio_mod.graph(plan, Path(), out_dir / "mix.wav", repo=REPO, sfx_root=args.sfx_root)
    except FileNotFoundError as e:
        print(f"FAIL  مكتبة المؤثرات مش موجودة: {e}")
        print("  ده مش عائق للتسليم — الميكس يتنفذ على سيرفر الإنتاج. استخدم --allow-no-sfx لتجربة الكلام بس.")
        return 2
    if args.dry_run:
        print("■ أمر الميكس:\n  " + " ".join(cmd))
        return 0

    print("■ الميكس ...")
    audio_mod.run(cmd)
    print(f"  mix.wav {audio_mod.Path(out_dir / 'mix.wav').stat().st_size:,} بايت")

    print("■ ماستر الصوت — كسب + ليمِتر بقياس (استوديو/master.py) ...")
    from studio import master as master_mod

    rep = master_mod.master(out_dir / "mix.wav", out_dir / "audio_master.m4a",
                            target_lufs=float((man.get("audio") or {}).get("target_lufs") or master_mod.TARGET_LUFS))
    (out_dir / "audio-master-report.json").write_text(
        json.dumps(rep, ensure_ascii=False, indent=1), encoding="utf-8")
    _sync_doc_numbers(Path(args.episode).resolve().parent, rep)
    print(f"  {rep['verdict']}  {rep['input_i']:.2f} → {rep['output_i']:.2f} LUFS · "
          f"TP {rep['input_tp']:+.2f} → {rep['output_tp']:+.2f} dBTP · كسب {rep['gain_db']:+.2f}dB "
          f"(محسوب) · خفض قمم {rep['peak_reduction_db']:.2f}dB")
    if rep["why"]:
        print(f"  {rep['why']}")
    return 0 if rep["verdict"] == "PASS" else 1

# ───────────────────────────────────────────── المرحلة ٢: layers.json (قرار ٤٠٤)
def _sync_doc_numbers(ep_dir: Path, rep: dict) -> None:
    """أرقام الصوت في README الحلقة بتتكتب من تقرير الماستر — مش بالإيد (أمر main ٢٥ ديسمبر)."""
    import re as _re

    readme = Path(ep_dir) / "README.md"
    if not readme.exists():
        return
    text = readme.read_text(encoding="utf-8")
    line = (f"**{rep['input_i']:.2f} LUFS · TP {rep['input_tp']:+.2f}** ← "
            f"**{rep['output_i']:.2f} LUFS · TP {rep['output_tp']:+.2f} · "
            f"كسب {rep['gain_db']:+.2f}dB · خفض قمم {rep['peak_reduction_db']:.2f}dB** "
            f"({rep['verdict']})")
    new = _re.sub(r"<!--AUDIO-NUMBERS-->.*?<!--/AUDIO-NUMBERS-->",
                  f"<!--AUDIO-NUMBERS-->{line}<!--/AUDIO-NUMBERS-->", text, flags=_re.S)
    if new != text:
        readme.write_text(new, encoding="utf-8")
        print(f"  README: أرقام الصوت اتحدّثت من التقرير ({rep['output_i']:.2f} LUFS)")


def cmd_layers(args) -> int:
    from studio import audio as audio_mod

    man, _ = _load(args)
    tl = timeline_mod.build(man, REPO / (man.get("voice") or {}).get("files_dir", ""), repo=REPO)
    plan = audio_mod.place(man, tl, repo=REPO)
    master = Path(args.master)
    if not master.exists():
        print(f"مفيش ماستر: {master}")
        return 2
    data = audio_mod.layers_json(man, tl, plan, master, sha256(master),
                                 captions_path=str(Path(args.episode).resolve().parent / "build" / "captions.srt"))
    data["mix"] = args.mix_status
    out = master.with_suffix(".layers.json")
    audio_mod.write(out, data)
    print(json.dumps({k: data[k] for k in ("master_sha256", "format", "background", "mix")},
                     ensure_ascii=False, indent=1))
    print(f"\nالطبقات: {out}")
    print(f"  {len(data['pops'])} pop · {len(data['speech_spans'])} speech span · "
          f"{len(data['transitions'])} نقلة · مؤثرات {len(data['sfx'])}")
    return 0


# ────────────────────────────────────────────────────────────── المرحلة ٣: البصري
def cmd_visual(args) -> int:
    """طبقة الصورة: كابشن · كارت حديث · لوجو · كروت النهاية — وكلها بتتحقق على الفريم الناتج."""
    from studio import visual as vis

    man, _ = _load(args)
    master = Path(args.master) if args.master else Path(args.episode).resolve().parent / "master" / "master.mp4"
    try:
        rep = vis.render_all(REPO, man, out_dir=Path(args.episode).resolve().parent / "build",
                             master=master)
    except vis.VisualError as e:
        print(f"FAIL  بصري: {e}")
        return 1

    logo = rep["logo"]
    print(f"■ اللوجو: {logo['path']}")
    print(f"  sha256 {logo['sha256']}")
    print(f"  المصدر {logo['source_size'][0]}×{logo['source_size'][1]} {logo['mode']} → "
          f"مرسوم {logo['drawn_px']}px عند x={logo['drawn_rect'][0]} · y={logo['drawn_rect'][1]}")
    print(f"■ الهوية: باند {rep['identity']['caption_band']} · أقصى عرض {rep['identity']['caption_max_w']}px · "
          f"خط {rep['identity']['caption_font']}")

    print("\n■ الفحص على الفريم الناتج:")
    fails = 0
    for it in rep["items"]:
        mark = "PASS" if it["pass"] else "FAIL"
        if not it["pass"]:
            fails += 1
        print(f"  {mark}  {it['name']}")
        for c in rep["checks"]:
            if c["item"] == it["name"]:
                print(f"        {'✓' if c['ok'] else '✗'} {c['check']} — {c['detail']}")

    print(f"\nالملفات: {Path(args.episode).resolve().parent / 'build'}/frames · card · endcard")
    print(f"التقرير: {Path(args.episode).resolve().parent / 'build'}/visual-report.json")
    return 1 if fails else 0


# ─────────────────────────────────────────────────────────────── المرحلة ٤: رندر
def _verify_mp4(path: Path, expect_dur: float | None) -> list[str]:
    """قرار ٤٦٣: كل ملف يتأكد قبل اللي بعده — moov · مدة · حجم · sha256."""
    if not path.exists():
        return [f"FAIL  الملف مش موجود: {path}"]
    out = [f"PASS  الحجم {path.stat().st_size:,} بايت"]
    head = path.open("rb").read(4096)
    moov, mdat = head.find(b"moov"), head.find(b"mdat")
    ok_moov = moov != -1 and (mdat == -1 or moov < mdat)
    out.append(("PASS" if ok_moov else "FAIL") + "  moov قبل mdat (faststart)")
    probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                            "-of", "default=nw=1:nk=1", str(path)],
                           capture_output=True, text=True)
    dur = float((probe.stdout or "0").strip() or 0)
    if expect_dur:
        ok = abs(dur - expect_dur) <= 0.15
        out.append(("PASS" if ok else "FAIL") + f"  المدة {dur:.3f}ث (المتوقع {expect_dur:.3f}±0.15)")
    else:
        out.append(f"INFO  المدة {dur:.3f}ث")
    out.append(f"INFO  sha256 {sha256(path)[:16]}…")
    return out


def cmd_render(args) -> int:
    if args.self_test:
        tmp = REPO / "episodes" / ".selftest"
        tmp.mkdir(parents=True, exist_ok=True)
        src, dst = tmp / "src.mp4", tmp / "out.mp4"
        print("■ اختبار الترميز الواحد (قرار ٤٦٣) — مصدر صناعي ٢ ث")
        _sh(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i",
             "testsrc=size=360x640:rate=30", "-t", "2", "-c:v", "libx264",
             "-pix_fmt", "yuv420p", str(src)])
        _sh(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-c:v", "libx264",
             "-preset", "veryfast", "-crf", "28", "-threads", "2",
             "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(dst)])
        rows = _verify_mp4(dst, 2.0)
        for r in rows:
            print("  " + r)
        return 0 if all(not r.startswith("FAIL") for r in rows) else 1

    frames = Path(args.episode).resolve().parent / "build" / "frames"
    if not frames.exists():
        print(f"مفيش فريمات في {frames} — البصري لسه (٢٩ ديسمبر).")
        return 2
    raise StagePending("الترميز بيتشغّل بعد البصري — ٣٠ ديسمبر (قرار ٤٧٢)")


# ───────────────────────────────────────────────────────────────── المرحلة ٥: ختم
def _audio_verdict(man: dict) -> dict:
    """حالة ماستر الصوت في الختم — ممنوع PASS من غير أرقام من ملف التقرير."""
    rep_path = Path(man.get("_episode_dir", "")) / "build" / "audio-master-report.json"
    if not rep_path.exists():
        return {"verdict": "غير مقاس", "why": "مفيش audio-master-report.json — الميكس ما اشتغلش"}
    try:
        rep = json.loads(rep_path.read_text(encoding="utf-8"))
    except Exception as e:
        return {"verdict": "غير مقروء", "why": str(e)[:120]}
    return {"verdict": rep.get("verdict", "غير مقاس"),
            "method": rep.get("method", ""),
            "before": rep.get("before"), "after": rep.get("after"),
            "gain_db": rep.get("gain_db"), "peak_reduction_db": rep.get("peak_reduction_db")}


def _counts() -> dict:
    """نفس قراءة البوابة لـLibrary/counts.md — عشان الختم يطابقها بالحرف."""
    p = REPO / "Library" / "counts.md"
    if not p.exists():
        return {}
    md = p.read_text(encoding="utf-8")

    def grab(label):
        line = next((l for l in md.split("\n") if label in l), None)
        if not line:
            return None
        nums = re.findall(r"[٠-٩]+", line)
        return int(nums[-1].translate(AR_DIGITS)) if nums else None

    return {"items": grab("بنود البوابة السارية"),
            "decisions": grab("القرارات المسجلة"),
            "errors": grab("الأخطاء المسجلة")}


def _visual_verdict(man: dict) -> dict:
    """طبقة الصورة في الختم: اللوجو (مسار · بصمة · مقاس مرسوم) + فحوص الفريم الناتج."""
    rep_path = Path(man.get("_episode_dir", "")) / "build" / "visual-report.json"
    logo = (man.get("identity") or {}).get("logo") or {}
    out = {"logo": logo, "rendered": False, "checks": 0, "fails": []}
    if rep_path.exists():
        rep = json.loads(rep_path.read_text(encoding="utf-8"))
        checks = rep.get("checks") or []
        out.update({
            "rendered": True,
            "checks": len(checks),
            "fails": [f"{c['item']}: {c['check']}" for c in checks if not c.get("ok")],
            "logo_drawn": rep.get("logo") or {},
            "items": [{"name": i["name"], "pass": i["pass"]} for i in rep.get("items") or []],
        })
    return out



def _audio_self_test(args) -> int:
    """اختبار إلزامي لمسار «فيه نشيد»: asplit + aloop/atrim + Dramatic Drop.

    أمر main ٢٥ ديسمبر: لازم يتجرّب المسار كامل بنشيد وdrop، والإثبات هو الـgraph المطبوع.
    """
    from studio import audio as audio_mod

    man, _ = _load(args)
    voice_dir = REPO / (man.get("voice") or {}).get("files_dir", "")
    tl = timeline_mod.build(man, voice_dir, repo=REPO)
    plan = audio_mod.place(man, tl, repo=REPO)

    tmp = Path("/tmp")
    bed = tmp / "_bed_test.wav"
    # نشيد صناعي **أقصر من الكلام** (٦ ث) عشان aloop يبان، وفيه ترددين
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi",
                    "-i", "sine=frequency=220:duration=6:sample_rate=48000",
                    "-af", "volume=0.35", "-ac", "1", str(bed)], check=True)
    # الاختبار عن النشيد والـdrop — المؤثرات مكتبتها مش على الجهاز ده
    plan = {**plan, "bed": str(bed), "drop": {"at": 20.0, "dur": 1.2}, "sfx": []}
    out = tmp / "_mix_selftest.wav"

    cmd = audio_mod.graph(plan, voice_dir, out, repo=REPO, sfx_root=args.sfx_root)
    graph = cmd[cmd.index("-filter_complex") + 1]
    print("■ الـgraph المطبوع (إثبات):")
    for part in graph.split(";"):
        mark = ""
        if "asplit" in part:
            mark = "   ← asplit للراوي"
        elif "stream_loop" in " ".join(cmd):
            pass
        if "atrim=0:" in part and "equalizer" in part:
            mark = "   ← قص النشيد عند نهاية الكلام"
        if "between(t," in part:
            mark = "   ← Dramatic Drop"
        print(f"  {part}{mark}")
    print(f"\n  مدخلات النشيد: {'-stream_loop -1' if '-stream_loop' in cmd else 'مفيش loop'}")

    checks = []
    checks.append(("asplit للراوي", "[voice]asplit=2[v_sc][v_mix]" in graph,
                   "[voice]asplit=2[v_sc][v_mix]" in graph))
    checks.append(("النشيد متكرر ومقصوص", "-stream_loop" in cmd and f"atrim=0:{plan['speech_end']}" in graph,
                   f"-stream_loop + atrim=0:{plan['speech_end']}"))
    checks.append(("Dramatic Drop على طبقة النشيد", "between(t,20.000,21.200)" in graph,
                   "volume بين ٢٠٫٠ و٢١٫٢ = ٠"))
    consumers = sum(1 for part in graph.split(";") if part.strip().startswith("[voice]"))
    checks.append(("الراوي متوصّل مرة واحدة بس (asplit)", consumers == 1,
                   f"[voice] كمُدخل في {consumers} فلتر"))

    print("\n■ التشغيل الفعلي ...")
    audio_mod.run(cmd)
    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                                "-of", "default=nw=1:nk=1", str(out)],
                               capture_output=True, text=True).stdout.strip() or 0)
    ok_dur = abs(dur - plan["speech_end"]) <= 0.05
    checks.append(("طول mix.wav = نهاية الكلام", ok_dur,
                   f"{dur:.3f}ث مقابل {plan['speech_end']:.3f}ث (±٠٫٠٥)"))

    print("\n■ النتايج:")
    fails = 0
    for name, ok, detail in checks:
        print(f"  {'PASS' if ok else 'FAIL'}  {name} — {detail}")
        fails += 0 if ok else 1
    print(f"\n  الملف: {out} · {out.stat().st_size:,} بايت")
    return 1 if fails else 0

def cmd_seal(args) -> int:
    master = Path(args.master)
    if not master.exists():
        print(f"مفيش ماستر: {master}")
        return 2
    man, _ = _load(args)
    man["_episode_dir"] = str(Path(args.episode).resolve().parent)
    head = subprocess.run(["git", "rev-parse", "HEAD"], cwd=REPO,
                          capture_output=True, text=True).stdout.strip()
    ff = subprocess.run(["ffmpeg", "-version"], capture_output=True, text=True).stdout.splitlines()[0]
    ts = REPO / "Library" / "tools-status.json"
    stamp = {
        "episode": man["number"],
        "episode_id": man["id"],
        "head": head,
        **_counts(),
        "tools_status_sha256": sha256(ts) if ts.exists() else "",
        # قرار ٤٧٤ — الختم بيسجل أمر الـmux ونسخة ffmpeg/x264 والـthreads وsha256
        "mux_command": args.mux_command or "",
        "ffmpeg": ff,
        "threads": args.threads,
        "mix": args.mix_status,
        "audio_master": _audio_verdict(man),
        "endcard_included": bool((man.get("endcard") or {}).get("included", True)),
        "visual": _visual_verdict(man),
        "exceptions": man.get("exceptions") or [],
        "master_sha256": sha256(master),
        "master_bytes": master.stat().st_size,
    }
    out = master.with_suffix(".stamp.json")
    out.write_text(json.dumps(stamp, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(stamp, ensure_ascii=False, indent=1))
    print(f"\nالختم: {out}")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description="الباني الموحّد — قرار ٤٧٢")
    ap.add_argument("stage", choices=["validate", "plan", "audio", "mix", "layers", "visual", "render", "seal", "all"])
    ap.add_argument("--allow-no-sfx", action="store_true", help="ميكس كلام بس — لتجربة الصوت من غير مكتبة المؤثرات")
    ap.add_argument("--mix-status", default="pending-production",
                    help="حالة الميكس في layers.json/الختم — ممنوع PASS وهمي لو الميكس مش اتعمل")
    ap.add_argument("--episode", default="episodes/ajr-sana/manifest.json")
    ap.add_argument("--master", default="", help="مسار الماستر للختم")
    ap.add_argument("--mux-command", default="", help="أمر الـmux اللي انتج الماستر")
    ap.add_argument("--threads", default="1")
    ap.add_argument("--self-test", action="store_true", help="اختبار مسار الترميز والتحقق")
    ap.add_argument("--dry-run", action="store_true", help="يطبع أوامر التنفيذ من غير تشغيل")
    ap.add_argument("--audio-self-test", action="store_true",
                    help="اختبار مسار النشيد + Dramatic Drop (asplit · loop · قص)")
    ap.add_argument("--allow-char-timing", action="store_true",
                    help="توزيع الكابشن بنسبة الحروف — اختبار بس، قرار ٤٣٥ بيمنعه في الإنتاج")
    ap.add_argument("--sfx-root", default=None, help="جذر مكتبة المؤثرات لو مش على المسار المسجّل")
    a = ap.parse_args()

    if a.audio_self_test:
        return _audio_self_test(a)

    handlers = {"validate": cmd_validate, "plan": cmd_plan, "audio": cmd_audio,
                "mix": cmd_mix, "layers": cmd_layers, "visual": cmd_visual,
                "render": cmd_render, "seal": cmd_seal}
    try:
        if a.stage == "all":
            for st in ("validate", "plan"):
                rc = handlers[st](a)
                if rc != 0:
                    return rc
            print("\nالمراحل اللي بعدها (audio · visual · render) بمواعيدها في قرار ٤٧٢ — ٢٨ · ٢٩ · ٣٠ ديسمبر.")
            return 0
        return handlers[a.stage](a)
    except identity_mod.IdentityError as e:
        print(f"FAIL  هوية: {e}")
        return 1
    except StagePending as e:
        print(f"PENDING  {e}")
        return 4


if __name__ == "__main__":
    raise SystemExit(main())
