#!/usr/bin/env bash
# حرق ترجمة على الفيديو باستخدام FFmpeg + libass (بيفهم العربي صح).
# الاستخدام: bash Video_Automation/burn_subs.sh in.mp4 captions.srt out.mp4 [fonts_dir]
set -euo pipefail

IN="${1:?الاستخدام: burn_subs.sh in.mp4 captions.srt out.mp4 [fonts_dir]}"
SUB="${2:?لازم تحدد ملف الترجمة .srt أو .ass}"
OUT="${3:?لازم تحدد ملف الخروج}"
FONTS="${4:-Video_Automation/fonts}"
FFMPEG="${FFMPEG_BIN:-ffmpeg}"

for f in "$IN" "$SUB"; do
  [ -f "$f" ] || { echo "مفيش ملف: $f" >&2; exit 1; }
done

if ! command -v "$FFMPEG" >/dev/null 2>&1; then
  echo "ffmpeg مش موجود. ثبّته الأول (شوف docs/01-install.md)." >&2
  exit 1
fi

mkdir -p "$(dirname "$OUT")"

# مسارات مطلقة، لأننا هنغيّر مجلد الشغل
IN_ABS="$(cd "$(dirname "$IN")" && pwd)/$(basename "$IN")"
OUT_ABS="$(cd "$(dirname "$OUT")" && pwd)/$(basename "$OUT")"
FONTS_ABS=""
if [ -d "$FONTS" ]; then
  FONTS_ABS="$(cd "$FONTS" && pwd)"
fi

# FFmpeg بيقرا فلتر subtitles كتعبير، فالمسافات والنقطتين في المسار بتكسر الأمر.
# بننسخ الترجمة لمجلد مؤقت باسم بسيط ونشتغل من جواه.
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

EXT="${SUB##*.}"
cp "$SUB" "$WORK/subs.$EXT"

FILTER="subtitles=subs.$EXT"
if [ -n "$FONTS_ABS" ]; then
  FILTER="${FILTER}:fontsdir='${FONTS_ABS}'"
fi

( cd "$WORK" && "$FFMPEG" -y -hide_banner -loglevel warning \
    -i "$IN_ABS" \
    -vf "$FILTER" \
    -c:v libx264 -crf 20 -preset medium -pix_fmt yuv420p \
    -c:a copy -movflags +faststart \
    "$OUT_ABS" )

echo "تم: $OUT"
