/**
 * Saúde da placa física SAM-001.3, componente por componente.
 *
 * POR QUE ISTO EXISTE
 * O alerta dizia "risco crítico · Pressão do óleo" e ninguém sabia se o
 * problema era o sensor, a placa ou a máquina. A REV11 já manda em todo pacote
 * o que responde isso: o código do alarme que o buzzer está tocando
 * (`alert.code`, `alert.pulse_code`), a máscara de sensores em falha e um
 * booleano de saúde por conector. Este módulo traduz isso numa luz por
 * componente.
 *
 * DUAS FONTES, SEPARADAS DE PROPÓSITO
 * - a PLACA: o que o firmware julga e toca no buzzer, com limiares locais e de
 *   bancada (a REV11 apita pelo motor a 24 °C);
 * - a PLATAFORMA: o risco que o modelo do servidor atribui à leitura daquele
 *   sensor.
 * Elas discordam com frequência, e as duas importam. O alarme de pressão da
 * placa vem desligado no firmware: o J5 pode estar em risco crítico para a
 * plataforma com o buzzer mudo. Juntar as duas numa luz sem dizer de onde veio
 * esconderia exatamente essa diferença.
 *
 * Dado ausente vira "sem leitura", nunca zero: 0 bar é emergência, não silêncio.
 */
import type { Tables } from "../integrations/supabase/types";
import { faixaDe } from "./risco";
import type { Driver, FaixaRisco, Politicas } from "./tipos";

export type IdComponente = "j1" | "j2" | "j3" | "j4" | "j5" | "j7" | "wifi";

export type Luz = "verde" | "amarelo" | "vermelho" | "cinza";

/** O que a própria placa diz do componente. */
export type EstadoNaPlaca = "ok" | "atencao" | "critico" | "falha" | "aguardando" | "sem_dado";

export interface ComponentePlaca {
  id: IdComponente;
  /** Leitura pronta para exibir. "sem leitura" quando não há — nunca um zero inventado. */
  leitura: string;
  luz: Luz;
  piscando: boolean;
  /** É por este componente que o buzzer está tocando agora. */
  apitando: boolean;
  placa: { estado: EstadoNaPlaca; motivo: string | null };
  /** `null` quando o modelo de risco não usa este componente ou não há leitura dele. */
  plataforma: { faixa: FaixaRisco; motivo: string } | null;
}

export interface SaudePlaca {
  /**
   * "pacote": REV11, com alarme e saúde por conector.
   * "colunas": firmware anterior; sabe só o que foi para as colunas do banco.
   */
  fonte: "pacote" | "colunas";
  buzzer: {
    apitando: boolean;
    /** Bipes por ciclo — o código do firmware: 1 J3, 2 J1, 3 J2, 4 J5, 5 J4, 6 vários. */
    bipes: number;
    nivel: "normal" | "atencao" | "critico";
    codigo: string | null;
    explicacao: string;
  };
  componentes: ComponentePlaca[];
}

export type LinhaPlaca = Pick<
  Tables<"eventos_telemetria">,
  | "bruto"
  | "ds18b20_ok"
  | "dht22_ok"
  | "mpu6050_ok"
  | "temperatura_motor_c"
  | "temperatura_ambiente_c"
  | "umidade_ar_pct"
  | "inclinacao_graus"
  | "vibracao_g"
  | "pressao_bar"
  | "pressao_entrada_v"
  | "fix_valido"
  | "satelites"
  | "hdop"
  | "rpm_motor"
  | "velocidade_kmh"
  | "rssi_wifi"
  | "alerta_dispositivo"
>;

export const NOME_COMPONENTE: Record<IdComponente, string> = {
  j1: "J1 · temperatura do motor",
  j2: "J2 · inclinação e impacto",
  j3: "J3 · ar da cabine",
  j4: "J4 · GPS",
  j5: "J5 · pressão",
  j7: "J7 · CAN",
  wifi: "Wi-Fi",
};

/** Tamanho da fila de envio da placa (`API_QUEUE_SIZE` no config.h da REV11). */
const FILA_DA_PLACA = 30;

/**
 * Faixa em que o servidor converte a tensão do SEN0257 em bar: 0,5–4,5 V com a
 * folga de 2% de `pressaoEmBar` (rev-j.ts). O firmware só acusa falha abaixo de
 * 0,25 V, então entre os dois a placa diz "ok" e não existe bar.
 */
const CURVA_SEN0257 = { min: 0.42, max: 4.58 };

const ROTULO_FAIXA: Record<FaixaRisco, string> = {
  baixo: "baixo",
  moderado: "moderado",
  alto: "alto",
  critico: "crítico",
};

/* ------------------------------------------------------------------ */
/* Leitura segura do pacote bruto                                      */
/* ------------------------------------------------------------------ */

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : null;
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const bool = (v: unknown): boolean | null => (typeof v === "boolean" ? v : null);
const texto = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

const fmt = (n: number, casas: number) =>
  n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
const SEM_LEITURA = "sem leitura";

/* ------------------------------------------------------------------ */
/* O que o buzzer está dizendo                                         */
/* ------------------------------------------------------------------ */

/** `alert.code` da REV11 → componente e o julgamento da placa (alerts.cpp, chooseAlert). */
const COMPONENTE_DO_CODIGO: Record<
  string,
  { id: IdComponente; estado: EstadoNaPlaca; motivo: string }
> = {
  MOTOR_TEMP_HIGH: {
    id: "j1",
    estado: "atencao",
    motivo: "acima do limiar de temperatura do firmware",
  },
  MOTOR_TEMP_SENSOR_FAULT: { id: "j1", estado: "falha", motivo: "sensor sem leitura válida" },
  AMBIENT_TEMP_HIGH: { id: "j3", estado: "atencao", motivo: "ar acima do limiar do firmware" },
  ENVIRONMENT_SENSOR_FAULT: { id: "j3", estado: "falha", motivo: "DHT22 sem leitura válida" },
  EXCESSIVE_TILT: { id: "j2", estado: "critico", motivo: "inclinação acima do limiar do firmware" },
  IMPACT_DETECTED: { id: "j2", estado: "critico", motivo: "impacto detectado pelo MPU6050" },
  MOTION_SENSOR_FAULT: { id: "j2", estado: "falha", motivo: "MPU6050 sem leitura válida" },
  PRESSURE_HIGH: { id: "j5", estado: "atencao", motivo: "pressão acima do limite do firmware" },
  PRESSURE_SENSOR_FAULT: {
    id: "j5",
    estado: "falha",
    motivo: "tensão fora da faixa elétrica do SEN0257",
  },
  GPS_RECEIVER_FAULT: { id: "j4", estado: "falha", motivo: "receptor GNSS sem dados na UART" },
};

/** Bits de `alert.sensor_fault_mask` — o enum SensorFaultBit do telemetry.h. */
const BITS_DE_FALHA: ReadonlyArray<readonly [number, IdComponente]> = [
  [1, "j1"],
  [2, "j3"],
  [4, "j2"],
  [8, "j5"],
  [16, "j4"],
];

/* ------------------------------------------------------------------ */
/* O que a plataforma julga                                            */
/* ------------------------------------------------------------------ */

/**
 * Qual conector mede cada fator do modelo. Velocidade fica de fora: vem do CAN
 * ou do GPS conforme o pacote, e pendurá-la num dos dois seria um palpite.
 */
const COMPONENTE_DO_FATOR: Partial<Record<Driver["feature"], IdComponente>> = {
  temperaturaMotorC: "j1",
  inclinacaoGraus: "j2",
  vibracaoG: "j2",
  picoImpactoG: "j2",
  temperaturaAmbienteC: "j3",
  umidadeArPct: "j3",
  pressaoOleoBar: "j5",
  rpmMotor: "j7",
  cargaMotorPct: "j7",
};

/**
 * O pior fator do componente, na mesma régua de faixa do score. Serve porque a
 * contribuição dos fatores mecânicos já é a severidade de 0 a 100 que a condição
 * justifica sozinha (ver DEFINICOES_MECANICAS em risco.ts).
 */
function riscoDoComponente(
  id: IdComponente,
  drivers: readonly Driver[],
  politicas: Politicas,
): ComponentePlaca["plataforma"] {
  let pior: Driver | null = null;
  for (const d of drivers) {
    if (d.direcao !== "agrava" || COMPONENTE_DO_FATOR[d.feature] !== id) continue;
    if (!pior || d.contribuicao > pior.contribuicao) pior = d;
  }
  if (!pior) return null;
  const faixa = faixaDe(pior.contribuicao, politicas);
  return {
    faixa,
    motivo: `risco ${ROTULO_FAIXA[faixa]} · ${pior.rotulo} ${fmt(pior.valor, pior.unidade === "g" ? 2 : 1)}${pior.unidade === "°" ? "°" : ` ${pior.unidade}`}`,
  };
}

/* ------------------------------------------------------------------ */
/* Luz                                                                 */
/* ------------------------------------------------------------------ */

/**
 * Vermelho piscando: falha ou crítico na placa, ou risco alto/crítico na plataforma.
 * Amarelo piscando: a placa pede atenção. Amarelo fixo: aguardando (GPS sem fix,
 * CAN sem quadros) ou risco moderado. Cinza: nada a dizer sobre o componente.
 */
export function decidirLuz(
  placa: EstadoNaPlaca,
  faixa: FaixaRisco | null,
): { luz: Luz; piscando: boolean } {
  if (placa === "falha" || placa === "critico" || faixa === "critico" || faixa === "alto") {
    return { luz: "vermelho", piscando: true };
  }
  if (placa === "atencao") return { luz: "amarelo", piscando: true };
  if (placa === "aguardando" || faixa === "moderado") return { luz: "amarelo", piscando: false };
  if (placa === "sem_dado") return { luz: "cinza", piscando: false };
  return { luz: "verde", piscando: false };
}

/* ------------------------------------------------------------------ */
/* Diagnóstico                                                         */
/* ------------------------------------------------------------------ */

interface Rascunho {
  leitura: string;
  estado: EstadoNaPlaca;
  motivo: string | null;
  /** A leitura existe? Sem ela, a plataforma não tem o que julgar do componente. */
  temLeitura: boolean;
}

export function diagnosticarPlaca(
  linha: LinhaPlaca,
  drivers: readonly Driver[],
  politicas: Politicas,
): SaudePlaca {
  const pacote = obj(obj(linha.bruto)?.["rev11"]);
  return pacote
    ? montar(rascunhosDoPacote(pacote, linha), buzzerDoPacote(pacote), "pacote", drivers, politicas)
    : montar(rascunhosDasColunas(linha), buzzerDasColunas(linha), "colunas", drivers, politicas);
}

function montar(
  rascunhos: Record<IdComponente, Rascunho>,
  buzzer: SaudePlaca["buzzer"] & {
    culpados: IdComponente[];
    estadoCulpado: EstadoNaPlaca | null;
    motivoCulpado: string | null;
  },
  fonte: SaudePlaca["fonte"],
  drivers: readonly Driver[],
  politicas: Politicas,
): SaudePlaca {
  const ids: IdComponente[] = ["j1", "j2", "j3", "j4", "j5", "j7", "wifi"];
  const componentes = ids.map((id): ComponentePlaca => {
    const r = rascunhos[id];
    const culpado = buzzer.apitando && buzzer.culpados.includes(id);
    // O alarme manda na placa: se o buzzer toca por este componente, esse é o
    // julgamento dela, mesmo que a leitura isolada pareça normal.
    const estado =
      culpado && buzzer.estadoCulpado ? pior(r.estado, buzzer.estadoCulpado) : r.estado;
    const motivo = culpado && buzzer.motivoCulpado ? buzzer.motivoCulpado : r.motivo;
    const plataforma = r.temLeitura ? riscoDoComponente(id, drivers, politicas) : null;
    const { luz, piscando } = decidirLuz(estado, plataforma?.faixa ?? null);
    return {
      id,
      leitura: r.leitura,
      luz,
      piscando,
      apitando: culpado,
      placa: { estado, motivo },
      plataforma,
    };
  });
  const { apitando, bipes, nivel, codigo, explicacao } = buzzer;
  return { fonte, buzzer: { apitando, bipes, nivel, codigo, explicacao }, componentes };
}

const GRAVIDADE_NA_PLACA: Record<EstadoNaPlaca, number> = {
  sem_dado: 0,
  ok: 1,
  aguardando: 2,
  atencao: 3,
  falha: 4,
  critico: 5,
};
const pior = (a: EstadoNaPlaca, b: EstadoNaPlaca) =>
  GRAVIDADE_NA_PLACA[a] >= GRAVIDADE_NA_PLACA[b] ? a : b;

function buzzerDoPacote(pacote: Obj) {
  const alerta = obj(pacote["alert"]);
  const ativo = bool(alerta?.["active"]) === true;
  const codigo = texto(alerta?.["code"]);
  const bipes = num(alerta?.["pulse_code"]) ?? 0;
  const nivelBruto = texto(alerta?.["level"]);
  const nivel: SaudePlaca["buzzer"]["nivel"] =
    nivelBruto === "critical" ? "critico" : nivelBruto === "warning" ? "atencao" : "normal";

  let culpados: IdComponente[] = [];
  let estadoCulpado: EstadoNaPlaca | null = null;
  let motivoCulpado: string | null = null;
  if (ativo && codigo === "MULTIPLE_SENSOR_FAULT") {
    const mascara = num(alerta?.["sensor_fault_mask"]) ?? 0;
    culpados = BITS_DE_FALHA.filter(([bit]) => (mascara & bit) !== 0).map(([, id]) => id);
    estadoCulpado = "falha";
    motivoCulpado = "um dos sensores em falha ao mesmo tempo";
  } else if (ativo && codigo) {
    const c = COMPONENTE_DO_CODIGO[codigo];
    if (c) {
      culpados = [c.id];
      estadoCulpado = c.estado;
      motivoCulpado = c.motivo;
    }
  }

  const explicacao = !ativo
    ? "em silêncio"
    : culpados.length > 1
      ? `${bipes} bipes: ${culpados.map((id) => NOME_COMPONENTE[id]).join(", ")}`
      : culpados.length === 1
        ? `${bipes} ${bipes === 1 ? "bipe" : "bipes"}: ${NOME_COMPONENTE[culpados[0]!]}`
        : `tocando (${codigo ?? "código não informado"})`;

  return {
    apitando: ativo,
    bipes,
    nivel,
    codigo,
    explicacao,
    culpados,
    estadoCulpado,
    motivoCulpado,
  };
}

function buzzerDasColunas(linha: LinhaPlaca) {
  const ativo = linha.alerta_dispositivo === true;
  return {
    apitando: ativo,
    bipes: 0,
    nivel: (ativo ? "atencao" : "normal") as SaudePlaca["buzzer"]["nivel"],
    codigo: null,
    explicacao: ativo
      ? "a placa acusa alerta, mas este firmware não diz por qual sensor"
      : "em silêncio",
    culpados: [] as IdComponente[],
    estadoCulpado: null,
    motivoCulpado: null,
  };
}

/** Saúde do conector: `false` é falha; `null` é o firmware não ter dito. */
function estadoPelaSaude(saudavel: boolean | null, valida: boolean | null): EstadoNaPlaca {
  if (saudavel === false || valida === false) return "falha";
  if (saudavel === true || valida === true) return "ok";
  return "sem_dado";
}

function rascunhosDoPacote(pacote: Obj, linha: LinhaPlaca): Record<IdComponente, Rascunho> {
  const saude = obj(pacote["health"]);
  const motor = obj(pacote["motor"]);
  const ambiente = obj(pacote["environment"]);
  const movimento = obj(pacote["motion"]);
  const pressao = obj(pacote["pressure"]);
  const local = obj(pacote["location"]);
  const can = obj(pacote["can"]);
  const rede = obj(pacote["network"]);
  const plataforma = obj(rede?.["platform"]);

  /* J1 */
  const tMotor = num(motor?.["temperature_c"]);
  const eJ1 = estadoPelaSaude(bool(saude?.["j1_motor_temperature"]), bool(motor?.["valid"]));
  const j1: Rascunho = {
    leitura: tMotor !== null ? `${fmt(tMotor, 1)} °C` : SEM_LEITURA,
    estado: eJ1,
    motivo: eJ1 === "falha" ? "sensor sem leitura válida (fio, pull-up ou sensor)" : null,
    temLeitura: tMotor !== null,
  };

  /* J2 */
  const incl = num(movimento?.["tilt_deg"]);
  const vib = num(movimento?.["vibration_rms_g"]);
  const impacto = bool(movimento?.["impact_detected"]) === true;
  const eJ2 = estadoPelaSaude(bool(saude?.["j2_mpu6050"]), bool(movimento?.["valid"]));
  const j2: Rascunho = {
    leitura:
      incl !== null
        ? `${fmt(incl, 1)}° · ${vib !== null ? `${fmt(vib, 2)} g` : "vibração sem leitura"}${impacto ? " · impacto" : ""}`
        : SEM_LEITURA,
    estado: impacto && eJ2 === "ok" ? "critico" : eJ2,
    motivo:
      eJ2 === "falha"
        ? "MPU6050 sem leitura válida (I²C em J2)"
        : impacto
          ? "impacto detectado pelo MPU6050"
          : null,
    temLeitura: incl !== null,
  };

  /* J3 */
  const tAr = num(ambiente?.["temperature_c"]);
  const umid = num(ambiente?.["humidity_pct"]);
  const eJ3 = estadoPelaSaude(bool(saude?.["j3_environment"]), bool(ambiente?.["valid"]));
  const j3: Rascunho = {
    leitura:
      tAr !== null
        ? `${fmt(tAr, 1)} °C · ${umid !== null ? `${fmt(umid, 0)} %` : "umidade sem leitura"}`
        : SEM_LEITURA,
    estado: eJ3,
    motivo: eJ3 === "falha" ? "DHT22 sem leitura válida" : null,
    temLeitura: tAr !== null,
  };

  /* J4 */
  const gpsLigado = bool(local?.["enabled"]);
  const receptor = bool(saude?.["j4_gps_receiver"]) ?? bool(local?.["receiver_online"]);
  const fix = bool(saude?.["j4_gps_fix"]) ?? bool(local?.["fix_valid"]);
  const sat = num(local?.["satellites"]);
  const hdop = num(local?.["hdop"]);
  let j4: Rascunho;
  if (gpsLigado === false) {
    j4 = {
      leitura: "desativado",
      estado: "sem_dado",
      motivo: "GPS desligado no firmware",
      temLeitura: false,
    };
  } else if (receptor === false) {
    j4 = {
      leitura: "sem dados na UART",
      estado: "falha",
      motivo: "nenhum caractere do receptor: fio TX/RX, alimentação ou baud",
      temLeitura: false,
    };
  } else if (fix === true) {
    j4 = {
      leitura: `${sat ?? "?"} sat${hdop !== null ? ` · HDOP ${fmt(hdop, 1)}` : ""}`,
      estado: "ok",
      motivo: null,
      temLeitura: true,
    };
  } else {
    j4 = {
      leitura: "sem fix",
      estado: "aguardando",
      motivo: "receptor ligado, aguardando satélites — normal em ambiente fechado",
      temLeitura: false,
    };
  }

  /* J5 */
  const tensao = num(pressao?.["sensor_voltage_v"]) ?? linha.pressao_entrada_v;
  const bar = linha.pressao_bar;
  const eJ5 = estadoPelaSaude(bool(saude?.["j5_pressure"]), bool(pressao?.["valid"]));
  // Sem esta distinção, tensão fora da curva aparecia como "sem calibração" e o
  // painel culpava o cadastro, que estava certo.
  const abaixoDaCurva = tensao !== null && tensao < CURVA_SEN0257.min;
  const acimaDaCurva = tensao !== null && tensao > CURVA_SEN0257.max;
  const foraDaCurva = bar === null && (abaixoDaCurva || acimaDaCurva);
  const j5: Rascunho = {
    leitura:
      tensao === null
        ? SEM_LEITURA
        : bar !== null
          ? `${fmt(tensao, 2)} V → ${fmt(bar, 1)} bar`
          : `${fmt(tensao, 2)} V · ${foraDaCurva ? "fora da curva" : "sem calibração"}`,
    estado: eJ5 === "ok" && foraDaCurva ? "aguardando" : eJ5,
    motivo:
      eJ5 === "falha"
        ? "tensão fora da faixa elétrica do SEN0257: fio solto ou J5 sem 5 V (só USB não alimenta o J5)"
        : foraDaCurva && abaixoDaCurva
          ? "abaixo do início da curva do SEN0257 (0,5 V = 0 bar), sem bar para converter: sensor sem pressão aplicada ou J5 sem 5 V"
          : foraDaCurva
            ? "acima do fim da curva do SEN0257 (4,5 V = 16 bar), sem bar para converter"
            : null,
    temLeitura: bar !== null,
  };

  /* J7 */
  const driverCan = bool(saude?.["can_driver"]) ?? bool(can?.["driver_ready"]);
  const barramento = bool(saude?.["can_online"]) ?? bool(can?.["online"]);
  const rpm = num(can?.["engine_rpm"]);
  const vel = num(can?.["vehicle_speed_kmh"]);
  let j7: Rascunho;
  if (driverCan === false) {
    j7 = {
      leitura: "transceptor parado",
      estado: "falha",
      motivo: "driver TWAI não iniciou (U4 SN65HVD230)",
      temLeitura: false,
    };
  } else if (barramento === false) {
    j7 = {
      leitura: "sem quadros",
      estado: "aguardando",
      motivo: "barramento sem tráfego: ECU desligada, CANH/CANL ou terminação",
      temLeitura: false,
    };
  } else if (barramento === true) {
    j7 = {
      leitura:
        rpm !== null
          ? `${fmt(rpm, 0)} rpm${vel !== null ? ` · ${fmt(vel, 1)} km/h` : ""}`
          : "online · sem RPM",
      estado: "ok",
      motivo: null,
      temLeitura: rpm !== null,
    };
  } else {
    j7 = { leitura: SEM_LEITURA, estado: "sem_dado", motivo: null, temLeitura: false };
  }

  /* Wi-Fi e fila */
  const rssi = num(rede?.["wifi_rssi"]) ?? linha.rssi_wifi;
  const fila = num(plataforma?.["queued_packets"]);
  const filaTexto = fila !== null ? fmt(fila, 0) : null;
  const filaCheia = fila !== null && fila >= FILA_DA_PLACA - 5;
  const sinalFraco = rssi !== null && rssi <= -80;
  const wifi: Rascunho = {
    leitura: `conectado${rssi !== null ? ` · ${fmt(rssi, 0)} dBm` : ""}${filaTexto !== null ? ` · fila ${filaTexto}` : ""}`,
    estado: filaCheia || sinalFraco ? "atencao" : "ok",
    motivo: filaCheia
      ? `fila de envio da placa quase cheia (${filaTexto}/${FILA_DA_PLACA}): o dado chega atrasado e pacotes antigos são descartados`
      : sinalFraco
        ? "sinal Wi-Fi fraco"
        : null,
    temLeitura: false,
  };

  return { j1, j2, j3, j4, j5, j7, wifi };
}

function rascunhosDasColunas(linha: LinhaPlaca): Record<IdComponente, Rascunho> {
  const saudeColuna = (ok: boolean | null): EstadoNaPlaca =>
    ok === false ? "falha" : ok === true ? "ok" : "sem_dado";
  const t = linha.temperatura_motor_c;
  const incl = linha.inclinacao_graus;
  const tAr = linha.temperatura_ambiente_c;
  return {
    j1: {
      leitura: t !== null ? `${fmt(t, 1)} °C` : SEM_LEITURA,
      estado: saudeColuna(linha.ds18b20_ok),
      motivo: linha.ds18b20_ok === false ? "DS18B20 sem leitura válida" : null,
      temLeitura: t !== null,
    },
    j2: {
      leitura:
        incl !== null
          ? `${fmt(incl, 1)}°${linha.vibracao_g !== null ? ` · ${fmt(linha.vibracao_g, 2)} g` : ""}`
          : SEM_LEITURA,
      estado: saudeColuna(linha.mpu6050_ok),
      motivo: linha.mpu6050_ok === false ? "MPU6050 sem leitura válida" : null,
      temLeitura: incl !== null,
    },
    j3: {
      leitura:
        tAr !== null
          ? `${fmt(tAr, 1)} °C${linha.umidade_ar_pct !== null ? ` · ${fmt(linha.umidade_ar_pct, 0)} %` : ""}`
          : SEM_LEITURA,
      estado: saudeColuna(linha.dht22_ok),
      motivo: linha.dht22_ok === false ? "DHT22 sem leitura válida" : null,
      temLeitura: tAr !== null,
    },
    j4: linha.fix_valido
      ? {
          leitura: `${linha.satelites ?? "?"} sat`,
          estado: "ok",
          motivo: null,
          temLeitura: true,
        }
      : {
          leitura: linha.satelites === null ? "sem GPS neste firmware" : "sem fix",
          estado: linha.satelites === null ? "sem_dado" : "aguardando",
          motivo: null,
          temLeitura: false,
        },
    j5: {
      leitura:
        linha.pressao_bar !== null
          ? `${linha.pressao_entrada_v !== null ? `${fmt(linha.pressao_entrada_v, 2)} V → ` : ""}${fmt(linha.pressao_bar, 1)} bar`
          : linha.pressao_entrada_v !== null
            ? `${fmt(linha.pressao_entrada_v, 2)} V · sem conversão em bar`
            : SEM_LEITURA,
      estado: linha.pressao_entrada_v !== null || linha.pressao_bar !== null ? "ok" : "sem_dado",
      motivo: null,
      temLeitura: linha.pressao_bar !== null,
    },
    j7:
      linha.rpm_motor !== null
        ? {
            leitura: `${fmt(linha.rpm_motor, 0)} rpm`,
            estado: "ok",
            motivo: null,
            temLeitura: true,
          }
        : {
            leitura: "sem CAN neste firmware",
            estado: "sem_dado",
            motivo: null,
            temLeitura: false,
          },
    wifi: {
      leitura: `conectado${linha.rssi_wifi !== null ? ` · ${fmt(linha.rssi_wifi, 0)} dBm` : ""}`,
      estado: "ok",
      motivo: null,
      temLeitura: false,
    },
  };
}
