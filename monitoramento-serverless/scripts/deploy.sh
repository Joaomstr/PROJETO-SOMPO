#!/usr/bin/env bash
# Sompo Safe · monitoramento serverless — implantação no AWS Academy Learner Lab
#
# Cria (ou atualiza, se já existir):
#   1. tabela DynamoDB  SompoSafeMedicoes  + 30 medições de exemplo
#   2. tópico SNS       sompo-safe-alertas (+ assinatura por e-mail, se informada)
#   3. Lambda           sompo-safe-ler-medicoes
#   4. Lambda           sompo-safe-avaliar-risco
#   5. Step Function    sompo-safe-monitoramento (Map + Choice + SNS)
#
# No Learner Lab não é possível criar papéis IAM: tudo usa a LabRole que já existe.
# Uso (no terminal do Learner Lab ou no CloudShell, dentro desta pasta):
#   bash scripts/deploy.sh                       # sem assinatura de e-mail
#   bash scripts/deploy.sh voce@exemplo.com      # já cria a assinatura do tópico
set -euo pipefail

export AWS_DEFAULT_REGION="${AWS_REGION:-us-east-1}"
export AWS_PAGER=""

PASTA="$(cd "$(dirname "$0")/.." && pwd)"
EMAIL="${1:-}"
TABELA="SompoSafeMedicoes"
TOPICO="sompo-safe-alertas"
LAMBDA_LER="sompo-safe-ler-medicoes"
LAMBDA_AVALIAR="sompo-safe-avaliar-risco"
MAQUINA="sompo-safe-monitoramento"
TEMP="$(mktemp -d)"
trap 'rm -rf "$TEMP"' EXIT

CONTA="$(aws sts get-caller-identity --query Account --output text)"
LAB_ROLE="arn:aws:iam::${CONTA}:role/LabRole"
echo "Conta ${CONTA} · região ${AWS_DEFAULT_REGION} · papel LabRole"

# ---------------------------------------------------------------- DynamoDB
echo "[1/5] DynamoDB: ${TABELA}"
if ! aws dynamodb describe-table --table-name "$TABELA" >/dev/null 2>&1; then
  aws dynamodb create-table \
    --table-name "$TABELA" \
    --attribute-definitions AttributeName=equipamentoId,AttributeType=S AttributeName=dataHora,AttributeType=S \
    --key-schema AttributeName=equipamentoId,KeyType=HASH AttributeName=dataHora,KeyType=RANGE \
    --billing-mode PAY_PER_REQUEST >/dev/null
  aws dynamodb wait table-exists --table-name "$TABELA"
fi
for lote in $(python3 "$PASTA/scripts/gerar_lotes.py" "$PASTA/dados/medicoes.json" "$TABELA" "$TEMP/lote"); do
  aws dynamodb batch-write-item --request-items "file://${lote}" >/dev/null
done
echo "      medições gravadas: $(aws dynamodb scan --table-name "$TABELA" --select COUNT --query Count --output text)"

# --------------------------------------------------------------------- SNS
echo "[2/5] SNS: ${TOPICO}"
TOPICO_ARN="$(aws sns create-topic --name "$TOPICO" --query TopicArn --output text)"
if [ -n "$EMAIL" ]; then
  aws sns subscribe --topic-arn "$TOPICO_ARN" --protocol email \
    --notification-endpoint "$EMAIL" >/dev/null
  echo "      assinatura criada para ${EMAIL}: confirme pelo link que chegou no e-mail"
fi

# ----------------------------------------------------------------- Lambdas
empacotar() { # $1 = pasta da função, $2 = zip de saída
  python3 - "$1" "$2" <<'PY'
import sys, zipfile
pasta, destino = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(destino, "w", zipfile.ZIP_DEFLATED) as z:
    z.write(f"{pasta}/app.py", "app.py")
PY
}

esperar_lambda() { # espera a função ficar Active e sem atualização em andamento
  local nome="$1" estado atualizacao
  for _ in $(seq 1 60); do
    read -r estado atualizacao < <(aws lambda get-function-configuration --function-name "$nome" \
      --query '[State, LastUpdateStatus]' --output text)
    if [ "$estado" = "Active" ] && [ "$atualizacao" != "InProgress" ]; then return 0; fi
    sleep 2
  done
  echo "A função ${nome} não ficou ativa a tempo" >&2
  return 1
}

implantar_lambda() { # $1 = nome, $2 = pasta, $3 = variáveis de ambiente
  local nome="$1" pasta="$2" variaveis="$3" zip="$TEMP/$1.zip"
  empacotar "$pasta" "$zip"
  if aws lambda get-function --function-name "$nome" >/dev/null 2>&1; then
    aws lambda update-function-code --function-name "$nome" --zip-file "fileb://${zip}" >/dev/null
    esperar_lambda "$nome"
    aws lambda update-function-configuration --function-name "$nome" \
      --environment "Variables={${variaveis}}" >/dev/null
  else
    aws lambda create-function --function-name "$nome" \
      --runtime python3.12 --handler app.handler --role "$LAB_ROLE" \
      --timeout 30 --memory-size 128 \
      --environment "Variables={${variaveis}}" \
      --zip-file "fileb://${zip}" >/dev/null
  fi
  esperar_lambda "$nome"
  aws lambda get-function --function-name "$nome" --query Configuration.FunctionArn --output text
}

echo "[3/5] Lambda: ${LAMBDA_LER}"
LER_ARN="$(implantar_lambda "$LAMBDA_LER" "$PASTA/lambdas/ler_medicoes" "TABELA_MEDICOES=${TABELA}")"
echo "[4/5] Lambda: ${LAMBDA_AVALIAR}"
AVALIAR_ARN="$(implantar_lambda "$LAMBDA_AVALIAR" "$PASTA/lambdas/avaliar_risco" "LIMITE_MEDIO_C=95,LIMITE_ALTO_C=105")"

# ---------------------------------------------------------- Step Functions
echo "[5/5] Step Functions: ${MAQUINA}"
sed -e "s|\${LerMedicoesArn}|${LER_ARN}|g" \
    -e "s|\${AvaliarRiscoArn}|${AVALIAR_ARN}|g" \
    -e "s|\${TopicoAlertasArn}|${TOPICO_ARN}|g" \
    "$PASTA/statemachine/monitoramento.asl.json" > "$TEMP/definicao.json"

MAQUINA_ARN="arn:aws:states:${AWS_DEFAULT_REGION}:${CONTA}:stateMachine:${MAQUINA}"
if aws stepfunctions describe-state-machine --state-machine-arn "$MAQUINA_ARN" >/dev/null 2>&1; then
  aws stepfunctions update-state-machine --state-machine-arn "$MAQUINA_ARN" \
    --definition "file://${TEMP}/definicao.json" --role-arn "$LAB_ROLE" >/dev/null
else
  aws stepfunctions create-state-machine --name "$MAQUINA" --type STANDARD \
    --definition "file://${TEMP}/definicao.json" --role-arn "$LAB_ROLE" >/dev/null
fi

cat <<FIM

Pronto.
  Tabela ........ ${TABELA}
  Tópico SNS .... ${TOPICO_ARN}
  Lambda 1 ...... ${LER_ARN}
  Lambda 2 ...... ${AVALIAR_ARN}
  Step Function . ${MAQUINA_ARN}

Para acionar manualmente: console do Step Functions > ${MAQUINA} > Iniciar execução
(ou: bash scripts/executar.sh)
FIM
