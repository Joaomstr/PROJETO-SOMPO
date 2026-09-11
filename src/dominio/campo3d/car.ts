/**
 * Leitor do ZIP do CAR (Cadastro Ambiental Rural).
 *
 * O QUE ESTE ARQUIVO RESOLVE
 * O produtor baixa o ZIP do imóvel em consultapublica.car.gov.br e sobe aqui.
 * Desse arquivo sai TUDO que define a geografia da fazenda no gêmeo digital: o
 * contorno do imóvel (que vira a máscara do campo e o tamanho dele), a Área de
 * Preservação Permanente e a Reserva Legal (que viram zonas onde a máquina não
 * deve entrar) e a cobertura do solo. O que o CAR **não** traz é altimetria —
 * os shapefiles são 2D, com Z fixo em [0, 0]. O relevo vem de
 * `elevacao.functions.ts`.
 *
 * ESTRUTURA REAL DO ARQUIVO (conferida no ZIP de teste SP-3502200-C0582A…)
 * Um ZIP contendo QUATRO ZIPs, cada um com um shapefile completo:
 *   Area_do_Imovel.zip                 → .shp .shx .dbf .prj .fix
 *   Area_de_Preservacao_Permanente.zip
 *   Reserva_Legal.zip
 *   Cobertura_do_Solo.zip
 * Todos shapefile tipo 5 (Polygon), 2D. O `.dbf` traz três colunas:
 * `recibo` (o código do imóvel), `area` (hectares declarados) e `tema` (a
 * classificação da feição). O `.prj` diz SIRGAS 2000 geográfico, EPSG:4674.
 *
 * PREMISSA DE DATUM, ASSUMIDA DE PROPÓSITO
 * SIRGAS 2000 (EPSG:4674) e WGS 84 são tratados como equivalentes. Isto não é
 * desleixo: o próprio `.prj` do CAR declara `TOWGS84[0,0,0,0,0,0,0]`, ou seja,
 * a transformação entre os dois datums é a identidade nos parâmetros que o
 * arquivo carrega. A diferença real entre eles cresce com a deriva continental
 * e está na casa de poucos decímetros — uma ordem de grandeza abaixo do pixel
 * de qualquer fonte de elevação aberta (8,8 m nas AWS Terrain Tiles em z14).
 * Implementar transformação de datum aqui adicionaria erro de digitação, não
 * precisão.
 *
 * POR QUE UM LEITOR PRÓPRIO (ZIP + SHP + DBF) E NÃO BIBLIOTECAS
 * Mesma razão que levou a frente 2 a escrever o leitor de GeoTIFF à mão, e ela
 * continua valendo: `bun add` mexe em `package.json` e `bun.lock`, que outra
 * frente está editando nesta mesma árvore agora. Além disso, o que se precisa
 * aqui é uma fatia minúscula de cada formato (ZIP sem cifra e sem Zip64,
 * shapefile só de polígono, dBASE III só de leitura), e a degradação em
 * português é regra do projeto — "não sei ler este arquivo" tem que virar uma
 * frase que o operador entende, não uma exceção de biblioteca.
 *
 * A infraestrutura binária compartilhada com o leitor de MDE está em `mde.ts`
 * (`inflarDeflate`) e a projeção local é a MESMA de `sensores.ts`
 * (`latLonParaLocal`) — não há uma segunda projeção no projeto, e não pode
 * haver: se a ida e a volta divergissem, a máquina apareceria num lugar no
 * campo 3D e noutro no mapa.
 */

import { inflarDeflate } from "./mde";
import { latLonParaLocal } from "./sensores";

/* ------------------------------------------------------------------ */
/* Tipos de domínio                                                    */
/* ------------------------------------------------------------------ */

/** Anel fechado de um polígono, em `[latitude, longitude]` (padrão do projeto). */
export type Anel = Array<[number, number]>;

/**
 * Um registro do shapefile: um ou mais anéis.
 *
 * POR QUE OS ANÉIS FICAM AGRUPADOS POR REGISTRO, E NÃO NUMA LISTA ÚNICA
 * Porque no CAR os registros SE SOBREPÕEM de propósito, e achatar tudo numa
 * lista só produziria máscara errada. Prova, tirada do ZIP de teste: na camada
 * de APP o mesmo anel de 11 658 m² aparece como BURACO no registro "APP em
 * área consolidada" e como CONTORNO EXTERNO no registro "APP em área de
 * vegetação nativa" — a mesma faixa de mata é as duas coisas ao mesmo tempo.
 * Numa lista achatada, a regra par-ímpar cancelaria os dois e a faixa deixaria
 * de ser APP. Agrupado por registro, a resposta certa sai sozinha: par-ímpar
 * DENTRO do registro (que é o que resolve buraco) e união ENTRE registros (que
 * é o que resolve sobreposição).
 *
 * O primeiro anel costuma ser o externo, mas não se depende disso: a
 * orientação (horário = externo, anti-horário = buraco, convenção do
 * shapefile) é o que decide na hora de medir área.
 */
export type PoligonoCar = Anel[];

export interface ClasseCobertura {
  /** Texto do campo `tema` do .dbf, como o CAR escreveu. */
  classe: string;
  /** Hectares declarados pelo CAR para esta classe. */
  areaDeclaradaHa: number | null;
  poligonos: PoligonoCar[];
}

export interface CaixaGeo {
  latMin: number;
  latMax: number;
  lonMin: number;
  lonMax: number;
}

export interface ImovelCar {
  /** Código/recibo do imóvel (ex.: `SP-3502200-C0582A57…`). */
  codigo: string | null;
  municipio: string | null;
  uf: string | null;
  /** Contorno do imóvel. */
  contorno: PoligonoCar[];
  /** Área de Preservação Permanente. */
  app: PoligonoCar[];
  /** Reserva Legal. */
  reservaLegal: PoligonoCar[];
  cobertura: ClasseCobertura[];
  bbox: CaixaGeo;
  /** Centro da caixa envolvente — é a origem (0,0) do campo 3D. */
  centro: { lat: number; lon: number };
  /** Área MEDIDA do polígono (hectares). */
  areaHa: number;
  /** Área DECLARADA no .dbf (hectares), quando existir. */
  areaDeclaradaHa: number | null;
  /** (medida − declarada) / declarada, em %. `null` sem declaração. */
  divergenciaPct: number | null;
  /** Extensão leste-oeste da caixa envolvente (m). */
  larguraM: number;
  /** Extensão norte-sul da caixa envolvente (m). */
  alturaM: number;
  /** Lado do campo quadrado que cobre o imóvel inteiro (m). */
  ladoM: number;
  areaAppHa: number;
  areaReservaLegalHa: number;
}

export interface CamadaLida {
  nome: string;
  registros: number;
  aneis: number;
  pontos: number;
  /** Registros descartados por serem cópia exata de outro. */
  duplicados: number;
}

export interface ResumoCar {
  arquivo: string;
  bytes: number;
  camadas: CamadaLida[];
  /** Nome do sistema de referência lido do `.prj`. */
  crs: string;
  /** Coisas que o operador precisa saber e que não são erro fatal. */
  avisos: string[];
}

export interface ResultadoCar {
  imovel: ImovelCar;
  resumo: ResumoCar;
}

/* ------------------------------------------------------------------ */
/* ZIP                                                                 */
/* ------------------------------------------------------------------ */

const ASSINATURA_EOCD = 0x06054b50;
const ASSINATURA_CENTRAL = 0x02014b50;

/**
 * Lê um ZIP inteiro para memória, pelo diretório central.
 *
 * Pelo DIRETÓRIO CENTRAL e não pelos cabeçalhos locais de propósito: quando o
 * gravador usa "descritor de dados" (bit 3 das flags), os tamanhos no cabeçalho
 * local vêm zerados e só o diretório central sabe a verdade. Ler pelo fim é o
 * que a especificação manda e o que evita esse buraco.
 */
async function lerZip(dados: Uint8Array, ondeEstou: string): Promise<Map<string, Uint8Array>> {
  const dv = new DataView(dados.buffer, dados.byteOffset, dados.byteLength);
  if (dados.byteLength < 22) throw new Error(`${ondeEstou}: arquivo pequeno demais para ser ZIP.`);
  if (dv.getUint32(0, true) !== 0x04034b50 && dv.getUint32(0, true) !== ASSINATURA_EOCD) {
    throw new Error(`${ondeEstou}: não é um ZIP (faltam os bytes "PK" no início).`);
  }

  // O comentário final do ZIP pode ter até 64 KB, então o EOCD é procurado de
  // trás para frente dentro dessa janela.
  let eocd = -1;
  const limite = Math.max(0, dados.byteLength - 22 - 65535);
  for (let i = dados.byteLength - 22; i >= limite; i--) {
    if (dv.getUint32(i, true) === ASSINATURA_EOCD) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error(`${ondeEstou}: ZIP sem índice final (EOCD) — arquivo truncado.`);

  const total = dv.getUint16(eocd + 10, true);
  let ponteiro = dv.getUint32(eocd + 16, true);
  if (total === 0xffff || ponteiro === 0xffffffff) {
    throw new Error(`${ondeEstou}: ZIP64 não é suportado. Rebaixe o ZIP ou extraia as camadas.`);
  }

  const saida = new Map<string, Uint8Array>();
  for (let i = 0; i < total; i++) {
    if (ponteiro + 46 > dados.byteLength || dv.getUint32(ponteiro, true) !== ASSINATURA_CENTRAL) {
      throw new Error(`${ondeEstou}: índice do ZIP corrompido na entrada ${i + 1}.`);
    }
    const flags = dv.getUint16(ponteiro + 8, true);
    const metodo = dv.getUint16(ponteiro + 10, true);
    const tamComprimido = dv.getUint32(ponteiro + 20, true);
    const tamNome = dv.getUint16(ponteiro + 28, true);
    const tamExtra = dv.getUint16(ponteiro + 30, true);
    const tamComentario = dv.getUint16(ponteiro + 32, true);
    const offsetLocal = dv.getUint32(ponteiro + 42, true);
    const nome = textoDeBytes(dados.subarray(ponteiro + 46, ponteiro + 46 + tamNome));
    ponteiro += 46 + tamNome + tamExtra + tamComentario;

    if (nome.endsWith("/")) continue; // diretório
    if (flags & 0x1) {
      throw new Error(`${ondeEstou}: "${nome}" está com senha — o CAR público não usa cifra.`);
    }
    if (offsetLocal + 30 > dados.byteLength) {
      throw new Error(`${ondeEstou}: "${nome}" aponta para fora do arquivo.`);
    }
    const inicio =
      offsetLocal +
      30 +
      dv.getUint16(offsetLocal + 26, true) +
      dv.getUint16(offsetLocal + 28, true);
    const fim = inicio + tamComprimido;
    if (fim > dados.byteLength) {
      throw new Error(`${ondeEstou}: "${nome}" termina fora do arquivo (ZIP truncado).`);
    }
    const bruto = dados.subarray(inicio, fim);
    if (metodo === 0) {
      saida.set(nome, bruto);
    } else if (metodo === 8) {
      // ZIP guarda Deflate CRU (sem o envelope zlib) — daí "deflate-raw".
      saida.set(nome, await inflarDeflate(bruto, "deflate-raw"));
    } else {
      throw new Error(
        `${ondeEstou}: "${nome}" usa compressão ${metodo}, e este leitor só entende ` +
          `armazenado (0) e Deflate (8). Reempacote o ZIP com compressão padrão.`,
      );
    }
  }
  return saida;
}

/**
 * Nomes de arquivo dentro do ZIP: latin-1 quando o gravador não marcou UTF-8.
 * Como só se compara nome normalizado (sem acento), a diferença não importa.
 */
function textoDeBytes(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]!);
  return s;
}

/* ------------------------------------------------------------------ */
/* Shapefile (.shp)                                                    */
/* ------------------------------------------------------------------ */

/** Tipos de shape que carregam anéis de polígono: Polygon, PolygonZ, PolygonM. */
const TIPOS_POLIGONO = new Set([5, 15, 25]);

const NOME_TIPO_SHAPE: Record<number, string> = {
  0: "nulo",
  1: "ponto",
  3: "linha",
  5: "polígono",
  8: "multiponto",
  11: "pontoZ",
  13: "linhaZ",
  15: "polígonoZ",
  21: "pontoM",
  23: "linhaM",
  25: "polígonoM",
};

interface Shapefile {
  poligonos: PoligonoCar[];
  bbox: CaixaGeo;
  tipo: number;
}

/**
 * Lê os polígonos de um `.shp`.
 *
 * Cabeçalho de 100 bytes (código 9994 big-endian, tamanho em palavras de 16
 * bits, tipo e caixa envolvente em little-endian) e, depois, registros de
 * tamanho variável. Cada registro de polígono traz caixa, `numParts`,
 * `numPoints`, os índices de início de cada parte e a lista de pontos em
 * (X, Y) — que num CRS geográfico é (longitude, latitude), nessa ordem, como o
 * próprio `.prj` declara em `AXIS["Longitude", EAST]`.
 */
function lerShp(b: Uint8Array, camada: string): Shapefile {
  if (b.byteLength < 100) throw new Error(`${camada}: .shp menor que o cabeçalho de 100 bytes.`);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (dv.getInt32(0, false) !== 9994) {
    throw new Error(`${camada}: .shp com assinatura inválida (esperado 9994).`);
  }
  const tipo = dv.getInt32(32, true);
  const bbox: CaixaGeo = {
    lonMin: dv.getFloat64(36, true),
    latMin: dv.getFloat64(44, true),
    lonMax: dv.getFloat64(52, true),
    latMax: dv.getFloat64(60, true),
  };
  if (tipo !== 0 && !TIPOS_POLIGONO.has(tipo)) {
    throw new Error(
      `${camada}: o shapefile é de ${NOME_TIPO_SHAPE[tipo] ?? `tipo ${tipo}`} e não de polígono. ` +
        `O CAR entrega polígonos — este ZIP não parece ser o do imóvel.`,
    );
  }

  const poligonos: PoligonoCar[] = [];
  // O tamanho declarado no cabeçalho está em palavras de 16 bits e é a
  // verdade sobre onde o conteúdo acaba; o resto do arquivo, se houver, é lixo.
  const fimDeclarado = Math.min(b.byteLength, dv.getInt32(24, false) * 2);
  let p = 100;
  while (p + 8 <= fimDeclarado) {
    const tamConteudo = dv.getInt32(p + 4, false) * 2;
    const c = p + 8;
    if (tamConteudo <= 0 || c + tamConteudo > b.byteLength) break;
    const tipoReg = dv.getInt32(c, true);
    if (TIPOS_POLIGONO.has(tipoReg)) {
      const nPartes = dv.getInt32(c + 36, true);
      const nPontos = dv.getInt32(c + 40, true);
      if (nPartes > 0 && nPontos > 0 && c + 44 + nPartes * 4 + nPontos * 16 <= b.byteLength) {
        const inicios: number[] = [];
        for (let i = 0; i < nPartes; i++) inicios.push(dv.getInt32(c + 44 + i * 4, true));
        const basePontos = c + 44 + nPartes * 4;
        const registro: PoligonoCar = [];
        for (let i = 0; i < nPartes; i++) {
          const de = inicios[i]!;
          const ate = i + 1 < nPartes ? inicios[i + 1]! : nPontos;
          const anel: Anel = [];
          for (let k = de; k < ate; k++) {
            const lon = dv.getFloat64(basePontos + k * 16, true);
            const lat = dv.getFloat64(basePontos + k * 16 + 8, true);
            anel.push([lat, lon]);
          }
          // Anel com menos de 3 vértices distintos não delimita área nenhuma.
          if (anel.length >= 3) registro.push(anel);
        }
        if (registro.length) poligonos.push(registro);
      }
    }
    p = c + tamConteudo;
  }
  return { poligonos, bbox, tipo };
}

/* ------------------------------------------------------------------ */
/* Tabela de atributos (.dbf)                                          */
/* ------------------------------------------------------------------ */

interface CampoDbf {
  nome: string;
  tipo: string;
  deslocamento: number;
  tamanho: number;
}

/**
 * Lê um `.dbf` (dBASE III) como lista de registros `campo → texto`.
 *
 * Codificação: o CAR grava UTF-8 sem marcar o "language driver" do dBASE, e há
 * exportadores por aí que gravam latin-1. Então tenta-se UTF-8 ESTRITO e só se
 * cai para latin-1 quando o texto não é UTF-8 válido — o contrário (adivinhar
 * latin-1 primeiro) transformaria "Área" em "Ãrea" silenciosamente.
 */
function lerDbf(b: Uint8Array): Array<Record<string, string>> {
  if (b.byteLength < 33) return [];
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const registros = dv.getUint32(4, true);
  const tamCabecalho = dv.getUint16(8, true);
  const tamRegistro = dv.getUint16(10, true);
  if (!tamCabecalho || !tamRegistro) return [];

  const campos: CampoDbf[] = [];
  let deslocamento = 1; // byte 0 de cada registro é a marca de exclusão
  for (let p = 32; p + 32 <= tamCabecalho && b[p] !== 0x0d && b[p] !== undefined; p += 32) {
    const nome = decodificar(b.subarray(p, p + 11))
      .replace(/\0.*$/, "")
      .trim();
    const tipo = String.fromCharCode(b[p + 11] ?? 0);
    const tamanho = b[p + 16] ?? 0;
    if (!nome || !tamanho) break;
    campos.push({ nome, tipo, deslocamento, tamanho });
    deslocamento += tamanho;
  }
  if (!campos.length) return [];

  const saida: Array<Record<string, string>> = [];
  for (let r = 0; r < registros; r++) {
    const base = tamCabecalho + r * tamRegistro;
    if (base + tamRegistro > b.byteLength) break;
    if (b[base] === 0x2a) continue; // registro marcado como excluído
    const linha: Record<string, string> = {};
    for (const c of campos) {
      linha[c.nome.toLowerCase()] = decodificar(
        b.subarray(base + c.deslocamento, base + c.deslocamento + c.tamanho),
      ).trim();
    }
    saida.push(linha);
  }
  return saida;
}

function decodificar(b: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(b);
  } catch {
    return textoDeBytes(b);
  }
}

/** Primeiro campo presente entre os candidatos, já sem espaços. */
function campo(linha: Record<string, string> | undefined, ...nomes: string[]): string | null {
  if (!linha) return null;
  for (const n of nomes) {
    const v = linha[n];
    if (v) return v;
  }
  return null;
}

function numeroDo(linha: Record<string, string> | undefined, ...nomes: string[]): number | null {
  const bruto = campo(linha, ...nomes);
  if (bruto === null) return null;
  // O CAR grava número decimal com ponto; alguns exportadores usam vírgula.
  const v = Number(bruto.replace(",", "."));
  return Number.isFinite(v) ? v : null;
}

/* ------------------------------------------------------------------ */
/* Geometria                                                           */
/* ------------------------------------------------------------------ */

/** GRS 80 — o elipsoide do SIRGAS 2000, declarado no próprio `.prj`. */
const SEMIEIXO_MAIOR = 6378137;
const EXCENTRICIDADE2 = 0.006694380022900788;

/**
 * Escalas métricas locais do elipsoide na latitude dada.
 *
 * POR QUE NÃO USAR OS 111 320 m/grau DO RESTO DO PROJETO AQUI
 * Porque medir área é diferente de posicionar. `sensores.ts` usa uma constante
 * única para a IDA E A VOLTA da conversão de coordenada, e o que importa lá é
 * que as duas usem exatamente a mesma — um erro de escala some no ida e volta.
 * Numa MEDIDA de área o erro não some: ele multiplica. Com a constante
 * esférica a área do imóvel de teste sai 30,45 ha contra 30,34 ha declarados
 * (+0,37%); com os raios de curvatura do elipsoide sai 30,31 ha (−0,09%). A
 * diferença é inteiramente escala, e o valor certo é o do elipsoide.
 *
 * A conversão para metros LOCAIS (a que posiciona o polígono no campo 3D)
 * continua sendo a de `sensores.ts`, sem exceção.
 */
function escalasMetricas(lat: number): { porGrauLat: number; porGrauLon: number } {
  const s = Math.sin((lat * Math.PI) / 180);
  const w = 1 - EXCENTRICIDADE2 * s * s;
  const raioMeridiano = (SEMIEIXO_MAIOR * (1 - EXCENTRICIDADE2)) / Math.pow(w, 1.5);
  const raioNormal = SEMIEIXO_MAIOR / Math.sqrt(w);
  const rad = Math.PI / 180;
  return {
    porGrauLat: raioMeridiano * rad,
    porGrauLon: raioNormal * Math.cos((lat * Math.PI) / 180) * rad,
  };
}

/**
 * Área assinada de um anel, em m², por fórmula do agrimensor (shoelace) numa
 * projeção métrica local ancorada em `latAncora`.
 *
 * O sinal carrega informação e não é desperdiçado: pela convenção do
 * shapefile, anel EXTERNO é horário (área negativa nesta orientação) e BURACO
 * é anti-horário (positiva). Somar os anéis de um registro com o próprio sinal
 * subtrai os buracos sozinho.
 */
function areaAssinadaM2(anel: Anel, latAncora: number): number {
  const { porGrauLat, porGrauLon } = escalasMetricas(latAncora);
  let soma = 0;
  for (let i = 0; i < anel.length; i++) {
    const a = anel[i]!;
    const b = anel[(i + 1) % anel.length]!;
    const ax = (a[1] - anel[0]![1]) * porGrauLon;
    const az = (a[0] - anel[0]![0]) * porGrauLat;
    const bx = (b[1] - anel[0]![1]) * porGrauLon;
    const bz = (b[0] - anel[0]![0]) * porGrauLat;
    soma += ax * bz - bx * az;
  }
  return soma / 2;
}

/** Área de um registro (externo menos buracos), sempre positiva, em m². */
function areaPoligonoM2(poligono: PoligonoCar, latAncora: number): number {
  let soma = 0;
  for (const anel of poligono) soma += areaAssinadaM2(anel, latAncora);
  return Math.abs(soma);
}

function areaTotalM2(poligonos: PoligonoCar[], latAncora: number): number {
  let soma = 0;
  for (const p of poligonos) soma += areaPoligonoM2(p, latAncora);
  return soma;
}

/**
 * Assinatura de um registro, para descartar cópia exata.
 *
 * O CAR entrega o mesmo desenho mais de uma vez de propósito: no ZIP de teste,
 * "Área do Imóvel" e "Área Líquida do Imóvel" são o MESMO anel de 39 pontos, e
 * a Reserva Legal vem duas vezes ("Proposta" e "Total"). Somar as duas dobraria
 * a área — 60,9 ha num imóvel de 30,3 ha. Somar não é opção; escolher em
 * silêncio, também não. Então cópia exata é descartada e o descarte é contado
 * e mostrado na tela.
 */
function assinatura(poligono: PoligonoCar): string {
  const partes = poligono.map((anel) => {
    const p = anel[0]!;
    return `${anel.length}:${p[0].toFixed(7)},${p[1].toFixed(7)}`;
  });
  return partes.sort().join("|");
}

function caixaDe(poligonos: PoligonoCar[]): CaixaGeo | null {
  let latMin = Infinity;
  let latMax = -Infinity;
  let lonMin = Infinity;
  let lonMax = -Infinity;
  for (const poligono of poligonos) {
    for (const anel of poligono) {
      for (const [lat, lon] of anel) {
        if (lat < latMin) latMin = lat;
        if (lat > latMax) latMax = lat;
        if (lon < lonMin) lonMin = lon;
        if (lon > lonMax) lonMax = lon;
      }
    }
  }
  return Number.isFinite(latMin) ? { latMin, latMax, lonMin, lonMax } : null;
}

/* ------------------------------------------------------------------ */
/* Identificação das camadas                                           */
/* ------------------------------------------------------------------ */

/** minúsculas, sem acento, só letras e números separados por `_`. */
function normalizar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_");
}

type NomeCamada = "imovel" | "app" | "reserva" | "cobertura";

/** Reconhece a camada pelo nome do arquivo (ou do ZIP que a embrulha). */
function camadaDoNome(nome: string): NomeCamada | null {
  const n = normalizar(nome);
  if (/area_do_imovel|_imovel(_|$)|^imovel/.test(n)) return "imovel";
  if (/preservacao_permanente|(^|_)app(_|$)/.test(n)) return "app";
  if (/reserva_legal/.test(n)) return "reserva";
  if (/cobertura_do_solo|uso_do_solo/.test(n)) return "cobertura";
  return null;
}

const ROTULO_CAMADA: Record<NomeCamada, string> = {
  imovel: "Área do imóvel",
  app: "Área de Preservação Permanente",
  reserva: "Reserva Legal",
  cobertura: "Cobertura do solo",
};

interface CamadaBruta {
  shp: Uint8Array;
  dbf: Uint8Array | null;
  prj: string | null;
}

/**
 * Achata a árvore de ZIPs em `camada → arquivos`.
 *
 * Cobre as duas formas que o portal do CAR entrega: o ZIP de ZIPs (um por
 * camada, que é o caso do arquivo de teste) e o ZIP plano com todos os
 * shapefiles soltos na raiz.
 */
async function coletarCamadas(raiz: Uint8Array): Promise<Map<NomeCamada, CamadaBruta>> {
  const arquivos = new Map<string, Uint8Array>();
  const nivel1 = await lerZip(raiz, "ZIP do CAR");
  for (const [nome, dados] of nivel1) {
    if (/\.zip$/i.test(nome)) {
      const nivel2 = await lerZip(dados, `"${nome}"`);
      for (const [n2, d2] of nivel2) arquivos.set(`${nome}/${n2}`, d2);
    } else {
      arquivos.set(nome, dados);
    }
  }

  const camadas = new Map<NomeCamada, CamadaBruta>();
  for (const [caminho, dados] of arquivos) {
    const extensao = /\.(shp|dbf|prj)$/i.exec(caminho)?.[1]?.toLowerCase();
    if (!extensao) continue;
    // O nome da camada pode estar no arquivo ou no ZIP que o embrulha.
    const qual = camadaDoNome(caminho.split("/").pop() ?? "") ?? camadaDoNome(caminho);
    if (!qual) continue;
    const atual = camadas.get(qual) ?? { shp: new Uint8Array(0), dbf: null, prj: null };
    if (extensao === "shp") atual.shp = dados;
    if (extensao === "dbf") atual.dbf = dados;
    if (extensao === "prj") atual.prj = decodificar(dados);
    camadas.set(qual, atual);
  }
  return camadas;
}

/** Nome do CRS declarado no `.prj`, para a tela poder dizer de onde veio. */
function crsDoPrj(prj: string | null): string {
  if (!prj) return "sem .prj (assumido SIRGAS 2000 / EPSG:4674)";
  const nome = /^\s*(?:GEOGCS|PROJCS)\s*\[\s*"([^"]+)"/.exec(prj)?.[1];
  const autoridade = [...prj.matchAll(/AUTHORITY\s*\[\s*"EPSG"\s*,\s*"(\d+)"/g)].pop()?.[1];
  const projetado = /^\s*PROJCS/.test(prj);
  const base = nome
    ? `${nome}${autoridade ? ` (EPSG:${autoridade})` : ""}`
    : "CRS não identificado";
  return projetado ? `${base} — PROJETADO` : base;
}

/* ------------------------------------------------------------------ */
/* Leitura completa                                                    */
/* ------------------------------------------------------------------ */

/**
 * Limites de sanidade do lado do campo, os MESMOS de `ladoDaArea` em
 * `terreno.ts`: abaixo de 200 m o campo não comporta a máquina com folga.
 *
 * O teto era 4 km, herdado da grade de 256 amostras ("degraus de 16 m"). Com a
 * grade em 512 amostras, 12 km dão células de 23 m — ainda mais finas que o
 * MDE público de ~30 m que as alimenta, então nada se perde. O que o teto
 * antigo perdia era o imóvel: uma fazenda de 1.200 ha alongada passa de 4 km
 * na maior direção, e o campo cortava as pontas — a máquina que trabalhava lá
 * aparecia "fora do campo", em terreno que existe. Acima de 12 km a imagem de
 * satélite cai para ~5 m/pixel e a elevação para tiles de 40 m: aí o gêmeo
 * deixa de ser útil como gêmeo, e o aviso abaixo diz isso.
 */
const LADO_MINIMO_M = 200;
const LADO_MAXIMO_M = 12000;

/**
 * Folga entre o contorno do imóvel e a borda do campo.
 *
 * Sem ela o limite da propriedade cairia EXATAMENTE na borda da grade, onde
 * `alturaEm` já devolve a altura da borda em vez de interpolar — a máquina
 * andaria na divisa em cima de relevo achatado. 2% de folga custa um punhado
 * de metros e resolve.
 */
const FOLGA_BORDA = 1.02;

export async function lerCar(
  dados: ArrayBuffer | Uint8Array,
  opcoes: { nome?: string } = {},
): Promise<ResultadoCar> {
  const bytes = dados instanceof Uint8Array ? dados : new Uint8Array(dados);
  const avisos: string[] = [];
  const camadas = await coletarCamadas(bytes);

  const bruta = camadas.get("imovel");
  if (!bruta || !bruta.shp.byteLength) {
    const achadas = [...camadas.keys()].map((k) => ROTULO_CAMADA[k]);
    throw new Error(
      "Este ZIP não traz a camada `Area_do_Imovel`" +
        (achadas.length ? ` (achei só: ${achadas.join(", ")}).` : ".") +
        " Baixe o pacote completo do imóvel em consultapublica.car.gov.br.",
    );
  }

  const crs = crsDoPrj(bruta.prj);
  if (/PROJETADO/.test(crs)) {
    throw new Error(
      `O shapefile está num CRS projetado (${crs}). Este leitor só entende coordenadas ` +
        "geográficas em graus, que é o que o CAR entrega (SIRGAS 2000, EPSG:4674).",
    );
  }

  const registrosCamada: CamadaLida[] = [];
  const lidas = new Map<
    NomeCamada,
    { poligonos: PoligonoCar[]; atributos: Array<Record<string, string>> }
  >();

  for (const [nome, dadosCamada] of camadas) {
    if (!dadosCamada.shp.byteLength) continue;
    let shapefile: Shapefile;
    try {
      shapefile = lerShp(dadosCamada.shp, ROTULO_CAMADA[nome]);
    } catch (e) {
      // Uma camada acessória ilegível não pode derrubar o imóvel inteiro.
      if (nome === "imovel") throw e;
      avisos.push(e instanceof Error ? e.message : `Camada ${ROTULO_CAMADA[nome]} ilegível.`);
      continue;
    }
    const atributos = dadosCamada.dbf ? lerDbf(dadosCamada.dbf) : [];
    // O .dbf tem UMA linha por registro do .shp, na mesma ordem — a
    // correspondência é posicional e é assim que o formato funciona.
    const paresValidos = shapefile.poligonos.map((p, i) => ({ p, a: atributos[i] ?? {} }));
    const vistos = new Set<string>();
    const unicos: PoligonoCar[] = [];
    const attrsUnicos: Array<Record<string, string>> = [];
    let duplicados = 0;
    for (const { p, a } of paresValidos) {
      const chave = assinatura(p);
      if (vistos.has(chave)) {
        duplicados++;
        continue;
      }
      vistos.add(chave);
      unicos.push(p);
      attrsUnicos.push(a);
    }
    lidas.set(nome, { poligonos: unicos, atributos: attrsUnicos });
    registrosCamada.push({
      nome: ROTULO_CAMADA[nome],
      registros: unicos.length,
      aneis: unicos.reduce((s, p) => s + p.length, 0),
      pontos: unicos.reduce((s, p) => s + p.reduce((t, a) => t + a.length, 0), 0),
      duplicados,
    });
  }

  const imovelLido = lidas.get("imovel");
  if (!imovelLido || !imovelLido.poligonos.length) {
    throw new Error("A camada `Area_do_Imovel` não tem nenhum polígono legível.");
  }
  const contorno = imovelLido.poligonos;

  const bbox = caixaDe(contorno)!;
  const centro = { lat: (bbox.latMin + bbox.latMax) / 2, lon: (bbox.lonMin + bbox.lonMax) / 2 };
  const { porGrauLat, porGrauLon } = escalasMetricas(centro.lat);
  const larguraM = (bbox.lonMax - bbox.lonMin) * porGrauLon;
  const alturaM = (bbox.latMax - bbox.latMin) * porGrauLat;

  const areaM2 = areaTotalM2(contorno, centro.lat);
  const areaHa = areaM2 / 10_000;
  const areaDeclaradaHa = numeroDo(imovelLido.atributos[0], "area", "num_area", "area_ha");
  const divergenciaPct =
    areaDeclaradaHa && areaDeclaradaHa > 0
      ? ((areaHa - areaDeclaradaHa) / areaDeclaradaHa) * 100
      : null;
  if (divergenciaPct !== null && Math.abs(divergenciaPct) > 2) {
    avisos.push(
      `A área medida do polígono (${areaHa.toFixed(4)} ha) diverge ${divergenciaPct.toFixed(2)}% ` +
        `da declarada no CAR (${areaDeclaradaHa!.toFixed(4)} ha). O campo 3D usa a MEDIDA, ` +
        "porque é ela que corresponde ao desenho — confira o cadastro.",
    );
  }

  const ladoBruto = Math.max(larguraM, alturaM) * FOLGA_BORDA;
  const ladoM = Math.max(LADO_MINIMO_M, Math.min(LADO_MAXIMO_M, ladoBruto));
  if (ladoBruto > LADO_MAXIMO_M) {
    avisos.push(
      `O imóvel tem ${Math.round(ladoBruto)} m na maior direção e o campo 3D vai até ` +
        `${LADO_MAXIMO_M} m — o recorte fica centrado no imóvel e as pontas ficam de fora.`,
    );
  }

  const app = lidas.get("app")?.poligonos ?? [];
  const reservaLegal = lidas.get("reserva")?.poligonos ?? [];
  if (!app.length) avisos.push("Este CAR não declara APP — nenhuma zona de APP foi criada.");
  if (!reservaLegal.length) {
    avisos.push("Este CAR não declara Reserva Legal — nenhuma zona de reserva foi criada.");
  }

  const coberturaLida = lidas.get("cobertura");
  const porClasse = new Map<string, ClasseCobertura>();
  if (coberturaLida) {
    coberturaLida.poligonos.forEach((p, i) => {
      const classe =
        campo(coberturaLida.atributos[i], "tema", "des_tema", "classe") ?? "Sem classe";
      const atual = porClasse.get(classe) ?? {
        classe,
        areaDeclaradaHa: numeroDo(coberturaLida.atributos[i], "area", "num_area"),
        poligonos: [],
      };
      atual.poligonos.push(p);
      porClasse.set(classe, atual);
    });
  }

  const imovel: ImovelCar = {
    codigo: campo(imovelLido.atributos[0], "recibo", "cod_imovel", "codigo", "cod_car"),
    municipio: campo(imovelLido.atributos[0], "municipio", "nom_munici"),
    uf: campo(imovelLido.atributos[0], "estado", "uf", "sigla_uf"),
    contorno,
    app,
    reservaLegal,
    cobertura: [...porClasse.values()],
    bbox,
    centro,
    areaHa,
    areaDeclaradaHa,
    divergenciaPct,
    larguraM,
    alturaM,
    ladoM,
    areaAppHa: areaTotalM2(app, centro.lat) / 10_000,
    areaReservaLegalHa: areaTotalM2(reservaLegal, centro.lat) / 10_000,
  };

  return {
    imovel,
    resumo: {
      arquivo: opcoes.nome ?? "",
      bytes: bytes.byteLength,
      camadas: registrosCamada,
      crs,
      avisos,
    },
  };
}

/* ------------------------------------------------------------------ */
/* Conversão para o referencial do campo 3D                            */
/* ------------------------------------------------------------------ */

/** O mesmo formato de `RecorteCar` em `terreno.ts`, em metros locais. */
export interface PoligonosLocais {
  contorno: Array<Array<Array<[number, number]>>>;
  app: Array<Array<Array<[number, number]>>>;
  reservaLegal: Array<Array<Array<[number, number]>>>;
}

/**
 * Converte os polígonos de `[lat, lon]` para metros locais (+x = leste,
 * +z = norte), ancorados no `centro` do imóvel — que é a origem (0,0) do campo.
 *
 * A projeção é a de `sensores.ts`, sem exceção e sem constante paralela: é ela
 * que a telemetria usa para transformar a posição da máquina em lat/lon, e as
 * duas TÊM que ser a mesma, senão o trator aparece dentro da APP no campo 3D e
 * fora dela no mapa.
 */
export function poligonosEmMetros(imovel: ImovelCar): PoligonosLocais {
  const converter = (poligonos: PoligonoCar[]) =>
    poligonos.map((registro) =>
      registro.map((anel) =>
        anel.map(([lat, lon]) => {
          const p = latLonParaLocal(lat, lon, imovel.centro.lat, imovel.centro.lon);
          return [p.x, p.z] as [number, number];
        }),
      ),
    );
  return {
    contorno: converter(imovel.contorno),
    app: converter(imovel.app),
    reservaLegal: converter(imovel.reservaLegal),
  };
}

/* ------------------------------------------------------------------ */
/* UF                                                                  */
/* ------------------------------------------------------------------ */

const SIGLA_POR_ESTADO: Record<string, string> = {
  acre: "AC",
  alagoas: "AL",
  amapa: "AP",
  amazonas: "AM",
  bahia: "BA",
  ceara: "CE",
  "distrito federal": "DF",
  "espirito santo": "ES",
  goias: "GO",
  maranhao: "MA",
  "mato grosso": "MT",
  "mato grosso do sul": "MS",
  "minas gerais": "MG",
  para: "PA",
  paraiba: "PB",
  parana: "PR",
  pernambuco: "PE",
  piaui: "PI",
  "rio de janeiro": "RJ",
  "rio grande do norte": "RN",
  "rio grande do sul": "RS",
  rondonia: "RO",
  roraima: "RR",
  "santa catarina": "SC",
  "sao paulo": "SP",
  sergipe: "SE",
  tocantins: "TO",
};

/** "São Paulo" → "SP". O `.dbf` do CAR traz o estado por extenso. */
export function siglaUf(estado: string | null): string {
  if (!estado) return "";
  const chave = estado.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
  if (chave.length === 2) return chave.toUpperCase();
  return SIGLA_POR_ESTADO[chave] ?? "";
}
