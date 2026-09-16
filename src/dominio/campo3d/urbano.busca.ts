/**
 * Busca do recorte urbano — NO NAVEGADOR, direto na Overpass.
 *
 * POR QUE SAIU DO SERVIDOR
 * A primeira versão era uma server function, no molde de `elevacao.functions.ts`.
 * Em produção ela falhou de dois jeitos que o servidor não tem como consertar:
 *
 *  1. TEMPO. Função serverless da Vercel é encerrada em poucos segundos. Uma
 *     consulta densa de 800 m em bairro paulistano leva mais que isso na
 *     Overpass, e a tela ficava em "Buscando…" para sempre — a função morria
 *     sem responder nada.
 *  2. IP. Serverless sai por IP compartilhado e quente; a Overpass limita por IP
 *     e devolvia 429 para o portal inteiro, dividindo a cota com quem estivesse
 *     na mesma máquina.
 *
 * A Overpass responde com `Access-Control-Allow-Origin: *`, então o navegador
 * pode chamá-la sozinho — o mesmo motivo pelo qual `satelite.ts` busca os
 * tiles do Esri no cliente. Cada operador usa o próprio IP e não há teto de
 * duração. A elevação continua no servidor porque o bucket dela NÃO manda CORS;
 * aqui a situação é a oposta.
 *
 * O TETO DE ÁREA
 * A Overpass é um bem comum. Recorte grande demais volta 429 ou estoura o tempo,
 * e o custo cai em cima de todo mundo. `LADO_MAXIMO_M` é conferido ANTES de
 * sair requisição.
 */
import type { ElementoOSM, RecorteBruto } from "./urbano";

/** Lado máximo do recorte, em metros. Acima disso a Overpass começa a recusar. */
export const LADO_MAXIMO_M = 1500;

/** Teto de elementos por consulta — segura o payload e o tempo de resposta. */
const TETO_ELEMENTOS = 3000;

/** Por espelho. Três espelhos dão no máximo ~75 s até desistir de vez. */
const TEMPO_MAXIMO_MS = 25_000;

/**
 * Espelhos da Overpass, tentados nesta ordem em 429/502/503/504 ou tempo
 * estourado. Todos rodam a mesma API sobre os mesmos dados do OSM.
 */
const ESPELHOS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

const VALE_TENTAR_OUTRO = new Set([429, 502, 503, 504]);

export interface RespostaUrbano {
  bruto: RecorteBruto;
  centro: { lat: number; lon: number };
  ladoM: number;
  fonte: string;
  coletadoEm: string;
  degradado: boolean;
  /** Presente sempre que `degradado` — diz o que fazer, não só o que falhou. */
  motivo?: string;
  /**
   * A Overpass respondeu e não há edificação nem via neste recorte. Campo
   * próprio, e não texto a comparar: quem chama precisa distinguir "zona
   * rural" de "a busca falhou", e a maioria das unidades é fazenda.
   */
  vazio?: boolean;
}

class OverpassOcupada extends Error {}

const METROS_POR_GRAU_LAT = 111320; // mesma constante de sensores.ts

/** Caixa em lat/lon que contém o quadrado local de lado `ladoM`. */
function caixaDe(lat: number, lon: number, ladoM: number) {
  const meia = ladoM / 2;
  const dLat = meia / METROS_POR_GRAU_LAT;
  const dLon = meia / (METROS_POR_GRAU_LAT * Math.max(0.05, Math.cos((lat * Math.PI) / 180)));
  return { sul: lat - dLat, oeste: lon - dLon, norte: lat + dLat, leste: lon + dLon };
}

async function buscarNaOverpass(lat: number, lon: number, ladoM: number): Promise<RecorteBruto> {
  const c = caixaDe(lat, lon, ladoM);
  const bbox = `${c.sul},${c.oeste},${c.norte},${c.leste}`;

  // Só edificação e via: é o que a maquete desenha. Árvore e parque saíram da
  // consulta junto com a cena — pedir o que não se usa só engorda a resposta e
  // alonga a fila na Overpass.
  const q =
    `[out:json][timeout:25];(` +
    `way["building"](${bbox});` +
    `way["highway"](${bbox});` +
    `);out geom ${TETO_ELEMENTOS};`;

  let ocupados = 0;
  let ultimoErro = "";

  for (const alvo of ESPELHOS) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), TEMPO_MAXIMO_MS);
    try {
      // POST form-urlencoded é "requisição simples" para o CORS: sem preflight.
      // O navegador põe o próprio User-Agent, que é o que a Overpass exige.
      const r = await fetch(alvo, {
        method: "POST",
        body: "data=" + encodeURIComponent(q),
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        signal: ctrl.signal,
      });
      if (VALE_TENTAR_OUTRO.has(r.status)) {
        if (r.status === 429) ocupados++;
        ultimoErro = `${alvo} respondeu ${r.status}`;
        continue;
      }
      if (!r.ok) throw new Error(`Overpass respondeu ${r.status}`);

      const j = (await r.json()) as { elements?: ElementoOSM[] };
      const predios: ElementoOSM[] = [];
      const vias: ElementoOSM[] = [];
      for (const e of j.elements ?? []) {
        const tags = e.tags ?? {};
        if (tags["building"]) predios.push(e);
        else if (tags["highway"]) vias.push(e);
      }
      return { predios, vias, arvores: [], matas: [] };
    } catch (e) {
      ultimoErro = e instanceof Error ? `${alvo}: ${e.message}` : String(e);
    } finally {
      clearTimeout(t);
    }
  }

  if (ocupados > 0) throw new OverpassOcupada(ultimoErro);
  throw new Error(ultimoErro || "nenhum espelho da Overpass respondeu");
}

/**
 * Recorte urbano de um ponto. `ladoM` é o lado do quadrado, em metros.
 *
 * Nenhuma falha vira silêncio: sem rede, tempo estourado ou Overpass ocupada,
 * volta `degradado: true` com o motivo e o recorte vazio.
 */
export async function buscarRecorteUrbano(dados: {
  lat: number;
  lon: number;
  ladoM?: number;
}): Promise<RespostaUrbano> {
  const { lat, lon } = dados;
  const ladoM = Math.round(dados.ladoM ?? 600);
  const base = {
    bruto: { predios: [], vias: [], arvores: [], matas: [] } as RecorteBruto,
    centro: { lat, lon },
    ladoM,
    fonte: "Overpass API / OpenStreetMap",
    coletadoEm: new Date().toISOString(),
  };

  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180)
    return { ...base, degradado: true, motivo: "Coordenada inválida para o centro do recorte." };

  if (ladoM < 100 || ladoM > LADO_MAXIMO_M)
    return {
      ...base,
      degradado: true,
      motivo:
        `Recorte de ${ladoM} m fora da faixa aceita (100 a ${LADO_MAXIMO_M} m). ` +
        "O teto existe porque a Overpass é um serviço público compartilhado.",
    };

  try {
    const bruto = await buscarNaOverpass(lat, lon, ladoM);
    if (bruto.predios.length === 0 && bruto.vias.length === 0)
      return {
        ...base,
        degradado: true,
        vazio: true,
        motivo:
          "A Overpass respondeu, mas não há edificação nem via mapeada neste recorte. " +
          "Confira se o ponto caiu em área urbana mapeada no OpenStreetMap.",
      };
    return { ...base, bruto, coletadoEm: new Date().toISOString(), degradado: false };
  } catch (e) {
    const erro = e instanceof Error ? e.message : String(e);
    if (e instanceof OverpassOcupada)
      return {
        ...base,
        degradado: true,
        motivo:
          "Os servidores públicos da Overpass estão com a fila cheia agora (HTTP 429) — " +
          `tentei ${ESPELHOS.length} espelhos e todos recusaram. Não é erro do recorte nem ` +
          "da coordenada: repita em um ou dois minutos.",
      };
    return {
      ...base,
      degradado: true,
      motivo: /abort/i.test(erro)
        ? `Nenhum espelho da Overpass respondeu em ${Math.round(TEMPO_MAXIMO_MS / 1000)} s. ` +
          "Repita em alguns instantes — o serviço enfileira por carga."
        : `Falha ao consultar a Overpass: ${erro}.`,
    };
  }
}
