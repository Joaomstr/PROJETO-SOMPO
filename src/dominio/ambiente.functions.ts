/**
 * Integração com APIs abertas (sem chave) + cache por célula geográfica e janela temporal.
 *
 * Regras do projeto:
 *  - nunca consultar API pesada por posição bruta recebida: agregamos por célula;
 *  - indisponibilidade externa gera degradação explícita, nunca valor "favorável" silencioso;
 *  - sempre registrar fonte, horário da coleta, idade do dado e status do cache.
 */
import { createServerFn } from "@tanstack/react-start";

const CELULA_GRAU = 0.05; // ~5,5 km
const TTL_CLIMA_MS = 15 * 60 * 1000;
const TTL_AGUA_MS = 12 * 60 * 60 * 1000;
const TTL_GEO_MS = 24 * 60 * 60 * 1000;

export function celulaDe(lat: number, lon: number) {
  const a = Math.round(lat / CELULA_GRAU) * CELULA_GRAU;
  const b = Math.round(lon / CELULA_GRAU) * CELULA_GRAU;
  return `${a.toFixed(3)},${b.toFixed(3)}`;
}

type Entrada<T> = { valor: T; em: number };
const cache = new Map<string, Entrada<unknown>>();

function ler<T>(
  chave: string,
  ttl: number,
): { valor: T; idadeMs: number; status: "hit" | "expirado" } | null {
  const e = cache.get(chave) as Entrada<T> | undefined;
  if (!e) return null;
  const idadeMs = Date.now() - e.em;
  return { valor: e.valor, idadeMs, status: idadeMs > ttl ? "expirado" : "hit" };
}

export interface RespostaClima {
  precipitacao1hMm: number;
  precipitacao24hMm: number;
  umidadeSoloPct: number;
  ventoKmh: number;
  temperaturaC: number;
  fonte: string;
  coletadoEm: string;
  idadeSegundos: number;
  cache: "hit" | "miss" | "expirado" | "indisponivel";
  celula: string;
  degradado: boolean;
}

/**
 * Núcleo puro da consulta de clima — exportado para reuso direto de
 * servidor-para-servidor (sem overhead de RPC de createServerFn), usado pela
 * ingestão real de telemetria em src/routes/api/public/telemetria.ts.
 */
export async function buscarClima(
  lat: number,
  lon: number,
): Promise<Omit<RespostaClima, "cache" | "idadeSegundos" | "celula" | "degradado">> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&hourly=precipitation,soil_moisture_0_to_1cm,wind_speed_10m,temperature_2m` +
    `&past_days=1&forecast_days=1&timezone=UTC`;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 7000);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) throw new Error(`Open-Meteo respondeu ${r.status}`);
    const j = (await r.json()) as {
      hourly: {
        time: string[];
        precipitation: number[];
        soil_moisture_0_to_1cm: (number | null)[];
        wind_speed_10m: number[];
        temperature_2m: number[];
      };
    };
    const agora = Date.now();
    let idx = j.hourly.time.findIndex((t2) => new Date(t2 + "Z").getTime() > agora);
    idx = idx <= 0 ? j.hourly.time.length - 1 : idx - 1;
    const soma24 = j.hourly.precipitation
      .slice(Math.max(0, idx - 23), idx + 1)
      .reduce((a, b) => a + (b ?? 0), 0);
    return {
      precipitacao1hMm: Number(j.hourly.precipitation[idx] ?? 0),
      precipitacao24hMm: Number(soma24.toFixed(1)),
      umidadeSoloPct: Number(
        (((j.hourly.soil_moisture_0_to_1cm[idx] ?? 0.25) as number) * 100).toFixed(1),
      ),
      ventoKmh: Number(j.hourly.wind_speed_10m[idx] ?? 0),
      temperaturaC: Number(j.hourly.temperature_2m[idx] ?? 0),
      fonte: "Open-Meteo (aberta, sem chave)",
      coletadoEm: new Date().toISOString(),
    };
  } finally {
    clearTimeout(t);
  }
}

/** Mesma lógica de cache/degradação usada pelo serverFn público, reutilizável no servidor. */
export async function climaComCache(lat: number, lon: number): Promise<RespostaClima> {
  const celula = celulaDe(lat, lon);
  const chave = `clima:${celula}`;
  const cached = ler<Omit<RespostaClima, "cache" | "idadeSegundos" | "celula" | "degradado">>(
    chave,
    TTL_CLIMA_MS,
  );
  if (cached && cached.status === "hit") {
    return {
      ...cached.valor,
      cache: "hit",
      idadeSegundos: Math.round(cached.idadeMs / 1000),
      celula,
      degradado: false,
    };
  }
  try {
    const valor = await buscarClima(lat, lon);
    cache.set(chave, { valor, em: Date.now() });
    return { ...valor, cache: "miss", idadeSegundos: 0, celula, degradado: false };
  } catch (e) {
    if (cached) {
      // Degradação elegante: devolve cache expirado marcado como tal.
      return {
        ...cached.valor,
        cache: "expirado",
        idadeSegundos: Math.round(cached.idadeMs / 1000),
        celula,
        degradado: true,
      };
    }
    throw new Error(
      `Serviço de clima indisponível para a célula ${celula}: ${e instanceof Error ? e.message : "erro desconhecido"}`,
    );
  }
}

export const obterClima = createServerFn({ method: "GET" })
  .inputValidator((d: { lat: number; lon: number }) => d)
  .handler(async ({ data }): Promise<RespostaClima> => climaComCache(data.lat, data.lon));

export interface CorpoAguaOSM {
  nome: string;
  lat: number;
  lon: number;
  tipo: string;
  /** Anel do polígono/linha em [lat, lon], quando a Overpass devolve geometria (`out geom`). */
  geometria?: Array<[number, number]>;
}

export interface RespostaAgua {
  corpos: CorpoAguaOSM[];
  fonte: string;
  coletadoEm: string;
  idadeSegundos: number;
  cache: "hit" | "miss" | "expirado" | "indisponivel";
  celula: string;
  degradado: boolean;
}

async function buscarCorposDeAguaOverpass(
  lat: number,
  lon: number,
  raioM: number,
  urlBase?: string,
): Promise<CorpoAguaOSM[]> {
  // `out geom` traz a geometria completa de cada via (não só o centro), o que
  // permite salvar geofences reais como polígono — não apenas um ponto.
  const q =
    `[out:json][timeout:20];(way["natural"="water"](around:${raioM},${lat},${lon});` +
    `way["waterway"~"river|stream|canal"](around:${raioM},${lat},${lon}););out geom 40;`;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 20000);
  try {
    const r = await fetch(urlBase || "https://overpass-api.de/api/interpreter", {
      method: "POST",
      body: "data=" + encodeURIComponent(q),
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      signal: ctrl.signal,
    });
    if (!r.ok) throw new Error(`Overpass respondeu ${r.status}`);
    const j = (await r.json()) as {
      elements: Array<{
        tags?: Record<string, string>;
        center?: { lat: number; lon: number };
        geometry?: Array<{ lat: number; lon: number }>;
      }>;
    };
    return j.elements
      .filter((e) => e.geometry?.length || e.center)
      .map((e) => {
        const geometria = e.geometry?.map((p) => [p.lat, p.lon] as [number, number]);
        const centro =
          e.center ?? (geometria ? { lat: geometria[0]![0], lon: geometria[0]![1] } : { lat, lon });
        return {
          nome: e.tags?.["name"] ?? "Corpo d'água sem nome",
          lat: centro.lat,
          lon: centro.lon,
          tipo: e.tags?.["waterway"] ?? e.tags?.["natural"] ?? "water",
          ...(geometria && geometria.length >= 3 ? { geometria } : {}),
        } satisfies CorpoAguaOSM;
      });
  } finally {
    clearTimeout(t);
  }
}

/** Versão cacheada reutilizável no servidor (mesma lógica do serverFn público). */
export async function corposDeAguaComCache(
  lat: number,
  lon: number,
  raioM = 4000,
  urlBase?: string,
): Promise<RespostaAgua> {
  const celula = celulaDe(lat, lon);
  const chave = `agua:${celula}`;
  const cached = ler<CorpoAguaOSM[]>(chave, TTL_AGUA_MS);
  if (cached && cached.status === "hit") {
    return {
      corpos: cached.valor,
      fonte: "Overpass API / OpenStreetMap",
      coletadoEm: new Date(Date.now() - cached.idadeMs).toISOString(),
      idadeSegundos: Math.round(cached.idadeMs / 1000),
      cache: "hit",
      celula,
      degradado: false,
    };
  }
  try {
    const corpos = await buscarCorposDeAguaOverpass(lat, lon, raioM, urlBase);
    cache.set(chave, { valor: corpos, em: Date.now() });
    return {
      corpos,
      fonte: "Overpass API / OpenStreetMap",
      coletadoEm: new Date().toISOString(),
      idadeSegundos: 0,
      cache: "miss",
      celula,
      degradado: false,
    };
  } catch (e) {
    if (cached) {
      return {
        corpos: cached.valor,
        fonte: "Overpass API / OpenStreetMap (cache expirado)",
        coletadoEm: new Date(Date.now() - cached.idadeMs).toISOString(),
        idadeSegundos: Math.round(cached.idadeMs / 1000),
        cache: "expirado",
        celula,
        degradado: true,
      };
    }
    return {
      corpos: [],
      fonte: `Overpass indisponível: ${e instanceof Error ? e.message : "erro"}`,
      coletadoEm: new Date().toISOString(),
      idadeSegundos: 0,
      cache: "indisponivel",
      celula,
      degradado: true,
    };
  }
}

export const obterCorposDeAgua = createServerFn({ method: "GET" })
  .inputValidator((d: { lat: number; lon: number; raioM?: number }) => d)
  .handler(async ({ data }): Promise<RespostaAgua> =>
    corposDeAguaComCache(data.lat, data.lon, data.raioM ?? 4000),
  );

export async function regiaoComCache(lat: number, lon: number) {
  const celula = celulaDe(lat, lon);
  const chave = `geo:${celula}`;
  const cached = ler<string>(chave, TTL_GEO_MS);
  if (cached && cached.status === "hit")
    return { regiao: cached.valor, cache: "hit" as const, celula, degradado: false };
  try {
    const r = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=14`,
      {
        headers: {
          "User-Agent": "agro-risco-farm-guardian/1.0 (contato: superadmin@farmguardian.ai)",
        },
      },
    );
    if (!r.ok) throw new Error(String(r.status));
    const j = (await r.json()) as { display_name?: string };
    const regiao = j.display_name ?? "Região não identificada";
    cache.set(chave, { valor: regiao, em: Date.now() });
    return { regiao, cache: "miss" as const, celula, degradado: false };
  } catch {
    return {
      regiao: "Região indisponível (geocodificação offline)",
      cache: "indisponivel" as const,
      celula,
      degradado: true,
    };
  }
}

export const obterRegiao = createServerFn({ method: "GET" })
  .inputValidator((d: { lat: number; lon: number }) => d)
  .handler(async ({ data }) => regiaoComCache(data.lat, data.lon));
