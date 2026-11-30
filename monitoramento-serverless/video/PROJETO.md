# Sompo Safe — Monitoramento serverless na AWS

## O problema
Os tratores segurados do Sompo Safe carregam o rastreador SAM-001, que mede a
temperatura do motor. Motor trabalhando acima da faixa (80–95 °C) por muito
tempo empena o cabeçote e vira sinistro. A seguradora precisa saber **na hora**
quando um equipamento entra em risco alto, sem ninguém ficar olhando planilha.

## O que a solução faz (tudo rodando no AWS Academy Learner Lab do João)
1. **Tópico SNS `sompo-safe-alertas` com assinatura por e-mail** — criada pelo
   console, confirmada pelo link do e-mail; uma mensagem de teste publicada no
   tópico chega no Gmail (item a).
2. **Medições no DynamoDB** — tabela `SompoSafeMedicoes` com 30 medições de
   exemplo (6 tratores × 5 leituras de temperatura do motor).
3. **Lambda `sompo-safe-ler-medicoes`** — faz o scan paginado da tabela e agrupa
   as medições por equipamento.
4. **Step Function `sompo-safe-monitoramento`** — `LerMedicoes` → **Map**
   `ProcessarCadaEquipamento` (uma iteração por trator) → Lambda
   `sompo-safe-avaliar-risco` (média + classificação baixo/médio/alto) →
   **Choice** `VerificarRisco` → **SNS Publish** só quando o risco é alto.
5. **Acionamento manual** pelo console (execução `acionamento-manual-01`):
   6 iterações, 2 riscos altos (TRT-03 108,3 °C e TRT-05 107,0 °C), 2 e-mails
   de alerta recebidos (item b).

## Trechos de código que mostram a parte mais inteligente
- `lambdas/avaliar_risco/app.py` — `media_de()` arredonda com `Decimal`
  (meio para cima) e `classificar()` aplica as faixas do modelo de risco do
  portal (`src/dominio/risco.ts`): baixo < 95 °C ≤ médio < 105 °C ≤ alto.
- `statemachine/monitoramento.asl.json` — o Choice compara `$.risco` com
  `"alto"` e só esse ramo chama `arn:aws:states:::sns:publish`.

## Tecnologias
Amazon SNS · Amazon DynamoDB · AWS Lambda (Python 3.12) · AWS Step Functions
(Map + Choice) · AWS CloudShell · AWS Academy Learner Lab (LabRole) · Gmail.

## Evidências reais capturadas (video/raw)
41 capturas do Chrome do João entre 20:23 e 20:50 de 29/11/2026: Learner Lab
com AWS verde, criação e confirmação da assinatura, publicação de teste,
e-mail de teste, tabela DynamoDB, código da Lambda, grafo da Step Function,
modal de execução, execução em andamento e concluída, 6 iterações do Map,
iteração do TRT-03 passando pelo SNS, saída "risco: alto" e os 2 alertas no Gmail.
