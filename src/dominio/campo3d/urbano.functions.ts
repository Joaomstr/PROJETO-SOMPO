/**
 * Busca do recorte urbano: de um retângulo no mapa sai o quarteirão real —
 * edificações com altura e vias com pavimento — para o gêmeo 3D montar.
 *
 * POR QUE É SERVER FUNCTION
 * Mesmo desenho de `elevacao.functions.ts` e `mapa.functions.ts`:
 * `requireSupabaseAuth`, tempo máximo por requisição e indisponibilidade
 * voltando `degradado: true` com motivo em português — nunca um quarteirão
 * vazio fingindo que a rua não tem prédio. A Overpass até manda CORS, mas o
 * servidor é onde o projeto já centraliza limite de tempo, URL configurável e
 * a mensagem de falha; fazer diferente aqui criaria um segundo padrão.
 *
 * A FONTE: OVERPASS API / OPENSTREETMAP
 *   https://overpass-api.de/api/interpreter
 * Pública, sem chave e sem cadastro — o mesmo requisito que fez o projeto
 * recusar a Elevation API do Google em `satelite.ts`. Já era usada pelo
 * projeto para achar corpos d'água (`buscarCorposDeAguaOverpass`); aqui muda
 * só a consulta.
 *
 * O TETO DE ÁREA
 * A Overpass é um bem comum e cobra por isso: recorte grande demais volta 429
 * ou estoura o tempo, e o custo cai em cima de todo mundo. O limite de lado
 * está em `LADO_MAXIMO_M` e é conferido ANTES de sair requisição — recusar
 * cedo, com um texto que diz o limite, é mais honesto do que deixar o servidor
 * público dizer não.
 */
import { createServerFn } from "@tanstack/react-start";
import type { ElementoOSM, RecorteBruto } from "./urbano";

/** Lado máximo do recorte, em metros. Acima disso a Overpass começa a recusar. */
export const LADO_MAXIMO_M = 1500;

/** Teto de elementos por consulta — segura o payload e o tempo de resposta. */
const TETO_ELEMENTOS = 3000;

const TEMPO_MAXIMO_MS = 45_000;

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
   * A Overpass respondeu e não há edificação nem via neste recorte.
   *
   * É um campo próprio, e não um texto a ser comparado, porque quem chama
   * precisa distinguir "zona rural" de "a busca falhou" — e a maioria das
   * unidades do produto é fazenda no meio do mato, onde vazio é o esperado.
   * Casar a mensagem por substring faria a distinção morrer em silêncio no dia
   * em que alguém reescrevesse a frase.
   */
  vazio?: boolean;
}

const METROS_POR_GRAU_LAT = 111320; // mesma constante de sensores.ts

/**
 * Caixa em lat/lon que cobre o quadrado local de lado `ladoM` centrado no
 * ponto. É a mesma aproximação equirretangular de `sensores.ts`: num recorte
 * urbano de até 1,5 km o erro contra Mercator fica bem abaixo do metro, e a
 * caixa só precisa conter o recorte — sobra não atrapalha, falta cortaria
 * prédio no meio.
 */
function caixaDe(lat: number, lon: number, ladoM: number) {
  const meia = ladoM / 2;
  const dLat = meia / METROS_POR_GRAU_LAT;
  const dLon = meia / (METROS_POR_GRAU_LAT * Math.max(0.05, Math.cos((lat * Math.PI) / 180)));
  return { sul: lat - dLat, oeste: lon - dLon, norte: lat + dLat, leste: lon + dLon };
}

/**
 * Espelhos da Overpass, tentados nesta ordem.
 *
 * NÃO É REDUNDÂNCIA PREVENTIVA: é a resposta a um 429 observado em produção.
 * O `overpass-api.de` limita por IP, e função serverless sai por IP
 * compartilhado e quente — então o portal inteiro divide a cota com todo mundo
 * que estiver na mesma máquina da Vercel naquele instante. O primeiro teste
 * real desta frente morreu exatamente assim.
 *
 * Todos os três rodam a mesma API sobre os mesmos dados do OSM, e são públicos
 * e sem chave. Quando o primeiro recusa, o segundo costuma responder na hora —
 * foi o que aconteceu na medição que calibrou este módulo.
 */
const ESPELHOS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

/** Status que valem tentar no próximo espelho: fila cheia ou servidor ocupado. */
const VALE_TENTAR_OUTRO = new Set([429, 502, 503, 504]);

/** O erro de fila cheia, distinguido para a tela poder dizer "tente de novo". */
export class OverpassOcupada extends Error {}

async function buscarNaOverpass(
  lat: number,
  lon: number,
  ladoM: number,
  urlBase?: string,
): Promise<RecorteBruto> {
  const c = caixaDe(lat, lon, ladoM);
  const bbox = `${c.sul},${c.oeste},${c.norte},${c.leste}`;

  // `out geom` traz a geometria completa de cada via — sem ela viria só o
  // centro, e o centro de um prédio não dá para extrudar.
  //
  // Prédio e via saem em UMA consulta: duas consultas seriam dois lugares para
  // a Overpass recusar, e o recorte tem de ser coerente (as vias precisam ser
  // as do mesmo instante dos prédios, senão a rua some e o prédio fica).
  // Árvore isolada é NÓ, não via — por isso a consulta mistura `node` e `way`.
  // Parque, bosque e mata entram como polígono e viram árvores espalhadas na
  // montagem; o OSM raramente marca tronco a tronco fora de calçada.
  const q =
    `[out:json][timeout:40];(` +
    `way["building"](${bbox});` +
    `way["highway"](${bbox});` +
    `node["natural"="tree"](${bbox});` +
    `way["leisure"="park"](${bbox});` +
    `way["natural"="wood"](${bbox});` +
    `way["landuse"~"^(forest|grass|village_green|recreation_ground)$"](${bbox});` +
    `);out geom ${TETO_ELEMENTOS};`;

  // Um espelho configurado em /configuracoes tem precedência: quem hospedar a
  // própria Overpass não deve pesar no serviço público de ninguém.
  const alvos = urlBase ? [urlBase, ...ESPELHOS] : ESPELHOS;
  /** Guardado para a mensagem final saber DIZER que era fila cheia. */
  let ocupados = 0;
  let ultimoErro = "";

  for (const alvo of alvos) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), TEMPO_MAXIMO_MS);
    try {
      const r = await fetch(alvo, {
        method: "POST",
        body: "data=" + encodeURIComponent(q),
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          // A Overpass devolve 406 sem User-Agent identificável. Não é
          // formalidade: é como o serviço rastreia quem está pesando nele.
          "User-Agent": "agro-risco-gemeo3d/1.0 (+https://projeto-sompo.vercel.app)",
        },
        signal: ctrl.signal,
      });

      if (VALE_TENTAR_OUTRO.has(r.status)) {
        if (r.status === 429) ocupados++;
        ultimoErro = `${alvo} respondeu ${r.status}`;
        continue;
      }
      if (!r.ok) throw new Error(`Overpass respondeu ${r.status}`);

      const j = (await r.json()) as { elements?: ElementoOSM[] };
      const elementos = j.elements ?? [];
      const predios: ElementoOSM[] = [];
      const vias: ElementoOSM[] = [];
      const arvores: ElementoOSM[] = [];
      const matas: ElementoOSM[] = [];
      for (const e of elementos) {
        const t = e.tags ?? {};
        // A ordem dos testes importa: um parque murado tem `building` e
        // `leisure`, e a primeira condição que casar decide o que ele é.
        if (t["building"]) predios.push(e);
        else if (t["highway"]) vias.push(e);
        else if (t["natural"] === "tree") arvores.push(e);
        else if (t["leisure"] === "park" || t["natural"] === "wood" || t["landuse"]) matas.push(e);
      }
      return { predios, vias, arvores, matas };
    } catch (e) {
      // Tempo estourado ou rede caída neste espelho: o próximo pode responder.
      // Só depois de todos é que isto vira falha para quem chamou.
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
 * volta `degradado: true` com o motivo e o recorte vazio — a tela mostra o
 * texto e o operador tenta de novo, em vez de olhar uma rua sem prédio e
 * concluir que o bairro é um descampado.
 */
export const buscarRecorteUrbano = createServerFn({ method: "GET" })
  .inputValidator((d: { lat: number; lon: number; ladoM?: number; urlBase?: string }) => d)
  .handler(async ({ data }): Promise<RespostaUrbano> => {
    const { lat, lon } = data;
    const ladoM = Math.round(data.ladoM ?? 600);
    const vazio: RecorteBruto = { predios: [], vias: [], arvores: [], matas: [] };
    const base = {
      bruto: vazio,
      centro: { lat, lon },
      ladoM,
      fonte: "Overpass API / OpenStreetMap",
      coletadoEm: new Date().toISOString(),
    };

    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180)
      return {
        ...base,
        degradado: true,
        motivo: "Coordenada inválida para o centro do recorte.",
      };

    if (ladoM < 100 || ladoM > LADO_MAXIMO_M)
      return {
        ...base,
        degradado: true,
        motivo:
          `Recorte de ${ladoM} m fora da faixa aceita (100 a ${LADO_MAXIMO_M} m). ` +
          "O teto existe porque a Overpass é um serviço público compartilhado: " +
          "área grande demais é recusada por ela, e a recusa atinge todo mundo.",
      };

    try {
      const bruto = await buscarNaOverpass(lat, lon, ladoM, data.urlBase);
      if (
        bruto.predios.length === 0 &&
        bruto.vias.length === 0 &&
        (bruto.arvores?.length ?? 0) === 0 &&
        (bruto.matas?.length ?? 0) === 0
      )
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
            "da coordenada: repita em um ou dois minutos. Se acontecer sempre, dá para apontar " +
            "uma Overpass própria em /configuracoes.",
        };
      return {
        ...base,
        degradado: true,
        motivo: /abort/i.test(erro)
          ? `A Overpass não respondeu em ${Math.round(TEMPO_MAXIMO_MS / 1000)} s. ` +
            "Tente um recorte menor ou repita em alguns instantes — o serviço enfileira por carga."
          : `Falha ao consultar a Overpass: ${erro}.`,
      };
    }
  });
