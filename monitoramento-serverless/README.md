# Sompo Safe · Solução serverless de monitoramento (FIAP)

Monitora a temperatura do motor dos tratores (rastreador SAM-001) e avisa por
e-mail quando um equipamento entra em **risco alto**. Roda inteira no AWS
Academy Learner Lab, usando só a `LabRole`.

```
DynamoDB (SompoSafeMedicoes)
        │
        ▼
Step Function sompo-safe-monitoramento
  LerMedicoes ──► Map ProcessarCadaEquipamento (1 iteração por trator)
  (Lambda 1)        └─ AvaliarRisco (Lambda 2: média + baixo/médio/alto)
                       └─ Choice VerificarRisco
                            ├─ "alto"  → SNS Publish (sompo-safe-alertas) → e-mail
                            ├─ "medio" → Pass
                            └─ default → Pass
  ──► ConsolidarResultado
```

| Peça | Nome | Arquivo |
|---|---|---|
| Tabela DynamoDB | `SompoSafeMedicoes` (PK `equipamentoId`, SK `dataHora`) | `dados/medicoes.json` (30 medições de exemplo) |
| Tópico SNS | `sompo-safe-alertas` + assinatura de e-mail | — |
| Lambda 1 | `sompo-safe-ler-medicoes` | `lambdas/ler_medicoes/app.py` |
| Lambda 2 | `sompo-safe-avaliar-risco` | `lambdas/avaliar_risco/app.py` |
| Step Function | `sompo-safe-monitoramento` (Standard) | `statemachine/monitoramento.asl.json` |

Faixas de risco (as mesmas de `src/dominio/risco.ts`): média < 95 °C **baixo**,
95–104,9 °C **médio**, ≥ 105 °C **alto** (variáveis `LIMITE_MEDIO_C` e
`LIMITE_ALTO_C` da Lambda 2).

## Implantar

### Opção 1 — script (CloudShell do console, já autenticado)
```bash
# envie esta pasta para o CloudShell (Ações > Fazer upload de arquivo) ou clone o repositório
cd monitoramento-serverless
bash scripts/deploy.sh                      # cria tabela, dados, tópico, Lambdas e Step Function
bash scripts/deploy.sh voce@exemplo.com     # idem, já criando a assinatura de e-mail
```
O script é idempotente: rodar de novo atualiza o código e a definição.

### Opção 2 — onde fica cada coisa no console
1. **DynamoDB › Tabelas › Criar tabela**: `SompoSafeMedicoes`, chave de partição
   `equipamentoId` (String), chave de classificação `dataHora` (String), sob demanda.
2. **SNS › Tópicos › Criar tópico** (Padrão) `sompo-safe-alertas`.
3. **Item a — SNS › tópico › Criar assinatura**: protocolo **E-mail**, endpoint = e-mail
   do integrante → confirme pelo link "Confirm subscription" que chega no e-mail.
   Teste em **Publicar mensagem**: o e-mail chega na caixa de entrada.
4. **Lambda › Criar função** (Python 3.12, *Usar uma função existente* → `LabRole`)
   para `sompo-safe-ler-medicoes` e `sompo-safe-avaliar-risco`; cole o `app.py` de cada
   pasta e defina o manipulador `app.handler`.
5. **Step Functions › Criar máquina de estado › Código**: cole
   `statemachine/monitoramento.asl.json` trocando `${LerMedicoesArn}`,
   `${AvaliarRiscoArn}` e `${TopicoAlertasArn}` pelos ARNs reais; papel `LabRole`.

## Acionar manualmente (item b)
Console: **Step Functions › sompo-safe-monitoramento › Iniciar execução**.
Ou: `bash scripts/executar.sh` (espera terminar e mostra a saída).

Resultado com os dados de exemplo: 6 iterações do Map; TRT-03 (108,3 °C) e TRT-05
(107,0 °C) em risco alto → 2 e-mails "Sompo Safe - ALERTA risco ALTO - TRT-0X";
TRT-02 e TRT-06 médio; TRT-01 e TRT-04 baixo.

## Testes locais
```bash
pip install boto3 "moto[dynamodb,sns]" pytest
python3 -m pytest -q tests     # Lambdas + a Step Function interpretada sobre DynamoDB/SNS simulados
```

## Limpar
`bash scripts/limpar.sh` remove tudo o que o deploy criou.
