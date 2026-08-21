/**
 * Contrato de estado do veículo do simulador.
 *
 * O QUE ESTE MÓDULO É — E O QUE DEIXOU DE SER
 * Até a versão anterior este arquivo continha também o integrador de física:
 * um modelo próprio de corpo rígido com quatro suspensões. A física agora é do
 * motor portado do Sketchbook (three.js + cannon-es, veja
 * `src/simulador/`), que usa um veículo de raycast — a mesma arquitetura, mas
 * resolvida por um motor de física mantido e testado, com colisão de verdade
 * contra o cenário em vez de só contra o mapa de alturas.
 *
 * O que ficou aqui é o CONTRATO: a forma do estado que a máquina publica a
 * cada quadro e as leituras derivadas dele. Isso importa porque quem consome
 * este estado — `sensores.ts`, e por trás dele o pacote REV J, o modelo de
 * risco e o banco — não deve saber qual motor de física está por baixo. Trocar
 * o motor não pode mudar o que o MPU6050 mede.
 *
 * Unidades: SI. Metros, segundos, newtons, radianos. A conversão para km/h e
 * graus acontece só na borda (interface e telemetria).
 * Eixos, como no three.js: X à direita, Y para cima, Z para frente.
 */

const G = 9.80665;

/* ------------------------------------------------------------------ */
/* Transmissão de referência                                           */
/* ------------------------------------------------------------------ */

/**
 * Relações TOTAIS de transmissão (motor → roda) do trator de referência,
 * incluindo a redução final. Cada máquina do catálogo traz as suas.
 *
 * Um trator tem um espalhamento enorme de marchas: a primeira anda a passo de
 * homem com torque para arrancar tronco, e a última faz transporte em estrada.
 * Os números saem da velocidade desejada a 2200 rpm com roda de 0,78 m:
 * 1ª ≈ 3 km/h, 2ª ≈ 5, 3ª ≈ 8,5, 4ª ≈ 14, 5ª ≈ 25 km/h.
 */
export const MARCHAS = [-90, 0, 216, 128, 76, 45, 26] as const;

/** Índice 1 é o neutro; abaixo dele, a ré. */
export const INDICE_NEUTRO = 1;

/** Faixa útil do diesel de referência: marcha lenta, torque máximo e corte. */
export const MOTOR = {
  rpmMinimo: 850,
  rpmTorqueMax: 1500,
  rpmPotenciaMax: 2200,
  rpmCorte: 2600,
  /** Torque de pico no volante do motor (N·m). */
  torqueMaxNm: 310,
} as const;

/**
 * Curva de torque do motor, normalizada (0..1) pela rotação.
 *
 * Um diesel agrícola tem curva cheia embaixo: quase todo o torque já está
 * disponível em 1200 rpm e cai depois do pico. É isso que faz o trator segurar
 * carga em rotação baixa em vez de morrer — e é a diferença entre parecer um
 * trator e parecer um carro.
 */
export function fracaoTorque(
  rpm: number,
  motor: { rpmMinimo: number; rpmTorqueMax: number; rpmCorte: number } = MOTOR,
): number {
  const piso = motor.rpmMinimo * 0.6;
  if (rpm < piso) return 0;
  if (rpm <= motor.rpmTorqueMax) {
    // Sobe de 62% (marcha lenta) até 100% no pico.
    const t = (rpm - piso) / (motor.rpmTorqueMax - piso);
    return 0.62 + 0.38 * Math.min(1, Math.max(0, t));
  }
  if (rpm <= motor.rpmCorte) {
    // Cai suave até o corte: em potência máxima ainda sobram ~78% do torque.
    const t = (rpm - motor.rpmTorqueMax) / (motor.rpmCorte - motor.rpmTorqueMax);
    return 1 - 0.42 * t * t;
  }
  return 0; // o governador cortou
}

/* ------------------------------------------------------------------ */
/* Estado                                                              */
/* ------------------------------------------------------------------ */

/** Leitura de uma roda, do jeito que o motor de física a entrega. */
export interface Roda {
  /** Ponto de ancoragem da suspensão, em coordenadas locais do chassi. */
  ancoraX: number;
  ancoraY: number;
  ancoraZ: number;
  raioM: number;
  motriz: boolean;
  direcional: boolean;
  /** Quanto a suspensão está comprimida em relação ao repouso (m). */
  compressaoM: number;
  /** Velocidade de compressão (m/s): positivo comprimindo. */
  velCompressao: number;
  /** Carga vertical sobre a roda (N). Zero = roda no ar. */
  cargaN: number;
  /** Velocidade angular da roda (rad/s). */
  omega: number;
  /** Escorregamento longitudinal normalizado (0 = agarrado, 1 = patinando). */
  slip: number;
  /** Ângulo de deriva lateral (rad). */
  deriva: number;
  noChao: boolean;
  /** Ponto de contato no mundo. */
  contatoX: number;
  contatoY: number;
  contatoZ: number;
  /** Atrito disponível no ponto de contato. */
  atrito: number;
  /** Ângulo de giro acumulado (rad) — só para desenhar. */
  giro: number;
}

/**
 * Tudo que a máquina publica por quadro.
 *
 * É este objeto que `sensores.ts` traduz em leituras de DS18B20, DHT22,
 * MPU6050 e transdutor de pressão. Nada aqui é enfeite de tela: cada campo
 * existe porque algum sensor, alerta ou campo do pacote REV J depende dele.
 */
export interface EstadoVeiculo {
  /** Posição do centro de gravidade (m). */
  x: number;
  y: number;
  z: number;
  /** Velocidade linear no mundo (m/s). */
  vx: number;
  vy: number;
  vz: number;
  /** Atitude (rad): guinada = rumo, rolagem = giro lateral, arfagem = cabeceio. */
  guinada: number;
  rolagem: number;
  arfagem: number;
  velGuinada: number;
  velRolagem: number;
  velArfagem: number;

  rpm: number;
  marcha: number;
  acelerador: number;
  freio: number;
  /** Ângulo de esterçamento comandado (rad). */
  esterco: number;
  /** Freio de estacionamento acionado. */
  travado: boolean;
  /** Carga do motor (0..1): quanto do torque disponível está sendo usado. */
  carga: number;
  /** Implemento (tomada de força) engatado. */
  implemento: boolean;

  rodas: Roda[];

  /**
   * Força específica medida no chassi, em coordenadas do CHASSI (m/s²).
   * É exatamente o que um acelerômetro devolve: em repouso marca +1 g no eixo
   * vertical, não zero.
   */
  acelLocalX: number;
  acelLocalY: number;
  acelLocalZ: number;

  /** Velocidade na direção de avanço (m/s), com sinal. */
  velocidadeFrenteMs: number;
  /** Patinagem das rodas motrizes (0..1). */
  patinagem: number;
  /** Quanto da máquina está abaixo da lâmina d'água (m). */
  submersoM: number;
  tombado: boolean;
  horimetroH: number;
}

/** Estado zerado, para a interface ter algo para desenhar antes do 1º quadro. */
export function criarEstadoVeiculo(x = 0, z = 0, guinada = 0): EstadoVeiculo {
  return {
    x,
    y: 0,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    guinada,
    rolagem: 0,
    arfagem: 0,
    velGuinada: 0,
    velRolagem: 0,
    velArfagem: 0,
    rpm: MOTOR.rpmMinimo,
    marcha: INDICE_NEUTRO,
    acelerador: 0,
    freio: 0,
    esterco: 0,
    travado: true,
    carga: 0,
    implemento: false,
    rodas: [],
    acelLocalX: 0,
    acelLocalY: G,
    acelLocalZ: 0,
    velocidadeFrenteMs: 0,
    patinagem: 0,
    submersoM: 0,
    tombado: false,
    horimetroH: 1284.5,
  };
}

/* ------------------------------------------------------------------ */
/* Leituras derivadas                                                  */
/* ------------------------------------------------------------------ */

/** Velocidade em km/h, com sinal (negativo em ré). */
export function velocidadeKmh(v: EstadoVeiculo): number {
  return v.velocidadeFrenteMs * 3.6;
}

/** Inclinação total do chassi em graus — o que o firmware chama de tilt_deg. */
export function inclinacaoGraus(v: EstadoVeiculo): number {
  const cos = Math.cos(v.rolagem) * Math.cos(v.arfagem);
  return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
}

/**
 * Vibração em g, na convenção do firmware: |‖a‖ − 1 g| medido pelo IMU.
 * É a mesma conta que o REV J faz a bordo, para o número da tela bater com o
 * número que a placa enviaria.
 */
export function vibracaoG(v: EstadoVeiculo): number {
  const modulo = Math.hypot(v.acelLocalX, v.acelLocalY, v.acelLocalZ) / G;
  return Math.abs(modulo - 1);
}

/** Carga do motor (0..1). A máquina já a calcula com o torque real dela. */
export function cargaMotor(v: EstadoVeiculo): number {
  return Math.max(0, Math.min(1, v.carga));
}

/** Nome legível da marcha, para o HUD. */
export function nomeMarcha(indice: number): string {
  if (indice < INDICE_NEUTRO) return "R";
  if (indice === INDICE_NEUTRO) return "N";
  return String(indice - INDICE_NEUTRO);
}
