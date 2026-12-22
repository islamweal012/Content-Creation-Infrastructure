#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""caption_sync — تزامن الكابشن (SRT) مع الكلام الحقيقي بـGroq word timestamps.

الفكرة: الكابشن بيتظبط بالإيد على الخريطة، فبيزحف عن النطق. الأداة دي بتسأل موديل
بيطلّع تايمنج لكل كلمة (whisper-large-v3 على Groq)، وبتحاذي كلمات الـSRT مع كلمات
اللي الموديل سمعه، وبتطلع لكل كايدة: زحف البداية والنهاية + عدد الكلمات اللي
اتطابقت + الكلمة اللي الحد واقف عليها، وبعدين SRT مصحح.

مبدأ حاكم: **نص الكايدة ما بيتغيّرش ولا كلمة** — التايمنج بس.

الاستخدام:
  python3 qa/caption_sync.py --audio ep01.wav --srt ep01_fix3.srt \\
      --out ep01.sync.srt --json ep01.sync.json

  python3 qa/caption_sync.py --self-test        # فحص المحاذي بدون شبكة ولا فلوس

الحكم (قاعدة القبول): FAIL لو أي كايدة زحفها > --max-drift (افتراضي ٠٫٥ ث)،
أو أقل من --min-coverage (افتراضي ٠٫٥) من كلماتها اتطابقت — «مش قادر أتحقق»
مش «ناجح». مفيش تخفيف للمعيار.

قاعدة إلزامية (٢١ ديسمبر ٢٠٢٦ — أمر main، مسجّلة في qa/failure_ledger.json ERR-T-27):
**أي كايدة الأداة حرّكتها أكتر من ٢ ث تتسمع بالودن قبل القبول.** السبب: الأداة بتقيس
مقابل التفريغ (الـASR) مش مقابل الحقيقة — لو الموديل دمج كلام سريع وحطّه بدري،
التايمنج الجديد يطلع «متسق» مع التفريغ وهو غلط. عشان كده كل كايدة زي دي بتتعلم في
الـSRT بسطر `# يحتاج تسميع`، وبتطلع في تقرير الـJSON تحت `needs_ear`.
(الملف اللي فيه السطر ده **مايترندرش** — شيله قبل الرندر.)

حدود القاعدة (اتقاس على «رجب ١»): العلامة بتشتغل على الإزاحة اللي **الأداة عملتها**،
فلو التفريغ نفسه غلط في منطقة معينة (كايدة #٣١: الموديل دمج كلام سريع وحطّه بدري
٤ ث) الإزاحة تطلع صغيرة (١٫٢٦ ث) والكايدة تعدّي. عشان كده أي حلقة جديدة:
سمّع **٣ نقاط على الأقل** (بداية · وسط · آخر) بالودن جنب الأداة.

المفتاح: GROQ_API_KEY من البيئة، أو --key-file، أو ملف الفولت (glob على
/home/sandbox/.vault/groq-api-key-*/password). المفتاح مبيتطبعش ولا بيتكتب في أي مخرَج.
"""

import argparse
import glob
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import uuid

# ------------------------------------------------------------------ ثوابت Groq
GROQ_URL = "https://api.groq.com/openai/v1/audio/transcriptions"

# من دوكس Groq (اتقرأ ٢١ ديسمبر ٢٠٢٦): التكلفة لكل ساعة صوت.
COST_PER_HOUR = {"whisper-large-v3": 0.111, "whisper-large-v3-turbo": 0.04}
DEFAULT_MODEL = "whisper-large-v3"

# حدود الرفع: ٢٥ ميجا free tier · ١٠٠ ميجا dev tier. بنسيب هامش ونرفع ٢٤.
MAX_UPLOAD_FREE = 25 * 1024 * 1024
SAFE_UPLOAD = 24 * 1024 * 1024
MIN_BILLED_SEC = 10.0          # أي طلب أقل من ١٠ ث بيتحسب ١٠ ث
PROMPT_MAX_BYTES = 880         # Groq بيرفض أي prompt أطول من ٨٩٦ بايت UTF-8 (invalid_prompt)
SUPPORTED_EXT = {".flac", ".mp3", ".mp4", ".mpeg", ".mpga", ".m4a", ".ogg", ".wav", ".webm"}

# سقوف الباقة المجانية الرسمية (تحديث ١٤ ديسمبر ٢٠٢٦ — قرار اسلام ٢٢ ديسمبر):
#   ساعتان صوت/يوم (ASD 7200) · ٣٠ دقيقة صوت/ساعة (ASH 1800) · ١٠٠ طلب/يوم (RPD 100) · ١٠ طلبات/دقيقة (RPM 10)
# الأداة بتتحقق منها **قبل** ما تبعت الطلب، وبترفض لو الطلب هيكسر سقف — مش بتحاول وتفشل.
CAPS = {"ASD": 7200, "ASH": 1800, "RPD": 100, "RPM": 10}
DOC_RATE_LIMITS = {"RPM": CAPS["RPM"], "RPD": CAPS["RPD"],
                   "ASH": CAPS["ASH"], "ASD": CAPS["ASD"]}

# ------------------------------------------------------------------ تطبيع عربي
# نفس تطبيع qa/transcript_check.mjs + qa/python/caption.py: اختلاف إملاء الـASR
# عن الـSRT مايبقاش فشل.
TASHKEEL = re.compile(r"[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]")
AR_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")


def norm(s):
    s = (s or "").translate(AR_DIGITS)
    s = TASHKEEL.sub("", s)
    s = s.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا").replace("ٱ", "ا")
    s = s.replace("ى", "ي").replace("ة", "ه").replace("ئ", "ي").replace("ؤ", "و")
    s = re.sub(r"[^\w\s]", " ", s, flags=re.UNICODE)
    s = re.sub(r"[^\w\u0621-\u064a0-9 ]", " ", s)
    return re.sub(r"\s+", " ", s).strip().lower()


def tokens(text):
    return [t for t in norm(text).split(" ") if t]


# ------------------------------------------------------------------ أدوات مساعدة
def run(cmd, **kw):
    return subprocess.run(cmd, capture_output=True, text=True, **kw)


def probe_duration(path):
    p = run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
             "-of", "default=nw=1:nk=1", path])
    try:
        return float(p.stdout.strip())
    except ValueError:
        raise SystemExit("ffprobe مقدرش يقرا المدة: %s" % (p.stderr.strip()[:200] or path))


def find_key(key_file=None):
    if key_file:
        if not os.path.exists(key_file):
            raise SystemExit("ملف المفتاح مش موجود: %s" % key_file)
        return open(key_file, encoding="utf-8").read().strip()
    k = os.environ.get("GROQ_API_KEY")
    if k and k.strip():
        return k.strip()
    for p in sorted(glob.glob("/home/sandbox/.vault/groq-api-key-*/password")):
        v = open(p, encoding="utf-8").read().strip()
        if v:
            return v
    raise SystemExit("مفيش مفتاح Groq: حدّد GROQ_API_KEY أو --key-file "
                     "(أو اسحب المفتاح من الخزنة بـ tools vault write-file)")


def srt_time(t):
    if t < 0:
        t = 0.0
    ms = int(round(t * 1000))
    h, ms = divmod(ms, 3600000)
    m, ms = divmod(ms, 60000)
    s, ms = divmod(ms, 1000)
    return "%02d:%02d:%02d,%03d" % (h, m, s, ms)


def parse_srt_time(x):
    x = x.strip().replace(".", ",")
    h, m, rest = x.split(":")
    s, ms = rest.split(",")
    return int(h) * 3600 + int(m) * 60 + int(s) + int(ms.ljust(3, "0")) / 1000.0


def parse_srt(path):
    raw = open(path, encoding="utf-8-sig").read().replace("\r\n", "\n").replace("\r", "\n")
    cues = []
    for block in re.split(r"\n\s*\n", raw.strip()):
        lines = [l for l in block.split("\n") if l.strip() != ""]
        if not lines:
            continue
        i = 0
        if re.fullmatch(r"\d+", lines[0].strip()):
            i = 1
        if i >= len(lines) or "-->" not in lines[i]:
            continue
        a, b = [parse_srt_time(z) for z in lines[i].split("-->")]
        text = "\n".join(l for l in lines[i + 1:] if not l.lstrip().startswith("#")).strip()
        cues.append({"index": len(cues) + 1, "start": a, "end": b, "text": text})
    if not cues:
        raise SystemExit("مفيش كايدات في الـSRT: %s" % path)
    return cues


def write_srt(path, cues, comments=False):
    """نص الكايدة زي ما هو. علامة «# يحتاج تسميع» **مش** بتتكتب في الـSRT افتراضيًا —
    بتتكتب في ملف JSON جانبه، عشان مستحيل توصل للرندر (قرار ٢٢ ديسمبر)."""
    out = []
    for i, c in enumerate(cues, 1):
        body = c["text"]
        if comments and c.get("needs_ear"):
            body += "\n# يحتاج تسميع"
        out.append("%d\n%s --> %s\n%s\n" % (i, srt_time(c["new_start"]),
                                            srt_time(c["new_end"]), body))
    open(path, "w", encoding="utf-8").write("\n".join(out))


# ------------------------------------------------------------------ كاش وسقوف
def audio_sha(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def words_cache(cache_dir, sha, model, lang):
    return os.path.join(cache_dir, "words-%s-%s-%s.json" % (sha[:32], model, lang))


class Usage:
    """عدّاد محلي لاستهلاك Groq — بيحمي سقوف الباقة قبل ما الطلب يتبعت."""

    def __init__(self, path):
        self.path = path
        self.d = {}
        if os.path.exists(path):
            try:
                self.d = json.load(open(path, encoding="utf-8"))
            except Exception:
                self.d = {}

    def _roll(self):
        now = time.localtime()
        day, hour, minute = (time.strftime("%Y-%m-%d", now),
                             time.strftime("%Y-%m-%dT%H", now),
                             time.strftime("%Y-%m-%dT%H:%M", now))
        if self.d.get("day") != day:
            self.d = {"day": day, "day_requests": 0, "day_audio": 0.0,
                      "hour": hour, "hour_audio": 0.0,
                      "minute": minute, "minute_requests": 0}
        if self.d.get("hour") != hour:
            self.d["hour"], self.d["hour_audio"] = hour, 0.0
        if self.d.get("minute") != minute:
            self.d["minute"], self.d["minute_requests"] = minute, 0
        return now

    def check(self, seconds, log=print):
        """يرفض (SystemExit) لو الطلب هيكسر سقف يومي/ساعة · وبيبطّئ لو سقف الدقيقة."""
        now = self._roll()
        billed = max(MIN_BILLED_SEC, seconds)
        bad = []
        if self.d["day_requests"] + 1 > CAPS["RPD"]:
            bad.append("RPD %d/%d طلب في اليوم" % (self.d["day_requests"], CAPS["RPD"]))
        if self.d["day_audio"] + billed > CAPS["ASD"]:
            bad.append("ASD %.0f/%.0f ث صوت في اليوم" % (self.d["day_audio"], CAPS["ASD"]))
        if self.d["hour_audio"] + billed > CAPS["ASH"]:
            bad.append("ASH %.0f/%.0f ث صوت في الساعة" % (self.d["hour_audio"], CAPS["ASH"]))
        if bad:
            raise SystemExit("مرفوض قبل الطلب — هيكسر سقف الباقة المجانية: "
                             + " · ".join(bad) + "\n(مفيش طلب اتبعت لـGroq)")
        if self.d["minute_requests"] + 1 > CAPS["RPM"]:
            wait = 61 - now.tm_sec
            log("سقف الدقيقة (%d/%d) — هستنى %d ث" % (self.d["minute_requests"], CAPS["RPM"], wait))
            time.sleep(wait)
            return self.check(seconds, log)
        return True

    def record(self, seconds):
        self._roll()
        billed = max(MIN_BILLED_SEC, seconds)
        self.d["day_requests"] += 1
        self.d["minute_requests"] += 1
        self.d["day_audio"] += billed
        self.d["hour_audio"] += billed
        d = os.path.dirname(self.path)
        if d:
            os.makedirs(d, exist_ok=True)
        json.dump(self.d, open(self.path, "w", encoding="utf-8"), ensure_ascii=False)

    def summary(self):
        self._roll()
        return ("اليوم: %d/%d طلب · %.0f/%.0f ث صوت · الساعة: %.0f/%.0f ث"
                % (self.d["day_requests"], CAPS["RPD"], self.d["day_audio"], CAPS["ASD"],
                   self.d["hour_audio"], CAPS["ASH"]))


# ------------------------------------------------------------------ الصوت
def encode(src, out, ss=None, to=None):
    cmd = ["ffmpeg", "-y", "-v", "error"]
    if ss is not None:
        cmd += ["-ss", "%.3f" % ss]
    if to is not None:
        cmd += ["-to", "%.3f" % to]
    cmd += ["-i", src, "-vn", "-map", "0:a:0", "-ar", "16000", "-ac", "1",
            "-c:a", "flac", out]
    p = run(cmd)
    if p.returncode != 0 or not os.path.exists(out):
        raise SystemExit("ffmpeg فشل في تحويل الصوت: %s" % p.stderr.strip()[:300])
    return out


def prep_audio(src, workdir, log, chunk_sec=0):
    """ffmpeg → 16kHz mono FLAC (نفس اللي Groq بيعمله جوه، بدون خسارة دقة)."""
    dur = probe_duration(src)
    out = os.path.join(workdir, "audio16k.flac")
    encode(src, out)
    size = os.path.getsize(out)
    log("صوت: %.2f ث · الأصل %.1f ميجا → 16k mono FLAC %.1f ميجا"
        % (dur, os.path.getsize(src) / 1e6, size / 1e6))
    if chunk_sec and dur > chunk_sec * 1.3:
        log("هيتقسّم نوافذ %.0f ث (تقسيم على سكتات) — كل نافذة طلب لوحده" % chunk_sec)
        return chunk_audio(src, dur, workdir, log, target=chunk_sec), dur
    if size <= SAFE_UPLOAD:
        return [(out, 0.0, dur)], dur
    log("أكبر من حد الرفع الآمن — هيتقسّم على سكتات")
    return chunk_audio(src, dur, workdir, log), dur


def _silences(src):
    p = run(["ffmpeg", "-v", "info", "-i", src, "-af",
             "silencedetect=noise=-35dB:d=0.35", "-f", "null", "-"])
    starts = [float(m) for m in re.findall(r"silence_start: ([\d.]+)", p.stderr)]
    ends = [float(m) for m in re.findall(r"silence_end: ([\d.]+)", p.stderr)]
    return [((a + b) / 2.0) for a, b in zip(starts, ends)]


def chunk_audio(src, dur, workdir, log, target=420.0, overlap=1.5):
    mids = _silences(src)
    cuts, t = [], target
    guard = 0
    while t < dur - 5 and guard < 200:
        guard += 1
        floor = (cuts[-1] + 5.0) if cuts else 1.0
        # بنقبل سكتة قريبة (±١٢ ث) بس — وإلا نقطع على الشبكة، عشان النوافذ تفضل قصيرة
        cand = [m for m in mids if m > floor and abs(m - t) <= 12.0]
        cut = min(cand, key=lambda m: abs(m - t)) if cand else t
        if cut <= floor:                      # لازم يتقدّم دايمًا — ده كان بيلف في مكانه
            cut = max(t, floor + target / 2.0)
        cuts.append(cut)
        t = cut + target
    segs = []
    bounds = [0.0] + cuts + [dur]
    for i in range(len(bounds) - 1):
        s = max(0.0, bounds[i] - (overlap if i else 0.0))
        e = min(dur, bounds[i + 1] + (overlap if i + 1 < len(bounds) - 1 else 0.0))
        if e - s < 1.0:
            continue
        out = os.path.join(workdir, "chunk%02d.flac" % i)
        p = run(["ffmpeg", "-y", "-v", "error", "-ss", "%.3f" % s, "-to", "%.3f" % e,
                 "-i", src, "-vn", "-map", "0:a:0", "-ar", "16000", "-ac", "1",
                 "-c:a", "flac", out])
        if p.returncode != 0:
            raise SystemExit("ffmpeg فشل في تقسيم الصوت: %s" % p.stderr.strip()[:300])
        if os.path.getsize(out) > SAFE_UPLOAD and target > 90:
            log("جزء %.0f–%.0f لسه كبير — بنقسّم أقصر" % (s, e))
            return chunk_audio(src, dur, workdir, log, target=target / 2, overlap=overlap)
        segs.append((out, s, e - s))
    return segs


# ------------------------------------------------------------------ Groq
def post_audio(path, key, model, language, prompt=None, timeout=900, log=print):
    boundary = "----capseq" + uuid.uuid4().hex
    parts = []

    def field(name, value):
        parts.append(("--%s\r\nContent-Disposition: form-data; name=\"%s\"\r\n\r\n%s\r\n"
                      % (boundary, name, value)).encode("utf-8"))

    field("model", model)
    field("response_format", "verbose_json")
    field("language", language)
    field("temperature", "0")
    field("timestamp_granularities[]", "word")
    if prompt:
        field("prompt", prompt)

    fname = os.path.basename(path)
    parts.append(("--%s\r\nContent-Disposition: form-data; name=\"file\"; filename=\"%s\"\r\n"
                  "Content-Type: application/octet-stream\r\n\r\n" % (boundary, fname)).encode("utf-8"))
    parts.append(open(path, "rb").read())
    parts.append(("\r\n--%s--\r\n" % boundary).encode("utf-8"))
    body = b"".join(parts)

    attempt = 0
    while True:
        req = urllib.request.Request(GROQ_URL, data=body, headers={
            "Authorization": "Bearer " + key,
            "Content-Type": "multipart/form-data; boundary=" + boundary,
            "Accept": "application/json",
            # Cloudflare بيحجب User-Agent بتاع urllib الافتراضي (1010) — بنعلن نفسنا
            "User-Agent": "caption_sync/1.0 (+qa/zad-fi-daqqa)",
        })
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                hdrs = dict(r.headers)
                return json.loads(r.read().decode("utf-8")), hdrs
        except urllib.error.HTTPError as e:
            body_txt = e.read().decode("utf-8", "replace")
            if e.code == 429 and attempt < 3:
                wait = 5.0
                m = re.search(r"retry-after\"?:?\s*([\d.]+)", body_txt) or \
                    re.search(r"try again in ([\d.]+)", body_txt, re.I)
                if m:
                    wait = min(60.0, float(m.group(1)) + 1.0)
                elif e.headers.get("retry-after"):
                    wait = min(60.0, float(e.headers.get("retry-after")) + 1.0)
                log("429 — حد المعدل. هستنى %.1f ث (محاولة %d/3)" % (wait, attempt + 1))
                time.sleep(wait)
                attempt += 1
                continue
            if e.code == 401:
                raise SystemExit("Groq رفض المفتاح (401). المفتاح غلط أو ملغي.")
            if e.code == 413:
                raise SystemExit("الملف أكبر من حد الرفع (413).")
            raise SystemExit("Groq %d: %s" % (e.code, body_txt[:400]))
        except urllib.error.URLError as e:
            raise SystemExit("مش قادر أوصل لـGroq: %s" % e.reason)


def transcribe(path, key, model, language, prompt=None, log=print):
    data, hdrs = post_audio(path, key, model, language, prompt, log=log)
    words = []
    for w in (data.get("words") or []):
        t = norm(w.get("word", ""))
        if not t:
            continue
        words.append({"w": t, "start": float(w["start"]), "end": float(w["end"])})
    return words, data, hdrs


# ------------------------------------------------------------------ المحاذاة
def lev(a, b, cap=3):
    if a == b:
        return 0
    if abs(len(a) - len(b)) > cap:
        return 99
    prev = list(range(len(b) + 1))
    for i in range(1, len(a) + 1):
        cur = [i]
        for j in range(1, len(b) + 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1,
                           prev[j - 1] + (a[i - 1] != b[j - 1])))
        prev = cur
    return prev[-1]


CLITICS = ("وال", "بال", "فال", "كال", "لل", "ال", "و", "ف", "ب", "ل", "ك")


def strip_clitic(w):
    for p in CLITICS:
        if w.startswith(p) and len(w) - len(p) >= 3:
            return w[len(p):]
    return w


def token_score(a, b):
    """مطابقة كلمة SRT بكلمة ASR — بعد التطبيع."""
    if a == b:
        return 3.0
    if strip_clitic(a) == strip_clitic(b):
        return 2.2
    d = lev(a, b)
    if len(a) >= 4 and len(b) >= 4 and d <= 1:
        return 2.0
    if len(a) >= 5 and len(b) >= 5 and d <= 2:
        return 1.0
    return -1.0


GAP_CUE = -0.9      # كلمة في الـSRT مش مسموعة في الـASR
GAP_ASR = -0.7      # كلمة سمعها الموديل ومش في الـSRT
BAND_PENALTY = 0.6  # لكل ثانية بعيدة عن الموضع المتوقع


def align(cues, words, band=1.5, coef=BAND_PENALTY, expected=None):
    """Needleman-Wunsch رتيب: سلسلة كلمات الـSRT كلها × سلسلة كلمات الـASR كلها.

    مفيش نافذة لكل كايدة — الكايدة بتاخد موضعها من الترتيب العام للكلام بس.
    """
    ct = []   # (cue_idx, token, expected_time)
    for ci, c in enumerate(cues):
        toks = tokens(c["text"])
        n = max(1, len(toks))
        for k, t in enumerate(toks):
            if expected is not None and ci < len(expected):
                a, b = expected[ci]
            else:
                a, b = c["start"], c["end"]
            ct.append((ci, t, a + (k + 0.5) / n * (b - a)))
    N, M = len(ct), len(words)
    if N == 0:
        return []
    if M == 0:
        return [[] for _ in cues]

    NEG = float("-inf")
    score = [[NEG] * (M + 1) for _ in range(N + 1)]
    ptr = [[0] * (M + 1) for _ in range(N + 1)]
    score[0][0] = 0.0
    for i in range(N + 1):
        row, prow = score[i], (score[i - 1] if i else None)
        for j in range(M + 1):
            s = row[j]
            if s == NEG:
                continue
            if i < N:
                v = s + GAP_CUE
                if v > score[i + 1][j]:
                    score[i + 1][j] = v
                    ptr[i + 1][j] = 1          # تخطي كلمة SRT
            if j < M:
                v = s + GAP_ASR
                if v > row[j + 1]:
                    row[j + 1] = v
                    ptr[i][j + 1] = 2          # تخطي كلمة ASR
            if i < N and j < M:
                ci, tok, exp = ct[i]
                base = token_score(tok, words[j]["w"])
                d = abs(words[j]["start"] - exp)
                pen = coef * max(0.0, d - band)
                v = s + max(base - min(pen, 6.0), -6.0)
                if v > score[i + 1][j + 1]:
                    score[i + 1][j + 1] = v
                    ptr[i + 1][j + 1] = 3      # مطابقة

    # تتبّع
    i, j = N, M
    matches = [[] for _ in cues]
    while i > 0 or j > 0:
        p = ptr[i][j]
        if p == 3:
            ci = ct[i - 1][0]
            matches[ci].append((ct[i - 1][1], words[j - 1]))
            i, j = i - 1, j - 1
        elif p == 1:
            i -= 1
        elif p == 2:
            j -= 1
        else:                                  # خلية ميتة (نظرية) — نقفل
            if i > 0:
                i -= 1
            elif j > 0:
                j -= 1
    for m in matches:
        m.reverse()
    return matches


def local_cover(text, words):
    """نسبة كلمات الكايدة اللي موجودة في مجموعة كلمات معينة — محاذاة صغيرة رخيصة."""
    toks = tokens(text)
    if not toks or not words:
        return 0.0
    N, M = len(toks), len(words)
    NEG = float("-inf")
    sc = [[NEG] * (M + 1) for _ in range(N + 1)]
    sc[0][0] = 0.0
    for i in range(N + 1):
        for j in range(M + 1):
            v = sc[i][j]
            if v == NEG:
                continue
            if i < N and v + GAP_CUE > sc[i + 1][j]:
                sc[i + 1][j] = v + GAP_CUE
            if j < M and v + GAP_ASR > sc[i][j + 1]:
                sc[i][j + 1] = v + GAP_ASR
            if i < N and j < M:
                w = v + token_score(toks[i], words[j]["w"])
                if w > sc[i + 1][j + 1]:
                    sc[i + 1][j + 1] = w
    i, j, hit = N, M, 0
    while i > 0 and j > 0:
        if sc[i][j] == sc[i - 1][j - 1] + token_score(toks[i - 1], words[j - 1]["w"]):
            if token_score(toks[i - 1], words[j - 1]["w"]) >= 1.0:
                hit += 1
            i, j = i - 1, j - 1
        elif sc[i][j] == sc[i - 1][j] + GAP_CUE:
            i -= 1
        else:
            j -= 1
    return hit / float(N)


def align_two_stage(cues, words, band=1.5):
    """محاذاة على مرحلتين.

    المرحلة ١: حزام واسع وعقوبة خفيفة — تسمح بزحف حقيقي ٤–٦ ث من غير ما تسمح
    بالجري ورا تكرار بعيد. المرحلة ٢: إعادة محاذاة حوالين الموضع اللي طلع من
    المرحلة ١ بحزام ضيق وعقوبة قوية — دي اللي بتفصل التكرار بدقة.

    السبب (اتقاس على «رجب ١»): مرحلة واحدة بحزام ١٫٥ ث كانت بترفض كايدة زحفها
    ٤ ث وتعدّها «غير متحققة» رغم إن كل كلماتها موجودة.
    """
    m1 = align(cues, words, band=8.0, coef=0.15)
    expected = []
    for ci, c in enumerate(cues):
        m = m1[ci] if ci < len(m1) else []
        if len(m) >= max(1, len(tokens(c["text"])) // 3):
            expected.append((m[0][1]["start"], m[-1][1]["end"]))
        else:
            expected.append((c["start"], c["end"]))
    return align(cues, words, band=band, coef=BAND_PENALTY, expected=expected)


def build_report(cues, matches, max_drift, min_coverage):
    rows = []
    for ci, c in enumerate(cues):
        toks = tokens(c["text"])
        m = matches[ci] if ci < len(matches) else []
        coverage = (len(m) / len(toks)) if toks else 0.0
        if m:
            a_start = m[0][1]["start"]
            a_end = m[-1][1]["end"]
        else:
            a_start = a_end = None
        start_anchored = bool(m) and bool(toks) and token_score(toks[0], m[0][1]["w"]) >= 1.0
        end_anchored = bool(m) and bool(toks) and token_score(toks[-1], m[-1][1]["w"]) >= 1.0
        d_start = (a_start - c["start"]) if a_start is not None else None
        d_end = (a_end - c["end"]) if a_end is not None else None

        status = "PASS"
        if a_start is None or coverage < min_coverage:
            status = "UNVERIFIED"
        elif abs(d_start) > max_drift or (end_anchored and abs(d_end) > max_drift):
            status = "FAIL"
        elif not end_anchored and abs(d_end) > max_drift:
            status = "WARN"

        rows.append({
            "index": c["index"],
            "cue_start": round(c["start"], 3), "cue_end": round(c["end"], 3),
            "actual_start": None if a_start is None else round(a_start, 3),
            "actual_end": None if a_end is None else round(a_end, 3),
            "drift_start": None if d_start is None else round(d_start, 3),
            "drift_end": None if d_end is None else round(d_end, 3),
            "words_total": len(toks), "words_matched": len(m),
            "coverage": round(coverage, 3),
            "start_anchored": start_anchored, "end_anchored": end_anchored,
            "first_word": None if not m else {"cue": toks[0] if toks else None,
                                              "asr": m[0][1]["w"],
                                              "at": round(m[0][1]["start"], 3)},
            "last_word": None if not m else {"cue": toks[-1] if toks else None,
                                             "asr": m[-1][1]["w"],
                                             "at": round(m[-1][1]["end"], 3)},
            "status": status,
            "max_word_dur": round(max([w["end"] - w["start"] for _, w in m] or [0.0]), 3),
            "text": c["text"],
        })
        c["new_start"] = a_start if a_start is not None else c["start"]
        c["new_end"] = a_end if a_end is not None else c["end"]
        c["orig_dur"] = c["end"] - c["start"]
        c["anchored_end"] = end_anchored
        c["interpolated"] = status == "UNVERIFIED"
    return rows


def place_unverified(cues):
    """الكايدة اللي الكلام بتاعها مش مسموع في الـASR مايتقفلش على ٠٫٣ ث.

    بتتحط بالتقدير بين آخر كايدة متحققة واللي بعدها، وبتحافظ على مدتها الأصلية —
    عشان تتقري، وتفضل في مكانها الصح تقريبًا، وتتعلم «متقدَّرة» في التقرير.
    """
    placed = 0
    i = 0
    while i < len(cues):
        if not cues[i].get("interpolated"):
            i += 1
            continue
        j = i
        while j < len(cues) and cues[j].get("interpolated"):
            j += 1
        a_end = cues[i - 1]["new_end"] if i > 0 else 0.0
        b_start = cues[j]["new_start"] if j < len(cues) else cues[-1]["new_end"]
        run = cues[i:j]
        need = sum(max(0.3, c["orig_dur"]) for c in run)
        avail = max(0.0, b_start - a_end - 0.04 * len(run))
        scale = 1.0 if need <= avail or need == 0 else max(0.35, avail / need)
        t = a_end + 0.02
        for c in run:
            d = max(0.3, c["orig_dur"] * scale)
            c["new_start"] = t
            c["new_end"] = min(b_start - 0.02, t + d) if b_start > t + 0.3 else t + d
            t = c["new_end"] + 0.02
            placed += 1
        i = j
    return placed


def fix_timeline(cues, min_dur=0.30, gap=0.02):
    """ترتيب مضمون · مفيش تراكب · حد أدنى للمدة — من غير ما نلمس النص."""
    fixes = 0
    for i, c in enumerate(cues):
        if not c.get("anchored_end", True):
            keep = min(max(min_dur, c.get("orig_dur", min_dur)), 2.0)
            if c["new_end"] < c["new_start"] + keep:
                c["new_end"] = c["new_start"] + keep
        if c["new_end"] < c["new_start"] + min_dur:
            c["new_end"] = c["new_start"] + min_dur
            fixes += 1
        if i + 1 < len(cues):
            nxt = cues[i + 1]["new_start"]
            if c["new_end"] > nxt - gap:
                c["new_end"] = max(c["new_start"] + min_dur, nxt - gap)
                fixes += 1
    for i in range(1, len(cues)):
        if cues[i]["new_start"] < cues[i - 1]["new_end"] + 0.001:
            cues[i]["new_start"] = cues[i - 1]["new_end"] + 0.001
            fixes += 1
            if cues[i]["new_end"] < cues[i]["new_start"] + min_dur:
                cues[i]["new_end"] = cues[i]["new_start"] + min_dur
    return fixes


# ------------------------------------------------------------------ العرض
def print_table(rows):
    print()
    print(" #  المكتوب            الفعلي             Δبداية   Δنهاية  كلمات   الحالة  الحد واقف على")
    print("─" * 108)
    for r in rows:
        def ts(x):
            return "—" if x is None else ("%02d:%05.2f" % (int(x // 60), x % 60))
        dw = "—" if r["drift_start"] is None else "%+.2f" % r["drift_start"]
        de = "—" if r["drift_end"] is None else "%+.2f" % r["drift_end"]
        b = "—"
        if r["first_word"]:
            b = "«%s» → «%s»" % (r["first_word"]["cue"], r["first_word"]["asr"])
            if r["last_word"] and r["last_word"] != r["first_word"]:
                b += " · آخر «%s» → «%s»" % (r["last_word"]["cue"], r["last_word"]["asr"])
        print("%2d  %-8s→%-8s %-8s→%-8s %6s  %6s  %2d/%-2d  %-9s %s"
              % (r["index"], ts(r["cue_start"]), ts(r["cue_end"]),
                 ts(r["actual_start"]), ts(r["actual_end"]), dw, de,
                 r["words_matched"], r["words_total"], r["status"], b))
    print("─" * 108)


def print_limits(hdrs, billed, model, requests, cached=0, usage=None):
    rate = COST_PER_HOUR.get(model, COST_PER_HOUR[DEFAULT_MODEL])
    print()
    print("التكلفة والحدود")
    print("  الموديل: %s · $%.3f/ساعة" % (model, rate))
    print("  المفوتر: %.1f ث · التقدير: $%.5f (%.2f قرش)"
          % (billed, billed / 3600.0 * rate, billed / 3600.0 * rate * 100))
    print("  طلبات: %d (من الكاش: %d) · الحد الأدنى المفوتر %.0f ث للطلب"
          % (requests, cached, MIN_BILLED_SEC))
    print("  حدود الرفع: ٢٥ ميجا (free tier) · ١٠٠ ميجا (dev tier) · الأنواع: %s"
          % " ".join(sorted(SUPPORTED_EXT)))
    print("  سقوف الباقة المجانية (تحديث ١٤ ديسمبر ٢٠٢٦): ساعتان صوت/يوم · ٣٠ دقيقة صوت/ساعة"
          " · ١٠٠ طلب/يوم · ١٠ طلبات/دقيقة")
    if usage is not None:
        print("  استهلاكنا المسجّل: %s" % usage.summary())
    print("  والحد الفعلي لحسابنا في الهيدرز دي:")
    got = False
    for h in ("x-ratelimit-limit-requests", "x-ratelimit-remaining-requests",
              "x-ratelimit-reset-requests"):
        if hdrs and hdrs.get(h) or hdrs and hdrs.get(h.title()):
            print("    %-34s %s" % (h, hdrs.get(h) or hdrs.get(h.title())))
            got = True
    if not got:
        print("    (مفيش هيدرز في الرد ده — الرد مش موضح حدود الحساب)")


# ------------------------------------------------------------------ الاختبار الذاتي
def self_test():
    """محاذي بدون شبكة: كلام مزيف بتايمنج معروف + إزاحة معروفة لازم تتلقط."""
    script = ["بداية الأمر يا جماعة", "إن ربنا سبحانه وتعالى", "بيضاعف الذنب في الأشهر الحرم",
              "إن ربنا سبحانه وتعالى", "فلا تظلموا فيهن أنفسكم"]
    truth, words = [], []
    t = 0.0
    for k, line in enumerate(script):
        toks = tokens(line)
        for w in toks:
            d = 0.38
            words.append({"w": w, "start": t, "end": t + d})
            t += d + 0.06
        truth.append((t - (d + 0.06) * len(toks), t - 0.06))
        t += 0.5
    cues = []
    shift = {2: 2.0, 3: 4.0}          # الكايدة ٣ و٤ مزحوفة (٠-based)
    for k, line in enumerate(script):
        s = truth[k][0] + shift.get(k, 0.0)
        cues.append({"index": k + 1, "start": s, "end": truth[k][1] + shift.get(k, 0.0),
                     "text": line})
    rows = build_report(cues, align(cues, words), 0.5, 0.5)
    ok = True
    for k, r in enumerate(rows):
        want = shift.get(k, 0.0)
        got = -(r["drift_start"] or 0.0)
        good = abs(got - want) <= 0.2 and r["coverage"] >= 0.99
        if k in shift:
            good = good and r["status"] == "FAIL"
        else:
            good = good and r["status"] in ("PASS", "WARN")
        ok = ok and good
        print("  كايدة %d: إزاحة حقيقية %+.2f · اللي اتلقط %+.2f · تطابق %d/%d · %s %s"
              % (k + 1, want, got, r["words_matched"], r["words_total"], r["status"],
                 "✓" if good else "✗"))
    print("الاختبار الذاتي: %s" % ("PASS" if ok else "FAIL"))
    return 0 if ok else 1


# ------------------------------------------------------------------ main
def main():
    ap = argparse.ArgumentParser(description="تزامن الكابشن مع الكلام — Groq word timestamps")
    ap.add_argument("--audio")
    ap.add_argument("--srt")
    ap.add_argument("--out", help="SRT مصحح (افتراضي: <srt>.sync.srt)")
    ap.add_argument("--json", help="تقرير JSON كامل")
    ap.add_argument("--model", default=DEFAULT_MODEL,
                    choices=sorted(COST_PER_HOUR.keys()))
    ap.add_argument("--lang", default="ar")
    ap.add_argument("--prompt", help="نص إرشادي للموديل (≤٢٢٤ توكن) — اختياري")
    # اتقاس على «رجب ١» (٢١ ديسمبر): الإرشاد بنص الـSRT بيخلي الموديل يردد الإرشاد
    # نفسه ويسيب كلام حقيقي — التغطية نزلت من ٢٣٠ كلمة لـ١٠٨. فالإرشاد مقفول افتراضيًا.
    ap.add_argument("--guide", dest="guide", action="store_true", default=False,
                    help="استخدم نص الـSRT كإرشاد للموديل (افتراضي: مقفول — بيسوء التغطية)")
    ap.add_argument("--no-guide", dest="guide", action="store_false")
    ap.add_argument("--key-file")
    ap.add_argument("--max-drift", type=float, default=0.5)
    ap.add_argument("--min-coverage", type=float, default=0.5)
    ap.add_argument("--band", type=float, default=1.5)
    ap.add_argument("--chunk-sec", type=float, default=30.0,
                    help="طول النافذة بالثواني (افتراضي ٣٠) — التقسيم على سكتات. 0 = ملف واحد")
    ap.add_argument("--repair", dest="repair", action="store_true", default=False,
                    help="إصلاح الكايدات ضعيفة التطابق بنافذة ضيقة (افتراضي: مقفول)")
    ap.add_argument("--no-repair", dest="repair", action="store_false")
    ap.add_argument("--max-repairs", type=int, default=10)
    ap.add_argument("--srt-comments", action="store_true", default=False,
                    help="اكتب «# يحتاج تسميع» جوه الـSRT (افتراضي: لأ — بتروح لملف JSON جانبه)")
    ap.add_argument("--ear-move", type=float, default=2.0,
                    help="أي كايدة الأداة حرّكتها أكتر من كده بتتعلم «# يحتاج تسميع»")
    ap.add_argument("--cache-dir", help="مكان كاش رد Groq (افتراضي: جانب الصوت)")
    ap.add_argument("--no-cache", action="store_true")
    ap.add_argument("--self-test", action="store_true")
    ap.add_argument("--quiet", action="store_true")
    a = ap.parse_args()

    def log(*x):
        if not a.quiet:
            print(*x)

    if a.self_test:
        return self_test()

    if not a.audio or not a.srt:
        ap.error("لازم --audio و --srt (أو --self-test)")
    for p in (a.audio, a.srt):
        if not os.path.exists(p):
            raise SystemExit("مش موجود: %s" % p)
    ext = os.path.splitext(a.audio)[1].lower()
    if ext not in SUPPORTED_EXT:
        raise SystemExit("امتداد مش مدعوم عند Groq: %s · المدعوم: %s"
                         % (ext, " ".join(sorted(SUPPORTED_EXT))))

    cues = parse_srt(a.srt)
    log("SRT: %d كايدة · آخر كايدة %.2f ث" % (len(cues), cues[-1]["end"]))

    cache_dir = a.cache_dir or os.path.join(os.path.dirname(os.path.abspath(a.audio)),
                                            ".caption_sync_cache")
    key = find_key(a.key_file)
    workdir = tempfile.mkdtemp(prefix="capseq-")
    stats = {"requests": 0, "cached": 0, "billed": 0.0}
    hdrs = {}
    usage = Usage(os.path.join(cache_dir, "usage.json"))

    def trim(txt):
        while len(txt.encode("utf-8")) > PROMPT_MAX_BYTES:
            txt = txt.rsplit(" ", 1)[0]
        return txt

    def prompt_for(s, e, pad=0.8):
        """إرشاد الموديل بنص الـSRT في النافذة دي — بيرفع التغطية ويمنع القفزات."""
        if a.prompt:
            return a.prompt
        if not a.guide:
            return None
        txt = " ".join(c["text"].replace("\n", " ") for c in cues
                       if c["end"] >= s - pad and c["start"] <= e + pad)
        return trim(txt) or None

    def ask(path, off, prompt, seg_dur):
        nonlocal hdrs
        h = hashlib.sha256()
        with open(path, "rb") as f:
            for b in iter(lambda: f.read(1 << 20), b""):
                h.update(b)
        ph = hashlib.sha256((prompt or "").encode("utf-8")).hexdigest()[:8]
        ck = os.path.join(cache_dir, "%s-%s-%s-%s.json"
                          % (h.hexdigest()[:16], a.model, a.lang, ph))
        if not a.no_cache and os.path.exists(ck) and os.path.getsize(ck) > 100:
            data = json.load(open(ck, encoding="utf-8"))
            stats["cached"] += 1
            log("كاش: %s" % os.path.basename(ck))
        else:
            log("Groq: برفع %.1f ميجا · %.0f ث%s"
                % (os.path.getsize(path) / 1e6, seg_dur,
                   "" if not prompt else " · بإرشاد %d حرف" % len(prompt)))
            usage.check(seg_dur, log)
            _, data, hdrs = transcribe(path, key, a.model, a.lang, prompt, log=log)
            stats["requests"] += 1
            usage.record(seg_dur)
            os.makedirs(cache_dir, exist_ok=True)
            json.dump(data, open(ck, "w", encoding="utf-8"), ensure_ascii=False)
        stats["billed"] += max(MIN_BILLED_SEC, float(data.get("duration") or seg_dur))
        return data

    def words_from(data, off):
        out = []
        for w in (data.get("words") or []):
            t = norm(w.get("word", ""))
            if t:
                out.append({"w": t, "start": float(w["start"]) + off,
                            "end": float(w["end"]) + off})
        return out

    try:
        # كاش ببصمة الصوت: نفس الملف مايتفرغش مرتين — المفتاح sha256 للصوت الأصلي
        sha = audio_sha(a.audio)
        wcache = words_cache(cache_dir, sha, a.model, a.lang)
        dur = probe_duration(a.audio)
        segs = []
        if not a.no_cache and os.path.exists(wcache):
            blob = json.load(open(wcache, encoding="utf-8"))
            words = blob["words"]
            total = blob.get("audio_seconds", dur)
            log("كاش الصوت: sha %s… (%d كلمة محفوظة) — صفر طلبات لـGroq"
                % (sha[:12], len(words)))
        else:
            segs, dur = prep_audio(a.audio, workdir, log, a.chunk_sec)
            words, total = [], 0.0
            prev_end = None
            for path, off, seg_dur in segs:
                data = ask(path, off, prompt_for(off, off + seg_dur), seg_dur)
                w = words_from(data, off)
                if prev_end is not None and off < prev_end:
                    # منطقة التراكب بين النافذتين — بناخدها من النافذة اللي فاتت بس
                    cut = off + (prev_end - off) / 2.0
                    w = [x for x in w if x["start"] >= cut]
                words += w
                total += seg_dur
                prev_end = max(prev_end or 0.0, off + seg_dur)
            words.sort(key=lambda w: w["start"])
            log("كلمات من الموديل: %d · مدة الصوت %.2f ث · نوافذ %d"
                % (len(words), total, len(segs)))
            os.makedirs(cache_dir, exist_ok=True)
            json.dump({"audio": a.audio, "sha256": sha, "model": a.model, "lang": a.lang,
                       "audio_seconds": round(total, 3), "words": words},
                      open(wcache, "w", encoding="utf-8"), ensure_ascii=False)
        if not words:
            raise SystemExit("الموديل رجّع صفر كلمات — مفيش صوت مفهوم أو الملف فاضي")

        matches = align_two_stage(cues, words, a.band)
        rows = build_report(cues, matches, a.max_drift, a.min_coverage)

        # إصلاح الثقوب — بنجرّب نافذة ضيقة، وبنقبل بس لو غطّت كلمات الكايدة أكتر
        repaired = 0
        if a.repair:
            todo = []
            for r in rows:
                if (r["status"] == "UNVERIFIED"
                        or abs(r["drift_start"] or 0) > 1.0
                        or abs(r["drift_end"] or 0) > 1.0
                        or r["max_word_dur"] > 1.2):
                    todo.append(r)
            todo = todo[:a.max_repairs]
            for r in todo:
                # نافذة ضيقة (٣٫٥–٦ ث) حوالين الموضع اللي الكايدة اتلقطت فيه.
                # اتقاس على «رجب ١»: النافذة الواسعة (١٢ ث) بتخلي الموديل يسقط الكلام
                # تاني، والضيقة بترجّعه — whisper بيخفّ في النوافذ الطويلة.
                anchor = (r["actual_start"] if r["actual_start"] is not None
                          else max(0.0, r["cue_start"] - 2.0))
                s0 = max(0.0, anchor - 1.0)
                wlen = max(3.5, min(6.0, (r["cue_end"] - r["cue_start"]) + 2.5))
                e0 = min(dur, s0 + wlen)
                win = os.path.join(workdir, "rep%02d.flac" % r["index"])
                encode(a.audio, win, ss=s0, to=e0)
                data = ask(win, s0, None, e0 - s0)
                new_w = words_from(data, s0)
                old_w = [w for w in words if w["start"] >= s0 and w["end"] <= e0]
                if local_cover(r["text"], new_w) > local_cover(r["text"], old_w) + 0.05:
                    words = [w for w in words
                             if not (w["start"] >= s0 and w["end"] <= e0)] + new_w
                    words.sort(key=lambda w: w["start"])
                    repaired += 1
            if repaired:
                matches = align_two_stage(cues, words, a.band)
                rows = build_report(cues, matches, a.max_drift, a.min_coverage)
                log("إصلاح مقبول: %d كايدة (اتقبل بس اللي غطّى كلمات أكتر)" % repaired)

        est = place_unverified(cues)
        fixes = fix_timeline(cues)
        for c in cues:
            c["needs_ear"] = abs(c["new_start"] - c["start"]) > a.ear_move
        ear = [c["index"] for c in cues if c["needs_ear"]]
        out = a.out or (os.path.splitext(a.srt)[0] + ".sync.srt")
        write_srt(out, cues, comments=a.srt_comments)
        review_path = None
        if ear:
            review_path = os.path.splitext(out)[0] + ".review.json"
            json.dump({"needs_ear": ear,
                       "rule": "أي كايدة الأداة حرّكتها > %.1f ث تتسمع بالودن" % a.ear_move,
                       "cues": [{"index": c["index"], "text": c["text"],
                                 "was": [round(c["start"], 3), round(c["end"], 3)],
                                 "now": [round(c["new_start"], 3), round(c["new_end"], 3)]}
                                for c in cues if c["needs_ear"]]},
                      open(review_path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

        fails = [r for r in rows if r["status"] == "FAIL"]
        unver = [r for r in rows if r["status"] == "UNVERIFIED"]
        warns = [r for r in rows if r["status"] == "WARN"]
        drifts = [abs(r["drift_start"]) for r in rows if r["drift_start"] is not None]
        verdict = "PASS" if not fails and not unver else "FAIL"

        if not a.quiet:
            print_table(rows)
            print()
            print("كايدات: %d · PASS %d · FAIL %d · غير متحقق %d · تحذير %d"
                  % (len(rows), len(rows) - len(fails) - len(unver) - len(warns),
                     len(fails), len(unver), len(warns)))
            print("أكبر زحف: %s ث (الحد %.2f) · تصحيحات الترتيب/المدة: %d"
                  % ("—" if not drifts else "%.3f" % max(drifts), a.max_drift, fixes))
            print("SRT مصحح: %s" % out)
            if fails:
                print("FAIL: " + " · ".join("#%d %+.2fث" % (r["index"], r["drift_start"])
                                            for r in fails))
            if unver:
                print("غير متحقق (تطابق كلمات ضعيف): "
                      + " · ".join("#%d %d/%d" % (r["index"], r["words_matched"], r["words_total"])
                                   for r in unver))
            if ear:
                print("تحتاج تسميع بالودن (الأداة حرّكتها > %.1f ث): %s"
                      % (a.ear_move, " · ".join("#%d" % i for i in ear)))
                print("  (في %s — مش في الـSRT، عشان مستحيل توصل للرندر)" % review_path)
            print()
            print("الحكم: %s" % verdict)
            print_limits(hdrs, stats["billed"], a.model, stats["requests"],
                         stats["cached"], usage)

        if a.json:
            json.dump({
                "verdict": verdict,
                "audio": a.audio, "srt": a.srt, "out": out,
                "model": a.model, "lang": a.lang,
                "audio_seconds": round(total, 2), "windows": len(segs),
                "requests": stats["requests"], "cached": stats["cached"],
                "billed_seconds": round(stats["billed"], 2),
                "cost_usd": round(stats["billed"] / 3600.0
                                  * COST_PER_HOUR.get(a.model, 0.111), 6),
                "max_drift_rule": a.max_drift, "min_coverage": a.min_coverage,
                "asr_words": len(words), "repaired": repaired, "interpolated": est,
                "transcript": " ".join(w["w"] for w in words),
                "rate_limit_headers": {k: v for k, v in (hdrs or {}).items()
                                       if k.lower().startswith("x-ratelimit")},
                "counts": {"cues": len(rows), "fail": len(fails),
                           "unverified": len(unver), "warn": len(warns)},
                "timeline_fixes": fixes,
                "cues": rows,
            }, open(a.json, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
            log("تقرير JSON: %s" % a.json)

        return 0 if verdict == "PASS" else 1
    finally:
        shutil.rmtree(workdir, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
