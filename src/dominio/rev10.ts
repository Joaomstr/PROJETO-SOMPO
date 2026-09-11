/**
 * Tradutor do payload nativo da SAM-001.3 REV10 para o contrato do endpoint.
 *
 * POR QUE EXISTE UM SEGUNDO TRADUTOR
 * A REV10 não é uma revisão do firmware REV J: é outro firmware, modular, com
 * leitura J1939 real, fila com backoff e uma máquina de estados de alerta. O
 * pacote dela não se parece com o da REV J em campo nenhum — `motor.temperature_c`
 * onde a REV J dizia `temperature.ds18b20_c`, `pressure.bar` onde dizia
 * `pressure.adc`. Traduzir os dois no mesmo arquivo faria um emaranhado de
 * `??` onde hoje há duas leituras claras.
 *
 * O PERIGO QUE ESTE ARQUIVO EVITA
 * `ehPacoteRevJ()` aceita qualquer corpo que tenha um objeto `pressure` — e o
 * pacote REV10 tem. Sem este tradutor, um pacote da placa nova entraria pelo
 * caminho da REV J, não encontraria NENHUM dos campos esperados e seria gravado
 * vazio, marcado como degradado. Aceito, silencioso e inútil. Por isso o
 * endpoint testa REV10 ANTES de REV J: o detector mais específico vem primeiro.
 *
 * O QUE A REV10 MANDA (POST application/json, a cada 1 s, com fila em caso de falha):
 * {
 *   "device_id":"SAM-001.3-01", "firmware_version":"2.0.0-rev10", "profile":"bancada",
 *   "sequence":12, "uptime_ms":15000, "timestamp_unix":1788000000,
 *   "motor":{"sensor":"MY18E20_1WIRE","valid":true,"temperature_c":23.4},
 *   "environment":{"sensor":"DHT22_AM2302","valid":true,"temperature_c":22.9,"humidity_pct":54.0},
 *   "motion":{"valid":true,"roll_deg":2.1,"pitch_deg":-1.3,"tilt_deg":2.1,
 *             "vibration_rms_g":0.012,"impact_peak_g":0.08,"impact_detected":false},
 *   "pressure":{"valid":true,"sensor_voltage_v":0.5,"bar":0.0},
 *   "can":{"online":true,"engine_rpm":1800,"vehicle_speed_kmh":12.5,"engine_hours":1234},
 *   "alert":{"active":false,"level":"normal","code":"NONE"},
 *   "health":{"wifi_rssi":-52,...}
 * }
 *
 * Sensor com falha manda `valid:false` e o valor vem `null` — o firmware nunca
 * substitui leitura ausente por zero, e este tradutor mantém a distinção.
 */

import { pressaoEmBar, type CalibracaoPressao } from "./rev-j";

export interface PacoteRev10 {
  device_id?: string;
  operator_id?: string;
  equipment_type?: string;
  firmware_version?: string;
  profile?: string;
  sequence?: number;
  uptime_ms?: number;
  timestamp_unix?: number | null;
  motor?: { sensor?: string; valid?: boolean; temperature_c?: number | null };
  environment?: {
    sensor?: string;
    valid?: boolean;
    temperature_c?: number | null;
    humidity_pct?: number | null;
  };
  motion?: {
    sensor?: string;
    valid?: boolean;
    roll_deg?: number | null;
    pitch_deg?: number | null;
    tilt_deg?: number | null;
    vibration_rms_g?: number | null;
    impact_peak_g?: number | null;
    impact_detected?: boolean;
  };
  pressure?: {
    sensor?: string;
    valid?: boolean;
    gpio34_v?: number | null;
    divider_ratio?: number | null;
    sensor_voltage_v?: number | null;
    bar?: number | null;
    limit_alarm_enabled?: boolean;
  };
  can?: {
    protocol?: string;
    online?: boolean;
    driver_ready?: boolean;
    engine_rpm?: number | null;
    vehicle_speed_kmh?: number | null;
    engine_hours?: number | null;
    pto_governor_state?: number | null;
  };
  location?: {
    enabled?: boolean;
    fix?: boolean;
    reason?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    altitude_m?: number | null;
    speed_knots?: number | null;
    course_deg?: number | null;
    hdop?: number | null;
    satellites?: number;
    fix_quality?: number;
  };
  alert?: { active?: boolean; level?: string; code?: string };
  health?: { wifi_rssi?: number; all_sensors?: boolean };
}

export interface NormalizadoRev10 {
  /** Campos no contrato plano do endpoint (mesmas chaves da querystring). */
  contrato: Record<string, string>;
  /** Colunas que a plataforma já guarda, preenchidas com o que a REV10 manda. */
  extras: {
    uptimeMs: number | null;
    perfil: string | null;
    alertaDispositivo: boolean | null;
    ds18b20Ok: boolean | null;
    dht22Ok: boolean | null;
    mpu6050Ok: boolean | null;
    accelXg: number | null;
    accelYg: number | null;
    accelZg: number | null;
    pressaoAdc: number | null;
    pressaoGpioV: number | null;
    pressaoEntradaV: number | null;
    pressaoUnidade: string | null;
  };
  simulado: boolean;
  avisos: string[];
}

/**
 * Reconhece o formato REV10. Exige a dupla `device_id` + um dos blocos próprios:
 * é mais estrito que o detector da REV J de propósito, porque este roda primeiro
 * e um falso positivo aqui mandaria pacote alheio para a tradução errada.
 */
export function ehPacoteRev10(corpo: unknown): corpo is PacoteRev10 {
  if (!corpo || typeof corpo !== "object") return false;
  const c = corpo as Record<string, unknown>;
  if (typeof c["device_id"] !== "string") return false;
  return (
    typeof c["motor"] === "object" ||
    typeof c["environment"] === "object" ||
    typeof c["motion"] === "object" ||
    typeof c["firmware_version"] === "string"
  );
}

const finito = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;
const booleano = (v: unknown): boolean | null => (typeof v === "boolean" ? v : null);

export function normalizarRev10(pacote: PacoteRev10, cal: CalibracaoPressao): NormalizadoRev10 {
  const contrato: Record<string, string> = {};
  const avisos: string[] = [];
  const por = (chave: string, valor: number | null) => {
    if (valor !== null) contrato[chave] = String(valor);
  };

  const motorOk = booleano(pacote.motor?.valid);
  const ambienteOk = booleano(pacote.environment?.valid);
  const movimentoOk = booleano(pacote.motion?.valid);
  const pressaoOk = booleano(pacote.pressure?.valid);

  if (typeof pacote.device_id === "string" && pacote.device_id.trim())
    contrato["id"] = pacote.device_id.trim();

  por("tmotor", finito(pacote.motor?.temperature_c));
  por("tamb", finito(pacote.environment?.temperature_c));
  por("umid", finito(pacote.environment?.humidity_pct));

  // A REV10 já calcula inclinação pela vertical e vibração em g RMS, na mesma
  // convenção do modelo. O pico de impacto vem separado do RMS, o que a REV J
  // não distinguia — aqui o endpoint recebe os dois.
  por("incl", finito(pacote.motion?.tilt_deg));
  por("vibg", finito(pacote.motion?.vibration_rms_g));
  por("impacto", finito(pacote.motion?.impact_peak_g));

  // CAN J1939. `vel` é km/h direto, que é exatamente a unidade do PGN de
  // velocidade — não passa pela conversão de nós, que é do pacote de GPS.
  por("rpm", finito(pacote.can?.engine_rpm));
  por("vel", finito(pacote.can?.vehicle_speed_kmh));
  por("hmotor", finito(pacote.can?.engine_hours));

  /* ---------------- posição (GPS em J4) ---------------- */
  // ESTE BLOCO DECIDE SE A MÁQUINA APARECE NO GÊMEO DIGITAL. Sem `lat`/`lon` o
  // endpoint cai na sede da fazenda e marca `posicao_fallback`, e `frota.ts`
  // exclui do terreno 3D justamente quem tem esse selo — a máquina some da cena
  // e vai para a lista de "sem posição", com o motivo à mostra.
  const lat = finito(pacote.location?.latitude);
  const lon = finito(pacote.location?.longitude);
  // Exige o fix declarado E o par de coordenadas. (0,0) é um ponto real no
  // Atlântico, então não pode chegar aqui como se fosse ausência de leitura.
  const temFix =
    pacote.location?.fix === true && lat !== null && lon !== null && !(lat === 0 && lon === 0);
  if (temFix) {
    por("lat", lat);
    por("lon", lon);
    contrato["fix"] = "1";
    por("sat", finito(pacote.location?.satellites));
    por("hdop", finito(pacote.location?.hdop));
    por("altitude", finito(pacote.location?.altitude_m));
    por("bearing", finito(pacote.location?.course_deg));
    // Velocidade do GPS em nós. Só é usada se a CAN não tiver mandado `vel` em
    // km/h: a leitura da ECU é mais confiável que a derivada de posição.
    por("speed", finito(pacote.location?.speed_knots));
  } else if (pacote.location?.enabled) {
    const motivo =
      typeof pacote.location?.reason === "string" && pacote.location.reason
        ? pacote.location.reason
        : "sem fix";
    avisos.push(
      `GPS sem posição (${motivo}): a máquina não entra no terreno do gêmeo e a avaliação usa a sede da fazenda`,
    );
  } else {
    avisos.push("rastreador sem GPS habilitado: posição aproximada pela sede da fazenda");
  }

  por("rssi", finito(pacote.health?.wifi_rssi));
  por("timestamp", finito(pacote.timestamp_unix));
  if (typeof pacote.firmware_version === "string") contrato["fw"] = pacote.firmware_version;
  if (typeof pacote.alert?.level === "string") contrato["classe"] = pacote.alert.level;

  /* ---------------- pressão ---------------- */
  // A REV10 manda `bar` já convertido a bordo, mas quem decide aqui é a curva
  // cadastrada no dispositivo: só o servidor sabe qual sensor foi instalado e
  // aferido. O bar do firmware fica de fora do score, como o score que a REV J
  // calculava a bordo — guardado no pacote bruto para conferência, nunca no lugar
  // desta conta. Divergência entre os dois é sinal de divisor ou calibração errada.
  const pressaoEntradaV = finito(pacote.pressure?.sensor_voltage_v);
  const bar = pressaoEmBar(pressaoEntradaV, cal);
  if (bar !== null) {
    por("pressao", bar);
  } else if (pressaoEntradaV !== null) {
    avisos.push(
      "pressão recebida em tensão, sem calibração do sensor cadastrada no dispositivo — não entra no score",
    );
  }

  /* ---------------- saúde declarada pelo firmware ---------------- */
  if (motorOk === false)
    avisos.push("sensor de temperatura do motor sem leitura (falha reportada pelo firmware)");
  if (ambienteOk === false) avisos.push("DHT22 sem leitura (falha reportada pelo firmware)");
  if (movimentoOk === false)
    avisos.push("MPU6050 sem leitura: inclinação e vibração indisponíveis");
  if (pressaoOk === false) avisos.push("sensor de pressão fora da faixa elétrica do SEN0257");
  if (pacote.can && pacote.can.online === false) {
    avisos.push("barramento CAN offline: RPM, velocidade e horímetro indisponíveis");
  }

  /* ---------------- campo x bancada ---------------- */
  // Mesma regra invertida da REV J: só "physical" conta como telemetria de campo,
  // e a ausência de perfil cai como simulado. A REV10 roda exclusivamente em placa
  // real, mas placa real sobre a mesa continua sendo bancada — o que a plataforma
  // precisa saber não é se o hardware existe, é se o alerta deve ir para a fila
  // de campo de alguém.
  const perfil = typeof pacote.profile === "string" ? pacote.profile : null;
  const simulado = perfil !== "physical";
  if (simulado) {
    avisos.push(
      perfil === null
        ? "pacote sem perfil declarado — tratado como bancada por precaução"
        : `pacote do perfil "${perfil}" — não é telemetria de campo`,
    );
  }

  return {
    contrato,
    extras: {
      uptimeMs: finito(pacote.uptime_ms),
      perfil,
      alertaDispositivo: booleano(pacote.alert?.active),
      // A REV10 informa saúde por bloco, não por chip. O mapeamento é o honesto
      // possível: o bloco do motor é o 1-Wire, o de ambiente é o DHT22, o de
      // movimento é o MPU6050.
      ds18b20Ok: motorOk,
      dht22Ok: ambienteOk,
      mpu6050Ok: movimentoOk,
      // A REV10 manda roll e pitch, não os eixos crus do acelerômetro. Deixar
      // null é mais honesto do que derivar um eixo que ela não mediu; roll e pitch
      // seguem no pacote bruto.
      accelXg: null,
      accelYg: null,
      accelZg: null,
      // A contagem crua do ADC a REV10 não manda: ela lê em milivolts, pela
      // calibração de fábrica do ESP32, que é melhor que contagem mais suposição
      // de fundo de escala.
      pressaoAdc: null,
      // A tensão no pino, antes de desfazer o divisor. Guardá-la é o que permite
      // recalcular a pressão sem regravar a placa, caso a razão R11/R12 gravada
      // no firmware esteja errada — e há duas fontes em conflito sobre R11.
      pressaoGpioV: finito(pacote.pressure?.gpio34_v),
      pressaoEntradaV,
      pressaoUnidade: typeof pacote.pressure?.sensor === "string" ? pacote.pressure.sensor : null,
    },
    simulado,
    avisos,
  };
}
