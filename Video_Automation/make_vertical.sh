#!/usr/bin/env bash
# تحويل أي فيديو لمقاس 1080×1920 (تيك توك / ريلز / شورتس) بخلفية سوداء.
# الاستخدام: bash Video_Automation/make_vertical.sh in.mp4 out.mp4
set -euo pipefail

IN="${1:?الاستخدام: make_vertical.sh in.mp4 out.mp4}"
OUT="${2:?لازم تحدد ملف الخروج}"
FFMPEG="${FFMPEG_BIN:-ffmpeg}"

mkdir -p "$(dirname "$OUT")"

"$FFMPEG" -y -hide_banner -loglevel warning -i "$IN" \
  -vf "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1" \
  -c:v libx264 -crf 20 -preset medium -pix_fmt yuv420p \
  -c:a aac -b:a 192k -movflags +faststart "$OUT"

echo "تم: $OUT"
