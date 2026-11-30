#!/usr/bin/env bash
# Remove tudo o que o deploy.sh criou (para não gastar o crédito do Learner Lab).
set -uo pipefail
export AWS_DEFAULT_REGION="${AWS_REGION:-us-east-1}"
export AWS_PAGER=""

CONTA="$(aws sts get-caller-identity --query Account --output text)"
aws stepfunctions delete-state-machine \
  --state-machine-arn "arn:aws:states:${AWS_DEFAULT_REGION}:${CONTA}:stateMachine:sompo-safe-monitoramento"
aws lambda delete-function --function-name sompo-safe-ler-medicoes
aws lambda delete-function --function-name sompo-safe-avaliar-risco
aws sns delete-topic --topic-arn "arn:aws:sns:${AWS_DEFAULT_REGION}:${CONTA}:sompo-safe-alertas"
aws dynamodb delete-table --table-name SompoSafeMedicoes >/dev/null
echo "Recursos do Sompo Safe removidos."
