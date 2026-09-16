/**
 * Terreno do campo 3D — heightfield real, gerado uma vez e amostrado depois.
 *
 * POR QUE HEIGHTFIELD E NÃO FUNÇÃO ANALÍTICA
 * A versão anterior calculava ruído a cada consulta de altura. A física agora
 * faz 4 raycasts de suspensão por passo, a 120 Hz — 480 avaliações de FBM por
 * segundo só para as rodas, mais o terreno visual. Gerar o campo uma vez num
 * Float32Array e amostrar com interpolação bilinear é o que todo motor de jogo
 * faz, e é a diferença entre 15 e 120 quadros por segundo.
 *
 * Uma única fonte de verdade: a MESMA malha que se vê é a que as rodas tocam e
 * a que o MPU6050 mede. Se fossem duas, o trator poderia parecer plano na tela
 * enquanto o sensor acusa 20° — e a demonstração perderia o sentido.
 *
 * Coordenadas: metros, origem no centro do campo, Y para cima (convenção do
 * three.js). O campo tem LADO × LADO metros.
 *
 * DUAS FONTES DE ALTURA, UMA ÚNICA INTERFACE
 * A grade pode vir de dois lugares:
 *
 *  - `procedural` — o ruído fractal deste arquivo. É o padrão, funciona sem
 *    rede, sem banco e sem arquivo nenhum, e é o que a bancada verifica.
 *  - `mde` — um Modelo Digital de Elevação real (GeoTIFF), lido em
 *    `mde.ts` e injetado por `definirGradeReal()`. É o "gêmeo" de verdade: o
 *    relevo é o da fazenda, não um relevo inventado.
 *
 * Quem consome (física, render, sensores, modelo de risco) não sabe a
 * diferença: `alturaEm`, `normalEm`, `zonaEm`, `atritoEm`… continuam com a
 * mesma assinatura e a mesma semântica nos dois modos.
 *
 * REGRA DURA: sem upload, o modo procedural é idêntico ao de sempre. Com
 * `escalaGeo === 1` toda a conversão abaixo é multiplicação/divisão por 1, que
 * em IEEE-754 é exata — os números saem bit a bit iguais aos da versão sem
 * grade real.
 */

/**
 * O recorte urbano, quando há um carregado, manda no chão sob a roda.
 *
 * `urbano.ts` não importa nada de propósito — é o que permite este import aqui
 * sem fechar ciclo de módulo. As três consultas devolvem `null` sempre que não
 * há via mapeada sob o ponto, e aí o terreno responde como sempre respondeu.
 */
import { atritoUrbanoEm, chaoPlanoDaMaquete, emViaUrbana, rugosidadeUrbanaEm } from "./urbano";

export type Fonte = "procedural" | "mde";

/**
 * Grade de alturas em uso. É o contrato entre esta frente e a integração:
 * quem troca a grade chama `definirGradeReal`, quem desenha assina
 * `aoTrocarGrade` e relê `gradeAtual()`.
 */
export interface GradeTerreno {
  fonte: Fonte;
  /** Metros de lado do campo. */
  lado: number;
  /** Amostras por lado. */
  res: number;
  /** `res*res` alturas em metros, linha-maior: índice = iz*res + ix. */
  alturas: Float32Array;
  /** Texto curto para a tela. */
  rotulo: string;
}

/** Resolução procedural histórica — a da bancada de física, imutável. */
export const RES_PROCEDURAL = 256;
/** Teto da grade fina do gêmeo (célula ~3,6 m num campo de 1,9 km). */
export const RES_MAXIMA = 512;

/**
 * Resolução do heightfield EM USO — `let`, como `LADO`: no procedural é
 * sempre 256 (bit a bit o campo de sempre, o que a bancada verifica); no modo
 * gêmeo a grade pode vir mais fina, e é isso que deixa as MEDIÇÕES da máquina
 * aparecerem — o dado de satélite não ganha nada com célula menor, mas um
 * barranco de 5 m medido pelo GPS do trator só existe se a grade o comportar.
 */
export let RES = RES_PROCEDURAL;

/**
 * Lado do campo procedural histórico: 800 m = 64 ha. Toda a geografia
 * codificada abaixo (lago, encosta, sede…) foi desenhada nesta escala, e é
 * dela que sai o fator de escala quando o campo passa a ter o tamanho real da
 * fazenda.
 */
export const LADO_REFERENCIA = 800;

/**
 * `let` e não `const` de propósito: o lado do campo muda quando a grade muda
 * (área real da fazenda ou recorte do MDE). Import ESM é ligação viva, então
 * quem importou `LADO` enxerga o valor novo sem reimportar.
 */
export let LADO = LADO_REFERENCIA;
export let METADE = LADO / 2;
export let PASSO_M = LADO / (RES - 1);

export type Zona = "talhao" | "declive" | "varzea" | "pedregulho" | "agua" | "sede" | "estrada";

/**
 * Distância devolvida quando NÃO há dado de água conhecido (modo MDE sem
 * geofence carregada). É um número grande e finito de propósito: `Infinity`
 * envenenaria qualquer média no modelo de risco, e um valor pequeno mentiria
 * dizendo que existe água perto. Quem precisa saber se o dado existe pergunta
 * a `temAguaConhecida()`.
 */
export const SEM_AGUA_M = 9999;

/* ------------------------------------------------------------------ */
/* Restrição legal do imóvel (CAR)                                     */
/* ------------------------------------------------------------------ */

/**
 * Restrição LEGAL do ponto — eixo separado da `Zona`, de propósito.
 *
 * POR QUE NÃO VIROU MAIS UM VALOR DE `Zona`
 * Duas razões, e a segunda é a que decide:
 *
 *  1. **São coisas independentes.** Um ponto pode ser encosta de 12° E estar
 *     dentro da Área de Preservação Permanente ao mesmo tempo. `Zona` responde
 *     "que chão é este", `Restricao` responde "posso entrar aqui". Espremer as
 *     duas perguntas num enum só apagaria uma das respostas — justamente a que
 *     interessa ao seguro.
 *  2. **`Zona` é contrato compartilhado e fechado.** Há `Record<Zona, …>`
 *     exaustivo em arquivos de outras frentes (`hud.tsx`,
 *     `simulador/gemeo/terreno-visual.ts`). Acrescentar membro ali quebra a
 *     compilação DELES, no meio do trabalho deles. Um eixo novo é aditivo: quem
 *     não conhece `restricaoEm` continua funcionando exatamente como antes.
 *
 * Se um dia a integração quiser fundir os dois eixos, o caminho é de três
 * linhas (um valor a mais em `Zona`, um em `ROTULO_ZONA`, um em `COR_ZONA`) e
 * pode ser feito num commit só, com todas as frentes paradas.
 */
export type Restricao = "nenhuma" | "app" | "reserva_legal" | "fora_do_imovel";

export const ROTULO_RESTRICAO: Record<Restricao, string> = {
  nenhuma: "Área operável",
  app: "Área de Preservação Permanente",
  reserva_legal: "Reserva Legal",
  fora_do_imovel: "Fora do imóvel",
};

/**
 * Recorte do imóvel vindo do CAR, já em METROS LOCAIS (+x = leste, +z = norte),
 * com a origem (0,0) no centro do imóvel.
 *
 * Cada entrada é um REGISTRO do shapefile — uma lista de anéis, não um anel
 * solto. A distinção é obrigatória: no CAR os registros se sobrepõem de
 * propósito (a mesma faixa de mata é "APP em área consolidada" e "APP de rios
 * de 10 a 50 m" ao mesmo tempo), e achatar tudo numa lista faria a regra
 * par-ímpar cancelar as sobreposições. Ver `car.ts` para a evidência medida.
 */
export interface RecorteCar {
  /** Código/recibo do imóvel, para a tela dizer de onde veio o recorte. */
  codigo: string | null;
  contorno: Array<Array<Array<[number, number]>>>;
  app: Array<Array<Array<[number, number]>>>;
  reservaLegal: Array<Array<Array<[number, number]>>>;
}

/* ------------------------------------------------------------------ */
/* Ruído                                                               */
/* ------------------------------------------------------------------ */

/** Hash determinístico — mesmo campo em toda máquina, toda sessão. */
function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Quintic: derivada contínua, sem as facetas que o smoothstep cúbico deixa. */
function suavizar(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function ruido(x: number, z: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = suavizar(x - xi);
  const zf = suavizar(z - zi);
  const a = hash2(xi, zi);
  const b = hash2(xi + 1, zi);
  const c = hash2(xi, zi + 1);
  const d = hash2(xi + 1, zi + 1);
  return (a * (1 - xf) + b * xf) * (1 - zf) + (c * (1 - xf) + d * xf) * zf;
}

/** Ruído fractal (soma de oitavas) — relevo em várias escalas ao mesmo tempo. */
function fbm(x: number, z: number, oitavas = 5): number {
  let soma = 0;
  let amp = 1;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < oitavas; i++) {
    soma += ruido(x * freq, z * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03; // levemente fora de 2, para as oitavas não alinharem o padrão
  }
  return soma / norm;
}

/** Ruído em crista — espinhaços em vez de colinas arredondadas. */
function ruidoCrista(x: number, z: number, oitavas = 4): number {
  let soma = 0;
  let amp = 1;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < oitavas; i++) {
    const n = 1 - Math.abs(ruido(x * freq, z * freq) * 2 - 1);
    soma += n * n * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return soma / norm;
}

/* ------------------------------------------------------------------ */
/* Geografia do campo procedural (espaço de referência de 800 m)       */
/* ------------------------------------------------------------------ */

/**
 * As feições procedurais vivem num espaço de referência fixo de 800 m. O campo
 * real pode ser maior ou menor; a conversão é uma semelhança geométrica —
 * posições, raios E amplitudes verticais multiplicados pelo mesmo fator. Isso
 * preserva os DECLIVES: encolher o campo sem encolher a altura da encosta
 * transformaria um morro de 12° num paredão de 25°, e o modelo de risco
 * passaria a alertar por um relevo que não existe.
 */
const LAGO_REF = { x: -210, z: 180, raio: 78 };
const CORREGO_REF = { x1: 300, z1: -340, x2: 40, z2: 320, largura: 18 };
const ENCOSTA_REF = { x: 235, z: 170, raio: 205, altura: 46 };
const PEDREGULHO_REF = { x: -235, z: -215, raio: 105 };
const VARZEA_EXTRA_REF = 55;
const SEDE_REF = { x: 0, z: -300, raio: 48 };
const ESTRADA_REF = { x1: 0, z1: -300, x2: 120, z2: 250, largura: 11 };
const NIVEL_AGUA_REF = -4.2;

/**
 * Espelhos em coordenada de MUNDO (metros do campo em uso). São objetos
 * mutáveis de propósito: minimapa, cenário 3D e a bancada importam `LAGO`,
 * `SEDE`… e precisam enxergar a feição onde ela está agora. Em modo MDE as
 * feições de posição arbitrária são zeradas (ver `aplicarFeicoesMde`).
 */
/** Lago: risco de atolamento e perda total se o trator entrar. */
export const LAGO = { ...LAGO_REF };
/** Córrego que corta o campo — a margem é a zona de risco. */
export const CORREGO = { ...CORREGO_REF };
/** Encosta: onde o risco de tombamento acontece de verdade. */
export const ENCOSTA = { ...ENCOSTA_REF };
/** Trecho pedregoso: vibração anômala no chassi. */
export const PEDREGULHO = { ...PEDREGULHO_REF };
/** Sede da fazenda: piso firme e plano, ponto de partida seguro. */
export const SEDE = { ...SEDE_REF };
/** Estrada de terra que liga a sede ao campo — piso firme, sem encharcamento. */
export const ESTRADA = { ...ESTRADA_REF };
/** Várzea encharcada em volta da água: solo sem capacidade de suporte. */
export let VARZEA_EXTRA_M = VARZEA_EXTRA_REF;
/** Nível da lâmina de água (m). Abaixo disto, a máquina está submergindo. */
export let NIVEL_AGUA = NIVEL_AGUA_REF;
/** Ponto de partida: piso firme e plano. Recalculado a cada troca de grade. */
export const PARTIDA = { x: SEDE_REF.x - 8, z: SEDE_REF.z + 22 };

function dist(ax: number, az: number, bx: number, bz: number) {
  return Math.hypot(ax - bx, az - bz);
}

/** Distância de um ponto ao eixo de um segmento (córrego, estrada). */
function distSegmento(
  x: number,
  z: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
): number {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const comp2 = dx * dx + dz * dz;
  const t = comp2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / comp2));
  return Math.hypot(x - (x1 + t * dx), z - (z1 + t * dz));
}

/* ------------------------------------------------------------------ */
/* Estado da grade                                                     */
/* ------------------------------------------------------------------ */

/** Fator de semelhança do campo procedural: LADO / 800. Em MDE vale 1. */
let escalaGeo = 1;
let fonteAtiva: Fonte = "procedural";
/** Lado desejado do campo procedural (muda com a área real da fazenda). */
let ladoProcedural = LADO_REFERENCIA;
/** Grade de alturas, gerada uma vez no primeiro acesso (ou injetada pelo MDE). */
let grade: Float32Array | null = null;
let rotuloGrade = rotuloProcedural();

/** Estatística do relevo real — só existe em modo MDE. */
interface EstatisticaRelevo {
  min: number;
  max: number;
  /** Percentil 15 das alturas: o teto das baixadas. */
  p15: number;
  /** p15 − min, a faixa vertical onde a água se acumula. */
  faixaBaixada: number;
}
let estatistica: EstatisticaRelevo | null = null;

/**
 * Corpos d'água REAIS do recorte, em metros locais (mesmo referencial do
 * campo). Vêm das geofences da fazenda (Overpass, tela /fazendas), convertidas
 * de [lat,lon] para x/z. Enquanto estiver vazio em modo MDE, o campo declara
 * que não conhece água — nunca finge que não existe água por perto.
 */
let aguaReal: Array<Array<[number, number]>> = [];

/**
 * Recorte legal do imóvel (CAR). Só existe em modo MDE; no procedural é sempre
 * `null`, e é isso que garante o modo procedural intacto — `restricaoEm`
 * devolve "nenhuma" sem tocar em nada e `limitarAoImovel` vira exatamente o
 * `limitarAoCampo` de sempre.
 */
let recorteCar: RecorteCar | null = null;
/** Fração do quadrado do campo que é de fato operável. Calculada na troca. */
let fracaoOperavel = 1;

const ouvintes = new Set<() => void>();

function rotuloProcedural(): string {
  return `Campo procedural · ${Math.round(ladoProcedural)} m de lado`;
}

function notificar(): void {
  for (const cb of [...ouvintes]) cb();
}

/**
 * Assina a troca de grade. Devolve o cancelador.
 * Quem reconstrói a cena 3D é a integração, assinando aqui.
 */
export function aoTrocarGrade(cb: () => void): () => void {
  ouvintes.add(cb);
  return () => {
    ouvintes.delete(cb);
  };
}

/** Grade em uso. `alturas` é o buffer vivo — não escreva nele. */
export function gradeAtual(): GradeTerreno {
  return { fonte: fonteAtiva, lado: LADO, res: RES, alturas: garantirGrade(), rotulo: rotuloGrade };
}

/** Há dado de água (lago procedural ou geofence real) neste campo? */
export function temAguaConhecida(): boolean {
  return fonteAtiva === "procedural" || aguaReal.length > 0;
}

function aplicarLado(lado: number): void {
  LADO = lado;
  METADE = lado / 2;
  PASSO_M = lado / (RES - 1);
  escalaGeo = fonteAtiva === "procedural" ? lado / LADO_REFERENCIA : 1;
}

/** Reposiciona as feições procedurais no campo em uso (semelhança de razão k). */
function aplicarFeicoesProcedurais(): void {
  const k = escalaGeo;
  LAGO.x = LAGO_REF.x * k;
  LAGO.z = LAGO_REF.z * k;
  LAGO.raio = LAGO_REF.raio * k;
  CORREGO.x1 = CORREGO_REF.x1 * k;
  CORREGO.z1 = CORREGO_REF.z1 * k;
  CORREGO.x2 = CORREGO_REF.x2 * k;
  CORREGO.z2 = CORREGO_REF.z2 * k;
  CORREGO.largura = CORREGO_REF.largura * k;
  ENCOSTA.x = ENCOSTA_REF.x * k;
  ENCOSTA.z = ENCOSTA_REF.z * k;
  ENCOSTA.raio = ENCOSTA_REF.raio * k;
  ENCOSTA.altura = ENCOSTA_REF.altura * k;
  PEDREGULHO.x = PEDREGULHO_REF.x * k;
  PEDREGULHO.z = PEDREGULHO_REF.z * k;
  PEDREGULHO.raio = PEDREGULHO_REF.raio * k;
  SEDE.x = SEDE_REF.x * k;
  SEDE.z = SEDE_REF.z * k;
  SEDE.raio = SEDE_REF.raio * k;
  ESTRADA.x1 = ESTRADA_REF.x1 * k;
  ESTRADA.z1 = ESTRADA_REF.z1 * k;
  ESTRADA.x2 = ESTRADA_REF.x2 * k;
  ESTRADA.z2 = ESTRADA_REF.z2 * k;
  ESTRADA.largura = ESTRADA_REF.largura * k;
  VARZEA_EXTRA_M = VARZEA_EXTRA_REF * k;
  NIVEL_AGUA = NIVEL_AGUA_REF * k;
  PARTIDA.x = (SEDE_REF.x - 8) * k;
  PARTIDA.z = (SEDE_REF.z + 22) * k;
}

/**
 * O que acontece com as feições codificadas quando o relevo passa a ser real.
 *
 * O lago, o córrego, a encosta, o pedregulho e a estrada foram DESENHADOS em
 * posições arbitrárias de um campo inventado. Mantê-los sobre um MDE real
 * produziria a pior coisa possível num gêmeo digital: um lago sintético
 * boiando no meio do relevo verdadeiro, com o modelo de risco alertando sobre
 * uma água que não existe naquela fazenda. Então eles somem — raio e largura
 * zerados, o que também apaga a geometria correspondente no cenário 3D.
 *
 * O que sobrevive é o que É DERIVÁVEL do relevo real:
 *  - declive → sai da própria inclinação do MDE (`zonaEm` → "declive");
 *  - rugosidade → resíduo do micro-relevo em torno do plano local;
 *  - encharcamento → baixada plana (onde a água de fato se acumula) e margem
 *    de corpo d'água real, quando houver geofence carregada;
 *  - água → SOMENTE de geofence real (Overpass, tela /fazendas). Sem ela o
 *    campo declara `temAguaConhecida() === false` em vez de fingir campo seco.
 *
 * A sede é o único ponto fixo que continua fazendo sentido: a origem (0,0) do
 * campo É a coordenada cadastrada da fazenda — é ela que `localParaLatLon`
 * usa como âncora da telemetria. Então em modo MDE a sede vai para a origem,
 * que é onde ela realmente está.
 */
function aplicarFeicoesMde(): void {
  LAGO.raio = 0;
  CORREGO.largura = 0;
  CORREGO.x1 = 0;
  CORREGO.z1 = 0;
  CORREGO.x2 = 0;
  CORREGO.z2 = 0;
  ENCOSTA.raio = 0;
  ENCOSTA.altura = 0;
  PEDREGULHO.raio = 0;
  ESTRADA.largura = 0;
  ESTRADA.x1 = 0;
  ESTRADA.z1 = 0;
  ESTRADA.x2 = 0;
  ESTRADA.z2 = 0;
  SEDE.x = 0;
  SEDE.z = 0;
  SEDE.raio = Math.max(20, LADO * 0.06);
  VARZEA_EXTRA_M = VARZEA_EXTRA_REF * (LADO / LADO_REFERENCIA);
  const e = estatistica;
  if (aguaReal.length && e) {
    // Lâmina no nível da cota mais baixa dentro dos polígonos de água reais.
    NIVEL_AGUA = nivelDaAguaReal(e);
  } else if (e) {
    // Sem água conhecida: a lâmina fica abaixo de todo o terreno, e nenhuma
    // consulta devolve "agua" por acidente.
    NIVEL_AGUA = e.min - 2;
  }
}

/* ------------------------------------------------------------------ */
/* Heightfield procedural                                              */
/* ------------------------------------------------------------------ */

/** Distância ao córrego, no espaço de referência. */
function distCorregoRef(xr: number, zr: number): number {
  return distSegmento(xr, zr, CORREGO_REF.x1, CORREGO_REF.z1, CORREGO_REF.x2, CORREGO_REF.z2);
}

/** Distância à estrada, no espaço de referência. */
function distEstradaRef(xr: number, zr: number): number {
  return distSegmento(xr, zr, ESTRADA_REF.x1, ESTRADA_REF.z1, ESTRADA_REF.x2, ESTRADA_REF.z2);
}

function distAguaRef(xr: number, zr: number): number {
  const dLago = dist(xr, zr, LAGO_REF.x, LAGO_REF.z) - LAGO_REF.raio;
  const dCorrego = distCorregoRef(xr, zr) - CORREGO_REF.largura / 2;
  return Math.max(0, Math.min(dLago, dCorrego));
}

function fatorEncostaRef(xr: number, zr: number): number {
  const d = dist(xr, zr, ENCOSTA_REF.x, ENCOSTA_REF.z);
  if (d >= ENCOSTA_REF.raio) return 0;
  return suavizar(1 - d / ENCOSTA_REF.raio);
}

/**
 * Altura bruta em metros, no espaço de referência de 800 m. Só roda durante a
 * geração do campo — o resto do sistema consulta `alturaEm`, que interpola a
 * grade já pronta.
 */
function alturaBrutaRef(x: number, z: number): number {
  let y = 0;

  // Encosta principal, com cristas para não virar uma cúpula lisa.
  const fe = fatorEncostaRef(x, z);
  if (fe > 0) {
    y += fe * ENCOSTA_REF.altura * (0.72 + ruidoCrista(x / 130, z / 130) * 0.5);
  }

  // Relevo de fundo em três escalas: ondulação larga, média e textura de arado.
  y += (fbm(x / 260, z / 260, 4) - 0.5) * 13;
  y += (fbm(x / 85, z / 85, 3) - 0.5) * 3.6;
  y += (ruido(x / 22, z / 22) - 0.5) * 0.9;

  // Pedregulho: alta frequência, baixa amplitude. É vibração, não inclinação.
  const dPedra = dist(x, z, PEDREGULHO_REF.x, PEDREGULHO_REF.z);
  if (dPedra < PEDREGULHO_REF.raio) {
    const i = suavizar(1 - dPedra / PEDREGULHO_REF.raio);
    y += (ruido(x * 0.9, z * 0.9) - 0.5) * 2.9 * i;
    y += (ruido(x * 2.7, z * 2.7) - 0.5) * 1.1 * i;
  }

  // A água fica numa depressão e a margem desce até ela.
  const dAgua = distAguaRef(x, z);
  if (dAgua < 46) {
    const t = 1 - dAgua / 46;
    y -= t * t * 11.5;
  }
  // Dentro da água o leito continua descendo — atolar tem fundo.
  if (dAgua <= 0.01) y = Math.min(y, NIVEL_AGUA_REF - 1.6);

  // Estrada: aterrada e aplainada, um pouco acima do talhão.
  const dEstrada = distEstradaRef(x, z);
  if (dEstrada < ESTRADA_REF.largura) {
    const t = suavizar(1 - dEstrada / ESTRADA_REF.largura);
    y = y * (1 - t * 0.82) + 1.1 * t;
  }

  // Sede aplainada — ponto de partida previsível.
  const dSede = dist(x, z, SEDE_REF.x, SEDE_REF.z);
  if (dSede < SEDE_REF.raio) {
    const t = suavizar(1 - dSede / SEDE_REF.raio);
    y = y * (1 - t);
  }

  return y;
}

function gerarProcedural(): Float32Array {
  const g = new Float32Array(RES * RES);
  const k = escalaGeo;
  for (let iz = 0; iz < RES; iz++) {
    const z = -METADE + iz * PASSO_M;
    for (let ix = 0; ix < RES; ix++) {
      const x = -METADE + ix * PASSO_M;
      // Semelhança geométrica: amostra no espaço de referência e devolve a
      // altura na mesma razão. Com k = 1 isso é `alturaBrutaRef(x, z)`.
      g[iz * RES + ix] = alturaBrutaRef(x / k, z / k) * k;
    }
  }
  return g;
}

function garantirGrade(): Float32Array {
  if (grade) return grade;
  grade = gerarProcedural();
  return grade;
}

/**
 * Altura do terreno em metros, por interpolação bilinear da grade.
 * É a função que a física e o render compartilham.
 */
export function alturaEm(x: number, z: number): number {
  // MAQUETE: com quarteirão urbano carregado, o chão é PLANO, por decisão e por
  // código — não por linha de banco. O prédio é volume extrudado do contorno;
  // se o relevo por baixo tivesse os mesmos prédios (LiDAR MDS) ou uma ladeira
  // de 40 m, cada bloco nasceria enterrado de um lado e flutuando do outro.
  // Como TUDO lê a altura daqui — chão, rua, prédio e a pose da máquina — um
  // único retorno mantém os quatro no mesmo plano. Fora do urbano nada muda.
  // A cena pré-montada (cena-pronta.ts) é a exceção declarada: o quarteirão dela
  // diz em `relevoDaCena` que veio casado com o relevo medido, e o chão é o LiDAR.
  if (chaoPlanoDaMaquete()) return 0;
  const g = garantirGrade();
  const fx = (x + METADE) / PASSO_M;
  const fz = (z + METADE) / PASSO_M;
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  // Fora do campo: devolve a borda, para a física não cair num buraco de NaN.
  if (ix < 0 || iz < 0 || ix >= RES - 1 || iz >= RES - 1) {
    const cx = Math.max(0, Math.min(RES - 1, ix));
    const cz = Math.max(0, Math.min(RES - 1, iz));
    return g[cz * RES + cx]! * fatorExagero;
  }
  const tx = fx - ix;
  const tz = fz - iz;
  const h00 = g[iz * RES + ix]!;
  const h10 = g[iz * RES + ix + 1]!;
  const h01 = g[(iz + 1) * RES + ix]!;
  const h11 = g[(iz + 1) * RES + ix + 1]!;
  // Multiplicar por 1 é exato em IEEE-754: com exagero desligado, o número é
  // bit a bit o de sempre — a regra dura do procedural continua valendo.
  const interpolada =
    ((h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz) * fatorExagero;
  // Micro-relevo do modo gêmeo: ±8 cm de textura determinística ABAIXO da
  // resolução do dado — solo real não é plástico esticado, e é isto que o
  // chassi (e o MPU6050 simulado) sente ao rolar. Nunca no procedural, que já
  // tem a própria rugosidade e é o campo imutável da bancada.
  if (fonteAtiva === "mde") {
    return interpolada + (ruido(x * 0.85, z * 0.85) - 0.5) * 0.16;
  }
  return interpolada;
}

/* ------------------------------------------------------------------ */
/* Exagero vertical                                                    */
/* ------------------------------------------------------------------ */

/**
 * Exagero VERTICAL do relevo — recurso clássico de visualização de terreno
 * (todo GIS tem), para o morro que o dado de ~30 m suaviza voltar a parecer
 * morro. Aplica-se na única fonte de altura, então A FÍSICA ACOMPANHA: com
 * 2×, a inclinação que o trator sente e o MPU6050 mede também dobra — a tela
 * avisa isso. Padrão 1× = dado cru.
 */
let fatorExagero = 1;
/**
 * Padrão do modo gêmeo: 2× — compensa o achatamento do dado de 30 m sem
 * inventar risco (3× transformaria encosta de 15° em quase 40° na física).
 * A escolha manual do operador vira o novo padrão da sessão.
 */
let exageroPadraoMde = 2;

export function definirExageroRelevo(fator: number): void {
  const v = Math.max(1, Math.min(3, fator));
  exageroPadraoMde = v;
  if (v === fatorExagero) return;
  fatorExagero = v;
  notificar();
}

export function exageroRelevo(): number {
  return fatorExagero;
}

/**
 * Normal do terreno (vetor unitário para cima da superfície).
 * A suspensão precisa dela para saber em que direção a roda é empurrada.
 */
export function normalEm(x: number, z: number): [number, number, number] {
  const p = PASSO_M;
  const hL = alturaEm(x - p, z);
  const hR = alturaEm(x + p, z);
  const hD = alturaEm(x, z - p);
  const hU = alturaEm(x, z + p);
  const nx = hL - hR;
  const nz = hD - hU;
  const ny = 2 * p;
  const inv = 1 / Math.hypot(nx, ny, nz);
  return [nx * inv, ny * inv, nz * inv];
}

/** Inclinação do terreno em graus. */
export function inclinacaoGrausEm(x: number, z: number): number {
  const [, ny] = normalEm(x, z);
  return (Math.acos(Math.max(-1, Math.min(1, ny))) * 180) / Math.PI;
}

/* ------------------------------------------------------------------ */
/* Água                                                                */
/* ------------------------------------------------------------------ */

/** Distância até a água real mais próxima. Zero = dentro do polígono. */
function distAguaRealM(x: number, z: number): number {
  let melhor = SEM_AGUA_M;
  for (const poligono of aguaReal) {
    if (poligono.length < 3) continue;
    if (dentroDoPoligono(x, z, poligono)) return 0;
    for (let i = 0; i < poligono.length; i++) {
      const a = poligono[i]!;
      const b = poligono[(i + 1) % poligono.length]!;
      const d = distSegmento(x, z, a[0], a[1], b[0], b[1]);
      if (d < melhor) melhor = d;
    }
  }
  return melhor;
}

/**
 * Caixa envolvente de cada anel, calculada uma vez e guardada pela identidade
 * do array: o teste par-ímpar, que percorre TODOS os vértices, só roda para
 * pontos que caem dentro da caixa. Numa grade de 512² sobre um CAR de
 * milhares de vértices é a diferença entre segundos e milissegundos — e o
 * resultado é idêntico, porque fora da caixa o ponto está fora do anel.
 */
const caixasDeAnel = new WeakMap<
  Array<[number, number]>,
  { xMin: number; xMax: number; zMin: number; zMax: number }
>();

function caixaDoAnel(p: Array<[number, number]>) {
  let c = caixasDeAnel.get(p);
  if (!c) {
    c = { xMin: Infinity, xMax: -Infinity, zMin: Infinity, zMax: -Infinity };
    for (const [px, pz] of p) {
      if (px < c.xMin) c.xMin = px;
      if (px > c.xMax) c.xMax = px;
      if (pz < c.zMin) c.zMin = pz;
      if (pz > c.zMax) c.zMax = pz;
    }
    caixasDeAnel.set(p, c);
  }
  return c;
}

function dentroDoPoligono(x: number, z: number, p: Array<[number, number]>): boolean {
  const c = caixaDoAnel(p);
  if (x < c.xMin || x > c.xMax || z < c.zMin || z > c.zMax) return false;
  let dentro = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, zi] = p[i]!;
    const [xj, zj] = p[j]!;
    const cruza = zi > z !== zj > z;
    if (cruza && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) dentro = !dentro;
  }
  return dentro;
}

/** Cota mais baixa coberta pelos polígonos de água — vira a lâmina. */
function nivelDaAguaReal(e: EstatisticaRelevo): number {
  let menor = Number.POSITIVE_INFINITY;
  const passo = Math.max(1, Math.floor(RES / 64));
  for (let iz = 0; iz < RES; iz += passo) {
    const z = -METADE + iz * PASSO_M;
    for (let ix = 0; ix < RES; ix += passo) {
      const x = -METADE + ix * PASSO_M;
      if (distAguaRealM(x, z) === 0) {
        const h = grade![iz * RES + ix]!;
        if (h < menor) menor = h;
      }
    }
  }
  return Number.isFinite(menor) ? menor : e.min - 2;
}

/**
 * Corpos d'água reais do recorte, em metros locais (+x = leste, +z = norte).
 * Vêm das geofences da fazenda. Chamar com lista vazia volta a declarar
 * "água desconhecida" no modo MDE.
 */
export function definirAguaReal(poligonos: Array<Array<[number, number]>>): void {
  aguaReal = poligonos.filter((p) => p.length >= 3);
  if (fonteAtiva === "mde") {
    aplicarFeicoesMde();
    notificar();
  }
}

/** Distância até a lâmina de água mais próxima. Zero = dentro da água. */
export function distanciaAguaM(x: number, z: number): number {
  if (fonteAtiva === "mde") return aguaReal.length ? distAguaRealM(x, z) : SEM_AGUA_M;
  return escalaGeo * distAguaRef(x / escalaGeo, z / escalaGeo);
}

export function distanciaCorrego(x: number, z: number) {
  if (fonteAtiva === "mde") return SEM_AGUA_M;
  return escalaGeo * distCorregoRef(x / escalaGeo, z / escalaGeo);
}

export function distanciaEstrada(x: number, z: number) {
  // Em MDE não há traçado de estrada conhecido — nenhum ponto é "estrada".
  if (fonteAtiva === "mde") return SEM_AGUA_M;
  return escalaGeo * distEstradaRef(x / escalaGeo, z / escalaGeo);
}

/* ------------------------------------------------------------------ */
/* Materiais do solo                                                   */
/* ------------------------------------------------------------------ */

/**
 * Micro-relevo do MDE: resíduo da altura em relação ao plano local.
 *
 * Um MDE de 30 m (SRTM, TOPODATA) não enxerga pedra solta — e o valor baixo
 * que sai daqui é justamente essa verdade, não um bug. Onde o dado é mais
 * fino (LiDAR, drone) o resíduo aparece e a rugosidade sobe sozinha.
 */
function rugosidadeMde(x: number, z: number): number {
  const p = PASSO_M;
  const h = alturaEm(x, z);
  const vizinhos =
    (alturaEm(x - p, z) + alturaEm(x + p, z) + alturaEm(x, z - p) + alturaEm(x, z + p)) / 4;
  return Math.min(1, 0.08 + Math.abs(h - vizinhos) / 0.6);
}

/** Aspereza local (0..1) — o que sacode o chassi sem inclinar a máquina. */
export function rugosidadeEm(x: number, z: number): number {
  if (fonteAtiva === "mde") {
    // Aqui mora a razão de o pavimento entrar na física e não só no desenho:
    // paralelepípedo segura o pneu tão bem quanto asfalto e sacode o chassi seis
    // vezes mais. Como é a sacudida que o MPU6050 mede, igualar os dois apagaria
    // da simulação justamente o sinal que o rastreador existe para capturar.
    const asp = rugosidadeUrbanaEm(x, z);
    if (asp !== null) return asp;
    return rugosidadeMde(x, z);
  }
  const xr = x / escalaGeo;
  const zr = z / escalaGeo;
  if (distEstradaRef(xr, zr) < ESTRADA_REF.largura * 0.8) return 0.05; // estrada é lisa
  const dPedra = dist(xr, zr, PEDREGULHO_REF.x, PEDREGULHO_REF.z);
  const base = 0.1 + ruido(xr / 9, zr / 9) * 0.14;
  if (dPedra >= PEDREGULHO_REF.raio) return Math.min(1, base);
  return Math.min(1, base + suavizar(1 - dPedra / PEDREGULHO_REF.raio) * 0.85);
}

/**
 * Encharcamento derivado do relevo real: água parada quer baixada E terreno
 * plano. Um fundo de vale plano alaga; a mesma cota numa encosta escorre.
 * Onde existe geofence de água, a margem manda (é dado observado, não modelo).
 */
function encharcamentoMde(x: number, z: number): number {
  let porMargem = 0;
  if (aguaReal.length) {
    const d = distAguaRealM(x, z);
    if (d < VARZEA_EXTRA_M) porMargem = suavizar(1 - d / VARZEA_EXTRA_M);
  }
  const e = estatistica;
  if (!e || e.faixaBaixada <= 0) return porMargem;
  const baixada = Math.max(0, Math.min(1, (e.p15 - alturaEm(x, z)) / e.faixaBaixada));
  const plano = Math.max(0, Math.min(1, 1 - inclinacaoGrausEm(x, z) / 6));
  return Math.max(porMargem, suavizar(baixada) * plano);
}

/** Solo encharcado (0..1): reduz tração, aumenta esforço do motor e risco de atolar. */
export function encharcamentoEm(x: number, z: number): number {
  if (fonteAtiva === "mde") return encharcamentoMde(x, z);
  const xr = x / escalaGeo;
  const zr = z / escalaGeo;
  if (distEstradaRef(xr, zr) < ESTRADA_REF.largura * 0.8) return 0; // estrada drena
  const dAgua = distAguaRef(xr, zr);
  if (dAgua > VARZEA_EXTRA_REF) return 0;
  return suavizar(1 - dAgua / VARZEA_EXTRA_REF);
}

/**
 * Coeficiente de atrito disponível no ponto.
 *
 * É o número que decide se o trator sobe a encosta ou patina até atolar. Terra
 * firme segura bem; lama de várzea quase não segura; pedra segura muito e por
 * isso transmite todo o solavanco ao chassi.
 */
export function atritoEm(x: number, z: number): number {
  if (fonteAtiva === "mde") {
    // Pavimento mapeado ganha do chão: numa rua, o que segura o pneu é a
    // superfície da via, não o solo que existiria embaixo dela. O fator de
    // molhado é bem menor que o do solo (0,25 contra 0,82) porque via drena —
    // asfalto molhado perde parte do atrito, não quase todo, e é essa diferença
    // que separa "escorregou na curva" de "atolou".
    const urbano = atritoUrbanoEm(x, z);
    if (urbano !== null) return Math.max(0.16, urbano * (1 - encharcamentoMde(x, z) * 0.25));
    const molhadoReal = encharcamentoMde(x, z);
    // Mesma lei do procedural, só que a "pedra" vem do micro-relevo medido.
    const baseReal = 0.92 + rugosidadeMde(x, z) * 0.22;
    return Math.max(0.16, baseReal * (1 - molhadoReal * 0.82));
  }
  const xr = x / escalaGeo;
  const zr = z / escalaGeo;
  if (distEstradaRef(xr, zr) < ESTRADA_REF.largura * 0.8) return 1.05;
  const molhado = encharcamentoEm(x, z);
  const dPedra = dist(xr, zr, PEDREGULHO_REF.x, PEDREGULHO_REF.z);
  const pedra = dPedra < PEDREGULHO_REF.raio ? suavizar(1 - dPedra / PEDREGULHO_REF.raio) : 0;
  const base = 0.92 + pedra * 0.22;
  // Lama: cai rápido. Com 100% de encharcamento sobra ~18% do atrito.
  return Math.max(0.16, base * (1 - molhado * 0.82));
}

/**
 * Resistência ao rolamento: quanto o solo consome de tração mesmo sem a roda
 * derrapar. Lama e areia solta cobram torque só para atravessar.
 */
export function rolamentoEm(x: number, z: number): number {
  if (fonteAtiva === "mde") {
    // Via pavimentada quase não cobra torque só para atravessar — o mesmo 0,018
    // do trecho de estrada do terreno procedural. Sem superfície conhecida a
    // via ainda é mais firme que talhão, mas não tanto quanto asfalto.
    const asp = rugosidadeUrbanaEm(x, z);
    if (asp !== null) return 0.018 + asp * 0.06;
    if (emViaUrbana(x, z)) return 0.04;
    return 0.055 + encharcamentoMde(x, z) * 0.22;
  }
  const xr = x / escalaGeo;
  const zr = z / escalaGeo;
  if (distEstradaRef(xr, zr) < ESTRADA_REF.largura * 0.8) return 0.018;
  const molhado = encharcamentoEm(x, z);
  return 0.055 + molhado * 0.22;
}

export function zonaEm(x: number, z: number): Zona {
  if (alturaEm(x, z) <= NIVEL_AGUA && distanciaAguaM(x, z) <= 0.5) return "agua";
  if (fonteAtiva === "mde") {
    // Via mapeada é estrada, ponto — antes de qualquer leitura do relevo. Uma
    // avenida em rampa continua sendo avenida, e chamá-la de "declive" mandaria
    // para a tela um aviso de tombamento onde há só ladeira asfaltada.
    if (emViaUrbana(x, z)) return "estrada";
    if (dist(x, z, SEDE.x, SEDE.z) < SEDE.raio) return "sede";
    if (encharcamentoMde(x, z) > 0.45) return "varzea";
    if (rugosidadeMde(x, z) > 0.6) return "pedregulho";
    // "Declive" deixa de ser um círculo desenhado e passa a ser o que o
    // relevo real mostra: inclinação acima do limiar de risco de tombamento.
    if (inclinacaoGrausEm(x, z) > 8) return "declive";
    return "talhao";
  }
  const xr = x / escalaGeo;
  const zr = z / escalaGeo;
  if (dist(xr, zr, SEDE_REF.x, SEDE_REF.z) < SEDE_REF.raio) return "sede";
  if (distEstradaRef(xr, zr) < ESTRADA_REF.largura * 0.8) return "estrada";
  if (encharcamentoEm(x, z) > 0.45) return "varzea";
  if (dist(xr, zr, PEDREGULHO_REF.x, PEDREGULHO_REF.z) < PEDREGULHO_REF.raio) return "pedregulho";
  if (fatorEncostaRef(xr, zr) > 0.25) return "declive";
  return "talhao";
}

/* ------------------------------------------------------------------ */
/* Máscara do imóvel e restrição legal                                 */
/* ------------------------------------------------------------------ */

/**
 * Ponto dentro de UM registro do shapefile.
 *
 * A regra par-ímpar é acumulada sobre TODOS os anéis do registro, e não anel a
 * anel: é assim que buraco funciona sem precisar saber qual anel é externo e
 * qual é buraco. Um ponto dentro do contorno externo e dentro de um buraco
 * cruza um número par de bordas, e o resultado sai "fora" sozinho.
 */
function dentroDoRegistro(x: number, z: number, registro: Array<Array<[number, number]>>): boolean {
  let dentro = false;
  for (const anel of registro) {
    for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
      const [xi, zi] = anel[i]!;
      const [xj, zj] = anel[j]!;
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) dentro = !dentro;
    }
  }
  return dentro;
}

/** União entre registros: basta estar dentro de um. */
function dentroDeAlgum(
  x: number,
  z: number,
  registros: Array<Array<Array<[number, number]>>>,
): boolean {
  for (const r of registros) if (dentroDoRegistro(x, z, r)) return true;
  return false;
}

/** Ponto mais próximo na borda de um conjunto de registros, e a distância. */
function maisPertoDaBorda(
  x: number,
  z: number,
  registros: Array<Array<Array<[number, number]>>>,
): { x: number; z: number; d: number } {
  let melhor = { x, z, d: Infinity };
  for (const registro of registros) {
    for (const anel of registro) {
      for (let i = 0; i < anel.length; i++) {
        const a = anel[i]!;
        const b = anel[(i + 1) % anel.length]!;
        const dx = b[0] - a[0];
        const dz = b[1] - a[1];
        const comp2 = dx * dx + dz * dz;
        const t =
          comp2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / comp2));
        const qx = a[0] + t * dx;
        const qz = a[1] + t * dz;
        const d = Math.hypot(x - qx, z - qz);
        if (d < melhor.d) melhor = { x: qx, z: qz, d };
      }
    }
  }
  return melhor;
}

/**
 * Define (ou apaga) o recorte legal do imóvel, em metros locais.
 *
 * Só faz sentido em modo MDE: o campo procedural é um relevo inventado e não
 * tem imóvel nenhum para recortar. Chamar com `null` volta ao campo quadrado
 * inteiro operável.
 */
export function definirRecorteCar(r: RecorteCar | null): void {
  recorteCar = r && r.contorno.length ? r : null;
  recalcularFracaoOperavel();
  if (fonteAtiva === "mde") derivarPartidaMde();
  notificar();
}

/** Recorte legal em uso, ou `null` quando o campo é o quadrado inteiro. */
export function recorteCarAtual(): RecorteCar | null {
  return recorteCar;
}

/** O campo conhece o contorno real do imóvel? */
export function temContornoConhecido(): boolean {
  return recorteCar !== null;
}

/**
 * Fração do quadrado do campo que é área operável — dentro do imóvel e fora de
 * APP e Reserva Legal. Vale 1 quando não há recorte.
 */
export function fracaoOperavelDoCampo(): number {
  return fracaoOperavel;
}

/* ------------------------------------------------------------------ */
/* Máscara rasterizada do recorte                                      */
/* ------------------------------------------------------------------ */

/**
 * O recorte do CAR, pintado UMA vez numa grade de bits: o teste ponto-em-
 * polígono percorre todos os vértices do contorno, e um CAR grande tem
 * milhares; a grade de solo, a malha do simulador e a fração operável
 * consultam centenas de milhares de pontos a cada reconstrução. Multiplicar
 * os dois é o que travava a aba numa fazenda de 12 km.
 *
 * A varredura por linha aplica a MESMA regra par-ímpar de `dentroDoRegistro`
 * (XOR entre os anéis de um registro, OR entre registros), então o resultado
 * é o do teste exato para todo centro de célula — a única diferença é a
 * resolução: 1024 células no lado dão 0,5 m num campo de 550 m e 12 m num de
 * 12 km, e a divisa legal não é mais precisa que o MDE de 30 m que a sustenta.
 *
 * `limitarAoImovel` (o empurrão da física na divisa) continua com o teste
 * exato: é uma consulta por passo, para uma máquina, e ali o metro importa.
 */
const RES_MASCARA = 1024;
const BIT_CONTORNO = 1;
const BIT_APP = 2;
const BIT_RESERVA = 4;

let mascara: Uint8Array | null = null;
let mascaraRecorte: RecorteCar | null = null;
let mascaraLado = 0;

function pintarRegistros(
  destino: Uint8Array,
  registros: Array<Array<Array<[number, number]>>>,
  bit: number,
): void {
  const celula = LADO / RES_MASCARA;
  const cruzamentos: number[] = [];
  for (const registro of registros) {
    for (let iz = 0; iz < RES_MASCARA; iz++) {
      const z = -METADE + (iz + 0.5) * celula;
      cruzamentos.length = 0;
      for (const anel of registro) {
        for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
          const [xi, zi] = anel[i]!;
          const [xj, zj] = anel[j]!;
          // A mesma condição meio-aberta de `dentroDoRegistro`.
          if (zi > z !== zj > z) cruzamentos.push(((xj - xi) * (z - zi)) / (zj - zi) + xi);
        }
      }
      if (cruzamentos.length < 2) continue;
      cruzamentos.sort((a, b) => a - b);
      // Entre o cruzamento 0 e o 1 está dentro, entre o 1 e o 2 fora, e assim
      // por diante — par-ímpar. Célula conta pelo centro.
      for (let k = 0; k + 1 < cruzamentos.length; k += 2) {
        const ini = Math.max(0, Math.ceil((cruzamentos[k]! + METADE) / celula - 0.5));
        const fim = Math.min(
          RES_MASCARA - 1,
          Math.ceil((cruzamentos[k + 1]! + METADE) / celula - 0.5) - 1,
        );
        for (let ix = ini; ix <= fim; ix++) destino[iz * RES_MASCARA + ix]! |= bit;
      }
    }
  }
}

function garantirMascara(): Uint8Array {
  if (mascara && mascaraRecorte === recorteCar && mascaraLado === LADO) return mascara;
  const m = new Uint8Array(RES_MASCARA * RES_MASCARA);
  if (recorteCar) {
    pintarRegistros(m, recorteCar.contorno, BIT_CONTORNO);
    pintarRegistros(m, recorteCar.app, BIT_APP);
    pintarRegistros(m, recorteCar.reservaLegal, BIT_RESERVA);
  }
  mascara = m;
  mascaraRecorte = recorteCar;
  mascaraLado = LADO;
  return m;
}

function bitsDaMascara(x: number, z: number): number {
  const m = garantirMascara();
  const celula = LADO / RES_MASCARA;
  const ix = Math.max(0, Math.min(RES_MASCARA - 1, Math.floor((x + METADE) / celula)));
  const iz = Math.max(0, Math.min(RES_MASCARA - 1, Math.floor((z + METADE) / celula)));
  return m[iz * RES_MASCARA + ix]!;
}

/** O ponto está dentro do contorno do imóvel? Sem recorte, o campo todo é o imóvel. */
export function dentroDoImovel(x: number, z: number): boolean {
  if (!recorteCar) return true;
  return (bitsDaMascara(x, z) & BIT_CONTORNO) !== 0;
}

/**
 * Restrição legal do ponto.
 *
 * APP vem antes de Reserva Legal porque as duas se sobrepõem no CAR e a APP é
 * a mais restritiva das duas: ela é faixa de proteção de curso d'água, encosta
 * ou topo de morro por força de lei federal, e é onde a máquina definitivamente
 * não deveria estar.
 */
export function restricaoEm(x: number, z: number): Restricao {
  if (!recorteCar) return "nenhuma";
  const bits = bitsDaMascara(x, z);
  if (!(bits & BIT_CONTORNO)) return "fora_do_imovel";
  if (bits & BIT_APP) return "app";
  if (bits & BIT_RESERVA) return "reserva_legal";
  return "nenhuma";
}

/**
 * Mantém a máquina dentro do IMÓVEL, e não só dentro do quadrado.
 *
 * Sem recorte devolve exatamente `limitarAoCampo` nos dois eixos — mesma conta,
 * mesmo resultado, bit a bit. Com recorte, um ponto fora do contorno é puxado
 * para o ponto mais próximo da divisa e empurrado um passo para dentro; se nem
 * assim cair dentro (contorno muito fino), fica na divisa, que é o
 * comportamento honesto: melhor parar na cerca do que atravessar.
 *
 * Não substitui `limitarAoCampo` — que continua com a mesma assinatura e a
 * mesma semântica para quem já o usa.
 */
export function limitarAoImovel(x: number, z: number): { x: number; z: number } {
  const cx = limitarAoCampo(x);
  const cz = limitarAoCampo(z);
  if (!recorteCar || dentroDeAlgum(cx, cz, recorteCar.contorno)) return { x: cx, z: cz };
  const q = maisPertoDaBorda(cx, cz, recorteCar.contorno);
  if (!Number.isFinite(q.d)) return { x: cx, z: cz };
  const passo = Math.max(1, PASSO_M * 0.5);
  const comp = Math.hypot(q.x - cx, q.z - cz) || 1;
  const dentroX = q.x + ((q.x - cx) / comp) * passo;
  const dentroZ = q.z + ((q.z - cz) / comp) * passo;
  if (dentroDeAlgum(dentroX, dentroZ, recorteCar.contorno)) {
    return { x: limitarAoCampo(dentroX), z: limitarAoCampo(dentroZ) };
  }
  return { x: limitarAoCampo(q.x), z: limitarAoCampo(q.z) };
}

function recalcularFracaoOperavel(): void {
  if (!recorteCar) {
    fracaoOperavel = 1;
    return;
  }
  const passo = Math.max(1, Math.floor(RES / 96));
  let operavel = 0;
  let total = 0;
  for (let iz = 0; iz < RES; iz += passo) {
    const z = -METADE + iz * PASSO_M;
    for (let ix = 0; ix < RES; ix += passo) {
      const x = -METADE + ix * PASSO_M;
      total++;
      if (restricaoEm(x, z) === "nenhuma") operavel++;
    }
  }
  fracaoOperavel = total ? operavel / total : 1;
}

export const ROTULO_ZONA: Record<Zona, string> = {
  talhao: "Talhão",
  declive: "Encosta",
  varzea: "Várzea encharcada",
  pedregulho: "Trecho pedregoso",
  agua: "Dentro da água",
  sede: "Sede da fazenda",
  estrada: "Estrada de serviço",
};

/** Mantém o trator dentro do campo. */
export function limitarAoCampo(v: number): number {
  // 12 m de margem no campo de 800 m; proporcional em campos menores.
  const margem = Math.min(12, LADO * 0.015);
  return Math.max(-METADE + margem, Math.min(METADE - margem, v));
}

/* ------------------------------------------------------------------ */
/* Troca de grade                                                      */
/* ------------------------------------------------------------------ */

/** Reamostra uma grade quadrada de `de`×`de` para `para`×`para` (bilinear). */
function reamostrar(fonte: Float32Array, de: number, para: number): Float32Array {
  const saida = new Float32Array(para * para);
  for (let jz = 0; jz < para; jz++) {
    const fz = (jz * (de - 1)) / (para - 1);
    const z0 = Math.min(de - 2, Math.floor(fz));
    const tz = fz - z0;
    for (let jx = 0; jx < para; jx++) {
      const fx = (jx * (de - 1)) / (para - 1);
      const x0 = Math.min(de - 2, Math.floor(fx));
      const tx = fx - x0;
      const h00 = fonte[z0 * de + x0]!;
      const h10 = fonte[z0 * de + x0 + 1]!;
      const h01 = fonte[(z0 + 1) * de + x0]!;
      const h11 = fonte[(z0 + 1) * de + x0 + 1]!;
      saida[jz * para + jx] =
        (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
    }
  }
  return saida;
}

function calcularEstatistica(g: Float32Array): EstatisticaRelevo {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < g.length; i++) {
    const v = g[i]!;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const ordenado = Float32Array.from(g).sort();
  const p15 = ordenado[Math.floor(ordenado.length * 0.15)] ?? min;
  return { min, max, p15, faixaBaixada: Math.max(0, p15 - min) };
}

/**
 * Ponto de nascimento da máquina no relevo real.
 *
 * Não dá para usar a sede codificada: no MDE ela não existe como piso
 * aplainado. Então procura-se o trecho mais plano e menos acidentado perto da
 * origem (que é a coordenada cadastrada da fazenda). Sem isso a máquina nasce
 * dentro de um barranco e a demonstração começa capotada.
 */
function derivarPartidaMde(): void {
  const alcance = Math.max(PASSO_M * 6, METADE * 0.35);
  const passo = Math.max(1, Math.floor(RES / 64));
  let melhorX = 0;
  let melhorZ = 0;
  let melhorCusto = Infinity;
  for (let iz = 1; iz < RES - 1; iz += passo) {
    const z = -METADE + iz * PASSO_M;
    if (Math.abs(z) > alcance) continue;
    for (let ix = 1; ix < RES - 1; ix += passo) {
      const x = -METADE + ix * PASSO_M;
      if (Math.abs(x) > alcance) continue;
      const custo =
        inclinacaoGrausEm(x, z) +
        rugosidadeMde(x, z) * 4 +
        encharcamentoMde(x, z) * 12 +
        (Math.hypot(x, z) / alcance) * 2;
      if (custo < melhorCusto) {
        melhorCusto = custo;
        melhorX = x;
        melhorZ = z;
      }
    }
  }
  PARTIDA.x = melhorX;
  PARTIDA.z = melhorZ;
}

/**
 * Troca a grade em uso por uma vinda de elevação real.
 *
 * As alturas são COPIADAS (nada de alias com o buffer do chamador) e
 * centradas na cota média: um MDE traz cota absoluta (500 m acima do nível do
 * mar), e o mundo do simulador trabalha em torno de Y = 0. Centrar preserva
 * todo o relevo e todos os declives — só desloca a referência.
 */
export function definirGradeReal(g: GradeTerreno): void {
  if (!g || !(g.alturas instanceof Float32Array)) {
    throw new Error("Grade inválida: `alturas` precisa ser um Float32Array.");
  }
  const resEntrada = Math.floor(g.res);
  if (!(resEntrada >= 2) || g.alturas.length < resEntrada * resEntrada) {
    throw new Error(`Grade inválida: res=${g.res} não bate com ${g.alturas.length} alturas.`);
  }
  if (!Number.isFinite(g.lado) || g.lado <= 0) {
    throw new Error(`Grade inválida: lado=${g.lado} m.`);
  }

  // A resolução da grade recebida É ADOTADA (com teto): reamostrar para
  // baixo jogaria fora exatamente o detalhe que a grade fina existe para ter.
  const resAlvo = Math.min(RES_MAXIMA, Math.max(64, resEntrada));
  const alturas =
    resEntrada === resAlvo
      ? Float32Array.from(g.alturas.subarray(0, resAlvo * resAlvo))
      : reamostrar(g.alturas, resEntrada, resAlvo);
  RES = resAlvo;

  let soma = 0;
  for (let i = 0; i < alturas.length; i++) {
    const v = alturas[i]!;
    if (!Number.isFinite(v)) throw new Error("Grade inválida: altura não numérica no MDE.");
    soma += v;
  }
  const media = soma / alturas.length;
  for (let i = 0; i < alturas.length; i++) alturas[i] = alturas[i]! - media;

  fonteAtiva = "mde";
  fatorExagero = exageroPadraoMde;
  grade = alturas;
  rotuloGrade = g.rotulo || `MDE · ${Math.round(g.lado)} m de lado`;
  aplicarLado(g.lado);
  estatistica = calcularEstatistica(alturas);
  aplicarFeicoesMde();
  derivarPartidaMde();
  notificar();
}

/** Volta ao relevo procedural — o padrão, que nunca depende de arquivo nenhum. */
export function voltarAoProcedural(): void {
  fonteAtiva = "procedural";
  fatorExagero = 1; // o campo procedural é sempre o de sempre
  RES = RES_PROCEDURAL;
  grade = null;
  estatistica = null;
  aguaReal = [];
  texturaSateliteAtual = null;
  coberturaAtual = null;
  recorteCar = null;
  aplicarLado(ladoProcedural);
  aplicarFeicoesProcedurais();
  rotuloGrade = rotuloProcedural();
  notificar();
}

/* ------------------------------------------------------------------ */
/* Textura de satélite                                                 */
/* ------------------------------------------------------------------ */

/**
 * Imagem real de satélite drapejada sobre o campo, quando houver.
 *
 * O dado mora aqui — e não na cena — pela mesma razão da grade: as DUAS cenas
 * (simulador dirigível e gêmeo da frota) precisam mostrar o mesmo chão. A
 * imagem cobre exatamente o quadrado local [-METADE, +METADE]²: u=0 na borda
 * oeste, v=0 na borda SUL (linha de baixo da imagem), casando com a convenção
 * de UV do three.js (v cresce para cima = norte).
 */
export interface TexturaSatelite {
  /** `data:` URL (JPEG/PNG) pronta para virar `THREE.Texture`. */
  dataUrl: string;
  /** A imagem SEM as pinturas de camada — base para repintar nos filtros. */
  dataUrlOriginal?: string;
  /** Lado do campo (m) no momento da captura — se o lado mudar, ela expira. */
  ladoM: number;
  zoom: number;
  resolucaoM: number;
  tiles: number;
  atribuicao: string;
  /** Amostra reduzida da imagem (RGBA, linha 0 = norte) para classificação. */
  celulas?: { res: number; rgba: Uint8ClampedArray };
  /**
   * `"foto"` (padrão) é imagem de satélite: o chão ganha micro-textura de solo
   * tingida por ela. `"mapa"` é um desenho (ruas, quadras, telhados) de uma
   * cena pré-montada: vai drapejado como está, sem torrão nem brita por cima —
   * asfalto com textura de terra seria afirmar um solo que não existe ali.
   */
  estilo?: "foto" | "mapa";
}

let texturaSateliteAtual: TexturaSatelite | null = null;
let texturaVisivel = true;

/**
 * Define (ou limpa) a imagem de satélite. `avisar: false` segura a
 * notificação para quem vai trocar a grade logo em seguida — uma
 * reconstrução de cena, não duas.
 */
export function definirTexturaSatelite(t: TexturaSatelite | null, avisar = true): void {
  texturaSateliteAtual = t;
  if (t) texturaVisivel = true;
  if (avisar) notificar();
}

/**
 * Liga/desliga a FOTO sem perder a imagem baixada: com ela desligada o chão
 * volta à pintura por zonas, e religar não custa nenhum tile novo. As
 * árvores/construções detectadas não dependem disto.
 */
export function definirFotoVisivel(visivel: boolean): void {
  if (texturaVisivel === visivel) return;
  texturaVisivel = visivel;
  notificar();
}

export function fotoVisivel(): boolean {
  return texturaVisivel;
}

/** A textura mesmo quando oculta — para o refino por IA reusar a imagem. */
export function texturaSateliteMesmoOculta(): TexturaSatelite | null {
  if (!texturaSateliteAtual) return null;
  if (Math.abs(texturaSateliteAtual.ladoM - LADO) > 1) return null;
  return texturaSateliteAtual;
}

/** A textura ainda existe (mesmo oculta)? Para a tela saber se o toggle cabe. */
export function temTexturaSatelite(): boolean {
  return texturaSateliteAtual != null && Math.abs(texturaSateliteAtual.ladoM - LADO) <= 1;
}

/** Imagem de satélite em uso, se cobrir o lado atual do campo. */
export function texturaSatelite(): TexturaSatelite | null {
  if (!texturaSateliteAtual || !texturaVisivel) return null;
  // Lado divergente = imagem de outro recorte; melhor chão liso que chão errado.
  if (Math.abs(texturaSateliteAtual.ladoM - LADO) > 1) return null;
  return texturaSateliteAtual;
}

/* ------------------------------------------------------------------ */
/* Cobertura 3D do campo (árvores, construções, água detectadas)       */
/* ------------------------------------------------------------------ */

/**
 * O que a imagem de satélite REVELA sobre o campo, promovido a volume 3D:
 * mata vira árvore de verdade, telhado vira construção, rio vira lâmina de
 * água — cada um NO PONTO em que a fotografia o mostra. A classificação
 * (`cobertura.ts`) é heurística de cor e diz isso com todas as letras no
 * rótulo; ela nunca alimenta física nem risco, só a cena.
 */
export type ClasseCobertura3d = "arvores" | "construcao" | "agua";

export interface CoberturaCampo {
  /** Lado do campo no momento da classificação — divergiu, expirou. */
  ladoM: number;
  /** Grade de classes `res × res`, MESMA convenção da grade de alturas:
   *  índice = iz*res + ix, com x = -METADE + ix*célula e z = -METADE + iz*célula. */
  res: number;
  /** 0 = nada · 1 = árvores · 2 = construção · 3 = água. */
  classes: Uint8Array;
  celulaM: number;
  arvores: Array<{ x: number; z: number; escala: number }>;
  construcoes: Array<{ x: number; z: number; larguraM: number; profundidadeM: number }>;
  /** Centros de célula com água detectada. */
  agua: Array<{ x: number; z: number }>;
  origem: string;
}

let coberturaAtual: CoberturaCampo | null = null;

export function definirCobertura(c: CoberturaCampo | null, avisar = true): void {
  coberturaAtual = c;
  if (avisar) notificar();
}

export function coberturaCampo(): CoberturaCampo | null {
  if (!coberturaAtual) return null;
  if (Math.abs(coberturaAtual.ladoM - LADO) > 1) return null;
  return coberturaAtual;
}

/* ------------------------------------------------------------------ */
/* Visibilidade das camadas (filtros do gêmeo)                         */
/* ------------------------------------------------------------------ */

/**
 * O que o operador escolheu ver — os filtros do gêmeo. Tudo ligado por
 * padrão; as cenas e a pintura do chão respeitam. Fica aqui (e não na tela)
 * pela mesma razão de sempre: as DUAS cenas têm que concordar.
 */
export interface VisibilidadeCamadas {
  contorno: boolean;
  app: boolean;
  reservaLegal: boolean;
  arvores: boolean;
  construcoes: boolean;
  agua: boolean;
  /** Onde a máquina pode ir (verde), vai com atenção (âmbar) ou não vai (vermelho). Ver `solo.ts`. */
  navegabilidade: boolean;
}

const visibilidade: VisibilidadeCamadas = {
  contorno: true,
  app: true,
  reservaLegal: true,
  arvores: true,
  construcoes: true,
  agua: true,
  // Desligada por padrão: é uma leitura analítica por cima do chão real, e o
  // primeiro olhar deve ser para a fazenda como ela é.
  navegabilidade: false,
};

/** SILENCIOSO de propósito: quem alterna decide quando notificar (a pintura
 *  do chão é assíncrona e deve entrar no MESMO redesenho). */
export function definirCamadaVisivel(chave: keyof VisibilidadeCamadas, visivel: boolean): void {
  visibilidade[chave] = visivel;
}

export function visibilidadeCamadas(): VisibilidadeCamadas {
  return { ...visibilidade };
}

/** Notificação manual — para quem alterou camadas sem trocar textura. */
export function notificarCamadas(): void {
  notificar();
}

/** Classe de cobertura no ponto, ou `null` fora dela / sem cobertura. */
export function classeCoberturaEm(x: number, z: number): ClasseCobertura3d | null {
  const c = coberturaCampo();
  if (!c) return null;
  const ix = Math.floor((x + METADE) / c.celulaM);
  const iz = Math.floor((z + METADE) / c.celulaM);
  if (ix < 0 || iz < 0 || ix >= c.res || iz >= c.res) return null;
  const v = c.classes[iz * c.res + ix];
  return v === 1 ? "arvores" : v === 2 ? "construcao" : v === 3 ? "agua" : null;
}

/**
 * Lado do campo (m) correspondente a uma área em hectares.
 * 1 ha = 10 000 m², então 64 ha = 800 m de lado — exatamente o campo histórico.
 */
export function ladoDaArea(areaHa: number): number {
  if (!Number.isFinite(areaHa) || areaHa <= 0) return LADO_REFERENCIA;
  // Limites de sanidade, os mesmos de `car.ts`: abaixo de 200 m o campo não
  // comporta a máquina com margem; acima de 12 km a célula da grade de 512
  // passa de 23 m e a fonte de elevação (~30 m) deixa de acompanhar.
  return Math.max(200, Math.min(12000, Math.sqrt(areaHa * 10_000)));
}

/**
 * Ajusta o campo à área real da fazenda (`Fazenda.areaHa`). Vale para os dois
 * modos: no procedural o relevo inteiro é reescalado por semelhança; no MDE o
 * lado só muda se ainda não houver recorte real definido (o recorte manda,
 * porque ele tem escala geográfica própria).
 */
export function ajustarCampoAArea(areaHa: number): void {
  const lado = ladoDaArea(areaHa);
  ladoProcedural = lado;
  if (fonteAtiva !== "procedural" || lado === LADO) return;
  grade = null;
  aplicarLado(lado);
  aplicarFeicoesProcedurais();
  rotuloGrade = rotuloProcedural();
  notificar();
}

/* ------------------------------------------------------------------ */
/* Próximo passo documentado: elevação automática por lat/lon          */
/* ------------------------------------------------------------------ */

/**
 * CAMINHO AUTOMÁTICO (ainda não implementado, de propósito).
 *
 * Hoje o MDE entra por upload. O passo seguinte é uma server function
 * `buscarElevacaoReal({ lat, lon, ladoM })` em `terreno.functions.ts`, no
 * mesmo padrão que `mapa.functions.ts` usa com a Overpass: autenticada por
 * `requireSupabaseAuth`, com timeout, e devolvendo `degradado: true` com
 * motivo em vez de fingir sucesso quando a fonte externa cai.
 *
 * Ela montaria a grade RES×RES a partir do `lat`/`lon` da própria `Fazenda`,
 * sem o operador precisar achar um GeoTIFF. Candidatos avaliados:
 *
 *  - **OpenTopoData** (recomendado) — self-hostável, expõe vários conjuntos
 *    pelo mesmo contrato, incluindo SRTM 30 m e Copernicus GLO-30, com
 *    cobertura integral do Brasil. A instância pública limita a 100 pontos por
 *    chamada e 1 chamada/s, o que dá ~10 min para uma grade 256×256 — então em
 *    produção ela roda self-hospedada (contêiner + tiles), e aí não há limite.
 *  - **Open-Elevation** — mesma ideia, API mais simples, porém instância
 *    pública instável e sem SLA; serve de reserva.
 *  - **TOPODATA (INPE)** — SRTM refinado para 30 m especificamente para o
 *    Brasil, gratuito e de licença aberta, mas distribuído em GeoTIFF por
 *    folha, sem API de ponto. É a melhor fonte para o upload manual desta
 *    tela, não para consulta automática.
 *
 * Recomendação: OpenTopoData self-hospedado com Copernicus GLO-30 (30 m,
 * cobertura global, licença aberta), caindo para a instância pública em
 * demonstração e para o upload manual quando nenhuma das duas responder.
 */
