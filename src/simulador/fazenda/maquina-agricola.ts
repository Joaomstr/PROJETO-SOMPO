import * as THREE from "three";
import * as CANNON from "cannon-es";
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
import type { ModeloMaquina } from "./maquinas";

const G = 9.80665;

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
  private luzesLigadas = false;
  /** Teto de impulso do freio de serviço pedido pelo operador (N·s por roda). */
  private freioComandadoNs = 0;
  private velocidadeAnterior = new CANNON.Vec3();
  private aceleracaoFiltrada = new THREE.Vector3(0, G, 0);
  private tempoTombado = 0;
  private patinagemAtual = 0;
  private cargaAtual = 0;
  private rpmAtual: number;

  constructor(modelo: ModeloMaquina) {
    super(modelo);
    this.modelo = modelo;
    const esp = modelo.especificacao;
    this.rpmAtual = esp.motor.rpmMinimo;
    this.raioRoda = 0.5;

    /* ---- massa real ---- */
    // O `Vehicle` nasce com 50 kg. A força da suspensão do cannon é
    // multiplicada pela massa do chassi, então sem corrigir isto a máquina
    // afunda no chão e o tombamento nunca acontece na inclinação certa.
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
      // O padrão do cannon são 6 kN — menos que o peso de UMA roda desta
      // máquina. Sem levantar o teto o chassi encosta no chão.
      info.maxSuspensionForce = 1e7;
      info.useCustomSlidingRotationalSpeed = true;
      info.customSlidingRotationalSpeed = -30;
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
    // Força de tração. O `Car` divide por marcha, então este é o valor da 1ª —
    // e é a última marcha que manda no dimensionamento: nela a força cai para
    // `engineForce / maxGears` e ainda precisa vencer a resistência ao
    // rolamento, que num solo agrícola já custa ~0,055 × peso (perto de 1,8 kN
    // num trator de 3,4 t). Com o valor antigo a última marcha empatava com o
    // arrasto e a máquina simplesmente não ganhava velocidade.
    this.engineForce = esp.massaKg * 9;
    this.maxSteerVal = esp.estercoMaxRad;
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
  public override physicsPreStep(body: CANNON.Body, car: Car): void {
    super.physicsPreStep(body, car);

    const esp = this.modelo.especificacao;
    const dt = this.world?.physicsFrameTime ?? 1 / 60;

    for (const info of this.rayCastVehicle.wheelInfos) {
      const contato = info.raycastResult.hitPointWorld;
      const noChao = info.raycastResult.body != null;
      const x = noChao ? contato.x : body.position.x;
      const z = noChao ? contato.z : body.position.z;

      info.frictionSlip = esp.suspensao.atritoBase * atritoEm(x, z);

      /*
       * Resistência ao rolamento: o solo cobra torque só para atravessar.
       * No cannon o freio é um TETO DE IMPULSO, por isso a força vira F·dt.
       *
       * Este valor é ATRIBUÍDO a cada passo, nunca acumulado. A primeira
       * versão fazia `if (info.brake < arrasto) info.brake = arrasto`, e como
       * nada no cannon nem no Sketchbook zera `brake` entre quadros, o campo
       * virava uma catraca: guardava o maior arrasto já visto e nunca descia.
       * O pico vinha do próprio nascimento da máquina — a tela a solta meio
       * metro acima do solo, a suspensão encaixa um transiente de ~44 kN numa
       * roda só, e o trator passava o resto da sessão arrastando 9,6 kN em vez
       * dos 1,8 kN que o solo agrícola cobra. Não era um detalhe: com esse
       * arrasto a 4ª marcha empatava, a máquina perdia velocidade dentro da
       * marcha, o câmbio descia, cada troca custava 0,2 s de força zero e
       * realimentava a perda. Em 30 s de acelerador a fundo o trator fazia
       * 2,5 km/h com 57 subidas e 56 descidas de marcha.
       */
      const arrasto = rolamentoEm(x, z) * info.suspensionForce * dt;
      info.brake = this.freioComandadoNs + arrasto;
    }

    /* ---- água ---- */
    const fundo = body.position.y - esp.alturaCgM;
    const dentroDagua = distanciaAguaM(body.position.x, body.position.z) <= 0.5;
    const submerso = dentroDagua ? Math.max(0, NIVEL_AGUA - fundo) : 0;
    if (submerso > 0) {
      // Empuxo parcial e arrasto: a máquina não boia, ela perde o chão.
      const fracao = Math.min(1, submerso / 1.6);
      body.applyForce(
        new CANNON.Vec3(0, esp.massaKg * G * 0.55 * fracao, 0),
        new CANNON.Vec3(0, 0, 0),
      );
      body.linearDamping = 0.01 + fracao * 0.65;
      body.angularDamping = 0.12 + fracao * 0.5;
    } else {
      body.linearDamping = 0.01;
      body.angularDamping = 0.12;
    }
    this.estado.submersoM = submerso;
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

    const angLocal = this.collision.vectorToLocalFrame(
      this.collision.angularVelocity,
      new CANNON.Vec3(),
    );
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

    /* ---- rodas ---- */
    e.rodas.length = 0;
    let piorAderencia = 1;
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
        slip: 1 - Math.min(1, info.skidInfo),
        deriva: 0,
        noChao,
        contatoX: info.raycastResult.hitPointWorld.x,
        contatoY: info.raycastResult.hitPointWorld.y,
        contatoZ: info.raycastResult.hitPointWorld.z,
        atrito: info.frictionSlip / Math.max(0.001, esp.suspensao.atritoBase),
        giro: info.rotation,
      });
      if (roda.drive === "awd") piorAderencia = Math.min(piorAderencia, info.skidInfo);
    }
    this.patinagemAtual = 1 - piorAderencia;
    e.patinagem = this.patinagemAtual;

    /* ---- motor ---- */
    const emRe = this.speed < -0.15;
    const marchaAtual = emRe ? 0 : this.gear;
    const relacao = emRe ? esp.marchas[0]! : (esp.marchas[this.gear + 1] ?? esp.marchas[2]!);
    const rpmDaRoda =
      (Math.abs(this.speed) / this.raioRoda) * Math.abs(relacao) * (60 / (2 * Math.PI));
    const acelerando = this.actions["throttle"]?.isPressed || this.actions["reverse"]?.isPressed;
    const alvo = Math.max(esp.motor.rpmMinimo + (acelerando ? 350 : 0), rpmDaRoda);
    // O volante do motor tem inércia: a rotação persegue o alvo, não salta.
    this.rpmAtual = THREE.MathUtils.clamp(
      THREE.MathUtils.lerp(this.rpmAtual, alvo, Math.min(1, timeStep * 7)),
      esp.motor.rpmMinimo,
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
      const dv = new CANNON.Vec3();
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
    const q = new CANNON.Quaternion().setFromEuler(0, guinada, 0);
    this.collision.position.set(x, y, z);
    this.collision.interpolatedPosition.set(x, y, z);
    this.collision.quaternion.copy(q);
    this.collision.interpolatedQuaternion.copy(q);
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
