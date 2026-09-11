#!/usr/bin/env bash
# Compila e roda o teste da fila no PC, sem placa e sem toolchain do ESP32.
#
# NAO substitui o "Verificar" da Arduino IDE: os stubs em stubs/ imitam so as
# assinaturas da API do Arduino que network.cpp usa. O que este teste prova e a
# LOGICA da fila de dois destinos, que e a parte que nao daria para conferir
# olhando um LED.
set -euo pipefail
cd "$(dirname "$0")"
g++ -std=gnu++17 -Wall -Wextra -Wno-unused-parameter -I stubs -I ../SAM001_REV10 \
  -DSAM_WIFI_SSID='"rede"' \
  -DSAM_API_URL='"http://192.168.1.50:5000/telemetry"' \
  -DSAM_PLATFORM_URL='"https://projeto-sompo.vercel.app/api/public/telemetria"' \
  -DSAM_PLATFORM_TOKEN='"agr_teste"' \
  -o /tmp/sam_test_fila test_fila.cpp
/tmp/sam_test_fila

echo
echo "-- parser NMEA --"
g++ -std=gnu++17 -Wall -Wextra -I ../SAM001_REV10 -o /tmp/sam_test_nmea test_nmea.cpp
/tmp/sam_test_nmea

echo
echo "-- conferindo que os dois caminhos de TLS compilam --"
for insecure in 1 0; do
  g++ -std=gnu++17 -fsyntax-only -Wall -Wextra -Wno-unused-parameter \
    -I stubs -I ../SAM001_REV10 -DSAM_TLS_INSECURE=$insecure ../SAM001_REV10/network.cpp
  echo "   ok | SAM_TLS_INSECURE=$insecure"
done

echo
echo "-- conferindo que o GPS compila ligado e desligado --"
for gps in 1 0; do
  g++ -std=gnu++17 -fsyntax-only -Wall -Wextra -Wno-unused-parameter \
    -I stubs -I ../SAM001_REV10 -DSAM_GPS_ENABLED=$gps ../SAM001_REV10/gps.cpp
  echo "   ok | SAM_GPS_ENABLED=$gps"
done
