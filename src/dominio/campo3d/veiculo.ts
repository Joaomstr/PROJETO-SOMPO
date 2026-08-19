/**
 * Dinâmica de veículo do simulador — o núcleo do realismo.
 *
 * O QUE ESTE MÓDULO É
 * Um modelo de corpo rígido com quatro rodas independentes, cada uma com
 * suspensão (mola + amortecedor), carga vertical própria e um modelo de pneu
 * que produz força a partir de escorregamento. É a mesma arquitetura que
 * simuladores de veículo usam: nada aqui move o trator "empurrando a posição".
 * Tudo é força → aceleração → velocidade → posição.
 *
 * POR QUE ISSO IMPORTA PARA O PROJETO
 * O eixo do MVP é risco de tombamento e de atolamento. Ambos são fenômenos de
 * transferência de carga e de atrito disponível:
 *   - tombar é a roda de dentro perder carga numa curva em declive;
 *   - atolar é a roda pedir mais força do que a lama consegue devolver.
 * Com um modelo cinemático (velocidade = aceleração × tempo) nenhum dos dois
 * pode acontecer de verdade — só seria animação. Aqui eles emergem da física,
 * e o que o MPU6050 mede é consequência real do que a máquina fez.
 *
 * CONVENÇÕES
 * SI em todo lugar: metros, segundos, newtons, radianos, kg. A conversão para
 * km/h e graus acontece só na borda (interface e telemetria).
 * Eixos, como no three.js: X à direita, Y para cima, Z para frente.
 * O passo é fixo (integração estável); o laço de render acumula o tempo real e
 * chama `passoFisica` quantas vezes couber.
 */

import {
  alturaEm,
  atritoEm,
  encharcamentoEm,
  normalEm,
  NIVEL_AGUA,
  rolamentoEm,
  rugosidadeEm,
} from "./terreno";

/** Passo fixo da física: 120 Hz. Abaixo disso a suspensão começa a oscilar. */
export const DT_FISICA = 1 / 120;

const G = 9.80665;

/* ------------------------------------------------------------------ */
/* Especificação da máquina                                            */
/* ------------------------------------------------------------------ */

/**
 * Trator de médio porte, ~75 cv — a faixa das máquinas antigas que o projeto
 * quer instrumentar (Massey 275, Valtra BM100, John Deere 5078E).
 */
export const MAQUINA = {
  massaKg: 3400,
  /** Distância entre eixos (m). */
  entreEixosM: 2.35,
  /** Bitola: distância entre rodas do mesmo eixo (m). */
  bitolaM: 1.7,
  /** Altura do centro de massa (m) — quanto maior, mais fácil tombar. */
  alturaCgM: 1.05,
  /**
   * Distribuição de peso: trator tem o motor à frente, mas o lastro e a
   * transmissão jogam a maior parte do peso no eixo traseiro motriz.
   */
  fracaoPesoTraseiroM: 0.62,
  /** Raio das rodas traseiras (motrizes) e dianteiras (direcionais). */
  raioRodaTraseiraM: 0.78,
  raioRodaDianteiraM: 0.52,
  /** Momento de inércia em torno do eixo vertical (guinada). */
  inerciaGuinada: 4200,
  /** Momento de inércia em rolagem e arfagem. */
  inerciaRolagem: 1500,
  inerciaArfagem: 3800,
  /** Suspensão: curso, rigidez e amortecimento por roda. */
  cursoSuspensaoM: 0.17,
  rigidezSuspensao: 145000,
  amortecimentoSuspensao: 9800,
  /** Esterço máximo das rodas dianteiras (rad) — trator vira muito. */
  esterçoMaxRad: (52 * Math.PI) / 180,
  /** Velocidade de giro do volante (rad/s no ângulo da roda). */
  velocidadeEsterco: 1.5,
  /** Área frontal e arrasto — irrelevante em 30 km/h, mas fecha o modelo. */
  arrastoAr: 3.6,
} as const;

/**
 * Relações TOTAIS de transmissão (motor → roda), incluindo a redução final.
 *
 * Um trator tem um espalhamento enorme de marchas: a primeira anda a passo de
 * homem com torque para arrancar tronco, e a última faz transporte em estrada.
 * Os números saem da velocidade desejada a 2200 rpm com roda de 0,78 m:
 * 1ª ≈ 3 km/h, 2ª ≈ 5, 3ª ≈ 8,5, 4ª ≈ 14, 5ª ≈ 25 km/h.
 */
export const MARCHAS = [-90, 0, 216, 128, 76, 45, 26] as const;
/** Índice 1 é o neutro; abaixo dele, a ré. */
export const INDICE_NEUTRO = 1;

/** Faixa útil do diesel: marcha lenta, torque máximo e corte. */
export const MOTOR = {
  rpmMinimo: 850,
  rpmTorqueMax: 1500,
  rpmPotenciaMax: 2200,
  rpmCorte: 2600,
  /** Torque de pico no volante do motor (N·m). */
  torqueMaxNm: 310,
  /** Inércia rotativa do conjunto motor+volante. */
  inercia: 1.1,
} as const;

/**
 * Curva de torque do motor, normalizada (0..1) pela rotação.
 *
 * Um diesel agrícola tem curva cheia embaixo: quase todo o torque já está
 * disponível em 1200 rpm e cai depois do pico. É isso que faz o trator segurar
 * carga em rotação baixa em vez de morrer — e é a diferença entre parecer um
 * trator e parecer um carro.
 */
export function fracaoTorque(rpm: number): number {
  if (rpm < MOTOR.rpmMinimo * 0.6) return 0;
  if (rpm <= MOTOR.rpmTorqueMax) {
    // Sobe de 62% (marcha lenta) até 100% no pico.
    const t = (rpm - MOTOR.rpmMinimo * 0.6) / (MOTOR.rpmTorqueMax - MOTOR.rpmMinimo * 0.6);
    return 0.62 + 0.38 * Math.min(1, Math.max(0, t));
  }
  if (rpm <= MOTOR.rpmCorte) {
    // Cai suave até o corte: em potência máxima ainda sobram ~78% do torque.
    const t = (rpm - MOTOR.rpmTorqueMax) / (MOTOR.rpmCorte - MOTOR.rpmTorqueMax);
    return 1 - 0.42 * t * t;
  }
  return 0; // governador cortou
}

/* ------------------------------------------------------------------ */
/* Estado                                                              */
/* ------------------------------------------------------------------ */

export interface Roda {
  /** Posição do ponto de fixação no referencial do chassi (m). */
  ancoraX: number;
  ancoraZ: number;
  /**
   * Altura da fixação em relação ao chassi (m).
   *
   * Existe porque as rodas dianteiras são menores que as traseiras: num trator
   * real o eixo dianteiro é montado mais baixo, senão a suspensão traseira
   * ficaria permanentemente no batente e a máquina andaria empinada. Sem este
   * termo o chassi assentava com quase 7° de arfagem parado no plano.
   */
  ancoraY: number;
  raioM: number;
  motriz: boolean;
  direcional: boolean;
  /** Compressão atual da suspensão (0 = estendida, curso = batente). */
  compressaoM: number;
  /** Velocidade de compressão, para o amortecedor. */
  velCompressao: number;
  /** Carga vertical no contato (N). Zero = roda no ar. */
  cargaN: number;
  /** Velocidade angular da roda (rad/s). */
  omega: number;
  /** Escorregamento longitudinal (-1..1): quanto a roda gira além do chão. */
  slip: number;
  /** Ângulo de deriva lateral (rad). */
  deriva: number;
  noChao: boolean;
  /** Posição de contato no mundo, para efeitos visuais (poeira, rastro). */
  contatoX: number;
  contatoY: number;
  contatoZ: number;
  /** Atrito disponível sob esta roda, amostrado no contato. */
  atrito: number;
  /** Ângulo de rolagem acumulado, para girar a malha da roda. */
  giro: number;
}

export interface EstadoVeiculo {
  /* Corpo rígido */
  x: number;
  y: number;
  z: number;
  /** Velocidade no referencial do MUNDO (m/s). */
  vx: number;
  vy: number;
  vz: number;
  /** Orientação: guinada (rumo), rolagem e arfagem em radianos. */
  guinada: number;
  rolagem: number;
  arfagem: number;
  /** Velocidades angulares (rad/s). */
  velGuinada: number;
  velRolagem: number;
  velArfagem: number;

  /* Trem de força */
  rpm: number;
  marcha: number;
  acelerador: number;
  freio: number;
  /** Ângulo atual das rodas direcionais (rad). */
  esterco: number;
  /** Freio de estacionamento. */
  travado: boolean;

  rodas: Roda[];

  /* Derivados, para sensores e interface */
  /** Aceleração no referencial do CHASSI (m/s²) — o que o acelerômetro sente. */
  acelLocalX: number;
  acelLocalY: number;
  acelLocalZ: number;
  /** Velocidade escalar à frente (m/s, negativa em ré). */
  velocidadeFrenteMs: number;
  /** Fração de patinagem das rodas motrizes (0..1). */
  patinagem: number;
  /** Profundidade submersa (m). Acima de zero, a máquina está na água. */
  submersoM: number;
  /** true quando o chassi passou do ponto de retorno. */
  tombado: boolean;
  /** Horímetro do motor (h). */
  horimetroH: number;
}

export interface ComandosVeiculo {
  acelerador: number; // 0..1
  freio: number; // 0..1
  /** -1 (esquerda) .. 1 (direita) */
  direcao: number;
  /** Pedido de troca de marcha: -1 reduz, +1 aumenta, 0 mantém. */
  trocaMarcha: number;
  travar: boolean;
}

function criarRoda(
  ancoraX: number,
  ancoraZ: number,
  raioM: number,
  motriz: boolean,
  direcional: boolean,
): Roda {
  return {
    ancoraX,
    ancoraZ,
    // Compensa a diferença de raio: todas as rodas ficam com a mesma compressão
    // de repouso, e o chassi assenta nivelado.
    ancoraY: raioM - MAQUINA.raioRodaTraseiraM,
    raioM,
    motriz,
    direcional,
    compressaoM: MAQUINA.cursoSuspensaoM * 0.45,
    velCompressao: 0,
    cargaN: (MAQUINA.massaKg * G) / 4,
    omega: 0,
    slip: 0,
    deriva: 0,
    noChao: true,
    contatoX: 0,
    contatoY: 0,
    contatoZ: 0,
    atrito: 1,
    giro: 0,
  };
}

export function criarVeiculo(x: number, z: number, guinada = 0): EstadoVeiculo {
  const meioEixo = MAQUINA.entreEixosM / 2;
  const meiaBitola = MAQUINA.bitolaM / 2;
  const rt = MAQUINA.raioRodaTraseiraM;
  const rd = MAQUINA.raioRodaDianteiraM;
  /*
   * Altura inicial: o ponto MAIS ALTO do terreno sob a pegada das quatro rodas.
   * Usar só a altura do centro enterrava as rodas de cima numa encosta, e o
   * empurrão de saída arremessava a máquina — ela nascia capotando.
   */
  const solo = Math.max(
    alturaEm(x - meiaBitola, z - meioEixo),
    alturaEm(x + meiaBitola, z - meioEixo),
    alturaEm(x - meiaBitola, z + meioEixo),
    alturaEm(x + meiaBitola, z + meioEixo),
    alturaEm(x, z),
  );
  return {
    x,
    y: solo + rt + MAQUINA.cursoSuspensaoM * 0.5,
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
    travado: false,
    rodas: [
      criarRoda(-meiaBitola, meioEixo, rd, false, true), // dianteira esquerda
      criarRoda(meiaBitola, meioEixo, rd, false, true), // dianteira direita
      criarRoda(-meiaBitola, -meioEixo, rt, true, false), // traseira esquerda
      criarRoda(meiaBitola, -meioEixo, rt, true, false), // traseira direita
    ],
    acelLocalX: 0,
    acelLocalY: G,
    acelLocalZ: 0,
    velocidadeFrenteMs: 0,
    patinagem: 0,
    submersoM: 0,
    tombado: false,
    horimetroH: 0,
  };
}

/* ------------------------------------------------------------------ */
/* Modelo de pneu                                                      */
/* ------------------------------------------------------------------ */

/**
 * Curva de força do pneu por escorregamento — versão enxuta da "magic formula".
 *
 * O formato importa: a força cresce quase linear até o pico (~15% de slip),
 * depois CAI. Essa queda é o que faz a roda que começou a patinar continuar
 * patinando, e é exatamente o comportamento que atola um trator na lama. Um
 * modelo linear saturado não reproduz isso — a máquina só deslizaria de leve.
 */
function forcaPneu(slip: number, cargaN: number, atrito: number): number {
  const s = Math.max(-1, Math.min(1, slip));
  const B = 9.5;
  const C = 1.45;
  const D = cargaN * atrito;
  const E = 0.92;
  const bs = B * s;
  return D * Math.sin(C * Math.atan(bs - E * (bs - Math.atan(bs))));
}

/* ------------------------------------------------------------------ */
/* Integração                                                          */
/* ------------------------------------------------------------------ */

/** Rotaciona um vetor do referencial do chassi para o mundo (só guinada). */
function paraMundo(x: number, z: number, guinada: number): [number, number] {
  const c = Math.cos(guinada);
  const s = Math.sin(guinada);
  return [x * c + z * s, -x * s + z * c];
}

/** Rotaciona um vetor do mundo para o referencial do chassi (só guinada). */
function paraLocal(x: number, z: number, guinada: number): [number, number] {
  const c = Math.cos(guinada);
  const s = Math.sin(guinada);
  return [x * c - z * s, x * s + z * c];
}

/**
 * Avança a física um passo fixo.
 *
 * Ordem: comandos → trem de força → suspensão (carga por roda) → forças de
 * pneu → integração do corpo → derivados para sensores.
 */
export function passoFisica(
  v: EstadoVeiculo,
  cmd: ComandosVeiculo,
  chuva: number,
  dt: number = DT_FISICA,
): EstadoVeiculo {
  /* ---------- comandos ---------- */
  v.acelerador += (cmd.acelerador - v.acelerador) * Math.min(1, dt * 9);
  v.freio += (cmd.freio - v.freio) * Math.min(1, dt * 14);
  v.travado = cmd.travar;

  const escercoAlvo = cmd.direcao * MAQUINA.esterçoMaxRad;
  const deltaEsterco = escercoAlvo - v.esterco;
  const passoEsterco = MAQUINA.velocidadeEsterco * dt;
  v.esterco += Math.max(-passoEsterco, Math.min(passoEsterco, deltaEsterco));

  if (cmd.trocaMarcha !== 0) {
    v.marcha = Math.max(0, Math.min(MARCHAS.length - 1, v.marcha + cmd.trocaMarcha));
  }

  /* ---------- velocidade no referencial do chassi ---------- */
  const [vLocalX, vLocalZ] = paraLocal(v.vx, v.vz, v.guinada);
  v.velocidadeFrenteMs = vLocalZ;

  /* ---------- trem de força ---------- */
  const relacaoTotal = MARCHAS[v.marcha] ?? 0;
  const emNeutro = relacaoTotal === 0;

  // Rotação que as rodas impõem ao motor com a embreagem acoplada.
  const omegaMotriz = (v.rodas[2]!.omega + v.rodas[3]!.omega) / 2;
  const rpmDasRodas = emNeutro ? 0 : Math.abs(omegaMotriz * relacaoTotal) * (60 / (2 * Math.PI));

  /*
   * Embreagem.
   *
   * Abaixo da rotação de acoplamento ela PATINA — e patinar transmitindo
   * torque é justamente como se arranca um trator parado. A versão anterior
   * zerava o torque nessa faixa, o que criava um impasse: sem torque a roda
   * não gira, e sem a roda girar o torque nunca chegava. O piso de 18% é o que
   * garante que a máquina sempre consegue sair do lugar.
   */
  const RPM_ACOPLAMENTO = 1200;
  const acoplamento = emNeutro ? 0 : Math.min(1, Math.max(0.18, rpmDasRodas / RPM_ACOPLAMENTO));
  // Com a embreagem patinando, o motor sobe até a rotação que o pé pede; com
  // ela acoplada, quem manda na rotação é a roda.
  const rpmLivre = MOTOR.rpmMinimo + v.acelerador * (MOTOR.rpmCorte - MOTOR.rpmMinimo);
  const rpmAlvo =
    emNeutro || rpmDasRodas < RPM_ACOPLAMENTO ? Math.max(rpmLivre, rpmDasRodas) : rpmDasRodas;
  v.rpm += (rpmAlvo - v.rpm) * Math.min(1, dt * 6);
  // O governador do diesel segura a marcha lenta e corta em cima.
  v.rpm = Math.max(MOTOR.rpmMinimo * 0.9, Math.min(MOTOR.rpmCorte, v.rpm));

  /*
   * Governador.
   *
   * `v.rpm` é limitado ao corte para a interface nunca mostrar uma rotação
   * impossível, mas a decisão de cortar tem que olhar a rotação REAL imposta
   * pelas rodas. Sem isso, a roda acelerava além do corte e o motor continuava
   * entregando torque como se estivesse na faixa — o trator chegava a 100 km/h.
   */
  const rpmGovernador = emNeutro ? v.rpm : Math.max(v.rpm, rpmDasRodas);
  const torqueMotor = MOTOR.torqueMaxNm * fracaoTorque(rpmGovernador) * v.acelerador;
  // Freio-motor: soltar o acelerador segura a máquina, e em declive isso é o
  // que evita que ela desça sozinha ganhando velocidade.
  const freioMotor = (1 - v.acelerador) * 42 * (v.rpm / MOTOR.rpmPotenciaMax);
  const torqueNoEixo = emNeutro ? 0 : (torqueMotor - freioMotor) * relacaoTotal * acoplamento;
  // Diferencial aberto: metade para cada roda motriz.
  const torquePorRodaMotriz = torqueNoEixo / 2;

  /* ---------- suspensão e contato, roda a roda ---------- */
  let forcaX = 0;
  let forcaZ = 0;
  let forcaY = 0;
  let torqueGuinada = 0;
  let torqueRolagem = 0;
  let torqueArfagem = 0;
  let somaPatinagem = 0;
  let motrizesNoChao = 0;

  const cosR = Math.cos(v.rolagem);
  const sinR = Math.sin(v.rolagem);
  const cosA = Math.cos(v.arfagem);
  const sinA = Math.sin(v.arfagem);

  for (const roda of v.rodas) {
    // Posição da âncora no mundo, já considerando rolagem e arfagem do chassi.
    // Convenção: rolagem positiva = lado direito para baixo; arfagem positiva =
    // nariz para cima. O sinal aqui é o que faz a suspensão do lado que desce
    // comprimir mais — e, com isso, gerar o momento que devolve a máquina ao
    // nível. Invertido, a gravidade não encontra oposição e o trator tomba
    // sozinho parado, que era o defeito da versão anterior.
    const alturaAncora = -roda.ancoraX * sinR + roda.ancoraZ * sinA;
    const [ancoraMundoX, ancoraMundoZ] = paraMundo(
      roda.ancoraX * cosR,
      roda.ancoraZ * cosA,
      v.guinada,
    );
    const px = v.x + ancoraMundoX;
    const pz = v.z + ancoraMundoZ;
    const py = v.y + roda.ancoraY + alturaAncora;

    const hTerreno = alturaEm(px, pz);
    const normal = normalEm(px, pz);

    // Raycast vertical: o quanto a suspensão está comprimida.
    const distanciaAoSolo = py - hTerreno;
    const compressao = roda.raioM + MAQUINA.cursoSuspensaoM - distanciaAoSolo;
    const novaCompressao = Math.max(0, Math.min(MAQUINA.cursoSuspensaoM, compressao));
    roda.velCompressao = (novaCompressao - roda.compressaoM) / dt;
    roda.compressaoM = novaCompressao;
    roda.noChao = compressao > 0;
    roda.contatoX = px;
    roda.contatoY = hTerreno;
    roda.contatoZ = pz;

    if (!roda.noChao) {
      // Roda no ar: sem carga, sem força. A perda de carga aqui é justamente o
      // que caracteriza o início de um tombamento.
      roda.cargaN = 0;
      roda.slip = 0;
      roda.deriva = 0;
      roda.omega *= 1 - Math.min(1, dt * 0.8);
      roda.giro += roda.omega * dt;
      continue;
    }

    // Mola + amortecedor. O batente é rígido de propósito: bater o fim de curso
    // num buraco tem que doer no acelerômetro, como dói na máquina real.
    const forcaMola = MAQUINA.rigidezSuspensao * roda.compressaoM;
    const forcaAmortecedor = MAQUINA.amortecimentoSuspensao * roda.velCompressao;
    /*
     * Penetração: o quanto o chassi entrou no terreno ALÉM do curso da
     * suspensão. Como `compressaoM` é limitada ao curso, sem este termo a força
     * de reação satura e a máquina consegue afundar indefinidamente — no lago
     * ela atravessava o leito e descia 10 m. Aqui o solo vira contato rígido, e
     * o fundo do lago passa a ser fundo de verdade.
     */
    const penetracao = Math.max(0, compressao - MAQUINA.cursoSuspensaoM);
    // Amortecida e limitada: sem isso, nascer sobre um degrau do terreno gerava
    // centenas de kN num único passo e arremessava a máquina. O teto de 6× o
    // peso é firme o bastante para o solo ser sólido e brando o bastante para
    // nunca virar explosão numérica.
    const TETO_BATENTE = MAQUINA.massaKg * G * 6;
    const forcaBatente = Math.min(
      TETO_BATENTE,
      penetracao * MAQUINA.rigidezSuspensao * 4 + Math.max(0, roda.velCompressao) * 4200,
    );
    roda.cargaN = Math.max(0, forcaMola + forcaAmortecedor + forcaBatente);

    // A força da suspensão age ao longo da normal do terreno: é por isso que
    // numa encosta a máquina é empurrada lateralmente, não só para cima.
    forcaY += roda.cargaN * normal[1];
    forcaX += roda.cargaN * normal[0];
    forcaZ += roda.cargaN * normal[2];

    // Momento restaurador: carga × braço de alavanca. É o que se opõe tanto à
    // gravidade quanto à força de curva, e o que define a rigidez em rolagem.
    torqueRolagem -= roda.cargaN * roda.ancoraX;
    torqueArfagem += roda.cargaN * roda.ancoraZ;

    /* --- velocidade do ponto de contato, no referencial do chassi --- */
    const velContatoLocalX = vLocalX + v.velGuinada * roda.ancoraZ;
    const velContatoLocalZ = vLocalZ - v.velGuinada * roda.ancoraX;

    // Direção em que a roda aponta (dianteira esterça).
    const ang = roda.direcional ? v.esterco : 0;
    const cosE = Math.cos(ang);
    const sinE = Math.sin(ang);
    // Componentes na base da roda: longitudinal (rolamento) e lateral (deriva).
    const vLong = velContatoLocalZ * cosE + velContatoLocalX * sinE;
    const vLat = -velContatoLocalZ * sinE + velContatoLocalX * cosE;

    const atrito = atritoEm(px, pz) * (1 - chuva * 0.16);
    roda.atrito = atrito;

    /* --- longitudinal: torque na roda vs. escorregamento --- */
    const velRoda = roda.omega * roda.raioM;
    const refer = Math.max(1.2, Math.abs(vLong));
    roda.slip = (velRoda - vLong) / refer;

    const forcaLong = forcaPneu(roda.slip, roda.cargaN, atrito);

    // Dinâmica de rotação da roda: torque do motor menos reação do solo e freio.
    const inerciaRoda = 22 * roda.raioM * roda.raioM;
    const torqueSolo = -forcaLong * roda.raioM;
    const torqueMotriz = roda.motriz ? torquePorRodaMotriz : 0;
    const torqueFreio =
      -(v.freio * 5200 + (v.travado ? 9000 : 0)) * Math.sign(roda.omega || vLong || 1);
    const resistencia =
      -rolamentoEm(px, pz) * roda.cargaN * roda.raioM * Math.sign(roda.omega || 1);

    const aceleracaoAngular =
      (torqueMotriz + torqueSolo + torqueFreio + resistencia) / Math.max(0.5, inerciaRoda);
    roda.omega += aceleracaoAngular * dt;
    // Freio travando: a roda para, não passa a girar ao contrário.
    if ((v.freio > 0.02 || v.travado) && Math.sign(roda.omega) !== Math.sign(velRoda || 1)) {
      roda.omega = 0;
    }
    roda.giro += roda.omega * dt;

    /* --- lateral: deriva --- */
    roda.deriva = Math.atan2(-vLat, Math.max(1.2, Math.abs(vLong)));
    // O pneu agrícola tem parede alta e cede mais que um pneu de estrada: por
    // isso o coeficiente lateral é menor que o longitudinal.
    const forcaLat = forcaPneu(roda.deriva * 1.35, roda.cargaN, atrito * 0.86);

    /* --- elipse de atrito: uma roda não entrega tração e curva ao mesmo tempo --- */
    const limite = roda.cargaN * atrito;
    const modulo = Math.hypot(forcaLong, forcaLat);
    const escala = modulo > limite && modulo > 0 ? limite / modulo : 1;
    const fLong = forcaLong * escala;
    const fLat = forcaLat * escala;

    // De volta ao referencial do chassi e depois ao mundo.
    const fLocalZ = fLong * cosE - fLat * sinE;
    const fLocalX = fLong * sinE + fLat * cosE;
    const [fMundoX, fMundoZ] = paraMundo(fLocalX, fLocalZ, v.guinada);
    forcaX += fMundoX;
    forcaZ += fMundoZ;

    // A força no contato, aplicada longe do centro, gira a máquina.
    torqueGuinada += fLocalX * roda.ancoraZ - fLocalZ * roda.ancoraX;
    // A força age no chão, mas a massa está acima: o binário resultante levanta
    // o nariz ao acelerar e joga a máquina para fora da curva. É este termo que
    // tomba um trator numa curva rápida em declive — não uma regra à parte.
    torqueArfagem += fLocalZ * MAQUINA.alturaCgM * 0.35;
    torqueRolagem -= fLocalX * MAQUINA.alturaCgM;

    if (roda.motriz) {
      motrizesNoChao++;
      somaPatinagem += Math.min(1, Math.abs(roda.slip));
    }
  }

  v.patinagem = motrizesNoChao ? somaPatinagem / motrizesNoChao : 0;

  /* ---------- gravidade, arrasto e água ---------- */
  const massa = MAQUINA.massaKg;
  forcaY -= massa * G;

  const velocidade = Math.hypot(v.vx, v.vz);
  if (velocidade > 0.01) {
    const arrasto = MAQUINA.arrastoAr * velocidade * velocidade;
    forcaX -= (v.vx / velocidade) * arrasto;
    forcaZ -= (v.vz / velocidade) * arrasto;
  }

  // Água: empuxo e um arrasto muito maior. Entrar no lago não é "ficar lento",
  // é perder o controle — que é exatamente o sinistro que o projeto previne.
  const profundidade = NIVEL_AGUA - (v.y - MAQUINA.raioRodaTraseiraM);
  v.submersoM = Math.max(0, profundidade);
  if (v.submersoM > 0) {
    const fracao = Math.min(1, v.submersoM / 1.5);
    forcaY += massa * G * fracao * 0.72; // empuxo
    forcaX -= v.vx * 2200 * fracao;
    forcaZ -= v.vz * 2200 * fracao;
    torqueGuinada -= v.velGuinada * 5200 * fracao;
  }

  /*
   * Atrito estático.
   *
   * O modelo de pneu é de atrito dinâmico: com a máquina quase parada, a força
   * que ele devolve tende a zero e ela escorrega devagar para sempre num piso
   * inclinado. Um pneu real agarra. Abaixo do limiar de rastejo, e sem pedido
   * de tração, a velocidade é fortemente amortecida — o mesmo recurso que
   * motores de jogo usam para o veículo ficar realmente parado.
   */
  const quaseParado = Math.hypot(v.vx, v.vz) < 0.45;
  const semPedido = v.acelerador < 0.05;
  const todasNoChao = v.rodas.every((r) => r.noChao);
  if (quaseParado && semPedido && todasNoChao && !v.tombado) {
    const seguraM = 1 - Math.min(1, dt * 9);
    v.vx *= seguraM;
    v.vz *= seguraM;
    v.velGuinada *= seguraM;
  }

  /* ---------- integração do corpo ---------- */
  const ax = forcaX / massa;
  const ay = forcaY / massa;
  const az = forcaZ / massa;

  v.vx += ax * dt;
  v.vy += ay * dt;
  v.vz += az * dt;

  v.x += v.vx * dt;
  v.y += v.vy * dt;
  v.z += v.vz * dt;

  // Guinada.
  v.velGuinada += (torqueGuinada / MAQUINA.inerciaGuinada) * dt;
  v.velGuinada *= 1 - Math.min(1, dt * 1.6); // atrito de guinada, evita rodopio infinito
  v.guinada += v.velGuinada * dt;

  /* ---------- rolagem e arfagem ---------- */
  /*
   * Gravidade desestabilizadora, medida CONTRA A NORMAL DO TERRENO.
   *
   * Este é o ponto mais delicado do modelo. Medindo contra a vertical do mundo,
   * um trator parado e perfeitamente assentado numa encosta de 15° já acumulava
   * momento de tombamento sem nada se opondo — porque com as duas suspensões
   * igualmente comprimidas o momento restaurador é zero. Resultado: tombava
   * sozinho em qualquer declive, o que invalidaria justamente o eixo de risco
   * que o projeto mede.
   *
   * Estar paralelo ao solo é equilíbrio, e é isso que o termo relativo captura.
   * O tombamento real continua acontecendo, mas pela via correta: a força
   * lateral do pneu (que segura a máquina na encosta ou faz a curva) aplicada
   * no chão, com o centro de massa acima — o binário somado logo acima, em
   * `torqueRolagem -= fLocalX * alturaCgM`. Quando ele vence a transferência de
   * carga entre os lados, a roda de dentro alivia e a máquina vai.
   */
  const normalSolo = normalEm(v.x, v.z);
  const [normalLocalX, normalLocalZ] = paraLocal(normalSolo[0], normalSolo[2], v.guinada);
  const rolagemTerreno = Math.atan2(normalLocalX, Math.max(0.15, normalSolo[1]));
  const arfagemTerreno = Math.atan2(-normalLocalZ, Math.max(0.15, normalSolo[1]));

  const gravidadeRolagem = massa * G * MAQUINA.alturaCgM * Math.sin(v.rolagem - rolagemTerreno);
  const gravidadeArfagem = massa * G * MAQUINA.alturaCgM * Math.sin(v.arfagem - arfagemTerreno);
  // A força de curva já entra pelo binário das forças de pneu acima; somar aqui
  // um termo centrífugo separado contaria o mesmo efeito duas vezes.

  const aRolagem = (torqueRolagem + gravidadeRolagem) / MAQUINA.inerciaRolagem;
  const aArfagem = (torqueArfagem + gravidadeArfagem) / MAQUINA.inerciaArfagem;

  v.velRolagem += aRolagem * dt;
  v.velArfagem += aArfagem * dt;
  v.velRolagem *= 1 - Math.min(1, dt * 4.5);
  v.velArfagem *= 1 - Math.min(1, dt * 4.5);
  v.rolagem += v.velRolagem * dt;
  v.arfagem += v.velArfagem * dt;

  const LIMITE = Math.PI / 2;
  v.rolagem = Math.max(-LIMITE, Math.min(LIMITE, v.rolagem));
  v.arfagem = Math.max(-LIMITE, Math.min(LIMITE, v.arfagem));
  // Passou de ~62°, não volta mais: tombou.
  v.tombado = Math.abs(v.rolagem) > 1.08 || Math.abs(v.arfagem) > 1.15;

  /* ---------- trepidação do piso ---------- */
  // O heightfield não tem a textura fina de torrão e cascalho; ela entra aqui,
  // proporcional à aspereza local e à velocidade. É o que o MPU6050 lê como
  // vibração — e o que distingue "terreno ruim" de "folga mecânica".
  const rug = rugosidadeEm(v.x, v.z);
  const intensidade = rug * Math.min(1, Math.abs(v.velocidadeFrenteMs) / 8);
  if (intensidade > 0.001) {
    const t = performance.now() * 0.001;
    const tremor = Math.sin(t * 61) * 0.5 + Math.sin(t * 137) * 0.3 + Math.sin(t * 23) * 0.2;
    v.vy += tremor * intensidade * 12 * dt;
    v.velRolagem += Math.sin(t * 89) * intensidade * 2.6 * dt;
    v.velArfagem += Math.sin(t * 47) * intensidade * 2.2 * dt;
  }

  /* ---------- aceleração sentida pelo acelerômetro ---------- */
  // O MPU6050 mede força específica: aceleração MENOS gravidade, projetada nos
  // eixos do chassi. Parado e nivelado, ele lê 1 g em Z (para cima) — e é por
  // isso que o pacote REV J traz az_g ≈ 1 com a máquina desligada.
  const [aLocalX, aLocalZ] = paraLocal(ax, az, v.guinada);
  v.acelLocalX = aLocalX + G * Math.sin(v.rolagem);
  v.acelLocalZ = aLocalZ - G * Math.sin(v.arfagem);
  v.acelLocalY = ay + G * Math.cos(v.rolagem) * Math.cos(v.arfagem);

  /* ---------- horímetro ---------- */
  v.horimetroH += dt / 3600;

  return v;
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

/** Carga do motor (0..1): quanto do torque disponível está sendo usado. */
export function cargaMotor(v: EstadoVeiculo): number {
  const disponivel = MOTOR.torqueMaxNm * fracaoTorque(v.rpm);
  if (disponivel <= 0) return 0;
  const usado = disponivel * v.acelerador;
  // Patinar não alivia o motor: ele continua entregando torque, só que em vão.
  return Math.min(1, usado / MOTOR.torqueMaxNm + v.patinagem * 0.18);
}

/** Nome legível da marcha, para o HUD. */
export function nomeMarcha(indice: number): string {
  if (indice < INDICE_NEUTRO) return "R";
  if (indice === INDICE_NEUTRO) return "N";
  return String(indice - INDICE_NEUTRO);
}
