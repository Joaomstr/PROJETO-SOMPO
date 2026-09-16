/**
 * Cena pré-montada: chão, textura e quarteirão gerados FORA do sistema e
 * publicados como arquivo estático em `/public/cenas/<pasta>/`.
 *
 * POR QUE EXISTE
 * O produto é maquinário agrícola, e o gêmeo 3D de fazenda já se monta sozinho
 * (relevo do MDE, foto de satélite, CAR). Cidade é a exceção — uma unidade de
 * demonstração num bairro — e montar cidade ao vivo depende de dois serviços
 * públicos que recusam sob carga (a Overpass devolve 429; a Esri não tem foto
 * em todo nível) e de uma foto tirada de cima, que não descreve fachada
 * nenhuma. Para a demonstração isso é risco sem retorno: o sistema não vai
 * gerar cidade em produção.
 *
 * Então a cena urbana é montada uma vez, com calma, e gravada pronta:
 *   - chão: LiDAR da Prefeitura (GeoSampa MDS 2017) com os volumes removidos —
 *     só o terreno, para o prédio nascer em cima e não dentro dele;
 *   - prédios: contornos do OpenStreetMap com a altura do próprio OSM (97% do
 *     bairro tem `height`) ou a mediana do LiDAR dentro do contorno;
 *   - textura: ruas, calçadas, quadras, piscinas, parque e telhados
 *     DESENHADOS a partir do OSM, na mesma projeção do campo.
 * Nada disto é consultado em tempo de execução: são dois arquivos servidos
 * junto com o portal, e a cena abre igual com a Overpass fora do ar.
 *
 * COMO A UNIDADE ENCONTRA A SUA CENA
 * Pela coordenada da sede, não por id: `indice.json` lista o centro e o raio
 * de cada cena, e a unidade cadastrada a menos de `raioM` do centro usa aquela
 * cena. Assim o mesmo arquivo serve em qualquer banco (produção, teste, o
 * colega que recadastrou a unidade) sem depender de uuid.
 *
 * O QUE ISTO NÃO FAZ
 * Não gera cena. O gerador é um script fora do repositório de produção (a cena
 * da Anália Franco foi montada em 16/09/2026); este módulo só localiza, carrega
 * e aplica no estado do terreno — nas MESMAS funções que o /gemeo já usa para
 * grade, foto e quarteirão, para as duas cenas (dirigível e frota) verem o
 * mesmo chão.
 */
import { base64ParaAlturas } from "./mde";
import { latLonParaLocal } from "./sensores";
import {
  definirCobertura,
  definirGradeReal,
  definirTexturaSatelite,
  type TexturaSatelite,
} from "./terreno";
import { definirQuarteirao, type Quarteirao } from "./urbano";

/** Onde as cenas vivem no site publicado. */
export const PASTA_CENAS = "/cenas";

export interface EntradaIndiceCenas {
  pasta: string;
  nome: string;
  lat: number;
  lon: number;
  /** Uma unidade cadastrada a menos disto do centro usa esta cena. */
  raioM: number;
}

export interface CenaPronta {
  versao: 1;
  nome: string;
  centro: { lat: number; lon: number };
  ladoM: number;
  relevo: {
    res: number;
    cotaMediaM: number;
    amplitudeM: number;
    /** int16 little-endian em decímetros, linha-maior (iz*res+ix), iz=0 ao sul — como `mde.ts`. */
    alturasB64: string;
    rotulo: string;
    fonte: string;
  };
  textura: {
    /** Nome do arquivo dentro da pasta da cena. Linha 0 da imagem = norte. */
    arquivo: string;
    resolucaoM: number;
    atribuicao: string;
  };
  quarteirao: Quarteirao;
  geradoEm: string;
}

let indice: Promise<EntradaIndiceCenas[]> | null = null;

/** O índice, buscado uma vez por sessão. Fora do navegador não há cena. */
async function lerIndice(): Promise<EntradaIndiceCenas[]> {
  if (typeof window === "undefined") return [];
  indice ??= fetch(`${PASTA_CENAS}/indice.json`)
    .then(async (r) => {
      if (!r.ok) return [];
      const lista = (await r.json()) as EntradaIndiceCenas[];
      return Array.isArray(lista) ? lista : [];
    })
    .catch(() => []);
  return indice;
}

/**
 * A cena cujo centro está a menos de `raioM` da coordenada da unidade, ou
 * `null`. Devolve também a distância, para a tela poder dizer o desvio: a
 * frota é projetada a partir da sede cadastrada, e um desvio de 20 m entre a
 * sede e o centro da cena põe o carro 20 m fora da rua.
 */
export async function procurarCenaPronta(
  lat: number,
  lon: number,
): Promise<{ entrada: EntradaIndiceCenas; desvioM: number } | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  let melhor: { entrada: EntradaIndiceCenas; desvioM: number } | null = null;
  for (const entrada of await lerIndice()) {
    const d = latLonParaLocal(lat, lon, entrada.lat, entrada.lon);
    const desvioM = Math.hypot(d.x, d.z);
    if (desvioM <= entrada.raioM && (!melhor || desvioM < melhor.desvioM)) {
      melhor = { entrada, desvioM };
    }
  }
  return melhor;
}

export async function carregarCenaPronta(pasta: string): Promise<CenaPronta> {
  const r = await fetch(`${PASTA_CENAS}/${pasta}/cena.json`);
  if (!r.ok) throw new Error(`cena "${pasta}" respondeu ${r.status}`);
  const cena = (await r.json()) as CenaPronta;
  if (cena.versao !== 1 || !cena.relevo?.alturasB64 || !cena.quarteirao) {
    throw new Error(`cena "${pasta}" em formato desconhecido`);
  }
  return cena;
}

/** A textura da cena no contrato de `TexturaSatelite` — é o que o chão drapeja. */
export function texturaDaCena(cena: CenaPronta, pasta: string): TexturaSatelite {
  return {
    dataUrl: `${PASTA_CENAS}/${pasta}/${cena.textura.arquivo}`,
    ladoM: cena.ladoM,
    zoom: 0,
    resolucaoM: cena.textura.resolucaoM,
    tiles: 0,
    atribuicao: cena.textura.atribuicao,
    estilo: "mapa",
  };
}

/**
 * Põe a cena no estado do terreno, na ordem que evita reconstrução à toa:
 * textura e cobertura em silêncio, a grade avisando (a cena refaz o campo já
 * com a textura), e por último o quarteirão (a cena refaz só ele, com os
 * prédios assentados no relevo novo).
 */
export function aplicarCenaPronta(cena: CenaPronta, pasta: string): void {
  definirTexturaSatelite(texturaDaCena(cena, pasta), false);
  // Sem detecção por foto: a cena já diz onde há árvore e construção.
  definirCobertura(null, false);
  definirGradeReal({
    fonte: "mde",
    lado: cena.ladoM,
    res: cena.relevo.res,
    alturas: base64ParaAlturas(cena.relevo.alturasB64),
    rotulo: cena.relevo.rotulo,
  });
  definirQuarteirao(cena.quarteirao);
}
