/**
 * Endpoint público de ingestão real de telemetria — o que o ESP32 (ou o
 * Traccar, via encaminhamento) chama em campo. Autenticado por token de
 * dispositivo (não por sessão de usuário): cada rastreador provisionado em
 * /provisionamento recebe um token próprio, hasheado no banco.
 *
 * Compatível em espírito com o protocolo OsmAnd (mesmos nomes de campo que
 * pacoteOsmAnd() em src/dominio/simulador.ts gera), aceito via querystring
 * (GET-style, como o firmware/Traccar tipicamente envia) ou corpo
 * JSON/form-urlencoded — o que for mais simples de implementar no firmware.
 *
 * Roda a mesma lógica de score do simulador (src/dominio/risco.ts), mas
 * ambientada com dados reais: Open-Meteo para clima e geofences reais
 * (populadas via Overpass em /fazendas) para distância de água — nunca a
 * semente sintética. Nenhuma fonte indisponível vira "sucesso" silencioso.
 */
import { createFileRoute } from "@tanstack/react-router";
import { avaliar, distanciaPoligono } from "@/dominio/risco";
import { climaComCache } from "@/dominio/ambiente.functions";
import { hashToken } from "@/lib/admin.functions";
import type { Features, FonteAmbiental, Politicas } from "@/dominio/tipos";

const POLITICAS_FALLBACK: Politicas = {
  limiarModerado: 35, limiarAlto: 60, limiarCritico: 80, distanciaAguaCriticaM: 60,
  precipitacaoAlertaMm: 12, impactoAlertaG: 3.5, minutosOffline: 15, agruparAlertas: true, silenciarDegradado: false,
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

export const Route = createFileRoute("/api/public/telemetria")({
  server: {
    handlers: {
      GET: async () =>
        json(200, {
          ok: true,
          servico: "agro-risco-ingestao-telemetria",
          versao: "1.0.0",
          uso: "POST com querystring ?id=<deviceId>&token=<token>&lat=..&lon=..&speed=..(nós)&timestamp=<unix>&...",
        }),

      POST: async ({ request }) => {
        try {
          const url = new URL(request.url);
          const q = url.searchParams;
          let corpo: Record<string, string> = {};
          const ct = request.headers.get("content-type") || "";
          if (ct.includes("application/json")) {
            try {
              corpo = (await request.json()) as Record<string, string>;
            } catch {
              /* corpo vazio ou inválido: segue só com querystring */
            }
          } else if (ct.includes("x-www-form-urlencoded") || ct.includes("multipart/form-data")) {
            try {
              const fd = await request.formData();
              fd.forEach((v, k) => {
                corpo[k] = String(v);
              });
            } catch {
              /* idem */
            }
          }
          const pega = (k: string): string | undefined => q.get(k) ?? corpo[k];

          const deviceId = pega("id");
          const tokenHeader = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
          const token = pega("token") ?? tokenHeader;
          if (!deviceId || !token) {
            return json(400, { ok: false, erro: "Parâmetros obrigatórios ausentes: id (deviceId) e token." });
          }

          const lat = Number(pega("lat"));
          const lon = Number(pega("lon"));
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
            return json(400, { ok: false, erro: "lat/lon ausentes ou inválidos." });
          }

          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

          const { data: disp } = await supabaseAdmin
            .from("dispositivos_campo").select("*").eq("device_id", deviceId).maybeSingle();
          if (!disp || !disp.ativo) return json(401, { ok: false, erro: "Dispositivo desconhecido ou inativo." });
          if ((await hashToken(token)) !== disp.token_hash) {
            return json(401, { ok: false, erro: "Token inválido para este dispositivo." });
          }

          const numOuNulo = (v: string | undefined): number | null => {
            const n = Number(v);
            return v !== undefined && Number.isFinite(n) ? n : null;
          };
          const speedKnots = Number(pega("speed") ?? 0);
          const velocidadeKmh = Number.isFinite(speedKnots) ? Number((speedKnots * 1.852).toFixed(1)) : 0;
          const impactoG = numOuNulo(pega("impacto")) ?? 1;
          const bateriaV = numOuNulo(pega("vbat") ?? pega("batt"));
          const satelites = numOuNulo(pega("sat"));
          const hdop = numOuNulo(pega("hdop"));
          const rumo = numOuNulo(pega("bearing") ?? pega("rumo"));
          const altitudeM = numOuNulo(pega("altitude"));
          const rssi = numOuNulo(pega("rssi"));
          const fixValido = pega("fix") === undefined ? true : pega("fix") === "1";
          const posicaoFallback = pega("fallback") === "1";
          const firmware = pega("fw") ?? disp.firmware ?? "";
          const timestampUnix = Number(pega("timestamp"));
          const medidoEm = Number.isFinite(timestampUnix) && timestampUnix > 0
            ? new Date(timestampUnix * 1000).toISOString()
            : new Date().toISOString();

          const fazendaId = disp.fazenda_id || "";
          const equipamentoId = disp.equipamento_id || "";

          const { data: geos } = await supabaseAdmin
            .from("geofences").select("pontos, tipo").eq("fazenda_id", fazendaId).eq("ativo", true);
          const relevantes = (geos ?? []).filter((g) => g.tipo !== "declive");
          const distanciaAguaM = relevantes.length
            ? Math.min(...relevantes.map((g) => distanciaPoligono([lat, lon], g.pontos as unknown as Array<[number, number]>)))
            : 999; // nenhuma geofence real cadastrada ainda para a fazenda: não penaliza por água

          const amb = await climaComCache(lat, lon).catch(() => null);
          const ambienteDegradado = !amb || amb.degradado;

          const features: Features = {
            distanciaAguaM: Number(distanciaAguaM.toFixed(0)),
            precipitacao1hMm: amb?.precipitacao1hMm ?? 0,
            precipitacao24hMm: amb?.precipitacao24hMm ?? 0,
            umidadeSoloPct: amb?.umidadeSoloPct ?? 30,
            // Sem fonte topográfica real integrada neste MVP físico: valor neutro documentado,
            // nunca inferido — evita transformar ausência de dado em falso agravante.
            declividadePct: 2,
            ventoKmh: amb?.ventoKmh ?? 0,
            picoImpactoG: impactoG,
            velocidadeKmh,
            horasOperacaoContinua: 0,
          };

          const { data: polLinha } = await supabaseAdmin
            .from("politicas_risco").select("valor").eq("chave", "global").maybeSingle();
          const politicas: Politicas = { ...POLITICAS_FALLBACK, ...((polLinha?.valor as Partial<Politicas>) ?? {}) };

          const degradado = ambienteDegradado || !fixValido || posicaoFallback || relevantes.length === 0;
          const motivo = !fixValido
            ? "fix GNSS inválido no pacote recebido"
            : posicaoFallback
              ? "posição em fallback reportada pelo firmware"
              : relevantes.length === 0
                ? "nenhuma geofence real cadastrada para esta fazenda em /fazendas — distância de água não avaliada com precisão"
                : ambienteDegradado
                  ? (amb?.fonte ?? "fonte ambiental indisponível")
                  : undefined;

          const fontes: FonteAmbiental[] = [
            amb
              ? { fonte: amb.fonte, coletadoEm: amb.coletadoEm, idadeSegundos: amb.idadeSegundos, cache: amb.cache, celula: amb.celula }
              : { fonte: "Open-Meteo indisponível", coletadoEm: new Date().toISOString(), idadeSegundos: 0, cache: "indisponivel", celula: "" },
            {
              fonte: relevantes.length ? "Geofences reais (Overpass/manual, /fazendas)" : "Sem geofence real cadastrada",
              coletadoEm: new Date().toISOString(), idadeSegundos: 0,
              cache: relevantes.length ? "hit" : "indisponivel", celula: fazendaId,
            },
          ];

          const avaliacao = avaliar({
            equipamentoId, nomeEquipamento: equipamentoId || deviceId,
            features, fontes, politicas, origem: "real", degradado,
            ...(motivo ? { motivoDegradacao: motivo } : {}),
            timestamp: medidoEm,
          });

          await supabaseAdmin.from("eventos_telemetria").insert({
            device_id: deviceId, equipamento_id: equipamentoId, medido_em: medidoEm,
            lat, lon, velocidade_kmh: velocidadeKmh, rumo, altitude_m: altitudeM,
            satelites, hdop, fix_valido: fixValido, posicao_fallback: posicaoFallback,
            pico_impacto_g: impactoG, bateria_v: bateriaV, rssi_wifi: rssi, firmware,
            score: avaliacao.score, faixa: avaliacao.faixa,
            bruto: { ...Object.fromEntries(q.entries()), ...corpo } as never,
          });

          await supabaseAdmin.from("dispositivos_campo")
            .update({ ultimo_contato: new Date().toISOString(), ...(bateriaV ? { ultima_bateria_v: bateriaV } : {}) })
            .eq("device_id", deviceId);

          if (avaliacao.faixa === "alto" || avaliacao.faixa === "critico") {
            await supabaseAdmin.from("alertas_campo").insert({
              device_id: deviceId, equipamento_id: equipamentoId, fazenda_id: fazendaId,
              severidade: avaliacao.faixa === "critico" ? "critico" : "alto",
              titulo: `${equipamentoId || deviceId} em risco ${avaliacao.faixa} (telemetria real)`,
              contexto: `Score ${avaliacao.score} · distância de água ${features.distanciaAguaM} m · solo ${features.umidadeSoloPct}%`,
              recomendacao: avaliacao.recomendacao.acao, estado: "novo", origem: "real", degradado,
            });
          }

          try {
            await supabaseAdmin.from("auditoria").insert({
              ator: `dispositivo:${deviceId}`, perfil: "sistema", tipo: "ingestao", entidade: "eventos_telemetria",
              entidade_id: deviceId, resumo: `Telemetria real recebida de ${deviceId}: score ${avaliacao.score} (${avaliacao.faixa})`,
              insumos: { lat, lon, velocidadeKmh, satelites, hdop }, saidas: { score: avaliacao.score, faixa: avaliacao.faixa },
              origem: "real", dados_sinteticos: false, chave: `ing:${deviceId}:${medidoEm}`,
            });
          } catch {
            /* reenvio com o mesmo timestamp: chave de idempotência já existe, ignora */
          }

          return json(200, {
            ok: true, deviceId, equipamentoId, score: avaliacao.score, faixa: avaliacao.faixa,
            recomendacao: avaliacao.recomendacao.acao, narrativaCondutor: avaliacao.recomendacao.narrativaCondutor,
            degradado, motivoDegradacao: motivo ?? null,
          });
        } catch (e) {
          console.error("[ingestao-telemetria]", e);
          return json(500, { ok: false, erro: e instanceof Error ? e.message : "Erro interno ao processar telemetria." });
        }
      },
    },
  },
});
