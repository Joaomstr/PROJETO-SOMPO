/**
 * Imagem de satélite do recorte da fazenda — montada NO NAVEGADOR.
 *
 * Por que no cliente, ao contrário da elevação (que é server function): a
 * fonte de imagem (Esri World Imagery) responde com `Access-Control-Allow-
 * Origin: *`, então o navegador baixa os tiles direto e compõe num canvas —
 * sem custo de servidor, sem re-codificação de imagem em Node e, de quebra,
 * imune ao proxy corporativo que intercepta TLS (o navegador confia no
 * certificado da máquina; o Node precisou de `--use-system-ca`).
 *
 * A FONTE: Esri World Imagery — pública, sem chave, exige só atribuição.
 *   https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}
 * Em z17 o pixel vale ~1,1 m nesta latitude: casa, galpão, mata e carreador
 * aparecem. (A Elevation/Maps API do Google exige chave e faturamento — fora
 * do critério do projeto de não depender de cadastro próprio.)
 *
 * ALINHAMENTO
 * A imagem cobre exatamente o quadrado local [-metade, +metade]² do campo. O
 * canvas é desenhado no espaço de pixels de Mercator (onde os tiles vivem) e
 * recortado pela caixa do quadrado; o erro de projeção entre o plano local
 * (equirretangular na sede) e o Mercator, num campo de até 4 km em latitude
 * de fazenda, fica abaixo de um pixel — invisível e irrelevante para física,
 * que nem lê esta imagem. A linha 0 do canvas é o NORTE do campo.
 */
import { localParaLatLon } from "./sensores";
import { tileDeLat, tileDeLon, resolucaoM } from "./elevacao.functions";
import type { TexturaSatelite } from "./terreno";

const URL_IMAGEM =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile";
export const ATRIBUICAO_IMAGEM =
  "Imagem: Esri World Imagery — Maxar, Earthstar Geographics e comunidade de usuários GIS";

const TAM_TILE = 256;
/** Teto de tiles: 16×16 cobre 4 km em z18. ~15 KB cada — cabe com folga. */
const TILES_MAXIMO = 256;
/** Alvo de resolução: ~2 px/m — dirigindo rente ao chão, 1 px/m borra. */
const CANVAS_MAXIMO = 4096;
const TEMPO_MAXIMO_MS = 20000;

async function baixarTile(z: number, x: number, y: number): Promise<ImageBitmap> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TEMPO_MAXIMO_MS);
  try {
    // Ordem do Esri: {z}/{y}/{x} — diferente do padrão OSM {z}/{x}/{y}.
    const r = await fetch(`${URL_IMAGEM}/${z}/${y}/${x}`, { signal: ctrl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status} no tile de imagem ${z}/${y}/${x}`);
    return await createImageBitmap(await r.blob());
  } finally {
    clearTimeout(t);
  }
}

/**
 * Baixa e costura a imagem do recorte. Lança em caso de falha — quem chama
 * decide se o terreno segue sem textura (segue: imagem é acabamento, não dado
 * de física).
 */
export async function montarTexturaSatelite(dados: {
  lat: number;
  lon: number;
  ladoM: number;
}): Promise<TexturaSatelite> {
  const { lat, lon, ladoM } = dados;
  const metade = ladoM / 2;

  /* ---- zoom: 1 px ≥ 1 m, respeitando o teto de tiles ---- */
  let zoom = 19;
  for (;;) {
    const cantoSO = localParaLatLon(-metade, -metade, lat, lon);
    const cantoNE = localParaLatLon(metade, metade, lat, lon);
    const x0 = Math.floor(tileDeLon(cantoSO.lon, zoom));
    const x1 = Math.floor(tileDeLon(cantoNE.lon, zoom));
    const y0 = Math.floor(tileDeLat(cantoNE.lat, zoom));
    const y1 = Math.floor(tileDeLat(cantoSO.lat, zoom));
    const quantos = (x1 - x0 + 1) * (y1 - y0 + 1);
    const pxPorM = 1 / resolucaoM(lat, zoom);
    if ((quantos <= TILES_MAXIMO && pxPorM <= 2.1) || zoom <= 12) break;
    zoom--;
  }

  const cantoSO = localParaLatLon(-metade, -metade, lat, lon);
  const cantoNE = localParaLatLon(metade, metade, lat, lon);
  // Caixa do campo em pixels GLOBAIS de Mercator (fração de tile × 256).
  const pxOeste = tileDeLon(cantoSO.lon, zoom) * TAM_TILE;
  const pxLeste = tileDeLon(cantoNE.lon, zoom) * TAM_TILE;
  const pxNorte = tileDeLat(cantoNE.lat, zoom) * TAM_TILE;
  const pxSul = tileDeLat(cantoSO.lat, zoom) * TAM_TILE;

  const larguraPx = pxLeste - pxOeste;
  const alturaPx = pxSul - pxNorte;
  const escala = Math.min(1, CANVAS_MAXIMO / Math.max(larguraPx, alturaPx));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(64, Math.round(larguraPx * escala));
  canvas.height = Math.max(64, Math.round(alturaPx * escala));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D indisponível neste navegador.");
  ctx.imageSmoothingQuality = "high";

  const x0 = Math.floor(pxOeste / TAM_TILE);
  const x1 = Math.floor(pxLeste / TAM_TILE);
  const y0 = Math.floor(pxNorte / TAM_TILE);
  const y1 = Math.floor(pxSul / TAM_TILE);
  const limite = 2 ** zoom;

  const pedidos: Array<Promise<void>> = [];
  let baixados = 0;
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (ty < 0 || ty >= limite) throw new Error(`Recorte fora da cobertura em z${zoom}.`);
      const xEnvolvido = ((tx % limite) + limite) % limite;
      pedidos.push(
        baixarTile(zoom, xEnvolvido, ty).then((img) => {
          ctx.drawImage(
            img,
            (tx * TAM_TILE - pxOeste) * escala,
            (ty * TAM_TILE - pxNorte) * escala,
            TAM_TILE * escala + 0.5,
            TAM_TILE * escala + 0.5,
          );
          img.close();
          baixados++;
        }),
      );
    }
  }
  await Promise.all(pedidos);

  // Amostra 256×256 para a classificação de cobertura (árvore/telhado/água):
  // classificar no tamanho cheio custaria 16× mais e não muda o resultado,
  // porque cada célula da grade de cobertura já cobre vários metros.
  const mini = document.createElement("canvas");
  mini.width = 256;
  mini.height = 256;
  const mctx = mini.getContext("2d");
  let celulas: { res: number; rgba: Uint8ClampedArray } | undefined;
  if (mctx) {
    mctx.drawImage(canvas, 0, 0, 256, 256);
    celulas = { res: 256, rgba: mctx.getImageData(0, 0, 256, 256).data };
  }

  return {
    // JPEG: a imagem de satélite não tem transparência e o data-URL cai de
    // ~8 MB (PNG) para ~400 KB sem diferença visível sobre o relevo.
    dataUrl: canvas.toDataURL("image/jpeg", 0.85),
    ...(celulas ? { celulas } : {}),
    ladoM,
    zoom,
    resolucaoM: resolucaoM(lat, zoom),
    tiles: baixados,
    atribuicao: ATRIBUICAO_IMAGEM,
  };
}

/* ------------------------------------------------------------------ */
/* Ortofoto do drone                                                   */
/* ------------------------------------------------------------------ */

/**
 * Costura a ORTOFOTO do operador (voo de drone) por cima da imagem de
 * satélite: dentro do retângulo do imóvel entra a foto de centímetros; fora
 * dele continua o satélite dando contexto. A premissa, dita na tela: a imagem
 * precisa estar com o NORTE PARA CIMA e cobrir o imóvel inteiro (é o recorte
 * padrão que WebODM/Pix4D exportam a partir do contorno).
 */
export async function aplicarOrtofoto(dados: {
  arquivo: Blob;
  base: TexturaSatelite | null;
  ladoM: number;
  /** Retângulo do imóvel em metros locais (+x leste, +z norte). */
  retangulo: { minX: number; maxX: number; minZ: number; maxZ: number };
}): Promise<TexturaSatelite> {
  const { base, ladoM, retangulo } = dados;
  const imagem = await createImageBitmap(dados.arquivo);

  const larguraCanvas = 4096;
  const canvas = document.createElement("canvas");
  canvas.width = larguraCanvas;
  canvas.height = larguraCanvas;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D indisponível neste navegador.");
  ctx.imageSmoothingQuality = "high";

  // Fundo: o satélite que já existe, ou um verde neutro sem rede.
  if (base) {
    const fundo = await createImageBitmap(await (await fetch(base.dataUrl)).blob());
    ctx.drawImage(fundo, 0, 0, larguraCanvas, larguraCanvas);
    fundo.close();
  } else {
    ctx.fillStyle = "#55663f";
    ctx.fillRect(0, 0, larguraCanvas, larguraCanvas);
  }

  // Metros locais → pixel do canvas (linha 0 = norte = +z máximo).
  const metade = ladoM / 2;
  const px = (x: number) => ((x + metade) / ladoM) * larguraCanvas;
  const py = (z: number) => ((metade - z) / ladoM) * larguraCanvas;
  const x0 = px(retangulo.minX);
  const y0 = py(retangulo.maxZ);
  ctx.drawImage(imagem, x0, y0, px(retangulo.maxX) - x0, py(retangulo.minZ) - y0);
  imagem.close();

  const mini = document.createElement("canvas");
  mini.width = 256;
  mini.height = 256;
  const mctx = mini.getContext("2d");
  let celulas: { res: number; rgba: Uint8ClampedArray } | undefined;
  if (mctx) {
    mctx.drawImage(canvas, 0, 0, 256, 256);
    celulas = { res: 256, rgba: mctx.getImageData(0, 0, 256, 256).data };
  }

  return {
    dataUrl: canvas.toDataURL("image/jpeg", 0.88),
    ...(celulas ? { celulas } : {}),
    ladoM,
    zoom: 0,
    resolucaoM: (retangulo.maxX - retangulo.minX) / 4096,
    tiles: 0,
    atribuicao:
      "Ortofoto do operador (voo de drone)" + (base ? ` · fundo: ${base.atribuicao}` : ""),
  };
}

/* ------------------------------------------------------------------ */
/* Camadas do CAR pintadas no chão                                     */
/* ------------------------------------------------------------------ */

import type { RecorteCar } from "./terreno";

/**
 * Pinta APP, Reserva Legal e a divisa DIRETO NA TEXTURA do terreno — a tinta
 * acompanha cada ondulação do relevo, como demarcação feita no chão. É o
 * complemento das cortinas verticais: a cortina marca o limite ao longe, a
 * pintura marca a ÁREA sob as rodas. A amostra de classificação (`celulas`)
 * segue a da imagem ORIGINAL: tinta não vira "água" nem confunde a cobertura.
 */
export async function pintarCamadasNaTextura(
  foto: TexturaSatelite,
  recorte: RecorteCar,
): Promise<TexturaSatelite> {
  const { visibilidadeCamadas } = await import("./terreno");
  const vis = visibilidadeCamadas();
  const original = foto.dataUrlOriginal ?? foto.dataUrl;
  const fundo = await createImageBitmap(await (await fetch(original)).blob());
  const canvas = document.createElement("canvas");
  canvas.width = fundo.width;
  canvas.height = fundo.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return foto;
  ctx.drawImage(fundo, 0, 0);
  fundo.close();

  const metade = foto.ladoM / 2;
  const px = (x: number) => ((x + metade) / foto.ladoM) * canvas.width;
  const py = (z: number) => ((metade - z) / foto.ladoM) * canvas.height;

  const tracar = (registros: RecorteCar["contorno"]) => {
    ctx.beginPath();
    for (const registro of registros) {
      for (const anel of registro) {
        if (anel.length < 3) continue;
        ctx.moveTo(px(anel[0]![0]), py(anel[0]![1]));
        for (let i = 1; i < anel.length; i++) ctx.lineTo(px(anel[i]![0]), py(anel[i]![1]));
        ctx.closePath();
      }
    }
  };

  if (vis.app) {
    ctx.fillStyle = "rgba(14, 159, 159, 0.20)";
    tracar(recorte.app);
    ctx.fill("evenodd");
  }
  if (vis.reservaLegal) {
    ctx.fillStyle = "rgba(30, 94, 46, 0.22)";
    tracar(recorte.reservaLegal);
    ctx.fill("evenodd");
  }
  if (vis.contorno) {
    ctx.strokeStyle = "rgba(43, 108, 176, 0.9)";
    ctx.lineWidth = Math.max(2, canvas.width / 1200);
    tracar(recorte.contorno);
    ctx.stroke();
  }

  return {
    ...foto,
    dataUrlOriginal: original,
    dataUrl: canvas.toDataURL("image/jpeg", 0.88),
  };
}

/**
 * Recorta a imagem à CAIXA DO IMÓVEL (com pequena margem) para a análise por
 * IA varrer só a fazenda — mais detalhe por área e nenhuma detecção do
 * vizinho. Devolve também a janela em metros locais, para mapear as frações
 * da imagem recortada de volta ao campo.
 */
export async function recortarImagemParaImovel(
  foto: TexturaSatelite,
  recorte: RecorteCar,
): Promise<{
  dataUrl: string;
  janela: { minX: number; maxX: number; minZ: number; maxZ: number };
}> {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const registro of recorte.contorno)
    for (const anel of registro)
      for (const [x, z] of anel) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
      }
  const margem = Math.max(20, (maxX - minX) * 0.03);
  minX -= margem;
  maxX += margem;
  minZ -= margem;
  maxZ += margem;

  const original = foto.dataUrlOriginal ?? foto.dataUrl;
  const imagem = await createImageBitmap(await (await fetch(original)).blob());
  const metade = foto.ladoM / 2;
  const sx = ((minX + metade) / foto.ladoM) * imagem.width;
  const sy = ((metade - maxZ) / foto.ladoM) * imagem.height;
  const sw = ((maxX - minX) / foto.ladoM) * imagem.width;
  const sh = ((maxZ - minZ) / foto.ladoM) * imagem.height;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(64, Math.round(sw));
  canvas.height = Math.max(64, Math.round(sh));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D indisponível.");
  ctx.drawImage(imagem, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  imagem.close();
  return {
    dataUrl: canvas.toDataURL("image/jpeg", 0.85),
    janela: { minX, maxX, minZ, maxZ },
  };
}
