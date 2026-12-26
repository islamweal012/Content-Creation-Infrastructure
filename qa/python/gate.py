#!/usr/bin/env python3
"""بوابة فحص المحتوى قبل التسليم — زاد في دقيقة.

الأوامر:
  pre      فحص تكرار اللقطات قبل الرندر (الطبقة أ)
  record   تسجيل بصمات حلقة معتمدة في السجل (بعد الاعتماد)
  audio    فحص الصوت والأمان الشرعي (الطبقة ج)
  index    فهرس مكتبة الكليبات المحلي (الطبقة ب)
  post     فحص الفيديو النهائي عبر Gemini (الطبقة د)
  report   تجميع تقرير واحد عربي

كود الخروج: 0 = عدّى، 1 = مرفوض/فيه FAIL، 2 = خطأ تشغيل.
"""
import argparse, datetime, json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import shots  # noqa: E402

STORE = os.path.join(HERE, "used-shots.json")
HISTORY = 5
CACHE = os.path.join(HERE, ".frame-cache.json")


def now():
    return datetime.datetime.now().strftime("%Y-%m-%d %H:%M")


def load_json(p, default=None):
    if not os.path.exists(p):
        return default
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def save_json(p, obj):
    os.makedirs(os.path.dirname(os.path.abspath(p)), exist_ok=True)
    with open(p, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)


def load_spec(path):
    """يقرأ spec الحلقة ويرجّع المقاطع. بيقبل شكل البايبلاين وشكل MANIFEST."""
    d = load_json(path)
    if not d:
        raise SystemExit(f"مفيش ملف spec: {path}")
    if "segments" in d:
        segs = d["segments"]
    elif "videos" in d:
        segs = [s for v in d["videos"] for s in v.get("segments", [])]
    else:
        raise SystemExit("شكل الـspec مش معروف (مفيش segments)")
    out = []
    for i, s in enumerate(segs):
        out.append({"i": s.get("i", i), "kind": s.get("kind", ""),
                    "broll": s.get("broll"), "text": s.get("text") or "",
                    "hadith": s.get("hadith"), "source": s.get("source")})
    return d, out


# --------------------------------------------------------------- الطبقة أ
def _fingerprints(segments, shots_dir, cache):
    fps, missing = {}, []
    for s in segments:
        b = s.get("broll")
        if not b or b in fps:
            continue
        p = b if os.path.isabs(b) else os.path.join(shots_dir, b)
        if not os.path.exists(p):
            missing.append(b)
            continue
        fps[b] = shots.fingerprint(p, cache)
    return fps, missing


def find_duplicates(segments, fps, store, history=HISTORY):
    """تكرار جوه الحلقة + مقابل آخر N حلقة معتمدة."""
    hits = []
    names = [s["broll"] for s in segments if s.get("broll") in fps]
    for i in range(len(names)):
        for j in range(i + 1, len(names)):
            a, b = names[i], names[j]
            if a == b:
                hits.append({"shot": b, "against": a, "scope": "نفس الحلقة",
                             "ratio": 1.0, "distance": 0, "md5_same": True})
                continue
            dist, ratio = shots.best_match(fps[b]["hashes"], fps[a]["hashes"])
            if ratio >= shots.DUP_RATIO:
                hits.append({"shot": b, "against": a, "scope": "نفس الحلقة",
                             "ratio": round(ratio, 2), "distance": dist, "md5_same": False})

    eps = [e for e in store.get("episodes", []) if e.get("approved")]
    eps.sort(key=lambda e: e.get("date", ""), reverse=True)
    for e in eps[:history]:
        for s in e.get("shots", []):
            for name in names:
                if name in [h["shot"] for h in hits]:
                    continue
                if s["file"] == name or s.get("md5") == fps[name]["md5"]:
                    hits.append({"shot": name, "against": f'{s["file"]} ({e["episode"]})',
                                 "scope": f'آخر {history} حلقات', "ratio": 1.0,
                                 "distance": 0, "md5_same": True})
                    continue
                dist, ratio = shots.best_match(fps[name]["hashes"], s.get("hashes", []))
                if ratio >= shots.DUP_RATIO:
                    hits.append({"shot": name, "against": f'{s["file"]} ({e["episode"]})',
                                 "scope": f'آخر {history} حلقات', "ratio": round(ratio, 2),
                                 "distance": dist, "md5_same": False})
    return hits


def pick_replacement(pool_dir, used_hashes, banned_names, prefer=None):
    """يختار بديل من المكتبة مش متكرر. prefer = بادئة الاسم (نفس النوع)."""
    if not pool_dir or not os.path.isdir(pool_dir):
        return None
    cands = []
    for f in sorted(os.listdir(pool_dir)):
        if not f.lower().endswith((".mp4", ".mov", ".mkv")):
            continue
        if f in banned_names:
            continue
        p = os.path.join(pool_dir, f)
        try:
            fp = shots.fingerprint(p)
        except Exception:
            continue
        worst = 0.0
        for h in used_hashes:
            worst = max(worst, shots.match_ratio(fp["hashes"], h))
        if worst >= shots.DUP_RATIO:
            continue
        score = 0
        if prefer and f.startswith(prefer):
            score = 2
        elif prefer and prefer.split("-")[0] in f:
            score = 1
        cands.append((score, worst, f))
    if not cands:
        return None
    cands.sort(key=lambda c: (-c[0], c[1], c[2]))
    return cands[0][2]


def cmd_pre(a):
    preflight_ledger(verbose=not getattr(a, "quiet", False))
    cache = load_json(CACHE, {})
    store = load_json(a.store, {"version": 1, "episodes": []})
    spec, segments = load_spec(a.spec)
    fps, missing = _fingerprints(segments, a.shots_dir, cache)
    save_json(CACHE, cache)

    hits = find_duplicates(segments, fps, store, a.history)
    used_hashes = [f["hashes"] for f in fps.values()]
    eps = [e for e in store.get("episodes", []) if e.get("approved")]
    eps.sort(key=lambda e: e.get("date", ""), reverse=True)
    for e in eps[:a.history]:
        used_hashes += [s.get("hashes", []) for s in e.get("shots", [])]
    swaps, unresolved = {}, []
    if a.apply and hits:
        banned = {s.get("broll") for s in segments}
        for h in hits:
            name = h["shot"]
            if name in swaps:
                continue
            prefer = name.split("-")[0] if "-" in name else None
            rep = pick_replacement(a.pool, used_hashes, banned, prefer)
            if rep:
                swaps[name] = rep
                used_hashes.append(shots.fingerprint(os.path.join(a.pool, rep))["hashes"])
            else:
                unresolved.append(name)

    # تقرير
    lines = [f"# فحص اللقطات — {a.episode}", "",
             f"**التاريخ:** {now()}  ·  **الملف:** `{os.path.basename(a.spec)}`  ·  "
             f"**اللقطات:** {len(fps)}", ""]
    verdict = "مرفوض" if (hits and not a.apply) or unresolved else "عدّى"
    if hits and a.apply and not unresolved:
        verdict = "عدّى بعد تبديل"
    lines.append(f"**النتيجة:** {verdict}")
    if missing:
        lines += ["", "**لقطات مش موجودة على القرص:** " + " · ".join(missing)]
    if hits:
        lines += ["", "| اللقطة | مكررة مقابل | النطاق | نسبة التطابق | المسافة | القرار |",
                  "| --- | --- | --- | :-: | :-: | --- |"]
        for h in hits:
            dec = f"اتبدلت بـ `{swaps[h['shot']]}`" if h["shot"] in swaps else "**مرفوضة**"
            lines.append(f"| `{h['shot']}` | `{h['against']}` | {h['scope']} | "
                         f"{h['ratio']:.0%} | {h['distance']} | {dec} |")
        if unresolved:
            lines += ["", f"**مفيش بديل متاح في المكتبة** لـ: " + " · ".join(f"`{u}`" for u in unresolved)]
    else:
        lines += ["", "مفيش تكرار: كل لقطة مختلفة عن التانية وعن آخر "
                  f"{a.history} حلقات معتمدة."]
    lines += ["", "**ثغرة معروفة:** لقطة معاد استخدامها بقص/تكبير كبير مع تغيير "
              "الاتجاه (أفقي→عمودي) ممكن تعدّي البصمة. الفحص مش ضمان ضد كل صور التكرار."]

    md = "\n".join(lines) + "\n"
    if a.md:
        open(a.md, "w", encoding="utf-8").write(md)
    if a.out_spec and swaps:
        for s in segments:
            if s.get("broll") in swaps:
                new = swaps[s["broll"]]
                if "segments" in spec:
                    for raw in spec["segments"]:
                        if raw.get("broll") == s["broll"]:
                            raw["broll"] = new
                else:
                    for v in spec.get("videos", []):
                        for raw in v.get("segments", []):
                            if raw.get("broll") == s["broll"]:
                                raw["broll"] = new
        save_json(a.out_spec, spec)
    result = {"episode": a.episode, "verdict": verdict, "hits": hits,
              "swaps": swaps, "unresolved": unresolved, "missing": missing,
              "shots": len(fps)}
    if a.json:
        save_json(a.json, result)
    print(md)
    return 1 if verdict.startswith("مرفوض") else 0


def cmd_record(a):
    cache = load_json(CACHE, {})
    store = load_json(a.store, {"version": 1, "episodes": []})
    _, segments = load_spec(a.spec)
    fps, missing = _fingerprints(segments, a.shots_dir, cache)
    save_json(CACHE, cache)
    entry = {"episode": a.episode, "date": a.date or datetime.date.today().isoformat(),
             "approved": True,
             "shots": [{"file": f["file"], "md5": f["md5"], "duration": f["duration"],
                        "hashes": f["hashes"]} for f in fps.values()]}
    store["episodes"] = [e for e in store.get("episodes", [])
                         if e.get("episode") != a.episode] + [entry]
    save_json(a.store, store)
    print(f"اتسجلت {len(entry['shots'])} لقطة للحلقة «{a.episode}» في {a.store}")
    if missing:
        print("ناقص: " + " · ".join(missing))
    return 0


# ------------------------------------------------------------ دفتر الأخطاء
DIACRITICS = re.compile(r"[\u064B-\u0652\u0670\u06D6-\u06ED]")
LATIN = re.compile(r"[A-Za-z]")
LIB = os.path.join(HERE, "..", "..", "Library")  # bugfix: كان مسار غلط (qa/Library) فكل فحص بيقرا من المكتبة كان بيقول «مش موجودة»

def checklist_text():
    """البوابة كاملة: Library/checklist.md + Library/checklist/*.md (قرار ٢٤٣)."""
    files = [os.path.join(LIB, "checklist.md")]
    files += [os.path.join(LIB, f) for f in sorted(os.listdir(LIB))
              if f.startswith("checklist-") and f.endswith(".md") and f != "checklist-history.md"]
    return "\n".join(open(f, encoding="utf-8").read() for f in files if os.path.exists(f))

ARABIC_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")


def library_number(patterns, files=("decisions-log.md", "checklist.md", "v14.md")):
    """يقرأ رقم من المكتبة نفسها — مش من رسالة شات. يرجّع (الرقم, المصدر) أو None."""
    for fn in files:
        p = os.path.join(LIB, fn)
        if not os.path.exists(p):
            continue
        lines = checklist_text().splitlines() if fn == "checklist.md" else open(p, encoding="utf-8")
        for line in lines:
            for pat in patterns:
                m = re.search(pat, line)
                if m:
                    num = int(re.sub(r"[^0-9٠-٩]", "", m.group(1)).translate(ARABIC_DIGITS) or 0)
                    if num:
                        return num, f"{fn}:{line.strip()[:60]}"
    return None


def _texts(spec, segments):
    out = []
    for s in segments:
        for k in ("text", "hadith", "source", "card", "endcard", "title"):
            v = s.get(k)
            if isinstance(v, str) and v.strip():
                out.append((k, v, s.get("i")))
    for k in ("endcard", "endcard_text", "card_text"):
        v = spec.get(k)
        if isinstance(v, str) and v.strip():
            out.append((k, v, "-"))
    return out


def _chk_no_latin(ctx):
    bad = [(k, v, i) for k, v, i in ctx["texts"] if LATIN.search(v)]
    return (not bad, "نص لاتيني: " + "; ".join(f"مقطع {i}: {v[:40]}" for k, v, i in bad) if bad else "")


def allowed_sources():
    """القائمة المسموحة من Library/checklist.md — مش محفوظة في الكود."""
    if not os.path.exists(os.path.join(LIB, "checklist.md")):
        return None
    for line in checklist_text().splitlines():
        if "كارت الحديث" in line and "رواه" in line:
            names = set(re.findall(r"رواه\s+([^\s».،]+)", line))
            return {n.strip("«»\"") for n in names} or None
    return None


def _chk_hadith_source(ctx):
    """كل حديث لازم مصدره من القائمة، ومن غير رقم على الشاشة (قرار ١٠)."""
    allow = allowed_sources()
    if not allow:
        return (None, "قائمة المصادر مش موجودة في Library/checklist.md — الفحص موقوف")
    errs = []
    for s in ctx["segments"]:
        src = (s.get("source") or "").strip()
        if s.get("hadith") and not src:
            errs.append(f"مقطع {s.get('i')}: حديث من غير مصدر")
            continue
        for name in re.findall(r"رواه\s+([^\s».،]+)", src):
            if name not in allow:
                errs.append(f"مقطع {s.get('i')}: مصدر برّا القائمة «رواه {name}» — "
                            f"المسموح: {' / '.join('رواه ' + a for a in sorted(allow))}")
        if re.search(r"\d{2,5}", src):
            errs.append(f"مقطع {s.get('i')}: رقم حديث على الشاشة")
    return (not errs, " · ".join(errs))


def _chk_hadith_tashkeel(ctx):
    bad = [s.get("i") for s in ctx["segments"]
           if s.get("hadith") and not DIACRITICS.search(s["hadith"])]
    return (not bad, f"حديث من غير تشكيل في المقاطع {bad}" if bad else "")


def _chk_hamza(ctx):
    words = {}
    for k, v, i in ctx["texts"]:
        for w in re.findall(r"[\u0621-\u064A]{3,}", v):
            key = w.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا").replace("ؤ", "و").replace("ئ", "ي")
            words.setdefault(key, set()).add(w)
    bad = {k: v for k, v in words.items() if len(v) > 1}
    return (not bad, "همزة غير موحّدة: " + "; ".join(" / ".join(sorted(v)) for v in bad.values()) if bad else "")


def frame_stats(path, fps=1):
    """إحصاء بكسلات لكل فريم: تشبّع عالي، سطوع، إضاءة."""
    import glob as _g, shutil as _sh, tempfile
    import numpy as np
    from PIL import Image
    tmp = tempfile.mkdtemp(prefix="qa-vid-")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", path, "-vf",
                    f"fps={fps},scale=270:480", os.path.join(tmp, "f%04d.png")],
                   capture_output=True)
    out = []
    for f in sorted(_g.glob(os.path.join(tmp, "*.png"))):
        a = np.asarray(Image.open(f).convert("HSV")).astype(np.float32)
        s = a[:, :, 1] / 255.0
        v = a[:, :, 2] / 255.0
        out.append({"neon": float(((s > 0.9) & (v > 0.75)).mean()),
                    "dark": float((v < 0.06).mean()),
                    "sat": float(s.mean())})
    _sh.rmtree(tmp, ignore_errors=True)
    return out


NEON_MAX = 0.02      # نسبة بكسلات مشبعة جدًا/ساطعة — معايرة: سليم ٠٫٠٠٠ · مدسوس ٠٫٠٥٩
DARK_MAX = 0.92      # فريم أسود تقريبًا


def _chk_neon(ctx):
    if not ctx.get("video"):
        return (None, "مفيش فيديو — الفحص على الملف النهائي بس")
    st = frame_stats(ctx["video"])
    bad = [(i + 1, round(x["neon"], 3)) for i, x in enumerate(st) if x["neon"] > NEON_MAX]
    if bad:
        return (False, f"ألوان نيون/تشبّع عالي في {len(bad)} فريم: "
                       f"{', '.join(f'{t}ث ({v:.1%})' for t, v in bad[:6])}")
    return (True, "")


def _chk_black(ctx):
    if not ctx.get("video"):
        return (None, "مفيش فيديو — الفحص على الملف النهائي بس")
    st = frame_stats(ctx["video"])
    bad = [i + 1 for i, x in enumerate(st) if x["dark"] > DARK_MAX]
    return (not bad, f"فريمات سودة في الثانية {bad[:8]}" if bad else "")


def caption_limit():
    """حد الكابشن من سطر المكتبة اللي بيتكلم عن الكابشن والمنطقة الآمنة — مش أي y في الملف."""
    for fn in ("decisions-log.md", "checklist.md", "v14.md"):
        p = os.path.join(LIB, fn)
        if not os.path.exists(p):
            continue
        lines = checklist_text().splitlines() if fn == "checklist.md" else open(p, encoding="utf-8")
        for line in lines:
            if "كابشن" not in line or "كارت" in line:
                continue
            if "آمنة" not in line and "آخر بيكسل" not in line:
                continue
            m = re.search(r"(?:≤|y\s*=\s*)\s*([٠-٩0-9]{3,4})", line)
            if m:
                num = int(m.group(1).translate(ARABIC_DIGITS))
                if 1200 <= num <= 1800:
                    return num, f"{fn}: {line.strip()[:70]}"
    return None


def _chk_safe_zone(ctx):
    """الحد من المكتبة. لو الرقم مش في المكتبة: مش بفحص ومبقولش PASS."""
    cap = ctx["spec"].get("captop")
    hard = caption_limit()
    if cap is None:
        return (None, "الـspec مفيهوش captop — مش قادر أفحص المنطقة الآمنة")
    if not hard:
        return (None, "رقم المنطقة الآمنة مش موجود في المكتبة — الفحص موقوف لحد ما يتسجل")
    lim, src = hard
    ok = int(cap) <= lim
    return (ok, f"captop = {cap} والمكتبة بتقول الحد {lim} ({src})" if not ok else "")


# الحديث على الكارت النهائي مرفوض (٢١ ديسمبر ٢٠٢٦): الحديث مكانه كارت وسط الفيديو.
# السبب: القاعدة كانت في الشيك ليست بس — الباني اللي يحط حديث في spec.endcard كان بيعدّي.
ENDCARD_HADITH_MARKS = ("رواه", "ﷺ", "صلى الله عليه وسلم", "قال رسول")


def _endcard_texts(ctx):
    """نص الكارت من الـspec بس — مش من segments: كارت الحديث وسط الفيديو مش كارت نهاية."""
    return [v for k, v, i in ctx["texts"] if k in ("endcard", "endcard_text", "card_text")]


# قرار ١٥٥ + أمر main ٢١ ديسمبر ٢٠٢٦: آية قرآنية على أي كارت = FAIL (مش كارت النهاية بس).
QURAN_MARKS = ("﴿", "﴾", "\u06dd", "\u0670") + tuple(chr(c) for c in range(0x06D6, 0x06EE))
QURAN_ATTRIB = ("قال سبحانه", "قال الله", "قال تعالى", "يقول الله", "عز وجل")
QURAN_KNOWN = (
    "ان عده الشهور عند الله اثنا عشر شهرا",
    "في كتاب الله يوم خلق السماوات والارض منها اربعه حرم",
    "ذلك الدين القيم",
    "فلا تظلموا فيهن انفسكم",
)


def _norm_ar(s):
    s = re.sub(r"[\u064B-\u0652\u0670\u06D6-\u06ED\u0640]", "", s)
    for a, b in (("أ", "ا"), ("إ", "ا"), ("آ", "ا"), ("ة", "ه"), ("ى", "ي")):
        s = s.replace(a, b)
    return s.strip()


def _card_texts(ctx):
    return [(k, v) for k, v, i in ctx["texts"] if k in ("card", "endcard", "endcard_text", "card_text", "hadith")]


def _chk_card_no_quran(ctx):
    """آية قرآنية على أي كارت مرفوضة (قرار ١٥٥) — النص القرآني على الشاشة ممنوع خالص."""
    errs = []
    for k, v in _card_texts(ctx):
        if any(m in v for m in QURAN_MARKS):
            errs.append(f"علامة قرآنية على كارت ({k}) — قرار ١٥٥")
            continue
        if any(a in v for a in QURAN_ATTRIB):
            errs.append(f"نص منسوب لربنا على كارت ({k}) — آية، قرار ١٥٥")
            continue
        n = _norm_ar(v)
        if any(q in n for q in QURAN_KNOWN):
            errs.append(f"نص قرآني على كارت ({k}) — قرار ١٥٥")
    return (not errs, " · ".join(errs))


def _chk_endcard(ctx):
    cards = _endcard_texts(ctx)
    txt = cards[-1] if cards else None
    if not cards:
        return (None, "نص كارت النهاية مش في الـspec — بيتفحص على الفريم النهائي")
    errs = []
    for c in cards:
        for m in ENDCARD_HADITH_MARKS:
            if m in c:
                errs.append(f"حديث على كارت النهاية («{m}») — الحديث مكانه كارت وسط الفيديو مش الكارت الأخير")
                break
    if len(txt) > 60:
        errs.append(f"أطول من ٦٠ حرف ({len(txt)})")
    if "؟" not in txt:
        errs.append("مفيش سؤال")
    if "باستمرار" in txt:
        errs.append("«باستمرار» — السطر المعتمد «ليصلك زاد جديد كل يوم» (قرار ٢١٩ ملغي)")
    if ctx["platform"] in ("yt", "youtube") and "حفظ" in txt:
        errs.append("كلمة «حفظ» في نسخة يوتيوب")
    return (not errs, " · ".join(errs))


CHECKS = {
    "text.no_latin": _chk_no_latin,
    "text.hadith_source": _chk_hadith_source,
    "text.hadith_tashkeel": _chk_hadith_tashkeel,
    "text.hamza": _chk_hamza,
    "spec.safe_zone": _chk_safe_zone,
    "spec.endcard_rules": _chk_endcard,
    "text.quran_on_card": _chk_card_no_quran,
    "video.neon": _chk_neon,
    "video.black_frames": _chk_black,
}
DELEGATED = {"audio": "طبقة الصوت (gate.py audio)", "media": "طبقة اللقطات/ Gemini (pre / post)"}


def run_checks(ctx):
    rows, blocked, skipped = [], [], []
    for cid in CHECKS:
        ok, msg = CHECKS[cid](ctx)
        if ok is None:
            skipped.append((cid, msg))
        elif ok:
            rows.append((cid, "PASS", ""))
        else:
            rows.append((cid, "FAIL", msg))
            blocked.append(cid)
    return rows, blocked, skipped


PLACEHOLDER = re.compile(r"^#\|\.\{40,\}$")


def repo_ledger():
    """دفتر الريبو الرسمي لو موجود."""
    p = os.path.join(HERE, "..", "qa", "failure_ledger.json")
    if not os.path.exists(p):
        return None
    d = load_json(p)
    return d if d and "rows" in d else None


def cmd_ledger(a):
    import ledger as L
    rl = repo_ledger()
    if rl and not a.build:
        rows = rl["rows"]
        invalid = [r for r in rows if r["pattern"].get("kind") == "regex"
                   and PLACEHOLDER.match(str(r["pattern"].get("regex", "")))]
        spec, segments = load_spec(a.spec) if a.spec else ({}, [])
        ctx = {"spec": spec, "segments": segments, "texts": _texts(spec, segments),
               "platform": a.platform, "video": a.video}
        md = [f"# دفتر الأخطاء (الريبو) — {a.episode or (os.path.basename(a.spec) if a.spec else '')}", "",
              f"**التاريخ:** {now()} · **إجمالي:** {rl['counts']['total']} · "
              f"**BLOCK:** {rl['counts']['by_severity'].get('BLOCK')} · "
              f"**قواعد بباترن منسوخ (invalid):** {len(invalid)}", ""]
        rows, blocked, skipped = run_checks(ctx)
        md += ["## الفحوص التنفيذية", "", "| الفحص | النتيجة | السبب |", "| --- | :-: | --- |"]
        md += [f"| `{c}` | {st} | {msg} |" for c, st, msg in rows]
        for c, m in skipped:
            md.append(f"| `{c}` | — | {m} |")
        if invalid:
            md += ["", "## قواعد معطّلة (باترن منسوخ)", "", "| قاعدة | العنوان |", "| --- | --- |"]
            md += [f"| `{r['rule_id']}` | {r['title']} |" for r in invalid]
            md += ["", "**القواعد دي مش بتفحص غلطتها — بتدي PASS على أي حاجة. "
                   "اتعلم عليها invalid ومش بتتحسب ناجحة.**"]
        md += ["", f"**النتيجة:** {'مرفوض' if (blocked or invalid) else 'عدّى'}"]
        out = "\n".join(md) + "\n"
        if a.md:
            open(a.md, "w", encoding="utf-8").write(out)
        print(out)
        return 1 if (invalid or blocked) else 0
    doc = L.build() if a.build else load_json(os.path.join(HERE, "failure_ledger.json"))
    if not doc:
        raise SystemExit("الدفتر مش موجود — شغّل: gate.py ledger --build")
    if a.build:
        c = doc["counts"]
        auto = sum(1 for r in doc["rows"]
                   if (r.get("pattern") or {}).get("kind") not in (None, "manual"))
        print(f"اتبنى الدفتر: {c['total']} قاعدة · {auto} آلية · {c['total'] - auto} يدوية")
        return 0
    spec, segments = load_spec(a.spec)
    ctx = {"spec": spec, "segments": segments, "texts": _texts(spec, segments),
           "platform": a.platform}
    rows, blocked, skipped = [], [], []
    done = set()
    for cid in CHECKS:          # الفحوص الأساسية بتشتغل كل تسليم، مش بس لو السجل ذكرها
        done.add(cid)
        ok, msg = CHECKS[cid](ctx)
        if ok is None:
            skipped.append((cid, msg))
        elif ok:
            rows.append((cid, "PASS", ""))
        else:
            rows.append((cid, "FAIL", msg))
            blocked.append(cid)
    for e in doc["entries"]:
        cid = e["check"]
        if False:
            ok, msg = CHECKS[cid](ctx)
            if ok is None:
                skipped.append((cid, msg))
            elif ok:
                rows.append((cid, "PASS", ""))
            else:
                rows.append((cid, "FAIL", msg))
                blocked.append(e["rule_id"])
    md = [f"# دفتر الأخطاء — {a.episode or os.path.basename(a.spec)}", "",
          f"**التاريخ:** {now()} · **المنصة:** {a.platform}", "",
          f"**قواعد الدفتر:** {doc['total']} · **اتفحصت آليًا:** {len(rows)} · "
          f"**اتفادت لطبقة تانية:** {len([e for e in doc['entries'] if e['check'] in CHECKS]) - len(rows)} · "
          f"**يدوي:** {doc['manual']}", "",
          "| القاعدة | النتيجة | السبب |", "| --- | :-: | --- |"]
    for cid, st, msg in rows:
        md.append(f"| `{cid}` | {st} | {msg} |")
    if blocked:
        md += ["", "**قواعد اتفعّلت من السجل:** " + " · ".join(blocked)]
    if skipped:
        md += ["", "**مش قادر أفحصها من الـspec:**"] + [f"- `{c}`: {m}" for c, m in skipped]
    md += ["", f"**النتيجة:** {'مرفوض' if blocked else 'عدّى'}", "",
           "**اللي مش آلي ولسه مطلوب:** " + str(doc["manual"]) +
           " قاعدة (نشر، تسليم، حكم بصري) — بتتفحص في مراجعة البصر قبل التسليم."]
    out = "\n".join(md) + "\n"
    if a.md:
        open(a.md, "w", encoding="utf-8").write(out)
    print(out)
    return 1 if blocked else 0


# ------------------------------------------------------- الطبقة د: Gemini
CHECK_ITEMS = [
    ("a_visual_match", "مطابقة الشوت للكلام والجو",
     "أي لقطة نهار على كلام ليلي، أو شوت بره السياق، أو نص/لافتة إنجليزية في الخلفية = FAIL."),
    ("b_sharia_visual", "الضوابط الشرعية والبصرية",
     "الوش نفسه مش مخالفة — ست أو راجل أو ولد بملامحهم مسموح (قرار ١١٤ + ١٤٢ + ٢٦٥). FAIL بس على: لبس مخالف/عاري/ضيق فاضح · تبرّج لافت · رقص أو إغراء · علامات على الرجالة (حلق/أسورة/إكسسوار) · تجسيد الأنبياء والصحابة والله · ألوان نيون · لوجو قناة تانية · كابشن محروق من مصدر خارجي. **معلّق — مقترح تحت قرار ٤٥٦، مستني رد اسلام:** «كلوز-أب على وش ست» و«الست محور اللقطة» — **مش FAIL ومش إلزام**."),
    ("c_caption_match", "مطابقة الكابشن للصوت حرفيًا",
     "أي كلمة مكتوبة غلط، أو معنى معكوس، أو سبق/تأخر مزامنة، أو كلام مقصوص من الجوانب، أو حديث من غير «» أو تشكيل = FAIL."),
    ("d_audio_quality", "جودة الصوت",
     "أي آلة موسيقية، نغوشة أو تشويش بين المشاهد، أو قطع مفاجئ في آخر كلمة = FAIL."),
    ("e_endcard", "كارت النهاية للمنصة المطلوبة",
     "الكارت لازم يطابق المنصة المطلوبة (يوتيوب/تيك توك/إنستجرام/فيسبوك) ومن غير لوجو القناة على الكارت = FAIL."),
]

SCHEMA = {
    "type": "object",
    "properties": {
        "verdict": {"type": "string", "enum": ["PASS", "FAIL"]},
        "items": {"type": "array", "items": {
            "type": "object",
            "properties": {
                "key": {"type": "string", "enum": [k for k, _, _ in CHECK_ITEMS]},
                "verdict": {"type": "string", "enum": ["PASS", "FAIL"]},
                "timestamp": {"type": "string", "description": "MM:SS"},
                "reason": {"type": "string", "description": "السبب بالعربي، محدد"},
                "seen": {"type": "string", "description": "اللي شفته فعليًا في الفريم/الصوت"},
            },
            "required": ["key", "verdict", "reason"],
        }},
        "notes": {"type": "string"},
    },
    "required": ["verdict", "items"],
}


VAGUE = ("متناسق", "محقق", "تمام", "بدون أي", "لا يوجد", "سليم", "مطابق تماما", "مطابق تماماً")


def is_weak(data):
    """رد ضعيف = أسباب عامة أو كل التوقيتات 00:00."""
    items = data.get("items") or []
    if len(items) < 5:
        return True
    ts = [i.get("timestamp", "00:00") for i in items]
    generic = sum(1 for i in items if len((i.get("reason") or "")) < 40 or
                  any(v in (i.get("reason") or "") for v in VAGUE))
    if len(set(ts)) < 3:
        return True
    return generic >= 3 or all(t in ("00:00", "", "0:00") for t in ts)


def build_prompt(spec, segments, platform):
    lines = []
    for s in segments:
        t = s.get("text") or ""
        if not t:
            continue
        extra = ""
        if s.get("hadith"):
            extra = f" | الحديث: {s['hadith']} | المصدر: {s.get('source') or '—'}"
        lines.append(f"[{s.get('i')}] ({s.get('kind')}) {t}{extra}")
    script = "\n".join(lines)
    items = "\n".join(f"- {k} — {t}: {d}" for k, t, d in CHECK_ITEMS)
    return f"""أنت مفتش جودة صارم لفيديو إسلامي قصير على {platform}.
هتفحص الفيديو (صورة + صوت) مقارنة بالسكربت المعتمد تحت. افحص كل بند وقرر PASS أو FAIL.

**السكربت المعتمد:**
{script}

**بنود الفحص:**
{items}

**قواعد الحكم:**
- أي بند فيه مخالفة واحدة = FAIL للبند ده، والفيديو كله FAIL.
- لكل بند لازم تكتب في `seen` **اقتباس حرفي** من اللي شفته أو سمعته: نص الكابشن اللي قرأته، أو وصف اللقطة، أو الجملة اللي سمعتها. ممنوع كلام عام.
- `timestamp` = اللحظة الحقيقية اللي بتتكلم عنها. **00:00 مقبول فقط** لو البند بيخص أول ثانية فعلًا. لو كل البنود 00:00 الرد بيترفض.
- «متناسق» و«محقق» و«سليم» و«بدون أي مشاكل» **مش أسباب**. ممنوع استخدامهم لوحدهم.
- لو مش شايف/سامع حاجة بوضوح: اكتبها صريح واعتبرها FAIL، متديش PASS بالاحتمال.
- اذكر أي كلمة في الكابشن مختلفة عن الصوت بالنص: «مكتوب كذا / مسموع كذا».
"""


def cmd_post(a):
    preflight_ledger()
    import gemini_client as G
    G.init(a.key_file)
    spec, segments = load_spec(a.spec)
    prompt = build_prompt(spec, segments, a.platform)
    if a.file_uri:
        f = {"uri": a.file_uri, "name": a.file_name or ""}
        print(f"بستخدم ملف مرفوع: {f['uri']}")
    else:
        print(f"برفع الفيديو ({os.path.getsize(a.video)/1e6:.1f} ميجا)…")
        f = G.upload(a.video, "video/mp4")
        if a.state:
            save_json(a.state, f)
            print(f"اترفع: {f['name']} — الحالة {f.get('state')}")
            return 0
        f = G.wait_active(f["name"])
        print(f"الملف جاهز: {f['name']}")
    payload = {
        "model": a.model,
        "input": [
            {"type": "video", "uri": f["uri"], "mime_type": "video/mp4",
             "processing": {"type": "static", "fps": 1,
                            "content_layers": ["frames", "audio"]}},
            {"type": "text", "text": prompt},
        ],
        "response_format": {"type": "text", "mime_type": "application/json", "schema": SCHEMA},
    }
    if a.poll_id:
        inter = G.poll(a.poll_id, timeout=a.wait)
    else:
        iid, _ = G.start(payload, log=print)
        print(f"interaction: {iid}")
        if a.bg:
            if a.json:
                save_json(a.json, {"interaction_id": iid, "status": "started"})
            return 3
        inter = G.poll(iid, timeout=a.wait)
    raw = G.output_text(inter)
    try:
        data = json.loads(raw)
    except Exception:
        m = re.search(r"\{.*\}", raw, re.S)
        if not m:
            raise SystemExit("رد Gemini مش JSON:\n" + raw[:800])
        data = json.loads(m.group(0))
    if not a.keep_file and not a.file_uri:
        G.delete(f["name"])
    if is_weak(data) and not a.no_retry:
        print("الرد ضعيف (أسباب عامة أو توقيت 00:00) — بطلب تمريرة تانية بأدلة…")
        payload["input"][-1]["text"] = prompt + (
            "\n\n**تمريرة تانية — الأدلة إلزامية:**\n"
            "الرد الأول كان عام ومرفوض. لكل بند اكتب في seen نص الكابشن اللي قرأته حرفيًا، "
            "والتوقيت الحقيقي اللي شفته فيه. لو مش قادر تقتبس، البند FAIL.")
        iid, _ = G.start(payload, log=print)
        data2 = json.loads(G.output_text(G.poll(iid, timeout=a.wait)))
        data = data2 if not is_weak(data2) else data2
        data["_second_pass"] = True
    items = {i["key"]: i for i in data.get("items", [])}
    md = [f"# فحص Gemini — {a.episode or os.path.basename(a.video)}", "",
          f"**التاريخ:** {now()} · **المنصة:** {a.platform} · **الموديل:** {a.model} · "
          f"**الجولة:** {a.round}", "",
          "| البند | النتيجة | التوقيت | السبب |", "| --- | :-: | :-: | --- |"]
    fails = []
    for k, title, _ in CHECK_ITEMS:
        it = items.get(k, {})
        v = it.get("verdict", "—")
        if v == "FAIL":
            fails.append((k, it))
        md.append(f"| {title} | **{v}** | {it.get('timestamp','—')} | {it.get('reason','—')} |")
    verdict = "FAIL" if fails else data.get("verdict", "PASS")
    md += ["", f"**النتيجة:** {'مرفوض' if fails else 'عدّى'}"]
    if is_weak(data):
        md += ["", "**تحذير:** الرد لسه ضعيف بعد التمريرة التانية (أسباب عامة/توقيت 00:00) — "
               "الـPASS ده **مش موثوق**، محتاج مراجعة بصر."]
    if data.get("notes"):
        md += ["", f"**ملاحظات:** {data['notes']}"]
    out = "\n".join(md) + "\n"
    if a.md:
        open(a.md, "w", encoding="utf-8").write(out)
    if a.json:
        save_json(a.json, data)
    print(out)
    return 1 if fails else 0


OUTCOMES = os.path.join(HERE, "outcomes.json")


def cmd_review(a):
    """يسجل حكم بشري على نتيجة الموديل: تأكيد / مختلق / PASS كاذب."""
    d = load_json(OUTCOMES, {"version": 1, "entries": []})
    d["entries"].append({"date": now(), "episode": a.episode, "item": a.item,
                         "model_verdict": a.model_verdict, "human": a.status, "note": a.note or ""})
    save_json(OUTCOMES, d)
    print(f"اتسجل: {a.episode} · {a.item} · {a.status}")
    return 0


def cmd_stats(a):
    d = load_json(OUTCOMES, {"entries": []})
    e = d.get("entries", [])
    def n(x): return len([r for r in e if r["human"] == x])
    real, fp, fn = n("confirmed"), n("false_positive"), n("false_negative")
    total = len(e)
    md = ["# معدل خطأ البوابة", "",
          f"**إجمالي الأحكام المسجلة:** {total}", "",
          "| الحكم | العدد |", "| --- | :-: |",
          f"| FAIL حقيقي (اتأكد) | {real} |",
          f"| FAIL مختلق (false positive) | {fp} |",
          f"| PASS كاذب (false negative) | {fn} |",
          f"| لسه غير مؤكد | {n('unverified')} |", ""]
    if total:
        md.append(f"**نسبة الاختراع:** {fp/max(1,real+fp):.0%} من FAILات الموديل · "
                  f"**PASS كاذب:** {fn} حالة")
    print("\n".join(md))
    return 0


def cmd_cleanplate(a):
    import cleanplate as CP
    ok, problems, facts = CP.check(a.episode_dir)
    if a.json:
        print(json.dumps({"ok": ok, "problems": problems, "facts": facts},
                         ensure_ascii=False, indent=1))
    else:
        print("BLOCK — Clean Plate" if not ok else "عدّى — Clean Plate")
        for p in problems:
            print(" - %s" % p)
    return 0 if ok else 1

# ============ الليدجر: قراءة وقت التشغيل، fail closed، والقرارات الملغية ============

LEDGER = os.path.join(HERE, "..", "failure_ledger.json")


def _ar2en(s):
    return re.sub("[٠-٩]", lambda m: str("٠١٢٣٤٥٦٧٨٩".index(m.group(0))), str(s))


def load_ledger():
    """يقرا qa/failure_ledger.json من الريبو وقت الفحص. مفيش كاش ومفيش نسخة مخزّنة.
    لو الملف مش موجود أو مش مقروء أو مش صالح → البوابة تتوقف (fail closed)."""
    path = os.path.abspath(LEDGER)
    if not os.path.exists(path):
        raise SystemExit("BLOCK — دفتر الأخطاء مش موجود: %s (البوابة ما بتكملش بقواعد قديمة)" % path)
    try:
        with open(path, encoding="utf-8") as fh:
            d = json.load(fh)
    except Exception as e:
        raise SystemExit("BLOCK — دفتر الأخطاء مش مقروء: %s (%s)" % (path, e))
    if not isinstance(d, dict) or "rows" not in d or not isinstance(d["rows"], list):
        raise SystemExit("BLOCK — دفتر الأخطاء مش صالح (مفيش rows): %s" % path)
    return d


SUPERSEDED = os.path.normpath(os.path.join(HERE, "..", "..", "Library", "superseded-decisions.json"))


def load_superseded(path=None):
    """المصدر الوحيد للقرارات الملغية/المستبدلة: Library/superseded-decisions.json."""
    path = path or SUPERSEDED
    with open(path, encoding="utf-8") as fh:
        d = json.load(fh)
    if not isinstance(d, dict):
        raise SystemExit("BLOCK — ملف القرارات الملغية مش صالح: %s" % path)
    return d


def cancelled_decisions(led=None, path=None):
    """القرارات الملغية/المستبدلة — من الملف المركزي.

    لو اتسمى دفتر فيه cancelled_decisions صريح (اختبارات قديمة) بنستخدمه،
    وإلا بنقرا الملف المركزي. القرارات اللي تحت المراجعة بتتشال من الحكم
    (تعارض مفتوح بيتحسم من اسلام، مش بحكم آلي).
    """
    if led is not None and isinstance(led.get("cancelled_decisions"), list) and led["cancelled_decisions"]:
        out = set()
        for n in led["cancelled_decisions"]:
            try:
                out.add(int(_ar2en(n)))
            except (TypeError, ValueError):
                continue
        return out
    doc = load_superseded(path)
    out = set()
    for key in ("superseded", "void"):
        for n in doc.get(key, []) or []:
            try:
                out.add(int(_ar2en(n)))
            except (TypeError, ValueError):
                continue
    for item in doc.get("under_review", []) or []:
        try:
            out.discard(int(_ar2en(item.get("decision"))))
        except (TypeError, ValueError, AttributeError):
            continue
    return out


def rows_needing_review(led=None):
    """أي بند بيستشهد بقرار ملغي → مراجعة بشرية، مش حكم."""
    led = led if led is not None else load_ledger()
    canc = cancelled_decisions(led)
    out = []
    for r in led.get("rows", []):
        refs = {int(x) for x in re.findall(r"\d+", _ar2en(r.get("decision_ref", "")))}
        bad = sorted(refs & canc)
        if bad:
            out.append({"rule_id": r.get("rule_id"), "cancelled": bad,
                        "title": r.get("title", "")})
    return out


def preflight_ledger(verbose=True):
    """بيتنده قبل أي فحص. fail closed + تقرير البنود اللي محتاجة مراجعة بشرية."""
    led = load_ledger()
    review = rows_needing_review(led)
    if verbose:
        print("الدفتر: %d بند · قرارات ملغية: %d · بنود محتاجة مراجعة بشرية: %d"
              % (len(led.get("rows", [])), len(cancelled_decisions(led)), len(review)))
        for r in review:
            print("  - %s يستشهد بقرار ملغي %s → مراجعة بشرية (مش حكم آلي): %s"
                  % (r["rule_id"], "، ".join(str(x) for x in r["cancelled"]), r["title"][:60]))
    return led, review


# ============ قرار ١١٤ + ١٤٢ + ٢٦٥: البشر مسموحين بملامحهم ============

MARKS_FORBIDDEN = ("earring", "حلق", "bracelet", "أسورة", "اسورة", "accessory", "إكسسوار", "اكسسوار")
CLOTHING_BAD = ("nudity", "عري", "عاري", "revealing", "ضيق", "tight", "crop", "صدر مكشوف", "ظهر مكشوف")


def check_people(ann):
    """حكم حتمي على وصف كادر فيه بشر — قرار ١١٤ + ١٤٢ + ٢٦٥. وجود الوش لوحده مش سبب رفض.

    «كلوز-أب على وش ست» و«الست محور اللقطة» **مش FAIL** — دول WARN معلّق (قرار ٤٥٦ نسخ بند ١١٤،
    والتأكيد على النقطتين دول لسه مستني رد اسلام). شوف pending_warnings().
    """
    reasons = []
    if ann.get("prophet_depiction"):
        reasons.append("تجسيد نبي/صحابي/الله — ممنوع")
    for c in ann.get("clothing", []) or []:
        if any(k in str(c).lower() for k in CLOTHING_BAD):
            reasons.append("لبس مخالف شرعيًا: %s" % c)
            break
    if ann.get("makeup_heavy"):
        reasons.append("تبرّج أو مكياج لافت")
    if ann.get("dance") or ann.get("seductive"):
        reasons.append("رقص أو حركة إغراء")
    for m in ann.get("marks", []) or []:
        if any(k in str(m).lower() for k in MARKS_FORBIDDEN):
            reasons.append("علامة ممنوعة على الشخص: %s" % m)
            break
    return (not reasons), reasons


PENDING_WARNING = "معلّق — مقترح تحت قرار ٤٥٦، مستني رد اسلام"


def pending_warnings(ann):
    """WARN مش FAIL — نقاط لسه معلّقة تحت قرار ٤٥٦، مش منع ومش إلزام.

    مبتوقفش رندر ومش داخلة في حكم check_people. بتتطبع للعلم بس لحد ما اسلام يرد.
    """
    warns = []
    if ann.get("closeup_woman"):
        warns.append("كلوز-أب على وش ست — %s" % PENDING_WARNING)
    if ann.get("woman_is_subject"):
        warns.append("الست/البنت محور اللقطة — %s" % PENDING_WARNING)
    return warns


def main():
    ap = argparse.ArgumentParser(description="بوابة فحص المحتوى — زاد في دقيقة")
    sub = ap.add_subparsers(dest="cmd", required=True)

    p = sub.add_parser("pre", help="فحص تكرار اللقطات قبل الرندر")
    p.add_argument("--spec", required=True)
    p.add_argument("--shots-dir", default=".")
    p.add_argument("--episode", required=True)
    p.add_argument("--store", default=STORE)
    p.add_argument("--history", type=int, default=HISTORY)
    p.add_argument("--pool", help="مجلد بدائل للتبديل التلقائي")
    p.add_argument("--apply", action="store_true", help="بدّل اللقطات المكررة تلقائيًا")
    p.add_argument("--out-spec", help="اكتب spec بعد التبديل")
    p.add_argument("--md"), p.add_argument("--json")
    p.set_defaults(func=cmd_pre)

    r = sub.add_parser("record", help="سجّل بصمات حلقة معتمدة")
    r.add_argument("--spec", required=True), r.add_argument("--shots-dir", default=".")
    r.add_argument("--episode", required=True), r.add_argument("--store", default=STORE)
    r.add_argument("--date")
    r.set_defaults(func=cmd_record)

    g = sub.add_parser("ledger", help="دفتر الأخطاء: بناء وفحص")
    g.add_argument("--build", action="store_true", help="يبني الدفتر من Library/errors.md")
    g.add_argument("--spec"), g.add_argument("--episode"), g.add_argument("--md")
    g.add_argument("--platform", default="yt")
    g.add_argument("--video", help="ملف الفيديو النهائي لفحوص الصورة")
    g.set_defaults(func=cmd_ledger)

    q = sub.add_parser("post", help="فحص الفيديو النهائي عبر Gemini")
    q.add_argument("--video", required=True), q.add_argument("--spec", required=True)
    q.add_argument("--episode"), q.add_argument("--platform", default="يوتيوب")
    q.add_argument("--model", default="gemini-3.8-flash")
    q.add_argument("--round", type=int, default=1)
    q.add_argument("--key-file", default="/home/sandbox/.vault/gemini-api-key-005ffd/password")
    q.add_argument("--keep-file", action="store_true")
    q.add_argument("--state", help="احفظ بيانات الرفع في ملف (للتقسيم على خطوات)")
    q.add_argument("--bg", action="store_true", help="ابدأ الفحص في الخلفية واطبع الـid")
    q.add_argument("--poll-id"), q.add_argument("--wait", type=int, default=900)
    q.add_argument("--no-retry", action="store_true")
    q.add_argument("--file-uri"), q.add_argument("--file-name")
    q.add_argument("--md"), q.add_argument("--json")
    q.set_defaults(func=cmd_post)

    rv = sub.add_parser("review", help="سجّل حكم بشري على نتيجة الموديل")
    rv.add_argument("--episode", required=True), rv.add_argument("--item", required=True)
    rv.add_argument("--model-verdict", default="FAIL")
    rv.add_argument("--status", required=True,
                    choices=["confirmed", "false_positive", "false_negative", "unverified"])
    rv.add_argument("--note")
    rv.set_defaults(func=cmd_review)

    st = sub.add_parser("stats", help="معدل خطأ البوابة")
    st.set_defaults(func=cmd_stats)

    cp = sub.add_parser("cleanplate", help="بوابة Clean Plate (قرار ٢٩٢): ممنوع قفل حلقة من غير نسخة نضيفة")
    cp.add_argument("episode_dir")
    cp.add_argument("--json", action="store_true")
    cp.set_defaults(func=cmd_cleanplate)

    args = ap.parse_args()
    sys.exit(args.func(args))


if __name__ == "__main__":
    main()
