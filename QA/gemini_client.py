#!/usr/bin/env python3
"""عميل Gemini REST — Files API + Interactions API، بلا مكتبات خارجية.

المفتاح بيتقرأ من GEMINI_API_KEY أو من ملف --key-file. ممنوع طباعته.
"""
import json, os, time, urllib.request, urllib.error, mimetypes

BASE = "https://generativelanguage.googleapis.com"
UPLOAD = BASE + "/upload/v1beta/files"


class GeminiError(RuntimeError):
    pass


def _key(key_file=None):
    if key_file and os.path.exists(key_file):
        return open(key_file).read().strip()
    k = os.environ.get("GEMINI_API_KEY")
    if not k:
        raise GeminiError("مفيش مفتاح: حدّد GEMINI_API_KEY أو --key-file")
    return k.strip()


def _req(url, data=None, headers=None, method=None, timeout=300):
    h = {"x-goog-api-key": _key_cache}
    h.update(headers or {})
    r = urllib.request.Request(url, data=data, headers=h, method=method)
    try:
        with urllib.request.urlopen(r, timeout=timeout) as resp:
            return resp.status, dict(resp.headers), resp.read()
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "replace")
        return e.code, dict(e.headers), body.encode()


_key_cache = None


def init(key_file=None):
    global _key_cache
    _key_cache = _key(key_file)


def backoff(attempt, base=4, cap=90):
    time.sleep(min(cap, base * (2 ** attempt)))


# ---------------------------------------------------------------- Files API
def upload(path, mime="video/mp4", display=None):
    size = os.path.getsize(path)
    body = json.dumps({"file": {"display_name": display or os.path.basename(path)}}).encode()
    st, hdr, out = _req(UPLOAD, data=body, headers={
        "Content-Type": "application/json",
        "X-Goog-Upload-Protocol": "resumable",
        "X-Goog-Upload-Command": "start",
        "X-Goog-Upload-Header-Content-Length": str(size),
        "X-Goog-Upload-Header-Content-Type": mime,
    })
    if st != 200:
        raise GeminiError(f"بدء الرفع فشل ({st}): {out[:300]!r}")
    up_url = hdr.get("X-Goog-Upload-URL") or hdr.get("x-goog-upload-url")
    if not up_url:
        raise GeminiError("مفيش X-Goog-Upload-URL في الرد")

    with open(path, "rb") as f:
        data = f.read()
    st, hdr, out = _req(up_url, data=data, headers={
        "X-Goog-Upload-Command": "upload, finalize",
        "X-Goog-Upload-Offset": "0",
        "Content-Length": str(size),
    }, timeout=900)
    if st != 200:
        raise GeminiError(f"الرفع فشل ({st}): {out[:300]!r}")
    return json.loads(out)["file"]


def wait_active(name, tries=60, delay=3):
    url = f"{BASE}/v1beta/{name}"
    for _ in range(tries):
        st, _, out = _req(url, timeout=60)
        if st == 200:
            f = json.loads(out)
            state = (f.get("state") or "").upper()
            if state == "ACTIVE":
                return f
            if state == "FAILED":
                raise GeminiError(f"معالجة الملف فشلت: {f}")
        time.sleep(delay)
    raise GeminiError("الملف ما بقاش ACTIVE في الوقت المتوقع")


# ------------------------------------------------------------ Interactions
def interact(payload, attempts=6, timeout=600, log=print):
    url = f"{BASE}/v1beta/interactions"
    body = json.dumps(payload).encode()
    last = None
    for i in range(attempts):
        st, _, out = _req(url, data=body, headers={"Content-Type": "application/json"}, timeout=timeout)
        if st == 200:
            return json.loads(out)
        txt = out.decode("utf-8", "replace")
        last = f"{st}: {txt[:400]}"
        # 429 = حدود المعدل، 500/503 = مشكلة مؤقتة عند جوجل
        if st in (429, 500, 502, 503, 504):
            wait = min(90, 5 * (2 ** i))
            log(f"  [gemini] محاولة {i+1}/{attempts} رجعت {st} — هستنى {wait}ث")
            time.sleep(wait)
            continue
        raise GeminiError(last)
    raise GeminiError(f"فشل بعد {attempts} محاولات. آخر رد: {last}")


def start(payload, attempts=4, log=print):
    """يبدأ interaction في الخلفية ويرجّع الـid فورًا."""
    payload = dict(payload); payload["background"] = True
    url = f"{BASE}/v1beta/interactions"
    body = json.dumps(payload).encode()
    for i in range(attempts):
        st, _, out = _req(url, data=body, headers={"Content-Type": "application/json"}, timeout=90)
        if st == 200:
            d = json.loads(out)
            return d.get("id") or d.get("name"), d
        txt = out.decode("utf-8", "replace")
        if st in (429, 500, 502, 503, 504):
            wait = min(60, 5 * (2 ** i)); log(f"  [gemini] {st} — هستنى {wait}ث"); time.sleep(wait); continue
        raise GeminiError(f"{st}: {txt[:300]}")
    raise GeminiError("فشل بدء الـinteraction")


def poll(iid, timeout=900):
    """يستنى لحد ما الـinteraction يخلص ويرجّعه."""
    url = f"{BASE}/v1beta/interactions/{iid}"
    t0 = time.time()
    while time.time() - t0 < timeout:
        st, _, out = _req(url, timeout=60)
        if st != 200:
            time.sleep(3); continue
        d = json.loads(out)
        status = d.get("status") or ""
        if status == "completed":
            return d
        if status in ("failed", "cancelled"):
            raise GeminiError(f"الـinteraction فشل: {json.dumps(d.get('errors'), ensure_ascii=False)[:400]}")
        time.sleep(4)
    raise GeminiError("خلص الوقت والـinteraction لسه شغال")


def output_text(interaction):
    parts = []
    for step in interaction.get("steps", []):
        if step.get("type") == "model_output":
            for c in step.get("content", []):
                if c.get("type") == "text" and c.get("text"):
                    parts.append(c["text"])
    return "\n".join(parts).strip()


def delete(name):
    try:
        _req(f"{BASE}/v1beta/{name}", method="DELETE", timeout=60)
    except Exception:
        pass
