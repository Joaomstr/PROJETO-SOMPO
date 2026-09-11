/**
 * Solo do gêmeo digital: o que cada célula do campo É (para a textura), se a
 * máquina PODE passar por ela (navegabilidade) e quão molhada ela está (clima).
 *
 * POR QUE UM MÓDULO SÓ
 * As três perguntas saem das mesmas fontes — relevo (`alturaEm`, inclinação),
 * recorte legal do CAR (`restricaoEm`), cobertura detectada na imagem
 * (`classeCoberturaEm`) e encharcamento — e são respondidas célula a célula
 * numa única varredura. Fazer três varreduras seria pagar três vezes o
 * ponto-em-polígono do CAR, que é o custo dominante.
 *
 * O QUE ESTE MÓDULO NÃO FAZ
 * Não inventa relevo, não lê pixel de foto e não alimenta física nem o modelo
 * de risco. O splat map é ACABAMENTO: onde a fonte diz "mata", a cena pinta
 * chão de mata — mas a altura continua vindo da grade medida. A navegabilidade
 * é a única saída que carrega decisão, e ela nasce só de DADO (declive do MDE,
 * polígonos do CAR, água/construção/mata detectadas), nunca de cor de pixel
 * solta.
 *
 * Convenção de grade: célula (ix, iz) cobre x ∈ [-METADE + ix·célula, +célula),
 * idem z; centro em (ix + 0.5)·célula. Índice = iz·res + ix. +z = norte.
 */
import {
  LADO,
  METADE,
  RES,
  SEDE,
  classeCoberturaEm,
  coberturaCampo,
  encharcamentoEm,
  gradeAtual,
  inclinacaoGrausEm,
  recorteCarAtual,
  restricaoEm,
  temAguaConhecida,
  zonaEm,
} from "./terreno";

/* ------------------------------------------------------------------ */
/* Tipos                                                                */
/* ------------------------------------------------------------------ */

/** Classes de micro-textura. A ordem é a dos canais RGBA de `pesos`. */
export type ClasseSolo = "terra" | "capim" | "brita" | "mata";
export const CLASSES_SOLO: readonly ClasseSolo[] = ["terra", "capim", "brita", "mata"];

/**
 * 0 = livre · 1 = atenção · 2 = não-vai.
 *
 * Não-vai só nasce de DADO: fora do imóvel, APP e Reserva Legal (CAR), corpo
 * d'água (geofence ou zona), declive acima de 15° (MDE). Atenção é o resto:
 * declive 8–15°, solo encharcado e o que a IMAGEM sugere (mata, construção) —
 * sugestão de pixel pinta âmbar, nunca decreta vermelho.
 */
export type Navegabilidade = 0 | 1 | 2;

export type MotivoNavegabilidade =
  | "nenhum"
  | "declive"
  | "app"
  | "reserva_legal"
  | "fora_do_imovel"
  | "agua"
  | "mata"
  | "construcao"
  | "encharcado";

const MOTIVOS: readonly MotivoNavegabilidade[] = [
  "nenhum",
  "declive",
  "app",
  "reserva_legal",
  "fora_do_imovel",
  "agua",
  "mata",
  "construcao",
  "encharcado",
];

export const ROTULO_MOTIVO: Record<MotivoNavegabilidade, string> = {
  nenhum: "área operável",
  declive: "declive acima de 15°",
  app: "Área de Preservação Permanente",
  reserva_legal: "Reserva Legal",
  fora_do_imovel: "fora do imóvel",
  agua: "corpo d'água",
  mata: "mata detectada na imagem",
  construcao: "construção detectada na imagem",
  encharcado: "solo encharcado",
};

/** Cortes de inclinação para trator de pneus — os mesmos de `inclinacaoGraus` em risco.ts. */
export const DECLIVE_ATENCAO_GRAUS = 8;
export const DECLIVE_NAO_VAI_GRAUS = 15;

export interface MapaSolo {
  res: number;
  ladoM: number;
  celulaM: number;
  /** RGBA por célula: terra, capim, brita, mata — pesos 0..255, somam ~255. */
  pesos: Uint8Array;
  /** RGBA por célula: água detectada, encharcamento, navegabilidade (0/128/255), dentro do imóvel (0/255). */
  extras: Uint8Array;
  navegabilidade: Uint8Array;
  motivo: Uint8Array;
  /** Distância (m) até a célula não-vai mais próxima. 0 dentro de uma. */
  distanciaNaoVaiM: Float32Array;
  /** Fração das células do imóvel que são operáveis (livre ou atenção). */
  fracaoOperavel: number;
}

/* ------------------------------------------------------------------ */
/* Construção do mapa                                                   */
/* ------------------------------------------------------------------ */

/**
 * Resolução do mapa: nunca acima da grade de alturas, nunca abaixo de 256 e
 * mirando célula de até ~10 m — 550 m dá 256 células (2 m); 4 km dá 400
 * (10 m); 12 km bate no teto de 512 (23 m). Célula de 10 m é o que separa
 * "a máquina está a 17 m da APP" de "está a uns 40 m".
 */
const RES_MAXIMA_SOLO = 512;
const RES_MINIMA_SOLO = 256;
const CELULA_ALVO_M = 10;

interface ChaveCache {
  alturas: Float32Array;
  recorte: unknown;
  cobertura: unknown;
  lado: number;
  res: number;
  agua: boolean;
}

let cache: { chave: ChaveCache; mapa: MapaSolo } | null = null;

function chaveAtual(): ChaveCache {
  return {
    alturas: gradeAtual().alturas,
    recorte: recorteCarAtual(),
    cobertura: coberturaCampo(),
    lado: LADO,
    res: RES,
    agua: temAguaConhecida(),
  };
}

function mesmaChave(a: ChaveCache, b: ChaveCache): boolean {
  return (
    a.alturas === b.alturas &&
    a.recorte === b.recorte &&
    a.cobertura === b.cobertura &&
    a.lado === b.lado &&
    a.res === b.res &&
    a.agua === b.agua
  );
}

/** O mapa em cache, se ainda descreve o campo atual. Não constrói. */
export function mapaSoloAtual(): MapaSolo | null {
  if (!cache) return null;
  return mesmaChave(cache.chave, chaveAtual()) ? cache.mapa : null;
}

/** O mapa do campo atual — construído agora se a grade, o CAR ou a cobertura mudaram. */
export function garantirMapaSolo(): MapaSolo {
  const pronto = mapaSoloAtual();
  if (pronto) return pronto;
  const chave = chaveAtual();
  const mapa = construirMapaSolo();
  cache = { chave, mapa };
  return mapa;
}

function construirMapaSolo(): MapaSolo {
  const res = Math.min(
    RES,
    RES_MAXIMA_SOLO,
    Math.max(RES_MINIMA_SOLO, Math.ceil(LADO / CELULA_ALVO_M)),
  );
  const celula = LADO / res;
  const n = res * res;
  const pesos = new Uint8Array(n * 4);
  const extras = new Uint8Array(n * 4);
  const nav = new Uint8Array(n);
  const motivo = new Uint8Array(n);
  let operaveis = 0;
  let noImovel = 0;

  for (let iz = 0; iz < res; iz++) {
    const z = -METADE + (iz + 0.5) * celula;
    for (let ix = 0; ix < res; ix++) {
      const x = -METADE + (ix + 0.5) * celula;
      const i = iz * res + ix;

      const restricao = restricaoEm(x, z);
      const zona = zonaEm(x, z);
      const cobertura = classeCoberturaEm(x, z);
      const encharcado = encharcamentoEm(x, z);
      const inclinacao = inclinacaoGrausEm(x, z);
      const agua = cobertura === "agua" || zona === "agua";

      /* ---- textura: pesos das quatro classes ---- */
      let terra = 0;
      let capim = 0;
      let brita = 0;
      let mata = 0;
      if (agua) {
        terra = 0.3;
        capim = 0.7; // margem: o que aparece por baixo da lâmina d'água
      } else if (cobertura === "arvores" || restricao === "reserva_legal") {
        mata = 1;
      } else if (restricao === "app") {
        capim = 0.65;
        mata = 0.35; // faixa ripária: capim alto com árvores esparsas
      } else if (cobertura === "construcao" || zona === "sede" || zona === "estrada") {
        brita = 1;
      } else if (zona === "pedregulho") {
        brita = 0.6;
        terra = 0.4;
      } else if (zona === "varzea") {
        capim = 0.65;
        terra = 0.35;
      } else if (zona === "declive") {
        capim = 0.55;
        terra = 0.45;
      } else {
        // talhão: solo exposto com um pouco de restolho — as fileiras vêm da foto
        terra = 0.82;
        capim = 0.18;
      }
      pesos[i * 4] = Math.round(terra * 255);
      pesos[i * 4 + 1] = Math.round(capim * 255);
      pesos[i * 4 + 2] = Math.round(brita * 255);
      pesos[i * 4 + 3] = Math.round(mata * 255);

      /* ---- navegabilidade: a ordem é a da severidade ---- */
      let nivel: Navegabilidade = 0;
      let porque: MotivoNavegabilidade = "nenhum";
      if (restricao === "fora_do_imovel") {
        nivel = 2;
        porque = "fora_do_imovel";
      } else if (restricao === "app") {
        nivel = 2;
        porque = "app";
      } else if (restricao === "reserva_legal") {
        nivel = 2;
        porque = "reserva_legal";
      } else if (agua) {
        nivel = 2;
        porque = "agua";
      } else if (inclinacao >= DECLIVE_NAO_VAI_GRAUS) {
        nivel = 2;
        porque = "declive";
      } else if (cobertura === "construcao") {
        // Construção e mata vêm da IMAGEM (heurística de cor refinada por IA),
        // não de dado medido — `cobertura.ts` diz isso com todas as letras.
        // Uma classe heurística pode pintar "atenção", nunca decretar "não-vai":
        // o veredito duro fica só com o que é dado (CAR, água, declive medido).
        nivel = 1;
        porque = "construcao";
      } else if (cobertura === "arvores") {
        nivel = 1;
        porque = "mata";
      } else if (inclinacao >= DECLIVE_ATENCAO_GRAUS) {
        nivel = 1;
        porque = "declive";
      } else if (encharcado > 0.7) {
        nivel = 1;
        porque = "encharcado";
      }
      nav[i] = nivel;
      motivo[i] = MOTIVOS.indexOf(porque);
      const dentro = restricao !== "fora_do_imovel";
      if (dentro) {
        noImovel++;
        if (nivel < 2) operaveis++;
      }

      extras[i * 4] = agua ? 255 : 0;
      extras[i * 4 + 1] = Math.round(Math.max(0, Math.min(1, encharcado)) * 255);
      extras[i * 4 + 2] = nivel === 2 ? 255 : nivel === 1 ? 128 : 0;
      extras[i * 4 + 3] = dentro ? 255 : 0;
    }
  }

  suavizarPesos(pesos, res);

  return {
    res,
    ladoM: LADO,
    celulaM: celula,
    pesos,
    extras,
    navegabilidade: nav,
    motivo,
    distanciaNaoVaiM: distanciaAteBloqueio(nav, res, celula),
    fracaoOperavel: noImovel ? operaveis / noImovel : 1,
  };
}

/**
 * Borra os pesos numa vizinhança 3×3 para as classes se misturarem na
 * fronteira em vez de trocarem num degrau — a interpolação linear da GPU
 * já ajuda, mas uma célula de 2 m ainda é um degrau visível de perto.
 */
function suavizarPesos(pesos: Uint8Array, res: number): void {
  const copia = pesos.slice();
  for (let iz = 0; iz < res; iz++) {
    for (let ix = 0; ix < res; ix++) {
      for (let c = 0; c < 4; c++) {
        let soma = 0;
        let peso = 0;
        for (let dz = -1; dz <= 1; dz++) {
          const jz = iz + dz;
          if (jz < 0 || jz >= res) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const jx = ix + dx;
            if (jx < 0 || jx >= res) continue;
            const w = dx === 0 && dz === 0 ? 4 : dx === 0 || dz === 0 ? 2 : 1;
            soma += copia[(jz * res + jx) * 4 + c]! * w;
            peso += w;
          }
        }
        pesos[(iz * res + ix) * 4 + c] = Math.round(soma / peso);
      }
    }
  }
}

/**
 * Transformada de distância chanfrada (3-4) até a célula não-vai mais
 * próxima: duas passadas, erro < 8 % em relação à euclidiana — de sobra para
 * dizer "a 38 m de uma APP".
 */
function distanciaAteBloqueio(nav: Uint8Array, res: number, celula: number): Float32Array {
  const INF = 1e9;
  const d = new Float32Array(res * res);
  for (let i = 0; i < d.length; i++) d[i] = nav[i] === 2 ? 0 : INF;

  for (let iz = 0; iz < res; iz++) {
    for (let ix = 0; ix < res; ix++) {
      const i = iz * res + ix;
      let m = d[i]!;
      if (ix > 0) m = Math.min(m, d[i - 1]! + 3);
      if (iz > 0) {
        m = Math.min(m, d[i - res]! + 3);
        if (ix > 0) m = Math.min(m, d[i - res - 1]! + 4);
        if (ix < res - 1) m = Math.min(m, d[i - res + 1]! + 4);
      }
      d[i] = m;
    }
  }
  for (let iz = res - 1; iz >= 0; iz--) {
    for (let ix = res - 1; ix >= 0; ix--) {
      const i = iz * res + ix;
      let m = d[i]!;
      if (ix < res - 1) m = Math.min(m, d[i + 1]! + 3);
      if (iz < res - 1) {
        m = Math.min(m, d[i + res]! + 3);
        if (ix < res - 1) m = Math.min(m, d[i + res + 1]! + 4);
        if (ix > 0) m = Math.min(m, d[i + res - 1]! + 4);
      }
      d[i] = m;
    }
  }
  const escala = celula / 3;
  for (let i = 0; i < d.length; i++) d[i] = d[i]! >= INF ? 9999 : d[i]! * escala;
  return d;
}

/* ------------------------------------------------------------------ */
/* Consultas pontuais                                                   */
/* ------------------------------------------------------------------ */

function indiceDe(mapa: MapaSolo, x: number, z: number): number {
  const ix = Math.max(0, Math.min(mapa.res - 1, Math.floor((x + mapa.ladoM / 2) / mapa.celulaM)));
  const iz = Math.max(0, Math.min(mapa.res - 1, Math.floor((z + mapa.ladoM / 2) / mapa.celulaM)));
  return iz * mapa.res + ix;
}

export function navegabilidadeEm(
  x: number,
  z: number,
): { nivel: Navegabilidade; motivo: MotivoNavegabilidade } | null {
  const mapa = mapaSoloAtual();
  if (!mapa) return null;
  const i = indiceDe(mapa, x, z);
  return {
    nivel: mapa.navegabilidade[i] as Navegabilidade,
    motivo: MOTIVOS[mapa.motivo[i]!] ?? "nenhum",
  };
}

/**
 * Quão perto a máquina está de onde não pode entrar, e do quê. Devolve `null`
 * sem mapa construído (a cena ainda não montou) — a tela não inventa aviso.
 *
 * O MOTIVO só é procurado até `alcanceM`: a distância em si sai da
 * transformada (O(1)), mas achar QUAL célula bloqueada está mais perto é uma
 * varredura em anel, e para uma máquina a 3 km de tudo esse anel teria um
 * milhão de células — vezes 200 máquinas numa lista, a cada render, a aba
 * trava. Além do alcance a resposta é "longe, motivo nenhum", que é tudo que
 * a tela precisa para não mostrar aviso.
 */
export function distanciaAteNaoVaiM(
  x: number,
  z: number,
  alcanceM = 60,
): { distanciaM: number; motivo: MotivoNavegabilidade } | null {
  const mapa = mapaSoloAtual();
  if (!mapa) return null;
  const i = indiceDe(mapa, x, z);
  const dist = mapa.distanciaNaoVaiM[i]!;
  if (dist >= 9999 || dist > alcanceM) return { distanciaM: dist, motivo: "nenhum" };
  if (dist === 0) return { distanciaM: 0, motivo: MOTIVOS[mapa.motivo[i]!] ?? "nenhum" };
  // o motivo é o da célula bloqueada mais próxima: busca em anel crescente,
  // limitada ao alcance (a transformada chanfrada erra < 8 %, daí a folga)
  const ix0 = i % mapa.res;
  const iz0 = Math.floor(i / mapa.res);
  const alcance = Math.min(24, Math.ceil((dist * 1.1) / mapa.celulaM) + 1);
  let melhor = Infinity;
  let motivo: MotivoNavegabilidade = "nenhum";
  for (let dz = -alcance; dz <= alcance; dz++) {
    const iz = iz0 + dz;
    if (iz < 0 || iz >= mapa.res) continue;
    for (let dx = -alcance; dx <= alcance; dx++) {
      const ix = ix0 + dx;
      if (ix < 0 || ix >= mapa.res) continue;
      const j = iz * mapa.res + ix;
      if (mapa.navegabilidade[j] !== 2) continue;
      const dd = dx * dx + dz * dz;
      if (dd < melhor) {
        melhor = dd;
        motivo = MOTIVOS[mapa.motivo[j]!] ?? "nenhum";
      }
    }
  }
  return { distanciaM: dist, motivo };
}

/* ------------------------------------------------------------------ */
/* Rota segura (A*)                                                     */
/* ------------------------------------------------------------------ */

export interface RotaSegura {
  /** Pontos em metros locais, do ponto de partida ao destino. */
  pontos: Array<{ x: number; z: number }>;
  comprimentoM: number;
  /** Metros percorridos em células de atenção (declive 8–15°, encharcado). */
  emAtencaoM: number;
  /** Não existe caminho sem cruzar zona não-vai. */
  bloqueada: boolean;
}

/** Custo por célula: atenção pesa 3× para a rota preferir contornar. */
const CUSTO_NIVEL = [1, 3, Infinity] as const;

/**
 * Menor caminho entre dois pontos do campo que NÃO atravessa zona não-vai,
 * preferindo evitar zonas de atenção. A* em 8 vizinhos sobre a grade de
 * navegabilidade. A célula de partida é sempre permitida — a máquina já está
 * lá, e o que interessa é como ela sai.
 */
export function rotaSegura(
  origem: { x: number; z: number },
  destino: { x: number; z: number } = { x: SEDE.x, z: SEDE.z },
): RotaSegura | null {
  const mapa = mapaSoloAtual();
  if (!mapa) return null;
  const { res, celulaM, navegabilidade: nav } = mapa;
  const ini = indiceDe(mapa, origem.x, origem.z);
  let fim = indiceDe(mapa, destino.x, destino.z);
  if (nav[fim] === 2) {
    const livre = celulaLivreMaisProxima(mapa, fim);
    if (livre < 0) return { pontos: [], comprimentoM: 0, emAtencaoM: 0, bloqueada: true };
    fim = livre;
  }
  if (ini === fim) {
    return { pontos: [origem, destino], comprimentoM: 0, emAtencaoM: 0, bloqueada: false };
  }

  const g = new Float32Array(res * res).fill(Infinity);
  const veio = new Int32Array(res * res).fill(-1);
  const fechado = new Uint8Array(res * res);
  const heap = new HeapMinimo();
  const fx = fim % res;
  const fz = Math.floor(fim / res);
  const h = (i: number) => {
    const dx = Math.abs((i % res) - fx);
    const dz = Math.abs(Math.floor(i / res) - fz);
    return (Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz)) * celulaM;
  };
  g[ini] = 0;
  heap.inserir(ini, h(ini));

  let achou = false;
  while (heap.tamanho) {
    const atual = heap.extrair();
    if (fechado[atual]) continue;
    fechado[atual] = 1;
    if (atual === fim) {
      achou = true;
      break;
    }
    const ax = atual % res;
    const az = Math.floor(atual / res);
    for (let dz = -1; dz <= 1; dz++) {
      const nz = az + dz;
      if (nz < 0 || nz >= res) continue;
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dz === 0) continue;
        const nx = ax + dx;
        if (nx < 0 || nx >= res) continue;
        const viz = nz * res + nx;
        if (fechado[viz]) continue;
        const custo = CUSTO_NIVEL[nav[viz]!]!;
        if (!Number.isFinite(custo)) continue;
        // diagonal não pode "cortar" uma esquina bloqueada
        if (dx !== 0 && dz !== 0 && (nav[az * res + nx] === 2 || nav[nz * res + ax] === 2))
          continue;
        const passo = (dx !== 0 && dz !== 0 ? Math.SQRT2 : 1) * celulaM * custo;
        const tentativa = g[atual]! + passo;
        if (tentativa < g[viz]!) {
          g[viz] = tentativa;
          veio[viz] = atual;
          heap.inserir(viz, tentativa + h(viz));
        }
      }
    }
  }
  if (!achou) return { pontos: [], comprimentoM: 0, emAtencaoM: 0, bloqueada: true };

  const celulas: number[] = [];
  for (let i = fim; i >= 0; i = veio[i]!) {
    celulas.push(i);
    if (i === ini) break;
  }
  celulas.reverse();

  const centro = (i: number) => ({
    x: -mapa.ladoM / 2 + ((i % res) + 0.5) * celulaM,
    z: -mapa.ladoM / 2 + (Math.floor(i / res) + 0.5) * celulaM,
  });
  const pontos = [origem, ...celulas.slice(1, -1).map(centro), destino];
  let comprimento = 0;
  let emAtencao = 0;
  for (let k = 1; k < pontos.length; k++) {
    const a = pontos[k - 1]!;
    const b = pontos[k]!;
    const trecho = Math.hypot(b.x - a.x, b.z - a.z);
    comprimento += trecho;
    if (nav[indiceDe(mapa, b.x, b.z)] === 1) emAtencao += trecho;
  }
  return {
    pontos: simplificar(pontos),
    comprimentoM: comprimento,
    emAtencaoM: emAtencao,
    bloqueada: false,
  };
}

/** Célula não bloqueada mais próxima de `i`, em anéis crescentes; -1 se não houver perto. */
function celulaLivreMaisProxima(mapa: MapaSolo, i: number): number {
  const { res, navegabilidade: nav } = mapa;
  const ix0 = i % res;
  const iz0 = Math.floor(i / res);
  for (let r = 1; r <= 24; r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const ix = ix0 + dx;
        const iz = iz0 + dz;
        if (ix < 0 || iz < 0 || ix >= res || iz >= res) continue;
        const j = iz * res + ix;
        if (nav[j] !== 2) return j;
      }
    }
  }
  return -1;
}

/** Remove pontos colineares — uma reta de 40 células vira dois pontos. */
function simplificar(p: Array<{ x: number; z: number }>): Array<{ x: number; z: number }> {
  if (p.length <= 2) return p;
  const saida = [p[0]!];
  for (let k = 1; k < p.length - 1; k++) {
    const a = saida[saida.length - 1]!;
    const b = p[k]!;
    const c = p[k + 1]!;
    const cruz = (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
    if (Math.abs(cruz) > 1e-6) saida.push(b);
  }
  saida.push(p[p.length - 1]!);
  return saida;
}

class HeapMinimo {
  private chaves: number[] = [];
  private valores: number[] = [];
  get tamanho() {
    return this.chaves.length;
  }
  inserir(valor: number, chave: number) {
    this.chaves.push(chave);
    this.valores.push(valor);
    let i = this.chaves.length - 1;
    while (i > 0) {
      const pai = (i - 1) >> 1;
      if (this.chaves[pai]! <= this.chaves[i]!) break;
      this.trocar(i, pai);
      i = pai;
    }
  }
  extrair(): number {
    const topo = this.valores[0]!;
    const ultimoC = this.chaves.pop()!;
    const ultimoV = this.valores.pop()!;
    if (this.chaves.length) {
      this.chaves[0] = ultimoC;
      this.valores[0] = ultimoV;
      let i = 0;
      for (;;) {
        const e = i * 2 + 1;
        const d = e + 1;
        let menor = i;
        if (e < this.chaves.length && this.chaves[e]! < this.chaves[menor]!) menor = e;
        if (d < this.chaves.length && this.chaves[d]! < this.chaves[menor]!) menor = d;
        if (menor === i) break;
        this.trocar(i, menor);
        i = menor;
      }
    }
    return topo;
  }
  private trocar(a: number, b: number) {
    [this.chaves[a], this.chaves[b]] = [this.chaves[b]!, this.chaves[a]!];
    [this.valores[a], this.valores[b]] = [this.valores[b]!, this.valores[a]!];
  }
}

/* ------------------------------------------------------------------ */
/* Clima da cena                                                        */
/* ------------------------------------------------------------------ */

export interface ClimaCena {
  chuva24hMm: number;
  chuva1hMm: number;
  umidadeSoloPct: number;
  /** De onde veio o número — a tela diz isso com todas as letras. */
  fonte: "open-meteo" | "simulado" | "indisponivel";
  coletadoEm: string | null;
}

/** Chuva de 24 h que satura o encharcamento visual — a partir daí é lama e poça. */
export const CHUVA_SATURACAO_MM = 40;

let clima: ClimaCena = {
  chuva24hMm: 0,
  chuva1hMm: 0,
  umidadeSoloPct: 0,
  fonte: "indisponivel",
  coletadoEm: null,
};
const ouvintesClima = new Set<() => void>();

export function definirClimaCena(c: Partial<ClimaCena>): void {
  clima = { ...clima, ...c };
  for (const cb of [...ouvintesClima]) cb();
}

export function climaCena(): ClimaCena {
  return { ...clima };
}

/** 0..1 — quanto do encharcamento potencial vira lama e poça de fato. */
export function fatorChuva(): number {
  const f = clima.chuva24hMm / CHUVA_SATURACAO_MM;
  return Math.max(0, Math.min(1, f));
}

export function aoMudarClima(cb: () => void): () => void {
  ouvintesClima.add(cb);
  return () => {
    ouvintesClima.delete(cb);
  };
}
