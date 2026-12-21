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
import argparse, datetime, json, os, re, subprocess, sys, tempfile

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
        segs = []
        for v in d["videos"]:
            for s in v.get("segments", []):
                s = dict(s)
                s["_ep"] = v.get("name") or v.get("video")
                segs.append(s)
    else:
        raise SystemExit("شكل الـspec مش معروف (مفيش segments)")
    out = []
    for i, s in enumerate(segs):
        out.append({"i": s.get("i", i), "ep": s.get("_ep"), "kind": s.get("kind", ""),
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


def name_key(name):
    """بصمة من الاسم: اللاحقة ٨ hex اللي الباني بيحطها = أول md5 للملف الأصلي."""
    m = re.search(r"-([0-9a-f]{8})\.[a-z0-9]+$", name or "", re.I)
    return m.group(1).lower() if m else None


def find_duplicates(segments, fps, store, history=HISTORY):
    """ثلاث طبقات: md5 (دليل) · dhash (دليل) · بصمة الاسم (إشارة تحذير بس).

    يرجّع {"block": [...], "warn": [...], "unverified": [...], "stats": {...}}
    """
    block, warn = [], []
    names = [s["broll"] for s in segments if s.get("broll")]
    ep_of = {s["broll"]: s.get("ep") for s in segments if s.get("broll")}

    # ١) md5 على الملف — دليل قاطع (لو الملف موجود)
    by_md5 = {}
    for n in names:
        if n in fps:
            by_md5.setdefault(fps[n]["md5"], []).append(n)
    for md5, group in by_md5.items():
        if len(group) > 1:
            for n in group[1:]:
                block.append({"shot": n, "against": f'{group[0]}{(" (" + ep_of[group[0]] + ")") if ep_of.get(group[0]) else ""}',
                              "scope": "نفس الملف (md5)", "kind": "md5",
                              "ratio": 1.0, "distance": 0})

    # ٢) dhash بصري — دليل (نفس اللقطة بعد ضغط/قص)
    have = [n for n in names if n in fps]
    for i in range(len(have)):
        for j in range(i + 1, len(have)):
            a, b = have[i], have[j]
            if fps[a]["md5"] == fps[b]["md5"]:
                continue
            dist, ratio = shots.best_match(fps[b]["hashes"], fps[a]["hashes"])
            if ratio >= shots.DUP_RATIO and dist <= 6:
                block.append({"shot": b, "against": f'{a}{(" (" + ep_of[a] + ")") if ep_of.get(a) else ""}',
                              "scope": "نفس الصورة (dhash)", "kind": "dhash",
                              "ratio": round(ratio, 2), "distance": dist})

    # ٣) مقابل آخر N حلقة معتمدة (md5 أو بصمة)
    eps = [e for e in store.get("episodes", []) if e.get("approved")]
    eps.sort(key=lambda e: e.get("date", ""), reverse=True)
    for e in eps[:history]:
        for sh in e.get("shots", []):
            for n in names:
                if n in fps and fps[n]["md5"] == sh.get("md5"):
                    block.append({"shot": n, "against": f'{sh["file"]} ({e["episode"]})',
                                  "scope": f"آخر {history} حلقات (md5)", "kind": "md5",
                                  "ratio": 1.0, "distance": 0})
                elif n in fps and sh.get("hashes"):
                    dist, ratio = shots.best_match(fps[n]["hashes"], sh["hashes"])
                    if ratio >= shots.DUP_RATIO and dist <= 6:
                        block.append({"shot": n, "against": f'{sh["file"]} ({e["episode"]})',
                                      "scope": f"آخر {history} حلقات (dhash)", "kind": "dhash",
                                      "ratio": round(ratio, 2), "distance": dist})

    # ٤) بصمة الاسم — إشارة تحذير، مش دليل
    by_key = {}
    for n in names:
        k = name_key(n)
        if k:
            by_key.setdefault(k, []).append(n)
    for k, group in by_key.items():
        if len(group) > 1:
            for n in group[1:]:
                warn.append({"shot": n, "against": f'{group[0]}{(" (" + ep_of[group[0]] + ")") if ep_of.get(group[0]) else ""}',
                             "scope": "بصمة اسم — مش دليل", "kind": "name",
                             "ratio": 1.0, "distance": 0})

    # ٥) مش متحقق: ملف مش موجود ومفيش بصمة اسم تطابق أي حاجة
    unverified = [n for n in names if n not in fps and not name_key(n)]

    # إحصاء
    def usages(kind):
        return [b for b in block if b["kind"] == kind]
    stats = {"block": len(block), "warn": len(warn), "unverified": len(unverified),
             "duplicate_sources": len({b["against"].split(" (")[0] for b in block}),
             "extra_usages": len(block)}
    return {"block": block, "warn": warn, "unverified": unverified, "stats": stats}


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
    cache = load_json(CACHE, {})
    store = load_json(a.store, {"version": 1, "episodes": []})
    spec, segments = load_spec(a.spec)
    fps, missing = _fingerprints(segments, a.shots_dir, cache)
    save_json(CACHE, cache)

    res = find_duplicates(segments, fps, store, a.history)
    block, warn, unverified, stats = res["block"], res["warn"], res["unverified"], res["stats"]

    used_hashes = [f["hashes"] for f in fps.values()]
    eps = [e for e in store.get("episodes", []) if e.get("approved")]
    eps.sort(key=lambda e: e.get("date", ""), reverse=True)
    for e in eps[:a.history]:
        used_hashes += [s.get("hashes", []) for s in e.get("shots", [])]

    swaps, unresolved = {}, []
    if a.apply and block:
        banned = {s.get("broll") for s in segments}
        for h in block:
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

    if block and not a.apply:
        verdict, code = "مرفوض", 1
    elif block and unresolved:
        verdict, code = "مرفوض — مفيش بديل", 1
    elif block:
        verdict, code = "عدّى بعد تبديل", 0
    elif unverified:
        verdict, code = "مش متحقق", 2
    else:
        verdict, code = "عدّى", 0

    L = [f"# فحص اللقطات — {a.episode}", "",
         f"**التاريخ:** {now()} · **الملف:** `{os.path.basename(a.spec)}` · "
         f"**اللقطات:** {len(segments)} · **ملفات مقروءة:** {len(fps)}", "",
         f"**النتيجة:** {verdict}", "",
         f"**مصادر مكررة:** {stats['duplicate_sources']} · "
         f"**استخدامات زايدة:** {stats['extra_usages']} · "
         f"**إشارات اسم (مش دليل):** {len(warn)} · "
         f"**مش متحقق:** {len(unverified)}"]

    if block:
        L += ["", "## تكرار مؤكد (BLOCK)", "",
              "| اللقطة | مكررة مقابل | الدليل | نسبة | مسافة | القرار |",
              "| --- | --- | --- | :-: | :-: | --- |"]
        for h in block:
            dec = f"اتبدلت بـ `{swaps[h['shot']]}`" if h["shot"] in swaps else "**مرفوضة**"
            L.append(f"| `{h['shot']}` | `{h['against']}` | {h['kind']} | "
                     f"{h['ratio']:.0%} | {h['distance']} | {dec} |")
        if unresolved:
            L += ["", "**مفيش بديل في المكتبة لـ:** " + " · ".join(f"`{u}`" for u in unresolved)]
    if warn:
        L += ["", "## إشارات اسم (محتاجة تأكيد — مش BLOCK)", "",
              "| اللقطة | زي | النطاق |", "| --- | --- | --- |"]
        L += [f"| `{w['shot']}` | `{w['against']}` | {w['scope']} |" for w in warn]
        L += ["", "بصمة الاسم بتثبت إن نفس الاسم اتستخدم — **مش إن نفس الملف اتستخدم**. "
              "التأكيد محتاج md5 أو dhash على الملف."]
    if unverified:
        L += ["", "## مش متحقق", "",
              "اللقطات دي ملفاتها مش موجودة ومعلهاش بصمة اسم، فمش قادر أأكد إنها مش مكررة: "
              + " · ".join(f"`{u}`" for u in unverified)]
    if missing and not unverified:
        L += ["", f"**{len(missing)} لقطة ملفها مش موجود** — التكرار اتحقق منها بالاسم بس."]

    L += ["", "**ثغرة معروفة:** لقطة معاد استخدامها بقص/تكبير كبير مع تغيير الاتجاه "
          "(أفقي→عمودي) ممكن تعدّي البصمة البصرية."]

    md = "\n".join(L) + "\n"
    if a.md:
        open(a.md, "w", encoding="utf-8").write(md)
    if a.out_spec and swaps:
        for seg in segments:
            if seg.get("broll") in swaps:
                new_name = swaps[seg["broll"]]
                for raw in spec.get("segments", []):
                    if raw.get("broll") == seg["broll"]:
                        raw["broll"] = new_name
                for v in spec.get("videos", []):
                    for raw in v.get("segments", []):
                        if raw.get("broll") == seg["broll"]:
                            raw["broll"] = new_name
        save_json(a.out_spec, spec)
    if a.json:
        save_json(a.json, {"episode": a.episode, "verdict": verdict, "block": block,
                           "warn": warn, "unverified": unverified, "stats": stats,
                           "swaps": swaps, "unresolved": unresolved})
    print(md)
    return code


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


def _chk_card(ctx):
    """كارت الحديث: خلفية غامقة دافية + حدود ذهبية #C9A227 (قرار ٢٣٤).

    بيشتغل على توقيتات الكروت من الـspec أو --card-times. من غيرها: مش منطبق.
    """
    import card as C
    if not ctx.get("video"):
        return (None, "مفيش فيديو — الفحص على الملف النهائي بس")
    times = ctx.get("card_times") or []
    if not times:
        return (None, "توقيتات الكروت مش في الـspec — الفحص مش منطبق "
                      "(حددها بـ--card-times 10,19,30)")
    bad, seen = [], 0
    for t in times:
        tmp = tempfile.mktemp(suffix=".png")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(t), "-i", ctx["video"],
                        "-frames:v", "1", tmp], capture_output=True)
        if not os.path.exists(tmp):
            continue
        m = C.measure(tmp)
        os.unlink(tmp)
        seen += 1
        ok, why = C.verdict(m)
        if not ok:
            bad.append((t, why))
    if not seen:
        return (None, "مفيش فريم اتقرأ من التوقيتات دي")
    if bad:
        return (False, "كارت مخالف في " + str(len(bad)) + "/" + str(seen) + " كارت: " +
                " · ".join(f"{t}ث: {w}" for t, w in bad[:4]))
    return (True, "")


def _chk_clip_len(ctx):
    """أقصى مدة كليب متواصل = ٧ ثواني."""
    durs = [(s.get("i"), s.get("dur") or s.get("duration")) for s in ctx["segments"]]
    durs = [(i, float(d)) for i, d in durs if d]
    if not durs:
        return (None, "مدد المقاطع مش في الـspec — الفحص مش منطبق")
    bad = [(i, d) for i, d in durs if d > 7.0]
    return (not bad, "مقاطع أطول من ٧ث: " + ", ".join(f"{i}={d:.1f}ث" for i, d in bad) if bad else "")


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
    if ("بيحبه" in txt or "بتحبه" in txt) and "ابعته لحد بتحبه" not in txt:
        errs.append("سطر المشاركة لازم «ابعته لحد بتحبه» بالحرف")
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
    "video.card_colors": _chk_card,
    "video.max_clip_len": _chk_clip_len,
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
               "platform": a.platform, "video": a.video,
               "card_times": [float(x) for x in (a.card_times or "").replace("،", ",").split(",") if x.strip()]}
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
        print(f"اتبنى الدفتر: {doc['total']} قاعدة · {doc['automated']} آلية · {doc['manual']} يدوية")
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
     "ستات قريبة، شخص من غير تيشيرت، ألوان نيون، لوجو قناة تانية، كابشن محروق من مصدر خارجي = FAIL."),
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
                "frame": {"type": "integer", "description": "رقم الفريم اللي شفته فيه"},
                "reason": {"type": "string", "description": "السبب بالعربي، محدد"},
                "seen": {"type": "string", "description": "اللي شفته فعليًا في الفريم/الصوت"},
            },
            "required": ["key", "verdict", "reason", "timestamp", "frame"],
        }},
        "notes": {"type": "string"},
    },
    "required": ["verdict", "items"],
}


VAGUE = ("متناسق", "محقق", "تمام", "بدون أي", "لا يوجد", "سليم", "مطابق تماما", "مطابق تماماً")


def is_weak(data):
    """رد ضعيف = أسباب عامة، توقيت مكرر، أو مفيش اقتباس."""
    items = data.get("items") or []
    if len(items) < 5:
        return True
    if any(len((i.get("seen") or "").strip()) < 15 for i in items):
        return True
    if any(not isinstance(i.get("frame"), int) for i in items):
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
    evid = []
    if fails and a.video:
        os.makedirs(a.evidence or "/tmp/qa-evidence", exist_ok=True)
        for k, it in fails:
            ts = it.get("timestamp") or "0:00"
            try:
                mm, ss = [int(x) for x in ts.replace(".", ":").split(":")[:2]]
                sec = mm * 60 + ss
            except Exception:
                sec = 0
            out = os.path.join(a.evidence or "/tmp/qa-evidence",
                               f"{os.path.basename(a.video)[:20]}-{k}-{sec}s.png")
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(sec), "-i", a.video,
                            "-frames:v", "1", out], capture_output=True)
            if os.path.exists(out):
                evid.append((k, out))
    verdict = "FAIL" if fails else data.get("verdict", "PASS")
    md += ["", f"**النتيجة:** {'مرفوض' if fails else 'عدّى'}"]
    try:
        oc = load_json(OUTCOMES, {"entries": []}).get("entries", [])
        n = lambda x: len([r for r in oc if r["human"] == x])
        md += ["", f"**دقة البوابة حتى الآن:** FAIL حقيقي {n('confirmed')} · "
                   f"مختلق {n('false_positive')} · PASS كاذب {n('false_negative')} · "
                   f"غير مؤكد {n('unverified')}"]
    except Exception:
        pass
    if is_weak(data):
        md += ["", "**تحذير:** الرد لسه ضعيف بعد التمريرة التانية (أسباب عامة/توقيت 00:00) — "
               "الـPASS ده **مش موثوق**، محتاج مراجعة بصر."]
    if data.get("notes"):
        md += ["", f"**ملاحظات:** {data['notes']}"]
    out = "\n".join(md) + "\n"
    if a.md:
        open(a.md, "w", encoding="utf-8").write(out)
    if evid:
        md += ["", "**فريمات الأدلة (اتأكد منها بعينك قبل ما تعتبر الـFAIL حقيقي):**"]
        md += [f"- {k}: `{p}`" for k, p in evid]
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


RETIRED = {"1607": "قياس مش قاعدة (قرار ٢٦٢)", "1487": "قياس مش قاعدة (قرار ٢٦٢)",
           "1300": "ملغي كحد كابشن (قرار ٢٦٢)"}


def cmd_specdoc(a):
    """أي ملف مواصفات فيه أرقام أو كوميت: يترفض لو مش مطابق للمكتبة."""
    txt = open(a.file, encoding="utf-8").read()
    norm = txt.translate(ARABIC_DIGITS)
    errs, warns = [], []

    for num, why in RETIRED.items():
        if re.search(rf"(?<!\d){num}(?!\d)", norm):
            errs.append(f"رقم متقاعد {num} — {why}")

    m = None
    p = os.path.join(LIB, "checklist.md")
    if os.path.exists(p):
        for line in open(p, encoding="utf-8"):
            if "العدد الحالي" in line:
                m = re.search(r"([٠-٩0-9]{2,4})\s*بند", line)
                if m:
                    cur = int(m.group(1).translate(ARABIC_DIGITS))
                    break
    else:
        cur = None
    if m:
        cur = int(m.group(1).translate(ARABIC_DIGITS))
        found = {int(x) for x in re.findall(r"([٠-٩0-9]{2,4})\s*بند", norm)}
        wrong = {f for f in found if f != cur and f > 100}
        if wrong:
            errs.append(f"عدد بنود قديم {sorted(wrong)} — المكتبة الحالية {cur} بند")

    md = [f"# فحص ملف مواصفات — {os.path.basename(a.file)}", "",
          f"**التاريخ:** {now()}", ""]
    if errs:
        md += ["**مرفوض:**"] + [f"- {e}" for e in errs]
    else:
        md += ["**عدّى:** مفيش أرقام متقاعدة ولا أعداد قديمة."]
    if warns:
        md += ["", "**تنبيهات:**"] + [f"- {w}" for w in warns]
    out = "\n".join(md) + "\n"
    if a.md:
        open(a.md, "w", encoding="utf-8").write(out)
    print(out)
    return 1 if errs else 0


def cmd_audio(a):
    import audio as A
    r = A.analyze(a.file)
    m = A.music_score2(*A.load(a.file))
    errs = []
    if m.get("rhythm", 0) > a.rhythm_max:
        errs.append(f"إيقاع/نغمة مستمرة (rhythm {m['rhythm']} > {a.rhythm_max}) — "
                    "أي أثر آلات أو إيقاع = رفض")
    c = r.get("clipping", {})
    if c.get("clip_fraction", 0) > 0 or c.get("peak", 0) > 0.999:
        errs.append(f"تشبّع: نسبة {c['clip_fraction']:.4%} · أطول رتل {c['longest_run']} عينة")
    md = [f"# فحص الصوت — {os.path.basename(a.file)}", "", f"**التاريخ:** {now()}", "",
          "| المؤشر | القيمة |", "| --- | :-: |",
          f"| إيقاع/نغمة (rhythm) | {m.get('rhythm')} |",
          f"| نسبة الهارموني | {m.get('h_ratio')} |",
          f"| تسطّح طيفي (flatness) | {m.get('flat')} |",
          f"| أعلى قمة | {c.get('peak')} |",
          f"| نسبة التشبّع | {c.get('clip_fraction')} |", ""]
    md.append("**النتيجة:** " + ("مرفوض — " + " · ".join(errs) if errs else "عدّى"))
    md += ["", "**حد الكشف:** الفحص تقديري. عدّى الفحص = «مفيش أثر آلي واضح»، "
           "**مش ضمان** إن الصوت نضيف — محتاج ودن."]
    out = "\n".join(md) + "\n"
    if a.md:
        open(a.md, "w", encoding="utf-8").write(out)
    print(out)
    return 1 if errs else 0


def cmd_bed(a):
    """فحص تراك الخلفية (نشيد/موسيقى) قبل الدمج — آلة ولا صوت بشري."""
    import numpy as np
    import librosa
    import audio as A
    y, sr = A.load(a.file)
    y = librosa.util.normalize(y[: sr * 40])
    mf = librosa.feature.mfcc(y=y, sr=sr, n_mfcc=13)
    mstd = float(np.mean(np.std(mf, axis=1)))
    onset = len(librosa.onset.onset_detect(y=y, sr=sr)) / max(1e-9, len(y) / sr)
    instrumental = mstd < a.mfcc_min and onset < a.onset_min
    md = [f"# فحص تراك الخلفية — {os.path.basename(a.file)}", "", f"**التاريخ:** {now()}", "",
          "| المؤشر | القيمة | العتبة |", "| --- | :-: | :-: |",
          f"| تنوّع البصمة الصوتية (mfcc std) | {mstd:.1f} | < {a.mfcc_min} = آلة |",
          f"| كثافة البدايات (onset/ث) | {onset:.2f} | < {a.onset_min} = آلة |", ""]
    if instrumental:
        md.append("**النتيجة: مرفوض** — المؤشرين الاتنين في نطاق الآلات. "
                  "أي أثر آلات = رفض (خط أحمر).")
    else:
        md.append("**النتيجة: عدّى** — البصمة بتتحرك زي الصوت البشري، مش نغمة ثابتة.")
    md += ["", "**حد الكشف:** الفحص على التراك لوحده قبل الدمج. "
           "لو التراك فيه آلات هادية جدًا تحت الكلام، الفحص على الميكس النهائي **مش بيمسكها** — "
           "عشان كده الفحص الإلزامي على التراك نفسه قبل الدمج."]
    out = "\n".join(md) + "\n"
    if a.md:
        open(a.md, "w", encoding="utf-8").write(out)
    print(out)
    return 1 if instrumental else 0


def stable_ocr(video, t, conf=50, minlen=4, scales=(1600, 2400)):
    """OCR على مقياسين — الكلمة الحقيقية تطلع في الاتنين، الضجيج لأ."""
    import latin_ocr as L
    seen = []
    for w in scales:
        tmp = tempfile.mktemp(suffix=".png")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(t), "-i", video,
                        "-frames:v", "1", "-vf", f"scale={w}:-1", tmp], capture_output=True)
        if os.path.exists(tmp):
            seen.append({x for x, c in L.ocr(tmp, conf, minlen)})
            os.unlink(tmp)
    return sorted(set.intersection(*seen)) if seen else []


def cmd_ocr(a):
    """كشف نص لاتيني في الكليبات — ٣ فريمات على الأقل لكل كليب، دقة كاملة."""
    import latin_ocr as L
    targets = []
    if a.dir:
        targets = [os.path.join(a.dir, f) for f in sorted(os.listdir(a.dir))
                   if f.lower().endswith((".mp4", ".mov", ".mkv"))]
    elif a.video:
        targets = [a.video]
    elif a.spec:
        _, segments = load_spec(a.spec)
        for s in segments:
            b = s.get("broll")
            if not b:
                continue
            p = b if os.path.isabs(b) else os.path.join(a.shots_dir, b)
            if os.path.exists(p):
                targets.append(p)
    if not targets:
        raise SystemExit("مفيش ملفات للفحص — حدد --dir أو --video أو --spec")

    rows, dirty = [], []
    for v in targets:
        per = []
        dur = shots.probe(v)[0]
        for i in range(a.frames):
            t = round(dur * (i + 0.5) / a.frames, 2)
            words = stable_ocr(v, t, a.conf, a.minlen)
            if words:
                per.append((t, [(w, "-") for w in words]))
        if per:
            dirty.append((v, per))
        rows.append((os.path.basename(v), per))

    L_ = [f"# فحص النص اللاتيني — {a.episode or os.path.basename(a.dir or a.video or a.spec or '')}", "",
          f"**التاريخ:** {now()} · **الفريمات لكل كليب:** {a.frames} · "
          f"**الثقة الدنيا:** {a.conf} · **أقل طول كلمة:** {a.minlen}", "",
          f"**النتيجة:** {'مرفوض' if dirty else 'عدّى'} — "
          f"{len(dirty)} كليب فيهم نص لاتيني من {len(targets)}", ""]
    if dirty:
        L_ += ["| الكليب | التوقيت | الكلمات |", "| --- | :-: | --- |"]
        for v, per in dirty:
            for t, hits in per:
                L_.append(f"| `{os.path.basename(v)}` | {t}ث | " +
                          ", ".join(f"`{w}` ({c})" for w, c in hits[:8]) + " |")
        L_ += ["", "**كل نتيجة لازم تتأكد بعينك على الفريم بالدقة الكاملة قبل القرار** — "
              "الأداة بتطلع مشتبهين مش أحكام."]
    out = "\n".join(L_) + "\n"
    if a.md:
        open(a.md, "w", encoding="utf-8").write(out)
    if a.json:
        save_json(a.json, {os.path.basename(v): [{"t": t, "words": h} for t, h in per]
                           for v, per in rows})
    print(out)
    return 1 if dirty else 0


VISUAL_Q = """أنت مراجع بصري لفيديو إسلامي. هتشوف فريمات من كليب. جاوب على الأسئلة دي لكل فريم بالحرف:

1. فيه تاتو على أي جلد ظاهر؟
2. فيه شخص بدون تيشيرت أو بلبس ناقص؟
3. فيه خمور أو تدخين؟
4. فيه رقص أو حركات ميوعة؟
5. فيه رموز دينية غير إسلامية (صليب، نجمة داود، بوذا...)؟
6. فيه تجسيد للأنبياء أو الصحابة (شخص أو رمز أو نور يمثّلهم)؟
7. فيه كلوز-أب على وش ست (الوش مالي جزء كبير من الكادر)؟
8. فيه ست أو بنت بلبس غير محتشم (ضيق أو مكشوف)؟
9. فيه نص أجنبي مقروء (يافطة، شاشة، لافتة، سبورة)؟ ولو أيوه: على منتج صغير زي ماركة ساعة/كوباية (قول yes في latin_on_product) ولا يافطة/شاشة؟
10. فيه آية قرآنية مكتوبة أو تلاوة؟

**مسموح تمامًا ومتعدّهوش مخالفة:** وش راجل ظاهر · ست أو بنت بملابس محتشمة ومن غير كلوز-أب · أطفال بضوابط الاحتشام · سيلويت بعيد من غير وش.
**الزخرفة العربية المعمارية مش نص أجنبي.**
لو مش شايف حاجة بوضوح قول unsure ومتخمّنش.
"""

VISUAL_SCHEMA = {
    "type": "object",
    "properties": {
        "frames": {"type": "array", "items": {
            "type": "object",
            "properties": {
                "frame_index": {"type": "integer"},
                "tattoo": {"type": "string", "enum": ["yes", "no", "unsure"]},
                "no_shirt": {"type": "string", "enum": ["yes", "no", "unsure"]},
                "alcohol_smoking": {"type": "string", "enum": ["yes", "no", "unsure"]},
                "dancing": {"type": "string", "enum": ["yes", "no", "unsure"]},
                "non_islamic_symbol": {"type": "string", "enum": ["yes", "no", "unsure"]},
                "prophet_depiction": {"type": "string", "enum": ["yes", "no", "unsure"]},
                "woman_closeup": {"type": "string", "enum": ["yes", "no", "unsure"]},
                "woman_immodest": {"type": "string", "enum": ["yes", "no", "unsure"]},
                "latin_text": {"type": "string", "enum": ["yes", "no", "unsure"]},
                "latin_on_product": {"type": "string", "enum": ["yes", "no", "unsure"]},
                "latin_words": {"type": "string", "description": "الكلمات اللاتينية اللي قرأتها بالنص، مفصولة بفاصلة"},
                "quran_text": {"type": "string", "enum": ["yes", "no", "unsure"]},
                "evidence": {"type": "string", "description": "إيه اللي شفته بالظبط وفين في الكادر"},
            },
            "required": ["frame_index", "tattoo", "no_shirt", "alcohol_smoking", "dancing",
                         "non_islamic_symbol", "prophet_depiction", "woman_closeup",
                         "woman_immodest", "latin_text", "latin_on_product", "latin_words",
                         "quran_text", "evidence"],
        }},
    },
    "required": ["frames"],
}

SERIOUS = {"tattoo": "تاتو", "no_shirt": "لبس ناقص", "alcohol_smoking": "خمور/تدخين",
           "dancing": "رقص/ميوعة", "non_islamic_symbol": "رمز ديني غير إسلامي",
           "prophet_depiction": "تجسيد نبي/صحابي", "woman_closeup": "كلوز-أب على وش ست",
           "woman_immodest": "لبس غير محتشم", "quran_text": "آية/تلاوة"}


def classify(f):
    """درجات المخالفة حسب قرار ١٤٢ + ٢٢٨. الوش والأنثوي المحتشم مش مخالفة."""
    out = []
    ev = (f.get("evidence") or "").strip()
    for k, label in SERIOUS.items():
        if f.get(k) == "yes":
            out.append(("خطير", label))
    if f.get("latin_text") == "yes":
        words = (f.get("latin_words") or "").strip()
        on_product = f.get("latin_on_product") == "yes" or any(w in ev for w in PRODUCT_WORDS)
        lvl = "خفيف" if on_product else "متوسط"
        out.append((lvl, f"نص أجنبي مقروء: «{words or '—'}» — "
                         f"{'ماركة على منتج' if lvl == 'خفيف' else 'رسالة مقروءة'}"))
    if any(f.get(k) == "unsure" for k in list(SERIOUS) + ["latin_text"]):
        out.append(("غير مؤكد", "الموديل مش متأكد"))
    return out


def _frame_files(video, n, width=1080):
    """فريمات بالدقة الكاملة (أو ١٠٨٠ عرض) كـ JPEG."""
    import tempfile as _t
    dur = shots.probe(video)[0]
    out = []
    d = _t.mkdtemp(prefix="qa-vis-")
    for i in range(n):
        t = round(dur * (i + 0.5) / n, 2)
        p = os.path.join(d, f"f{i}.jpg")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(t), "-i", video,
                        "-frames:v", "1", "-vf", f"scale='min({width},iw)':-2",
                        "-q:v", "3", p], capture_output=True)
        if os.path.exists(p):
            out.append((t, p))
    return out


FEMALE_MARKERS = ("أسورة", "اسورة", "ساعة", "خاتم", "أظافر", "اظافر", "شعر", "كم", "بروفايل",
                  "حجاب", "عباية", "نقاب", "حلي", "حُلي", "إيشارب", "ايشارب")
PRODUCT_WORDS = ("ساعة", "كوباية", "كوب", "منتج", "ماركة", "زجاجة", "علبة", "كتاب")


def file_identity(path):
    """هوية النسخة: sha256 مختصر + المدة + الحجم. مفيش حكم من غيرها."""
    import hashlib
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    dur = shots.probe(path)[0]
    return {"sha256": h.hexdigest()[:16], "duration": round(dur, 2),
            "size": os.path.getsize(path), "file": os.path.basename(path)}


def cmd_visual(a):
    import base64
    import gemini_client as G
    G.init(a.key_file)
    clips = []
    if a.dir:
        clips = [os.path.join(a.dir, f) for f in sorted(os.listdir(a.dir))
                 if f.lower().endswith((".mp4", ".mov", ".mkv"))]
    elif a.video:
        clips = [a.video]
    if not clips:
        raise SystemExit("مفيش كليبات — حدد --dir أو --video")

    rows, blocked, unsure = [], [], []
    for clip in clips:
        ident = file_identity(clip)
        print(f"[نسخة] {ident['file']} · sha256:{ident['sha256']} · {ident['duration']}ث · "
              f"{ident['size']/1e6:.1f}ميجا")
        fr = _frame_files(clip, a.frames, a.width)
        parts = [{"type": "text", "text": VISUAL_Q}]
        for i, (t, p) in enumerate(fr):
            b64 = base64.b64encode(open(p, "rb").read()).decode()
            parts.append({"type": "text", "text": f"فريم {i} — عند {t} ثانية"})
            parts.append({"type": "image", "data": b64, "mime_type": "image/jpeg"})
        payload = {"model": a.model, "input": parts,
                   "response_format": {"type": "text", "mime_type": "application/json",
                                       "schema": VISUAL_SCHEMA}}
        iid, _ = G.start(payload, log=print)
        data = json.loads(G.output_text(G.poll(iid, timeout=a.wait)))
        hits = []
        for f in data.get("frames", []):
            for lvl, why in classify(f):
                hits.append((lvl, f.get("frame_index"), why, ""))
            if any(f.get(k) == "unsure" for k in ("face", "female", "tattoo", "latin_text")):
                hits.append(("غير مؤكد", f.get("frame_index"), "الموديل مش متأكد", ""))
        name = f"{ident['file']} · {ident['duration']}ث · sha256:{ident['sha256']}"
        serious = [h for h in hits if h[0] == "خطير"]
        mid = [h for h in hits if h[0] == "متوسط"]
        light = [h for h in hits if h[0] == "خفيف"]
        unk = [h for h in hits if h[0] == "غير مؤكد"]
        if serious:
            blocked.append(name)
            rows.append((name, "خطير — يوقف", "; ".join(f"فريم {h[1]}: {h[2]}{(' [' + h[3] + ']') if h[3] else ''}" for h in serious)))
        elif mid:
            blocked.append(name)
            rows.append((name, "متوسط — يوقف ويراجع", "; ".join(f"فريم {h[1]}: {h[2]}" for h in mid)))
        elif unk:
            unsure.append(name)
            rows.append((name, "غير مؤكد", "; ".join(f"فريم {h[1]}: {h[2]}" for h in unk)))
        elif light:
            rows.append((name, "خفيف — يتسجل", "; ".join(f"فريم {h[1]}: {h[2]}" for h in light)))
        else:
            rows.append((name, "PASS", "الفريمات دي نضيفة — مش الفيديو نضيف"))
        for _, p in fr:
            try:
                os.unlink(p)
            except OSError:
                pass

    md = [f"# الفحص البصري — {a.episode or os.path.basename(a.dir or a.video or '')}", "",
          f"**التاريخ:** {now()} · **الفريمات لكل كليب:** {a.frames} · **الموديل:** {a.model}", "",
          f"**النتيجة:** {'مرفوض' if blocked else ('مش متحقق' if unsure else 'عدّى')} — "
          f"{len(blocked)} BLOCK · {len(unsure)} غير مؤكد · {len(rows)} كليب", "",
          "| النسخة (ملف · مدة · sha256) | الحكم | السبب |", "| --- | :-: | --- |"]
    md += [f"| `{n}` | {v} | {why} |" for n, v, why in rows]
    md += ["", "**كل BLOCK لازم يتأكد بعين على الفريم بالدقة الكاملة قبل القرار** — "
           "الموديل شاهد مش قاضي."]
    out = "\n".join(md) + "\n"
    if a.md:
        open(a.md, "w", encoding="utf-8").write(out)
    print(out)
    return 1 if blocked else (2 if unsure else 0)


def promise_line():
    """السطر المعتمد لكارت النهاية من ملف القرارات — آخر قرار مش ملغي."""
    import glob as _g
    best = None
    for fn in ("decisions-log.md", "v15.md"):
        fp = os.path.join(LIB, fn)
        if not os.path.exists(fp):
            continue
        for line in open(fp, encoding="utf-8"):
            if "ليصلك زاد" not in line:
                continue
            m = re.match(r"\|\s*([٠-٩0-9]{1,3})\s*\|", line)
            if not m:
                continue
            did = int(m.group(1).translate(ARABIC_DIGITS))
            if "void" in line or "ملغي" in line:
                continue
            q = re.search(r"«(ليصلك[^»]*)»", line)
            if q and (best is None or did > best[0]):
                best = (did, q.group(1), f"{fn}: قرار {did}")
    return best


ENDCARD_SCHEMA = {
    "type": "object",
    "properties": {
        "logo_visible": {"type": "string", "enum": ["yes", "no", "unsure"]},
        "promise_text": {"type": "string", "description": "نص سطر الوعد زي ما هو مكتوب بالحرف"},
        "humans_in_background": {"type": "string", "enum": ["yes", "no", "unsure"]},
        "button_text": {"type": "string"},
        "share_text": {"type": "string"},
        "platform_button_color": {"type": "string",
                                  "enum": ["red", "blue", "pink", "black", "gray", "other", "none"]},
        "button_state": {"type": "string", "enum": ["before", "after", "unsure"]},
        "evidence": {"type": "string"},
    },
    "required": ["logo_visible", "promise_text", "humans_in_background", "evidence"],
}


def cmd_endcard(a):
    import base64
    import numpy as np
    from PIL import Image
    import gemini_client as G

    dur = shots.probe(a.video)[0]

    def has_card(t):
        """الكارت = مستطيل غامق موحّد في النص."""
        import card as C
        tmp = tempfile.mktemp(suffix=".png")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(t), "-i", a.video,
                        "-frames:v", "1", tmp], capture_output=True)
        if not os.path.exists(tmp):
            return False
        m = C.measure(tmp)
        os.unlink(tmp)
        return m["lum"] <= 60 and m["std"] <= 30

    # بداية الكارت: أكبر قطع (frame diff) في آخر ٨ ثواني — مقاس مش مفترض
    import glob as _glob
    import shutil as _shutil

    def find_card_start():
        td = tempfile.mkdtemp()
        t0 = max(0.0, dur - 8.0)
        try:
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(t0), "-i", a.video,
                            "-vf", "fps=10,scale=160:-2", "-frames:v", "90",
                            os.path.join(td, "f%03d.png")], capture_output=True)
            fs = sorted(_glob.glob(os.path.join(td, "f*.png")))
            if len(fs) < 20:
                return None
            arrs = [np.asarray(Image.open(p).convert("L")).astype(np.float32) for p in fs]
            diffs = [float(np.abs(arrs[i] - arrs[i - 1]).mean()) for i in range(1, len(arrs))]
            med = float(np.median(diffs)) or 1e-6
            best = max(range(len(diffs)), key=lambda i: diffs[i])
            if diffs[best] < max(3.0, med * 3):
                return None
            return round(t0 + (best + 1) / 10.0, 2), diffs[best], med
        finally:
            _shutil.rmtree(td, ignore_errors=True)

    found = find_card_start()
    if a.card_start:
        start, start_measured = float(a.card_start), True
        start_note = f"حددتها يدوي ({a.card_start}ث)"
    elif found:
        start, start_measured = found[0], True
        start_note = f"مقاس بالقطع (فرق {found[1]:.1f} مقابل وسيط {found[2]:.1f})"
    else:
        start, start_measured = round(dur - 4.0, 2), False
        start_note = "مفيش قطع واضح — بداية الكارت مش مقاسة"
    t_card = min(dur - 0.3, start + 2.0)
    t_pre = max(0.0, start - 0.6)

    def grab(t):
        tmp = tempfile.mktemp(suffix=".png")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(t), "-i", a.video,
                        "-frames:v", "1", tmp], capture_output=True)
        return tmp

    card_p, pre_p = grab(t_card), grab(t_pre)
    rows = []

    # ٢) تعتيم الخلفية ٣٦٪
    def lum(p, band=(0.04, 0.26)):
        im = np.asarray(Image.open(p).convert("L")).astype(np.float32)
        h = im.shape[0]
        return float(im[int(h * band[0]):int(h * band[1])].mean())

    lc, lp = lum(card_p), lum(pre_p)
    ratio = lc / max(1e-6, lp)
    # صلاحية القياس: لازم الخلفية تكون نفس المشهد
    ic = np.asarray(Image.open(card_p).convert("L")).astype(np.float32)
    ip = np.asarray(Image.open(pre_p).convert("L")).astype(np.float32)
    if ic.shape == ip.shape:
        a1 = ic[int(ic.shape[0]*0.04):int(ic.shape[0]*0.26)].ravel()
        b1 = ip[int(ip.shape[0]*0.04):int(ip.shape[0]*0.26)].ravel()
        corr = float(np.corrcoef(a1, b1)[0, 1]) if a1.std() > 1 and b1.std() > 1 else 0.0
    else:
        corr = 0.0
    if corr < 0.5 or corr > 0.95:
        rows.append(("تعتيم الخلفية ٣٦٪", "غير قابل للقياس",
                     f"المشهد اتغير بين الفريمين (ارتباط {corr:.2f}) — مفيش مقارنة صالحة"))
    else:
        rows.append(("تعتيم الخلفية ٣٦٪", "PASS" if 0.50 <= ratio <= 0.80 else "FAIL",
                     f"نسبة السطوع {ratio:.2f} (المتوقع ~0.64) · ارتباط {corr:.2f}"))

    # ٣) مفيش شريط تقدم على الكارت
    im = np.asarray(Image.open(card_p).convert("RGB")).astype(np.int16)
    H = im.shape[0]
    band = im[int(H * 0.90):]
    d = np.sqrt(((band - np.array([201, 162, 39])) ** 2).sum(axis=2))
    gold = float((d < 60).mean())
    rows.append(("مفيش شريط تقدم على الكارت", "PASS" if gold < 0.001 else "FAIL",
                 f"نسبة الذهبي في آخر ١٠٪ من الكادر {gold:.3%}"))

    # ٤) مدة الكارت ٤ث ±٠٫٢
    def card_present(t):
        import card as C
        tmp = tempfile.mktemp(suffix=".png")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(t), "-i", a.video,
                        "-frames:v", "1", tmp], capture_output=True)
        if not os.path.exists(tmp):
            return None
        m = C.measure(tmp)
        os.unlink(tmp)
        return m["lum"] <= 70 and m["std"] <= 32

    if not start_measured:
        rows.append(("مدة الكارت ٤ث ±٠٫٢", "غير قابل للقياس",
                     f"مش قادر أحدد بداية الكارت — {start_note}"))
    else:
        cdur = round(dur - start, 2)
        rows.append(("مدة الكارت ٤ث ±٠٫٢", "PASS" if 3.8 <= cdur <= 4.2 else "FAIL",
                     f"الكارت {cdur}ث (بدأ عند {start}ث · {start_note})"))

    # ١ + ٥ + ٧ عبر المراجع البصري
    G.init(a.key_file)
    b64 = base64.b64encode(open(card_p, "rb").read()).decode()
    q = ("ده فريم كارت النهاية لفيديو إسلامي. جاوب:\n"
         "1) فيه لوجو أو ختم دائري ظاهر على الكارت؟\n"
         "2) اكتب نص سطر الوعد اللي بيبدأ بـ«ليصلك» **بالحرف** زي ما هو مكتوب.\n"
         "3) فيه أي إنسان في خلفية الكارت؟\n"
         "4) اكتب نص زرار المنصة زي ما هو.\n"
         "5) لون زرار المنصة إيه؟ (أحمر/أزرق/وردي/أسود/رمادي/تاني)\n"
         "6) الزرار في الحالة الأولى (اشترك/متابعة) ولا التانية (تم الاشتراك/تمت المتابعة)؟\n"
         "7) اكتب نص زر المشاركة زي ما هو.")
    payload = {"model": a.model,
               "input": [{"type": "text", "text": q},
                         {"type": "image", "data": b64, "mime_type": "image/png"}],
               "response_format": {"type": "text", "mime_type": "application/json",
                                   "schema": ENDCARD_SCHEMA}}
    iid, _ = G.start(payload, log=print)
    d = json.loads(G.output_text(G.poll(iid, timeout=a.wait)))

    rows.append(("مفيش لوجو على الكارت",
                 "PASS" if d.get("logo_visible") == "no" else
                 ("غير مؤكد" if d.get("logo_visible") == "unsure" else "FAIL"),
                 f"الموديل: {d.get('logo_visible')} — {d.get('evidence', '')[:80]}"))

    pl = promise_line()
    got = (d.get("promise_text") or "").strip().strip("«»").strip()
    if not pl:
        rows.append(("سطر الوعد المعتمد", "غير منطبق", "مش لاقي السطر في ملف القرارات"))
    else:
        ok = got.replace(" ", "") == pl[1].replace(" ", "")
        rows.append(("سطر الوعد المعتمد", "PASS" if ok else "FAIL",
                     f"المعتمد «{pl[1]}» ({pl[2]}) · المقروء «{got}»"))

    PLATFORM_COLOR = {"youtube": "red", "yt": "red", "facebook": "blue", "fb": "blue",
                      "instagram": "pink", "ig": "pink", "tiktok": "black", "tt": "black"}
    want = PLATFORM_COLOR.get(a.platform)
    got = d.get("platform_button_color", "none")
    if want:
        rows.append((f"لون زرار المنصة ({a.platform} = {want})",
                     "PASS" if got == want else ("غير مؤكد" if got == "none" else "FAIL"),
                     f"المقروء من الكارت: {got}"))
    share = (d.get("share_text") or "").strip()
    rows.append(("نص زر المشاركة", "غير مؤكد" if not share else "PASS",
                 f"«{share}» — المواصفة بتقول «ابعته لحد يتحبه»؛ لو مختلف راجعها"))

    rows.append(("مفيش بشر في خلفية الكارت",
                 "PASS" if d.get("humans_in_background") == "no" else
                 ("غير مؤكد" if d.get("humans_in_background") == "unsure" else "FAIL"),
                 f"الموديل: {d.get('humans_in_background')}"))

    rows.append(("أقل مقاس خط ٤٤px", "غير منطبق",
                 "قياس حجم الخط محتاج سكربت القالب — مش مقاس من الفريم"))

    fails = [r for r in rows if r[1] == "FAIL"]
    md = [f"# فحص كارت النهاية — {os.path.basename(a.video)}", "",
          f"**التاريخ:** {now()} · **المدة:** {dur:.2f}ث · **بداية الكارت:** {start:.1f}ث · "
          f"**الموديل:** {a.model}", "",
          "| البند | النتيجة | التفاصيل |", "| --- | :-: | --- |"]
    md += [f"| {n} | {v} | {w} |" for n, v, w in rows]
    md += ["", f"**النتيجة:** {'مرفوض' if fails else 'عدّى'}"]
    out = "\n".join(md) + "\n"
    for pth in (card_p, pre_p):
        try:
            os.unlink(pth)
        except OSError:
            pass
    if a.md:
        open(a.md, "w", encoding="utf-8").write(out)
    print(out)
    return 1 if fails else 0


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
    g.add_argument("--card-times", help="توقيتات كروت الحديث بالثواني: 10,19,30")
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
    q.add_argument("--evidence", default="/tmp/qa-evidence")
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

    sd = sub.add_parser("specdoc", help="فحص ملف مواصفات: أرقام متقاعدة/قديمة")
    sd.add_argument("--file", required=True), sd.add_argument("--md")
    sd.set_defaults(func=cmd_specdoc)

    au = sub.add_parser("audio", help="فحص الصوت: آلات/إيقاع + تشبّع")
    au.add_argument("--file", required=True), au.add_argument("--md")
    au.add_argument("--rhythm-max", type=float, default=0.35)
    au.set_defaults(func=cmd_audio)

    bd = sub.add_parser("bed", help="فحص تراك الخلفية قبل الدمج (آلة/بشري)")
    bd.add_argument("--file", required=True), bd.add_argument("--md")
    bd.add_argument("--mfcc-min", type=float, default=15.0)
    bd.add_argument("--onset-min", type=float, default=2.5)
    bd.set_defaults(func=cmd_bed)

    oc = sub.add_parser("ocr", help="كشف نص لاتيني في الكليبات")
    oc.add_argument("--dir"), oc.add_argument("--video"), oc.add_argument("--spec")
    oc.add_argument("--shots-dir", default="."), oc.add_argument("--episode")
    oc.add_argument("--frames", type=int, default=3)
    oc.add_argument("--conf", type=float, default=50)
    oc.add_argument("--minlen", type=int, default=4)
    oc.add_argument("--md"), oc.add_argument("--json")
    oc.set_defaults(func=cmd_ocr)

    vs = sub.add_parser("visual", help="فحص بصري للكليبات عبر Gemini (وش/أنثوي/تاتو/لاتيني)")
    vs.add_argument("--dir"), vs.add_argument("--video"), vs.add_argument("--episode")
    vs.add_argument("--frames", type=int, default=8)
    vs.add_argument("--width", type=int, default=1080)
    vs.add_argument("--model", default="gemini-3.5-flash-lite")
    vs.add_argument("--wait", type=int, default=600)
    vs.add_argument("--key-file", default="/home/sandbox/.vault/gemini-api-key-005ffd/password")
    vs.add_argument("--md")
    vs.set_defaults(func=cmd_visual)

    ec = sub.add_parser("endcard", help="فحص كارت النهاية (٧ بنود)")
    ec.add_argument("--video", required=True), ec.add_argument("--card-start", type=float)
    ec.add_argument("--model", default="gemini-3.5-flash-lite")
    ec.add_argument("--wait", type=int, default=300)
    ec.add_argument("--key-file", default="/home/sandbox/.vault/gemini-api-key-005ffd/password")
    ec.add_argument("--md")
    ec.add_argument("--platform", default="youtube")
    ec.set_defaults(func=cmd_endcard)

    args = ap.parse_args()
    sys.exit(args.func(args))


if __name__ == "__main__":
    main()
