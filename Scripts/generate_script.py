#!/usr/bin/env python3
"""يكتب سكريبت قصير باستخدام Ollama المحلي، أو يحفظ سكريبت تكتبه انت.

أمثلة:
    python Scripts/generate_script.py --idea "فضل الصبر" --out out/script.md
    python Scripts/generate_script.py --idea "فضل الصبر" --model qwen2.5:7b --seconds 45
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

PROMPT_FILE = Path(__file__).parent / "prompts" / "script-template.md"


def build_prompt(idea: str, seconds: int) -> str:
    template = PROMPT_FILE.read_text(encoding="utf-8")
    block = template.split("```")[1] if "```" in template else template
    block = block.replace("```", "")
    return block.replace("{idea}", idea).replace("{seconds}", str(seconds))


def ask_ollama(prompt: str, model: str, host: str, timeout: int = 300) -> str:
    url = host.rstrip("/") + "/api/generate"
    payload = json.dumps(
        {"model": model, "prompt": prompt, "stream": False, "options": {"temperature": 0.7}}
    ).encode("utf-8")
    req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8")).get("response", "").strip()


def main() -> int:
    ap = argparse.ArgumentParser(description="توليد سكريبت قصير")
    ap.add_argument("--idea", required=True, help="فكرة الفيديو")
    ap.add_argument("--out", default="out/script.md", help="ملف الحفظ")
    ap.add_argument("--model", default=os.environ.get("OLLAMA_MODEL", "llama3.1"))
    ap.add_argument("--host", default=os.environ.get("OLLAMA_HOST", "http://localhost:11434"))
    ap.add_argument("--seconds", type=int, default=60)
    ap.add_argument("--manual", action="store_true", help="اكتب السكريبت بنفسك بدل الموديل")
    args = ap.parse_args()

    prompt = build_prompt(args.idea, args.seconds)
    text = ""

    if not args.manual:
        try:
            print(f"بسأل الموديل {args.model} ...", file=sys.stderr)
            text = ask_ollama(prompt, args.model, args.host)
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            print(f"مش قادر أوصل لـ Ollama ({exc}).", file=sys.stderr)
            print("اتأكد إن Ollama شغال، أو اكتب السكريبت بنفسك.", file=sys.stderr)

    if not text:
        print("الصق السكريبت هنا، وبعدين Ctrl+D (أو Ctrl+Z في ويندوز) وبعدها Enter:")
        text = sys.stdin.read()

    text = text.strip()
    if not text:
        print("مفيش نص. مفيش حاجة اتحفظت.", file=sys.stderr)
        return 1

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(text + "\n", encoding="utf-8")

    words = len(text.split())
    print(f"اتحفظ: {out}")
    print(f"عدد الكلمات: {words} — تقديرياً {round(words / 2.6)} ثانية كلام.")
    print("راجع الآيات والأحاديث والمصادر قبل ما تكمّل.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
