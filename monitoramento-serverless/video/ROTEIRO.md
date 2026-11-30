# Roteiro — 90 s (2700 quadros a 30 fps)

Todas as imagens são capturas reais da sessão do João (pasta `raw/`). "z" = recorte
nítido na resolução do monitor. Coordenadas de clique e zoom no quadro de captura
1568×744 (Gmail: 1568×698). Cursor animado só entre cliques que aconteceram de verdade.
Texto: caixa clara no rodapé, pt-BR, 1ª pessoa, ≤ 8 palavras, ≥ 2,5 s.

| # | Quadros (tempo) | O que aparece (captura) | Mouse / teclado | Zoom | Texto na tela | Transição |
|---|---|---|---|---|---|---|
| 1 | 0–80 (0,0–2,7 s) | Grafo da execução real, iteração #2 com o SNS verde (`c26z-execucao-grafo-it2-sns`) | — | push lento 1,0→1,15 em direção ao nó NotificarRiscoAlto + contorno âmbar no nó | Título: **Sompo Safe: monitoramento serverless na AWS** / sub: *Trabalho FIAP · João Paulo Melo Sotero* (0–150) | corte |
| 2 | 80–150 (2,7–5,0 s) | E-mail real "ALERTA risco ALTO - TRT-03" (`c29z`) | — | push 1,0→1,08 na linha "Média … 108,3 °C" | (título continua) | corte |
| 3 | 150–300 (5–10 s) | Tabela DynamoDB `SompoSafeMedicoes`, 30 itens (`c16z`) | — | pan lento até a coluna temperaturaMotorC + contorno nela | **Motor quente demais precisa de alerta rápido** | corte |
| 4 | 300–450 (10–15 s) | Learner Lab com "AWS ●" verde (`c02` → `c02z`) e canto do console com `voclabs/user4944961=Jo__o_Paulo_Melo_Sotero` (`c30z-console-usuario`) | — | 1,0→1,8 no "AWS ●" (300–380), corte para o canto do console 1,0→1,6 no nome (380–450) | **Objetivo: risco alto vira e-mail automático** | corte |
| 5 | 450–540 (15–18 s) | Tópico `sompo-safe-alertas`, 0 assinaturas (`c03`) | cursor (1180,560)→(1460,412) em curva, clique em 525 | 1,0→1,5 no bloco Assinaturas | **Item a: criei a assinatura por e-mail** (450–630) | corte no clique |
| 6 | 540–630 (18–21 s) | Formulário: protocolo E-mail + endpoint (`c05`) | cursor (600,390)→(1465,690), clique em 618 | 1,5 no bloco Protocolo/Endpoint, volta a 1,0 antes do clique | (continua) | corte no clique |
| 7 | 630–700 (21–23,3 s) | Assinatura "Confirmação pendente" (`c06`) | — | 1,6 no Status | **Confirmei pelo link que chegou no e-mail** (630–780) | corte |
| 8 | 700–780 (23,3–26 s) | E-mail "Subscription Confirmation" no Gmail (`c08`) e página "Subscription confirmed!" (`c09`) | cursor →(252,210), clique em 735; c09 entra em 740 | 1,6 no corpo do e-mail | (continua) | corte no clique |
| 9 | 780–870 (26–29 s) | Mesma tela da assinatura, agora "Confirmado" (`c10`) | — | 1,6 no Status, contorno verde | **Assinatura confirmada no tópico** | corte |
| 10 | 870–960 (29–32 s) | Publicar mensagem: assunto preenchido (`c11`) | — | 1,5 no campo Assunto | **Publiquei uma mensagem de teste no tópico** (870–1050) | corte |
| 11 | 960–1050 (32–35 s) | Corpo da mensagem (`c12`) → botão Publicar (`c12b`) | cursor →(1455,479), clique em 1035 | 1,6 no corpo (960–1010) | (continua) | corte no clique |
| 12 | 1050–1140 (35–38 s) | "Mensagem publicada com êxito" (`c13`) | — | 1,5 no banner verde | **Publicação aceita pelo SNS** | corte |
| 13 | 1140–1290 (38–43 s) | Gmail filtrado por remetente SNS (`c14`) → e-mail de teste aberto (`c15z`) | cursor →(560,118), clique em 1180 | c15z com push 1,0→1,1 | **Evidência: o e-mail de teste chegou** | corte no clique |
| 14 | 1290–1365 (43–45,5 s) | Saída real do `deploy.sh` no CloudShell (`c01`) | — | push 1,0→1,1 | **Subi tabela, Lambdas e fluxo por script** | corte |
| 15 | 1365–1455 (45,5–48,5 s) | Código da Lambda `sompo-safe-avaliar-risco` no console (`c17z`) | — | 1,3 nas linhas de `media_de` | **A Lambda 2 calcula média e risco** | corte |
| 16 | 1455–1680 (48,5–56 s) | Workflow Studio com o fluxo (`c19` → `c19z`) | — | 1,0→1,6 no Map (1455–1567); pan para Choice→SNS 1,8 (1567–1680) | **Map: uma iteração para cada equipamento** (1455–1567) / **Choice: só risco alto publica no SNS** (1567–1680) | corte |
| 17 | 1680–1770 (56–59 s) | Modal "Iniciar execução" com `acionamento-manual-01` (`c21`) | cursor (700,330)→(1497,492), clique em 1755 | 1,4 no nome/entrada (1680–1730), volta | **Aciono a Step Function manualmente** | corte no clique |
| 18 | 1770–1860 (59–62 s) | Execução "Em execução" (`c22`) → "Com êxito" com grafo verde (`c23`, `c24z-execucao-status`) | — | 1,6 no Status | **Execução concluída com êxito em 1,7 s** | corte |
| 19 | 1860–1950 (62–65 s) | Seletor de iterações do Map: Succeeded (6), #0 a #5 (`c25z`) | cursor →(378,414), clique em 1935 | 1,3 na lista | **Seis equipamentos, seis iterações do Map** | corte no clique |
| 20 | 1950–2025 (65–67,5 s) | Iteração #2 (TRT-03) passando pelo SNS (`c26z-…-it2-sns`) → saída "risco: alto" (`c27z`) | — | contorno no NotificarRiscoAlto; c27z entra em 1990 | **TRT-03: média 108,3 °C, risco alto** | corte |
| 21 | 2025–2100 (67,5–70 s) | Gmail: os 2 alertas TRT-03 e TRT-05 (`c28z`) | — | contorno nas 2 linhas de ALERTA | **Dois alertas de risco alto no e-mail** | corte |
| 22 | 2100–2280 (70–76 s) | Código real `avaliar_risco/app.py` linhas 29–40 (`media_de` + `classificar`) com realce | — | realce entra nas linhas 35–38 | **A média define o risco do trator** | fade 6 quadros |
| 23 | 2280–2460 (76–82 s) | Código real `monitoramento.asl.json` linhas 64–89 (Choice + SNS Publish) com realce | — | realce em `"StringEquals": "alto"` e em `sns:publish` | **Só o ramo alto chama o SNS** | fade 6 quadros |
| 24 | 2460–2700 (82–90 s) | Cartão final: tecnologias + grupo | — | — | **Itens a e b funcionando no Learner Lab** + SNS · DynamoDB · Lambda · Step Functions · CloudShell + nomes e RMs | fade out nos últimos 10 quadros |

Paleta: azul-marinho #0B1426 (fundo/janelas) + âmbar #F5A524 (destaques, cursor, contornos). Texto branco.
Janela estilo Screen Studio: cantos de 16 px, sombra leve, barra com a URL real da captura.
