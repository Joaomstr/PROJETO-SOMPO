/**
 * Endpoint público de ingestão real de telemetria — o que o SAM-001 (ESP32)
 * chama em campo. Autenticado por token de dispositivo (não por sessão de
 * usuário): cada rastreador provisionado em /provisionamento recebe um token
 * próprio, hasheado no banco.
 *
 * Aceita querystring (GET-style, como o firmware/Traccar tipicamente envia) ou
 * corpo JSON/form-urlencoded — o que for mais simples de implementar no firmware.
 *
 * Recebe dois blocos de informação:
 *   1. POSIÇÃO E MOVIMENTO — GPS NEO-6M, compatível em espírito com o protocolo
 *      OsmAnd (mesmos nomes de campo de `pacoteOsmAnd()` em src/dominio/simulador.ts).
 *   2. ESTADO DO EQUIPAMENTO — DS18B20 (motor), sensor 0–10 bar (hidráulico),
 *      MPU6050 (vibração e inclinação), DHT22 (cabine) e barramento CAN da ECU
 *      (RPM, carga, combustível, horímetro, código de falha).
 *
 * O score é sempre recalculado aqui, no servidor, porque só o servidor enxerga
 * clima real (Open-Meteo) e geofences reais (Overpass, /fazendas). O score que o
 * firmware calcula a bordo é guardado para conferência, nunca substitui este.
 * Nenhuma fonte indisponível vira "sucesso" silencioso.
 */
import { createFileRoute } from "@tanstack/react-router";
import { avaliar, distanciaPoligono, MECANICAS_NEUTRAS } from "@/dominio/risco";
import { climaComCache } from "@/dominio/ambiente.functions";
import { hashToken } from "@/lib/admin.functions";
import { FAZENDAS } from "@/dominio/seed";
import type { Features, FeaturesMecanicas, FonteAmbiental, Politicas } from "@/dominio/tipos";

const POLITICAS_FALLBACK: Politicas = {
  limiarModerado: 35, limiarAlto: 60, limiarCritico: 80, distanciaAguaCriticaM: 60,
  precipitacaoAlertaMm: 12, impactoAlertaG: 3.5, minutosOffline: 15, agruparAlertas: true, silenciarDegradado: false,
};

/** Janela de deduplicação de alertas: um rastreador reportando a cada 30 s não pode abrir 120 alertas por hora. */
const JANELA_DEDUPE_MIN = 15;

const G = 9.80665;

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
          versao: "2.0.0",
          hardware: "SAM-001 (ESP32 + DS18B20 + DHT22 + MPU6050 + NEO-6M + pressão 0–10 bar + CAN)",
          uso: "POST com querystring ?id=<deviceId>&token=<token>&lat=..&lon=..&tmotor=..&pressao=..&vib=..&incl=..",
          campos: {
            obrigatorios: ["id", "token"],
            posicao: ["lat", "lon", "timestamp", "speed(nós)", "vel(km/h)", "bearing", "altitude", "sat", "hdop", "fix", "fallback"],
            embarcados: ["tmotor(°C)", "pressao(bar)", "vib(m/s²)", "vibg(g)", "incl(°)", "tamb(°C)", "umid(%)", "impacto(g)"],
            can: ["rpm", "carga(%)", "comb(%)", "hmotor(h)", "horas(h contínuas)", "dtc"],
            dispositivo: ["vbat(V)", "rssi", "fw", "score_disp", "classe"],
          },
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
          const pega = (k: string): string | undefined => {
            const v = q.get(k) ?? corpo[k];
            return v === null || v === undefined || v === "" ? undefined : String(v);
          };
          const num = (k: string): number | null => {
            const v = pega(k);
            if (v === undefined) return null;
            const n = Number(v);
            return Number.isFinite(n) ? n : null;
          };

          const deviceId = pega("id");
          const tokenHeader = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
          const token = pega("token") ?? tokenHeader;
          if (!deviceId || !token) {
            return json(400, { ok: false, erro: "Parâmetros obrigatórios ausentes: id (deviceId) e token." });
          }

          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

          const { data: disp } = await supabaseAdmin
            .from("dispositivos_campo").select("*").eq("device_id", deviceId).maybeSingle();
          if (!disp || !disp.ativo) return json(401, { ok: false, erro: "Dispositivo desconhecido ou inativo." });
          if ((await hashToken(token)) !== disp.token_hash) {
            return json(401, { ok: false, erro: "Token inválido para este dispositivo." });
          }

          const fazendaId = disp.fazenda_id || "";
          const equipamentoId = disp.equipamento_id || "";

          /* ---------------- posição (NEO-6M) ---------------- */
          // Sem fix ainda, ou rastreador sem GPS: usamos a sede da fazenda cadastrada
          // como posição aproximada e marcamos o pacote como fallback + degradado.
          // Jamais silenciosamente: a avaliação carrega o motivo.
          const latLida = num("lat");
          const lonLida = num("lon");
          const temFixReal = latLida !== null && lonLida !== null && !(latLida === 0 && lonLida === 0);
          const sede = FAZENDAS.find((f) => f.id === fazendaId);
          if (!temFixReal && !sede) {
            return json(400, {
              ok: false,
              erro: "lat/lon ausentes e o dispositivo não está vinculado a uma fazenda conhecida — impossível posicionar o pacote.",
            });
          }
          const lat = temFixReal ? latLida : sede!.lat;
          const lon = temFixReal ? lonLida : sede!.lon;

          const speedKnots = num("speed");
          const velDireta = num("vel");
          const velocidadeKmh = velDireta !== null
            ? Number(velDireta.toFixed(1))
            : speedKnots !== null
              ? Number((speedKnots * 1.852).toFixed(1))
              : 0;

          const satelites = num("sat");
          const hdop = num("hdop");
          const rumo = num("bearing") ?? num("rumo");
          const altitudeM = num("altitude");
          const fixValido = temFixReal && (pega("fix") === undefined ? true : pega("fix") === "1");
          const posicaoFallback = !temFixReal || pega("fallback") === "1";

          /* ---------------- bloco embarcado (SAM-001) ---------------- */
          const tMotor = num("tmotor");
          const pressaoBar = num("pressao");
          const inclinacao = num("incl");
          const vibMs2 = num("vib");
          const vibGDireto = num("vibg");
          const tAmbiente = num("tamb");
          const umidadeAr = num("umid");
          // O firmware mede a magnitude horizontal em m/s²; o modelo raciocina em g.
          const vibracaoG = vibGDireto ?? (vibMs2 !== null ? Number((vibMs2 / G).toFixed(3)) : null);

          /* ---------------- barramento CAN ---------------- */
          const rpm = num("rpm");
          const cargaMotor = num("carga");
          const combustivel = num("comb");
          const horasMotor = num("hmotor");
          const horasContinuas = num("horas");
          const codigoFalha = pega("dtc") ?? null;

          /* ---------------- dispositivo ---------------- */
          const bateriaV = num("vbat") ?? num("batt");
          const rssi = num("rssi");
          const firmware = pega("fw") ?? disp.firmware ?? "";
          const scoreDispositivo = num("score_disp");
          const classeDispositivo = pega("classe") ?? null;
          // Impacto pontual do IMU: se o firmware não mandar `impacto`, o pico de
          // vibração do ciclo é a melhor evidência disponível.
          const impactoG = num("impacto") ?? vibracaoG ?? 1;

          const timestampUnix = num("timestamp");
          const medidoEm = timestampUnix !== null && timestampUnix > 0
            ? new Date(timestampUnix * 1000).toISOString()
            : new Date().toISOString();

          /* ---------------- enriquecimento ambiental ---------------- */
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
            // Sem fonte topográfica real integrada neste MVP: valor neutro documentado,
            // nunca inferido — evita transformar ausência de dado em falso agravante.
            // A inclinação medida pelo MPU6050 entra pelo bloco embarcado, não aqui.
            declividadePct: 2,
            ventoKmh: amb?.ventoKmh ?? 0,
            picoImpactoG: impactoG,
            velocidadeKmh,
            horasOperacaoContinua: horasContinuas ?? 0,
          };

          // Só monta o bloco embarcado se ao menos um sensor do equipamento reportou.
          // Cada sensor ausente usa o valor neutro documentado (MECANICAS_NEUTRAS),
          // que normaliza para zero — sensor faltando não vira agravante inventado.
          const temMecanica =
            tMotor !== null || pressaoBar !== null || inclinacao !== null ||
            vibracaoG !== null || tAmbiente !== null || umidadeAr !== null ||
            rpm !== null || cargaMotor !== null;

          const mecanicas: FeaturesMecanicas | undefined = temMecanica
            ? {
                temperaturaMotorC: tMotor ?? MECANICAS_NEUTRAS.temperaturaMotorC,
                pressaoOleoBar: pressaoBar ?? MECANICAS_NEUTRAS.pressaoOleoBar,
                inclinacaoGraus: inclinacao ?? MECANICAS_NEUTRAS.inclinacaoGraus,
                vibracaoG: vibracaoG ?? MECANICAS_NEUTRAS.vibracaoG,
                rpmMotor: rpm ?? MECANICAS_NEUTRAS.rpmMotor,
                cargaMotorPct: cargaMotor ?? MECANICAS_NEUTRAS.cargaMotorPct,
                temperaturaAmbienteC: tAmbiente ?? MECANICAS_NEUTRAS.temperaturaAmbienteC,
                umidadeArPct: umidadeAr ?? MECANICAS_NEUTRAS.umidadeArPct,
              }
            : undefined;

          const { data: polLinha } = await supabaseAdmin
            .from("politicas_risco").select("valor").eq("chave", "global").maybeSingle();
          const politicas: Politicas = { ...POLITICAS_FALLBACK, ...((polLinha?.valor as Partial<Politicas>) ?? {}) };

          const degradado = ambienteDegradado || !fixValido || posicaoFallback || relevantes.length === 0;
          const motivo = !temFixReal
            ? "sem fix GNSS: posição aproximada pela sede da fazenda cadastrada"
            : !fixValido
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
            ...(temMecanica
              ? [{
                  fonte: "Sensores embarcados SAM-001 (DS18B20, MPU6050, DHT22, pressão 0–10 bar" + (rpm !== null || cargaMotor !== null ? ", CAN" : "") + ")",
                  coletadoEm: medidoEm, idadeSegundos: 0, cache: "hit" as const, celula: deviceId,
                }]
              : []),
          ];

          const avaliacao = avaliar({
            equipamentoId, nomeEquipamento: equipamentoId || deviceId,
            features,
            ...(mecanicas ? { featuresMecanicas: mecanicas } : {}),
            ...(scoreDispositivo !== null ? { scoreDispositivo } : {}),
            fontes, politicas, origem: "real", degradado,
            ...(motivo ? { motivoDegradacao: motivo } : {}),
            timestamp: medidoEm,
          });

          /* ---------------- persistência ---------------- */
          // O token nunca é gravado junto com o pacote bruto: ele autentica, não é dado de telemetria.
          const brutoSeguro = { ...Object.fromEntries(q.entries()), ...corpo } as Record<string, unknown>;
          delete brutoSeguro["token"];

          await supabaseAdmin.from("eventos_telemetria").insert({
            device_id: deviceId, equipamento_id: equipamentoId, medido_em: medidoEm,
            lat, lon, velocidade_kmh: velocidadeKmh, rumo, altitude_m: altitudeM,
            satelites, hdop, fix_valido: fixValido, posicao_fallback: posicaoFallback,
            pico_impacto_g: impactoG, bateria_v: bateriaV, rssi_wifi: rssi, firmware,
            temperatura_motor_c: tMotor, temperatura_ambiente_c: tAmbiente, umidade_ar_pct: umidadeAr,
            pressao_bar: pressaoBar, vibracao_g: vibracaoG, inclinacao_graus: inclinacao,
            rpm_motor: rpm, carga_motor_pct: cargaMotor, nivel_combustivel_pct: combustivel,
            horas_motor: horasMotor, codigo_falha_can: codigoFalha,
            score: avaliacao.score, faixa: avaliacao.faixa,
            score_ambiental: avaliacao.scoreAmbiental ?? avaliacao.score,
            score_mecanico: avaliacao.scoreMecanico ?? null,
            score_dispositivo: scoreDispositivo, classificacao_dispositivo: classeDispositivo,
            bruto: brutoSeguro as never,
          });

          await supabaseAdmin.from("dispositivos_campo")
            .update({ ultimo_contato: new Date().toISOString(), ...(bateriaV ? { ultima_bateria_v: bateriaV } : {}) })
            .eq("device_id", deviceId);

          /* ---------------- alertas ---------------- */
          const corte = new Date(Date.now() - JANELA_DEDUPE_MIN * 60000).toISOString();
          /** Evita enxurrada: um alerta aberto do mesmo eixo na janela recente absorve os pacotes seguintes. */
          const jaAberto = async (eixo: string) => {
            const { data } = await supabaseAdmin
              .from("alertas_campo").select("id")
              .eq("device_id", deviceId).eq("eixo", eixo)
              .in("estado", ["novo", "reconhecido", "em_tratativa"])
              .gte("criado_em", corte).limit(1);
            return (data ?? []).length > 0;
          };

          const eixoDominante =
            avaliacao.scoreMecanico !== undefined && avaliacao.scoreMecanico > (avaliacao.scoreAmbiental ?? 0)
              ? "mecanico"
              : "ambiental";

          const alertaRisco = (avaliacao.faixa === "alto" || avaliacao.faixa === "critico") && !(await jaAberto(eixoDominante));
          if (alertaRisco) {
            const principal = avaliacao.drivers[0]!;
            await supabaseAdmin.from("alertas_campo").insert({
              device_id: deviceId, equipamento_id: equipamentoId, fazenda_id: fazendaId,
              severidade: avaliacao.faixa === "critico" ? "critico" : "alto",
              eixo: eixoDominante,
              titulo: `${equipamentoId || deviceId} em risco ${avaliacao.faixa} · ${principal.rotulo}`,
              contexto:
                `Score ${avaliacao.score} (ambiental ${avaliacao.scoreAmbiental ?? avaliacao.score}` +
                `${avaliacao.scoreMecanico !== undefined ? ` · mecânico ${avaliacao.scoreMecanico}` : ""}) · ` +
                `${principal.rotulo} ${principal.valor} ${principal.unidade} · água ${features.distanciaAguaM} m · solo ${features.umidadeSoloPct}%`,
              recomendacao: avaliacao.recomendacao.acao, estado: "novo", origem: "real", degradado,
            });
          }

          // Código de falha da ECU: afirmação do fabricante, alerta próprio.
          const alertaFalha = codigoFalha !== null && codigoFalha !== "" && !(await jaAberto("can"));
          if (alertaFalha) {
            await supabaseAdmin.from("alertas_campo").insert({
              device_id: deviceId, equipamento_id: equipamentoId, fazenda_id: fazendaId,
              severidade: "alto", eixo: "can", codigo_falha_can: codigoFalha,
              titulo: `Código de falha ${codigoFalha} na ECU de ${equipamentoId || deviceId}`,
              contexto: `Reportado pelo barramento CAN em ${new Date(medidoEm).toLocaleString("pt-BR")}. Este código vem da própria ECU do fabricante — não é uma estimativa da plataforma.`,
              recomendacao: "Encaminhar para diagnóstico na manutenção com o código informado.",
              estado: "novo", origem: "real", degradado: false,
            });
          }

          try {
            await supabaseAdmin.from("auditoria").insert({
              ator: `dispositivo:${deviceId}`, perfil: "sistema", tipo: "ingestao", entidade: "eventos_telemetria",
              entidade_id: deviceId, resumo: `Telemetria real recebida de ${deviceId}: score ${avaliacao.score} (${avaliacao.faixa})`,
              // `as never`: convenção do projeto para colunas jsonb — o tipo `Json`
              // gerado não aceita interface tipada aninhada (falta index signature).
              insumos: {
                lat, lon, velocidadeKmh, satelites, hdop,
                mecanicas: mecanicas ?? null,
                codigoFalha: codigoFalha ?? null,
              } as never,
              saidas: {
                score: avaliacao.score, faixa: avaliacao.faixa,
                scoreAmbiental: avaliacao.scoreAmbiental ?? avaliacao.score,
                scoreMecanico: avaliacao.scoreMecanico ?? null,
                scoreDispositivo,
              },
              origem: "real", dados_sinteticos: false, chave: `ing:${deviceId}:${medidoEm}`,
            });
          } catch {
            /* reenvio com o mesmo timestamp: chave de idempotência já existe, ignora */
          }

          return json(200, {
            ok: true, deviceId, equipamentoId,
            score: avaliacao.score, faixa: avaliacao.faixa,
            scoreAmbiental: avaliacao.scoreAmbiental ?? avaliacao.score,
            scoreMecanico: avaliacao.scoreMecanico ?? null,
            driverDominante: avaliacao.drivers[0]?.rotulo ?? null,
            recomendacao: avaliacao.recomendacao.acao,
            narrativaCondutor: avaliacao.recomendacao.narrativaCondutor,
            alertaAberto: alertaRisco || alertaFalha,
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
