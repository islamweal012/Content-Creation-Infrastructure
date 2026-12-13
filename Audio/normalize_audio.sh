#!/usr/bin/env bash
# تسوية مستوى الصوت لمستوى النشر (-16 LUFS) باستخدام FFmpeg.
# الاستخدام: bash Audio/normalize_audio.sh in.mp3 out.mp3
set -euo pipefail

IN="${1:?الاستخدام: bash Audio/normalize_audio.sh in.mp3 out.mp3}"
OUT="${2:?لازم تحدد ملف الخروج}"
FFMPEG="${FFMPEG_BIN:-ffmpeg}"

if ! command -v "$FFMPEG" >/dev/null 2>&1; then
  echo "ffmpeg مش موجود. ثبّته الأول (شوف docs/01-install.md)." >&2
  exit 1
fi

mkdir -p "$(dirname "$OUT")"

# loudnorm بيوحّد الصوت على مستوى -16 LUFS (المستوى اللي المنصات بتعرضه)
# 48kHz + AAC 192k جودة كافية للكلام
"$FFMPEG" -y -hide_banner -loglevel warning -i "$IN" \
  -af "loudnorm=I=-16:TP=-1.5:LRA=11" \
  -ar 48000 -c:a aac -b:a 192k "$OUT"

echo "تم: $OUT"
