/**
 * Física dos sensores da SAM-001 dentro do campo 3D.
 *
 * Traduz o estado dinâmico do veículo nas MESMAS grandezas que o hardware mede
 * em campo, e devolve exatamente o payload que o firmware REV J monta. Assim o
 * simulador não é maquete: ele exercita o caminho real de ponta a ponta —
 * endpoint, tradutor, modelo de risco, banco e telas.
 *
 * A diferença para a versão anterior é a origem dos números. Inclinação e
 * vibração não são mais lidas do terreno sob o trator: vêm da atitude e da
 * aceleração que a física do corpo rígido produziu. Ou seja, o MPU6050 mede o
 * que a MÁQUINA fez, não o que o chão é — e é por isso que uma curva rápida em
 * declive agora acusa risco de tombamento mesmo com o terreno pouco inclinado.
 *
 * Tudo aqui é puro: recebe estado, devolve estado novo. Nenhum acesso a rede,
 * nenhum acesso a `window`.
 */
import { distanciaAguaM, encharcamentoEm, zonaEm, type Zona } from "./terreno";
import {
  cargaMotor,
  inclinacaoGraus,
  velocidadeKmh,
  vibracaoG,
  type EstadoVeiculo,
} from "./veiculo";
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
  /** Rotação do motor, publicada no quadro CAN próprio da placa. */
  rpm: number;
  /** Nível de combustível (%), consumido conforme a carga. */
  combustivelPct: number;
}

export const SENSORES_INICIAIS: EstadoSensores = {
  temperaturaMotorC: 28,
  pressaoBar: 0,
  pressaoEntradaV: 0.5,
  inclinacaoGraus: 0,
  vibracaoG: 0,
  temperaturaArC: 29,
  umidadePct: 58,
  carga: 0,
  horimetroH: 1284.5,
  rpm: 850,
  combustivelPct: 82,
};

/** Sensor de referência do projeto: 0–10 bar com saída de 0,5 a 4,5 V. */
export const SENSOR_PRESSAO = { vMin: 0.5, vMax: 4.5, barMin: 0, barMax: 10 };

export function barParaTensao(bar: number): number {
  const f = (bar - SENSOR_PRESSAO.barMin) / (SENSOR_PRESSAO.barMax - SENSOR_PRESSAO.barMin);
  return SENSOR_PRESSAO.vMin + f * (SENSOR_PRESSAO.vMax - SENSOR_PRESSAO.vMin);
}

/**
 * Avança a física térmica e hidráulica um passo.
 *
 * Modelos de primeira ordem, calibrados para a faixa real de um diesel
 * agrícola: ~78 °C em marcha lenta, ~90 °C em trabalho, passando de 105 °C só
 * com carga sustentada. As constantes de tempo são encurtadas de propósito
 * (segundos em vez de minutos) para caber numa demonstração — o resto é
 * consequência do que a máquina está fazendo, nunca um valor arbitrário.
 */
export function avancarSensores(
  anterior: EstadoSensores,
  veiculo: EstadoVeiculo,
  clima: Clima,
  falha: FalhaInjetada,
  dt: number,
): EstadoSensores {
  const passo = Math.max(0.001, Math.min(0.5, dt));
  const carga = cargaMotor(veiculo);

  /* Temperatura do motor: aquece com carga, troca calor com o ambiente.
     O arrefecimento manda mais que o ar, por isso o ambiente pesa pouco. */
  const equilibrio = 70 + carga * 48 + (clima.temperaturaAmbienteC - 30) * 0.5;
  const alvoMotor = falha === "superaquecimento" ? Math.max(equilibrio, 126) : equilibrio;
  const taxa = alvoMotor > anterior.temperaturaMotorC ? 0.09 : 0.05;
  const temperaturaMotorC =
    anterior.temperaturaMotorC + (alvoMotor - anterior.temperaturaMotorC) * taxa * passo * 4;

  /* Pressão hidráulica: sobe com a rotação, não com o acelerador — é a bomba
     que gira junto com o motor. Vazamento a derruba para perto de zero. */
  const fracaoRpm = Math.max(0, Math.min(1, (veiculo.rpm - 700) / 1500));
  const pressaoAlvo = falha === "vazamento_hidraulico" ? 0.7 : 1.2 + fracaoRpm * 5.4;
  const pressaoBar = Math.max(
    0,
    anterior.pressaoBar + (pressaoAlvo - anterior.pressaoBar) * Math.min(1, passo * 1.6),
  );

  /* Ambiente: chuva esfria e satura o ar. */
  const temperaturaArC = clima.temperaturaAmbienteC - clima.chuva * 4.5;
  const umidadePct = Math.min(99, 52 + clima.chuva * 44);

  /* Combustível: consumo proporcional à carga, com gasto de marcha lenta. */
  const litrosPorHora = 1.8 + carga * 11;
  const combustivelPct = Math.max(
    0,
    anterior.combustivelPct - (litrosPorHora * (passo / 3600) * 100) / 90,
  );

  return {
    temperaturaMotorC: Number(temperaturaMotorC.toFixed(1)),
    pressaoBar: Number(pressaoBar.toFixed(2)),
    pressaoEntradaV: Number(barParaTensao(pressaoBar).toFixed(3)),
    // Direto da atitude do corpo rígido: é a postura real da máquina.
    inclinacaoGraus: Number(inclinacaoGraus(veiculo).toFixed(1)),
    // Direto do acelerômetro simulado, na convenção do firmware.
    vibracaoG: Number(vibracaoG(veiculo).toFixed(3)),
    temperaturaArC: Number(temperaturaArC.toFixed(1)),
    umidadePct: Number(umidadePct.toFixed(1)),
    carga: Number(carga.toFixed(3)),
    horimetroH: Number((anterior.horimetroH + passo / 3600).toFixed(4)),
    rpm: Math.round(veiculo.rpm),
    combustivelPct: Number(combustivelPct.toFixed(2)),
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
  veiculo: EstadoVeiculo,
  falha: FalhaInjetada,
): {
  ocorrencias: Ocorrencia[];
  zona: Zona;
  distanciaAguaM: number;
  alertaDispositivo: boolean;
} {
  const ocorrencias: Ocorrencia[] = [];
  const zona = zonaEm(veiculo.x, veiculo.z);
  const dAgua = distanciaAguaM(veiculo.x, veiculo.z);

  if (falha !== "sensor_mpu6050") {
    if (veiculo.tombado) {
      ocorrencias.push({
        sensor: "mpu6050",
        severidade: "critico",
        titulo: "Máquina tombada",
        detalhe:
          "O chassi passou do ponto de retorno. É o sinistro de maior severidade do modelo: perda total provável e risco de vida do operador.",
      });
    } else if (s.inclinacaoGraus >= LIMIARES_FIRMWARE.inclinacaoGraus) {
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

    // Roda no ar é o aviso que antecede o tombamento — e só existe porque a
    // suspensão calcula carga por roda.
    const noAr = veiculo.rodas.filter((r) => !r.noChao).length;
    if (noAr >= 1 && !veiculo.tombado) {
      ocorrencias.push({
        sensor: "mpu6050",
        severidade: noAr >= 2 ? "critico" : "alto",
        titulo: `${noAr} roda(s) sem contato com o solo`,
        detalhe:
          "Transferência de carga além do limite: a máquina está no início de um tombamento. Aliviar a curva e reduzir imediatamente.",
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
  } else if (s.pressaoBar < 2.5 && veiculo.rpm > 1100) {
    ocorrencias.push({
      sensor: "pressao",
      severidade: "critico",
      titulo: `Pressão hidráulica em ${s.pressaoBar.toFixed(1)} bar`,
      detalhe: "Abaixo da faixa segura com o motor acelerado: lubrificação comprometida.",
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

  // Patinagem sustentada: a máquina está atolando agora, não daqui a pouco.
  if (veiculo.patinagem > 0.55 && Math.abs(veiculo.velocidadeFrenteMs) < 1.2) {
    ocorrencias.push({
      sensor: "mpu6050",
      severidade: "alto",
      titulo: `Rodas patinando (${(veiculo.patinagem * 100).toFixed(0)} %)`,
      detalhe:
        "Tração pedida acima do que o solo devolve, com a máquina praticamente parada. É assim que se atola: insistir agora afunda mais.",
    });
  }

  if (zona === "agua" || veiculo.submersoM > 0.05) {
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

  // O buzzer da placa segue os limiares locais do config.h, mais conservadores
  // que o score do servidor — avisa o condutor antes.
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

const G = 9.80665;

export function montarPacoteRevJ(
  deviceId: string,
  s: EstadoSensores,
  veiculo: EstadoVeiculo,
  falha: FalhaInjetada,
  uptimeMs: number,
  rssiDbm: number,
): PacoteRevJ {
  const dsOk = falha !== "sensor_ds18b20";
  const dhtOk = falha !== "sensor_dht22";
  const imuOk = falha !== "sensor_mpu6050";
  const { alertaDispositivo } = diagnosticar(s, veiculo, falha);

  // Os eixos vão como o MPU6050 os entregaria: força específica em g, nos eixos
  // do chassi. Não é a gravidade projetada "de mentira" — é a aceleração que a
  // física calculou, que já inclui solavanco de suspensão e força de curva.
  const axG = imuOk ? Number((veiculo.acelLocalX / G).toFixed(3)) : undefined;
  const ayG = imuOk ? Number((veiculo.acelLocalZ / G).toFixed(3)) : undefined;
  const azG = imuOk ? Number((veiculo.acelLocalY / G).toFixed(3)) : undefined;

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

/**
 * Campos extras do contrato plano, enviados junto na querystring.
 *
 * O REV J físico não tem GPS nem lê a ECU, mas o simulador conhece a posição e
 * a rotação reais — e desperdiçá-las empobreceria a demonstração. Vão pelo
 * contrato plano, que o endpoint já aceita, e não pelo JSON aninhado: assim o
 * pacote REV J continua idêntico ao que a placa manda.
 */
export function extrasContratoPlano(
  s: EstadoSensores,
  veiculo: EstadoVeiculo,
  lat: number,
  lon: number,
): Record<string, string> {
  return {
    lat: lat.toFixed(6),
    lon: lon.toFixed(6),
    vel: Math.abs(velocidadeKmh(veiculo)).toFixed(1),
    bearing: (((veiculo.guinada * 180) / Math.PI + 360) % 360).toFixed(0),
    rpm: String(s.rpm),
    carga: (s.carga * 100).toFixed(0),
    comb: s.combustivelPct.toFixed(1),
    hmotor: s.horimetroH.toFixed(2),
    fix: "1",
  };
}

/* ------------------------------------------------------------------ */
/* Conversão de coordenada: campo local (m) ⇄ latitude/longitude        */
/* ------------------------------------------------------------------ */

/**
 * Projeção plana ancorada na sede. Não é geodésia: é a aproximação que vale
 * para um campo de centenas de metros em volta de um ponto conhecido, que é
 * exatamente o alcance do campo 3D.
 *
 * Convenção do par de funções, herdada do simulador e obrigatória para quem
 * consumir qualquer uma das duas: **+z = norte (latitude), +x = leste
 * (longitude)**.
 */
const METROS_POR_GRAU_LAT = 111320;

/** Metros por grau de longitude na latitude da sede (encolhe com o cosseno). */
function metrosPorGrauLon(latSede: number): number {
  return METROS_POR_GRAU_LAT * Math.cos((latSede * Math.PI) / 180);
}

/**
 * Converte a posição local (metros no campo) para latitude/longitude reais,
 * ancoradas na sede da fazenda cadastrada. Sem isso a telemetria do simulador
 * cairia sempre no mesmo ponto e o mapa não mostraria movimento.
 */
export function localParaLatLon(
  x: number,
  z: number,
  latSede: number,
  lonSede: number,
): { lat: number; lon: number } {
  return {
    lat: latSede + z / METROS_POR_GRAU_LAT,
    lon: lonSede + x / (metrosPorGrauLon(latSede) || 1),
  };
}

/**
 * Inverso exato de `localParaLatLon`: latitude/longitude → metros no campo.
 *
 * É o que o gêmeo digital (/gemeo) usa para pôr no heightfield uma máquina cuja
 * posição chegou por telemetria. As constantes são as MESMAS da ida — não há
 * uma segunda projeção no projeto, e não pode haver: ida e volta divergirem
 * significaria a máquina aparecer num lugar e o mapa noutro.
 */
export function latLonParaLocal(
  lat: number,
  lon: number,
  latSede: number,
  lonSede: number,
): { x: number; z: number } {
  return {
    x: (lon - lonSede) * (metrosPorGrauLon(latSede) || 1),
    z: (lat - latSede) * METROS_POR_GRAU_LAT,
  };
}
