/**
 * Recorte urbano do gêmeo 3D: quarteirão real de rua, vindo do OpenStreetMap.
 *
 * POR QUE NÃO GOOGLE EARTH ENGINE
 * Foi a primeira ideia e não serve, por três motivos independentes. O Earth
 * Engine é análise raster — imagem, MDE, índice de vegetação; malha de
 * edificação não existe no catálogo dele. O que na Google daria prédio é o
 * Photorealistic 3D Tiles, que é outro produto, exige chave e faturamento e
 * proíbe em licença o cache e o derivado — que é exatamente o que "importar
 * para a cena" significa. E o próprio Earth Engine cobra de uso comercial:
 * seguradora não se enquadra no gratuito de pesquisa.
 *
 * O critério do projeto já estava escrito em `satelite.ts` e em
 * `elevacao.functions.ts`: fonte sem chave e sem cadastro, "requisito, não
 * conveniência". O OSM atende, e de quebra a Overpass já estava integrada
 * (`buscarCorposDeAguaOverpass`, em ambiente.functions.ts).
 *
 * A COBERTURA MEDIDA, E NÃO SUPOSTA
 * Num recorte de ~550 × 800 m na Avenida Paulista a Overpass devolveu 481
 * edificações, 465 delas com `height` em metros — 97%. É alto porque a
 * própria Prefeitura importou as edificações no OSM. As vias saíram 294, com
 * `surface` em 78% delas.
 *
 * O QUE ISTO MUDA NA FÍSICA, E NÃO SÓ NA TELA
 * `surface` vira atrito de verdade em `atritoEm()`: asfalto, paralelepípedo e
 * chão batido deixam de ser a mesma coisa debaixo da roda. Prédio vira
 * obstáculo com colisão. Se fosse só cenário, o gêmeo mentiria do mesmo jeito
 * que mentiria um terreno plano com foto de relevo por cima.
 *
 * ALTURA AUSENTE NUNCA VIRA ALTURA INVENTADA EM SILÊNCIO
 * Sem `height` e sem `building:levels`, o prédio entra com altura de referência
 * e `alturaMedida: false`. A tela mostra os dois grupos separados — a mesma
 * regra de "0 bar é emergência, não silêncio" que vale no resto do projeto.
 *
 * Puro: recebe dados, devolve dados. Sem rede e sem `window` — quem busca é
 * `urbano.busca.ts` (no navegador), e é isso que permite conferir tudo em
 * `bun run verificar`.
 *
 * SEM NENHUM IMPORT, E ISSO É DELIBERADO
 * `terreno.ts` precisa perguntar a este módulo qual o atrito sob a roda. Se
 * daqui saísse um import de `sensores.ts` — que é onde mora a projeção —
 * fecharia o ciclo terreno → urbano → sensores → terreno. Ciclo de módulo
 * costuma sobreviver em ESM e morrer no empacotador, num erro que aparece só
 * em produção. Por isso `montarQuarteirao` RECEBE a projeção em vez de
 * importá-la: quem chama passa a `latLonParaLocal` de sensores.ts, que
 * continua sendo a única projeção do projeto.
 */

// `constantes.ts` só importa um TIPO de `tipos.ts`, que o compilador apaga —
// então este import não reintroduz o ciclo que o cabeçalho acima descreve.
import { criarRandom } from "../constantes";

/** A projeção do projeto: `latLonParaLocal` de sensores.ts. Não há outra. */
export type Projecao = (
  lat: number,
  lon: number,
  latCentro: number,
  lonCentro: number,
) => { x: number; z: number };

/* ------------------------------------------------------------------ */
/* O que a Overpass devolve                                            */
/* ------------------------------------------------------------------ */

/** Via ou relação do OSM com geometria completa (`out geom`). */
export interface ElementoOSM {
  type?: string;
  id?: number;
  tags?: Record<string, string>;
  geometry?: Array<{ lat: number; lon: number }>;
  /** Nós (`natural=tree`) trazem a posição direto, sem `geometry`. */
  lat?: number;
  lon?: number;
}

export interface RecorteBruto {
  predios: ElementoOSM[];
  vias: ElementoOSM[];
  /** Nós `natural=tree`: árvore mapeada uma a uma, com posição real. */
  arvores?: ElementoOSM[];
  /** Polígonos de parque, bosque e mata — viram árvores espalhadas dentro. */
  matas?: ElementoOSM[];
}

/* ------------------------------------------------------------------ */
/* O que a cena consome                                                */
/* ------------------------------------------------------------------ */

export interface Predio {
  /** Contorno em metros locais (+x = leste, +z = norte), fechado implicitamente. */
  anel: Array<[number, number]>;
  alturaM: number;
  /** false quando a altura saiu do valor de referência, não do dado. */
  alturaMedida: boolean;
  /** Como a altura foi obtida — aparece na tela, para o operador julgar o dado. */
  origemAltura: "height" | "building:levels" | "referencia" | "lidar";
  nome: string | null;
}

export type TipoVia = "arterial" | "local" | "servico" | "pedestre";

export interface Via {
  /** Eixo da via em metros locais. Duas ou mais posições. */
  eixo: Array<[number, number]>;
  larguraM: number;
  /** false quando a largura veio de `lanes` ou do padrão da classe, não de `width`. */
  larguraMedida: boolean;
  tipo: TipoVia;
  /** Valor cru da tag `surface`, ou null. Guardado para a tela dizer a fonte. */
  superficie: string | null;
  /**
   * Atrito da superfície, na MESMA escala de `atritoEm()` do terreno.
   * `null` quando `surface` não veio ou não é reconhecida: aí o terreno decide,
   * em vez de este módulo chutar um número plausível.
   */
  atrito: number | null;
  nome: string | null;
}

export interface Arvore {
  /** Metros locais. */
  x: number;
  z: number;
  /** Raio da copa e altura total, em metros. */
  raioM: number;
  alturaM: number;
  /**
   * `true` quando o OSM marcou ESTA árvore (`natural=tree`); `false` quando ela
   * foi espalhada dentro de um polígono de parque ou mata.
   *
   * A distinção segue a mesma regra do prédio: a cena pinta a espalhada mais
   * apagada, para ninguém olhar um parque e concluir que cada tronco ali foi
   * levantado em campo.
   */
  medida: boolean;
}

export interface Quarteirao {
  predios: Predio[];
  vias: Via[];
  arvores: Arvore[];
  /** Centro do recorte, que é a origem do sistema local. */
  centro: { lat: number; lon: number };
  /** Lado do recorte em metros — o campo precisa caber nele. */
  ladoM: number;
  fonte: string;
  coletadoEm: string;
  /**
   * Como o relevo carregado junto com este recorte se relaciona com os prédios.
   *
   * Uma cena pré-montada (`cena-pronta.ts`) chega com grade e quarteirão
   * casados: `"terreno"` diz que a grade é só o chão e os prédios devem ser
   * extrudados por cima; `"superficie"` diz que a grade já traz os volumes
   * (LiDAR MDS) e só as vias devem ser desenhadas. Ausente, vale a regra
   * antiga de `cidade.ts`, que deduz pela fonte da grade.
   */
  relevoDaCena?: "terreno" | "superficie";
}

/* ------------------------------------------------------------------ */
/* Conversão de tags                                                   */
/* ------------------------------------------------------------------ */

/**
 * Altura de um nível de edifício, em metros.
 *
 * 3,0 m é a convenção que o próprio OSM usa para converter `building:levels`
 * quando falta `height`, e bate com pé-direito somado a laje em prédio
 * residencial brasileiro. Não é medida: por isso quem usa marca `origemAltura`.
 */
export const ALTURA_POR_NIVEL_M = 3.0;

/**
 * Altura de um prédio sem `height` e sem `building:levels`.
 *
 * 7 m é o térreo mais um pavimento — a silhueta mais comum de rua residencial
 * paulistana. O número existe para o prédio não sumir da cena; ele entra
 * sempre com `alturaMedida: false`, e a tela separa os dois grupos.
 */
export const ALTURA_REFERENCIA_M = 7;

/**
 * Lê `height` do OSM. Aceita "12", "12.5", "12 m" e a vírgula decimal que
 * aparece em dado brasileiro. Recusa pés ("40'"), porque converter errado é
 * pior do que admitir que não sabe ler.
 */
export function alturaDaTag(valor: string | undefined): number | null {
  if (!valor) return null;
  if (valor.includes("'") || /\bft\b/i.test(valor)) return null;
  const n = Number(valor.replace(",", ".").replace(/\s*m$/i, "").trim());
  return Number.isFinite(n) && n > 0 && n < 500 ? n : null;
}

/**
 * Atrito por tipo de pavimento, na escala de `atritoEm()` — onde o asfalto do
 * terreno procedural vale 1,05 e a lama de várzea cai para ~0,16.
 *
 * Os valores seguem a ordem física conhecida (asfalto e concreto seguram mais
 * que paralelepípedo, que segura mais que saibro, que segura mais que terra),
 * calibrados para conviver com a faixa que o terreno já produz. Superfície que
 * não estiver aqui devolve `null` de propósito: um pavimento desconhecido não
 * pode virar um número, senão a física afirmaria o que ninguém mediu.
 */
const ATRITO_POR_SUPERFICIE: Record<string, number> = {
  asphalt: 1.05,
  concrete: 1.05,
  "concrete:plates": 1.0,
  paved: 1.02,
  paving_stones: 0.92,
  sett: 0.8,
  cobblestone: 0.78,
  unhewn_cobblestone: 0.72,
  compacted: 0.7,
  fine_gravel: 0.62,
  gravel: 0.58,
  pebblestone: 0.55,
  unpaved: 0.6,
  ground: 0.55,
  dirt: 0.55,
  earth: 0.55,
  sand: 0.4,
  grass: 0.5,
  mud: 0.25,
};

export function atritoDaSuperficie(superficie: string | undefined | null): number | null {
  if (!superficie) return null;
  return ATRITO_POR_SUPERFICIE[superficie.trim().toLowerCase()] ?? null;
}

/**
 * Aspereza por pavimento (0..1), na escala de `rugosidadeEm()` do terreno.
 *
 * Existe separada do atrito porque as duas NÃO andam juntas, e é justamente aí
 * que está o interesse do projeto: paralelepípedo segura bem o pneu e mesmo
 * assim sacode o chassi inteiro. Como é a sacudida que o MPU6050 mede, tratar
 * paralelepípedo como asfalto apagaria da simulação exatamente o sinal que o
 * rastreador existe para capturar.
 */
const RUGOSIDADE_POR_SUPERFICIE: Record<string, number> = {
  asphalt: 0.04,
  concrete: 0.06,
  "concrete:plates": 0.14,
  paved: 0.06,
  paving_stones: 0.3,
  sett: 0.52,
  cobblestone: 0.62,
  unhewn_cobblestone: 0.72,
  compacted: 0.28,
  fine_gravel: 0.38,
  gravel: 0.5,
  pebblestone: 0.55,
  unpaved: 0.45,
  ground: 0.4,
  dirt: 0.4,
  earth: 0.4,
  sand: 0.3,
  grass: 0.35,
  mud: 0.2,
};

export function rugosidadeDaSuperficie(superficie: string | undefined | null): number | null {
  if (!superficie) return null;
  return RUGOSIDADE_POR_SUPERFICIE[superficie.trim().toLowerCase()] ?? null;
}

/**
 * Largura padrão por classe de via, quando não há `width` nem `lanes`.
 *
 * Números de rua brasileira, não de rodovia americana: faixa urbana de ~3,2 m,
 * via local com duas faixas, arterial com quatro. Serve de último recurso — a
 * via entra com `larguraMedida: false` sempre que cair aqui ou em `lanes`.
 */
const LARGURA_PADRAO_M: Record<TipoVia, number> = {
  arterial: 12.8,
  local: 7.0,
  servico: 4.0,
  pedestre: 2.5,
};

/** Largura de uma faixa de rolamento urbana, em metros. */
export const LARGURA_FAIXA_M = 3.2;

const CLASSE_VIA: Record<string, TipoVia> = {
  motorway: "arterial",
  trunk: "arterial",
  primary: "arterial",
  secondary: "arterial",
  tertiary: "local",
  residential: "local",
  unclassified: "local",
  living_street: "local",
  service: "servico",
  track: "servico",
  footway: "pedestre",
  path: "pedestre",
  pedestrian: "pedestre",
  steps: "pedestre",
  cycleway: "pedestre",
};

export function tipoDaVia(highway: string | undefined): TipoVia | null {
  if (!highway) return null;
  const base = highway.replace(/_link$/, "");
  return CLASSE_VIA[base] ?? null;
}

/* ------------------------------------------------------------------ */
/* Árvores                                                             */
/* ------------------------------------------------------------------ */

/** Copa e altura de uma árvore de rua, em metros. Porte de sibipiruna adulta. */
const ARVORE_RAIO_M = 3.4;
const ARVORE_ALTURA_M = 9;

/**
 * Um tronco a cada 180 m² de parque.
 *
 * É densidade de arborização urbana, não de floresta fechada: um quarteirão de
 * praça com 6 000 m² recebe uns 33 troncos, que é o que se vê numa praça de
 * verdade. Mata fechada teria o triplo e transformaria a cena num paliteiro que
 * não corresponde a nada medido.
 */
const AREA_POR_ARVORE_M2 = 180;

/**
 * Teto de árvores espalhadas do recorte inteiro.
 *
 * Existe porque um recorte que pegue um parque grande pediria dezenas de
 * milhares de troncos, e a cena morreria sem erro nenhum aparecer — o mesmo
 * modo de falha do material por prédio. Passando disso, o polígono entra com
 * menos árvores do que a densidade pediria, e é melhor assim: parque ralo é
 * legível, navegador travado não.
 */
const TETO_ARVORES_ESPALHADAS = 1500;

/** Área de um polígono em metros locais (fórmula do laço, sinal ignorado). */
function areaDoAnel(anel: Array<[number, number]>): number {
  let a = 0;
  for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
    a += anel[j]![0] * anel[i]![1] - anel[i]![0] * anel[j]![1];
  }
  return Math.abs(a) / 2;
}

function dentroDoAnel(x: number, z: number, anel: Array<[number, number]>): boolean {
  let dentro = false;
  for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
    const [xi, zi] = anel[i]!;
    const [xj, zj] = anel[j]!;
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) dentro = !dentro;
  }
  return dentro;
}

/**
 * Espalha árvores dentro de um polígono de parque ou mata.
 *
 * O sorteio é DETERMINÍSTICO (mulberry32 semeado pela geometria do próprio
 * polígono, o mesmo PRNG que o terreno usa). Duas montagens da mesma cena têm
 * de dar a mesma árvore no mesmo lugar: se cada recarga mexesse a mata de
 * posição, o gêmeo deixaria de ser comparável consigo mesmo entre um teste e
 * outro — e comparabilidade é a razão de o simulador existir.
 */
function espalharNoAnel(anel: Array<[number, number]>, teto: number): Arvore[] {
  const area = areaDoAnel(anel);
  const alvo = Math.min(teto, Math.floor(area / AREA_POR_ARVORE_M2));
  if (alvo <= 0) return [];

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of anel) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }

  // Semente vinda da geometria: o mesmo polígono dá sempre o mesmo bosque.
  const semente = Math.abs(Math.round((minX * 7919 + minZ * 104729 + area) * 1000)) >>> 0;
  const sorteio = criarRandom(semente || 1);

  const arvores: Arvore[] = [];
  // Teto de tentativas: polígono muito recortado (um "L" fino) tem pouca área
  // dentro da caixa, e sem isto o laço giraria à toa.
  const maxTentativas = alvo * 12;
  for (let i = 0; i < maxTentativas && arvores.length < alvo; i++) {
    const x = minX + sorteio() * (maxX - minX);
    const z = minZ + sorteio() * (maxZ - minZ);
    if (!dentroDoAnel(x, z, anel)) continue;
    // Porte varia ±25% para a mata não virar um carimbo repetido.
    const escala = 0.75 + sorteio() * 0.5;
    arvores.push({
      x,
      z,
      raioM: ARVORE_RAIO_M * escala,
      alturaM: ARVORE_ALTURA_M * escala,
      medida: false,
    });
  }
  return arvores;
}

/* ------------------------------------------------------------------ */
/* Montagem do quarteirão                                              */
/* ------------------------------------------------------------------ */

/**
 * Traduz o recorte cru da Overpass para geometria em metros locais.
 *
 * A projeção é a `latLonParaLocal` de sensores.ts — a única do projeto, e é
 * deliberado que continue única: duas projeções divergindo colocariam o prédio
 * meio metro fora da rua sem ninguém perceber.
 *
 * Descarta o que não tem como virar geometria: prédio com menos de 3 pontos e
 * via com menos de 2. Isso é o dado incompleto se declarando, não erro.
 */
export function montarQuarteirao(
  bruto: RecorteBruto,
  centro: { lat: number; lon: number },
  ladoM: number,
  projetar: Projecao,
  fonte = "Overpass API / OpenStreetMap",
): Quarteirao {
  const paraLocal = (p: { lat: number; lon: number }): [number, number] => {
    const l = projetar(p.lat, p.lon, centro.lat, centro.lon);
    return [l.x, l.z];
  };

  const predios: Predio[] = [];
  for (const e of bruto.predios) {
    const g = e.geometry;
    if (!g || g.length < 3) continue;
    const t = e.tags ?? {};

    const porTag = alturaDaTag(t["height"]);
    const niveis = Number(t["building:levels"]);
    const porNiveis = Number.isFinite(niveis) && niveis > 0 ? niveis * ALTURA_POR_NIVEL_M : null;

    const alturaM = porTag ?? porNiveis ?? ALTURA_REFERENCIA_M;
    predios.push({
      anel: g.map(paraLocal),
      alturaM,
      alturaMedida: porTag !== null,
      origemAltura:
        porTag !== null ? "height" : porNiveis !== null ? "building:levels" : "referencia",
      nome: t["name"] ?? null,
    });
  }

  const vias: Via[] = [];
  for (const e of bruto.vias) {
    const g = e.geometry;
    if (!g || g.length < 2) continue;
    const t = e.tags ?? {};
    const tipo = tipoDaVia(t["highway"]);
    if (!tipo) continue;

    // `width` é a largura real da pista quando alguém mediu. `lanes` é a
    // segunda melhor evidência: o número de faixas é contável na imagem, a
    // largura de cada uma não.
    const porWidth = alturaDaTag(t["width"]);
    const faixas = Number(t["lanes"]);
    const porFaixas = Number.isFinite(faixas) && faixas > 0 ? faixas * LARGURA_FAIXA_M : null;

    vias.push({
      eixo: g.map(paraLocal),
      larguraM: porWidth ?? porFaixas ?? LARGURA_PADRAO_M[tipo],
      larguraMedida: porWidth !== null,
      tipo,
      superficie: t["surface"] ?? null,
      atrito: atritoDaSuperficie(t["surface"]),
      nome: t["name"] ?? null,
    });
  }

  /* ---------------- árvores ---------------- */
  const arvores: Arvore[] = [];

  // Primeiro as mapeadas uma a uma: são posição real, e entram sem teto.
  for (const e of bruto.arvores ?? []) {
    if (typeof e.lat !== "number" || typeof e.lon !== "number") continue;
    const [x, z] = paraLocal({ lat: e.lat, lon: e.lon });
    // `height` e `diameter_crown` existem no OSM e quase nunca estão
    // preenchidos; quando estão, valem mais que o porte padrão.
    const alt = alturaDaTag(e.tags?.["height"]);
    const copa = alturaDaTag(e.tags?.["diameter_crown"]);
    arvores.push({
      x,
      z,
      raioM: copa !== null ? copa / 2 : ARVORE_RAIO_M,
      alturaM: alt ?? ARVORE_ALTURA_M,
      medida: true,
    });
  }

  // Depois as espalhadas, dividindo o teto restante entre os polígonos.
  const matas = (bruto.matas ?? []).filter((e) => (e.geometry?.length ?? 0) >= 3);
  if (matas.length) {
    const porMata = Math.max(1, Math.floor(TETO_ARVORES_ESPALHADAS / matas.length));
    for (const e of matas) {
      arvores.push(...espalharNoAnel(e.geometry!.map(paraLocal), porMata));
    }
  }

  return { predios, vias, arvores, centro, ladoM, fonte, coletadoEm: new Date().toISOString() };
}

/* ------------------------------------------------------------------ */
/* Estado do recorte carregado                                         */
/* ------------------------------------------------------------------ */

let quarteirao: Quarteirao | null = null;
const ouvintes = new Set<() => void>();

/** Avisa a cena e a tela que o recorte urbano mudou. Mesmo padrão de `aoTrocarGrade`. */
export function aoTrocarQuarteirao(cb: () => void): () => void {
  ouvintes.add(cb);
  return () => ouvintes.delete(cb);
}

/** Carrega (ou limpa, com `null`) o quarteirão urbano ativo. */
export function definirQuarteirao(q: Quarteirao | null): void {
  quarteirao = q;
  for (const cb of ouvintes) cb();
}

export function quarteiraoAtual(): Quarteirao | null {
  return quarteirao;
}

export function temQuarteirao(): boolean {
  return (
    quarteirao !== null &&
    (quarteirao.vias.length > 0 || quarteirao.predios.length > 0 || quarteirao.arvores.length > 0)
  );
}

/**
 * O quarteirão carregado é MAQUETE de chão plano?
 *
 * É o quarteirão vivo da Overpass, que chega sem saber nada do relevo: para o
 * prédio extrudado não nascer enterrado numa ladeira nem dentro do próprio
 * prédio do LiDAR, o chão vira plano, o céu vira fundo neutro e o campo se
 * refaz. A cena pré-montada (`cena-pronta.ts`) é o oposto: ela DECLARA em
 * `relevoDaCena` como o relevo e os prédios se relacionam, porque foi montada
 * com os dois casados — o chão dela é o relevo medido, e a regra da maquete
 * não se aplica.
 */
export function chaoPlanoDaMaquete(): boolean {
  return temQuarteirao() && quarteirao!.relevoDaCena === undefined;
}

/* ------------------------------------------------------------------ */
/* Consultas de ponto — o que a física pergunta                        */
/* ------------------------------------------------------------------ */

/** Distância de um ponto ao segmento AB, no plano. */
function distSegmento(
  x: number,
  z: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const comp = dx * dx + dz * dz;
  // Segmento degenerado (dois nós no mesmo ponto): vira distância ao ponto.
  const t = comp === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / comp));
  const px = ax + t * dx;
  const pz = az + t * dz;
  return Math.hypot(x - px, z - pz);
}

/**
 * A via sob o ponto, se houver — a mais estreita entre as que o cobrem.
 *
 * "Mais estreita" e não "mais próxima": num cruzamento onde a calçada encosta
 * na avenida, o ponto está de fato nas duas, e a que manda no atrito é a que
 * o pneu está pisando. Preferir a estreita faz a calçada ganhar da avenida
 * exatamente onde ela existe, que é a borda.
 */
export function viaEm(x: number, z: number): Via | null {
  const q = quarteirao;
  if (!q) return null;
  let achada: Via | null = null;
  for (const via of q.vias) {
    const meia = via.larguraM / 2;
    for (let i = 1; i < via.eixo.length; i++) {
      const [ax, az] = via.eixo[i - 1]!;
      const [bx, bz] = via.eixo[i]!;
      if (distSegmento(x, z, ax, az, bx, bz) <= meia) {
        if (!achada || via.larguraM < achada.larguraM) achada = via;
        break;
      }
    }
  }
  return achada;
}

/** Distância até o eixo da via mais próxima. `null` sem recorte urbano carregado. */
export function distanciaViaM(x: number, z: number): number | null {
  const q = quarteirao;
  if (!q || q.vias.length === 0) return null;
  let menor = Number.POSITIVE_INFINITY;
  for (const via of q.vias) {
    for (let i = 1; i < via.eixo.length; i++) {
      const [ax, az] = via.eixo[i - 1]!;
      const [bx, bz] = via.eixo[i]!;
      const d = distSegmento(x, z, ax, az, bx, bz);
      if (d < menor) menor = d;
    }
  }
  return Number.isFinite(menor) ? menor : null;
}

/**
 * Ponto dentro da projeção de algum prédio.
 *
 * Regra par-ímpar, a mesma de `dentroDoRegistro` em terreno.ts — e pela mesma
 * razão de lá: é o teste que não precisa saber orientação do anel.
 */
export function dentroDePredio(x: number, z: number): boolean {
  const q = quarteirao;
  if (!q) return false;
  for (const p of q.predios) {
    let dentro = false;
    const a = p.anel;
    for (let i = 0, j = a.length - 1; i < a.length; j = i++) {
      const [xi, zi] = a[i]!;
      const [xj, zj] = a[j]!;
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) dentro = !dentro;
    }
    if (dentro) return true;
  }
  return false;
}

/**
 * Atrito da via sob o ponto, ou `null` para o terreno decidir.
 *
 * Devolver `null` em vez de um padrão é o ponto: via sem `surface` mapeada não
 * vira asfalto por conveniência. O terreno já sabe responder pelo chão dele.
 */
export function atritoUrbanoEm(x: number, z: number): number | null {
  return viaEm(x, z)?.atrito ?? null;
}

/** Aspereza da via sob o ponto, ou `null` para o terreno decidir. Mesma regra. */
export function rugosidadeUrbanaEm(x: number, z: number): number | null {
  return rugosidadeDaSuperficie(viaEm(x, z)?.superficie);
}

/** Há via mapeada sob o ponto — independente de a superfície ser conhecida. */
export function emViaUrbana(x: number, z: number): boolean {
  return viaEm(x, z) !== null;
}

/* ------------------------------------------------------------------ */
/* Resumo para a tela                                                  */
/* ------------------------------------------------------------------ */

export interface ResumoQuarteirao {
  predios: number;
  prediosComAlturaMedida: number;
  arvores: number;
  arvoresMapeadas: number;
  vias: number;
  viasComSuperficie: number;
  viasDirigiveis: number;
  /** Altura do prédio mais alto do recorte, em metros. */
  maisAltoM: number;
}

export function resumirQuarteirao(q: Quarteirao): ResumoQuarteirao {
  return {
    predios: q.predios.length,
    prediosComAlturaMedida: q.predios.filter((p) => p.alturaMedida).length,
    arvores: q.arvores.length,
    arvoresMapeadas: q.arvores.filter((a) => a.medida).length,
    vias: q.vias.length,
    viasComSuperficie: q.vias.filter((v) => v.superficie !== null).length,
    viasDirigiveis: q.vias.filter((v) => v.tipo !== "pedestre").length,
    maisAltoM: q.predios.reduce((m, p) => Math.max(m, p.alturaM), 0),
  };
}
