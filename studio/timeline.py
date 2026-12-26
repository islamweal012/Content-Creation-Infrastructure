#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""التايم لاين — من الصوت المعتمد أو من نص لسه بيتولّد. مفيش رقم مكتوب بالإيد.

مسارين:
1. **`archive-master`** (المعتمد): التعليق موجود في ماستر مؤرشف. الباني بيقيس نهاية الكلام
   بـ`silencedetect`، ويشتق حدود المقاطع من أطوال المقاطع المعتمدة، **ويتحقق** إن كل حد
   واقع جوه صمت حقيقي في الماستر. لو حد طلع برة صمت → FAIL، مش تخمين.
2. **`tts`**: ملف WAV لكل سطر، والمدة بتتقاس بـ`ffprobe`.

حدود المقاطع اللي بتتسلّم للبوابة (`--segments` · قرار ٤١٨-ز) بتتولد من هنا — مش من ASR.
"""
from __future__ import annotations

import json
import re
import subprocess
from dataclasses import dataclass, field
from pathlib import Path

GAP_BETWEEN_LINES = 0.12      # فاصل صغير بين سطور الراوي (مسار tts)
GAP_BEFORE_CARD = 0.30        # آخر كلمة ← الكارت (قرار ٢٦٩)
SILENCE_DB = -32
SILENCE_MIN = 0.30


@dataclass
class Line:
    beat: str
    id: str
    text: str
    start: float = 0.0
    end: float = 0.0
    measured: bool = False

    @property
    def dur(self) -> float:
        return round(self.end - self.start, 3)


@dataclass
class Beat:
    id: str
    role: str
    kind: str
    lines: list[Line] = field(default_factory=list)
    min_dur: float = 0.0
    pre_gap: float = 0.0
    start: float = 0.0
    end: float = 0.0

    @property
    def dur(self) -> float:
        return round(self.end - self.start, 3)


@dataclass
class Timeline:
    beats: list[Beat]
    endcard_start: float
    endcard_dur: float
    estimated: bool
    speech_end: float = 0.0
    notes: list[str] = field(default_factory=list)
    hook_speech: tuple[float, float] | None = None

    @property
    def total(self) -> float:
        return round(self.endcard_start + self.endcard_dur, 3)

    @property
    def speech_only_total(self) -> float:
        """الطول من غير كارت النهاية — مطابق للماستر المعتمد."""
        return round(self.speech_end, 3)

    @property
    def hook_span(self) -> tuple[float, float]:
        h = next((b for b in self.beats if b.role == "hook"), None)
        return (0.0, h.end if h else 0.0)

    def lines(self) -> list[Line]:
        return [ln for b in self.beats for ln in b.lines]


def wav_duration(path: Path) -> float | None:
    p = Path(path)
    if not p.exists():
        return None
    try:
        out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                              "-of", "default=nw=1:nk=1", str(p)],
                             capture_output=True, text=True, check=True).stdout.strip()
        return round(float(out), 3)
    except Exception:
        return None


def estimate_duration(text: str, rate: float) -> float:
    n = len([c for c in text if not c.isspace()])
    return round(max(1.2, n / max(rate, 1.0)), 3)


def silences(path: Path) -> tuple[float, list[tuple[float, float]], float]:
    """(مدة الملف · فواصل الصمت · نهاية آخر كلام) — قياس من الماستر نفسه."""
    p = str(path)
    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                                "-of", "default=nw=1:nk=1", p],
                               capture_output=True, text=True).stdout.strip() or 0)
    out = subprocess.run(["ffmpeg", "-hide_banner", "-i", p, "-af",
                          f"silencedetect=noise={SILENCE_DB}dB:d={SILENCE_MIN}",
                          "-f", "null", "-"], capture_output=True, text=True).stderr
    st = [float(m) for m in re.findall(r"silence_start: ([\d.]+)", out)]
    en = [float(m) for m in re.findall(r"silence_end: ([\d.]+)", out)]
    gaps = list(zip(st, en))
    speech_end = gaps[-1][0] if gaps else dur
    return dur, gaps, round(speech_end, 3)


def _build_from_master(man: dict, repo: Path, beats: list[Beat]) -> Timeline:
    """التعليق المعتمد: مقاطع بأطوال معتمدة + فاصل موحّد، وكل حد جوه صمت مقيس."""
    vo = man.get("voice") or {}
    master_rel = (vo.get("master") or {}).get("path")
    if not master_rel:
        raise ValueError("voice.master.path مطلوب لما voice.source = archive-master")
    master = Path(master_rel)
    if not master.is_absolute():
        master = Path(repo) / master_rel
    if not master.exists():
        raise FileNotFoundError(f"الماستر مش موجود: {master}")

    segs = vo.get("segments") or []
    durs = [float(s["approved_dur"]) for s in segs]
    if len(segs) != len(beats):
        raise ValueError(f"عدد المقاطع المعتمدة ({len(segs)}) ≠ عدد البيوت ({len(beats)})")

    dur, gaps, speech_end = silences(master)
    notes = [f"الماستر {dur:.3f}ث · نهاية الكلام {speech_end:.3f}ث · {len(gaps)} صمت"]
    gap = (speech_end - sum(durs)) / max(len(durs) - 1, 1)
    if not 0.0 <= gap <= 1.5:
        raise ValueError(f"الفاصل المحسوب مش منطقي: {gap:.3f}ث — المقاطع مش مطابقة للماستر")

    t = 0.0
    boundaries = []
    for i, (beat, seg) in enumerate(zip(beats, segs)):
        if i:
            boundaries.append(t)
        ln = Line(beat=beat.id, id=f"{beat.id}.1", text=seg["text"],
                  start=round(t, 3), end=round(t + durs[i], 3), measured=True)
        beat.lines = [ln]
        beat.start, beat.end = ln.start, ln.end
        t = ln.end + gap
    # آخر مقطع: نهايته نهاية الكلام الحقيقية مش المجموع النظري
    beats[-1].end = speech_end
    beats[-1].lines[0].end = speech_end

    # تحقق: كل حد لازم يقع جوه صمت مقيس (± ٠٫٢٥ث)
    for b in boundaries:
        inside = any(gs - 0.25 <= b <= ge + 0.25 for gs, ge in gaps)
        if not inside:
            raise ValueError(f"حد مقطع عند {b:.2f}ث مش واقع في صمت في الماستر — "
                             f"المقاطع مش مطابقة للصوت المعتمد")
    notes.append(f"الفاصل الموحّد {gap:.3f}ث · {len(boundaries)} حد كلهم جوه صمت مقيس ✓")
    included = bool(((man.get("endcard") or {}).get("included", True)))
    card_dur = float((man.get("endcard") or {}).get("duration") or 4.0) if included else 0.0
    card_start = round(speech_end + GAP_BEFORE_CARD, 3) if included else round(speech_end, 3)
    tl = Timeline(beats=beats, endcard_start=card_start,
                  endcard_dur=card_dur, estimated=False, speech_end=speech_end, notes=notes)
    hook = next((b for b in beats if b.role == "hook"), None)
    if hook is not None:
        tl.hook_speech = speech_span(master, hook.start, hook.end)
        notes.append(f"نطق الهوك {tl.hook_speech[0]:.2f}→{tl.hook_speech[1]:.2f}ث "
                     f"({tl.hook_speech[1] - tl.hook_speech[0]:.2f}ث) — من غير صمت آخر المقطع")
    return tl


def _build_from_tts(man: dict, voice_dir: Path, beats: list[Beat]) -> Timeline:
    rate = float((man.get("voice") or {}).get("rate_chars_per_sec") or 11.5)
    t = 0.0
    estimated = False
    for beat in beats:
        t += beat.pre_gap
        beat.start = round(t, 3)
        for ln in beat.lines:
            d = wav_duration(Path(voice_dir) / f"{ln.id}.wav")
            if d is None:
                d = estimate_duration(ln.text, rate)
                estimated = True
            else:
                ln.measured = True
            ln.start = round(t, 3)
            ln.end = round(t + d, 3)
            t = ln.end + GAP_BETWEEN_LINES
        beat.end = round(max(t - GAP_BETWEEN_LINES, beat.start + beat.min_dur), 3)
        t = beat.end
    return Timeline(beats=beats, endcard_start=round(t + GAP_BEFORE_CARD, 3),
                    endcard_dur=float((man.get("endcard") or {}).get("duration") or 4.0)
                    if (man.get("endcard") or {}).get("included", True) else 0.0,
                    estimated=estimated, speech_end=round(t, 3))


def speech_span(path: Path, start: float, end: float, thr_db: float = -45.0) -> tuple[float, float]:
    """أول وآخر ١٠ملّي ثانية مسموعة جوه نطاق — طول الهوك المنطوق مش حد المقطع.

    قرار ٢٨٨ بيتكلم عن كلام الهوك، فالصمت اللي في آخر المقطع مش بيتحسب.
    """
    import wave

    import array as _arr

    tmp = Path("/tmp") / f"_span_{int(start * 1000)}_{int(end * 1000)}.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(start), "-t", str(end - start),
                    "-i", str(path), "-vn", "-ac", "1", "-ar", "16000",
                    "-c:a", "pcm_s16le", str(tmp)], check=True)
    with wave.open(str(tmp)) as w:
        sr = w.getframerate()
        raw = w.readframes(w.getnframes())
    samples = _arr.array("h")
    samples.frombytes(raw)
    win = max(1, int(0.01 * sr))
    n = len(samples) // win
    thr = 10 ** (thr_db / 20)
    audible = []
    for i in range(n):
        chunk = samples[i * win:(i + 1) * win]
        rms = (sum(v * v for v in chunk) / len(chunk)) ** 0.5 / 32768
        audible.append(rms > thr)
    if not any(audible):
        return (start, start)
    first = next(i for i, a in enumerate(audible) if a)
    last = max(i for i, a in enumerate(audible) if a)
    return (round(start + first * 0.01, 3), round(start + (last + 1) * 0.01, 3))


def build(man: dict, voice_dir: Path, repo: Path = Path(".")) -> Timeline:
    beats: list[Beat] = []
    for b in man.get("beats") or []:
        beats.append(Beat(id=b["id"], role=b.get("role", "body"), kind=b.get("kind", "narration"),
                          min_dur=float(b.get("min_dur") or 0.0),
                          pre_gap=float(b.get("pre_gap") or 0.0)))
        if (man.get("voice") or {}).get("source") != "archive-master":
            beats[-1].lines = [Line(beat=b["id"], id=f"{b['id']}.{i + 1}", text=text)
                               for i, text in enumerate(b.get("lines") or [])]

    if (man.get("voice") or {}).get("source") == "archive-master":
        return _build_from_master(man, repo, beats)
    return _build_from_tts(man, voice_dir, beats)


def assign_shots(timeline: Timeline, shots: list[dict]) -> list[dict]:
    """كل لقطة بتتوزّع على البيت اللي اسمها فيه، وبتتمدد على مدته الحقيقية."""
    out: list[dict] = []
    for beat in timeline.beats:
        mine = [s for s in shots if s.get("beat") == beat.id]
        if not mine:
            continue
        span = beat.dur / len(mine)
        for i, s in enumerate(mine):
            out.append({
                "n": len(out) + 1,
                "clip": s["clip"],
                "drive_file_id": s.get("drive_file_id"),
                "beat": beat.id,
                "start": round(beat.start + i * span, 3),
                "end": round(beat.start + (i + 1) * span, 3),
                "dur": round(span, 3),
                "planned_dur": float(s.get("dur") or 0),
                "drift": round(span - float(s.get("dur") or 0), 3),
            })
    return out


def split_caption(text: str, max_words: int, max_chars: int) -> list[str]:
    """سطر الكابشن: ٢–٤ كلمات، وبحد أقصى للحروف (قرار ٣٢٧)."""
    words = text.split()
    chunks, cur = [], []
    for w in words:
        cand = cur + [w]
        if cur and (len(cand) > max_words or len(" ".join(cand)) > max_chars):
            chunks.append(" ".join(cur))
            cur = [w]
        else:
            cur = cand
    if cur:
        chunks.append(" ".join(cur))
    return chunks


def _ts(s: float) -> str:
    ms = int(round(s * 1000))
    h, ms = divmod(ms, 3600000)
    m, ms = divmod(ms, 60000)
    sec, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{sec:02d},{ms:03d}"


import re


def load_word_timings(man: dict, repo=Path(".")):
    """توقيتات الكلمات من Groq (`qa/transcribe_groq.mjs`) — قرار ٤٣٥.

    الشكل: {"words": [{"word"/"w", "start"/"s", "end"/"e"}, ...]}
    المسار في `voice.word_timestamps.path` (أو `voice.master.transcript`).
    """
    vo = man.get("voice") or {}
    rel = ((vo.get("word_timestamps") or {}).get("path")
           or (vo.get("master") or {}).get("transcript"))
    if not rel:
        return None
    p = Path(rel)
    if not p.is_absolute():
        p = Path(repo) / rel
    if not p.exists():
        return None
    try:
        data = json.loads(p.read_text(encoding="utf-8"))
    except Exception:
        return None
    out = []
    for w in data.get("words") or []:
        try:
            s = float(w.get("start", w.get("s")))
            e = float(w.get("end", w.get("e")))
        except (TypeError, ValueError):
            continue
        t = str(w.get("word") or w.get("w") or "").strip()
        if t:
            out.append({"w": t, "s": s, "e": e})
    return out or None


def _norm_word(w: str) -> str:
    """تطبيع كلمة للمقارنة بين نص الكابشن المعتمد وتفريغ Groq (قرار ٤٣٥).

    الـASR بيكتب الهمزة والألف المقصورة والتاء المربوطة على هواه — «إنت»/«انت» ·
    «ودنى»/«ودنا» · «صلاة»/«صلاه» — فالمقارنة الحرفية كانت بتعدّ كلمات موجودة
    كأنها ناقصة، والكابشن كان بيرجع لحدود السطر بدل توقيت الكلمة. التطبيع هنا هو
    نفس تطبيع `qa/transcript_check.mjs` (٢٦ ديسمبر ٢٠٢٦: ٦ كلمات مش مطابقة → ١).
    """
    w = re.sub(r"[\u064B-\u0652\u0670\u06D6-\u06ED\u0640]", "", w)
    w = re.sub(r"[أإآٱ]", "ا", w)
    w = w.replace("ى", "ي").replace("ة", "ه").replace("ؤ", "و").replace("ئ", "ي")
    return re.sub(r"[^\w]", "", w)


def _edit_distance(a: str, b: str, cap: int) -> int:
    """مسافة تحرير مقطوعة عند `cap` — بترجّع cap+1 لو عدّت الحد (عشان تفضل رخيصة)."""
    if a == b:
        return 0
    if abs(len(a) - len(b)) > cap:
        return cap + 1
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return min(prev[-1], cap + 1)


def _close(a: str, b: str) -> bool:
    """تسامح إملائي محدود بين كلمة النص وكلمة التفريغ (قرار ٤٣٥).

    فرق حرف في كلمة ٤ حروف أو أكتر · فرق حرفين في كلمة ٦ حروف أو أكتر.
    أقل من ٤ حروف لازم تطابق تام — عشان كلمة قصيرة مش تتطابق مع أي كلمة قريبة.
    """
    if a == b:
        return True
    short = min(len(a), len(b))
    if short < 4:
        return False
    lim = 2 if short >= 6 else 1
    return _edit_distance(a, b, lim) <= lim


def _word_match(c: str, w: str) -> bool:
    """كلمة التفريغ `c` بتغطي كلمة النص `w`؟ (قرار ٤٣٥)

    ١) تطابق بعد التطبيع · ٢) التفريغ لزّق كلمتين («وقف لك» → «وقفلك») ·
    ٣) التفريغ قسّم كلمة («ومتكلمش» → «وما» + «تتكلمش») · ٤) فرق إملائي محدود.
    """
    if c == w:
        return True
    # البادئة/اللاحقة للكلمات ٣ حروف وأكتر بس — «من» مش تتطابق مع «منك»،
    # و«و» مش تتطابق مع أي كلمة بتبدأ بواو (أمر main ٢٦ ديسمبر ٢٠٢٦)
    if min(len(c), len(w)) >= 3:
        if len(c) > len(w) and len(c) - len(w) <= 3 and (c.startswith(w) or c.endswith(w)):
            return True
        if len(w) > len(c) and len(w) - len(c) <= 3 and w.startswith(c):
            return True
    return _close(c, w)


def _find_word(word_timings: list, w: str, start: int):
    """بيلاقي كلمة النص في التفريغ من موضع `start`، وبيرجّع (أول كلمة، آخر كلمة) أو None.

    كلمة النص ممكن تكون ملزوقة مع اللي بعدها في التفريغ («وقف»+«لك» = «وقفلك»)،
    فبنجرّب كلمة التفريغ لوحدها وكمان كلمتين وثلاثة ملزوقين.
    """
    n = len(word_timings)
    for k in range(start, n):
        cand = _norm_word(word_timings[k]["w"])
        if _word_match(cand, w):
            return k, k
        joined = cand
        for extra in (2, 3):
            if k + extra > n:
                break
            joined += _norm_word(word_timings[k + extra - 1]["w"])
            if _close(joined, w) or joined == w:
                return k, k + extra - 1
            if len(joined) > len(w) + 3:
                break
    return None


def _chunk_words(words: list[dict], max_words: int, max_chars: int,
                 pause_break: float) -> list[list[dict]]:
    """تقسيم سطر الكابشن مع احترام الوقفات (أمر اسلام ٢٦ ديسمبر ٢٠٢٦).

    القاعدة: **أي وقفة ≥ pause_break بتفتح سطر جديد قبل الكلمة اللي بعدها** —
    فالسطر بيكسّر عند الوقفة، ومش بيسبق الكلمة اللي بعد الوقفة.
    ولو مفيش وقفة، بيفضل الحد القديم (عدد الكلمات / عدد الحروف — قرار ٣٢٧).
    """
    cues, cur, prev_end = [], [], None
    for w in words:
        brk = cur and prev_end is not None and (w["s"] - prev_end) >= pause_break
        cand = cur + [w]
        over = len(cand) > max_words or len(" ".join(x["t"] for x in cand)) > max_chars
        if cur and (brk or over):
            cues.append(cur)
            cur = [w]
        else:
            cur = cand
        prev_end = w["e"]
    if cur:
        cues.append(cur)
    return cues


def captions_srt(timeline: Timeline, man: dict, word_timings=None,
                 allow_char_timing: bool = False) -> str:
    """كابشن SRT — التوقيت من word timestamps بتاعة Groq (قرار ٤٣٥)، مش بنسبة الحروف.

    التوزيع بالحروف كان تخمين؛ اتقفل ورا `allow_char_timing` للاختبار بس وبيطبع تحذير.
    """
    cap = man.get("captions") or {}
    max_words = int(cap.get("max_words_per_line") or 4)
    max_chars = int(cap.get("max_chars_per_line") or 22)
    chunks_by_line = []
    for ln in timeline.lines():
        for c in split_caption(ln.text, max_words, max_chars):
            chunks_by_line.append((ln, c))

    pause_break = float(cap.get("pause_break_s") or 0.45)
    if word_timings:
        cues = []
        i = 0
        unmatched = 0
        for ln in timeline.lines():
            # النص المعتمد هو اللي بيتعرض؛ التطبيع للمطابقة بس (قرار ٤٣٥)
            orig = [w for w in ln.text.split() if _norm_word(w)]
            got = []
            j = i
            for w in orig:
                hit = _find_word(word_timings, _norm_word(w), j)
                if hit:
                    a, b = hit
                    got.append({"t": w, "s": word_timings[a]["s"], "e": word_timings[b]["e"]})
                    j = b + 1
                else:
                    unmatched += 1
            if got:
                for group in _chunk_words(got, max_words, max_chars, pause_break):
                    text = " ".join(g["t"] for g in group)
                    cues.append((round(group[0]["s"], 3), round(group[-1]["e"], 3), text))
                i = j
            else:
                # مفيش كلمة اتطابقت: الحدود الزمنية للسطر هي المرجع
                cues.append((round(ln.start, 3), round(ln.end, 3), ln.text))
                unmatched += 1
        if unmatched > max(2, len(chunks_by_line) // 5):
            raise ValueError(
                f"word timings مش مطابقة للنص: {unmatched} من {len(chunks_by_line)} سطر مش متطابق — "
                f"التفريغ مش للصوت ده (أو الصوت اتغيّر بعد التفريغ)")
    elif allow_char_timing:
        print("WARN  الكابشن متوزّع بنسبة الحروف — مسار اختبار بس، مش إنتاج (قرار ٤٣٥)")
        cues = []
        for ln in timeline.lines():
            chunks = split_caption(ln.text, max_words, max_chars)
            if not chunks:
                continue
            total_chars = sum(len(c) for c in chunks) or 1
            t = ln.start
            for c in chunks:
                d = (ln.end - ln.start) * (len(c) / total_chars)
                cues.append((round(t, 3), round(t + d, 3), c))
                t += d
    else:
        raise ValueError(
            "الكابشن محتاج word timings من Groq (قرار ٤٣٥) — مفيش `voice.word_timestamps.path` "
            "ولا ملف تفريغ. شغّل: node qa/transcribe_groq.mjs --audio <الماستر> --out <ملف> "
            "وحط مساره في المانيفست. للتجربة بس: --allow-char-timing (بيطبع تحذير)")

    out = []
    for i, (a, b, text) in enumerate(cues, 1):
        out.append(f"{i}\n{_ts(a)} --> {_ts(b)}\n{text}\n")
    return "\n".join(out)


def segments(timeline: Timeline) -> list[dict]:
    return [{"id": ln.id, "beat": ln.beat, "start": ln.start, "end": ln.end}
            for ln in timeline.lines()]


def dump(timeline: Timeline, man: dict, out_dir: Path, repo: Path = Path("."),
         allow_char_timing: bool = False) -> dict:
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "segments.json").write_text(
        json.dumps({"segments": segments(timeline)}, ensure_ascii=False, indent=1), encoding="utf-8")
    (out_dir / "captions.srt").write_text(
        captions_srt(timeline, man, word_timings=load_word_timings(man, repo),
                     allow_char_timing=allow_char_timing), encoding="utf-8")
    timing = {
        "estimated": timeline.estimated,
        "total": timeline.total,
        "speech_end": timeline.speech_end,
        "hook_span": list(timeline.hook_span),
        "endcard_span": [timeline.endcard_start, timeline.total],
        "notes": timeline.notes,
        "beats": [{"id": b.id, "role": b.role, "kind": b.kind, "start": b.start,
                   "end": b.end, "dur": b.dur} for b in timeline.beats],
        "lines": [{"id": ln.id, "beat": ln.beat, "start": ln.start, "end": ln.end,
                   "dur": ln.dur, "measured": ln.measured} for ln in timeline.lines()],
    }
    (out_dir / "timing.json").write_text(json.dumps(timing, ensure_ascii=False, indent=1),
                                         encoding="utf-8")
    return timing
