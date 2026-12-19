#!/usr/bin/env python3
"""غلاف آمن حول gemini-api-cli — قرار ٢٩٢.

كل القيود دي مفروضة **في الكود**، مش في التعليمات بس:

١) إصدار مثبت: لازم البايناري يقول `gemini-api 0.8.0` وإلا BLOCK.
٢) `GEMINI_NO_KEYRING=true` إلزامي + `--no-keyring` في كل نداء (الـkeychain افتراضيًا بيتقرا).
٣) أوامر ممنوعة نهائيًا: `music` (Lyria) · و`image` / `video` / `tts` (أوامر مدفوعة) —
   أي محاولة استخدام = BLOCK قبل تشغيل أي حاجة.
٤) `--stream=false --output-format json` في كل نداء.
٥) أي رسالة دفع/Billing = BLOCK فورًا، وممنوع أي retry بموديل تاني بعدها.
٦) ٥٠٣ / ٤٢٩ / timeout = retry واحد بموديل بديل **مجاني** (helium) بعد التأكد إنه على الـFree Tier.
٧) كاش SHA-256: نفس الملف بنفس السؤال مايتسألش مرتين.

المفتاح: من `GEMINI_API_KEY` في البيئة أو من ملف `--key-file` (يُكتب بـ`tools vault write-file`
ويُمسح بعد الاستخدام). ممنوع طباعته أو تسجيله.
"""
import hashlib
import json
import os
import shutil
import subprocess

PINNED_VERSION = "0.8.0"

# ممنوع نهائيًا — BLOCK قبل أي تنفيذ (قرار ٢٩٢ بند ٦)
FORBIDDEN = {
    "music": "Lyria — توليد موسيقى/آلات ممنوع على القناة",
    "image": "أمر مدفوع (nano-banana) — محتاج موافقة صريحة من اسلام",
    "video": "أمر مدفوع (omni) — محتاج موافقة صريحة من اسلام",
    "tts": "أمر مدفوع — اتشال من الاستخدام المسموح بقرار ٢٩٢",
}

# موديلات على الـFree tier — من صفحة أسعار Gemini API (١٩ ديسمبر ٢٠٢٦).
# أي موديل مش في القايمة دي بيترفض: مفيش مسار مدفوع تحت أي ظرف.
FREE_TIER_MODELS = {
    "gemini-helium",
    "gemini-4-helium",
    "gemini-4-hydrogen",
    "gemini-3.8-flash",
    "gemini-3.7-flash",
    "gemini-3.6-flash",
    "gemini-3.5-flash",
    "gemini-3.5-flash-lite",
    "gemini-decision-1",
    "gemini-decision-2",
    "gemini-transcribe-1",
    "gemini-3.5-transcribe",
}

# الأوامر اللي بتدعم --stream (غيرها بيرفض العلم)
# --stream موجود في `agent run` بس؛ باقي الأوامر بتبعت stream:false في الـbody أصلًا
# وبترفض العلم لو اتمرر (CLI_VALIDATION).
STREAM_CMDS = {"agent"}

DEFAULT_PRIMARY = "gemini-4-hydrogen"
DEFAULT_FALLBACK = "gemini-helium"

# إشارات الدفع — أي واحدة فيهم = BLOCK، ممنوع retry.
BILLING_SIGNALS = (
    "billing",
    "payment",
    "invoice",
    "paid tier required",
    "requires a billing account",
    "billing_disabled",
    "quota exceeded for paid",
    "payment required",
    "insufficient funds",
    "spend limit",
)

# إشارات مؤقتة يجوز فيها retry واحد بموديل بديل.
RETRY_SIGNALS = (
    "service_unavailable",
    "currently experiencing high demand",
    "rate_limit_error",
    "too_many_requests",
    "resource_exhausted",
    "deadline_exceeded",
    "timeout",
    "connection_error",
)


class Blocked(RuntimeError):
    """قرار ٢٩٢: توقف فوري، مفيش retry."""


class Transient(RuntimeError):
    """عطل مؤقت — يجوز retry واحد بموديل بديل."""


class CliError(RuntimeError):
    """خطأ تشغيل عادي (مش دفع ومش مؤقت)."""


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def find_binary():
    cand = os.environ.get("GEMINI_API_BIN")
    if cand:
        return cand
    w = shutil.which("gemini-api")
    if w:
        return w
    for p in ("~/.local/bin/gemini-api", "/usr/local/bin/gemini-api"):
        p = os.path.expanduser(p)
        if os.path.exists(p):
            return p
    raise CliError("مفيش gemini-api على المسار — ثبّت v%s من الـrelease بالـtag" % PINNED_VERSION)


def _key(key_file=None):
    if key_file and os.path.exists(key_file):
        with open(key_file) as f:
            return f.read().strip()
    k = os.environ.get("GEMINI_API_KEY")
    if not k:
        raise CliError("مفيش مفتاح: GEMINI_API_KEY أو --key-file")
    return k.strip()


def _env(key_file):
    e = dict(os.environ)
    e["GEMINI_API_KEY"] = _key(key_file)
    e["GEMINI_NO_KEYRING"] = "true"          # قرار ٢٩٢ بند ٢ — إلزامي
    e.pop("GEMINI_ACCESS_TOKEN", None)
    return e


_verified = {"version": None}


def check_version(binary):
    if _verified["version"]:
        return _verified["version"]
    out = subprocess.run([binary, "--version"], capture_output=True, text=True, timeout=30)
    txt = (out.stdout or "") + (out.stderr or "")
    if ("gemini-api %s" % PINNED_VERSION) not in txt:
        raise Blocked(
            "إصدار غير مثبت: متوقع gemini-api %s، اللي على المسار بيقول: %s"
            % (PINNED_VERSION, txt.strip().splitlines()[0] if txt.strip() else "؟")
        )
    _verified["version"] = PINNED_VERSION
    return PINNED_VERSION


def _guard_command(argv):
    if not argv:
        raise CliError("أمر فاضي")
    cmd = argv[0]
    if cmd in FORBIDDEN:
        raise Blocked("أمر ممنوع (قرار ٢٩٢): %s — %s" % (cmd, FORBIDDEN[cmd]))
    return cmd


def _classify(stderr_text, exit_code):
    low = (stderr_text or "").lower()
    for sig in BILLING_SIGNALS:
        if sig in low:
            raise Blocked("رسالة دفع/Billing — توقف فوري وممنوع أي retry: %s" % _short(stderr_text))
    if exit_code == 3:
        raise Blocked("فشل مصادقة — المفتاح مش صالح: %s" % _short(stderr_text))
    for sig in RETRY_SIGNALS:
        if sig in low:
            raise Transient(_short(stderr_text))
    raise CliError(_short(stderr_text))


def _short(text, n=300):
    t = (text or "").strip().replace("\n", " ")
    return t[:n]


def assert_free_model(model):
    if model not in FREE_TIER_MODELS:
        raise Blocked(
            "الموديل %s مش على الـFree tier حسب قايمة قرار ٢٩٢ — ممنوع استخدامه" % model
        )
    return model


def run(argv, key_file=None, timeout=900):
    """يشغّل أمر gemini-api ويعيد (stdout_json, stderr_text). بيرفع Blocked/Transient/CliError."""
    _guard_command(argv)
    binary = find_binary()
    check_version(binary)
    extra = ["--no-keyring", "-o", "json"]
    if argv[0] in STREAM_CMDS:
        extra.insert(1, "--stream=false")   # قرار ٢٩٢ بند ٦ — الأوامر اللي بتدعم streaming بس
    full = [binary] + list(argv) + extra
    p = subprocess.run(full, capture_output=True, text=True, env=_env(key_file), timeout=timeout)
    if p.returncode != 0:
        _classify(p.stderr or p.stdout, p.returncode)
    out = (p.stdout or "").strip()
    if not out:
        return {}, p.stderr or ""
    try:
        return json.loads(out), p.stderr or ""
    except json.JSONDecodeError:
        first = out.splitlines()[0]
        try:
            return json.loads(first), p.stderr or ""
        except json.JSONDecodeError:
            return {"_raw": out}, p.stderr or ""


def run_with_fallback(argv, model, key_file=None, primary=None, fallback=None,
                      timeout=900, record=None):
    """ينفّذ الأمر بموديل أساسي، ولو رجع عطل مؤقت يجرّب موديل بديل مجاني **مرة واحدة**.

    أي إشارة دفع = Blocked ومفيش retry (قرار ٢٩٢ بند ١).
    """
    primary = primary or model or DEFAULT_PRIMARY
    fallback = fallback or DEFAULT_FALLBACK
    assert_free_model(primary)
    assert_free_model(fallback)
    if record is not None:
        record.update({"model_requested": primary, "retries": 0})
    try:
        data, err = run(argv + ["-m", primary], key_file=key_file, timeout=timeout)
        if record is not None:
            record["model_used"] = primary
        return data, err
    except Transient as e:
        first_err = str(e)
    except Blocked:
        raise
    if record is not None:
        record.update({"retries": 1, "first_error": first_err, "model_used": fallback})
    data, err = run(argv + ["-m", fallback], key_file=key_file, timeout=timeout)
    return data, err


# ------------------------------------------------------------------ الكاش
class Cache:
    """كاش بالـSHA-256 — نفس الملف بنفس السؤال مايتسألش مرتين (قرار ٢٩٢ بند ٢)."""

    def __init__(self, path):
        self.path = path
        self.data = {}
        if os.path.exists(path):
            try:
                with open(path, encoding="utf-8") as f:
                    self.data = json.load(f)
            except Exception:
                self.data = {}

    def key(self, sha, kind, tag=""):
        return "%s|%s|%s" % (sha, kind, tag)

    def get(self, sha, kind, tag=""):
        return self.data.get(self.key(sha, kind, tag))

    def put(self, sha, kind, value, tag=""):
        self.data[self.key(sha, kind, tag)] = value
        os.makedirs(os.path.dirname(os.path.abspath(self.path)), exist_ok=True)
        with open(self.path, "w", encoding="utf-8") as f:
            json.dump(self.data, f, ensure_ascii=False, indent=1)


# --------------------------------------------------- الأوامر المسموحة فقط
def analyze(inputs, question, model=None, key_file=None, record=None, timeout=900):
    argv = ["analyze"]
    for i in inputs:
        argv += ["-i", i]
    argv.append(question)
    return run_with_fallback(argv, model or DEFAULT_PRIMARY, key_file=key_file,
                             record=record, timeout=timeout)


def decide(inputs, question, model="gemini-decision-2", key_file=None, record=None,
           timeout=900, body=None):
    argv = ["decide"]
    for i in inputs:
        argv += ["-i", i]
    if body:
        argv += ["--body", body]
    else:
        argv.append(question)
    return run_with_fallback(argv, model, key_file=key_file, record=record,
                             primary=model, fallback="gemini-decision-1", timeout=timeout)


def transcribe(path, out, fmt="srt", model="gemini-transcribe-1", key_file=None,
               record=None, timeout=1800):
    argv = ["transcribe", "-i", path, "--format", fmt, "--out", out]
    return run_with_fallback(argv, model, key_file=key_file, record=record,
                             primary=model, fallback="gemini-3.5-transcribe", timeout=timeout)


def extract_audio(video, out_path, bitrate="64k"):
    """يستخرج مسار صوت خفيف من الماستر — gemini-transcribe-1 بيقبل صوت بس،
    والموديل التاني للفيديو (gemini-4-neon) مدفوع فممنوع (قرار ٢٩٢)."""
    if not shutil.which("ffmpeg"):
        raise CliError("ffmpeg مش موجود — لازم لاستخراج الصوت قبل transcribe")
    cmd = ["ffmpeg", "-v", "error", "-y", "-i", video, "-vn",
           "-ac", "1", "-ar", "16000", "-b:a", bitrate, out_path]
    p = subprocess.run(cmd, capture_output=True, text=True, timeout=1800)
    if p.returncode != 0 or not os.path.exists(out_path):
        raise CliError("فشل استخراج الصوت: %s" % _short(p.stderr))
    return out_path


def upload(path, key_file=None, timeout=1800):
    """رفع مرة واحدة — الـURI يتعاد استخدامه لـanalyze وtranscribe (قرار ٢٩٢ بند ٢)."""
    data, _ = run(["files", "upload", path, "--wait", "--wait-timeout", "%ds" % (timeout - 60)],
                  key_file=key_file, timeout=timeout)
    if not data.get("name"):
        raise CliError("الرفع رجع من غير اسم ملف: %s" % data)
    return data


def delete_file(name, key_file=None):
    try:
        run(["files", "delete", name], key_file=key_file, timeout=120)
        return True
    except Exception:
        return False
