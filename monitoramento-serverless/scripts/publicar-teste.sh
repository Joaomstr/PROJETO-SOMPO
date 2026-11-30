#!/usr/bin/env bash
# Item (a): publica uma mensagem de teste no tópico, simulando o recebimento de
# dados de um rastreador. Cada assinatura confirmada recebe o e-mail.
set -euo pipefail
export AWS_DEFAULT_REGION="${AWS_REGION:-us-east-1}"
export AWS_PAGER=""

TOPICO_ARN="$(aws sns create-topic --name sompo-safe-alertas --query TopicArn --output text)"
aws sns publish --topic-arn "$TOPICO_ARN" \
  --subject "Sompo Safe - dados recebidos do rastreador SAM-001-0203" \
  --message "Dados recebidos no topico sompo-safe-alertas.
Equipamento: TRT-03 (Valtra BH 194) - Fazenda Boa Esperanca - Sorriso/MT
Temperatura do motor: 103,5 C as $(TZ=America/Sao_Paulo date '+%d/%m/%Y %H:%M')" \
  --query MessageId --output text
