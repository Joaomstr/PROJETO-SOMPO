/**
 * Tradutor do schema `sam-telemetry-1.0`, da SAM-001.3 REV11.
 *
 * POR QUE UM TERCEIRO TRADUTOR
 * A REV11 não renomeou um campo ou outro: mudou a forma. `location.fix` virou
 * `location.fix_valid`; a velocidade do GPS deixou de ser em nós e passou a
 * km/h; `pressure.gpio34_v` virou `pressure.adc_voltage_v`; o RSSI saiu de
 * `health` e foi para `network`; `health` deixou de ser um resumo e virou um
 * booleano por conector. E chegaram `schema_version`, `boot_id`, `operator_id`
 * e o giroscópio, que não existiam.
 *
 * O PERIGO CONCRETO, DE NOVO
 * `ehPacoteRev10()` casa com o pacote REV11 — ele tem `device_id` e os blocos
 * `motor`/`environment`/`motion`. Se entrasse por lá, a maior parte dos campos
 * seria lida, e a POSIÇÃO não: `fix` não existe mais, então `temFix` daria
 * falso e a máquina sumiria do gêmeo digital com o pacote sendo aceito. Um erro
 * que não aparece em lugar nenhum, exceto na cena vazia.
 *
 * Por isso a detecção aqui é por `schema_version`, que é explícito, e o
 * endpoint testa este tradutor ANTES dos outros dois.
 */

import { pressaoEmBar, type CalibracaoPressao } from "./rev-j";

/** Versões do contrato que este tradutor entende. */
export const SCHEMAS_SUPORTADOS = ["sam-telemetry-1.0"] as const;

export interface PacoteRev11 {
  schema_version?: string;
  device_id?: string;
  operator_id?: string;
  equipment_type?: string;
  profile?: string;
  firmware_version?: string;
  boot_id?: string;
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
    gyro_x_deg_s?: number | null;
    gyro_y_deg_s?: number | null;
    gyro_z_deg_s?: number | null;
    vibration_rms_g?: number | null;
    impact_peak_g?: number | null;
    impact_detected?: boolean;
  };
  pressure?: {
    sensor?: string;
    valid?: boolean;
    adc_voltage_v?: number | null;
    sensor_voltage_v?: number | null;
    bar?: number | null;
    limit_alarm_enabled?: boolean;
  };
  location?: {
    sensor?: string;
    enabled?: boolean;
    receiver_online?: boolean;
    fix_valid?: boolean;
    coordinate_reference?: string;
    backend_geofence_required?: boolean;
    latitude?: number | null;
    longitude?: number | null;
    altitude_m?: number | null;
    speed_kmh?: number | null;
    course_deg?: number | null;
    satellites?: number | null;
    hdop?: number | null;
    fix_age_ms?: number | null;
  };
  can?: {
    online?: boolean;
    driver_ready?: boolean;
    engine_rpm?: number | null;
    vehicle_speed_kmh?: number | null;
    engine_hours?: number | null;
    pto_governor_state?: number | null;
  };
  alert?: { active?: boolean; level?: string; code?: string };
  network?: { wifi_connected?: boolean; wifi_rssi?: number | null };
}

export interface NormalizadoRev11 {
  contrato: Record<string, string>;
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
  /** Chave de idempotência declarada pelo firmware. */
  identidade: { bootId: string | null; sequencia: number | null };
  simulado: boolean;
  avisos: string[];
}

/** Detecção explícita: o pacote se identifica pelo `schema_version`. */
export function ehPacoteRev11(corpo: unknown): corpo is PacoteRev11 {
  if (!corpo || typeof corpo !== "object") return false;
  const c = corpo as Record<string, unknown>;
  const v = c["schema_version"];
  return typeof v === "string" && (SCHEMAS_SUPORTADOS as readonly string[]).includes(v);
}

const finito = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;
const booleano = (v: unknown): boolean | null => (typeof v === "boolean" ? v : null);

/** Inteiro não negativo, como os contadores de diagnóstico e a sequência. */
const contador = (v: unknown): number | null => {
  const n = finito(v);
  return n !== null && Number.isInteger(n) && n >= 0 ? n : null;
};

export function normalizarRev11(pacote: PacoteRev11, cal: CalibracaoPressao): NormalizadoRev11 {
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

  por("incl", finito(pacote.motion?.tilt_deg));
  por("vibg", finito(pacote.motion?.vibration_rms_g));
  por("impacto", finito(pacote.motion?.impact_peak_g));

  por("rpm", finito(pacote.can?.engine_rpm));
  por("hmotor", finito(pacote.can?.engine_hours));
  por("rssi", finito(pacote.network?.wifi_rssi));
  por("timestamp", contador(pacote.timestamp_unix));
  if (typeof pacote.firmware_version === "string") contrato["fw"] = pacote.firmware_version;
  if (typeof pacote.alert?.level === "string") contrato["classe"] = pacote.alert.level;

  /* ---------------- posição ---------------- */
  // A REV11 declara o fix em `fix_valid`, não em `fix`. Ler a chave errada aqui
  // não daria erro: daria uma máquina que não aparece no terreno.
  const lat = finito(pacote.location?.latitude);
  const lon = finito(pacote.location?.longitude);
  // (0,0) é um ponto real no Atlântico, e nunca é "sem leitura".
  const temFix =
    pacote.location?.fix_valid === true &&
    lat !== null &&
    lon !== null &&
    !(lat === 0 && lon === 0);

  const velocidadeGpsKmh = finito(pacote.location?.speed_kmh);
  const velocidadeCanKmh = finito(pacote.can?.vehicle_speed_kmh);
  // As duas vêm em km/h na REV11. A da ECU ganha: ela mede a roda, a do GPS é
  // derivada de posição e some junto com o fix.
  por("vel", velocidadeCanKmh ?? (temFix ? velocidadeGpsKmh : null));

  if (temFix) {
    por("lat", lat);
    por("lon", lon);
    contrato["fix"] = "1";
    por("sat", contador(pacote.location?.satellites));
    por("hdop", finito(pacote.location?.hdop));
    por("altitude", finito(pacote.location?.altitude_m));
    por("bearing", finito(pacote.location?.course_deg));
  } else if (pacote.location?.enabled) {
    // Receptor ligado sem fix é estado normal e não é erro: o pacote entra, e a
    // avaliação usa a sede da fazenda, dizendo por quê.
    const motivo =
      pacote.location?.receiver_online === false
        ? "receptor GNSS sem comunicação na UART"
        : "receptor GNSS ligado, ainda sem fix";
    avisos.push(
      `${motivo}: a máquina não entra no terreno do gêmeo e a posição cai na sede da fazenda`,
    );
  } else {
    avisos.push("rastreador sem GPS habilitado: posição aproximada pela sede da fazenda");
  }

  /* ---------------- pressão ---------------- */
  // Quem converte tensão em bar é a curva cadastrada no dispositivo, não o
  // firmware. O `bar` de bordo fica no pacote bruto, para conferência.
  const pressaoEntradaV = finito(pacote.pressure?.sensor_voltage_v);
  const bar = pressaoEmBar(pressaoEntradaV, cal);
  if (bar !== null && pressaoOk !== false) {
    por("pressao", bar);
  } else if (pressaoEntradaV !== null && pressaoOk === false) {
    // Tensão numérica com `valid:false` é leitura fora da faixa elétrica do
    // sensor, não ausência de leitura. O pacote é válido; a pressão é que não é.
    avisos.push("sensor de pressão fora da faixa elétrica do SEN0257 — pressão fora do score");
  } else if (pressaoEntradaV !== null) {
    avisos.push(
      "pressão recebida em tensão, sem calibração do sensor cadastrada no dispositivo — não entra no score",
    );
  }

  /* ---------------- saúde declarada ---------------- */
  if (motorOk === false) avisos.push("sensor de temperatura do motor sem leitura (J1)");
  if (ambienteOk === false) avisos.push("DHT22 sem leitura (J3)");
  if (movimentoOk === false)
    avisos.push("MPU6050 sem leitura: inclinação e vibração indisponíveis (J2)");
  if (pacote.can && pacote.can.online === false) {
    avisos.push("barramento CAN offline: RPM, velocidade e horímetro indisponíveis");
  }

  /* ---------------- campo x bancada ---------------- */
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
      uptimeMs: contador(pacote.uptime_ms),
      perfil,
      alertaDispositivo: booleano(pacote.alert?.active),
      ds18b20Ok: motorOk,
      dht22Ok: ambienteOk,
      mpu6050Ok: movimentoOk,
      // A REV11 manda giroscópio, não os eixos do acelerômetro. Derivar um do
      // outro não dá: são grandezas diferentes. Os valores seguem no bruto.
      accelXg: null,
      accelYg: null,
      accelZg: null,
      // Ela lê em volts pela calibração de fábrica do ESP32, e não entrega a
      // contagem crua do ADC.
      pressaoAdc: null,
      pressaoGpioV: finito(pacote.pressure?.adc_voltage_v),
      pressaoEntradaV,
      pressaoUnidade: typeof pacote.pressure?.sensor === "string" ? pacote.pressure.sensor : null,
    },
    identidade: {
      bootId:
        typeof pacote.boot_id === "string" && pacote.boot_id.trim() ? pacote.boot_id.trim() : null,
      sequencia: contador(pacote.sequence),
    },
    simulado,
    avisos,
  };
}
