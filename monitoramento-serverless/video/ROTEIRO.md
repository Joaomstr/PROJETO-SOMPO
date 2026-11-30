# Roteiro v3.1 — 90 s (2700 quadros a 30 fps)

Mudanças em relação ao v2: ver DIRETOR.md (rodada 2). v3 aprovado na rodada 3 (9,1); o v3.1 só
aplica os ajustes de enquadramento da rodada 3. Todas as imagens são capturas reais
(`raw/`); "z" = recorte nítido na resolução do monitor. Zoom em escala logarítmica, curva
(0,65, 0, 0,35, 1). Nada passa de 2× o pixel nativo do recorte que está na tela.

**Cursor:** só existe onde houve clique de verdade. A seta animada já está visível, parada,
desde o primeiro quadro do plano: sobre a seta real da captura (que é coberta com o próprio
fundo) ou, se a captura não mostra seta, no último ponto real do mouse do log de ações. Ela
fica parada pelo menos 7 quadros depois do corte, anda 13–15 quadros e chega 7 quadros
antes do clique. Exceção (rodada 3): na cena 8 a seta surge em 5 quadros no ponto do log
em 727, para não ficar 2 s parada sobre "Publicar mensagem" no começo do item (a).

**Contornos:** 3 px âmbar (dentro da caixa, `border-box`), raio 8, 3–6 px fora do alvo; entram
em 8 quadros e somem 6 quadros antes do corte (ou antes do movimento seguinte). Só onde o
enquadramento sozinho não isola o alvo; as bordas caem nos vãos entre linhas vizinhas.

**Textos:** legenda em caixa marinho #0B1426 a 92 %, branco 44 px, sempre no mesmo lugar,
abaixo da janela. Título com estilo próprio: 60 px semibold numa caixa maior, sem a barra
âmbar; subtítulo âmbar 32 px fora da caixa, entrando no corte (quadro 75).

| # | Quadros | Captura | Câmera / cursor | Texto na tela (quadros) |
|---|---|---|---|---|
| 1 | 0–75 | c29z-gmail-alerta-trt03 | push 1,00→1,06; contorno na linha "Média… 108,3 °C" 25–69 (bordas nos vãos entre as linhas) | Título **Sompo Safe: monitoramento serverless na AWS** 0–150 |
| 2 | 75–150 | c26z-execucao-grafo-it2-sns | push 1,00→1,10 até NotificarRiscoAlto; contorno no nó 85–144 | (título) + sub *Trabalho FIAP · João Paulo Melo Sotero* 75–150 |
| 3 | 150–300 | c16 → c16z (um plano só) | c16 inteiro a 1,0 em 150–162 (usuário visível); zoom contínuo 162–192 até a coluna temperaturaMotorC, com c16z entrando em dissolução em 172–182 (c16z = c16[175,268 · 784×372] × 1,633); para a 1,25 do c16z; contorno só em 107,3 · 109,9 · 111,4 de 200 a 294 | **Motor de trator acima de 105 °C: risco** 150–300 |
| 4 | 300–450 | c19z-stepfunctions-grafo (fluxo inteiro) | 1,00→1,08 lento | **Objetivo: risco alto vira e-mail automático** 300–450 |
| 5 | 450–495 | c02z-learnerlab-aws-verde | 1,0→1,5 no "AWS ●" (450–468); sem contorno | **Entrei no Learner Lab como João Paulo** 450–570 |
| 6 | 495–570 | c30z-console-usuario, linhas 6–150 | parado (≈2× nativo); contorno no nome 501–564 | ↑ |
| 7 | 570–675 | c01-cloudshell-deploy (só as linhas do deploy) | push 1,00→1,05; um contorno só, nos passos [1/5]…[5/5] (com "medições gravadas: 30") 580–669 | **Subi tudo por script, com dados de exemplo** 570–675 |
| 8 | 675–765 | c03-sns-topico-sem-assinatura | 1,0 parado 675–695 (usuário visível); 1,32 em 695–713, encostado no topo (a caixa "ID da conta" inteira e o segundo "Criar assinatura" fora do quadro); seta surge (5 quadros) em 727 no último ponto real (1513,112 — clique no X do aviso); anda até (1460,412) em 734–748; clique 755; sem contorno | **Item (a): criei a assinatura por e-mail** 675–870 |
| 9 | 765–870 | c05-sns-assinatura-formulario | 1,3 em Protocolo/Endpoint 765–812 com contorno 771–809; recuo até 1,0 em 812–830 (formulário preenchido e botão juntos: o zoom volta); seta parada desde 765 na seta real (999,723), anda até (1465,690) em 838–853; clique 860 | ↑ |
| 10 | 870–945 | c08 + c08z (recaptura nítida do mesmo e-mail) | 2,0 no corpo, com o topo do quadro na área nítida (cx 560, cy 256: sem a faixa borrada da busca); seta parada desde 870 na seta real (c08z 439,98), anda até o link (c08z 103,159) em 914–928; clique 935 | **Confirmei pelo link que chegou no e-mail** 870–1020 |
| 11 | 945–1020 | c10-sns-assinatura-confirmada | 1,0→1,3 no Status (960–978); contorno em "Confirmado" 975–1014 | ↑ |
| 12 | 1020–1070 | c12-sns-publicar-corpo | 1,3 nas 4 linhas do corpo; contorno 1026–1064 | **Publiquei uma mensagem de teste no tópico** 1020–1185 |
| 12b | 1070–1110 | c12b-sns-publicar-botao (20:41:49, antes do clique) | 1,3 (cy 432: sem o rodapé cortado); seta parada desde 1070 no último ponto real (1200,400 — rolagem); anda até (1455,479) em 1077–1090; clique 1097 | ↑ |
| 13 | 1110–1185 | c13-sns-publicada | 1,3 no banner verde; contorno 1116–1179 | ↑ |
| 14 | 1185–1290 | c15z-gmail-email-teste, só até y = 200 | push 1,00→1,08; sem contorno | **Evidência: o e-mail de teste chegou** 1185–1290 |
| 15 | 1290–1400 | c19z-stepfunctions-grafo | 1,0 até 1300; 1,5 em LerMedicoes (1300–1318); contorno 1314–1394 | **Item (b): Lambda 1 lê o DynamoDB** 1290–1400 |
| 16 | 1400–1510 | c19z (mesmo plano) | pan curto até o Map a 1,5 (1400–1418); contorno 1416–1504 | **Map: uma iteração para cada equipamento** 1400–1510 |
| 17 | 1510–1610 | c19z (mesmo plano) | pan até AvaliarRisco + Choice + 3 ramos a 1,5 (1510–1530); contornos em AvaliarRisco e nos ramos 1528–1586; volta a 1,0 em 1590–1610 | **Lambda 2 calcula a média e classifica** 1510–1610 |
| 18 | 1610–1660 | c21z sobre c21 | c21z a 2× do recorte, só a metade esquerda (Nome + Entrada), push 1,95×→2,0× | **Acionei a Step Function manualmente** 1610–1730 |
| 19 | 1660–1700 | c21 (mesmo plano) | recuo contínuo até c21 a 1,0 em 1660–1672, com c21z saindo em dissolução em 1662–1668; seta parada na seta real (1202,605) até 1675; anda até (1497,492) em 1675–1688; clique 1695 | ↑ |
| 20 | 1700–1730 | c22-execucao-em-andamento | enquadramento fixo grafo + status, 1,3 | ↑ |
| 21 | 1730–1760 | c23-execucao-sucesso | mesmo enquadramento (a página "atualiza": azul → verde) | **Execução concluída com êxito em 1,7 s** 1730–1845 |
| 22 | 1760–1845 | c24z-execucao-status, sem a 1ª linha de pixels (filete verde do banner) | 1760–1795 a 1,0 com contorno em "Status da execução / Com êxito" (1763–1795); 1795–1810 push/pan até a Duração a 1,25 (1,82× o recorte, borda real da captura na borda da janela); contorno em "Duração 00:00:01.706" 1810–1839 | ↑ |
| 23 | 1845–1920 | c25z-execucao-iteracoes-6 | push 1,0→1,25 ancorado na lista "Succeeded (6) #0–#5" (1850–1875); sem cursor animado (a seta da captura é real); contorno na lista 1855–1914 | **Seis equipamentos, seis iterações do Map** 1845–1920 |
| 24 | 1920–1955 | c26z-execucao-grafo-it2-sns | 1,05 parado; sem contorno (o caminho verde até o SNS já se destaca) | **TRT-03: média 108,3 °C, risco alto** 1920–2010 |
| 25 | 1955–2010 | c27z-avaliarrisco-saida-alto | 0,9 (2,0× o recorte); um contorno só, nas linhas 7–9 do JSON (média, máxima, risco) 1960–2004 | ↑ |
| 26 | 2010–2100 | c28z-gmail-lista-alertas | push 1,00→1,05; contorno nas 2 linhas de ALERTA 2018–2094 | **Recebi os dois alertas de risco alto** 2010–2100 |
| 27 | 2100–2280 | `lambdas/avaliar_risco/app.py` 29–40 | realce 35–40 a partir de 2125 | **A média decide: baixo, médio ou alto** 2100–2280 |
| 28 | 2280–2460 | `statemachine/monitoramento.asl.json` 64–84, 27 px | realce linha 70 em 2300, linha 84 em 2370 | **Choice: só o ramo alto chama o SNS** 2280–2460 |
| 29 | 2460–2580 | Cartão resumo | — | **Itens (a) e (b) rodando no Learner Lab** + Amazon SNS · Amazon DynamoDB · AWS Lambda · Python 3.12 · AWS Step Functions · Map + Choice |
| 30 | 2580–2700 | Cartão do grupo | fade out 2690–2700 | Grupo Sompo Safe · 4 nomes com RM |

Soma: 2700 quadros (conferido por `edit/scripts/conferir-linha-do-tempo.py`). Contornos: 18,
em 16 das 30 cenas (antes 23). Tempo no grafo c19z: 5 s (objetivo) + 10,7 s (item b).
