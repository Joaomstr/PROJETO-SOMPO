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
