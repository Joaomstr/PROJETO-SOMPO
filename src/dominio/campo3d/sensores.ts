/**
 * Física dos sensores da SAM-001 dentro do campo 3D.
 *
 * Traduz movimento do trator + terreno nas MESMAS grandezas que o hardware
 * mede em campo, e devolve exatamente o payload que o firmware REV J monta.
 * Assim o simulador não é uma maquete: ele exercita o caminho real de ponta a
 * ponta — endpoint, tradutor, modelo de risco, banco e telas.
 *
 * Tudo aqui é puro: recebe estado e devolve estado novo. Nenhum acesso a rede,
 * nenhum acesso a `window`. É o que permite testar a física sem abrir o 3D.
 */
import {
  distanciaAguaM,
  encharcamentoEm,
  inclinacaoGrausEm,
  rugosidadeEm,
  zonaEm,
  type Zona,
} from "./terreno";
import type { PacoteRevJ } from "../rev-j";

/** Falhas que o operador pode injetar para ver o sistema reagir. */
export type FalhaInjetada =
  | "nenhuma"
  | "superaquecimento"
  | "vazamento_hidraulico"
  | "sensor_ds18b20"
  | "sensor_dht22"
  | "sensor_mpu6050"
  | "perda_wifi";

export interface Clima {
  /** 0 = seco, 1 = chuva forte. Afeta umidade, temperatura e aderência. */
  chuva: number;
  temperaturaAmbienteC: number;
}

export interface EstadoTrator {
  x: number;
  z: number;
  /** Rumo em radianos. */
  rumo: number;
  /** Velocidade em km/h. */
  velocidadeKmh: number;
}

export interface EstadoSensores {
  temperaturaMotorC: number;
  pressaoBar: number;
  /** Tensão que o divisor 2:1 entrega ao GPIO34, o que o firmware realmente lê. */
  pressaoEntradaV: number;
  inclinacaoGraus: number;
  vibracaoG: number;
  temperaturaArC: number;
  umidadePct: number;
  /** Carga do motor 0..1 — não é sensor, é o que explica o aquecimento. */
  carga: number;
  horimetroH: number;
}

export const SENSORES_INICIAIS: EstadoSensores = {
  temperaturaMotorC: 42,
  pressaoBar: 4.2,
  pressaoEntradaV: 2.18,
  inclinacaoGraus: 0,
  vibracaoG: 0.02,
  temperaturaArC: 29,
  umidadePct: 58,
  carga: 0,
  horimetroH: 1284.5,
};

/** Sensor de referência do projeto: 0–10 bar com saída de 0,5 a 4,5 V. */
export const SENSOR_PRESSAO = { vMin: 0.5, vMax: 4.5, barMin: 0, barMax: 10 };

export function barParaTensao(bar: number): number {
  const f = (bar - SENSOR_PRESSAO.barMin) / (SENSOR_PRESSAO.barMax - SENSOR_PRESSAO.barMin);
  return SENSOR_PRESSAO.vMin + f * (SENSOR_PRESSAO.vMax - SENSOR_PRESSAO.vMin);
}

const VELOCIDADE_MAX_KMH = 32;

/**
 * Avança a física um passo.
 *
 * Modelos de primeira ordem, calibrados para serem plausíveis e legíveis numa
 * demonstração — não para reproduzir um motor específico. O objetivo é que a
 * causa seja sempre visível: subiu a encosta com solo mole, a carga subiu, o
 * motor esquentou. Nada acontece "do nada".
 */
export function avancarSensores(
  anterior: EstadoSensores,
  trator: EstadoTrator,
  clima: Clima,
  falha: FalhaInjetada,
  dt: number,
): EstadoSensores {
  const passo = Math.max(0.001, Math.min(0.5, dt));
  const { x, z } = trator;

  const inclinacaoTerreno = inclinacaoGrausEm(x, z);
  const rugosidade = rugosidadeEm(x, z);
  const encharcado = encharcamentoEm(x, z);
  const vNorm = Math.min(1, Math.abs(trator.velocidadeKmh) / VELOCIDADE_MAX_KMH);

  /* Carga do motor: subir encosta e patinar em solo mole é o que exige torque. */
  const cargaAlvo = Math.min(
    1,
    0.16 + vNorm * 0.26 + (inclinacaoTerreno / 25) * 0.5 + encharcado * 0.42 + clima.chuva * 0.06,
  );
  const carga = anterior.carga + (cargaAlvo - anterior.carga) * Math.min(1, passo * 1.6);

  /* Temperatura do motor: aquece com carga, troca calor com o ambiente.
     A constante de tempo é curta de propósito (segundos, não minutos) para caber
     numa demonstração — num motor real isso levaria vários minutos. */
  const tempAmbiente = clima.temperaturaAmbienteC;
  // Calibrado para a faixa real de um diesel agrícola: ~78 °C em marcha lenta,
  // ~90 °C em trabalho de campo, passando de 105 °C só com carga sustentada
  // (encosta, solo mole, chuva). O ambiente pesa pouco porque quem manda é o
  // arrefecimento, não o ar.
  const tempoEquilibrio = 70 + carga * 48 + (tempAmbiente - 30) * 0.5;
  const alvoMotor = falha === "superaquecimento" ? Math.max(tempoEquilibrio, 126) : tempoEquilibrio;
  const taxa = alvoMotor > anterior.temperaturaMotorC ? 0.09 : 0.05;
  const temperaturaMotorC =
    anterior.temperaturaMotorC + (alvoMotor - anterior.temperaturaMotorC) * taxa * passo * 4;

  /* Pressão hidráulica: sobe com a carga; vazamento a derruba para perto de zero. */
  const pressaoAlvo = falha === "vazamento_hidraulico" ? 0.7 : 3.4 + carga * 2.6;
  const pressaoBar = Math.max(
    0,
    anterior.pressaoBar + (pressaoAlvo - anterior.pressaoBar) * Math.min(1, passo * 1.1),
  );

  /* Inclinação: a máquina acompanha o terreno com atraso — suspensão e inércia. */
  const inclinacaoGraus =
    anterior.inclinacaoGraus +
    (inclinacaoTerreno - anterior.inclinacaoGraus) * Math.min(1, passo * 3);

  /* Vibração: aspereza do piso × velocidade. Parado não vibra, e é isso que
     separa "terreno ruim" de "máquina com folga". */
  const vibracaoBase = rugosidade * vNorm * 1.5 + 0.015;
  const trepidacao = Math.abs(Math.sin(x * 3.1 + z * 2.7)) * rugosidade * vNorm * 0.5;
  const vibracaoG = Number((vibracaoBase + trepidacao).toFixed(3));

  /* Ambiente: chuva esfria e satura o ar. */
  const temperaturaArC = tempAmbiente - clima.chuva * 4.5;
  const umidadePct = Math.min(99, 52 + clima.chuva * 44);

  const horimetroH = anterior.horimetroH + (passo / 3600) * (trator.velocidadeKmh > 0.5 ? 1 : 0.35);

  return {
    temperaturaMotorC: Number(temperaturaMotorC.toFixed(1)),
    pressaoBar: Number(pressaoBar.toFixed(2)),
    pressaoEntradaV: Number(barParaTensao(pressaoBar).toFixed(3)),
    inclinacaoGraus: Number(inclinacaoGraus.toFixed(1)),
    vibracaoG,
    temperaturaArC: Number(temperaturaArC.toFixed(1)),
    umidadePct: Number(umidadePct.toFixed(1)),
    carga: Number(carga.toFixed(3)),
    horimetroH: Number(horimetroH.toFixed(3)),
  };
}

/* ------------------------------------------------------------------ */
/* Diagnóstico legível — o que a placa "percebeu"                      */
/* ------------------------------------------------------------------ */

export type IdSensor = "ds18b20" | "dht22" | "mpu6050" | "pressao" | "wifi";

export interface Ocorrencia {
  sensor: IdSensor;
  titulo: string;
  detalhe: string;
  severidade: "atencao" | "alto" | "critico";
}

/**
 * Limiares locais do firmware REV J (config.h): 60 °C, 95 % UR, 30° e 0,80 g.
 * Reproduzidos aqui para o painel mostrar o mesmo julgamento que a placa faz a
 * bordo — o score final continua sendo o do servidor, que vê clima e geofence.
 */
export const LIMIARES_FIRMWARE = {
  temperaturaC: 60,
  umidadePct: 95,
  inclinacaoGraus: 30,
  vibracaoG: 0.8,
  pressaoVMin: 0.25,
  pressaoVMax: 4.75,
};

export function diagnosticar(
  s: EstadoSensores,
  trator: EstadoTrator,
  falha: FalhaInjetada,
): { ocorrencias: Ocorrencia[]; zona: Zona; distanciaAguaM: number; alertaDispositivo: boolean } {
  const ocorrencias: Ocorrencia[] = [];
  const zona = zonaEm(trator.x, trator.z);
  const dAgua = distanciaAguaM(trator.x, trator.z);

  if (falha !== "sensor_mpu6050") {
    if (s.inclinacaoGraus >= LIMIARES_FIRMWARE.inclinacaoGraus) {
      ocorrencias.push({
        sensor: "mpu6050",
        severidade: "critico",
        titulo: `Inclinação de ${s.inclinacaoGraus.toFixed(0)}°`,
        detalhe:
          "Acima do limiar de tombamento do firmware. Reduzir sem esterçar e descer para o plano.",
      });
    } else if (s.inclinacaoGraus >= 18) {
      ocorrencias.push({
        sensor: "mpu6050",
        severidade: "alto",
        titulo: `Encosta a ${s.inclinacaoGraus.toFixed(0)}°`,
        detalhe: "Faixa de atenção para trator de pneus: evitar curva com implemento elevado.",
      });
    }
    if (s.vibracaoG >= LIMIARES_FIRMWARE.vibracaoG) {
      ocorrencias.push({
        sensor: "mpu6050",
        severidade: "alto",
        titulo: `Vibração de ${s.vibracaoG.toFixed(2)} g`,
        detalhe: "Piso agressivo ou folga mecânica sob esforço. Reduzir a velocidade.",
      });
    }
  } else {
    ocorrencias.push({
      sensor: "mpu6050",
      severidade: "atencao",
      titulo: "MPU6050 sem resposta",
      detalhe: "Inclinação e vibração indisponíveis: a avaliação sai degradada, não otimista.",
    });
  }

  if (falha !== "sensor_ds18b20") {
    if (s.temperaturaMotorC >= 110) {
      ocorrencias.push({
        sensor: "ds18b20",
        severidade: "critico",
        titulo: `Motor a ${s.temperaturaMotorC.toFixed(0)} °C`,
        detalhe: "Risco de dano ao cabeçote. Parar em local seguro e deixar esfriar.",
      });
    } else if (s.temperaturaMotorC >= 95) {
      ocorrencias.push({
        sensor: "ds18b20",
        severidade: "alto",
        titulo: `Motor a ${s.temperaturaMotorC.toFixed(0)} °C`,
        detalhe: "Acima da faixa de trabalho. Aliviar a carga e monitorar.",
      });
    }
  } else {
    ocorrencias.push({
      sensor: "ds18b20",
      severidade: "atencao",
      titulo: "DS18B20 sem resposta",
      detalhe: "Temperatura do motor indisponível — não é o mesmo que motor frio.",
    });
  }

  if (s.pressaoEntradaV <= LIMIARES_FIRMWARE.pressaoVMin) {
    ocorrencias.push({
      sensor: "pressao",
      severidade: "critico",
      titulo: "Pressão fora da faixa elétrica",
      detalhe: `${s.pressaoEntradaV.toFixed(2)} V na entrada: fio partido ou sensor em curto, não pressão baixa.`,
    });
  } else if (s.pressaoBar < 2.5) {
    ocorrencias.push({
      sensor: "pressao",
      severidade: "critico",
      titulo: `Pressão hidráulica em ${s.pressaoBar.toFixed(1)} bar`,
      detalhe: "Abaixo da faixa segura: lubrificação comprometida. Desligar o motor.",
    });
  }

  if (falha === "sensor_dht22") {
    ocorrencias.push({
      sensor: "dht22",
      severidade: "atencao",
      titulo: "DHT22 sem resposta",
      detalhe: "Condição ambiente indisponível neste ciclo.",
    });
  } else if (s.umidadePct >= LIMIARES_FIRMWARE.umidadePct) {
    ocorrencias.push({
      sensor: "dht22",
      severidade: "atencao",
      titulo: `Umidade em ${s.umidadePct.toFixed(0)} %`,
      detalhe: "Ar saturado: dissipação de calor prejudicada e chuva iminente.",
    });
  }

  if (falha === "perda_wifi") {
    ocorrencias.push({
      sensor: "wifi",
      severidade: "atencao",
      titulo: "Sem Wi-Fi",
      detalhe: "A placa continua medindo e alertando localmente, mas nada chega ao servidor.",
    });
  }

  if (zona === "agua") {
    ocorrencias.push({
      sensor: "mpu6050",
      severidade: "critico",
      titulo: "Máquina dentro da água",
      detalhe: "Perda total provável. É o sinistro que o projeto existe para evitar.",
    });
  } else if (dAgua < 25) {
    ocorrencias.push({
      sensor: "mpu6050",
      severidade: "alto",
      titulo: `A ${dAgua.toFixed(0)} m da água`,
      detalhe: "Margem encharcada: afastar-se antes que o solo ceda.",
    });
  }

  // O buzzer da placa segue os limiares locais do config.h, que são mais
  // conservadores que o score do servidor — avisa o condutor antes.
  const alertaDispositivo =
    (falha !== "sensor_ds18b20" && s.temperaturaMotorC >= LIMIARES_FIRMWARE.temperaturaC) ||
    (falha !== "sensor_dht22" && s.umidadePct >= LIMIARES_FIRMWARE.umidadePct) ||
    (falha !== "sensor_mpu6050" &&
      (s.inclinacaoGraus >= LIMIARES_FIRMWARE.inclinacaoGraus ||
        s.vibracaoG >= LIMIARES_FIRMWARE.vibracaoG));

  return { ocorrencias, zona, distanciaAguaM: dAgua, alertaDispositivo };
}

/* ------------------------------------------------------------------ */
/* Montagem do pacote REV J                                            */
/* ------------------------------------------------------------------ */

/**
 * Perfil declarado nos pacotes do simulador.
 *
 * NÃO é "physical": o servidor trata tudo que não for physical como simulado, e
 * é assim que dado de demonstração nunca se disfarça de telemetria de campo.
 */
export const PERFIL_SIMULADOR = "simulador-3d";

export function montarPacoteRevJ(
  deviceId: string,
  s: EstadoSensores,
  trator: EstadoTrator,
  falha: FalhaInjetada,
  uptimeMs: number,
  rssiDbm: number,
): PacoteRevJ {
  const dsOk = falha !== "sensor_ds18b20";
  const dhtOk = falha !== "sensor_dht22";
  const imuOk = falha !== "sensor_mpu6050";
  const { alertaDispositivo } = diagnosticar(s, trator, falha);

  // Aceleração compatível com a inclinação medida: o vetor gravidade projetado
  // no chassi, mais a componente de vibração. É o que o MPU6050 entregaria.
  const rad = (s.inclinacaoGraus * Math.PI) / 180;
  const axG = imuOk ? Number((Math.sin(rad) * Math.cos(trator.rumo)).toFixed(3)) : undefined;
  const ayG = imuOk ? Number((Math.sin(rad) * Math.sin(trator.rumo)).toFixed(3)) : undefined;
  const azG = imuOk ? Number((Math.cos(rad) + s.vibracaoG * 0.4).toFixed(3)) : undefined;

  return {
    device: deviceId,
    uptime_ms: Math.round(uptimeMs),
    profile: PERFIL_SIMULADOR,
    wifi_rssi_dbm: falha === "perda_wifi" ? 0 : rssiDbm,
    alert: alertaDispositivo,
    sensors: { ds18b20_ok: dsOk, dht22_ok: dhtOk, mpu6050_ok: imuOk },
    temperature: {
      ...(dsOk ? { ds18b20_c: s.temperaturaMotorC } : {}),
      ...(dhtOk ? { dht22_c: s.temperaturaArC } : {}),
    },
    ...(dhtOk ? { humidity_percent: s.umidadePct } : {}),
    ...(imuOk
      ? {
          imu: {
            ax_g: axG!,
            ay_g: ayG!,
            az_g: azG!,
            tilt_deg: s.inclinacaoGraus,
            vibration_g: s.vibracaoG,
          },
        }
      : {}),
    pressure: {
      adc: Math.round((s.pressaoEntradaV / 2 / 3.3) * 4095),
      gpio34_v: Number((s.pressaoEntradaV / 2).toFixed(3)),
      sensor_input_v_est: s.pressaoEntradaV,
      engineering_unit: "REQUIRES_SENSOR_CALIBRATION",
    },
  };
}
