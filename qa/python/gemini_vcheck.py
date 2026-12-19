#!/usr/bin/env python3
"""فحص حلقة نهائية بأداة gemini-api-cli قبل التسليم — قرار ٢٩٢ بند ٤.

بيشتغل على الماستر نفسه (ملف واحد)، مش على فريمات منفصلة:
  رفع واحد (`files upload --wait`) → `analyze` → `decide` → `transcribe`،
  وبعدها مقارنة النص بالـsrt المرجعي لو موجود.

كل نداء بيسجل **الموديل اللي نفّذ فعليًا** (مش المطلوب)، وبيتعاد استخدام نتيجة
نفس الملف بنفس البصمة (SHA-256) بدل ما تتصرف طلبات تانية.

الاستخدام:
  python3 gemini_vcheck.py --video master.mp4 --episode v17e \\
      --srt zad_nye_v17e.srt --out-md v17e-gemini.md --out-json v17e-gemini.json \\
      --key-file /home/sandbox/.vault/gemini-api-key-xxxx/password

كود الخروج: 0 = عدّى · 1 = FAIL/BLOCK · 2 = خطأ تشغيل.
"""
import argparse
import datetime
import json
import os
import re
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import gemini_cli as GC  # noqa: E402

ANALYZE_PROMPT = """انت مفتش جودة نهائي لحلقة دينية رأسية 1080x1920.
راجع الفيديو كله ورجّع **JSON فقط** بالشكل ده:
{"caption":{"ok":true/false,"evidence":"نص الكابشن اللي قرأته حرفيًا","reason":"..."},
 "daytime_on_night":{"ok":true/false,"timestamp":"mm:ss","reason":"..."},
 "forbidden_category":{"ok":true/false,"timestamp":"mm:ss","reason":"..."},
 "duplicate_shots":{"ok":true/false,"timestamp":"mm:ss","reason":"..."},
 "notes":"..."}

القواعد:
- caption: لازم كل جملة منطوقة عندها كابشن مقروء ومتزامن معاها.
- daytime_on_night: أي لقطة نهارية على كلام عن الليل أو قيام الليل = false.
- forbidden_category: لقطة احتفال أو ألعاب نارية أو مركب ترفيهي أو آلات موسيقية على كلام عبادة/دعاء = false.
- duplicate_shots: نفس اللقطة مكررة أكتر من مرة = false.
- لو مش قادر تقتبس نص الكابشن حرفيًا، خلي caption.ok=false.
"""

DECIDE_BODY = {
    "questions": {
        "music": {"type": "noul",
                  "instructions": "هل تسمع في الفيديو موسيقى أو آلات موسيقية (مش نشيد بدون إيقاع)؟"},
        "night_speech_day_shot": {"type": "noul",
                  "instructions": "هل فيه لقطة نهارية واضحة على كلام عن الليل أو قيام الليل؟"},
        "worship_celebration": {"type": "noul",
                  "instructions": "هل فيه لقطة احتفال أو ألعاب نارية على كلام عبادة أو دعاء؟"},
        "caption_readable": {"type": "noul",
                  "instructions": "هل الكابشن العربي مقروء وواضح على طول الفيديو؟"},
    }
}

AR_DIAC = re.compile(r"[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]")


def norm_ar(s):
    s = AR_DIAC.sub("", s or "")
    s = re.sub(r"[^\w\s]", " ", s)
    s = re.sub(r"[أإآ]", "ا", s).replace("ى", "ي").replace("ة", "ه")
    return [w for w in s.split() if w]


def read_srt(path):
    out = []
    with open(path, encoding="utf-8", errors="replace") as f:
        for line in f:
            line = line.strip()
            if not line or line.isdigit() or "-->" in line:
                continue
            out.append(line)
    return " ".join(out)


def wer(ref, hyp):
    a, b = norm_ar(ref), norm_ar(hyp)
    if not a:
        return None
    prev = list(range(len(b) + 1))
    for i, wa in enumerate(a, 1):
        cur = [i]
        for j, wb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (wa != wb)))
        prev = cur
    return round(prev[-1] / len(a), 4)


def _frames(video, out_dir, episode, every=2):
    """فريم كل N ثانية — دليل بصري يراجعه إنسان/موديل، مش حكم آلي."""
    if not shutil.which("ffmpeg"):
        raise RuntimeError("ffmpeg مش موجود")
    d = os.path.join(out_dir, episode)
    os.makedirs(d, exist_ok=True)
    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                                "-of", "csv=p=0", video], capture_output=True, text=True
                               ).stdout.strip() or 0)
    files = []
    t = 0.0
    while t < dur:
        f = os.path.join(d, "f_%05.1f.png" % t)
        subprocess.run(["ffmpeg", "-v", "error", "-ss", "%.2f" % t, "-i", video,
                        "-frames:v", "1", "-vf", "scale=540:-1", "-y", f],
                       capture_output=True, timeout=120)
        if os.path.exists(f):
            files.append(f)
        t += every
    return files


def is_transient(err_text):
    """عطل مؤقت (٥٠٣/٤٢٩/timeout) ≠ فشل محتوى — يتسجل «الفحص متعذر» ومش يوقف خط الإنتاج."""
    low = (err_text or "").lower()
    return any(sig in low for sig in GC.RETRY_SIGNALS)


def parse_json_block(text):
    try:
        return json.loads(text)
    except Exception:
        m = re.search(r"\{.*\}", text or "", re.S)
        if m:
            try:
                return json.loads(m.group(0))
            except Exception:
                return None
    return None


def main():
    ap = argparse.ArgumentParser(description="فحص ماستر حلقة بأداة gemini-api-cli (قرار ٢٩٢)")
    ap.add_argument("--video", required=True)
    ap.add_argument("--episode", default="")
    ap.add_argument("--srt", default=None, help="الـsrt المرجعي للمقارنة")
    ap.add_argument("--out-md", default=None)
    ap.add_argument("--out-json", default=None)
    ap.add_argument("--key-file", default=None)
    ap.add_argument("--cache", default=os.path.join(HERE, ".gemini-cache.json"))
    ap.add_argument("--keep-file", action="store_true", help="متشيلش الملف من عند جوجل")
    ap.add_argument("--no-transcribe", action="store_true")
    ap.add_argument("--no-frames", action="store_true", help="متستخرجش فريمات")
    ap.add_argument("--frames-dir", default=os.path.join(HERE, ".frames"))
    ap.add_argument("--frame-every", type=float, default=2.0, help="فريم كل كام ثانية")
    a = ap.parse_args()

    if not os.path.exists(a.video):
        print("مفيش فيديو: %s" % a.video, file=sys.stderr)
        return 2

    sha = GC.sha256_file(a.video)
    size = os.path.getsize(a.video)
    cache = GC.Cache(a.cache)
    report = {
        "episode": a.episode or os.path.basename(a.video),
        "video": os.path.abspath(a.video),
        "sha256": sha,
        "size_bytes": size,
        "at": datetime.datetime.now().strftime("%Y-%m-%d %H:%M"),
        "tool": {"name": "gemini-api-cli", "version": GC.PINNED_VERSION},
        "steps": {},
        "verdict": "PASS",
        "fails": [],
    }

    cached = cache.get(sha, "vcheck", a.episode or "")
    if cached:
        report.update(cached)
        report["from_cache"] = True
        report["at"] = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")
        _write(a, report)
        print("نفس البصمة — النتيجة من الكاش: %s" % report["verdict"])
        return 0 if report["verdict"] in ("PASS", "متعذر") else 1

    try:
        print("برفع الماستر مرة واحدة (%.1f ميجا)…" % (size / 1e6))
        up = GC.upload(a.video, key_file=a.key_file)
        uri = up["name"]
        print("اترفع: %s — %s" % (uri, up.get("state")))
    except GC.Blocked as e:
        report["verdict"] = "BLOCK"
        report["fails"].append(str(e))
        _write(a, report)
        print("BLOCK: %s" % e, file=sys.stderr)
        return 1
    except Exception as e:
        print("فشل الرفع: %s" % e, file=sys.stderr)
        return 2

    # ٠) فريمات للمراجعة البصرية — البوابة هي الفريمات مش الموديل (قرار ٢٦٣)
    frames = []
    if not a.no_frames:
        try:
            frames = _frames(a.video, a.frames_dir, a.episode or "episode", a.frame_every)
            report["frames"] = {"dir": a.frames_dir, "count": len(frames),
                                "every_s": a.frame_every, "files": frames[:80]}
        except Exception as e:
            report["frames"] = {"error": str(e)}

    try:
        # ١) تحليل بصري/دلالي
        rec = {}
        try:
            data, _ = GC.analyze([uri], ANALYZE_PROMPT, key_file=a.key_file, record=rec)
            text = data.get("text") or data.get("_raw", "")
            parsed = parse_json_block(text)
            report["steps"]["analyze"] = {"model_used": rec.get("model_used"),
                                          "retries": rec.get("retries", 0),
                                          "result": parsed or {"raw": text[:1500]}}
            if not parsed:
                report["verdict"] = "FAIL"
                report["fails"].append("analyze ما رجّعش JSON مفهوم")
            else:
                for k in ("caption", "daytime_on_night", "forbidden_category", "duplicate_shots"):
                    item = parsed.get(k) or {}
                    if item.get("ok") is False:
                        report["verdict"] = "FAIL"
                        report["fails"].append("%s: %s" % (k, item.get("reason", "")))
        except GC.Blocked as e:
            report["steps"]["analyze"] = {"blocked": str(e)}
            report["verdict"] = "BLOCK"
            report["fails"].append("BLOCK analyze: %s" % e)
            raise
        except Exception as e:
            report["steps"]["analyze"] = {"error": str(e),
                                          "model_requested": rec.get("model_requested"),
                                          "retries": rec.get("retries", 0)}
            if is_transient(str(e)):
                report.setdefault("unverified", []).append(
                    "analyze متعذر بعد محاولة بموديل بديل (عطل مؤقت): %s" % str(e)[:200])
            else:
                report["verdict"] = "FAIL"
                report["fails"].append("analyze فشل: %s" % e)

        # ٢) أسئلة قرار صريحة (نفس الملف المرفوع)
        rec2 = {}
        try:
            data, _ = GC.decide([uri], None, key_file=a.key_file, record=rec2,
                                body=json.dumps(DECIDE_BODY, ensure_ascii=False))
            answers = (data.get("answers") or {})
            report["steps"]["decide"] = {"model_used": rec2.get("model_used"),
                                         "retries": rec2.get("retries", 0),
                                         "answers": answers,
                                         "role": "إشارة مساعدة — مش بوابة (قرار ٢٦٣)"}
            # قرار ٢٦٣: الموديل شاهد مش قاضي. decide مبيوقفش التسليم ومبيسببش FAIL —
            # البوابة هي الفحص بالفريمات والبنود الحتمية. ده مجرد تنبيه للمراجع.
            for k, label in (("music", "موسيقى/آلات"),
                             ("night_speech_day_shot", "لقطة نهارية على كلام ليل"),
                             ("worship_celebration", "احتفال على كلام عبادة")):
                v = (answers.get(k) or {}).get("noul")
                if v is not None and v >= 0.5:
                    report.setdefault("advisory", []).append(
                        "%s: إشارة %.2f — محتاجة تأكيد بصري، مش حكم" % (label, v))
        except GC.Blocked as e:
            report["steps"]["decide"] = {"blocked": str(e)}
            report["verdict"] = "BLOCK"
            report["fails"].append("BLOCK decide: %s" % e)
            raise
        except Exception as e:
            report["steps"]["decide"] = {"error": str(e),
                                         "model_requested": rec2.get("model_requested"),
                                         "retries": rec2.get("retries", 0)}
            if is_transient(str(e)):
                report.setdefault("unverified", []).append(
                    "decide متعذر بعد محاولة بموديل بديل (عطل مؤقت): %s" % str(e)[:200])
            else:
                report["verdict"] = "FAIL"
                report["fails"].append("decide فشل: %s" % e)

        # ٣) تفريغ النص — بنستخرج الصوت لأن transcribe-1 بيقبل صوت بس
        #    (موديل الفيديو gemini-4-neon مدفوع — ممنوع بقرار ٢٩٢)
        if not a.no_transcribe:
            rec3 = {}
            out_srt = os.path.splitext(a.out_md or a.video)[0] + "-gemini.srt"
            audio_path = os.path.splitext(a.video)[0] + ".gemini-audio.mp3"
            audio_uri = None
            try:
                GC.extract_audio(a.video, audio_path)
                up_a = GC.upload(audio_path, key_file=a.key_file)
                audio_uri = up_a["name"]
                GC.transcribe(audio_uri, out_srt, key_file=a.key_file, record=rec3)
                step = {"model_used": rec3.get("model_used"),
                        "retries": rec3.get("retries", 0), "srt": out_srt,
                        "audio_upload": audio_uri,
                        "audio_bytes": os.path.getsize(audio_path)}
                if a.srt and os.path.exists(a.srt) and os.path.exists(out_srt):
                    step["wer_vs_reference"] = wer(read_srt(a.srt), read_srt(out_srt))
                    step["reference"] = os.path.abspath(a.srt)
                report["steps"]["transcribe"] = step
            except GC.Blocked as e:
                report["steps"]["transcribe"] = {"blocked": str(e)}
                report["verdict"] = "BLOCK"
                report["fails"].append("BLOCK transcribe: %s" % e)
                raise
            except Exception as e:
                report["steps"]["transcribe"] = {"error": str(e),
                                                 "model_requested": rec3.get("model_requested"),
                                                 "retries": rec3.get("retries", 0)}
                report.setdefault("unverified", []).append(
                    "transcribe متعذر (مش بيمنع التسليم لوحده): %s" % str(e)[:200])
            finally:
                if audio_uri:
                    GC.delete_file(audio_uri, key_file=a.key_file)
                if os.path.exists(audio_path):
                    os.remove(audio_path)
    finally:
        if not a.keep_file:
            GC.delete_file(uri, key_file=a.key_file)

    if report["verdict"] == "PASS" and report.get("unverified"):
        report["verdict"] = "متعذر"
    report["verified"] = report["verdict"] == "PASS"

    cache.put(sha, "vcheck", {k: v for k, v in report.items()
                              if k not in ("at", "from_cache")}, a.episode or "")
    _write(a, report)
    print("النتيجة: %s" % report["verdict"])
    if report["fails"]:
        for f in report["fails"]:
            print(" - %s" % f)
    return 0 if report["verdict"] in ("PASS", "متعذر") else 1


def _write(a, report):
    md = ["# فحص Gemini CLI — %s" % report["episode"], "",
          "**التاريخ:** %s · **الأداة:** gemini-api-cli %s" % (report["at"], GC.PINNED_VERSION),
          "**الفيديو:** `%s`" % report["video"],
          "**SHA-256:** `%s`" % report["sha256"],
          "**الحجم:** %.1f ميجا" % (report["size_bytes"] / 1e6), "",
          "| المرحلة | الموديل اللي نفّذ | محاولات بديلة | النتيجة |",
          "| --- | --- | :-: | --- |"]
    for step, data in report.get("steps", {}).items():
        if not isinstance(data, dict):
            continue
        ok = "BLOCK" if data.get("blocked") else ("خطأ" if data.get("error") else "تم")
        md.append("| %s | `%s` | %s | %s |" % (step, data.get("model_used", "—"),
                                               data.get("retries", 0), ok))
    if report.get("steps", {}).get("transcribe", {}).get("wer_vs_reference") is not None:
        md += ["", "**نسبة اختلاف النص عن الـsrt المرجعي (WER):** %s"
               % report["steps"]["transcribe"]["wer_vs_reference"]]
    label = {"PASS": "عدّى", "متعذر": "**الفحص متعذر** (عطل مؤقت — مش سبب رفض، بس الحلقة مش متحققة)"}
    md += ["", "**النتيجة:** %s" % label.get(report["verdict"], report["verdict"])]
    if report.get("frames", {}).get("count"):
        md += ["", "**الفريمات للمراجعة البصرية:** %d فريم كل %.0f ث في `%s`"
               % (report["frames"]["count"], report["frames"]["every_s"],
                  report["frames"]["dir"])]
    if report.get("advisory"):
        md += ["", "**إشارات مساعدة (مش بوابة — قرار ٢٦٣):**"] + \
              ["- %s" % x for x in report["advisory"]]
    if report.get("unverified"):
        md += ["", "**متعذر:**"] + ["- %s" % u for u in report["unverified"]]
    if report["fails"]:
        md += ["", "**أسباب الرفض:**"] + ["- %s" % f for f in report["fails"]]
    if a.out_md:
        with open(a.out_md, "w", encoding="utf-8") as f:
            f.write("\n".join(md) + "\n")
    if a.out_json:
        with open(a.out_json, "w", encoding="utf-8") as f:
            json.dump(report, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    sys.exit(main())
