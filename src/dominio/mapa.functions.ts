/**
 * Funções de servidor para o mapa real: configuração de tiles OSM (definida
 * pelo superadmin em /configuracoes), rotas alternativas via OSRM e CRUD de
 * geofences reais (populadas via Overpass em /fazendas).
 *
 * Mesma regra do resto do projeto: indisponibilidade externa nunca vira
 * "sucesso" silencioso — sempre volta com `degradado: true` e um motivo.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { exigirAdmin } from "@/lib/admin.functions";

const TILE_PADRAO = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATRIBUICAO_PADRAO = "© OpenStreetMap contributors";
const OSRM_PADRAO = "https://router.project-osrm.org";

async function comTempo(url: string, ms = 12000, init: RequestInit = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, { ...init, signal: ctrl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r;
  } finally {
    clearTimeout(t);
  }
}

export interface ConfigMapa {
  tileUrl: string;
  atribuicao: string;
  osrmUrl: string;
  overpassAtivo: boolean;
}

/** Config pública (sem segredo) usada para desenhar o mapa — qualquer usuário autenticado pode ler. */
export const obterConfigMapa = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ConfigMapa> => {
    const { data } = await context.supabase
      .from("configuracao_integracoes")
      .select("chave, valor, ativo")
      .in("chave", ["osm_tiles", "osrm", "overpass"]);
    const linha = (chave: string) => data?.find((d) => d.chave === chave);
    const tiles = linha("osm_tiles")?.valor as { url?: string; atribuicao?: string } | undefined;
    const osrm = linha("osrm")?.valor as { url?: string } | undefined;
    return {
      tileUrl: tiles?.url || TILE_PADRAO,
      atribuicao: tiles?.atribuicao || ATRIBUICAO_PADRAO,
      osrmUrl: osrm?.url || OSRM_PADRAO,
      overpassAtivo: linha("overpass")?.ativo !== false,
    };
  });

export interface RespostaRota {
  distanciaM: number;
  duracaoS: number;
  geometria: Array<[number, number]>;
  fonte: string;
  degradado: boolean;
  detalhe?: string;
}

export const obterRota = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      origemLat: number;
      origemLon: number;
      destinoLat: number;
      destinoLon: number;
      base?: string;
    }) => d,
  )
  .handler(async ({ data }): Promise<RespostaRota> => {
    const base = (data.base || OSRM_PADRAO).replace(/\/$/, "");
    const url =
      `${base}/route/v1/driving/${data.origemLon},${data.origemLat};${data.destinoLon},${data.destinoLat}` +
      `?overview=full&geometries=geojson`;
    try {
      const r = await comTempo(url, 10000);
      const j = (await r.json()) as {
        routes?: Array<{
          distance: number;
          duration: number;
          geometry: { coordinates: [number, number][] };
        }>;
      };
      const rota = j.routes?.[0];
      if (!rota) throw new Error("OSRM não retornou rota entre os pontos informados.");
      return {
        distanciaM: Math.round(rota.distance),
        duracaoS: Math.round(rota.duration),
        // GeoJSON vem em [lon,lat]; o projeto padroniza [lat,lon].
        geometria: rota.geometry.coordinates.map(([lon, lat]) => [lat, lon] as [number, number]),
        fonte: "OSRM (Open Source Routing Machine)",
        degradado: false,
      };
    } catch (e) {
      return {
        distanciaM: 0,
        duracaoS: 0,
        geometria: [],
        fonte: "OSRM indisponível",
        degradado: true,
        detalhe: e instanceof Error ? e.message : "erro desconhecido",
      };
    }
  });

/* ------------------------------------------------------------------ */
/* Geofences reais (Overpass ou manuais)                               */
/* ------------------------------------------------------------------ */

export const listarGeofences = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { fazendaId?: string } | undefined) => d ?? {})
  .handler(async ({ data, context }) => {
    let query = context.supabase.from("geofences").select("*").eq("ativo", true);
    if (data.fazendaId) query = query.eq("fazenda_id", data.fazendaId);
    const { data: linhas, error } = await query.order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return linhas ?? [];
  });

export const salvarGeofence = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      fazendaId: string;
      nome: string;
      tipo: string;
      pontos: Array<[number, number]>;
      fonte: "overpass" | "manual";
    }) => d,
  )
  .handler(async ({ data, context }) => {
    await exigirAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: linha, error } = await supabaseAdmin
      .from("geofences")
      .insert({
        fazenda_id: data.fazendaId,
        nome: data.nome,
        tipo: data.tipo,
        pontos: data.pontos as never,
        fonte: data.fonte,
        criado_por: context.userId,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    await supabaseAdmin.from("auditoria").insert({
      ator: context.userId,
      perfil: "admin",
      tipo: "config",
      entidade: "geofences",
      entidade_id: linha.id,
      resumo: `Geofence "${data.nome}" criada para ${data.fazendaId} (fonte: ${data.fonte})`,
      chave: `geo-${linha.id}-${Date.now()}`,
    });
    return linha;
  });

/**
 * Grava as áreas do CAR de uma unidade como geofences de fonte "car": o
 * perímetro do imóvel, as APPs e as Reservas Legais. SUBSTITUI o que havia da
 * mesma fonte, para o botão poder ser repetido depois de um ZIP novo.
 *
 * É daqui que saem os alertas de posição da ingestão: máquina fora do
 * perímetro (possível furto) e máquina dentro de área protegida. O ZIP é lido
 * no navegador, como no cadastro; o servidor só recebe os anéis em lat/lon.
 */
export const salvarAreasDoCar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      fazendaId: string;
      perimetro: Array<Array<[number, number]>>;
      app: Array<Array<[number, number]>>;
      reservaLegal: Array<Array<[number, number]>>;
    }) => d,
  )
  .handler(async ({ data, context }) => {
    await exigirAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const validos = (aneis: Array<Array<[number, number]>>) =>
      aneis.filter((a) => Array.isArray(a) && a.length >= 3);
    const linhas = [
      ...validos(data.perimetro).map((pontos, i) => ({
        tipo: "perimetro",
        nome: data.perimetro.length > 1 ? `Perímetro do imóvel (${i + 1})` : "Perímetro do imóvel",
        pontos,
      })),
      ...validos(data.app).map((pontos, i) => ({
        tipo: "app",
        nome: data.app.length > 1 ? `APP (${i + 1})` : "APP",
        pontos,
      })),
      ...validos(data.reservaLegal).map((pontos, i) => ({
        tipo: "reserva_legal",
        nome: data.reservaLegal.length > 1 ? `Reserva Legal (${i + 1})` : "Reserva Legal",
        pontos,
      })),
    ];

    const apagar = await supabaseAdmin
      .from("geofences")
      .delete()
      .eq("fazenda_id", data.fazendaId)
      .eq("fonte", "car");
    if (apagar.error) throw new Error(apagar.error.message);

    if (linhas.length) {
      const { error } = await supabaseAdmin.from("geofences").insert(
        linhas.map((l) => ({
          fazenda_id: data.fazendaId,
          nome: l.nome,
          tipo: l.tipo,
          pontos: l.pontos as never,
          fonte: "car",
          criado_por: context.userId,
        })),
      );
      if (error) throw new Error(error.message);
    }

    const resumo = {
      perimetros: validos(data.perimetro).length,
      apps: validos(data.app).length,
      reservas: validos(data.reservaLegal).length,
    };
    await supabaseAdmin.from("auditoria").insert({
      ator: context.userId,
      perfil: "admin",
      tipo: "config",
      entidade: "geofences",
      entidade_id: data.fazendaId,
      resumo: `Áreas do CAR gravadas: ${resumo.perimetros} perímetro(s), ${resumo.apps} APP(s), ${resumo.reservas} Reserva(s) Legal(is)`,
      chave: `geo-car-${data.fazendaId}-${Date.now()}`,
    });
    return resumo;
  });

export const removerGeofence = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data, context }) => {
    await exigirAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("geofences")
      .update({ ativo: false })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    await supabaseAdmin.from("auditoria").insert({
      ator: context.userId,
      perfil: "admin",
      tipo: "config",
      entidade: "geofences",
      entidade_id: data.id,
      resumo: "Geofence desativada",
      chave: `geo-rm-${data.id}-${Date.now()}`,
    });
    return { ok: true as const };
  });
