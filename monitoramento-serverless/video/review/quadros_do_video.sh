#!/usr/bin/env bash
# Extrai quadros exatos do vídeo final (30 fps) para conferir zooms e textos.
# uso: quadros_do_video.sh video.mp4 pasta 250 480 ...
set -euo pipefail
VIDEO="${1:?uso: quadros_do_video.sh video.mp4 pasta quadro...}"
PASTA="${2:?}"
shift 2
mkdir -p "$PASTA"
for q in "$@"; do
  # -ss de entrada descarta quadros com pts < t: (q - 0,5)/30 cai exatamente no quadro q
  t=$(python3 -c "print(f'{max(0, ($q - 0.5) / 30):.4f}')")
  ffmpeg -v error -y -ss "$t" -i "$VIDEO" -frames:v 1 "$PASTA/v$(printf '%04d' "$q").png"
done
ls "$PASTA" | wc -l
