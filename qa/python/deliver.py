"""تقرير التسليم: pix_fmt · faststart · الأبعاد · المدة · إفصاح محتوى AI."""
import mp4check

def ai_disclosure(manifest_path=None):
    """الإفصاح بيتقرا من manifest الحلقة — مش مستنتج من وجود الراوي."""
    import json, os
    if not manifest_path or not os.path.exists(manifest_path):
        return {"required": "معلّق",
                "why": "مفيش manifest للحلقة — الحقل مش موجود (و«مش مقاس» = FAIL للبوابة)"}
    try:
        m = json.load(open(manifest_path, encoding="utf-8"))
    except Exception as e:
        return {"required": "معلّق", "why": f"الـmanifest مش مقروء: {e}"}
    v = m.get("ai_disclosure")
    why = m.get("ai_disclosure_reason") or ""
    if v is None:
        return {"required": "معلّق", "why": "الحقل ai_disclosure مش موجود في الـmanifest"}
    return {"required": "true" if v else "false",
            "why": why or ("مشاهد AI مولّدة (Vids/Veo/Flow)" if v else "مفيش مشاهد مولّدة")}


def report(path, platform="youtube", manifest_path=None):
    c = mp4check.check(path)
    rows = list(c["rows"])
    ai = ai_disclosure(manifest_path)
    ok = all(r[1] == "PASS" for r in rows)
    return {"file": c["file"], "duration": c["duration"], "rows": rows,
            "ai_disclosure": ai, "verdict": "PASS" if ok else "FAIL"}


if __name__ == "__main__":
    import json, sys
    for f in sys.argv[1:]:
        print(json.dumps(report(f), ensure_ascii=False, indent=1), flush=True)
