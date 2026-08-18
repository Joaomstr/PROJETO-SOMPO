/**
 * Tradutor do payload nativo da SAM-001 REV J para o contrato do endpoint.
 *
 * POR QUE A ADAPTAÇÃO FICA AQUI, E NÃO NO FIRMWARE
 * O pacote REV J passou por validação (ERC/DRC 0 erros, 7/7 testes de núcleo) e
 * está pronto para fabricação. Mexer nele para acomodar o backend seria trocar
 * risco de software — barato de testar e reverter — por risco de hardware, que
 * só aparece em bancada. Então o servidor aprende a falar o formato do
 * dispositivo, e não o contrário.
 *
 * O QUE O REV J MANDA (POST application/json, a cada 10 s):
 * {
 *   "device":"SAM-001", "uptime_ms":123456, "profile":"physical",
 *   "wifi_rssi_dbm":-62, "alert":false,
 *   "sensors":{"ds18b20_ok":true,"dht22_ok":true,"mpu6050_ok":true},
 *   "temperature":{"ds18b20_c":41.2,"dht22_c":31.0}, "humidity_percent":55.0,
 *   "imu":{"ax_g":..,"ay_g":..,"az_g":..,"tilt_deg":..,"vibration_g":..},
 *   "pressure":{"adc":2048,"gpio34_v":1.65,"sensor_input_v_est":3.30,
 *               "engineering_unit":"REQUIRES_SENSOR_CALIBRATION"}
 * }
 *
 * Sensor com falha simplesmente não aparece no JSON (o firmware só grava o campo
 * quando `*_ok`), então ausência aqui significa "sem leitura" — nunca zero.
 */

export interface PacoteRevJ {
  device?: string;
  uptime_ms?: number;
  profile?: string;
  wifi_rssi_dbm?: number;
  alert?: boolean;
  sensors?: { ds18b20_ok?: boolean; dht22_ok?: boolean; mpu6050_ok?: boolean };
  temperature?: { ds18b20_c?: number; dht22_c?: number };
  humidity_percent?: number;
  imu?: { ax_g?: number; ay_g?: number; az_g?: number; tilt_deg?: number; vibration_g?: number };
  pressure?: {
    adc?: number;
    gpio34_v?: number;
    sensor_input_v_est?: number;
    engineering_unit?: string;
  };
}

/** Calibração do sensor de pressão instalado, por dispositivo. Sem ela, pressão não vira bar. */
export interface CalibracaoPressao {
  vMin: number | null;
  vMax: number | null;
  barMin: number | null;
  barMax: number | null;
}

export interface NormalizadoRevJ {
  /** Campos no contrato plano do endpoint (mesmas chaves da querystring). */
  contrato: Record<string, string>;
  /** Colunas cruas do REV J, guardadas como vieram. */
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
  /** true quando `profile` indica bancada — o pacote não é dado de campo. */
  simulado: boolean;
  /** Motivos de degradação detectados na tradução (sensor caído, pressão sem calibração). */
  avisos: string[];
}

/** Reconhece o formato REV J sem depender de um campo único. */
export function ehPacoteRevJ(corpo: unknown): corpo is PacoteRevJ {
  if (!corpo || typeof corpo !== "object") return false;
  const c = corpo as Record<string, unknown>;
  return (
    typeof c["sensors"] === "object" ||
    typeof c["imu"] === "object" ||
    typeof c["pressure"] === "object" ||
    (typeof c["device"] === "string" && "uptime_ms" in c)
  );
}

const finito = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;
const booleano = (v: unknown): boolean | null => (typeof v === "boolean" ? v : null);

/**
 * Converte a tensão medida em bar usando a reta do sensor calibrado.
 * Sem calibração devolve null — inventar a conversão daria um número plausível
 * e errado, que entraria no score como se fosse medida.
 */
export function pressaoEmBar(tensaoEntradaV: number | null, cal: CalibracaoPressao): number | null {
  if (tensaoEntradaV === null) return null;
  const { vMin, vMax, barMin, barMax } = cal;
  if (vMin === null || vMax === null || barMin === null || barMax === null) return null;
  if (vMax === vMin) return null;
  const fracao = (tensaoEntradaV - vMin) / (vMax - vMin);
  // Fora da faixa elétrica do sensor não há pressão a informar: é fio partido ou
  // curto. Devolver o extremo saturado seria afirmar uma medida que não existe —
  // e justamente no cenário em que alguém tomaria decisão errada com ela.
  //
  // A folga é de 2% apenas para ruído de ADC nas pontas. Precisa ser estreita:
  // num sensor 0,5–4,5 V, uma tolerância de 10% aceitaria 0,25 V e 4,75 V como
  // leitura boa — e esses são exatamente os limiares de falha elétrica que o
  // próprio firmware usa (ALERT_PRESSURE_INPUT_V_MIN/MAX no config.h).
  const FOLGA_RUIDO_ADC = 0.02;
  if (fracao < -FOLGA_RUIDO_ADC || fracao > 1 + FOLGA_RUIDO_ADC) return null;
  const bar = barMin + fracao * (barMax - barMin);
  return Number(bar.toFixed(2));
}

export function normalizarRevJ(pacote: PacoteRevJ, cal: CalibracaoPressao): NormalizadoRevJ {
  const contrato: Record<string, string> = {};
  const avisos: string[] = [];
  const por = (chave: string, valor: number | null) => {
    if (valor !== null) contrato[chave] = String(valor);
  };

  const s = pacote.sensors ?? {};
  const ds18b20Ok = booleano(s.ds18b20_ok);
  const dht22Ok = booleano(s.dht22_ok);
  const mpu6050Ok = booleano(s.mpu6050_ok);

  if (typeof pacote.device === "string" && pacote.device.trim())
    contrato["id"] = pacote.device.trim();

  // Temperatura do motor (DS18B20) e da cabine (DHT22).
  por("tmotor", finito(pacote.temperature?.ds18b20_c));
  por("tamb", finito(pacote.temperature?.dht22_c));
  por("umid", finito(pacote.humidity_percent));

  // IMU: inclinação e vibração já vêm calculadas a bordo, na mesma convenção do
  // modelo (tilt pela vertical, vibração como |‖a‖ − 1 g|).
  por("incl", finito(pacote.imu?.tilt_deg));
  por("vibg", finito(pacote.imu?.vibration_g));

  por("rssi", finito(pacote.wifi_rssi_dbm));

  const pressaoEntradaV = finito(pacote.pressure?.sensor_input_v_est);
  const bar = pressaoEmBar(pressaoEntradaV, cal);
  if (bar !== null) {
    por("pressao", bar);
  } else if (pressaoEntradaV !== null) {
    avisos.push(
      "pressão recebida em tensão, sem calibração do sensor cadastrada no dispositivo — não entra no score",
    );
  }

  if (ds18b20Ok === false) avisos.push("DS18B20 sem leitura (falha reportada pelo firmware)");
  if (dht22Ok === false) avisos.push("DHT22 sem leitura (falha reportada pelo firmware)");
  if (mpu6050Ok === false) avisos.push("MPU6050 sem leitura: inclinação e vibração indisponíveis");

  const perfil = typeof pacote.profile === "string" ? pacote.profile : null;
  // Só "physical" conta como telemetria de campo. A regra é deliberadamente
  // invertida: qualquer outro perfil — wokwi, simulador-3d, um perfil novo que
  // alguém invente amanhã — cai como simulado. Errar para o lado de "isto é
  // simulação" é reversível; deixar dado de bancada passar por real, não.
  const simulado = perfil !== "physical";
  if (simulado) {
    avisos.push(
      perfil === "wokwi"
        ? "pacote gerado pelo perfil de simulação Wokwi — não é telemetria de campo"
        : perfil === null
          ? "pacote sem perfil declarado — tratado como simulado por precaução"
          : `pacote do perfil "${perfil}" — não é telemetria de campo`,
    );
  }

  return {
    contrato,
    extras: {
      uptimeMs: finito(pacote.uptime_ms),
      perfil,
      alertaDispositivo: booleano(pacote.alert),
      ds18b20Ok,
      dht22Ok,
      mpu6050Ok,
      accelXg: finito(pacote.imu?.ax_g),
      accelYg: finito(pacote.imu?.ay_g),
      accelZg: finito(pacote.imu?.az_g),
      pressaoAdc: finito(pacote.pressure?.adc),
      pressaoGpioV: finito(pacote.pressure?.gpio34_v),
      pressaoEntradaV,
      pressaoUnidade:
        typeof pacote.pressure?.engineering_unit === "string"
          ? pacote.pressure.engineering_unit
          : null,
    },
    simulado,
    avisos,
  };
}
