#!/usr/bin/env bash
# شيل خلفية صورة أو مجلد صور باستخدام rembg.
# الاستخدام: bash Visuals/remove_bg.sh in.png out.png
#            bash Visuals/remove_bg.sh in_folder/ out_folder/
set -euo pipefail

IN="${1:?الاستخدام: bash Visuals/remove_bg.sh in.png out.png}"
OUT="${2:?لازم تحدد مكان الخروج}"

if ! command -v rembg >/dev/null 2>&1; then
  echo "rembg مش متثبت:" >&2
  echo '    pip install "rembg[cpu,cli]"' >&2
  exit 1
fi

mkdir -p "$(dirname "$OUT")"

if [ -d "$IN" ]; then
  mkdir -p "$OUT"
  rembg p "$IN" "$OUT"
else
  rembg i "$IN" "$OUT"
fi

echo "تم: $OUT"
