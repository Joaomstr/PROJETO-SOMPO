// Linha do tempo do vídeo — roteiro v3 (2700 quadros a 30 fps).
// Coordenadas no quadro de cada captura real (raw/). Cliques e setas reais: raw/marcacoes.json.
// Recortes "z" sobre a captura inteira: c16z = c16[175,268 · 784×372,4] × 1,6327;
// c21z = c21[20,230 · 785×280,6] × 1,3045; c08z = c08[168,80 · 784×220] × 1,2245.
// Contornos: 3 px, raio 8, entram em 8 quadros e somem 6 quadros antes do corte (`ate`).
import type { Plano } from "./componentes/Tela";
import { TRECHOS } from "./trechos.gerado";

const CONSOLE = "us-east-1.console.aws.amazon.com";
const SNS = `${CONSOLE}/sns/v3/home?region=us-east-1#`;
const TOPICO = "arn:aws:sns:us-east-1:683505393546:sompo-safe-alertas";
const ASSINATURA = `${TOPICO}:ab8d1dc4-ea13-470f-9964-544f44b5ba94`;
const STATES = `${CONSOLE}/states/home?region=us-east-1#`;
const MAQUINA = "arn:aws:states:us-east-1:683505393546:stateMachine:sompo-safe-monitoramento";
const EXECUCAO = "arn:aws:states:us-east-1:683505393546:execution:sompo-safe-monitoramento:acionamento-manual-01";
// Gmail: só o prefixo real até a busca (o id da conversa não foi registrado).
const GMAIL = "mail.google.com/mail/u/0/#search/from%3Asns.amazonaws.com";
const GMAIL_CONFIRMACAO = "mail.google.com/mail/u/0/#search/from%3Ano-reply%40sns.amazonaws.com";
const URL_EXECUCAO = `${STATES}/v2/executions/details/${EXECUCAO}`;
const URL_FLUXO = `${STATES}/v2/statemachines/edit/${encodeURIComponent(MAQUINA)}?referrerPage=StateMachineDetails`;
const URL_MAQUINA = `${STATES}/statemachines/view/${MAQUINA}`;
const ESCURO = "#100f0d";
const PAINEL = "#161512";

export const TITULO = {
  de: 0,
  dur: 150,
  subDe: 75,
  titulo: "Sompo Safe: monitoramento serverless na AWS",
  sub: "Trabalho FIAP · João Paulo Melo Sotero",
};

export const PLANOS: Plano[] = [
  // 1 — gancho: o alerta real de risco alto no e-mail
  {
    id: "01-alerta", de: 0, dur: 75, img: "c29z-gmail-alerta-trt03.png", w: 960, h: 282,
    url: GMAIL, encaixe: "conter", fundo: "#ffffff",
    camera: [{ f: 0, cx: 480, cy: 141, z: 1 }, { f: 75, cx: 400, cy: 150, z: 1.06 }],
    destaques: [{ x: 52, y: 162, w: 272, h: 13, de: 25, ate: 69 }],
  },
  // 2 — gancho: a execução real em que o TRT-03 passou pelo SNS
  {
    id: "02-grafo-sns", de: 75, dur: 75, img: "c26z-execucao-grafo-it2-sns.png", w: 888, h: 608,
    url: URL_EXECUCAO, encaixe: "conter", fundo: ESCURO,
    camera: [{ f: 0, cx: 444, cy: 304, z: 1 }, { f: 75, cx: 400, cy: 340, z: 1.1 }],
    destaques: [{ x: 178, y: 388, w: 183, h: 40, de: 10, ate: 69 }],
  },
  // 3 — problema: DynamoDB inteiro (usuário visível) e zoom contínuo até a coluna de temperatura;
  //     o recorte nítido c16z entra no meio do movimento; contorno só nas 3 leituras acima de 105
  {
    id: "03-dynamodb", de: 150, dur: 150, img: "c16-dynamodb-itens.jpg", w: 1568, h: 744,
    url: `${CONSOLE}/dynamodbv2/home?region=us-east-1#item-explorer?table=SompoSafeMedicoes`,
    nitidos: [{ img: "c16z-dynamodb-itens.png", x: 175, y: 268, w: 784, h: 372.4, opacidade: [[22, 0], [32, 1]] }],
    camera: [
      { f: 0, cx: 784, cy: 372, z: 1 }, { f: 12, cx: 784, cy: 372, z: 1 },
      { f: 42, cx: 488.6, cy: 427.2, z: 2.498 },
    ],
    destaques: [{ x: 627, y: 386.8, w: 34.3, h: 55.1, de: 50, ate: 144 }],
  },
  // 4 — objetivo: o fluxo inteiro
  {
    id: "04-objetivo", de: 300, dur: 150, img: "c19z-stepfunctions-grafo.png", w: 890, h: 702,
    url: URL_FLUXO, encaixe: "conter", fundo: ESCURO,
    camera: [{ f: 0, cx: 445, cy: 351, z: 1 }, { f: 150, cx: 445, cy: 351, z: 1.08 }],
  },
  // 5 — Learner Lab com AWS verde (o enquadramento já isola o alvo: sem contorno)
  {
    id: "05-learnerlab", de: 450, dur: 45, img: "c02z-learnerlab-aws-verde.png", w: 1280, h: 608,
    url: "awsacademy.instructure.com/courses/181772/modules/items/17920307", encaixe: "conter", fundo: "#ffffff",
    camera: [{ f: 0, cx: 640, cy: 304, z: 1 }, { f: 18, cx: 430, cy: 200, z: 1.5 }],
  },
  // 6 — usuário logado no console (recorte das linhas 6–150: sem a faixa clara de cima nem o aviso azul)
  {
    id: "06-usuario", de: 495, dur: 75, img: "c30z-console-usuario.png", w: 852, h: 144, imgY: 6, imgAltura: 229,
    url: `${SNS}/topic/${TOPICO}`, encaixe: "conter", fundo: ESCURO,
    destaques: [{ x: 418, y: 32, w: 398, h: 30, de: 6, ate: 69 }],
  },
  // 7 — deploy por script (aconteceu antes do item a: 20:35); um contorno só, nos 5 passos
  {
    id: "07-deploy", de: 570, dur: 105, img: "c01-cloudshell-deploy.png", w: 880, h: 200, imgLargura: 1280, imgAltura: 425,
    url: `${CONSOLE}/cloudshell/home?region=us-east-1`, encaixe: "conter", fundo: "#0f1b2a",
    cobrir: [{ x: 150, y: 0, w: 140, h: 2, cor: "#0f1b2a" }],
    camera: [{ f: 0, cx: 440, cy: 100, z: 1 }, { f: 105, cx: 420, cy: 100, z: 1.05 }],
    destaques: [{ x: 16, y: 0, w: 290, h: 70, de: 10, ate: 99 }],
  },
  // 8 — item (a): tópico sem assinatura → "Criar assinatura". A captura não mostra a seta: ela surge
  //     (5 quadros) no último ponto real do mouse (clique no X do aviso, 1513,112) e anda até o clique real.
  {
    id: "08-topico", de: 675, dur: 90, img: "c03-sns-topico-sem-assinatura.jpg", w: 1568, h: 744,
    url: `${SNS}/topic/${TOPICO}`,
    camera: [{ f: 0, cx: 784, cy: 372, z: 1 }, { f: 20, cx: 784, cy: 372, z: 1 }, { f: 38, cx: 1150, cy: 282, z: 1.32 }],
    cursor: { pontos: [{ f: 59, x: 1513, y: 112 }, { f: 73, x: 1460, y: 412 }], cliques: [80], desde: 52, surge: true },
  },
  // 9 — formulário: E-mail + endpoint → "Criar assinatura" (a seta real é coberta pelo rodapé idêntico da c06)
  {
    id: "09-formulario", de: 765, dur: 105, img: "c05-sns-assinatura-formulario.jpg", w: 1568, h: 744,
    url: `${SNS}/create-subscription`,
    cobrir: [{ x: 988, y: 712, w: 34, h: 32, img: "c06-sns-assinatura-pendente.jpg" }],
    camera: [{ f: 0, cx: 534, cy: 330, z: 1.3 }, { f: 47, cx: 534, cy: 330, z: 1.3 }, { f: 65, cx: 784, cy: 372, z: 1 }],
    cursor: { pontos: [{ f: 73, x: 999, y: 723 }, { f: 88, x: 1465, y: 690 }], cliques: [95] },
    destaques: [{ x: 54, y: 257, w: 962, h: 147, de: 6, ate: 44 }],
  },
  // 10 — e-mail de confirmação → "Confirm subscription" (c08z cobre a seta real; a animada nasce nela)
  {
    id: "10-confirmacao", de: 870, dur: 75, img: "c08-gmail-email-confirmacao.jpg", w: 1568, h: 698,
    url: GMAIL_CONFIRMACAO,
    nitidos: [{ img: "c08z-gmail-email-confirmacao-recaptura.png", x: 168, y: 80, w: 784, h: 220 }],
    camera: [{ f: 0, cx: 560, cy: 256, z: 2 }],
    cursor: { pontos: [{ f: 44, x: 527, y: 160 }, { f: 58, x: 252, y: 210 }], cliques: [65] },
  },
  // 11 — assinatura confirmada
  {
    id: "11-confirmada", de: 945, dur: 75, img: "c10-sns-assinatura-confirmada.jpg", w: 1568, h: 744,
    url: `${SNS}/subscription/${ASSINATURA}`,
    camera: [{ f: 0, cx: 784, cy: 372, z: 1 }, { f: 15, cx: 784, cy: 372, z: 1 }, { f: 33, cx: 1000, cy: 260, z: 1.3 }],
    destaques: [{ x: 934, y: 205, w: 90, h: 22, de: 30, ate: 69 }],
  },
  // 12 — publicar mensagem de teste
  {
    id: "12-publicar-corpo", de: 1020, dur: 50, img: "c12-sns-publicar-corpo.jpg", w: 1568, h: 744,
    url: `${SNS}/publish/topic/${TOPICO}`,
    camera: [{ f: 0, cx: 500, cy: 500, z: 1.3 }],
    destaques: [{ x: 55, y: 463, w: 470, h: 60, de: 6, ate: 44 }],
  },
  // 12b — mesma regra da cena 8: seta parada no último ponto real (rolagem em 1200,400) e clique real
  {
    id: "12b-publicar-botao", de: 1070, dur: 40, img: "c12b-sns-publicar-botao.jpg", w: 1568, h: 744,
    url: `${SNS}/publish/topic/${TOPICO}`,
    camera: [{ f: 0, cx: 1150, cy: 432, z: 1.3 }],
    cursor: { pontos: [{ f: 7, x: 1200, y: 400 }, { f: 20, x: 1455, y: 479 }], cliques: [27] },
  },
  {
    id: "13-publicada", de: 1110, dur: 75, img: "c13-sns-publicada.jpg", w: 1568, h: 744,
    url: `${SNS}/topic/${TOPICO}`,
    camera: [{ f: 0, cx: 700, cy: 180, z: 1.3 }],
    destaques: [{ x: 290, y: 100, w: 400, h: 60, de: 6, ate: 69 }],
  },
  // 14 — evidência: e-mail de teste (só até y = 200, sem o link de descadastro; sem contorno)
  {
    id: "14-email-teste", de: 1185, dur: 105, img: "c15z-gmail-email-teste.png", w: 960, h: 200, imgAltura: 342,
    url: GMAIL, encaixe: "conter", fundo: "#ffffff",
    camera: [{ f: 0, cx: 480, cy: 100, z: 1 }, { f: 105, cx: 420, cy: 120, z: 1.08 }],
  },
  // 15–17 — item (b): o fluxo, passo a passo, a 1,5 (1,70× o recorte); volta a 1,0 antes do corte
  {
    id: "15-fluxo", de: 1290, dur: 320, img: "c19z-stepfunctions-grafo.png", w: 890, h: 702,
    url: URL_FLUXO, encaixe: "conter", fundo: ESCURO,
    camera: [
      { f: 0, cx: 445, cy: 351, z: 1 }, { f: 10, cx: 445, cy: 351, z: 1 }, { f: 28, cx: 445, cy: 234, z: 1.5 },
      { f: 110, cx: 445, cy: 234, z: 1.5 }, { f: 128, cx: 445, cy: 270, z: 1.5 },
      { f: 220, cx: 445, cy: 270, z: 1.5 }, { f: 240, cx: 445, cy: 380, z: 1.5 },
      { f: 300, cx: 445, cy: 380, z: 1.5 }, { f: 320, cx: 445, cy: 351, z: 1 },
    ],
    destaques: [
      { x: 348, y: 92, w: 192, h: 40, de: 24, ate: 104 },
      { x: 345, y: 160, w: 199, h: 64, de: 126, ate: 214 },
      { x: 348, y: 266, w: 192, h: 41, de: 238, ate: 296 },
      { x: 123, y: 418, w: 642, h: 42, de: 246, ate: 296 },
    ],
  },
  // 18–19 — acionamento manual: c21z a 2× (nome e entrada), recuo contínuo até c21 a 1,0
  //          trocando a imagem no meio do movimento; depois a seta anda até "Iniciar execução"
  {
    id: "18-iniciar", de: 1610, dur: 90, img: "c21-stepfunctions-iniciar-modal.jpg", w: 1568, h: 744,
    url: URL_MAQUINA,
    nitidos: [{ img: "c21z-stepfunctions-iniciar-modal.png", x: 20, y: 230, w: 785, h: 280.6, opacidade: [[52, 1], [58, 0]] }],
    cobrir: [{ x: 1194, y: 596, w: 24, h: 32, cor: "#040402" }],
    camera: [
      { f: 0, cx: 342, cy: 370.3, z: 2.38 }, { f: 50, cx: 342, cy: 370.3, z: 2.435 },
      { f: 62, cx: 784, cy: 372, z: 1 },
    ],
    cursor: { pontos: [{ f: 65, x: 1202, y: 605 }, { f: 78, x: 1497, y: 492 }], cliques: [85] },
  },
  // 20–22 — execução: em andamento → concluída → status e duração
  {
    id: "20-em-execucao", de: 1700, dur: 30, img: "c22-execucao-em-andamento.jpg", w: 1568, h: 744,
    url: URL_EXECUCAO,
    camera: [{ f: 0, cx: 480, cy: 400, z: 1.3 }],
  },
  {
    id: "21-concluida", de: 1730, dur: 30, img: "c23-execucao-sucesso.jpg", w: 1568, h: 744,
    url: URL_EXECUCAO,
    camera: [{ f: 0, cx: 480, cy: 400, z: 1.3 }],
  },
  {
    id: "22-status", de: 1760, dur: 85, img: "c24z-execucao-status.png", w: 1152, h: 278, imgY: 1, imgAltura: 279,
    url: URL_EXECUCAO, encaixe: "conter", fundo: PAINEL,
    camera: [{ f: 0, cx: 576, cy: 139, z: 1 }, { f: 35, cx: 576, cy: 139, z: 1 }, { f: 50, cx: 691, cy: 139, z: 1.25 }],
    destaques: [
      { x: 12, y: 82, w: 106, h: 32, de: 3, ate: 35 },
      { x: 1050, y: 162, w: 72, h: 29, de: 50, ate: 79 },
    ],
  },
  // 23 — seis iterações do Map: push até 1,25 ancorado na lista
  {
    id: "23-iteracoes", de: 1845, dur: 75, img: "c25z-execucao-iteracoes-6.png", w: 1280, h: 607,
    url: URL_EXECUCAO, encaixe: "conter", fundo: ESCURO,
    camera: [{ f: 0, cx: 640, cy: 303.5, z: 1 }, { f: 5, cx: 640, cy: 303.5, z: 1 }, { f: 30, cx: 512, cy: 243, z: 1.25 }],
    destaques: [{ x: 356, y: 103, w: 166, h: 167, de: 10, ate: 69 }],
  },
  // 24–25 — TRT-03: Choice → SNS (sem contorno) e a saída com risco alto (um bloco, linhas 7–9)
  {
    id: "24-iteracao2", de: 1920, dur: 35, img: "c26z-execucao-grafo-it2-sns.png", w: 888, h: 608,
    url: URL_EXECUCAO, encaixe: "conter", fundo: ESCURO,
    camera: [{ f: 0, cx: 444, cy: 330, z: 1.05 }],
  },
  {
    id: "25-saida-alto", de: 1955, dur: 55, img: "c27z-avaliarrisco-saida-alto.png", w: 483, h: 359,
    url: URL_EXECUCAO, encaixe: "conter", fundo: PAINEL,
    camera: [{ f: 0, cx: 241, cy: 180, z: 0.9 }],
    destaques: [{ x: 56, y: 127, w: 240, h: 46, de: 5, ate: 49 }],
  },
  // 26 — os dois alertas no Gmail
  {
    id: "26-alertas", de: 2010, dur: 90, img: "c28z-gmail-lista-alertas.png", w: 960, h: 220,
    url: GMAIL, encaixe: "conter", fundo: "#2c2c2c",
    camera: [{ f: 0, cx: 480, cy: 110, z: 1 }, { f: 90, cx: 420, cy: 90, z: 1.05 }],
    destaques: [{ x: 8, y: 58, w: 944, h: 46, de: 8, ate: 84 }],
  },
];

export const CODIGOS = [
  {
    id: "27-codigo-python", de: 2100, dur: 180, arquivo: TRECHOS.python.arquivo,
    primeiraLinha: TRECHOS.python.de, linhas: TRECHOS.python.linhas, linguagem: "python" as const,
    destaques: [{ linhas: [35, 36, 37, 38, 39, 40], de: 25 }], fonte: 32, alturaLinha: 52,
  },
  {
    id: "28-codigo-asl", de: 2280, dur: 180, arquivo: TRECHOS.asl.arquivo,
    primeiraLinha: TRECHOS.asl.de, linhas: TRECHOS.asl.linhas, linguagem: "json" as const,
    destaques: [{ linhas: [70], de: 20 }, { linhas: [84], de: 90 }], fonte: 27, alturaLinha: 36,
  },
];

export const RESUMO = {
  de: 2460,
  dur: 120,
  resumo: "Itens (a) e (b) rodando no Learner Lab",
  tecnologias: ["Amazon SNS", "Amazon DynamoDB", "AWS Lambda · Python 3.12", "AWS Step Functions · Map + Choice"],
};

export const GRUPO = {
  de: 2580,
  dur: 120,
  titulo: "Sompo Safe · FIAP",
  grupo: [
    "João Paulo Melo Sotero · RM 570118",
    "Leonardo Viana · RM 571969",
    "Pedro Grigório · RM 570308",
    "Cauã da Silva Lima · RM 571023",
  ],
};

export const LEGENDAS: { de: number; dur: number; texto: string }[] = [
  { de: 150, dur: 150, texto: "Motor de trator acima de 105 °C: risco" },
  { de: 300, dur: 150, texto: "Objetivo: risco alto vira e-mail automático" },
  { de: 450, dur: 120, texto: "Entrei no Learner Lab como João Paulo" },
  { de: 570, dur: 105, texto: "Subi tudo por script, com dados de exemplo" },
  { de: 675, dur: 195, texto: "Item (a): criei a assinatura por e-mail" },
  { de: 870, dur: 150, texto: "Confirmei pelo link que chegou no e-mail" },
  { de: 1020, dur: 165, texto: "Publiquei uma mensagem de teste no tópico" },
  { de: 1185, dur: 105, texto: "Evidência: o e-mail de teste chegou" },
  { de: 1290, dur: 110, texto: "Item (b): Lambda 1 lê o DynamoDB" },
  { de: 1400, dur: 110, texto: "Map: uma iteração para cada equipamento" },
  { de: 1510, dur: 100, texto: "Lambda 2 calcula a média e classifica" },
  { de: 1610, dur: 120, texto: "Acionei a Step Function manualmente" },
  { de: 1730, dur: 115, texto: "Execução concluída com êxito em 1,7 s" },
  { de: 1845, dur: 75, texto: "Seis equipamentos, seis iterações do Map" },
  { de: 1920, dur: 90, texto: "TRT-03: média 108,3 °C, risco alto" },
  { de: 2010, dur: 90, texto: "Recebi os dois alertas de risco alto" },
  { de: 2100, dur: 180, texto: "A média decide: baixo, médio ou alto" },
  { de: 2280, dur: 180, texto: "Choice: só o ramo alto chama o SNS" },
];
