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
import { ehPacoteRev11, normalizarRev11, type PacoteRev11 } from "@/dominio/rev11";
import { avisarWebhookAlerta } from "@/dominio/alertas-webhook.server";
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
            "sam-telemetry-1.0": {
              descricao:
                "Schema declarado da SAM-001.3 REV11, reconhecido pelo campo schema_version. " +
                "Testado ANTES dos demais: o detector da REV10 casa com este pacote e leria " +
                "tudo menos a posição, porque aqui o fix se chama location.fix_valid.",
              uso: "POST application/json com Authorization: Bearer <token do dispositivo>",
              cabecalhos: {
                "X-Device-ID": "conferido contra device_id do corpo; divergência devolve 403",
                "X-SAM-Profile": "conferido contra profile do corpo; divergência devolve 403",
              },
              idempotencia:
                "(device_id, boot_id, sequence). Pacote repetido devolve 200 com duplicate:true. " +
                "Nunca 409: o firmware só tira da fila com 2xx.",
              respostas: {
                "202": "pacote novo, já gravado no banco",
                "200": "pacote repetido, nada foi gravado de novo",
                "401": "sem token",
                "403": "token errado, ou cabeçalho divergindo do corpo",
                "404": "dispositivo não provisionado",
                "415": "Content-Type não suportado",
                "503": "não foi possível gravar; reenvie",
              },
            },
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
          /** Payload no schema sam-telemetry-1.0, da SAM-001.3 REV11. */
          let pacoteRev11: PacoteRev11 | null = null;
          /** Payload nativo da SAM-001.3 REV10, quando o corpo vier nesse formato. */
          let pacoteRev10: PacoteRev10 | null = null;
          /** Payload nativo da SAM-001 REV J, quando o corpo vier nesse formato. */
          let pacoteRevJ: PacoteRevJ | null = null;
          const ct = request.headers.get("content-type") || "";
          // 415 só quando HÁ corpo num tipo que não sabemos ler. O contrato plano
          // por querystring manda POST sem corpo e sem Content-Type, e continua
          // válido: recusá-lo aqui quebraria o simulador e os testes com curl.
          const tamanhoCorpo = Number(request.headers.get("content-length") ?? "0");
          const tipoConhecido =
            ct.includes("application/json") ||
            ct.includes("x-www-form-urlencoded") ||
            ct.includes("multipart/form-data");
          if (tamanhoCorpo > 0 && ct && !tipoConhecido) {
            return json(415, {
              ok: false,
              erro: "Content-Type não suportado.",
              aceitos: [
                "application/json",
                "application/x-www-form-urlencoded",
                "multipart/form-data",
              ],
            });
          }
          if (ct.includes("application/json")) {
            try {
              const bruto: unknown = await request.json();
              // A ORDEM IMPORTA. `ehPacoteRevJ` aceita qualquer corpo com um objeto
              // `pressure`, e o pacote REV10 tem um. Testado depois, o REV10 cairia
              // na tradução da REV J, não acharia nenhum campo e seria gravado
              // vazio — aceito e inútil. O detector mais específico vem primeiro.
              // REV11 primeiro: ela se declara por `schema_version`, e o detector
              // da REV10 casaria com ela — os blocos motor/environment/motion
              // existem nos dois. O que NÃO sobrevive a essa confusão é a
              // posição: a REV11 diz `fix_valid` onde a REV10 dizia `fix`, então
              // o pacote seria aceito e a máquina sumiria do gêmeo, sem erro.
              if (ehPacoteRev11(bruto)) {
                pacoteRev11 = bruto;
              } else if (ehPacoteRev10(bruto)) {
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
            pega("id") ??
            pacoteRev11?.device_id?.trim() ??
            pacoteRev10?.device_id?.trim() ??
            pacoteRevJ?.device?.trim();
          const tokenHeader = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
          const token = pega("token") ?? tokenHeader;
          // Credencial ausente e identidade ausente são coisas diferentes, e os
          // códigos também: 401 diz "autentique-se", 400 diz "o pacote está
          // incompleto". Juntar os dois num 400 fazia o firmware tratar falta de
          // token como erro de formato, que é o diagnóstico errado.
          if (!token) {
            return json(401, {
              ok: false,
              erro: "Autenticação ausente: informe o token do dispositivo em Authorization: Bearer.",
            });
          }
          if (!deviceId) {
            return json(400, {
              ok: false,
              erro: "Parâmetro obrigatório ausente: id (deviceId).",
              dica:
                pacoteRev11 || pacoteRev10 || pacoteRevJ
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
          // 404 para dispositivo não provisionado e 403 para token errado, como
          // pede o contrato da equipe da placa. Os dois já se distinguiam pela
          // mensagem, então separar os códigos não revela nada novo e dá ao
          // firmware um diagnóstico melhor: 404 é "provisione", 403 é "regrave".
          if (!disp || !disp.ativo)
            return json(404, { ok: false, erro: "Dispositivo desconhecido ou inativo." });
          if ((await hashToken(token)) !== disp.token_hash) {
            return json(403, { ok: false, erro: "Token inválido para este dispositivo." });
          }

          // COERÊNCIA ENTRE CABEÇALHO E CORPO. A REV11 manda a identidade duas
          // vezes: nos cabeçalhos X-Device-ID / X-SAM-Profile e dentro do JSON.
          // Divergência aqui não é detalhe — é pacote de uma placa chegando com o
          // cabeçalho de outra, ou firmware gravado pela metade. Só comparamos o
          // que veio: cliente que não manda o cabeçalho não é penalizado.
          const cabecalhoDevice = request.headers.get("x-device-id")?.trim();
          const corpoDevice = pacoteRev11?.device_id?.trim() ?? pacoteRev10?.device_id?.trim();
          if (cabecalhoDevice && corpoDevice && cabecalhoDevice !== corpoDevice) {
            return json(403, {
              ok: false,
              erro: "X-Device-ID não confere com o device_id do corpo.",
              cabecalho: cabecalhoDevice,
              corpo: corpoDevice,
            });
          }
          const cabecalhoPerfil = request.headers.get("x-sam-profile")?.trim();
          const corpoPerfil = pacoteRev11?.profile?.trim() ?? pacoteRev10?.profile?.trim();
          if (cabecalhoPerfil && corpoPerfil && cabecalhoPerfil !== corpoPerfil) {
            return json(403, {
              ok: false,
              erro: "X-SAM-Profile não confere com o profile do corpo.",
              cabecalho: cabecalhoPerfil,
              corpo: corpoPerfil,
            });
          }

          const fazendaId = disp.fazenda_id || "";
          const equipamentoId = disp.equipamento_id || "";

          /* ---------------- bloqueio remoto ---------------- */
          // O comando de desligar/ligar viaja na RESPOSTA deste pacote
          // (`comandos`), e a placa confirma no pacote seguinte com
          // `cmd_ack=<id>` ou `bloqueio=1|0` — ver bloqueio.ts. Nunca derruba
          // a ingestão: falha aqui vira resposta sem comandos.
          const { atenderRastreador } = await import("@/dominio/bloqueio.server");
          const { comandos } = equipamentoId
            ? await atenderRastreador({
                admin: supabaseAdmin,
                deviceId,
                equipamentoId,
                ack: pega("cmd_ack"),
                estadoPlaca: pega("bloqueio"),
              })
            : { comandos: [] };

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
          const rev11 = pacoteRev11 ? normalizarRev11(pacoteRev11, calibracao) : null;
          const sam = rev11
            ? rev11
            : pacoteRev10
              ? normalizarRev10(pacoteRev10, calibracao)
              : pacoteRevJ
                ? normalizarRevJ(pacoteRevJ, calibracao)
                : null;
          if (sam) Object.assign(corpo, sam.contrato);

          /* ---------------- idempotência ---------------- */
          // O firmware só tira o pacote da fila com um 2xx, então reenvia o mesmo
          // conteúdo depois de qualquer queda. A chave é (device_id, boot_id,
          // sequence): `sequence` sozinho recomeça em 1 a cada boot.
          const bootId = rev11?.identidade.bootId ?? null;
          const sequencia = rev11?.identidade.sequencia ?? null;
          const temChaveIdem = bootId !== null && sequencia !== null;
          /** Resposta de duplicata: 200 e nunca 409 — 409 faria o firmware reenviar para sempre. */
          const respostaDuplicata = () =>
            json(200, {
              ok: true,
              duplicate: true,
              comandos,
              device_id: deviceId,
              boot_id: bootId,
              received_sequence: sequencia,
            });

          // Caminho rápido: evita gastar clima, geofence e score num pacote que já
          // entrou. NÃO é a garantia — duas requisições simultâneas passam as duas
          // por aqui. Quem decide é o índice único, no insert.
          let dedupeIndisponivel = false;
          if (temChaveIdem) {
            const { data: jaExiste, error: erroBusca } = await supabaseAdmin
              .from("eventos_telemetria")
              .select("id")
              .eq("device_id", deviceId)
              .eq("boot_id", bootId)
              .eq("sequencia", sequencia)
              .limit(1)
              .maybeSingle();
            if (erroBusca) {
              // Migração ainda não aplicada: seguir ingerindo sem deduplicar é
              // melhor que recusar telemetria de campo. O aviso vai na resposta.
              dedupeIndisponivel = true;
            } else if (jaExiste) {
              return respostaDuplicata();
            }
          }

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
          // Só corpo d'água e área alagável são água. Perímetro, APP e Reserva Legal
          // do CAR também são geofences, mas alimentam os alertas de posição abaixo —
          // contá-los aqui poria "água a 0 m" em toda máquina dentro do imóvel.
          const relevantes = (geos ?? []).filter(
            (g) => g.tipo === "corpo_agua" || g.tipo === "area_alagavel",
          );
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

          // Sem geofence de água NÃO é degradação: a distância de água saiu do produto,
          // e marcar toda avaliação como degradada por isso só escondia as causas reais
          // (clima em fallback, GPS sem fix, sensor caído).
          const degradado =
            ambienteDegradado || !fixValido || posicaoFallback || (sam?.avisos.length ?? 0) > 0;

          // Os avisos da tradução (sensor caído, pressão sem calibração, perfil de
          // bancada) vêm primeiro: são a informação mais acionável para quem está
          // com a placa na mão, mais do que "faltou geofence".
          const motivoBase = !temFixReal
            ? "sem fix GNSS: posição aproximada pela sede da fazenda cadastrada"
            : !fixValido
              ? "fix GNSS inválido no pacote recebido"
              : posicaoFallback
                ? "posição em fallback reportada pelo firmware"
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
            ...(pacoteRev11 ? { rev11: pacoteRev11 } : {}),
            ...(pacoteRev10 ? { rev10: pacoteRev10 } : {}),
            ...(pacoteRevJ ? { revJ: pacoteRevJ } : {}),
          } as Record<string, unknown>;
          delete brutoSeguro["token"];

          const linhaTelemetria = {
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
          };

          // A GARANTIA DA IDEMPOTÊNCIA É AQUI, no índice único, não na consulta
          // acima: duas requisições simultâneas passam as duas pelo SELECT e só
          // uma sobrevive ao INSERT.
          const chaveIdem =
            temChaveIdem && !dedupeIndisponivel ? { boot_id: bootId, sequencia } : {};
          let erroInsert = (
            await supabaseAdmin
              .from("eventos_telemetria")
              .insert({ ...linhaTelemetria, ...chaveIdem })
          ).error;

          // 23505 = violação de unicidade. O pacote já estava gravado: isto é
          // duplicata, não falha.
          if (erroInsert?.code === "23505") return respostaDuplicata();

          if (erroInsert && Object.keys(chaveIdem).length > 0) {
            // Migração de idempotência ainda não aplicada no projeto. Recusar a
            // telemetria por causa disso seria pior que aceitá-la sem deduplicar,
            // então regravamos sem a chave e dizemos isso na resposta.
            const semChave = await supabaseAdmin.from("eventos_telemetria").insert(linhaTelemetria);
            erroInsert = semChave.error;
            if (!erroInsert) dedupeIndisponivel = true;
          }

          if (erroInsert) {
            // 2xx só depois de gravado. Confirmar antes faria o firmware
            // descartar da fila um pacote que o banco nunca recebeu.
            return json(503, {
              ok: false,
              erro: "Telemetria não pôde ser gravada. Reenvie.",
              device_id: deviceId,
              boot_id: bootId,
              received_sequence: sequencia,
            });
          }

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

          // Nome da máquina para o título do alerta. Antes ia o UUID do equipamento, e quem
          // abria o alerta não sabia de qual trator ele era. Só consulta quando um alerta
          // vai de fato ser aberto: pagar uma ida ao banco por pacote seria desperdício.
          const nomeDoEquipamento = async (): Promise<string> => {
            if (!equipamentoId) return deviceId;
            const { data } = await supabaseAdmin
              .from("equipamentos")
              .select("nome")
              .eq("id", equipamentoId)
              .maybeSingle();
            return data?.nome || equipamentoId;
          };

          const alertaRisco =
            (avaliacao.faixa === "alto" || avaliacao.faixa === "critico") &&
            !(await jaAberto(eixoDominante));
          if (alertaRisco) {
            const principal = avaliacao.drivers[0]!;
            const { data: alertaCriado } = await supabaseAdmin
              .from("alertas_campo")
              .insert({
                device_id: deviceId,
                equipamento_id: equipamentoId,
                fazenda_id: fazendaId,
                severidade: avaliacao.faixa === "critico" ? "critico" : "alto",
                eixo: eixoDominante,
                titulo: `${await nomeDoEquipamento()} em risco ${avaliacao.faixa} · ${principal.rotulo}`,
                contexto:
                  `Score ${avaliacao.score} (ambiental ${avaliacao.scoreAmbiental ?? avaliacao.score}` +
                  `${avaliacao.scoreMecanico !== undefined ? ` · mecânico ${avaliacao.scoreMecanico}` : ""}) · ` +
                  `${principal.rotulo} ${principal.valor} ${principal.unidade} · solo ${features.umidadeSoloPct}%`,
                recomendacao: avaliacao.recomendacao.acao,
                estado: "novo",
                origem: origemPacote,
                degradado,
              })
              .select()
              .single();
            await avisarWebhookAlerta(alertaCriado);
          }

          // Código de falha da ECU: afirmação do fabricante, alerta próprio.
          const alertaFalha =
            codigoFalha !== null && codigoFalha !== "" && !(await jaAberto("can"));
          if (alertaFalha) {
            const { data: alertaCriado } = await supabaseAdmin
              .from("alertas_campo")
              .insert({
                device_id: deviceId,
                equipamento_id: equipamentoId,
                fazenda_id: fazendaId,
                severidade: "alto",
                eixo: "can",
                codigo_falha_can: codigoFalha,
                titulo: `Código de falha ${codigoFalha} na ECU de ${await nomeDoEquipamento()}`,
                contexto: `Reportado pelo barramento CAN em ${new Date(medidoEm).toLocaleString("pt-BR")}. Este código vem da própria ECU do fabricante — não é uma estimativa da plataforma.`,
                recomendacao: "Encaminhar para diagnóstico na manutenção com o código informado.",
                estado: "novo",
                origem: origemPacote,
                degradado: false,
              })
              .select()
              .single();
            await avisarWebhookAlerta(alertaCriado);
          }

          /* ---------------- alertas de POSIÇÃO (áreas do CAR) ---------------- */
          // Só com posição medida de verdade: posição em fallback é a sede da
          // fazenda, que está dentro do perímetro por definição e não diz nada.
          // As áreas vêm das geofences de fonte "car" (salvarAreasDoCar): sem
          // CAR mapeado, nenhum destes alertas existe — silêncio aqui é ausência
          // de dado, e o cadastro diz como mapear.
          if (temFixReal && fixValido && !posicaoFallback) {
            const ponto: [number, number] = [lat, lon];
            const perimetros = (geos ?? []).filter((g) => g.tipo === "perimetro");
            const protegidas = (geos ?? []).filter(
              (g) => g.tipo === "reserva_legal" || g.tipo === "app",
            );
            const distanciasPerimetro = perimetros.map((g) =>
              distanciaPoligono(ponto, g.pontos as unknown as Array<[number, number]>),
            );
            const foraDoImovel =
              distanciasPerimetro.length > 0 && distanciasPerimetro.every((d) => d > 0);
            const areaProtegida = foraDoImovel
              ? null
              : (protegidas.find(
                  (g) =>
                    distanciaPoligono(ponto, g.pontos as unknown as Array<[number, number]>) === 0,
                ) ?? null);
            const quando = new Date(medidoEm).toLocaleString("pt-BR", {
              timeZone: "America/Sao_Paulo",
              hour: "2-digit",
              minute: "2-digit",
              day: "2-digit",
              month: "2-digit",
            });

            // Fora do perímetro: a hipótese que importa é furto, e a resposta útil
            // é uma pergunta ao gestor — "é você?" — antes de qualquer conclusão.
            if (foraDoImovel && !(await jaAberto("perimetro"))) {
              const foraM = Math.round(Math.min(...distanciasPerimetro));
              const nomeMaq = await nomeDoEquipamento();
              const { data: alertaCriado } = await supabaseAdmin
                .from("alertas_campo")
                .insert({
                  device_id: deviceId,
                  equipamento_id: equipamentoId,
                  fazenda_id: fazendaId,
                  severidade: "critico",
                  eixo: "perimetro",
                  titulo: `Possível furto · ${nomeMaq} saiu do perímetro da fazenda`,
                  contexto:
                    `Posição ${lat.toFixed(5)}, ${lon.toFixed(5)} às ${quando}, a ${foraM} m fora do limite ` +
                    "do imóvel declarado no CAR. Não há operação prevista fora do perímetro.",
                  recomendacao:
                    "É você ou sua equipe que está movendo esta máquina? Confirme com o condutor. " +
                    "Se a saída não foi autorizada, trate como furto: acione a polícia e a seguradora e registre o ocorrido no alerta.",
                  estado: "novo",
                  origem: origemPacote,
                  degradado: false,
                })
                .select()
                .single();
              await avisarWebhookAlerta(alertaCriado);
            }

            // Dentro de Reserva Legal ou APP: para a seguradora pesa menos que o
            // furto; para o produtor é infração ambiental — e também pode ser
            // alguém que não devia estar ali. Mesma pergunta, severidade menor.
            if (areaProtegida && !(await jaAberto("area_protegida"))) {
              const tipoArea = areaProtegida.tipo === "app" ? "APP" : "Reserva Legal";
              const nomeMaq = await nomeDoEquipamento();
              const { data: alertaCriado } = await supabaseAdmin
                .from("alertas_campo")
                .insert({
                  device_id: deviceId,
                  equipamento_id: equipamentoId,
                  fazenda_id: fazendaId,
                  severidade: "alto",
                  eixo: "area_protegida",
                  titulo: `${nomeMaq} entrou em ${tipoArea} da fazenda`,
                  contexto:
                    `Posição ${lat.toFixed(5)}, ${lon.toFixed(5)} às ${quando}, dentro de ${tipoArea} declarada no CAR do imóvel. ` +
                    "Operar máquina em área protegida é infração ambiental sujeita a multa e embargo, e pode afetar a cobertura.",
                  recomendacao:
                    "Esta máquina devia estar aí? Confirme com o condutor se a entrada foi intencional e autorizada. " +
                    "Se não foi, retire a máquina da área e registre o motivo; se ninguém da equipe está com ela, trate como possível furto.",
                  estado: "novo",
                  origem: origemPacote,
                  degradado: false,
                })
                .select()
                .single();
              await avisarWebhookAlerta(alertaCriado);
            }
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

          // 202 para pacote novo; 200 e `duplicate:true` para reenvio. Nunca 409:
          // o firmware só tira da fila com 2xx, e um 409 o faria reenviar sem fim.
          return json(202, {
            ok: true,
            duplicate: false,
            device_id: deviceId,
            boot_id: bootId,
            received_sequence: sequencia,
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
            avisos: [
              ...(sam?.avisos ?? []),
              ...(dedupeIndisponivel
                ? ["deduplicação indisponível: migração de boot_id/sequencia ainda não aplicada"]
                : []),
            ],
            degradado,
            motivoDegradacao: motivo ?? null,
            // Comando de bloqueio em curso para esta placa executar e confirmar
            // no próximo pacote (`cmd_ack=<id>`). Vazio quando não há.
            comandos,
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
