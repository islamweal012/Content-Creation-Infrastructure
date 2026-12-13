#!/usr/bin/env bash
# تكبير صورة 4 أضعاف وتحسينها باستخدام Real-ESRGAN (نسخة ncnn-vulkan الجاهزة).
# نزّلها من: https://github.com/xinntao/Real-ESRGAN/releases
# الاستخدام: bash Visuals/upscale.sh in.png out.png
set -euo pipefail

IN="${1:?الاستخدام: bash Visuals/upscale.sh in.png out.png}"
OUT="${2:?لازم تحدد مكان الخروج}"

# المسار للبرنامج: عدّله لو فكّيته في مكان تاني
BIN="${REALESRGAN_BIN:-./realesrgan-ncnn-vulkan}"
MODEL="${REALESRGAN_MODEL:-realesrgan-x4plus}"

if [ ! -x "$BIN" ] && ! command -v "$BIN" >/dev/null 2>&1; then
  echo "مش لاقي realesrgan-ncnn-vulkan في: $BIN" >&2
  echo "نزّله من https://github.com/xinntao/Real-ESRGAN/releases وفكّه،" >&2
  echo "وبعدين شغّل: REALESRGAN_BIN=/مسار/realesrgan-ncnn-vulkan bash Visuals/upscale.sh ..." >&2
  exit 1
fi

mkdir -p "$(dirname "$OUT")"

# -s 4 يعني 4 أضعاف. غيّرها لـ 2 لو الصورة كبيرة أصلاً.
"$BIN" -i "$IN" -o "$OUT" -n "$MODEL" -s 4 -f png

echo "تم: $OUT"
