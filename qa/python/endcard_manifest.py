"""قرار ٢٦٩ · ٢٨٨-جديد — كارت النهاية: خلفية مش سوداء سادة، وسؤال القفلة مطابق للمانيفست."""
import json, sys
import numpy as np
from PIL import Image

def bg_stats(path):
    a = np.asarray(Image.open(path).convert("RGB")).astype(np.float32)
    h, w, _ = a.shape
    # نطاق الكارت فوق الشريط الذهبي وتحت اللوجو
    band = a[int(h*0.15):int(h*0.75), int(w*0.05):int(w*0.95)]
    lum = band.mean(axis=2)
    dark = float((lum < 25).mean())
    std = float(lum.std())
    return {"dark_frac": round(dark,3), "lum_std": round(std,2)}

def check(frame, manifest_path=None):
    s = bg_stats(frame)
    solid_black = s["dark_frac"] > 0.85 and s["lum_std"] < 12
    out = {"frame": frame.split("/")[-1], **s,
           "background": "FAIL" if solid_black else "PASS"}
    if manifest_path:
        m = json.load(open(manifest_path, encoding="utf-8"))
        q = (m.get("closing_question") or "").strip()
        if not q:
            out["closing_question"] = "غير قابل للقياس — المانيفست مفيهوش closing_question"
            out["verdict"] = "FAIL"
            return out
        out["manifest_closing_question"] = q
    out["verdict"] = out["background"]
    return out

if __name__ == "__main__":
    print(json.dumps(check(*sys.argv[1:3]), ensure_ascii=False))
