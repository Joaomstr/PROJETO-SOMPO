// Linha do tempo do vídeo (2700 quadros a 30 fps). Coordenadas no quadro de cada captura real.
import type { Plano } from "./componentes/Tela";
import { TRECHOS } from "./trechos.gerado";

const CONSOLE = "us-east-1.console.aws.amazon.com";
const SNS = `${CONSOLE}/sns/v3/home?region=us-east-1#`;
const TOPICO = "arn:aws:sns:us-east-1:683505393546:sompo-safe-alertas";
const STATES = `${CONSOLE}/states/home?region=us-east-1#`;
const MAQUINA = "arn:aws:states:us-east-1:683505393546:stateMachine:sompo-safe-monitoramento";
const EXECUCAO = "arn:aws:states:us-east-1:683505393546:execution:sompo-safe-monitoramento:acionamento-manual-01";
const GMAIL = "mail.google.com/mail/u/0/#search/from%3Asns.amazonaws.com";
const ESCURO = "#100f0d";

export const TITULO = {
  de: 0,
  dur: 150,
  titulo: "Sompo Safe: monitoramento serverless na AWS",
  sub: "Trabalho FIAP · João Paulo Melo Sotero",
};

export const PLANOS: Plano[] = [
  // 1 — gancho: execução real, iteração do TRT-03 passando pelo SNS
  {
    id: "01-gancho-grafo", de: 0, dur: 80, img: "c26z-execucao-grafo-it2-sns.png", w: 888, h: 608,
    url: `${STATES}/v2/executions/details/${EXECUCAO}`, encaixe: "conter", fundo: ESCURO,
    camera: [{ f: 0, cx: 444, cy: 330, z: 1 }, { f: 80, cx: 360, cy: 380, z: 1.18 }],
    destaques: [{ x: 178, y: 388, w: 183, h: 40, de: 18, ate: 80 }],
  },
  // 2 — gancho: o alerta real que chegou no e-mail
  {
    id: "02-gancho-email", de: 80, dur: 70, img: "c29z-gmail-alerta-trt03.png", w: 960, h: 282,
    url: GMAIL, encaixe: "conter", fundo: "#ffffff",
    camera: [{ f: 0, cx: 480, cy: 141, z: 1 }, { f: 70, cx: 330, cy: 160, z: 1.12 }],
    destaques: [{ x: 50, y: 158, w: 280, h: 24, de: 14, ate: 70 }],
  },
  // 3 — problema: medições de temperatura no DynamoDB
  {
    id: "03-dynamodb", de: 150, dur: 150, img: "c16z-dynamodb-itens.png", w: 1280, h: 608,
    url: `${CONSOLE}/dynamodbv2/home?region=us-east-1#item-explorer?table=SompoSafeMedicoes`, encaixe: "conter", fundo: "#161512",
    camera: [{ f: 0, cx: 640, cy: 304, z: 1 }, { f: 60, cx: 640, cy: 304, z: 1 }, { f: 150, cx: 760, cy: 260, z: 1.35 }],
    destaques: [{ x: 735, y: 100, w: 120, h: 492, de: 60, ate: 150 }],
  },
  // 4 — Learner Lab com AWS verde
  {
    id: "04-learnerlab", de: 300, dur: 80, img: "c02-learnerlab.jpg", w: 1568, h: 744,
    url: "awsacademy.instructure.com/courses/181772/modules/items/17920307",
    nitidos: [{ img: "c02z-learnerlab-aws-verde.png", x: 0, y: 0, w: 784, h: 372 }],
    camera: [{ f: 0, cx: 784, cy: 372, z: 1 }, { f: 30, cx: 784, cy: 372, z: 1 }, { f: 72, cx: 330, cy: 150, z: 1.8 }],
    destaques: [{ x: 172, y: 37, w: 36, h: 18, de: 50, ate: 80 }],
  },
  // 4b — usuário logado no console
  {
    id: "04b-usuario", de: 380, dur: 70, img: "c30z-console-usuario.png", w: 852, h: 229,
    url: `${SNS}/topic/${TOPICO}`, encaixe: "conter", fundo: "#0f0f0f",
    camera: [{ f: 0, cx: 520, cy: 60, z: 1 }, { f: 70, cx: 600, cy: 45, z: 1.35 }],
    destaques: [{ x: 418, y: 36, w: 400, h: 34, de: 12, ate: 70 }],
  },
  // 5 — item a: tópico sem assinatura, clique em "Criar assinatura"
  {
    id: "05-topico", de: 450, dur: 90, img: "c03-sns-topico-sem-assinatura.jpg", w: 1568, h: 744,
    url: `${SNS}/topic/${TOPICO}`,
    camera: [{ f: 0, cx: 784, cy: 372, z: 1 }, { f: 30, cx: 1000, cy: 470, z: 1.4 }],
    cursor: { pontos: [{ f: 22, x: 1180, y: 560 }, { f: 62, x: 1460, y: 412 }], cliques: [75] },
    destaques: [{ x: 1404, y: 399, w: 114, h: 27, de: 50, ate: 90 }],
  },
  // 6 — formulário: protocolo E-mail + endpoint, clique em "Criar assinatura"
  {
    id: "06-formulario", de: 540, dur: 90, img: "c05-sns-assinatura-formulario.jpg", w: 1568, h: 744,
    url: `${SNS}/create-subscription`,
    camera: [
      { f: 0, cx: 784, cy: 372, z: 1 }, { f: 14, cx: 560, cy: 330, z: 1.5 },
      { f: 52, cx: 560, cy: 330, z: 1.5 }, { f: 68, cx: 784, cy: 372, z: 1 },
    ],
    cursor: { pontos: [{ f: 56, x: 600, y: 390 }, { f: 72, x: 1465, y: 690 }], cliques: [78] },
    destaques: [{ x: 54, y: 257, w: 962, h: 147, de: 10, ate: 52 }],
  },
  // 7 — assinatura criada, confirmação pendente
  {
    id: "07-pendente", de: 630, dur: 70, img: "c06-sns-assinatura-pendente.jpg", w: 1568, h: 744,
    url: `${SNS}/subscription/${TOPICO}:ab8d1dc4-ea13-470f-9964-544f44b5ba94`,
    camera: [{ f: 0, cx: 784, cy: 372, z: 1 }, { f: 24, cx: 900, cy: 300, z: 1.6 }],
    destaques: [{ x: 934, y: 268, w: 152, h: 22, de: 20, ate: 70 }],
  },
  // 8 — e-mail de confirmação no Gmail, clique no link
  {
    id: "08-email-confirmacao", de: 700, dur: 40, img: "c08-gmail-email-confirmacao.jpg", w: 1568, h: 698,
    url: GMAIL,
    camera: [{ f: 0, cx: 560, cy: 200, z: 1.35 }],
    cursor: { pontos: [{ f: 4, x: 640, y: 320 }, { f: 26, x: 252, y: 210 }], cliques: [33] },
  },
  {
    id: "08b-confirmada", de: 740, dur: 40, img: "c09-sns-confirmada.png", w: 480, h: 159,
    url: "sns.us-east-1.amazonaws.com/confirmation-v2.html?TopicArn=arn:aws:sns:us-east-1:683505393546:sompo-safe-alertas",
    encaixe: "conter", fundo: "#ffffff",
    camera: [{ f: 0, cx: 240, cy: 90, z: 0.62 }, { f: 40, cx: 240, cy: 95, z: 0.68 }],
  },
  // 9 — assinatura agora confirmada
  {
    id: "09-confirmada", de: 780, dur: 90, img: "c10-sns-assinatura-confirmada.jpg", w: 1568, h: 744,
    url: `${SNS}/subscription/${TOPICO}:ab8d1dc4-ea13-470f-9964-544f44b5ba94`,
    camera: [{ f: 0, cx: 784, cy: 372, z: 1 }, { f: 24, cx: 900, cy: 250, z: 1.6 }],
    destaques: [{ x: 934, y: 205, w: 90, h: 22, de: 20, ate: 90 }],
  },
  // 10 — publicar mensagem: assunto
  {
    id: "10-publicar-assunto", de: 870, dur: 90, img: "c11-sns-publicar-assunto.jpg", w: 1568, h: 744,
    url: `${SNS}/publish/topic/${TOPICO}`,
    camera: [{ f: 0, cx: 784, cy: 372, z: 1 }, { f: 20, cx: 560, cy: 260, z: 1.5 }],
    destaques: [{ x: 54, y: 264, w: 962, h: 28, de: 16, ate: 90 }],
  },
  // 11 — corpo da mensagem e botão Publicar
  {
    id: "11-publicar-corpo", de: 960, dur: 50, img: "c12-sns-publicar-corpo.jpg", w: 1568, h: 744,
    url: `${SNS}/publish/topic/${TOPICO}`,
    camera: [{ f: 0, cx: 560, cy: 480, z: 1.5 }],
    destaques: [{ x: 55, y: 463, w: 470, h: 60, de: 4, ate: 50 }],
  },
  {
    id: "11b-publicar-botao", de: 1010, dur: 40, img: "c12b-sns-publicar-botao.jpg", w: 1568, h: 744,
    url: `${SNS}/publish/topic/${TOPICO}`,
    camera: [{ f: 0, cx: 1150, cy: 440, z: 1.3 }],
    cursor: { pontos: [{ f: 0, x: 980, y: 560 }, { f: 18, x: 1455, y: 479 }], cliques: [25] },
  },
  // 12 — mensagem publicada
  {
    id: "12-publicada", de: 1050, dur: 90, img: "c13-sns-publicada.jpg", w: 1568, h: 744,
    url: `${SNS}/topic/${TOPICO}`,
    camera: [{ f: 0, cx: 784, cy: 372, z: 1 }, { f: 20, cx: 760, cy: 200, z: 1.5 }],
    destaques: [{ x: 290, y: 100, w: 400, h: 60, de: 16, ate: 90 }],
  },
  // 13 — Gmail: e-mail de teste chegou
  {
    id: "13-gmail-teste", de: 1140, dur: 50, img: "c14-gmail-lista-teste.jpg", w: 1568, h: 698,
    url: GMAIL,
    camera: [{ f: 0, cx: 760, cy: 250, z: 1.4 }],
    cursor: { pontos: [{ f: 4, x: 820, y: 300 }, { f: 30, x: 560, y: 118 }], cliques: [40] },
    destaques: [{ x: 170, y: 110, w: 1380, h: 18, de: 4, ate: 40 }],
  },
  {
    id: "13b-email-teste", de: 1190, dur: 100, img: "c15z-gmail-email-teste.png", w: 960, h: 342,
    url: GMAIL, encaixe: "conter", fundo: "#ffffff",
    camera: [{ f: 0, cx: 480, cy: 171, z: 1 }, { f: 100, cx: 300, cy: 165, z: 1.15 }],
    destaques: [{ x: 50, y: 134, w: 360, h: 62, de: 10, ate: 100 }],
  },
  // 14 — saída real do deploy.sh no CloudShell
  {
    id: "14-deploy", de: 1290, dur: 75, img: "c01-cloudshell-deploy.png", w: 1280, h: 425,
    url: `${CONSOLE}/cloudshell/home?region=us-east-1`, encaixe: "conter", fundo: "#0f1b2a",
    camera: [{ f: 0, cx: 330, cy: 115, z: 1.3 }, { f: 75, cx: 320, cy: 112, z: 1.45 }],
    destaques: [{ x: 18, y: 80, w: 600, h: 68, de: 12, ate: 75 }],
  },
  // 15 — código da Lambda 2 no console
  {
    id: "15-lambda", de: 1365, dur: 90, img: "c17z-lambda-codigo.png", w: 1280, h: 555,
    url: `${CONSOLE}/lambda/home?region=us-east-1#/functions/sompo-safe-avaliar-risco?tab=code`,
    encaixe: "conter", fundo: "#f8f8f8",
    camera: [{ f: 0, cx: 640, cy: 277, z: 1 }, { f: 24, cx: 600, cy: 420, z: 1.3 }],
    destaques: [{ x: 330, y: 388, w: 450, h: 66, de: 22, ate: 90 }],
  },
  // 16 — o fluxo no Workflow Studio: Map, Choice e SNS
  {
    id: "16-fluxo", de: 1455, dur: 225, img: "c19z-stepfunctions-grafo.png", w: 890, h: 702,
    url: `${STATES}/v2/statemachines/edit/${MAQUINA}`, encaixe: "conter", fundo: ESCURO,
    camera: [
      { f: 0, cx: 445, cy: 351, z: 1 }, { f: 22, cx: 445, cy: 250, z: 1.45 },
      { f: 108, cx: 445, cy: 250, z: 1.45 }, { f: 136, cx: 330, cy: 395, z: 1.6 },
    ],
    destaques: [
      { x: 345, y: 160, w: 199, h: 64, de: 24, ate: 108 },
      { x: 120, y: 386, w: 200, h: 78, de: 138, ate: 225 },
    ],
  },
  // 17 — acionamento manual
  {
    id: "17-iniciar", de: 1680, dur: 90, img: "c21-stepfunctions-iniciar-modal.jpg", w: 1568, h: 744,
    url: `${STATES}/statemachines/view/${MAQUINA}`,
    nitidos: [{ img: "c21z-stepfunctions-iniciar-modal.png", x: 20, y: 230, w: 784, h: 280 }],
    camera: [
      { f: 0, cx: 412, cy: 352, z: 2 }, { f: 44, cx: 412, cy: 352, z: 2 },
      { f: 62, cx: 784, cy: 372, z: 1 },
    ],
    cursor: { pontos: [{ f: 52, x: 700, y: 330 }, { f: 70, x: 1497, y: 492 }], cliques: [75] },
    destaques: [{ x: 39, y: 276, w: 766, h: 170, de: 8, ate: 44 }],
  },
  // 18 — execução em andamento e concluída
  {
    id: "18-em-execucao", de: 1770, dur: 40, img: "c22z-execucao-grafo-andamento.png", w: 850, h: 326,
    url: `${STATES}/v2/executions/details/${EXECUCAO}`, encaixe: "conter", fundo: "#161512",
    camera: [{ f: 0, cx: 425, cy: 163, z: 1 }, { f: 40, cx: 425, cy: 150, z: 1.06 }],
    destaques: [{ x: 386, y: 52, w: 80, h: 26, de: 2, ate: 40 }],
  },
  {
    id: "18b-sucesso", de: 1810, dur: 50, img: "c24z-execucao-status.png", w: 1152, h: 279,
    url: `${STATES}/v2/executions/details/${EXECUCAO}`, encaixe: "conter", fundo: "#161512",
    camera: [{ f: 0, cx: 576, cy: 140, z: 1 }, { f: 50, cx: 576, cy: 140, z: 1.05 }],
    destaques: [
      { x: 24, y: 96, w: 96, h: 26, de: 4, ate: 50 },
      { x: 1052, y: 172, w: 92, h: 22, de: 12, ate: 50 },
    ],
  },
  // 19 — seis iterações do Map
  {
    id: "19-iteracoes", de: 1860, dur: 90, img: "c25z-execucao-iteracoes-6.png", w: 1280, h: 607,
    url: `${STATES}/v2/executions/details/${EXECUCAO}`, encaixe: "conter", fundo: ESCURO,
    camera: [{ f: 0, cx: 640, cy: 303, z: 1 }, { f: 22, cx: 560, cy: 230, z: 1.3 }],
    destaques: [{ x: 356, y: 103, w: 166, h: 167, de: 18, ate: 90 }],
  },
  // 20 — iteração do TRT-03: Choice mandou para o SNS; saída com risco alto
  {
    id: "20-iteracao2", de: 1950, dur: 40, img: "c26z-execucao-grafo-it2-sns.png", w: 888, h: 608,
    url: `${STATES}/v2/executions/details/${EXECUCAO}`, encaixe: "conter", fundo: ESCURO,
    camera: [{ f: 0, cx: 444, cy: 330, z: 1.1 }],
    destaques: [{ x: 178, y: 388, w: 183, h: 40, de: 4, ate: 40 }],
  },
  {
    id: "20b-saida-alto", de: 1990, dur: 35, img: "c27z-avaliarrisco-saida-alto.png", w: 483, h: 359,
    url: `${STATES}/v2/executions/details/${EXECUCAO}`, encaixe: "conter", fundo: "#161512",
    camera: [{ f: 0, cx: 241, cy: 180, z: 0.7 }, { f: 35, cx: 220, cy: 160, z: 0.76 }],
    destaques: [{ x: 58, y: 124, w: 250, h: 58, de: 6, ate: 35 }],
  },
  // 21 — os dois alertas no Gmail
  {
    id: "21-alertas", de: 2025, dur: 75, img: "c28-gmail-lista-alertas.jpg", w: 1568, h: 698,
    url: GMAIL,
    nitidos: [{ img: "c28z-gmail-lista-alertas.png", x: 168, y: 80, w: 784, h: 180 }],
    camera: [{ f: 0, cx: 784, cy: 349, z: 1 }, { f: 18, cx: 600, cy: 160, z: 1.7 }],
    destaques: [{ x: 172, y: 129, w: 1140, h: 34, de: 16, ate: 75 }],
  },
];

export const CODIGOS = [
  {
    id: "22-codigo-python", de: 2100, dur: 180, arquivo: TRECHOS.python.arquivo,
    primeiraLinha: TRECHOS.python.de, linhas: TRECHOS.python.linhas, linguagem: "python" as const,
    destaques: [35, 36, 37], destaqueDe: 24, fonte: 30, alturaLinha: 50,
  },
  {
    id: "23-codigo-asl", de: 2280, dur: 180, arquivo: TRECHOS.asl.arquivo,
    primeiraLinha: TRECHOS.asl.de, linhas: TRECHOS.asl.linhas, linguagem: "json" as const,
    destaques: [70, 71, 84], destaqueDe: 24, fonte: 22, alturaLinha: 29,
  },
];

export const FINAL = {
  de: 2460,
  dur: 240,
  resumo: "Itens a e b funcionando no Learner Lab",
  tecnologias: ["Amazon SNS", "DynamoDB", "AWS Lambda · Python 3.12", "Step Functions · Map + Choice", "CloudShell", "AWS Academy Learner Lab"],
  grupo: [
    "João Paulo Melo Sotero · RM 570118",
    "Leonardo Viana · RM 571969",
    "Pedro Grigório · RM 570308",
    "Cauã da Silva Lima · RM 571023",
  ],
};

export const LEGENDAS: { de: number; dur: number; texto: string }[] = [
  { de: 150, dur: 150, texto: "Motor quente demais precisa de alerta rápido" },
  { de: 300, dur: 150, texto: "Objetivo: risco alto vira e-mail automático" },
  { de: 450, dur: 180, texto: "Item a: criei a assinatura por e-mail" },
  { de: 630, dur: 150, texto: "Confirmei pelo link que chegou no e-mail" },
  { de: 780, dur: 90, texto: "Assinatura confirmada no tópico" },
  { de: 870, dur: 180, texto: "Publiquei uma mensagem de teste no tópico" },
  { de: 1050, dur: 90, texto: "Publicação aceita pelo SNS" },
  { de: 1140, dur: 150, texto: "Evidência: o e-mail de teste chegou" },
  { de: 1290, dur: 75, texto: "Subi tabela, Lambdas e fluxo por script" },
  { de: 1365, dur: 90, texto: "A Lambda 2 calcula média e risco" },
  { de: 1455, dur: 112, texto: "Map: uma iteração para cada equipamento" },
  { de: 1567, dur: 113, texto: "Choice: só risco alto publica no SNS" },
  { de: 1680, dur: 90, texto: "Aciono a Step Function manualmente" },
  { de: 1770, dur: 90, texto: "Execução concluída com êxito em 1,7 s" },
  { de: 1860, dur: 90, texto: "Seis equipamentos, seis iterações do Map" },
  { de: 1950, dur: 75, texto: "TRT-03: média 108,3 °C, risco alto" },
  { de: 2025, dur: 75, texto: "Dois alertas de risco alto no e-mail" },
  { de: 2100, dur: 180, texto: "A média define o risco do trator" },
  { de: 2280, dur: 180, texto: "Só o ramo alto chama o SNS" },
];
