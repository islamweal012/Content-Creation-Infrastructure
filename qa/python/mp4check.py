"""فحص ملف التسليم: pix_fmt yuv420p · moov قبل mdat (+faststart) · الأبعاد · المدة."""
import json
import struct
import subprocess


def boxes(path, limit=6):
    """أول صناديق MP4 بالترتيب — عشان نعرف moov جاي قبل mdat ولا لأ."""
    out = []
    with open(path, "rb") as f:
        pos = 0
        f.seek(0, 2)
        size_total = f.tell()
        f.seek(0)
        while pos < size_total and len(out) < limit:
            f.seek(pos)
            head = f.read(8)
            if len(head) < 8:
                break
            sz, typ = struct.unpack(">I4s", head)
            typ = typ.decode("latin-1")
            if sz == 1:
                big = f.read(8)
                if len(big) < 8:
                    break
                sz = struct.unpack(">Q", big)[0]
            elif sz == 0:
                sz = size_total - pos
            out.append(typ)
            if sz < 8:
                break
            pos += sz
    return out


def probe(path):
    r = subprocess.run(["ffprobe", "-v", "error",
                        "-show_entries", "stream=codec_type,codec_name,pix_fmt,width,height,sample_rate,channels",
                        "-show_entries", "format=duration,size,bit_rate",
                        "-of", "json", path], capture_output=True, text=True)
    try:
        d = json.loads(r.stdout or "{}")
    except Exception:
        d = {}
    streams = d.get("streams") or []
    st = next((x for x in streams if x.get("codec_type") == "video"), {}) or {}
    au = next((x for x in streams if x.get("codec_type") == "audio"), {}) or {}
    fm = d.get("format") or {}
    return {"pix_fmt": st.get("pix_fmt"), "codec": st.get("codec_name"),
            "w": st.get("width"), "h": st.get("height"), "fps": st.get("r_frame_rate"),
            "acodec": au.get("codec_name"), "arate": au.get("sample_rate"),
            "duration": round(float(fm.get("duration", 0) or 0), 2),
            "size_mb": round(float(fm.get("size", 0) or 0) / 1048576, 1)}


def check(path):
    p = probe(path)
    bs = boxes(path)
    moov = bs.index("moov") if "moov" in bs else None
    mdat = bs.index("mdat") if "mdat" in bs else None
    faststart = (moov is not None and mdat is not None and moov < mdat)
    rows = []
    rows.append(("pix_fmt = yuv420p", "PASS" if p["pix_fmt"] == "yuv420p" else "FAIL",
                 f"المقاس: {p['pix_fmt']}"))
    rows.append(("moov قبل mdat (+faststart)", "PASS" if faststart else "FAIL",
                 f"ترتيب الصناديق: {' → '.join(bs[:4])}"))
    rows.append(("الأبعاد 1080×1920", "PASS" if (p["w"], p["h"]) == (1080, 1920) else "FAIL",
                 f"{p['w']}×{p['h']}"))
    rows.append(("كوديك الفيديو H.264", "PASS" if p["codec"] in ("h264", "avc1") else "FAIL",
                 f"المقاس: {p['codec']}"))
    rows.append(("كوديك الصوت AAC 48kHz",
                 "PASS" if (p["acodec"] == "aac" and str(p["arate"]) == "48000") else "FAIL",
                 f"المقاس: {p['acodec']} · {p['arate']}Hz"))
    return {"file": path.split("/")[-1], **p, "boxes": bs, "faststart": faststart, "rows": rows}


if __name__ == "__main__":
    import sys
    for f in sys.argv[1:]:
        r = check(f)
        print(f"{r['file'][:40]:42s} {r['pix_fmt']:9s} faststart={r['faststart']} {r['w']}×{r['h']} {r['duration']}ث", flush=True)
