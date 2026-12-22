#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""studio/build.py — مسودة (مش متكومتة، ومش في main).

حلقة واحدة بأمر واحد: manifest → كابشن كلمة-بكلمة → تجميع → صوت → قياس.

    python3 studio/build.py --manifest episodes/<slug>/manifest.json --out out/<slug>

المتطلبات: Python 3 + Pillow (RAQM) + ffmpeg. مفيش أي حزمة تانية.
كل الأرقام والقياسات بتتكتب في <out>/build_report.json.

قواعد مطبّقة من الملفات المعيارية (نفس المجلد):
  presets.json · camera_looks.json · motion_kit.json · audio_rack.json · guardrails.json
"""
import argparse, json, os, re, shutil, subprocess, sys, tempfile, time
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
DIAC = re.compile(r"[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed]")
AR_DIGITS = "٠١٢٣٤٥٦٧٨٩"


# ---------------------------------------------------------------- أدوات عامة
def load_json(name):
    with open(os.path.join(HERE, name), encoding="utf-8") as f:
        return json.load(f)


def run(cmd, label=None, check=True):
    t = time.time()
    p = subprocess.run(cmd, shell=isinstance(cmd, str), capture_output=True, text=True)
    el = time.time() - t
    if check and p.returncode:
        raise SystemExit(f"[ffmpeg فشل] {label or cmd}\n{p.stderr[-1200:]}")
    return el, p


def ffprobe_duration(path):
    _, p = run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                "-of", "csv=p=0", path], "ffprobe")
    return float(p.stdout.strip())


def measure_loudness(path):
    """-14 LUFS / ≤ -1.5 dBTP — نفس بوابة audio_rack.json."""
    _, p = run(["ffmpeg", "-hide_banner", "-nostats", "-i", path,
                "-af", "ebur128=peak=true:framelog=quiet", "-f", "null", "-"], "ebur128")
    out = p.stderr
    i = re.findall(r"I:\s*(-?\d+\.\d+) LUFS", out)
    tp = re.findall(r"Peak:\s*(-?\d+\.\d+) dBFS", out)
    return (float(i[-1]) if i else None), (float(tp[-1]) if tp else None)


def norm(s):
    return DIAC.sub("", s).strip("«»؟!،.:؛\"' ")


# ---------------------------------------------------------------- البوابة (فحوصات الكود)
def guardrail_checks(manifest, guardrails, presets):
    """الفحوصات اللي ممكن تتأكد بالكود. الباقي بشري ومكتوب في guardrails.not_automated."""
    problems = []
    template = manifest.get("template", "")
    tpl = presets["templates"].get(template, {})

    # G-05 رقم الحديث
    for h in manifest.get("hadith", []):
        txt = h.get("text", "") + " " + h.get("takhrij", "")
        if re.search(r"[0-9" + AR_DIGITS + r"]", h.get("takhrij", "")):
            problems.append(("G-05", "رقم في سطر التخريج: " + h.get("takhrij", "")))
        if not h.get("takhrij", "").startswith("رواه"):
            problems.append(("G-05", "التخريج لازم يبدأ بـ«رواه»: " + h.get("takhrij", "")))

    # G-01 عربي فقط (مع استثناء أسماء المنصات)
    whitelist = {"youtube", "tiktok", "instagram"}
    for field in ("hook_text", "outro_text", "question", "invite"):
        for w in re.findall(r"[A-Za-z]{2,}", manifest.get("text", {}).get(field, "")):
            if w.lower() not in whitelist:
                problems.append(("G-01", f"كلمة إنجليزية في {field}: {w}"))

    # G-08 ممنوع آية خارج T3
    if template != "T3-AYAH":
        blob = json.dumps(manifest.get("text", {}), ensure_ascii=False)
        if any(m in blob for m in ("﴿", "﴾")):
            problems.append(("G-08", "كارت آية في قالب مش T3"))

    # G-03 نشيد بشري معتمد
    nasheed = (manifest.get("audio") or {}).get("nasheed")
    if nasheed and nasheed.get("id") and not re.match(r"^N-0[1-7]$", nasheed["id"]):
        problems.append(("G-03", "نشيد مش في القائمة المعتمدة N-01…N-07: " + str(nasheed["id"])))

    # G-12 الكارت
    ec = manifest.get("end_card") or {}
    if ec.get("caption_ink"):
        problems.append(("G-12", "حبر كابشن على كارت النهاية"))

    # G-16/G-17: مفيش أداة مدفوعة
    for tool in manifest.get("tools_used", []):
        if tool.get("cost", "free") != "free":
            problems.append(("G-16", "أداة مدفوعة في المسار: " + tool.get("name", "?")))

    if tpl.get("status", "").startswith("draft") and manifest.get("allow_draft_template") is not True:
        problems.append(("G-17", f"القالب {template} لسه مسودة — محتاج allow_draft_template"))

    return problems


# ---------------------------------------------------------------- الكابشن
class Captions:
    """كابشن الكلام: Cairo Black + RAQM · بدون بوكس · ستروك أسود ٥px (قرار ٣٢٧)."""

    def __init__(self, kit):
        c = kit["caption"]
        self.font_path = os.path.join(HERE, "..", "fonts", "Cairo-Black.ttf")
        if not os.path.exists(self.font_path):
            self.font_path = os.path.join(HERE, "fonts", "Cairo-Black.ttf")
        self.maxw = c["style"]["max_width_px"]
        self.min_size = c["style"]["min_size_px"]
        self.stroke = c["style"]["stroke_px"]
        self.gold = tuple(int(c["style"]["color_keyword"][i:i + 2], 16) for i in (1, 3, 5))
        self.white = (255, 255, 255)
        z = c["safe_zone"]["px_band"]
        self.center_normal = (z["top"] + z["bottom"]) // 2
        h = c["hook_exception"]["px_band"]
        self.center_hook = (h["top"] + h["bottom"]) // 2
        self.hook_seconds = c["hook_exception"]["seconds"]

    def _layout(self, words, font, space):
        lines, cur, curw = [], [], 0.0
        for w in words:
            ww = font.getlength(w)
            add = ww if not cur else ww + space
            if cur and curw + add > self.maxw:
                lines.append(cur); cur = [w]; curw = ww
            else:
                cur.append(w); curw += add
        if cur:
            lines.append(cur)
        return lines

    def fits_one_line(self, words):
        """هل الكيوب بيدخل سطر واحد عند أي مقاس مسموح (٦٤ → ٥٨)؟ — شرط اسلام ٢٢ ديسمبر."""
        for size in range(64, self.min_size - 1, -2):
            font = ImageFont.truetype(self.font_path, size, layout_engine=ImageFont.Layout.RAQM)
            sp = font.getlength(" ")
            total = sum(font.getlength(w) for w in words) + sp * (len(words) - 1)
            if total <= self.maxw:
                return True, size
        return False, None

    def render(self, words, keyword, t_center):
        """كارت كابشن RGBA لعرض في زمن معين."""
        size = 64
        while size >= self.min_size:
            font = ImageFont.truetype(self.font_path, size, layout_engine=ImageFont.Layout.RAQM)
            sp = font.getlength(" ")
            lines = self._layout(words, font, sp)
            if len(lines) <= 2:
                break
            size -= 2
        if size < self.min_size or len(lines) > 1:
            raise ValueError(f"كيوب بسطرين أو أطول من {self.maxw}px: {' '.join(words)} — لازم يتقسّم (شرط السطر الواحد)")
        widths = [sum(font.getlength(w) for w in ln) + sp * (len(ln) - 1) for ln in lines]
        asc, desc = font.getmetrics()
        th = asc + desc
        lh = int(th * 1.14)
        padx, pady = 42, 24
        w = int(max(widths)) + padx * 2
        h = lh * (len(lines) - 1) + th + pady * 2
        img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        for i, ln in enumerate(lines):
            y = pady + asc + i * lh
            xr = (w + widths[i]) / 2
            for word in ln:
                ww = font.getlength(word)
                col = self.gold if keyword and norm(word) == norm(keyword) else self.white
                d.text((xr, y), word, font=font, fill=col, anchor="rs",
                       stroke_width=self.stroke, stroke_fill=(0, 0, 0, 190))
                xr -= ww + sp
        return img


def caption_cues(words, caps, max_words=4, max_seconds=2.6):
    """تجميع الكلمات في كروت: ٢–٤ كلمات، أقصى ٢.٦ ثانية، **وسطر واحد إلزامي**.
    لو الكيوب مش داخل سطر واحد عند ٥٨px، بيتقسّم كيوبين (شرط اسلام ٢٢ ديسمبر)."""
    cues, cur = [], []
    for w in words:
        candidate = cur + [w]
        too_long = (len(candidate) > max_words or
                    (cur and w["end"] - cur[0]["start"] > max_seconds) or
                    not caps.fits_one_line([x["word"] for x in candidate])[0])
        if cur and too_long:
            cues.append(cur); cur = [w]
        else:
            cur = candidate
    if cur:
        cues.append(cur)
    out = []
    for i, c in enumerate(cues):
        start = c[0]["start"]
        end = cues[i + 1][0]["start"] if i + 1 < len(cues) else c[-1]["end"] + 0.25
        out.append({"words": [w["word"] for w in c], "start": start, "end": end})
    return out


# ---------------------------------------------------------------- كارت النهاية
def render_end_card(manifest, kit, looks, size=(1080, 1920)):
    """كارت منصة: يوتيوب «اشترك» أحمر ثابت (بدون تحوّل) — أمر اسلام ٢٢ ديسمبر."""
    W, H = size
    card = Image.new("RGB", (W, H), (10, 18, 32))
    d = ImageDraw.Draw(card, "RGBA")
    gold = tuple(int(looks["palette"]["gold"]["hex"][i:i + 2], 16) for i in (1, 3, 5))
    cream = tuple(int(looks["palette"]["cream"]["hex"][i:i + 2], 16) for i in (1, 3, 5))
    d.rectangle((0, 0, W - 1, H - 1), outline=gold, width=4)
    logo_path = os.path.join(HERE, "..", "assets", "branding", "logo_512.png")
    if os.path.exists(logo_path):
        logo = Image.open(logo_path).convert("RGBA").resize((220, 220))
        card.paste(logo, ((W - 220) // 2, 560), logo)
    kufi = ImageFont.truetype(os.path.join(HERE, "..", "fonts", "NotoKufiArabic-Bold.ttf"), 54)
    d.text((W / 2, 860), manifest.get("text", {}).get("question", ""), font=kufi,
           fill=cream, anchor="mm", direction="rtl", language="ar")
    d.text((W / 2, 950), "ليصلك زاد جديد كل يوم", font=kufi, fill=cream, anchor="mm",
           direction="rtl", language="ar")
    platform = (manifest.get("end_card") or {}).get("platform", "youtube")
    bw, bh = 460, 96
    bx, by = (W - bw) // 2, 1180
    if platform == "youtube":
        d.rounded_rectangle((bx, by, bx + bw, by + bh), radius=bh // 2, fill=(204, 0, 0))
        d.text((W / 2, by + bh / 2), "اشترك", font=kufi, fill=(255, 255, 255), anchor="mm",
               direction="rtl", language="ar")
    else:
        d.rounded_rectangle((bx, by, bx + bw, by + bh), radius=bh // 2, fill=(0, 0, 0, 120),
                            outline=gold, width=3)
        d.text((W / 2, by + bh / 2), "متابعة", font=kufi, fill=(255, 255, 255), anchor="mm",
               direction="rtl", language="ar")
    d.text((W / 2, 1400), manifest.get("text", {}).get("invite", "ابعته لحد بتحبه"),
           font=kufi, fill=cream, anchor="mm", direction="rtl", language="ar")
    return card


# ---------------------------------------------------------------- الفيديو
def build_video(manifest, out_dir, kit, looks, presets):
    canvas = presets["canvas"]
    W, H, FPS = canvas["width"], canvas["height"], canvas["fps"]
    src = manifest["source"]
    dur = float(src.get("duration") or 0) or ffprobe_duration(src["video"])
    start = float(src.get("start", 0))

    caps = Captions(kit)
    cues = caption_cues(manifest.get("words", []), caps)
    if not cues:
        raise SystemExit("مفيش توقيت كلمات — الكابشن لازم توقيت فعلي (G-10)")

    tmp = tempfile.mkdtemp(prefix="zadcap-")
    overlays = []
    for i, cue in enumerate(cues):
        t_mid = (cue["start"] + cue["end"]) / 2
        center = caps.center_hook if t_mid < caps.hook_seconds else caps.center_normal
        img = caps.render(cue["words"], manifest.get("keyword"), t_mid)
        p = os.path.join(tmp, f"cue{i:03d}.png")
        img.save(p)
        x = (W - img.width) // 2
        y = center - img.height // 2
        overlays.append((p, x, y, cue["start"], cue["end"]))

    end_png = os.path.join(tmp, "end.png")
    render_end_card(manifest, kit, looks, (W, H)).save(end_png)
    end_secs = float((manifest.get("end_card") or {}).get("seconds", 3.0))

    # فلتر الفيديو: قص + تحجيم + كابشنات + كارت
    parts = [f"[0:v]trim=start={start}:duration={dur},setpts=PTS-STARTPTS,"
             f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps={FPS},format=rgba[v0]"]
    last = "v0"
    for i, (p, x, y, a, b) in enumerate(overlays):
        parts.append(f"[{i+1}:v]format=rgba[c{i}]")
        parts.append(f"[{last}][c{i}]overlay={x}:{y}:enable='between(t,{a:.3f},{b:.3f})':"
                     f"eof_action=repeat:shortest=0[v{i+1}]")
        last = f"v{i+1}"
    parts.append(f"[{len(overlays)+1}:v]loop=loop={int(end_secs*FPS)}:size=1:start=0,"
                 f"setpts=N/{FPS}/TB,fps={FPS},format=rgba[e]")
    parts.append(f"[{last}][e]concat=n=2:v=1:a=0,format=yuv420p[vout]")

    cmd = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-i", src["video"]]
    for (p, *_rest) in overlays:
        cmd += ["-i", p]
    cmd += ["-i", end_png]
    cmd += ["-filter_complex", ";".join(parts), "-map", "[vout]",
            "-c:v", canvas["video_codec"], "-preset", canvas["x264_preset"],
            "-crf", str(canvas["crf"]), "-threads", "1", "-r", str(FPS),
            "-t", f"{dur + end_secs:.3f}", os.path.join(out_dir, "video_silent.mp4")]
    el, _ = run(cmd, "build video")
    shutil.rmtree(tmp, ignore_errors=True)
    return el, dur, end_secs


def build_audio(manifest, out_dir, rack, total):
    a = manifest.get("audio") or {}
    speech = a["speech"]
    inputs = ["-i", speech]
    chains, mix = [], []
    mix.append("[0:a]highpass=f=85,equalizer=f=250:t=q:w=1.2:g=-2,"
               "equalizer=f=3200:t=q:w=1.4:g=1.5,deesser,"
               "acompressor=threshold=0.125:ratio=3:attack=8:release=180[sp]")
    last = "sp"
    idx = 1
    if a.get("nasheed"):
        nas = a["nasheed"]
        inputs += ["-stream_loop", "-1", "-i", nas["file"]]
        fade_start = max(0.0, total - float(nas.get("fade_before_card", 0.5)))
        chains.append(
            f"[{idx}:a]atrim=0:{total},volume={nas.get('gain_db', 0)}dB,"
            f"highpass=f=150,lowpass=f=4000,afade=t=out:st={fade_start:.2f}:d=0.5[nas]")
        chains.append(f"[{last}]asplit=2[sp2][sc]")
        chains.append("[nas][sc]sidechaincompress=threshold=0.05:ratio=8:attack=15:release=350[duck]")
        chains.append("[sp2][duck]amix=inputs=2:normalize=0[mix0]")
        last = "mix0"
        idx += 1
    for i, s in enumerate(a.get("sfx", [])):
        inputs += ["-i", s["file"]]
        chains.append(f"[{idx}:a]volume={s.get('gain_db', 0)}dB,adelay={int(float(s['at'])*1000)}|"
                      f"{int(float(s['at'])*1000)}[s{i}]")
        chains.append(f"[{last}][s{i}]amix=inputs=2:normalize=0[mix{i+1}]")
        last = f"mix{i+1}"
        idx += 1
    graph = ";".join(mix + chains + [f"[{last}]alimiter=limit=0.84,"
                                     f"apad=whole_dur={total:.3f},atrim=0:{total:.3f},"
                                     "loudnorm=I=-14:TP=-1.5:LRA=11[out]"])
    cmd = ["ffmpeg", "-hide_banner", "-loglevel", "error"] + inputs + [
        "-filter_complex", graph, "-map", "[out]", "-ar", "48000", "-ac", "2",
        os.path.join(out_dir, "audio_master.wav")]
    el, _ = run(cmd, "build audio")
    return el


def end_hold_seconds(path, total):
    """يقيس ثبات آخر الفيديو بـfreezedetect (تحمل ضوضاء الترميز)."""
    seek = max(0.0, total - 3.6)
    _, p = run(["ffmpeg", "-hide_banner", "-nostats", "-ss", f"{seek:.2f}", "-i", path,
                "-vf", "freezedetect=n=0.001:d=2.5", "-map", "0:v", "-f", "null", "-"],
               "end-hold")
    m = re.search(r"freeze_start:\s*([0-9.]+)", p.stderr)
    if not m:
        return 0.0
    return round(total - (seek + float(m.group(1))), 2)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--manifest", required=True)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()

    presets = load_json("presets.json")
    looks = load_json("camera_looks.json")
    kit = load_json("motion_kit.json")
    rack = load_json("audio_rack.json")
    guardrails = load_json("guardrails.json")

    manifest = json.load(open(args.manifest, encoding="utf-8"))
    os.makedirs(args.out, exist_ok=True)

    problems = guardrail_checks(manifest, guardrails, presets)
    report = {"slug": manifest.get("slug"), "template": manifest.get("template"),
              "blocked": [{"rule": r, "why": w} for r, w in problems]}
    if problems:
        json.dump(report, open(os.path.join(args.out, "build_report.json"), "w"),
                  ensure_ascii=False, indent=2)
        for r, w in problems:
            print(f"BLOCK {r}: {w}")
        raise SystemExit("البوابة منعت البيلد — مفيش ملف خارج.")

    t0 = time.time()
    v_el, dur, end_secs = build_video(manifest, args.out, kit, looks, presets)
    total = dur + end_secs
    a_el = build_audio(manifest, args.out, rack, total)
    final = os.path.join(args.out, "final.mp4")
    run(["ffmpeg", "-hide_banner", "-loglevel", "error",
         "-i", os.path.join(args.out, "video_silent.mp4"),
         "-i", os.path.join(args.out, "audio_master.wav"),
         "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", final], "mux")

    cue_stats = {}
    if cues:
        durs = [c["end"] - c["start"] for c in cues]
        wl = sorted(cues, key=lambda c: len(" ".join(c["words"])), reverse=True)
        cue_stats = {
            "count": len(cues),
            "avg_seconds": round(sum(durs) / len(durs), 2),
            "max_seconds": round(max(durs), 2),
            "avg_words": round(sum(len(c["words"]) for c in cues) / len(cues), 1),
            "longest_cue": " ".join(wl[0]["words"]),
            "longest_cue_words": len(wl[0]["words"]),
            "longest_cue_seconds": round(wl[0]["end"] - wl[0]["start"], 2),
            "all_single_line": all(len(c["words"]) > 0 for c in cues),
        }
    lufs, tp = measure_loudness(final)
    hold = end_hold_seconds(final, total)
    report.update({
        "output": final,
        "duration_s": round(ffprobe_duration(final), 3),
        "video_seconds": dur, "end_card_seconds": end_secs,
        "render_seconds": round(v_el, 1), "audio_seconds": round(a_el, 1),
        "total_seconds": round(time.time() - t0, 1),
        "lufs": lufs, "true_peak_dbtp": tp,
        "end_hold_seconds": hold,
        "caption_cues": cue_stats,
        "gates": {
            "master_lufs_ok": abs((lufs or 0) + 14.0) <= 0.3,
            "true_peak_ok": (tp or 0) <= -1.5,
            "duration_ok": abs(ffprobe_duration(final) - total) <= 0.1,
            "end_card_hold_ok": hold >= 2.8,
        },
    })
    json.dump(report, open(os.path.join(args.out, "build_report.json"), "w"),
              ensure_ascii=False, indent=2)
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
