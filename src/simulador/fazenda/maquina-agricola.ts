import * as THREE from "three";
import { Body, Quaternion, Vec3 } from "../sketchbook/physics/motor";
import { Car } from "../sketchbook/vehicles/Car";
import { Vehicle } from "../sketchbook/vehicles/Vehicle";
import type { World } from "../sketchbook/world/World";
import { atritoEm, distanciaAguaM, NIVEL_AGUA, rolamentoEm } from "@/dominio/campo3d/terreno";
import {
  INDICE_NEUTRO,
  criarEstadoVeiculo,
  fracaoTorque,
  type EstadoVeiculo,
} from "@/dominio/campo3d/veiculo";
import { SpringSimulator } from "../sketchbook/physics/spring_simulation/SpringSimulator";
import type { ModeloMaquina } from "./maquinas";

const G = 9.80665;

/**
 * Coeficiente de aderência máximo de um pneu agrícola em piso firme e seco.
 * É o teto do que o solo devolve — acima disso a roda só gira em falso.
 */
const ATRITO_MAX_PNEU = 0.9;

/**
 * Profundidade que a máquina vadeia sem morrer, como fração do raio da roda.
 * Meia roda é o limite prático de um trator sem snorkel: acima disso a água
 * chega à admissão de ar, à embreagem e ao escapamento, e o diesel para.
 */
const PROFUNDIDADE_VADEAVEL = 0.5;

/**
 * Máquina agrícola dirigível — o `Car` do Sketchbook, especializado.
 *
 * POR QUE HERDAR EM VEZ DE REESCREVER
 * O `Car` do Sketchbook já resolve o que é difícil: veículo de raycast com
 * quatro suspensões, esterçamento amortecido por mola com correção de deriva,
 * controle de atitude no ar, troca de marcha com tempo morto, bancos, portas e
 * a entrada e saída do personagem. Nada disso precisa ser refeito. O que falta
 * para o produto é o que esta classe acrescenta:
 *
 *   1. TERRENO. O atrito de cada roda passa a ser lido do solo a cada passo da
 *      física (`atritoEm`). Barro devolve ~18% do que terra firme devolve, e é
 *      isso que faz a roda girar sem a máquina sair do lugar. Atolar deixa de
 *      ser animação e vira consequência.
 *   2. PESO E PORTE. O `Car` nasce com 50 kg e roda de 25 cm. Uma máquina
 *      agrícola tem toneladas, rodas de 78 cm e centro de gravidade alto — e é
 *      exatamente o centro alto que faz TOMBAR numa curva em declive.
 *   3. MOTOR DIESEL. A tabela de marchas vem das relações reais de
 *      transmissão, então a rotação publicada na telemetria é a rotação que o
 *      eixo teria de verdade.
 *   4. TELEMETRIA. A cada quadro a máquina publica um `EstadoVeiculo`, que é o
 *      contrato que `sensores.ts` traduz em leituras de DS18B20, DHT22,
 *      MPU6050 e transdutor de pressão — e daí para o pacote REV J.
 */
export class MaquinaAgricola extends Car {
  readonly estado: EstadoVeiculo = criarEstadoVeiculo();
  readonly modelo: ModeloMaquina;

  /** Posições locais das rodas, guardadas antes de o motor sobrescrevê-las. */
  private ancoras: THREE.Vector3[] = [];
  private raioRoda: number;
  private implementoLigado = false;
  /** Bloqueio remoto (corte de ignição pela plataforma): motor morto até liberar. */
  private bloqueado = false;
  private luzesLigadas = false;
  /** Teto de impulso do freio de serviço pedido pelo operador (N·s por roda). */
  private freioComandadoNs = 0;
  private velocidadeAnterior = new Vec3();
  private aceleracaoFiltrada = new THREE.Vector3(0, G, 0);
  private tempoTombado = 0;
  private patinagemAtual = 0;
  private cargaAtual = 0;
  private rpmAtual: number;
  /** Arrasto do solo aplicado ao chassi no ultimo passo (N). */
  arrastoDoSoloN = 0;
  /** Motor parado por agua na admissao. */
  motorAfogado = false;

  constructor(modelo: ModeloMaquina) {
    super(modelo);
    this.modelo = modelo;
    const esp = modelo.especificacao;
    this.rpmAtual = esp.motor.rpmMinimo;
    this.raioRoda = 0.5;

    /* ---- massa real ---- */
    // O `Vehicle` nasce com 50 kg. A força da suspensão do veículo de raycast
    // é multiplicada pela massa do chassi — no Bullet, no motor anterior e no
    // Rapier igualmente (medido) —, então sem corrigir isto a máquina afunda
    // no chão e o tombamento nunca acontece na inclinação certa.
    this.collision.mass = esp.massaKg;
    this.collision.updateMassProperties();
    this.collision.angularDamping = 0.12;
    this.collision.linearDamping = 0.01;
    this.collision.allowSleep = false;

    /* ---- suspensão e rodas ---- */
    const s = esp.suspensao;
    for (let i = 0; i < this.wheels.length; i++) {
      const roda = this.wheels[i]!;
      const info = this.rayCastVehicle.wheelInfos[roda.rayCastWheelInfoIndex]!;
      this.ancoras.push(roda.position.clone());

      // O raio sai do próprio desenho: a roda é a maior dimensão da malha.
      const caixa = new THREE.Box3().setFromObject(roda.wheelObject);
      const raio = Math.max(caixa.max.y - caixa.min.y, caixa.max.z - caixa.min.z) / 2;
      this.raioRoda = Math.max(this.raioRoda, raio);

      info.radius = raio;
      info.suspensionStiffness = s.rigidez;
      info.suspensionRestLength = s.cursoRepouso;
      info.maxSuspensionTravel = s.cursoMax;
      info.dampingCompression = s.amortCompressao;
      info.dampingRelaxation = s.amortRelaxamento;
      info.frictionSlip = s.atritoBase;
      info.rollInfluence = s.influenciaRolagem;
      // O padrão do motor de raycast são 6 kN — menos que o peso de UMA roda
      // desta máquina. Sem levantar o teto o chassi encosta no chão.
      info.maxSuspensionForce = 1e7;
      // O ponto de ancoragem tem que ficar acima do centro da roda pelo curso
      // de repouso; o valor fixo do Sketchbook era para um carro pequeno.
      info.chassisConnectionPointLocal.set(
        roda.position.x,
        roda.position.y + s.cursoRepouso,
        roda.position.z,
      );
    }

    /* ---- transmissão diesel ---- */
    // Velocidade máxima de cada marcha, deduzida da relação real: na rotação
    // de potência, v = ω_motor / relação × raio.
    const omegaPotencia = (esp.motor.rpmPotenciaMax * 2 * Math.PI) / 60;
    const velocidadeDe = (relacao: number) =>
      relacao === 0 ? 0 : (omegaPotencia / Math.abs(relacao)) * this.raioRoda;

    const tabela: { [marcha: string]: number } = { R: -velocidadeDe(esp.marchas[0]!), "0": 0 };
    for (let i = 2; i < esp.marchas.length; i++) {
      tabela[String(i - 1)] = velocidadeDe(esp.marchas[i]!);
    }
    this.gearsMaxSpeeds = tabela;
    this.maxGears = esp.marchas.length - 2;

    /* ---- força de tração ---- */
    /*
     * O `Car` divide a força pela marcha, então este número é o da 1ª. Ele
     * deixou de ser um múltiplo arbitrário da massa (`massaKg × 9`) e passou a
     * sair das duas coisas que de fato limitam um trator:
     *
     *   TORQUE — o que o motor entrega na roda na primeira relação:
     *            τ_motor × relação ÷ raio da roda.
     *   ADERÊNCIA — o que o pneu consegue transmitir ao solo antes de girar em
     *            falso: μ × peso. Nenhuma máquina puxa mais do que isso, por
     *            mais motor que tenha; é justamente por isso que trator leva
     *            lastro e roda com pneu largo.
     *
     * Em todas as máquinas do catálogo é a ADERÊNCIA que manda (o trator de
     * 75 cv teria 64 kN de torque na 1ª contra 30 kN de aderência), o que
     * mantém a calibração praticamente onde estava — mas agora por um motivo
     * físico, e não por um fator de ajuste.
     */
    const forcaDeTorque = (esp.motor.torqueMaxNm * Math.abs(esp.marchas[2] ?? 100)) / this.raioRoda;
    const forcaDeAderencia = esp.massaKg * G * ATRITO_MAX_PNEU;
    this.engineForce = Math.min(forcaDeTorque, forcaDeAderencia);

    /* ---- direção ---- */
    this.maxSteerVal = esp.estercoMaxRad;
    /*
     * Máquina agrícola não vira como carro. Duas mudanças, ambas para o lado
     * de menos agilidade:
     *
     *  - a mola do esterçamento fica MAIS PESADA e MAIS AMORTECIDA (o `Car`
     *    usa massa 10 / amortecimento 0,6). Direção hidrostática de trator
     *    leva perto de meio segundo entre o comando e a roda no ângulo, não
     *    dois décimos;
     *  - o esterço encolhe MAIS DEPRESSA com a velocidade. O `Car` corta o
     *    ângulo por `velocidade × 0,3`; aqui o fator é maior, então em
     *    velocidade de transporte sobra uma fração do ângulo de manobra. É o
     *    que impede a máquina de 3,4 t com centro de gravidade alto de fazer
     *    uma curva de 35° a 30 km/h — que, na vida real, é como ela tomba.
     */
    this.steeringSimulator = new SpringSimulator(60, 22, 0.78);
    this.fatorEstercoVelocidade = 0.55;

    /* ---- histerese do câmbio ---- */
    /*
     * O `Car` reduz assim que a marcha fica 20 % "longa" para a velocidade
     * (`limiteReducao = 1,2`). Isso é apertado demais para uma máquina pesada
     * sob carga, e a conta mostra por quê: quando a máquina sobe de marcha,
     * ela está por definição na velocidade de topo da marcha anterior — o que
     * dá exatamente 1,0 na marcha nova. Aí vêm os 0,2 s de troca, em que a
     * força é ZERO; numa rampa de 17° a gravidade tira 0,6 m/s nesse intervalo,
     * o fator passa de 1,2 e o câmbio reduz. Reduzir custa outros 0,2 s de
     * força zero, e o ciclo se realimenta: medido, o trator ficava preso a
     * 3,5 km/h na encosta, subindo e descendo de marcha indefinidamente.
     *
     * Com 2,2 a marcha só cai quando a velocidade realmente desabou, que é
     * como um trator é dirigido: segura a marcha e deixa o motor "puxar
     * embaixo" em vez de caçar relação.
     */
    this.limiteReducao = 1.8;
  }

  /* ------------------------------------------------------------------ */
  /* Física                                                             */
  /* ------------------------------------------------------------------ */

  /**
   * Freio de serviço — guardado aqui, aplicado no passo da física.
   *
   * Duas coisas precisavam mudar em relação ao que o `Car` faz.
   *
   * O FILTRO. O carro de demonstração do Sketchbook freia com
   * `setBrake(força, "rwd")`, porque ele tem tração traseira. Aqui nenhuma
   * roda é `rwd`: o catálogo marca cada roda como `awd` (motriz) ou `none`.
   * O filtro não casava com nenhuma roda de nenhuma máquina, então o pedal
   * não chegava a lugar algum — enquanto `update()` seguia publicando
   * `freio: 1` e `travado: true` na telemetria. O pacote REV J afirmava uma
   * frenagem que a física nunca viu. O filtro é ignorado de propósito: o
   * freio de uma máquina agrícola age nas rodas do eixo motriz, que são
   * exatamente as que interessam aqui.
   *
   * O DESTINO. O valor não vai direto para `wheelInfos`, porque
   * `physicsPreStep` reescreve `brake` a cada passo para cobrar a resistência
   * ao rolamento. Guardar o comando e somá-lo lá é o que faz as duas coisas
   * conviverem: o solo cobra sempre, o operador cobra quando pisa.
   */
  public override setBrake(forca: number, _filtroTracao?: string): void {
    this.freioComandadoNs = forca;
  }

  /**
   * Antes de cada passo: o solo decide quanta força a roda consegue devolver.
   *
   * É o gancho que o Sketchbook já usava para o esterçamento; aqui ele ganha o
   * terreno. Sem isso, lama e terra firme seriam a mesma coisa.
   */
  public override physicsPreStep(body: Body, car: Car): void {
    super.physicsPreStep(body, car);

    const esp = this.modelo.especificacao;
    const dt = this.world?.physicsFrameTime ?? 1 / 60;
    let arrastoSobTracaoN = 0;

    /* ---- água ---- */
    const fundo = body.position.y - esp.alturaCgM;
    const dentroDagua = distanciaAguaM(body.position.x, body.position.z) <= 0.5;
    const submerso = dentroDagua ? Math.max(0, NIVEL_AGUA - fundo) : 0;
    /*
     * MOTOR AFOGADO. Faltava a consequência mais óbvia de entrar na água: o
     * motor MORRE. Um diesel aspira ar por uma tomada baixa; passada a meia
     * roda, entra água no lugar de ar e o motor para — não desacelera, para.
     * Sem isso o modelo produzia a cena que a bancada flagrou: o trator
     * descendo o leito do córrego a 9 km/h com 6,7 m de água por cima,
     * trocando marcha normalmente.
     */
    this.motorAfogado = submerso > this.raioRoda * PROFUNDIDADE_VADEAVEL;

    for (const info of this.rayCastVehicle.wheelInfos) {
      const contato = info.raycastResult.hitPointWorld;
      const noChao = info.raycastResult.body != null;
      const x = noChao ? contato.x : body.position.x;
      const z = noChao ? contato.z : body.position.z;

      info.frictionSlip = esp.suspensao.atritoBase * atritoEm(x, z);

      /*
       * Resistência ao rolamento: o solo cobra torque só para atravessar.
       *
       * O freio é um TETO DE IMPULSO, por isso a força vira F·dt. Isso não
       * mudou com o Rapier — a documentação dele diz "maximum amount of
       * braking impulse", e a medição confirmou: é a mesma grandeza do Bullet
       * e do motor anterior, N·s por roda e por passo.
       *
       * Este valor é ATRIBUÍDO a cada passo, nunca acumulado. A primeira
       * versão fazia `if (info.brake < arrasto) info.brake = arrasto`, e como
       * nada no motor de física nem no Sketchbook zera `brake` entre quadros,
       * o campo virava uma catraca: guardava o maior arrasto já visto e nunca
       * descia.
       * O pico vinha do próprio nascimento da máquina — a tela a solta meio
       * metro acima do solo, a suspensão encaixa um transiente de ~44 kN numa
       * roda só, e o trator passava o resto da sessão arrastando 9,6 kN em vez
       * dos 1,8 kN que o solo agrícola cobra. Não era um detalhe: com esse
       * arrasto a 4ª marcha empatava, a máquina perdia velocidade dentro da
       * marcha, o câmbio descia, cada troca custava 0,2 s de força zero e
       * realimentava a perda. Em 30 s de acelerador a fundo o trator fazia
       * 2,5 km/h com 57 subidas e 56 descidas de marcha.
       */
      const arrastoN = rolamentoEm(x, z) * info.suspensionForce;
      info.brake = this.freioComandadoNs + arrastoN * dt;
      if (info.engineForce !== 0) arrastoSobTracaoN += arrastoN;
    }

    /*
     * ---- o solo cobra também quando o motor puxa ----
     *
     * O veículo de raycast do Bullet — e portanto o do motor anterior e o do
     * Rapier — IGNORA o freio da roda enquanto há força de tração nela: ou o
     * motor manda, ou o atrito de rolamento manda, nunca os dois. Consequência
     * prática: a resistência do solo desaparecia exatamente quando ela mais
     * importa, com o acelerador pisado. A várzea encharcada, que cobra cinco
     * vezes o que a estrada cobra, ficava tão barata quanto ela.
     *
     * Isso passava despercebido porque o câmbio, sob carga, trocava de marcha
     * o tempo todo, e nos 0,2 s de cada troca a força de tração é zero — aí o
     * freio voltava a valer. Era um acidente segurando a máquina na lama, não
     * física.
     *
     * A correção aplica o arrasto do solo como uma FORÇA no chassi, contrária
     * ao movimento, só nas rodas que estão tracionando. Sem contagem dupla: a
     * roda que traciona cobra por aqui, a que roda solta cobra pelo freio.
     */
    if (arrastoSobTracaoN > 0) {
      const v = body.velocity;
      const vh = Math.hypot(v.x, v.z);
      if (vh > 0.05) {
        body.applyForce(
          new Vec3((-arrastoSobTracaoN * v.x) / vh, 0, (-arrastoSobTracaoN * v.z) / vh),
        );
      }
    }
    this.arrastoDoSoloN = arrastoSobTracaoN;

    /* ---- empuxo e arrasto da água ---- */
    if (submerso > 0) {
      // Empuxo parcial e arrasto: a máquina não boia, ela perde o chão.
      const fracao = Math.min(1, submerso / 1.6);
      body.applyForce(new Vec3(0, esp.massaKg * G * 0.55 * fracao, 0), new Vec3(0, 0, 0));
      body.linearDamping = 0.01 + fracao * 0.65;
      body.angularDamping = 0.12 + fracao * 0.5;
    } else {
      body.linearDamping = 0.01;
      body.angularDamping = 0.12;
    }
    this.estado.submersoM = submerso;

    // Motor morto e marcha engatada travam a transmissão: a roda não gira, e a
    // máquina fica onde parou. Sem isto ela escorregava leito abaixo por
    // minutos a fio — o veículo de raycast não tem atrito ESTÁTICO, então uma
    // roda solta desce qualquer rampa se ninguém a segurar.
    if (this.motorAfogado) {
      for (const info of this.rayCastVehicle.wheelInfos) {
        info.engineForce = 0;
        info.brake = Math.max(info.brake, info.suspensionForce * info.frictionSlip * dt);
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Quadro                                                             */
  /* ------------------------------------------------------------------ */

  public override update(timeStep: number): void {
    super.update(timeStep);

    const esp = this.modelo.especificacao;
    const e = this.estado;

    /* ---- pose ---- */
    const q = this.quaternion;
    const euler = new THREE.Euler().setFromQuaternion(q, "YXZ");
    e.guinada = euler.y;
    e.arfagem = euler.x;
    e.rolagem = euler.z;

    const angLocal = this.collision.vectorToLocalFrame(this.collision.angularVelocity, new Vec3());
    e.velRolagem = angLocal.z;
    e.velArfagem = angLocal.x;
    e.velGuinada = angLocal.y;

    e.x = this.collision.position.x;
    e.y = this.collision.position.y;
    e.z = this.collision.position.z;
    e.vx = this.collision.velocity.x;
    e.vy = this.collision.velocity.y;
    e.vz = this.collision.velocity.z;
    e.velocidadeFrenteMs = this.speed;

    /*
     * ---- rodas ----
     *
     * PATINAGEM. O motor de raycast anterior publicava `skidInfo` por roda —
     * o fator do Bullet que diz quanto da força pedida ao pneu o solo não
     * conseguiu devolver. O Rapier não expõe esse campo, então a ponte
     * (`physics/motor.ts`) o reconstrói com a mesma conta, a partir da carga
     * vertical, do atrito disponível e do impulso pedido, e publica já
     * invertido em `info.patinagem`: 0 = agarrado, 1 = girando em falso —
     * exatamente a convenção que `veiculo.ts` documenta.
     */
    e.rodas.length = 0;
    let piorPatinagem = 0;
    for (let i = 0; i < this.wheels.length; i++) {
      const roda = this.wheels[i]!;
      const info = this.rayCastVehicle.wheelInfos[roda.rayCastWheelInfoIndex]!;
      const noChao = info.raycastResult.body != null;
      const ancora = this.ancoras[i] ?? new THREE.Vector3();
      e.rodas.push({
        ancoraX: ancora.x,
        ancoraY: ancora.y,
        ancoraZ: ancora.z,
        raioM: info.radius,
        motriz: roda.drive === "awd",
        direcional: roda.steering,
        compressaoM: info.suspensionRestLength - info.suspensionLength,
        velCompressao: -info.suspensionRelativeVelocity,
        cargaN: info.suspensionForce,
        omega: info.deltaRotation / Math.max(1e-6, timeStep),
        slip: Math.min(1, info.patinagem),
        deriva: 0,
        noChao,
        contatoX: info.raycastResult.hitPointWorld.x,
        contatoY: info.raycastResult.hitPointWorld.y,
        contatoZ: info.raycastResult.hitPointWorld.z,
        atrito: info.frictionSlip / Math.max(0.001, esp.suspensao.atritoBase),
        giro: info.rotation,
      });
      if (roda.drive === "awd") piorPatinagem = Math.max(piorPatinagem, info.patinagem);
    }
    this.patinagemAtual = Math.min(1, piorPatinagem);
    e.patinagem = this.patinagemAtual;

    /* ---- motor ---- */
    const emRe = this.speed < -0.15;
    const marchaAtual = emRe ? 0 : this.gear;
    const relacao = emRe ? esp.marchas[0]! : (esp.marchas[this.gear + 1] ?? esp.marchas[2]!);
    const rpmDaRoda =
      (Math.abs(this.speed) / this.raioRoda) * Math.abs(relacao) * (60 / (2 * Math.PI));
    // Com o motor afogado o acelerador não chega a lugar nenhum: é o que a
    // telemetria tem que dizer, senão o pacote REV J afirma um motor que
    // parou de existir. O bloqueio remoto (corte de ignição pela plataforma)
    // mata o motor do mesmo jeito — é o relé que a placa física ainda não tem.
    const motorMorto = this.motorAfogado || this.bloqueado;
    const acelerando =
      !motorMorto && (this.actions["throttle"]?.isPressed || this.actions["reverse"]?.isPressed);
    const alvo = motorMorto ? 0 : Math.max(esp.motor.rpmMinimo + (acelerando ? 350 : 0), rpmDaRoda);
    // O volante do motor tem inércia: a rotação persegue o alvo, não salta.
    this.rpmAtual = THREE.MathUtils.clamp(
      THREE.MathUtils.lerp(this.rpmAtual, alvo, Math.min(1, timeStep * 7)),
      motorMorto ? 0 : esp.motor.rpmMinimo,
      esp.motor.rpmCorte,
    );
    e.rpm = this.rpmAtual;

    const parado = Math.abs(this.speed) < 0.35;
    e.marcha = emRe ? 0 : parado && !acelerando ? INDICE_NEUTRO : INDICE_NEUTRO + marchaAtual;
    e.acelerador = acelerando ? 1 : 0;
    e.freio = this.actions["brake"]?.isPressed ? 1 : 0;
    e.travado = this.actions["brake"]?.isPressed ?? false;
    e.esterco = this.steeringSimulator.position;
    e.implemento = this.implementoLigado;

    const torqueDisponivel = fracaoTorque(this.rpmAtual, esp.motor);
    this.cargaAtual =
      Math.min(
        1,
        (acelerando ? torqueDisponivel : 0.08) +
          (this.implementoLigado ? esp.cargaImplemento : 0) +
          this.patinagemAtual * 0.18,
      ) * (acelerando || this.implementoLigado ? 1 : 0.35);
    e.carga = this.cargaAtual;

    /* ---- acelerômetro ---- */
    // Força específica: aceleração do corpo MENOS gravidade, no referencial do
    // chassi. É o que um MPU6050 devolve — em repouso marca +1 g, não zero.
    if (timeStep > 1e-5) {
      const dv = new Vec3();
      this.collision.velocity.vsub(this.velocidadeAnterior, dv);
      const especifica = new THREE.Vector3(
        dv.x / timeStep,
        dv.y / timeStep + G,
        dv.z / timeStep,
      ).applyQuaternion(q.clone().invert());
      // Filtro de 1ª ordem: o raycast entrega degraus, o sensor real integra.
      this.aceleracaoFiltrada.lerp(especifica, Math.min(1, timeStep / 0.05));
    }
    this.velocidadeAnterior.copy(this.collision.velocity);
    e.acelLocalX = this.aceleracaoFiltrada.x;
    e.acelLocalY = this.aceleracaoFiltrada.y;
    e.acelLocalZ = this.aceleracaoFiltrada.z;

    /* ---- tombamento ---- */
    const cima = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    if (cima.y < 0.28) this.tempoTombado += timeStep;
    else this.tempoTombado = 0;
    e.tombado = this.tempoTombado > 0.7;

    e.horimetroH += timeStep / 3600;

    /* ---- peças animadas ---- */
    const fracaoRpm =
      (this.rpmAtual - esp.motor.rpmMinimo) / (esp.motor.rpmCorte - esp.motor.rpmMinimo);
    for (const peca of this.modelo.giratorias) {
      if (peca.comImplemento && !this.implementoLigado) continue;
      const rpm = peca.rpm * (peca.comImplemento ? 1 : 0.35 + fracaoRpm);
      peca.objeto.rotation[peca.eixo] += (rpm / 60) * Math.PI * 2 * timeStep;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Teclado                                                            */
  /* ------------------------------------------------------------------ */

  /**
   * F engata e desengata o implemento — não desce da máquina.
   *
   * No Sketchbook, F é `exitVehicle`: o personagem sai pela porta com uma
   * animação que depende de portas e pontos de entrada exportados do Blender.
   * As máquinas daqui são montadas em código e não têm porta, e a saída
   * derrubava o laço de quadro inteiro — a tela congelava.
   *
   * A saída a pé não é o produto: o que este simulador precisa demonstrar é a
   * máquina trabalhando e a placa medindo. Então F passa a fazer o que a
   * própria interface já anuncia — engatar a tomada de força — e o caminho que
   * quebrava deixa de existir em vez de ficar escondido atrás de um try.
   */
  public override handleKeyboardEvent(event: KeyboardEvent, code: string, pressed: boolean): void {
    if (code === "KeyF") {
      if (pressed && !event.repeat) this.definirImplemento(!this.implementoLigado);
      return;
    }
    super.handleKeyboardEvent(event, code, pressed);
  }

  /* ------------------------------------------------------------------ */
  /* Comandos de tela                                                   */
  /* ------------------------------------------------------------------ */

  definirImplemento(ligado: boolean): void {
    this.implementoLigado = ligado;
  }

  /** Corte de ignição vindo da plataforma — o que o relé da placa faria. */
  definirBloqueio(ativo: boolean): void {
    this.bloqueado = ativo;
  }

  get bloqueadoRemotamente(): boolean {
    return this.bloqueado;
  }

  definirLuzes(ligadas: boolean): void {
    if (this.luzesLigadas === ligadas) return;
    this.luzesLigadas = ligadas;
    for (const farol of this.modelo.farois) {
      const mat = farol.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = ligadas ? 2.4 : 0;
    }
  }

  /** Recoloca a máquina em pé num ponto do campo. */
  reposicionar(x: number, y: number, z: number, guinada = 0): void {
    const q = new Quaternion().setFromEuler(0, guinada, 0);
    this.collision.position.set(x, y, z);
    // A pose de desenho é interpolada entre dois passos. Sem reescrever também
    // o passo ANTERIOR, o primeiro quadro depois do reposicionamento sai a
    // meio caminho entre o ponto novo e o antigo — e é essa pose que a
    // telemetria publica como guinada e inclinação.
    this.collision.previousPosition.set(x, y, z);
    this.collision.interpolatedPosition.set(x, y, z);
    this.collision.quaternion.copy(q);
    this.collision.previousQuaternion.copy(q);
    this.collision.interpolatedQuaternion.copy(q);
    // O `Car` volta a esta pose quando se vê de rodas para o ar e parado; se
    // ela ficasse na do nascimento, desvirar também giraria a máquina.
    this.collision.initQuaternion.copy(q);
    this.collision.velocity.setZero();
    this.collision.angularVelocity.setZero();
    this.collision.force.setZero();
    this.collision.torque.setZero();
    this.tempoTombado = 0;
    this.gear = 1;
    this.freioComandadoNs = 0;
    this.rpmAtual = this.modelo.especificacao.motor.rpmMinimo;
    for (let i = 0; i < this.rayCastVehicle.wheelInfos.length; i++) {
      this.rayCastVehicle.applyEngineForce(0, i);
      this.rayCastVehicle.setBrake(0, i);
      this.rayCastVehicle.setSteeringValue(0, i);
    }
  }

  /** Solta acelerador e direção — usado ao pausar. */
  soltarComandos(): void {
    this.resetControls();
  }

  public override addToWorld(world: World): void {
    super.addToWorld(world);
    // As peças montadas em código usam material padrão; sem registrar na
    // cascata de sombras elas ficariam sem sombra e denunciariam o truque.
    this.registrarSombras(world);
  }

  private registrarSombras(world: World): void {
    const registrado = new Set<THREE.Material>();
    const registrar = (raiz: THREE.Object3D) => {
      raiz.traverse((filho) => {
        const malha = filho as THREE.Mesh;
        if (!malha.isMesh) return;
        malha.castShadow = true;
        malha.receiveShadow = true;
        const mats = Array.isArray(malha.material) ? malha.material : [malha.material];
        for (const mat of mats) {
          if (!mat || registrado.has(mat)) continue;
          registrado.add(mat);
          world.sky.csm.setupMaterial(mat);
        }
      });
    };
    registrar(this);
    for (const roda of this.wheels) registrar(roda.wheelObject);
  }
}

// Reexportado para deixar explícito de onde a herança vem.
export { Vehicle };
