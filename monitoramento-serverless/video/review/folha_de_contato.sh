#!/usr/bin/env bash
# Folha de contato: 1 quadro a cada 3 s (30 quadros) numa grade 6x5, com o tempo em cada quadro.
set -euo pipefail
VIDEO="${1:?uso: folha_de_contato.sh video.mp4 saida.png}"
SAIDA="${2:?}"
ffmpeg -v error -y -i "$VIDEO" -vf "fps=1/3,scale=480:-1,drawtext=fontfile=/usr/share/fonts/opentype/inter/Inter-Bold.otf:text='%{pts\:hms}':x=8:y=8:fontsize=20:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=4,tile=6x5:padding=6:margin=6:color=0x0B1426" -frames:v 1 "$SAIDA"
echo "$SAIDA"
