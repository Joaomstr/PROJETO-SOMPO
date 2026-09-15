/**
 * Elevação real automática: de um par lat/lon + lado do campo sai a grade de
 * relevo que o simulador 3D usa, sem o operador caçar GeoTIFF nenhum.
 *
 * É o passo que a frente 2 deixou documentado e não implementou
 * (`buscarElevacaoReal` em `terreno.functions.ts`). O que mudou desde então: o
 * caminho principal do produto passou a ser o ZIP do CAR, que traz o contorno
 * do imóvel mas NÃO traz altimetria — os shapefiles são 2D, com Z fixo em
 * [0, 0]. Sem esta função o gêmeo digital teria a forma certa e relevo
 * inventado, que é exatamente o que o projeto se recusa a fazer.
 *
 * POR QUE É SERVER FUNCTION E NÃO CÓDIGO DE NAVEGADOR
 * O bucket `elevation-tiles-prod` não manda cabeçalho CORS. Do navegador a
 * requisição morre no preflight, e nenhuma quantidade de código de cliente
 * resolve isso. Aqui a busca acontece no servidor, no mesmo desenho de
 * `mapa.functions.ts`: `requireSupabaseAuth`, tempo máximo por requisição, e
 * indisponibilidade voltando `degradado: true` com motivo — nunca um terreno
 * plano fingindo ser relevo real.
 *
 * A FONTE: AWS TERRAIN TILES, FORMATO TERRARIUM
 *   https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png
 * Pública, sem chave e sem cadastro — o que é requisito, não conveniência: o
 * critério do projeto é não depender de conta nossa em serviço de terceiro. (A
 * Elevation API do Google foi avaliada e descartada por isso: exige chave e
 * conta de faturamento.) Cada tile é um PNG RGB de 256×256 em que cada pixel
 * carrega a cota em metros codificada nos três canais:
 *
 *     elevação = (R × 256 + G + B ÷ 256) − 32768
 *
 * O dado por trás é uma composição de SRTM, Copernicus, ETOPO1 e fontes
 * nacionais — a mesma família de MDE de ~30 m que a frente 2 já tinha
 * apontado como o teto realista para cobertura aberta do Brasil.
 *
 * MOSAICO É OBRIGATÓRIO, NÃO OTIMIZAÇÃO
 * Um imóvel de fita, como o do CAR de teste (305 m no sentido leste-oeste e
 * 1 837 m no norte-sul), atravessa a borda entre dois tiles. Amostrar um tile
 * só devolve NaN em metade do campo. Então baixam-se TODOS os tiles que a
 * caixa do campo toca e costura-se antes de amostrar.
 *
 * SEM BIBLIOTECA DE PNG
 * O que se precisa de um PNG aqui é: juntar os blocos IDAT, inflar e desfazer
 * os filtros de linha. São cinco tipos de filtro e umas quarenta linhas. A
 * descompressão reaproveita `inflarDeflate` de `mde.ts` — a mesma que lê
 * Deflate no GeoTIFF e no ZIP do CAR. Uma dependência a mais em
 * `package.json` seria conflito de merge garantido com as outras frentes por
 * código que cabe neste arquivo.
 */

import { createServerFn } from "@tanstack/react-start";
import { alturasParaBase64, inflarDeflate } from "./mde";
import { localParaLatLon } from "./sensores";
import { RES_MAXIMA } from "./terreno";

const URL_TERRARIUM = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium";
const FONTE = "AWS Terrain Tiles (terrarium)";
const ATRIBUICAO =
  "Elevação: AWS Terrain Tiles — SRTM/Copernicus/ETOPO1 e fontes nacionais, domínio público";

/**
 * Teto de zoom: 14.
 *
 * Não é economia de banda, é honestidade. O dado por trás tem ~30 m de
 * resolução; em z14 o pixel já vale ~8,8 m nesta latitude, ou seja, o tile já
 * está interpolando. Ir a z15 quadruplica o número de tiles baixados para
 * receber a MESMA informação com mais pixels — relevo de mentira com aparência
 * de detalhe.
 */
const ZOOM_MAX = 14;
const ZOOM_MIN = 8;
/** Teto de tiles por consulta: 48 × 256 × 256 × 4 bytes ≈ 12 MB de mosaico. */
const TILES_MAXIMO = 48;
const TEMPO_MAXIMO_MS = 15000;

/* ------------------------------------------------------------------ */
/* Resposta                                                            */
/* ------------------------------------------------------------------ */

export interface RespostaElevacao {
  /**
   * Grade `res × res`, linha-maior (iz*res + ix), CENTRADA na cota média e
   * quantizada em decímetros (int16) + base64 — exatamente o codec que
   * `grades_terreno` já persiste. Vazia quando `degradado`.
   */
  alturasB64: string;
  res: number;
  ladoM: number;
  centro: { lat: number; lon: number };
  /** Nível de zoom escolhido e o que ele vale em metros por pixel. */
  zoom: number;
  resolucaoFonteM: number;
  tiles: number;
  tilesX: number;
  tilesY: number;
  /** Cotas ABSOLUTAS do recorte, em metros acima do nível do mar. */
  cotaMinM: number;
  cotaMaxM: number;
  cotaMediaM: number;
  /** `cotaMax − cotaMin`. */
  desnivelM: number;
  /** Declive geral do recorte: desnível ÷ lado do campo, em %. */
  declivePctGeral: number;
  /** Média do declive local amostra a amostra, em %. */
  declivePctMedio: number;
  /** Maior declive local encontrado, em %. */
  declivePctMaximo: number;
  fonte: string;
  atribuicao: string;
  /** Texto pronto para `GradeTerreno.rotulo`. */
  rotulo: string;
  degradado: boolean;
  detalhe?: string;
}

function vazia(
  ladoM: number,
  centro: { lat: number; lon: number },
  motivo: string,
  res = RES_MAXIMA,
): RespostaElevacao {
  return {
    alturasB64: "",
    res,
    ladoM,
    centro,
    zoom: 0,
    resolucaoFonteM: 0,
    tiles: 0,
    tilesX: 0,
    tilesY: 0,
    cotaMinM: 0,
    cotaMaxM: 0,
    cotaMediaM: 0,
    desnivelM: 0,
    declivePctGeral: 0,
    declivePctMedio: 0,
    declivePctMaximo: 0,
    fonte: FONTE,
    atribuicao: ATRIBUICAO,
    rotulo: "",
    degradado: true,
    detalhe: motivo,
  };
}

/* ------------------------------------------------------------------ */
/* PNG                                                                 */
/* ------------------------------------------------------------------ */

const ASSINATURA_PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

interface ImagemPng {
  largura: number;
  altura: number;
  canais: number;
  /** `largura * altura * canais` bytes, sem filtro. */
  pixels: Uint8Array;
}

/** Preditor Paeth (filtro 4 do PNG): escolhe o vizinho mais próximo da soma. */
function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

async function decodificarPng(bytes: Uint8Array): Promise<ImagemPng> {
  for (let i = 0; i < 8; i++) {
    if (bytes[i] !== ASSINATURA_PNG[i]) throw new Error("O tile não é um PNG válido.");
  }
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let largura = 0;
  let altura = 0;
  let profundidade = 0;
  let tipoCor = -1;
  const blocos: Uint8Array[] = [];

  let p = 8;
  while (p + 8 <= bytes.byteLength) {
    const tamanho = dv.getUint32(p, false);
    const tipo = String.fromCharCode(bytes[p + 4]!, bytes[p + 5]!, bytes[p + 6]!, bytes[p + 7]!);
    const inicio = p + 8;
    if (inicio + tamanho > bytes.byteLength) break;
    if (tipo === "IHDR") {
      largura = dv.getUint32(inicio, false);
      altura = dv.getUint32(inicio + 4, false);
      profundidade = bytes[inicio + 8]!;
      tipoCor = bytes[inicio + 9]!;
      if (bytes[inicio + 12] !== 0) throw new Error("PNG entrelaçado (Adam7) não é suportado.");
    } else if (tipo === "IDAT") {
      blocos.push(bytes.subarray(inicio, inicio + tamanho));
    } else if (tipo === "IEND") {
      break;
    }
    p = inicio + tamanho + 4; // + CRC
  }

  if (!largura || !altura) throw new Error("PNG sem cabeçalho IHDR legível.");
  if (profundidade !== 8) throw new Error(`PNG de ${profundidade} bits por canal não suportado.`);
  // 2 = RGB, 6 = RGBA. O terrarium usa 2; aceitar 6 custa uma linha.
  const canais = tipoCor === 2 ? 3 : tipoCor === 6 ? 4 : 0;
  if (!canais) throw new Error(`PNG de tipo de cor ${tipoCor} não suportado (esperado RGB).`);
  if (!blocos.length) throw new Error("PNG sem blocos IDAT.");

  let total = 0;
  for (const b of blocos) total += b.byteLength;
  const comprimido = new Uint8Array(total);
  let onde = 0;
  for (const b of blocos) {
    comprimido.set(b, onde);
    onde += b.byteLength;
  }
  // IDAT é Deflate COM envelope zlib — o mesmo caso do TIFF, não o do ZIP.
  const cru = await inflarDeflate(comprimido, "deflate");

  const bytesPorLinha = largura * canais;
  if (cru.byteLength < altura * (bytesPorLinha + 1)) {
    throw new Error("PNG truncado: faltam linhas depois de descomprimir.");
  }

  const pixels = new Uint8Array(altura * bytesPorLinha);
  let lido = 0;
  for (let y = 0; y < altura; y++) {
    const filtro = cru[lido++]!;
    const linha = y * bytesPorLinha;
    const acima = linha - bytesPorLinha;
    for (let x = 0; x < bytesPorLinha; x++) {
      const esquerda = x >= canais ? pixels[linha + x - canais]! : 0;
      const cima = y > 0 ? pixels[acima + x]! : 0;
      const diagonal = x >= canais && y > 0 ? pixels[acima + x - canais]! : 0;
      const v = cru[lido++]!;
      let saida: number;
      switch (filtro) {
        case 0:
          saida = v;
          break;
        case 1:
          saida = v + esquerda;
          break;
        case 2:
          saida = v + cima;
          break;
        case 3:
          saida = v + ((esquerda + cima) >> 1);
          break;
        case 4:
          saida = v + paeth(esquerda, cima, diagonal);
          break;
        default:
          throw new Error(`Filtro PNG ${filtro} desconhecido na linha ${y}.`);
      }
      pixels[linha + x] = saida & 0xff;
    }
  }
  return { largura, altura, canais, pixels };
}

/* ------------------------------------------------------------------ */
/* Mercator / tiles                                                    */
/* ------------------------------------------------------------------ */

const TAM_TILE = 256;
/** Circunferência equatorial ÷ 256, base do cálculo de metros por pixel. */
const METROS_POR_PIXEL_Z0 = 156543.03392804097;

export function tileDeLon(lon: number, z: number): number {
  return ((lon + 180) / 360) * 2 ** z;
}

export function tileDeLat(lat: number, z: number): number {
  const r = (Math.max(-85.05, Math.min(85.05, lat)) * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
}

export function resolucaoM(lat: number, z: number): number {
  return (METROS_POR_PIXEL_Z0 * Math.cos((lat * Math.PI) / 180)) / 2 ** z;
}

async function baixarTile(z: number, x: number, y: number): Promise<Uint8Array> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TEMPO_MAXIMO_MS);
  try {
    const r = await fetch(`${URL_TERRARIUM}/${z}/${x}/${y}.png`, { signal: ctrl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status} no tile ${z}/${x}/${y}`);
    return new Uint8Array(await r.arrayBuffer());
  } finally {
    clearTimeout(t);
  }
}

/* ------------------------------------------------------------------ */
/* Pipeline puro                                                       */
/* ------------------------------------------------------------------ */

/**
 * O resultado numérico do pipeline, antes de virar resposta de servidor.
 * Existe separado da server function para a bancada poder provar o mosaico,
 * a reamostragem e as estatísticas SEM sessão do Supabase — a autenticação
 * protege o endpoint, não a matemática.
 */
export interface GradeElevacaoBruta {
  /** `res × res`, linha-maior, já CENTRADA na cota média. */
  alturas: Float32Array;
  res: number;
  ladoM: number;
  centro: { lat: number; lon: number };
  zoom: number;
  resolucaoFonteM: number;
  tiles: number;
  tilesX: number;
  tilesY: number;
  cotaMinM: number;
  cotaMaxM: number;
  cotaMediaM: number;
  desnivelM: number;
  declivePctGeral: number;
  declivePctMedio: number;
  declivePctMaximo: number;
  rotulo: string;
}

/**
 * Do par lat/lon + lado do campo até a grade de relevo pronta.
 * Falha vira `{ grade: null, erro }` — quem decide o que fazer com ela é o
 * chamador (a server function devolve `degradado`, a bancada reprova o teste).
 */
export async function montarGradeDeElevacao(dados: {
  lat: number;
  lon: number;
  ladoM: number;
  origem?: string;
  /** Amostras por lado da grade (padrão: a fina do gêmeo). */
  res?: number;
}): Promise<{ grade: GradeElevacaoBruta | null; erro: string | null }> {
  const centro = { lat: dados.lat, lon: dados.lon };
  const ladoM = dados.ladoM;
  const RES = Math.min(RES_MAXIMA, Math.max(64, Math.floor(dados.res ?? RES_MAXIMA)));

  /* ---- 1. zoom: o mais barato que ainda resolve a grade ---- */
  // A grade tem RES amostras no lado; pedir tile mais fino que o passo da
  // grade é baixar bytes para jogar fora na reamostragem.
  const passoDaGradeM = ladoM / (RES - 1);
  let zoom = ZOOM_MIN;
  while (zoom < ZOOM_MAX && resolucaoM(centro.lat, zoom) > passoDaGradeM) zoom++;

  /* ---- 2. quais tiles a caixa do campo toca ---- */
  // A caixa vem da MESMA projeção local que a telemetria usa
  // (`sensores.ts`), para o recorte de relevo cair exatamente sobre o
  // recorte de geometria do CAR. Meia diagonal de folga porque o campo é
  // quadrado em metros locais e a grade de tiles é quadrada em Mercator —
  // as duas não se alinham.
  const metade = ladoM / 2;
  const cantoSO = localParaLatLon(-metade, -metade, centro.lat, centro.lon);
  const cantoNE = localParaLatLon(metade, metade, centro.lat, centro.lon);

  let x0 = 0;
  let x1 = 0;
  let y0 = 0;
  let y1 = 0;
  let quantos = 0;
  for (;;) {
    x0 = Math.floor(tileDeLon(cantoSO.lon, zoom));
    x1 = Math.floor(tileDeLon(cantoNE.lon, zoom));
    // Em Mercator o eixo Y cresce para o SUL: o canto norte tem o menor y.
    y0 = Math.floor(tileDeLat(cantoNE.lat, zoom));
    y1 = Math.floor(tileDeLat(cantoSO.lat, zoom));
    quantos = (x1 - x0 + 1) * (y1 - y0 + 1);
    if (quantos <= TILES_MAXIMO || zoom <= ZOOM_MIN) break;
    zoom--;
  }
  if (quantos > TILES_MAXIMO) {
    return {
      grade: null,
      erro: `O recorte precisaria de ${quantos} tiles, acima do teto de ${TILES_MAXIMO}.`,
    };
  }

  /* ---- 3. baixar e costurar ---- */
  const nx = x1 - x0 + 1;
  const ny = y1 - y0 + 1;
  const largura = nx * TAM_TILE;
  const altura = ny * TAM_TILE;
  const mosaico = new Float32Array(largura * altura);
  const limite = 2 ** zoom;

  const pedidos: Array<Promise<void>> = [];
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      // Longitude dá a volta ao mundo; latitude não.
      const xEnvolvido = ((tx % limite) + limite) % limite;
      if (ty < 0 || ty >= limite) {
        return { grade: null, erro: `O recorte sai da cobertura de tiles em z${zoom}.` };
      }
      pedidos.push(
        (async () => {
          let bruto: Uint8Array;
          try {
            bruto = await baixarTile(zoom, xEnvolvido, ty);
          } catch {
            // Uma tentativa a mais: instabilidade momentânea de CDN é o
            // motivo mais comum de falha e não merece derrubar o fluxo.
            bruto = await baixarTile(zoom, xEnvolvido, ty);
          }
          const png = await decodificarPng(bruto);
          if (png.largura !== TAM_TILE || png.altura !== TAM_TILE) {
            throw new Error(`Tile ${zoom}/${xEnvolvido}/${ty} veio ${png.largura}×${png.altura}.`);
          }
          const baseX = (tx - x0) * TAM_TILE;
          const baseY = (ty - y0) * TAM_TILE;
          const c = png.canais;
          for (let l = 0; l < TAM_TILE; l++) {
            const destino = (baseY + l) * largura + baseX;
            const origem = l * TAM_TILE * c;
            for (let k = 0; k < TAM_TILE; k++) {
              const r = png.pixels[origem + k * c]!;
              const g = png.pixels[origem + k * c + 1]!;
              const b = png.pixels[origem + k * c + 2]!;
              mosaico[destino + k] = r * 256 + g + b / 256 - 32768;
            }
          }
        })(),
      );
    }
  }

  try {
    await Promise.all(pedidos);
  } catch (e) {
    // O undici esconde a causa real dentro de `TypeError: fetch failed`;
    // sem ela, "não respondeu" não diz se foi DNS, TLS ou proxy.
    const causa = (e as { cause?: { code?: string; message?: string } }).cause;
    const detalheCausa = causa ? ` [${causa.code ?? ""} ${causa.message ?? ""}]` : "";
    return {
      grade: null,
      erro:
        `A fonte de elevação não respondeu: ${e instanceof Error ? e.message : "erro desconhecido"}${detalheCausa}. ` +
        "O relevo NÃO foi trocado — nenhum terreno plano foi inventado no lugar dele. " +
        "Tente de novo em instantes ou suba um MDE (GeoTIFF) pelo caminho manual.",
    };
  }

  /* ---- 4. reamostrar para a grade do simulador ---- */
  // Amostragem BICÚBICA (Catmull-Rom) no espaço de PIXEL do mosaico. A grade
  // do simulador tem célula de poucos metros e o dado, de ~30 m: com bilinear
  // cada posto do MDE virava um vinco de sombra no relevo, visível de perto.
  // A cúbica é contínua na inclinação e o morro fica morro, não pirâmide.
  // Cada amostra da grade é convertida de metros locais para lat/lon
  // (projeção de `sensores.ts`) e de lat/lon para pixel global (Mercator) —
  // as duas projeções coexistem sem se misturar.
  const passo = ladoM / (RES - 1);
  const alturas = new Float32Array(RES * RES);
  let min = Infinity;
  let max = -Infinity;
  let soma = 0;
  const amostra = (x: number, y: number) =>
    mosaico[
      Math.max(0, Math.min(altura - 1, y)) * largura + Math.max(0, Math.min(largura - 1, x))
    ]!;
  const cubica = (p0: number, p1: number, p2: number, p3: number, t: number) =>
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
  for (let iz = 0; iz < RES; iz++) {
    const zLocal = -metade + iz * passo;
    for (let ix = 0; ix < RES; ix++) {
      const xLocal = -metade + ix * passo;
      const p = localParaLatLon(xLocal, zLocal, centro.lat, centro.lon);
      const px = tileDeLon(p.lon, zoom) * TAM_TILE - x0 * TAM_TILE;
      const py = tileDeLat(p.lat, zoom) * TAM_TILE - y0 * TAM_TILE;
      const cx = Math.max(0, Math.min(largura - 2, Math.floor(px)));
      const cy = Math.max(0, Math.min(altura - 2, Math.floor(py)));
      const tx = Math.max(0, Math.min(1, px - cx));
      const ty = Math.max(0, Math.min(1, py - cy));
      const l0 = cubica(
        amostra(cx - 1, cy - 1),
        amostra(cx, cy - 1),
        amostra(cx + 1, cy - 1),
        amostra(cx + 2, cy - 1),
        tx,
      );
      const l1 = cubica(
        amostra(cx - 1, cy),
        amostra(cx, cy),
        amostra(cx + 1, cy),
        amostra(cx + 2, cy),
        tx,
      );
      const l2 = cubica(
        amostra(cx - 1, cy + 1),
        amostra(cx, cy + 1),
        amostra(cx + 1, cy + 1),
        amostra(cx + 2, cy + 1),
        tx,
      );
      const l3 = cubica(
        amostra(cx - 1, cy + 2),
        amostra(cx, cy + 2),
        amostra(cx + 1, cy + 2),
        amostra(cx + 2, cy + 2),
        tx,
      );
      const h = cubica(l0, l1, l2, l3, ty);
      if (!Number.isFinite(h)) {
        return { grade: null, erro: "O mosaico ficou com buraco — recorte fora da cobertura." };
      }
      alturas[iz * RES + ix] = h;
      soma += h;
      if (h < min) min = h;
      if (h > max) max = h;
    }
  }

  const cotaMediaM = soma / alturas.length;
  const desnivelM = max - min;

  /* ---- 5. declive medido, não estimado ---- */
  let somaDeclive = 0;
  let maiorDeclive = 0;
  let contados = 0;
  for (let iz = 1; iz < RES - 1; iz++) {
    for (let ix = 1; ix < RES - 1; ix++) {
      const dzx = (alturas[iz * RES + ix + 1]! - alturas[iz * RES + ix - 1]!) / (2 * passo);
      const dzz = (alturas[(iz + 1) * RES + ix]! - alturas[(iz - 1) * RES + ix]!) / (2 * passo);
      const g = Math.hypot(dzx, dzz) * 100;
      somaDeclive += g;
      if (g > maiorDeclive) maiorDeclive = g;
      contados++;
    }
  }

  /* ---- 6. centrar na cota média (o mundo do simulador vive em Y = 0) ---- */
  for (let i = 0; i < alturas.length; i++) alturas[i] = alturas[i]! - cotaMediaM;

  const origem = dados.origem ? ` · ${dados.origem}` : "";
  const rotulo =
    `Relevo real · ${FONTE} z${zoom}${origem} · ` +
    `${Math.round(ladoM)} m de lado · desnível ${desnivelM.toFixed(1)} m`;

  return {
    grade: {
      alturas,
      res: RES,
      ladoM,
      centro,
      zoom,
      resolucaoFonteM: resolucaoM(centro.lat, zoom),
      tiles: quantos,
      tilesX: nx,
      tilesY: ny,
      cotaMinM: min,
      cotaMaxM: max,
      cotaMediaM,
      desnivelM,
      declivePctGeral: (desnivelM / ladoM) * 100,
      declivePctMedio: contados ? somaDeclive / contados : 0,
      declivePctMaximo: maiorDeclive,
      rotulo,
    },
    erro: null,
  };
}

/* ------------------------------------------------------------------ */
/* Server function                                                     */
/* ------------------------------------------------------------------ */

// SEM autenticação nesta fase — o portal está aberto por decisão de produto
// (26/08/2026). A função não lê nem escreve dado sensível: baixa tile público
// de elevação; o único efeito é uma linha de auditoria com ator "portal-aberto".
export const buscarElevacaoReal = createServerFn({ method: "POST" })
  .inputValidator(
    (d: {
      lat: number;
      lon: number;
      ladoM: number;
      /** Procedência para o rótulo (ex.: "CAR SP-3502200"). */
      origem?: string;
      /** Para o registro em `auditoria`. */
      fazendaId?: string;
      /** Amostras por lado (64..512; padrão 512 — a grade fina do gêmeo). */
      res?: number;
    }) => d,
  )
  .handler(async ({ data }): Promise<RespostaElevacao> => {
    const centro = { lat: Number(data.lat), lon: Number(data.lon) };
    const ladoM = Number(data.ladoM);
    if (!Number.isFinite(centro.lat) || Math.abs(centro.lat) > 85) {
      return vazia(ladoM, centro, `Latitude inválida (${data.lat}).`);
    }
    if (!Number.isFinite(centro.lon) || Math.abs(centro.lon) > 180) {
      return vazia(ladoM, centro, `Longitude inválida (${data.lon}).`);
    }
    if (!Number.isFinite(ladoM) || ladoM < 50 || ladoM > 20000) {
      return vazia(ladoM, centro, `Lado do campo fora do razoável (${data.ladoM} m).`);
    }

    let resultado: { grade: GradeElevacaoBruta | null; erro: string | null };
    try {
      resultado = await montarGradeDeElevacao({
        lat: centro.lat,
        lon: centro.lon,
        ladoM,
        ...(data.origem ? { origem: data.origem } : {}),
        ...(data.res ? { res: data.res } : {}),
      });
    } catch (e) {
      resultado = {
        grade: null,
        erro: e instanceof Error ? e.message : "erro desconhecido no pipeline de elevação",
      };
    }
    const grade = resultado.grade;
    if (!grade) {
      return vazia(ladoM, centro, resultado.erro ?? "A fonte de elevação não respondeu.");
    }

    /* ---- auditoria: melhor esforço, nunca derruba a resposta ---- */
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin.from("auditoria").insert({
        ator: "portal-aberto",
        perfil: "sistema",
        tipo: "config",
        entidade: "grades_terreno",
        entidade_id: data.fazendaId ?? "",
        resumo:
          `Elevação real buscada em ${FONTE} z${grade.zoom}: ${grade.tiles} tile(s), ` +
          `${Math.round(ladoM)} m de lado em ${centro.lat.toFixed(6)}, ${centro.lon.toFixed(6)} — ` +
          `cota ${grade.cotaMinM.toFixed(1)}–${grade.cotaMaxM.toFixed(1)} m, desnível ${grade.desnivelM.toFixed(1)} m` +
          (data.origem ? ` (${data.origem})` : ""),
        chave: `elev-${data.fazendaId ?? "sem-fazenda"}-${Date.now()}`,
      });
    } catch {
      /* auditoria indisponível não invalida o relevo já obtido */
    }

    return {
      alturasB64: alturasParaBase64(grade.alturas),
      res: grade.res,
      ladoM: grade.ladoM,
      centro: grade.centro,
      zoom: grade.zoom,
      resolucaoFonteM: grade.resolucaoFonteM,
      tiles: grade.tiles,
      tilesX: grade.tilesX,
      tilesY: grade.tilesY,
      cotaMinM: grade.cotaMinM,
      cotaMaxM: grade.cotaMaxM,
      cotaMediaM: grade.cotaMediaM,
      desnivelM: grade.desnivelM,
      declivePctGeral: grade.declivePctGeral,
      declivePctMedio: grade.declivePctMedio,
      declivePctMaximo: grade.declivePctMaximo,
      fonte: FONTE,
      atribuicao: ATRIBUICAO,
      rotulo: grade.rotulo,
      degradado: false,
    };
  });
