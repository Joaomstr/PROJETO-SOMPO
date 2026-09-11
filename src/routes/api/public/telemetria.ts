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
import { ehPacoteRevJ, normalizarRevJ, type PacoteRevJ } from "@/dominio/rev-j";
import { ehPacoteRev10, normalizarRev10, type PacoteRev10 } from "@/dominio/rev10";
import type { Features, FeaturesMecanicas, FonteAmbiental, Politicas } from "@/dominio/tipos";

const POLITICAS_FALLBACK: Politicas = {
  limiarModerado: 35,
  limiarAlto: 60,
  limiarCritico: 80,
  distanciaAguaCriticaM: 60,
  precipitacaoAlertaMm: 12,
  impactoAlertaG: 3.5,
  minutosOffline: 15,
  agruparAlertas: true,
  silenciarDegradado: false,
};

/** Janela de deduplicação de alertas: um rastreador reportando a cada 30 s não pode abrir 120 alertas por hora. */
const JANELA_DEDUPE_MIN = 15;

const G = 9.80665;

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

export const Route = createFileRoute("/api/public/telemetria")({
  server: {
    handlers: {
      GET: async () =>
        json(200, {
          ok: true,
          servico: "agro-risco-ingestao-telemetria",
          versao: "2.1.0",
          formatos: {
            "sam-001.3-rev10": {
              descricao:
                "JSON nativo do firmware SAM-001.3 REV10, reconhecido automaticamente pelo corpo. " +
                "Testado antes do REV J, porque o detector daquele aceitaria este pacote e o leria vazio.",
              uso: "POST application/json para /api/public/telemetria, com Authorization: Bearer <token>",
              observacao:
                "O deviceId sai de device_id. A pressão entra no score pela curva cadastrada no " +
                "dispositivo, não pelo bar que o firmware calcula a bordo — esse fica no pacote bruto, " +
                "para conferência.",
              perfil:
                "profile=physical entra como telemetria de campo; qualquer outro valor, e a ausência " +
                "do campo, marcam o pacote como bancada.",
            },
            "sam-001-rev-j": {
              descricao:
                "JSON nativo do firmware SAM-001 REV J, reconhecido automaticamente pelo corpo.",
              uso: "POST application/json para /api/public/telemetria?id=<deviceId>&token=<token>",
              observacao:
                "O token vai na querystring do BACKEND_URL gravado no config.h — o firmware não precisa de alteração de código.",
              perfil:
                "profile=wokwi marca o pacote como simulado; profile=physical entra como telemetria de campo.",
            },
            "contrato-plano": {
              descricao: "Querystring ou JSON plano, para firmwares próprios e testes com curl.",
              uso: "POST /api/public/telemetria?id=..&token=..&tmotor=..&incl=..",
              campos: {
                obrigatorios: ["id", "token"],
                posicao: [
                  "lat",
                  "lon",
                  "timestamp",
                  "speed(nós)",
                  "vel(km/h)",
                  "bearing",
                  "altitude",
                  "sat",
                  "hdop",
                  "fix",
                  "fallback",
                ],
                embarcados: [
                  "tmotor(°C)",
                  "pressao(bar)",
                  "vib(m/s²)",
                  "vibg(g)",
                  "incl(°)",
                  "tamb(°C)",
                  "umid(%)",
                  "impacto(g)",
                ],
                can: ["rpm", "carga(%)", "comb(%)", "hmotor(h)", "horas(h contínuas)", "dtc"],
                dispositivo: ["vbat(V)", "rssi", "fw", "score_disp", "classe"],
              },
            },
          },
          notas: [
            "Sem GPS no pacote, a posição cai para a sede da fazenda do dispositivo e a avaliação sai degradada.",
            "Pressão só entra no score com a calibração do sensor cadastrada no dispositivo.",
          ],
        }),

      POST: async ({ request }) => {
        try {
          const url = new URL(request.url);
          const q = url.searchParams;
          let corpo: Record<string, string> = {};
          /** Payload nativo da SAM-001.3 REV10, quando o corpo vier nesse formato. */
          let pacoteRev10: PacoteRev10 | null = null;
          /** Payload nativo da SAM-001 REV J, quando o corpo vier nesse formato. */
          let pacoteRevJ: PacoteRevJ | null = null;
          const ct = request.headers.get("content-type") || "";
          if (ct.includes("application/json")) {
            try {
              const bruto: unknown = await request.json();
              // A ORDEM IMPORTA. `ehPacoteRevJ` aceita qualquer corpo com um objeto
              // `pressure`, e o pacote REV10 tem um. Testado depois, o REV10 cairia
              // na tradução da REV J, não acharia nenhum campo e seria gravado
              // vazio — aceito e inútil. O detector mais específico vem primeiro.
              if (ehPacoteRev10(bruto)) {
                pacoteRev10 = bruto;
              } else if (ehPacoteRevJ(bruto)) {
                // O firmware REV J manda JSON aninhado e não tem como incluir o
                // token no corpo. A autenticação vem da querystring do BACKEND_URL
                // gravado no config.h — por isso o corpo aqui só traz medidas.
                pacoteRevJ = bruto;
              } else {
                corpo = bruto as Record<string, string>;
              }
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

          // O `id` pode vir da querystring ou do campo `device` do pacote REV J.
          const deviceId =
            pega("id") ?? pacoteRev10?.device_id?.trim() ?? pacoteRevJ?.device?.trim();
          const tokenHeader = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
          const token = pega("token") ?? tokenHeader;
          if (!deviceId || !token) {
            return json(400, {
              ok: false,
              erro: "Parâmetros obrigatórios ausentes: id (deviceId) e token.",
              dica:
                pacoteRev10 || pacoteRevJ
                  ? "Pacote SAM-001 reconhecido, mas sem token. Grave o token do dispositivo em " +
                    "config.local.h: ele viaja no cabeçalho Authorization: Bearer, ou na querystring " +
                    "https://<host>/api/public/telemetria?id=<deviceId>&token=<token>"
                  : undefined,
            });
          }

          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

          const { data: disp } = await supabaseAdmin
            .from("dispositivos_campo")
            .select("*")
            .eq("device_id", deviceId)
            .maybeSingle();
          if (!disp || !disp.ativo)
            return json(401, { ok: false, erro: "Dispositivo desconhecido ou inativo." });
          if ((await hashToken(token)) !== disp.token_hash) {
            return json(401, { ok: false, erro: "Token inválido para este dispositivo." });
          }

          const fazendaId = disp.fazenda_id || "";
          const equipamentoId = disp.equipamento_id || "";

          /* ---------------- tradução do formato REV J ---------------- */
          // Só agora, porque a conversão de pressão depende da calibração gravada
          // neste dispositivo. O resultado é despejado em `corpo`, de onde o resto
          // do handler lê pelo mesmo `pega()` — o caminho a jusante é um só.
          // Cada firmware tem seu tradutor, porque os formatos não se parecem em
          // campo nenhum. Daqui para baixo o caminho é um só: os dois devolvem a
          // mesma forma, e o resto do handler não precisa saber qual placa mandou.
          const calibracao = {
            vMin: disp.pressao_v_min,
            vMax: disp.pressao_v_max,
            barMin: disp.pressao_bar_min,
            barMax: disp.pressao_bar_max,
          };
          const sam = pacoteRev10
            ? normalizarRev10(pacoteRev10, calibracao)
            : pacoteRevJ
              ? normalizarRevJ(pacoteRevJ, calibracao)
              : null;
          if (sam) Object.assign(corpo, sam.contrato);

          /* ---------------- posição (NEO-6M) ---------------- */
          // Sem fix ainda, ou rastreador sem GPS: usamos a sede da fazenda cadastrada
          // como posição aproximada e marcamos o pacote como fallback + degradado.
          // Jamais silenciosamente: a avaliação carrega o motivo.
          const latLida = num("lat");
          const lonLida = num("lon");
          const temFixReal =
            latLida !== null && lonLida !== null && !(latLida === 0 && lonLida === 0);
          // A sede vem da tabela real de fazendas (/fazendas) — o id gravado no
          // dispositivo é o uuid da fazenda; qualquer outro valor não posiciona.
          let sede: { lat: number; lon: number } | null = null;
          if (!temFixReal && /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(fazendaId)) {
            const { data: faz } = await supabaseAdmin
              .from("fazendas")
              .select("lat, lon")
              .eq("id", fazendaId)
              .maybeSingle();
            if (faz) sede = { lat: faz.lat, lon: faz.lon };
          }
          if (!temFixReal && !sede) {
            return json(400, {
              ok: false,
              erro: "lat/lon ausentes e o dispositivo não está vinculado a uma fazenda cadastrada em /fazendas — impossível posicionar o pacote.",
            });
          }
          const lat = temFixReal ? latLida : sede!.lat;
          const lon = temFixReal ? lonLida : sede!.lon;

          const speedKnots = num("speed");
          const velDireta = num("vel");
          const velocidadeKmh =
            velDireta !== null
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
          const vibracaoG =
            vibGDireto ?? (vibMs2 !== null ? Number((vibMs2 / G).toFixed(3)) : null);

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
          const medidoEm =
            timestampUnix !== null && timestampUnix > 0
              ? new Date(timestampUnix * 1000).toISOString()
              : new Date().toISOString();

          /* ---------------- enriquecimento ambiental ---------------- */
          const { data: geos } = await supabaseAdmin
            .from("geofences")
            .select("pontos, tipo")
            .eq("fazenda_id", fazendaId)
            .eq("ativo", true);
          const relevantes = (geos ?? []).filter((g) => g.tipo !== "declive");
          const distanciaAguaM = relevantes.length
            ? Math.min(
                ...relevantes.map((g) =>
                  distanciaPoligono([lat, lon], g.pontos as unknown as Array<[number, number]>),
                ),
              )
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
            tMotor !== null ||
            pressaoBar !== null ||
            inclinacao !== null ||
            vibracaoG !== null ||
            tAmbiente !== null ||
            umidadeAr !== null ||
            rpm !== null ||
            cargaMotor !== null;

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
            .from("politicas_risco")
            .select("valor")
            .eq("chave", "global")
            .maybeSingle();
          const politicas: Politicas = {
            ...POLITICAS_FALLBACK,
            ...((polLinha?.valor as Partial<Politicas>) ?? {}),
          };

          const degradado =
            ambienteDegradado ||
            !fixValido ||
            posicaoFallback ||
            relevantes.length === 0 ||
            (sam?.avisos.length ?? 0) > 0;

          // Os avisos da tradução (sensor caído, pressão sem calibração, perfil de
          // bancada) vêm primeiro: são a informação mais acionável para quem está
          // com a placa na mão, mais do que "faltou geofence".
          const motivoBase = !temFixReal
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
          const motivo =
            [...(sam?.avisos ?? []), ...(motivoBase ? [motivoBase] : [])].join(" · ") || undefined;

          /**
           * Perfil "wokwi" é bancada, não campo. O projeto inteiro se apoia em nunca
           * misturar dado real com simulado silenciosamente — então o pacote entra
           * marcado como simulado, e o alerta que ele gerar não vai para a fila de
           * quem está no trator.
           */
          const origemPacote: "real" | "simulado" = sam?.simulado ? "simulado" : "real";

          const fontes: FonteAmbiental[] = [
            amb
              ? {
                  fonte: amb.fonte,
                  coletadoEm: amb.coletadoEm,
                  idadeSegundos: amb.idadeSegundos,
                  cache: amb.cache,
                  celula: amb.celula,
                }
              : {
                  fonte: "Open-Meteo indisponível",
                  coletadoEm: new Date().toISOString(),
                  idadeSegundos: 0,
                  cache: "indisponivel",
                  celula: "",
                },
            {
              fonte: relevantes.length
                ? "Geofences reais (Overpass/manual, /fazendas)"
                : "Sem geofence real cadastrada",
              coletadoEm: new Date().toISOString(),
              idadeSegundos: 0,
              cache: relevantes.length ? "hit" : "indisponivel",
              celula: fazendaId,
            },
            ...(temMecanica
              ? [
                  {
                    fonte:
                      "Sensores embarcados SAM-001 (DS18B20, MPU6050, DHT22, pressão 0–10 bar" +
                      (rpm !== null || cargaMotor !== null ? ", CAN" : "") +
                      ")",
                    coletadoEm: medidoEm,
                    idadeSegundos: 0,
                    cache: "hit" as const,
                    celula: deviceId,
                  },
                ]
              : []),
          ];

          const avaliacao = avaliar({
            equipamentoId,
            nomeEquipamento: equipamentoId || deviceId,
            features,
            ...(mecanicas ? { featuresMecanicas: mecanicas } : {}),
            ...(scoreDispositivo !== null ? { scoreDispositivo } : {}),
            fontes,
            politicas,
            origem: origemPacote,
            degradado,
            ...(motivo ? { motivoDegradacao: motivo } : {}),
            timestamp: medidoEm,
          });

          /* ---------------- persistência ---------------- */
          // O token nunca é gravado junto com o pacote bruto: ele autentica, não é dado de telemetria.
          const brutoSeguro = {
            ...Object.fromEntries(q.entries()),
            ...corpo,
            ...(pacoteRev10 ? { rev10: pacoteRev10 } : {}),
            ...(pacoteRevJ ? { revJ: pacoteRevJ } : {}),
          } as Record<string, unknown>;
          delete brutoSeguro["token"];

          await supabaseAdmin.from("eventos_telemetria").insert({
            device_id: deviceId,
            equipamento_id: equipamentoId,
            medido_em: medidoEm,
            lat,
            lon,
            velocidade_kmh: velocidadeKmh,
            rumo,
            altitude_m: altitudeM,
            satelites,
            hdop,
            fix_valido: fixValido,
            posicao_fallback: posicaoFallback,
            pico_impacto_g: impactoG,
            bateria_v: bateriaV,
            rssi_wifi: rssi,
            firmware,
            temperatura_motor_c: tMotor,
            temperatura_ambiente_c: tAmbiente,
            umidade_ar_pct: umidadeAr,
            pressao_bar: pressaoBar,
            vibracao_g: vibracaoG,
            inclinacao_graus: inclinacao,
            rpm_motor: rpm,
            carga_motor_pct: cargaMotor,
            nivel_combustivel_pct: combustivel,
            horas_motor: horasMotor,
            codigo_falha_can: codigoFalha,
            score: avaliacao.score,
            faixa: avaliacao.faixa,
            score_ambiental: avaliacao.scoreAmbiental ?? avaliacao.score,
            score_mecanico: avaliacao.scoreMecanico ?? null,
            score_dispositivo: scoreDispositivo,
            classificacao_dispositivo: classeDispositivo,
            // Bloco nativo REV J — guardado como veio, sem reinterpretacao.
            uptime_ms: sam?.extras.uptimeMs ?? null,
            perfil: sam?.extras.perfil ?? null,
            alerta_dispositivo: sam?.extras.alertaDispositivo ?? null,
            ds18b20_ok: sam?.extras.ds18b20Ok ?? null,
            dht22_ok: sam?.extras.dht22Ok ?? null,
            mpu6050_ok: sam?.extras.mpu6050Ok ?? null,
            accel_x_g: sam?.extras.accelXg ?? null,
            accel_y_g: sam?.extras.accelYg ?? null,
            accel_z_g: sam?.extras.accelZg ?? null,
            pressao_adc: sam?.extras.pressaoAdc ?? null,
            pressao_gpio_v: sam?.extras.pressaoGpioV ?? null,
            pressao_entrada_v: sam?.extras.pressaoEntradaV ?? null,
            pressao_unidade: sam?.extras.pressaoUnidade ?? null,
            bruto: brutoSeguro as never,
          });

          await supabaseAdmin
            .from("dispositivos_campo")
            .update({
              ultimo_contato: new Date().toISOString(),
              ...(bateriaV ? { ultima_bateria_v: bateriaV } : {}),
            })
            .eq("device_id", deviceId);

          /* ---------------- alertas ---------------- */
          const corte = new Date(Date.now() - JANELA_DEDUPE_MIN * 60000).toISOString();
          /** Evita enxurrada: um alerta aberto do mesmo eixo na janela recente absorve os pacotes seguintes. */
          const jaAberto = async (eixo: string) => {
            const { data } = await supabaseAdmin
              .from("alertas_campo")
              .select("id")
              .eq("device_id", deviceId)
              .eq("eixo", eixo)
              .in("estado", ["novo", "reconhecido", "em_tratativa"])
              .gte("criado_em", corte)
              .limit(1);
            return (data ?? []).length > 0;
          };

          const eixoDominante =
            avaliacao.scoreMecanico !== undefined &&
            avaliacao.scoreMecanico > (avaliacao.scoreAmbiental ?? 0)
              ? "mecanico"
              : "ambiental";

          const alertaRisco =
            (avaliacao.faixa === "alto" || avaliacao.faixa === "critico") &&
            !(await jaAberto(eixoDominante));
          if (alertaRisco) {
            const principal = avaliacao.drivers[0]!;
            await supabaseAdmin.from("alertas_campo").insert({
              device_id: deviceId,
              equipamento_id: equipamentoId,
              fazenda_id: fazendaId,
              severidade: avaliacao.faixa === "critico" ? "critico" : "alto",
              eixo: eixoDominante,
              titulo: `${equipamentoId || deviceId} em risco ${avaliacao.faixa} · ${principal.rotulo}`,
              contexto:
                `Score ${avaliacao.score} (ambiental ${avaliacao.scoreAmbiental ?? avaliacao.score}` +
                `${avaliacao.scoreMecanico !== undefined ? ` · mecânico ${avaliacao.scoreMecanico}` : ""}) · ` +
                `${principal.rotulo} ${principal.valor} ${principal.unidade} · água ${features.distanciaAguaM} m · solo ${features.umidadeSoloPct}%`,
              recomendacao: avaliacao.recomendacao.acao,
              estado: "novo",
              origem: origemPacote,
              degradado,
            });
          }

          // Código de falha da ECU: afirmação do fabricante, alerta próprio.
          const alertaFalha =
            codigoFalha !== null && codigoFalha !== "" && !(await jaAberto("can"));
          if (alertaFalha) {
            await supabaseAdmin.from("alertas_campo").insert({
              device_id: deviceId,
              equipamento_id: equipamentoId,
              fazenda_id: fazendaId,
              severidade: "alto",
              eixo: "can",
              codigo_falha_can: codigoFalha,
              titulo: `Código de falha ${codigoFalha} na ECU de ${equipamentoId || deviceId}`,
              contexto: `Reportado pelo barramento CAN em ${new Date(medidoEm).toLocaleString("pt-BR")}. Este código vem da própria ECU do fabricante — não é uma estimativa da plataforma.`,
              recomendacao: "Encaminhar para diagnóstico na manutenção com o código informado.",
              estado: "novo",
              origem: origemPacote,
              degradado: false,
            });
          }

          try {
            await supabaseAdmin.from("auditoria").insert({
              ator: `dispositivo:${deviceId}`,
              perfil: "sistema",
              tipo: "ingestao",
              entidade: "eventos_telemetria",
              entidade_id: deviceId,
              resumo: `Telemetria real recebida de ${deviceId}: score ${avaliacao.score} (${avaliacao.faixa})`,
              // `as never`: convenção do projeto para colunas jsonb — o tipo `Json`
              // gerado não aceita interface tipada aninhada (falta index signature).
              insumos: {
                lat,
                lon,
                velocidadeKmh,
                satelites,
                hdop,
                mecanicas: mecanicas ?? null,
                codigoFalha: codigoFalha ?? null,
              } as never,
              saidas: {
                score: avaliacao.score,
                faixa: avaliacao.faixa,
                scoreAmbiental: avaliacao.scoreAmbiental ?? avaliacao.score,
                scoreMecanico: avaliacao.scoreMecanico ?? null,
                scoreDispositivo,
              },
              origem: origemPacote,
              dados_sinteticos: origemPacote === "simulado",
              chave: `ing:${deviceId}:${medidoEm}`,
            });
          } catch {
            /* reenvio com o mesmo timestamp: chave de idempotência já existe, ignora */
          }

          return json(200, {
            ok: true,
            deviceId,
            equipamentoId,
            score: avaliacao.score,
            faixa: avaliacao.faixa,
            scoreAmbiental: avaliacao.scoreAmbiental ?? avaliacao.score,
            scoreMecanico: avaliacao.scoreMecanico ?? null,
            driverDominante: avaliacao.drivers[0]?.rotulo ?? null,
            recomendacao: avaliacao.recomendacao.acao,
            narrativaCondutor: avaliacao.recomendacao.narrativaCondutor,
            alertaAberto: alertaRisco || alertaFalha,
            perfil: sam?.extras.perfil ?? null,
            origem: origemPacote,
            avisos: sam?.avisos ?? [],
            degradado,
            motivoDegradacao: motivo ?? null,
          });
        } catch (e) {
          console.error("[ingestao-telemetria]", e);
          return json(500, {
            ok: false,
            erro: e instanceof Error ? e.message : "Erro interno ao processar telemetria.",
          });
        }
      },
    },
  },
});
