#!/usr/bin/env bash
# قطع فترات السكوت أوتوماتيك باستخدام auto-editor.
# التثبيت: pip install auto-editor
# الاستخدام: bash Video_Automation/cut_silence.sh in.mp4 out.mp4 [threshold]
set -euo pipefail

IN="${1:?الاستخدام: cut_silence.sh in.mp4 out.mp4 [threshold]}"
OUT="${2:?لازم تحدد ملف الخروج}"
THRESHOLD="${3:--35dB}"

if ! command -v auto-editor >/dev/null 2>&1; then
  echo "auto-editor مش متثبت:\n    pip install auto-editor" >&2
  exit 1
fi

mkdir -p "$(dirname "$OUT")"

# threshold أعلى (زي -30dB) = قطع أكتر. أوطى (-45dB) = قطع أقل.
auto-editor "$IN" --edit "audio:threshold=${THRESHOLD}" -o "$OUT"

echo "تم: $OUT"
