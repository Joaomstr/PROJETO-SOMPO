# Linha do tempo (gerada de edit/src/dados.ts)

Tempos em m:ss.quadro (30 fps); quadro absoluto entre parênteses.

| Plano | Início | Fim | Captura | Zoom máx. | Contornos | Cursor |
|---|---|---|---|---|---|---|
| 01-alerta | 0:00.00 (0) | 0:02.15 (75) | c29z-gmail-alerta-trt03.png | 1.06 | 1 | - |
| 02-grafo-sns | 0:02.15 (75) | 0:05.00 (150) | c26z-execucao-grafo-it2-sns.png | 1.1 | 1 | - |
| 03-dynamodb | 0:05.00 (150) | 0:10.00 (300) | c16-dynamodb-itens.jpg | 2.498 | 1 | - |
| 04-objetivo | 0:10.00 (300) | 0:15.00 (450) | c19z-stepfunctions-grafo.png | 1.08 | 0 | - |
| 05-learnerlab | 0:15.00 (450) | 0:16.15 (495) | c02z-learnerlab-aws-verde.png | 1.5 | 0 | - |
| 06-usuario | 0:16.15 (495) | 0:19.00 (570) | c30z-console-usuario.png | 1 | 1 | - |
| 07-deploy | 0:19.00 (570) | 0:22.15 (675) | c01-cloudshell-deploy.png | 1.05 | 1 | - |
| 08-topico | 0:22.15 (675) | 0:25.15 (765) | c03-sns-topico-sem-assinatura.jpg | 1.32 | 0 | sim |
| 09-formulario | 0:25.15 (765) | 0:29.00 (870) | c05-sns-assinatura-formulario.jpg | 1.3 | 1 | sim |
| 10-confirmacao | 0:29.00 (870) | 0:31.15 (945) | c08-gmail-email-confirmacao.jpg | 2 | 0 | sim |
| 11-confirmada | 0:31.15 (945) | 0:34.00 (1020) | c10-sns-assinatura-confirmada.jpg | 1.3 | 1 | - |
| 12-publicar-corpo | 0:34.00 (1020) | 0:35.20 (1070) | c12-sns-publicar-corpo.jpg | 1.3 | 1 | - |
| 12b-publicar-botao | 0:35.20 (1070) | 0:37.00 (1110) | c12b-sns-publicar-botao.jpg | 1.3 | 0 | sim |
| 13-publicada | 0:37.00 (1110) | 0:39.15 (1185) | c13-sns-publicada.jpg | 1.3 | 1 | - |
| 14-email-teste | 0:39.15 (1185) | 0:43.00 (1290) | c15z-gmail-email-teste.png | 1.08 | 0 | - |
| 15-fluxo | 0:43.00 (1290) | 0:53.20 (1610) | c19z-stepfunctions-grafo.png | 1.5 | 4 | - |
| 18-iniciar | 0:53.20 (1610) | 0:56.20 (1700) | c21-stepfunctions-iniciar-modal.jpg | 2.435 | 0 | sim |
| 20-em-execucao | 0:56.20 (1700) | 0:57.20 (1730) | c22-execucao-em-andamento.jpg | 1.3 | 0 | - |
| 21-concluida | 0:57.20 (1730) | 0:58.20 (1760) | c23-execucao-sucesso.jpg | 1.3 | 0 | - |
| 22-status | 0:58.20 (1760) | 1:01.15 (1845) | c24z-execucao-status.png | 1.25 | 2 | - |
| 23-iteracoes | 1:01.15 (1845) | 1:04.00 (1920) | c25z-execucao-iteracoes-6.png | 1.25 | 1 | - |
| 24-iteracao2 | 1:04.00 (1920) | 1:05.05 (1955) | c26z-execucao-grafo-it2-sns.png | 1.05 | 0 | - |
| 25-saida-alto | 1:05.05 (1955) | 1:07.00 (2010) | c27z-avaliarrisco-saida-alto.png | 0.9 | 1 | - |
| 26-alertas | 1:07.00 (2010) | 1:10.00 (2100) | c28z-gmail-lista-alertas.png | 1.05 | 1 | - |
| 27-codigo-python | 1:10.00 (2100) | 1:16.00 (2280) | (código) | 1 | 0 | - |
| 28-codigo-asl | 1:16.00 (2280) | 1:22.00 (2460) | (código) | 1 | 0 | - |
| cartão resumo | 1:22.00 (2460) | 1:26.00 (2580) | - | - | - | - |
| cartão grupo | 1:26.00 (2580) | 1:30.00 (2700) | - | - | - | - |

## Textos

| Início | Fim | Texto |
|---|---|---|
| 0:00.00 | 0:05.00 | título: Sompo Safe: monitoramento serverless na AWS |
| 0:02.15 | 0:05.00 | subtítulo: Trabalho FIAP · João Paulo Melo Sotero |
| 0:05.00 | 0:10.00 | Motor de trator acima de 105 °C: risco |
| 0:10.00 | 0:15.00 | Objetivo: risco alto vira e-mail automático |
| 0:15.00 | 0:19.00 | Entrei no Learner Lab como João Paulo |
| 0:19.00 | 0:22.15 | Subi tudo por script, com dados de exemplo |
| 0:22.15 | 0:29.00 | Item (a): criei a assinatura por e-mail |
| 0:29.00 | 0:34.00 | Confirmei pelo link que chegou no e-mail |
| 0:34.00 | 0:39.15 | Publiquei uma mensagem de teste no tópico |
| 0:39.15 | 0:43.00 | Evidência: o e-mail de teste chegou |
| 0:43.00 | 0:46.20 | Item (b): Lambda 1 lê o DynamoDB |
| 0:46.20 | 0:50.10 | Map: uma iteração para cada equipamento |
| 0:50.10 | 0:53.20 | Lambda 2 calcula a média e classifica |
| 0:53.20 | 0:57.20 | Acionei a Step Function manualmente |
| 0:57.20 | 1:01.15 | Execução concluída com êxito em 1,7 s |
| 1:01.15 | 1:04.00 | Seis equipamentos, seis iterações do Map |
| 1:04.00 | 1:07.00 | TRT-03: média 108,3 °C, risco alto |
| 1:07.00 | 1:10.00 | Recebi os dois alertas de risco alto |
| 1:10.00 | 1:16.00 | A média decide: baixo, médio ou alto |
| 1:16.00 | 1:22.00 | Choice: só o ramo alto chama o SNS |
