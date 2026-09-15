#!/usr/bin/env bash
# Os seis testes que faltavam do item 4, contra a producao.
#
# POR QUE O CORPO VAI COMO "bancada" E NAO "physical"
# Isto aqui e bancada: um curl numa mesa, nao uma placa num trator. A regra do
# projeto diz que pacote de bancada nunca se disfarca de campo, e ela vale para
# mim tambem. Marcado como physical, cada teste abriria alerta na fila de quem
# esta em operacao. O perfil da PLACA, no config.local.h, e outro assunto.
#
#   SAM_TOKEN=agr_... ./scripts/testar-ingestao.sh
set -uo pipefail

URL="${SAM_URL:-https://projeto-sompo.vercel.app/api/public/telemetria}"
DEV="${SAM_DEV:-SAM-001.3-01}"
TOKEN="${SAM_TOKEN:?defina SAM_TOKEN com o token do dispositivo}"
BOOT="${SAM_BOOT:-$(date +%s | tail -c 9)}"   # boot novo a cada execucao
ok=0; fail=0
res() { if [ "$2" = "$3" ]; then echo "  OK   $1: HTTP $2"; ok=$((ok+1));
        else echo "  FALHA $1: esperado $3, veio $2"; fail=$((fail+1)); fi; }

pacote() { # $1 = sequence, $2 = profile
  sed -e "s/\"SAM-001.3-DEMO\"/\"$DEV\"/" \
      -e "s/\"boot_id\": \"A1B2C3D4\"/\"boot_id\": \"$BOOT\"/" \
      -e "s/\"sequence\": 1/\"sequence\": $1/" \
      -e "s/\"profile\": \"physical\"/\"profile\": \"${2:-bancada}\"/" \
      "$FIXTURE"
}

FIXTURE="${SAM_FIXTURE:-$(dirname "$0")/fixtures/sam-telemetry-1.0.json}"
[ -f "$FIXTURE" ] || { echo "fixture nao encontrado: $FIXTURE" >&2; exit 1; }
echo "Host: $URL"; echo "Dispositivo: $DEV | boot_id: $BOOT"; echo

echo "1) Pacote novo deve dar 202"
c=$(pacote 1 | curl -s -o /dev/null -w '%{http_code}' -X POST "$URL" \
      -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" \
      -H "X-Device-ID: $DEV" -H "X-SAM-Profile: bancada" --data-binary @-)
res "202 no pacote novo" "$c" "202"

echo "2) Reenvio do MESMO pacote deve dar 200 com duplicate:true"
r=$(pacote 1 | curl -s -X POST "$URL" \
      -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" \
      -H "X-Device-ID: $DEV" -H "X-SAM-Profile: bancada" --data-binary @- \
      -w '\n%{http_code}')
c=$(echo "$r" | tail -1)
res "200 na duplicata" "$c" "200"
echo "$r" | head -1 | grep -q '"duplicate":true' \
  && { echo "  OK   corpo traz duplicate:true"; ok=$((ok+1)); } \
  || { echo "  FALHA corpo sem duplicate:true"; fail=$((fail+1)); }

echo "3) Duas requisicoes SIMULTANEAS com a mesma chave: so uma pode gravar"
pacote 2 > /tmp/sam_p2.json
for i in 1 2; do
  curl -s -o /dev/null -w "%{http_code}\n" -X POST "$URL" \
    -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" \
    -H "X-Device-ID: $DEV" -H "X-SAM-Profile: bancada" \
    --data-binary @/tmp/sam_p2.json > "/tmp/sam_conc_$i" &
done
wait
codigos=$(cat /tmp/sam_conc_1 /tmp/sam_conc_2 | tr -d '\r' | sort | tr '\n' ' ')
echo "  codigos: $codigos"
[ "$(echo $codigos)" = "200 202" ] \
  && { echo "  OK   um 202 e um 200 — o indice unico decidiu"; ok=$((ok+1)); } \
  || { echo "  FALHA esperado '200 202'"; fail=$((fail+1)); }

echo "4) Token errado deve dar 403"
c=$(pacote 3 | curl -s -o /dev/null -w '%{http_code}' -X POST "$URL" \
      -H "Content-Type: application/json" -H "Authorization: Bearer agr_naoexiste000" \
      -H "X-Device-ID: $DEV" --data-binary @-)
res "403 com token errado" "$c" "403"

echo "5) X-Device-ID divergindo do corpo deve dar 403"
c=$(pacote 4 | curl -s -o /dev/null -w '%{http_code}' -X POST "$URL" \
      -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" \
      -H "X-Device-ID: OUTRO-DISPOSITIVO" --data-binary @-)
res "403 com X-Device-ID divergente" "$c" "403"

echo "6) X-SAM-Profile divergindo do corpo deve dar 403"
c=$(pacote 5 | curl -s -o /dev/null -w '%{http_code}' -X POST "$URL" \
      -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" \
      -H "X-Device-ID: $DEV" -H "X-SAM-Profile: physical" --data-binary @-)
res "403 com X-SAM-Profile divergente" "$c" "403"

echo; echo "== $ok passaram, $fail falharam =="
echo "Falta conferir no banco (item 2 do pedido):"
echo "  select sequencia, count(*) from eventos_telemetria"
echo "   where device_id='$DEV' and boot_id='$BOOT' group by 1 order by 1;"
echo "  Esperado: sequencia 1 -> 1 linha, sequencia 2 -> 1 linha. Nunca 2."
[ "$fail" -eq 0 ]
