/**
 * Leitor de MDE (Modelo Digital de Elevação) em GeoTIFF.
 *
 * POR QUE UM LEITOR PRÓPRIO E NÃO A BIBLIOTECA `geotiff`
 * Três razões, nesta ordem:
 *
 *  1. `bun add geotiff` mexe em `package.json` e `bun.lock` — dois arquivos
 *     que outra frente está editando na MESMA árvore neste momento. Uma
 *     dependência nova aqui é conflito garantido no merge, para ganhar código
 *     que cabe em um arquivo.
 *  2. O que o simulador precisa de um GeoTIFF é uma fração minúscula do
 *     formato: uma banda de elevação, em strips ou tiles, sem compressão
 *     exótica. A `geotiff` carrega pirâmides, RGB, máscaras, leitura por HTTP
 *     range, pool de workers — nada disso entra na cena 3D, e tudo isso entra
 *     no bundle do navegador.
 *  3. Degradação explícita é regra do projeto. Com o leitor próprio, "não sei
 *     ler este arquivo" vira uma frase em português dizendo exatamente qual
 *     tag ou compressão faltou, em vez de uma exceção de biblioteca.
 *
 * O que este leitor cobre: TIFF clássico (little e big endian), strips e
 * tiles, 8/16/32/64 bits, inteiro com e sem sinal e ponto flutuante,
 * compressão nenhuma / PackBits / LZW / Deflate, preditor horizontal, e as
 * tags GeoTIFF de escala e amarração (33550, 33922, 34264, 34735).
 * O que ele NÃO cobre, e diz isso claramente: BigTIFF, JPEG dentro do TIFF,
 * preditor de ponto flutuante e bandas em planos separados.
 *
 * Nada aqui depende de rede, de chave ou de servidor: o arquivo é lido no
 * navegador do operador e vira grade na hora.
 */

// O GeoTIFF manual tambem sai na grade FINA do gemeo — mesmo teto do CAR.
import { RES_MAXIMA as RES, type GradeTerreno } from "./terreno";

/* ------------------------------------------------------------------ */
/* Estrutura do TIFF                                                   */
/* ------------------------------------------------------------------ */

const TAG = {
  largura: 256,
  altura: 257,
  bitsPorAmostra: 258,
  compressao: 259,
  descricao: 270,
  stripOffsets: 273,
  amostrasPorPixel: 277,
  linhasPorStrip: 278,
  stripBytes: 279,
  planar: 284,
  preditor: 317,
  tileLargura: 322,
  tileAltura: 323,
  tileOffsets: 324,
  tileBytes: 325,
  formatoAmostra: 339,
  escalaModelo: 33550,
  amarracaoModelo: 33922,
  transformacaoModelo: 34264,
  chavesGeo: 34735,
  semDadoGdal: 42113,
} as const;

const TAM_TIPO: Record<number, number> = {
  1: 1,
  2: 1,
  3: 2,
  4: 4,
  5: 8,
  6: 1,
  7: 1,
  8: 2,
  9: 4,
  10: 8,
  11: 4,
  12: 8,
};

const NOME_COMPRESSAO: Record<number, string> = {
  1: "sem compressão",
  5: "LZW",
  8: "Deflate",
  32773: "PackBits",
  32946: "Deflate",
};

interface Entrada {
  tipo: number;
  quantidade: number;
  valores: number[];
  texto: string;
}

function lerUm(dv: DataView, tipo: number, pos: number, le: boolean): number {
  switch (tipo) {
    case 1:
    case 2:
    case 7:
      return dv.getUint8(pos);
    case 3:
      return dv.getUint16(pos, le);
    case 4:
      return dv.getUint32(pos, le);
    case 5:
      return dv.getUint32(pos, le) / (dv.getUint32(pos + 4, le) || 1);
    case 6:
      return dv.getInt8(pos);
    case 8:
      return dv.getInt16(pos, le);
    case 9:
      return dv.getInt32(pos, le);
    case 10:
      return dv.getInt32(pos, le) / (dv.getInt32(pos + 4, le) || 1);
    case 11:
      return dv.getFloat32(pos, le);
    case 12:
      return dv.getFloat64(pos, le);
    default:
      return 0;
  }
}

/** Lê o primeiro IFD (a primeira imagem do arquivo) num dicionário por tag. */
function lerIfd(dv: DataView, le: boolean, offset: number): Map<number, Entrada> {
  const tags = new Map<number, Entrada>();
  if (offset < 8 || offset + 2 > dv.byteLength) {
    throw new Error("Arquivo truncado: o índice de tags (IFD) aponta para fora do arquivo.");
  }
  const quantas = dv.getUint16(offset, le);
  for (let i = 0; i < quantas; i++) {
    const p = offset + 2 + i * 12;
    if (p + 12 > dv.byteLength) break;
    const tag = dv.getUint16(p, le);
    const tipo = dv.getUint16(p + 2, le);
    const quantidade = dv.getUint32(p + 4, le);
    const tam = TAM_TIPO[tipo];
    if (!tam) continue;
    const bytes = tam * quantidade;
    const base = bytes <= 4 ? p + 8 : dv.getUint32(p + 8, le);
    const valores: number[] = [];
    let texto = "";
    // Teto de sanidade: arquivo corrompido não pode virar alocação infinita.
    const limite = Math.min(quantidade, 1_000_000);
    if (base + tam * limite <= dv.byteLength) {
      if (tipo === 2) {
        for (let k = 0; k < limite; k++) {
          const c = dv.getUint8(base + k);
          if (c !== 0) texto += String.fromCharCode(c);
        }
      } else {
        for (let k = 0; k < limite; k++) valores.push(lerUm(dv, tipo, base + k * tam, le));
      }
    }
    tags.set(tag, { tipo, quantidade, valores, texto });
  }
  return tags;
}

const num = (tags: Map<number, Entrada>, tag: number, padrao: number): number =>
  tags.get(tag)?.valores[0] ?? padrao;

const lista = (tags: Map<number, Entrada>, tag: number): number[] => tags.get(tag)?.valores ?? [];

/* ------------------------------------------------------------------ */
/* Descompressão                                                       */
/* ------------------------------------------------------------------ */

function packbits(entrada: Uint8Array, tamanho: number): Uint8Array {
  const saida = new Uint8Array(tamanho);
  let i = 0;
  let o = 0;
  while (i < entrada.length && o < tamanho) {
    const n = (entrada[i++]! << 24) >> 24; // byte com sinal
    if (n >= 0) {
      for (let k = 0; k <= n && o < tamanho && i < entrada.length; k++) saida[o++] = entrada[i++]!;
    } else if (n !== -128) {
      const b = entrada[i++]!;
      for (let k = 0; k < 1 - n && o < tamanho; k++) saida[o++] = b;
    }
  }
  return saida;
}

/** LZW na variante do TIFF: MSB primeiro, 9→12 bits, com "early change". */
function lzw(entrada: Uint8Array, tamanho: number): Uint8Array {
  const saida = new Uint8Array(tamanho);
  let o = 0;
  let dic: Uint8Array[] = [];
  const reiniciar = () => {
    dic = new Array(258);
    for (let i = 0; i < 256; i++) dic[i] = Uint8Array.of(i);
    dic[256] = new Uint8Array(0);
    dic[257] = new Uint8Array(0);
  };
  reiniciar();

  let larguraCodigo = 9;
  let bit = 0;
  const totalBits = entrada.length * 8;
  const proximo = (): number => {
    if (bit + larguraCodigo > totalBits) return 257;
    let v = 0;
    for (let i = 0; i < larguraCodigo; i++) {
      const b = bit + i;
      v = (v << 1) | ((entrada[b >> 3]! >> (7 - (b & 7))) & 1);
    }
    bit += larguraCodigo;
    return v;
  };

  let anterior: Uint8Array | null = null;
  for (;;) {
    const codigo = proximo();
    if (codigo === 257) break;
    if (codigo === 256) {
      reiniciar();
      larguraCodigo = 9;
      anterior = null;
      continue;
    }
    let atual: Uint8Array;
    if (codigo < dic.length && dic[codigo]) {
      atual = dic[codigo]!;
      if (anterior) dic.push(concatenar(anterior, atual[0]!));
    } else {
      if (!anterior) break;
      atual = concatenar(anterior, anterior[0]!);
      dic.push(atual);
    }
    for (let i = 0; i < atual.length && o < tamanho; i++) saida[o++] = atual[i]!;
    anterior = atual;
    if (dic.length + 1 >= 1 << larguraCodigo && larguraCodigo < 12) larguraCodigo++;
    if (o >= tamanho) break;
  }
  return saida;
}

function concatenar(a: Uint8Array, b: number): Uint8Array {
  const s = new Uint8Array(a.length + 1);
  s.set(a, 0);
  s[a.length] = b;
  return s;
}

/**
 * Descompressão Deflate sem dependência: `DecompressionStream` é nativo no
 * navegador, no Node 18+ e no Bun, então o MESMO código serve ao leitor de
 * GeoTIFF (aqui), ao leitor de ZIP do CAR (`car.ts`) e ao decodificador de PNG
 * do servidor de elevação (`elevacao.functions.ts`).
 *
 * O `formato` importa e não é detalhe: `"deflate"` é o fluxo com envelope
 * zlib (2 bytes de cabeçalho + Adler-32 no fim), que é o que TIFF e PNG usam;
 * `"deflate-raw"` é o fluxo cru, que é o que o ZIP usa. `"auto"` tenta os dois,
 * para quem não sabe o que recebeu.
 */
export async function inflarDeflate(
  entrada: Uint8Array,
  formato: "deflate" | "deflate-raw" | "auto" = "auto",
): Promise<Uint8Array> {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("Este ambiente não descomprime Deflate (DecompressionStream ausente).");
  }
  const tentativas =
    formato === "auto" ? (["deflate", "deflate-raw"] as const) : ([formato] as const);
  for (const f of tentativas) {
    try {
      const fluxo = new Blob([entrada as BlobPart])
        .stream()
        .pipeThrough(new DecompressionStream(f));
      return new Uint8Array(await new Response(fluxo).arrayBuffer());
    } catch {
      /* tenta o próximo envelope */
    }
  }
  throw new Error("Bloco Deflate ilegível — arquivo provavelmente truncado.");
}

async function inflar(entrada: Uint8Array): Promise<Uint8Array> {
  return inflarDeflate(entrada, "auto");
}

async function descomprimir(
  bruto: Uint8Array,
  compressao: number,
  tamanhoEsperado: number,
): Promise<Uint8Array> {
  switch (compressao) {
    case 1:
    case 32771:
      return bruto;
    case 5:
      return lzw(bruto, tamanhoEsperado);
    case 8:
    case 32946:
      return inflar(bruto);
    case 32773:
      return packbits(bruto, tamanhoEsperado);
    default:
      throw new Error(
        `Compressão TIFF ${compressao} não suportada. ` +
          `Reexporte como “sem compressão”, Deflate, LZW ou PackBits.`,
      );
  }
}

/* ------------------------------------------------------------------ */
/* Amostras                                                            */
/* ------------------------------------------------------------------ */

/** Inverte a ordem dos bytes de cada amostra (arquivo big-endian). */
function trocarBytes(b: Uint8Array, tam: number): void {
  for (let i = 0; i + tam <= b.length; i += tam) {
    for (let j = 0; j < tam >> 1; j++) {
      const t = b[i + j]!;
      b[i + j] = b[i + tam - 1 - j]!;
      b[i + tam - 1 - j] = t;
    }
  }
}

type Vetor = Uint8Array | Int8Array | Uint16Array | Int16Array | Uint32Array | Int32Array;

/** Bloco de bytes → vetor tipado de amostras, já na ordem do host. */
function vetorDeAmostras(bytes: Uint8Array, bits: number, formato: number, le: boolean) {
  const tam = bits >> 3;
  // Cópia alinhada: o bloco descomprimido pode começar em offset ímpar.
  const copia = new Uint8Array(bytes.length - (bytes.length % tam));
  copia.set(bytes.subarray(0, copia.length));
  if (!le && tam > 1) trocarBytes(copia, tam);
  const buf = copia.buffer;
  if (formato === 3) {
    if (bits === 32) return new Float32Array(buf);
    if (bits === 64) return new Float64Array(buf);
    throw new Error(`Ponto flutuante de ${bits} bits não suportado.`);
  }
  if (formato === 2) {
    if (bits === 8) return new Int8Array(buf);
    if (bits === 16) return new Int16Array(buf);
    if (bits === 32) return new Int32Array(buf);
  } else {
    if (bits === 8) return new Uint8Array(buf);
    if (bits === 16) return new Uint16Array(buf);
    if (bits === 32) return new Uint32Array(buf);
  }
  throw new Error(`Amostra de ${bits} bits (formato ${formato}) não suportada.`);
}

/**
 * Preditor horizontal (tag 317 = 2): o arquivo guarda a DIFERENÇA para o
 * pixel anterior. A soma acumulada acontece no próprio tipo inteiro, que é
 * onde o transbordo tem o significado certo.
 */
function desfazerPreditor(
  v: ArrayLike<number> & Vetor,
  largura: number,
  linhas: number,
  spp: number,
) {
  for (let l = 0; l < linhas; l++) {
    const base = l * largura * spp;
    for (let i = spp; i < largura * spp; i++) {
      if (base + i >= v.length) return;
      v[base + i] = v[base + i]! + v[base + i - spp]!;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Georreferência                                                      */
/* ------------------------------------------------------------------ */

const METROS_POR_GRAU_LAT = 111320; // mesma constante de sensores.ts

interface Geo {
  /** Extensão métrica do recorte em leste-oeste e norte-sul. */
  larguraM: number;
  alturaM: number;
  crs: string;
  centro: { lat: number; lon: number } | null;
}

function lerGeo(tags: Map<number, Entrada>, largura: number, altura: number): Geo | null {
  const transformacao = lista(tags, TAG.transformacaoModelo);
  const escala = lista(tags, TAG.escalaModelo);
  const amarracao = lista(tags, TAG.amarracaoModelo);

  let px = 0;
  let py = 0;
  let origemX: number | null = null;
  let origemY: number | null = null;
  if (transformacao.length >= 16) {
    px = Math.abs(transformacao[0]!);
    py = Math.abs(transformacao[5]!);
    origemX = transformacao[3]!;
    origemY = transformacao[7]!;
  } else if (escala.length >= 2) {
    px = Math.abs(escala[0]!);
    py = Math.abs(escala[1]!);
    if (amarracao.length >= 6) {
      origemX = amarracao[3]!;
      origemY = amarracao[4]!;
    }
  }
  if (!(px > 0) || !(py > 0)) return null;

  // GeoKeyDirectory: 4 shorts de cabeçalho e 4 por chave. 1024 = tipo de
  // modelo (1 projetado, 2 geográfico).
  const chaves = lista(tags, TAG.chavesGeo);
  let tipoModelo = 0;
  for (let i = 4; i + 3 < chaves.length; i += 4) {
    if (chaves[i] === 1024) tipoModelo = chaves[i + 3]!;
  }
  // Sem a chave, o tamanho do pixel decide: 1 segundo de arco vale 0,000278°,
  // e nenhum MDE projetado tem pixel de 1 cm.
  const emGraus = tipoModelo === 2 || (tipoModelo === 0 && px < 0.01);

  if (emGraus) {
    const latCentro = origemY === null ? 0 : origemY - (altura * py) / 2;
    const lonCentro = origemX === null ? 0 : origemX + (largura * px) / 2;
    const mPorGrauLon = METROS_POR_GRAU_LAT * Math.max(0.05, Math.cos((latCentro * Math.PI) / 180));
    return {
      larguraM: largura * px * mPorGrauLon,
      alturaM: altura * py * METROS_POR_GRAU_LAT,
      crs: "geográfico (graus)",
      centro: origemX === null ? null : { lat: latCentro, lon: lonCentro },
    };
  }
  return {
    larguraM: largura * px,
    alturaM: altura * py,
    crs: "projetado (metros)",
    centro: null,
  };
}

/* ------------------------------------------------------------------ */
/* Leitura completa                                                    */
/* ------------------------------------------------------------------ */

export interface ResumoMde {
  largura: number;
  altura: number;
  compressao: string;
  bits: number;
  /** Lado quadrado adotado para o campo, em metros. */
  ladoM: number;
  /** true quando o lado NÃO veio das tags do arquivo (sem georreferência). */
  ladoEstimado: boolean;
  crs: string;
  /** Cota média do recorte (m). A grade é centrada nela. */
  cotaMediaM: number;
  /** Amplitude do relevo no recorte (m). */
  amplitudeM: number;
  /** Células sem dado que precisaram ser preenchidas. */
  semDado: number;
  centro: { lat: number; lon: number } | null;
}

export interface ResultadoMde {
  grade: GradeTerreno;
  resumo: ResumoMde;
}

/** Sentinelas universais de "sem dado" em MDE, além do que a tag 42113 disser. */
function invalido(v: number, semDadoDeclarado: number | null): boolean {
  if (!Number.isFinite(v)) return true;
  if (semDadoDeclarado !== null && Math.abs(v - semDadoDeclarado) < 1e-6) return true;
  return v <= -9998 || v <= -32767 || Math.abs(v) > 1e6;
}

/**
 * Lê um GeoTIFF de elevação e devolve a grade RES×RES pronta para
 * `definirGradeReal`.
 *
 * `ladoFallbackM` só é usado quando o arquivo não traz georreferência —
 * tipicamente o lado derivado de `Fazenda.areaHa`. Nesse caso `ladoEstimado`
 * volta `true` e a tela precisa dizer isso ao operador: é degradação, não
 * sucesso.
 */
export async function gradeDeGeoTiff(
  dados: ArrayBuffer,
  opcoes: { ladoFallbackM: number; nome?: string },
): Promise<ResultadoMde> {
  try {
    return await analisarGeoTiff(dados, opcoes);
  } catch (e) {
    // Rede de segurança: qualquer estouro de limite num arquivo corrompido
    // vira uma frase que o operador entende, nunca um "Out of bounds access"
    // no meio da demonstração.
    if (e instanceof RangeError) {
      throw new Error("Arquivo corrompido ou truncado: a leitura saiu dos limites do TIFF.");
    }
    throw e;
  }
}

async function analisarGeoTiff(
  dados: ArrayBuffer,
  opcoes: { ladoFallbackM: number; nome?: string },
): Promise<ResultadoMde> {
  if (dados.byteLength < 16) throw new Error("Arquivo vazio ou truncado demais para ser um TIFF.");
  const dv = new DataView(dados);
  const marca = dv.getUint16(0, true);
  const le = marca === 0x4949;
  if (!le && marca !== 0x4d4d) {
    throw new Error("Isto não é um TIFF: faltam os bytes 'II' ou 'MM' no início.");
  }
  const versao = dv.getUint16(2, le);
  if (versao === 43) {
    throw new Error("BigTIFF não é suportado. Reexporte como GeoTIFF clássico.");
  }
  if (versao !== 42) throw new Error(`Assinatura TIFF inesperada (${versao}).`);

  const tags = lerIfd(dv, le, dv.getUint32(4, le));
  const largura = num(tags, TAG.largura, 0);
  const altura = num(tags, TAG.altura, 0);
  if (largura < 2 || altura < 2) {
    throw new Error("GeoTIFF sem dimensões válidas (tags 256/257).");
  }
  const bits = num(tags, TAG.bitsPorAmostra, 8);
  const spp = num(tags, TAG.amostrasPorPixel, 1);
  const formato = num(tags, TAG.formatoAmostra, 1);
  const compressao = num(tags, TAG.compressao, 1);
  const preditor = num(tags, TAG.preditor, 1);
  const planar = num(tags, TAG.planar, 1);
  if (planar === 2 && spp > 1) {
    throw new Error("Bandas em planos separados não são suportadas — exporte só a banda de cota.");
  }
  if (preditor === 3) {
    throw new Error("Preditor de ponto flutuante (317=3) não suportado — reexporte sem preditor.");
  }
  if (preditor !== 1 && preditor !== 2) {
    throw new Error(`Preditor TIFF ${preditor} não suportado.`);
  }
  if (bits % 8 !== 0) throw new Error(`Amostra de ${bits} bits não suportada.`);

  const bruto = new Uint8Array(dados);
  const cru = new Float32Array(largura * altura);
  const tamAmostra = bits >> 3;

  const tileL = num(tags, TAG.tileLargura, 0);
  const tileA = num(tags, TAG.tileAltura, 0);
  const usaTiles = tileL > 0 && tileA > 0 && lista(tags, TAG.tileOffsets).length > 0;

  /** Um bloco que termina fora do arquivo é truncamento, não dado. */
  const exigirDentro = (inicio: number, tam: number, qual: string) => {
    if (inicio < 8 || tam <= 0 || inicio + tam > bruto.length) {
      throw new Error(`Arquivo truncado: o ${qual} termina fora do arquivo.`);
    }
  };

  const colocar = (
    v: ArrayLike<number>,
    larguraBloco: number,
    linhas: number,
    colBase: number,
    linBase: number,
  ) => {
    for (let l = 0; l < linhas; l++) {
      const y = linBase + l;
      if (y >= altura) break;
      for (let c = 0; c < larguraBloco; c++) {
        const x = colBase + c;
        if (x >= largura) continue;
        cru[y * largura + x] = v[(l * larguraBloco + c) * spp]!;
      }
    }
  };

  if (usaTiles) {
    const offsets = lista(tags, TAG.tileOffsets);
    const tamanhos = lista(tags, TAG.tileBytes);
    const porLinha = Math.ceil(largura / tileL);
    const esperado = tileL * tileA * spp * tamAmostra;
    for (let t = 0; t < offsets.length; t++) {
      const inicio = offsets[t]!;
      const tam = tamanhos[t] ?? esperado;
      exigirDentro(inicio, tam, `tile ${t + 1} de ${offsets.length}`);
      const bloco = await descomprimir(bruto.subarray(inicio, inicio + tam), compressao, esperado);
      const v = vetorDeAmostras(bloco, bits, formato, le);
      if (preditor === 2 && formato !== 3) desfazerPreditor(v as Vetor, tileL, tileA, spp);
      colocar(v, tileL, tileA, (t % porLinha) * tileL, Math.floor(t / porLinha) * tileA);
    }
  } else {
    const offsets = lista(tags, TAG.stripOffsets);
    if (!offsets.length) throw new Error("GeoTIFF sem strips nem tiles (tags 273/324 ausentes).");
    const tamanhos = lista(tags, TAG.stripBytes);
    const linhasPorStrip = num(tags, TAG.linhasPorStrip, altura);
    for (let s = 0; s < offsets.length; s++) {
      const linBase = s * linhasPorStrip;
      const linhas = Math.min(linhasPorStrip, altura - linBase);
      if (linhas <= 0) break;
      const esperado = largura * linhas * spp * tamAmostra;
      const inicio = offsets[s]!;
      const tam = tamanhos[s] ?? esperado;
      exigirDentro(inicio, tam, `strip ${s + 1} de ${offsets.length}`);
      const bloco = await descomprimir(bruto.subarray(inicio, inicio + tam), compressao, esperado);
      const v = vetorDeAmostras(bloco, bits, formato, le);
      if (preditor === 2 && formato !== 3) desfazerPreditor(v as Vetor, largura, linhas, spp);
      colocar(v, largura, linhas, 0, linBase);
    }
  }

  /* ---- sem dado ---- */
  const textoSemDado = tags.get(TAG.semDadoGdal)?.texto ?? "";
  const semDadoDeclarado = textoSemDado ? Number(textoSemDado.trim()) : null;
  const sentinela =
    semDadoDeclarado !== null && Number.isFinite(semDadoDeclarado) ? semDadoDeclarado : null;
  let soma = 0;
  let validos = 0;
  for (let i = 0; i < cru.length; i++) {
    if (!invalido(cru[i]!, sentinela)) {
      soma += cru[i]!;
      validos++;
    }
  }
  if (validos < cru.length * 0.05) {
    throw new Error("O arquivo não tem cota válida suficiente (mais de 95% sem dado).");
  }
  const mediaValidos = soma / validos;
  let semDado = 0;
  for (let i = 0; i < cru.length; i++) {
    if (invalido(cru[i]!, sentinela)) {
      cru[i] = mediaValidos;
      semDado++;
    }
  }

  /* ---- recorte quadrado + reamostragem ---- */
  const geo = lerGeo(tags, largura, altura);
  const larguraM = geo?.larguraM ?? 0;
  const alturaM = geo?.alturaM ?? 0;
  const temGeo = larguraM > 0 && alturaM > 0;

  // O campo do simulador é quadrado. Em vez de esticar um recorte retangular
  // (o que inventaria declive num eixo e apagaria no outro), corta-se o
  // quadrado métrico central — o relevo sai sem distorção.
  const ladoM = temGeo ? Math.min(larguraM, alturaM) : Math.max(50, opcoes.ladoFallbackM);
  let cortaL = largura;
  let cortaA = altura;
  if (temGeo) {
    cortaL = Math.max(2, Math.min(largura, Math.round((ladoM / larguraM) * largura)));
    cortaA = Math.max(2, Math.min(altura, Math.round((ladoM / alturaM) * altura)));
  }
  const offsetL = Math.floor((largura - cortaL) / 2);
  const offsetA = Math.floor((altura - cortaA) / 2);

  const alturas = new Float32Array(RES * RES);
  let min = Infinity;
  let max = -Infinity;
  let somaGrade = 0;
  for (let iz = 0; iz < RES; iz++) {
    // Linha 0 do TIFF é o NORTE; no campo, iz = 0 é o SUL (+z = norte).
    // Sem esta inversão o relevo entra espelhado e o gêmeo vira ficção.
    const fy = offsetA + ((RES - 1 - iz) * (cortaA - 1)) / (RES - 1);
    const y0 = Math.min(altura - 2, Math.floor(fy));
    const ty = fy - y0;
    for (let ix = 0; ix < RES; ix++) {
      const fx = offsetL + (ix * (cortaL - 1)) / (RES - 1);
      const x0 = Math.min(largura - 2, Math.floor(fx));
      const tx = fx - x0;
      const h00 = cru[y0 * largura + x0]!;
      const h10 = cru[y0 * largura + x0 + 1]!;
      const h01 = cru[(y0 + 1) * largura + x0]!;
      const h11 = cru[(y0 + 1) * largura + x0 + 1]!;
      const h = (h00 * (1 - tx) + h10 * tx) * (1 - ty) + (h01 * (1 - tx) + h11 * tx) * ty;
      alturas[iz * RES + ix] = h;
      somaGrade += h;
      if (h < min) min = h;
      if (h > max) max = h;
    }
  }

  const cotaMediaM = somaGrade / alturas.length;
  const amplitudeM = max - min;
  const nome = opcoes.nome ? `${opcoes.nome} · ` : "";
  const rotulo =
    `MDE · ${nome}${Math.round(ladoM)} m de lado · ` +
    `relevo ${amplitudeM.toFixed(1)} m` +
    (temGeo ? "" : " · escala estimada pela área cadastrada");

  return {
    grade: { fonte: "mde", lado: ladoM, res: RES, alturas, rotulo },
    resumo: {
      largura,
      altura,
      compressao: NOME_COMPRESSAO[compressao] ?? `código ${compressao}`,
      bits,
      ladoM,
      ladoEstimado: !temGeo,
      crs: geo?.crs ?? "sem georreferência",
      cotaMediaM,
      amplitudeM,
      semDado,
      centro: geo?.centro ?? null,
    },
  };
}

/* ------------------------------------------------------------------ */
/* Codec compacto para persistir a grade                               */
/* ------------------------------------------------------------------ */

/**
 * Passo de quantização da grade persistida: 1 decímetro.
 *
 * Um MDE aberto (SRTM, Copernicus, TOPODATA) tem erro vertical de vários
 * metros. Guardar a cota em decímetros joga fora precisão que o dado nunca
 * teve e corta o tamanho pela metade: 256×256 em float32 são 256 KB (350 KB em
 * base64); em int16 são 128 KB (171 KB em base64), que cabe folgado numa
 * coluna `text` do Postgres.
 */
export const PASSO_QUANTIZACAO_M = 0.1;

export function alturasParaBase64(alturas: Float32Array): string {
  const q = new Int16Array(alturas.length);
  for (let i = 0; i < alturas.length; i++) {
    const v = Math.round(alturas[i]! / PASSO_QUANTIZACAO_M);
    q[i] = Math.max(-32768, Math.min(32767, v));
  }
  const bytes = new Uint8Array(q.buffer);
  let s = "";
  const passo = 0x2000;
  for (let i = 0; i < bytes.length; i += passo) {
    s += String.fromCharCode(...bytes.subarray(i, i + passo));
  }
  return btoa(s);
}

export function base64ParaAlturas(b64: string): Float32Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const q = new Int16Array(bytes.buffer, 0, bytes.length >> 1);
  const alturas = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) alturas[i] = q[i]! * PASSO_QUANTIZACAO_M;
  return alturas;
}
