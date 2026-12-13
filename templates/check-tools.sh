#!/usr/bin/env bash
# يتأكد إن أدوات المستودع متثبتة. الاستخدام: bash templates/check-tools.sh
set -uo pipefail

ok=0
miss=0

check() {
  local name="$1" cmd="$2" hint="$3"
  if command -v "$cmd" >/dev/null 2>&1; then
    printf "  ✓  %-18s %s\n" "$name" "$($cmd --version 2>&1 | head -1)"
    ok=$((ok + 1))
  else
    printf "  ✗  %-18s ناقص — %s\n" "$name" "$hint"
    miss=$((miss + 1))
  fi
}

check_py() {
  local name="$1" mod="$2" hint="$3"
  if python3 -c "import $mod" >/dev/null 2>&1; then
    printf "  ✓  %-18s شغال\n" "$name"
    ok=$((ok + 1))
  else
    printf "  ✗  %-18s ناقص — %s\n" "$name" "$hint"
    miss=$((miss + 1))
  fi
}

echo ""
echo "أدوات النظام:"
check "FFmpeg"    ffmpeg    "winget install Gyan.FFmpeg | brew install ffmpeg | sudo apt install ffmpeg"
check "Python"    python3   "https://www.python.org/downloads/"
check "auto-editor" auto-editor "pip install auto-editor"
check "rembg"     rembg     'pip install "rembg[cpu,cli]"'

echo ""
echo "مكتبات بايثون:"
check_py "edge-tts"        edge_tts       "pip install edge-tts"
check_py "faster-whisper"  faster_whisper "pip install faster-whisper"
check_py "moviepy"         moviepy        "pip install 'moviepy>=2.0'"
check_py "Pillow"          PIL            "pip install pillow"
check_py "arabic-reshaper" arabic_reshaper "pip install arabic-reshaper python-bidi"

echo ""
echo "اختياري (أوفلاين):"
command -v ollama >/dev/null 2>&1 && echo "  ✓  Ollama" || echo "  -  Ollama مش متثبت (اختياري)"
command -v piper  >/dev/null 2>&1 && echo "  ✓  Piper"  || echo "  -  Piper مش متثبت (اختياري)"

echo ""
echo "النتيجة: $ok شغال · $miss ناقص"
[ "$miss" -eq 0 ] && echo "كل حاجة جاهزة." || echo "ثبّت الناقص (شوف docs/01-install.md)."
exit 0
