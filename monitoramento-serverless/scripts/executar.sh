#!/usr/bin/env bash
# Item (b): aciona manualmente a Step Function e mostra o resultado.
set -euo pipefail
export AWS_DEFAULT_REGION="${AWS_REGION:-us-east-1}"
export AWS_PAGER=""

CONTA="$(aws sts get-caller-identity --query Account --output text)"
MAQUINA_ARN="arn:aws:states:${AWS_DEFAULT_REGION}:${CONTA}:stateMachine:sompo-safe-monitoramento"
EXECUCAO_ARN="$(aws stepfunctions start-execution --state-machine-arn "$MAQUINA_ARN" \
  --name "manual-$(date +%Y%m%d-%H%M%S)" --input '{}' --query executionArn --output text)"
echo "Execução iniciada: ${EXECUCAO_ARN}"

while [ "$(aws stepfunctions describe-execution --execution-arn "$EXECUCAO_ARN" --query status --output text)" = "RUNNING" ]; do
  sleep 2
done
aws stepfunctions describe-execution --execution-arn "$EXECUCAO_ARN" \
  --query '{status: status, saida: output}' --output json
