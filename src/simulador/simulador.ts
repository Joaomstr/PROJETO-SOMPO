/**
 * Montagem do simulador: junta o motor do Sketchbook, a fazenda e a máquina.
 *
 * É esta classe que a interface React conhece. Ela existe para que nenhum
 * componente de tela precise falar com o three.js, com o motor de física ou
 * com o mundo do Sketchbook: a tela manda "troca para a colheitadeira", "põe
 * 16h", "chove 60%" e lê o estado do veículo. Todo o resto — laço, física,
 * câmera, carregamento do personagem, descarte — fica aqui.
 *
 * A montagem é ASSÍNCRONA: `Simulador.criar()` espera o Rapier (WebAssembly)
 * antes de existir qualquer corpo rígido. Veja `src/simulador/fisica.ts`.
 */

import * as THREE from "three";
import { World } from "./sketchbook/world/World";
import { Character } from "./sketchbook/characters/Character";
import { LoadingManager } from "./sketchbook/core/LoadingManager";
import { UIManager } from "./sketchbook/core/UIManager";
import type { IUpdatable } from "./sketchbook/interfaces/IUpdatable";
import { MaquinaAgricola } from "./fazenda/maquina-agricola";
import { Chuva, construirFazenda, type Fazenda } from "./fazenda/cenario";
import { CATALOGO_MAQUINAS, montarMaquina } from "./fazenda/maquinas";
import { alturaEm, aoTrocarGrade, PARTIDA } from "@/dominio/campo3d/terreno";
import { aoTrocarQuarteirao } from "@/dominio/campo3d/urbano";
import { garantirFisica } from "./fisica";
import type { EstadoVeiculo } from "@/dominio/campo3d/veiculo";

export { CATALOGO_MAQUINAS };
export { UIManager };

export type ModoCamera = "perseguicao" | "cabine" | "orbital" | "cinematica";

/**
 * Rumo em que a maquina nasce, em radianos.
 *
 * Zero aponta o nariz para +Z — a estrada de servico que sai da sede para o
 * talhao. O valor anterior era pi, ou seja, de frente para o barracao a 22 m:
 * bastava segurar W para bater na parede. Isso passava despercebido porque o
 * motor antigo, ao assentar a maquina no ar, colava a atitude dela na de
 * NASCIMENTO do corpo (sempre rumo zero) e jogava fora o rumo pedido. Agora o
 * rumo pedido e respeitado de verdade, entao ele precisa estar certo.
 */
const RUMO_PARTIDA = 0;

/** Onde fica o modelo do operador. Copiado do pacote original do Sketchbook. */
const CAMINHO_OPERADOR = "/simulador/boxman.glb";

export interface OpcoesSimulador {
  container: HTMLElement;
  /** Identificador do catálogo (`trator`, `colheitadeira`, ...). */
  maquina: string;
  /** Chamado periodicamente com o estado vivo — não clone, apenas leia. */
  aoAmostrar: (estado: EstadoVeiculo) => void;
}

/* ------------------------------------------------------------------ */
/* Câmera                                                             */
/* ------------------------------------------------------------------ */

/**
 * Aplica o modo de câmera escolhido na tela.
 *
 * O `CameraOperator` do Sketchbook é uma órbita amortecida em torno de um
 * alvo, e quem move o alvo é o personagem (ou o veículo que ele dirige). O que
 * falta é a DISTÂNCIA: o carro do Sketchbook cabe em 3 m de raio, uma
 * colheitadeira de 7 m não. Este atualizável só empurra o raio certo para cada
 * modo, e gira a câmera devagar no modo cinemática.
 */
class ControleCamera implements IUpdatable {
  updateOrder = 20;
  modo: ModoCamera = "perseguicao";
  private angulo = 0;

  constructor(
    private readonly world: World,
    private readonly obterMaquina: () => MaquinaAgricola | null,
  ) {}

  update(_passo: number, semEscala: number): void {
    const maquina = this.obterMaquina();
    if (!maquina) return;
    const op = this.world.cameraOperator;

    if (this.modo === "cabine") {
      op.followMode = false;
      return; // o próprio veículo põe o alvo no olho do operador
    }

    // Afasta com a velocidade e com o porte: dá tempo de ver o obstáculo.
    const porte = maquina.modelo.especificacao.alturaCgM;
    const base = 7 + porte * 3;
    const alvo = base + Math.min(8, Math.abs(maquina.speed) * 0.6);

    if (this.modo === "cinematica") {
      this.angulo += semEscala * 5;
      op.followMode = false;
      op.theta = this.angulo % 360;
      op.phi = 16 + Math.sin(this.angulo * 0.02) * 8;
      op.setRadius(alvo * 1.7);
      return;
    }

    op.followMode = false;
    op.setRadius(this.modo === "orbital" ? alvo * 1.35 : alvo);
  }
}

/* ------------------------------------------------------------------ */
/* Fachada                                                             */
/* ------------------------------------------------------------------ */

export class Simulador {
  readonly world: World;

  private fazenda: Fazenda;
  private maquina: MaquinaAgricola | null = null;
  private personagem: Character | null = null;
  private chuva: Chuva;
  private controleCamera: ControleCamera;
  private opcoes: OpcoesSimulador;
  private implementoLigado = false;
  /** Bloqueio remoto recebido na resposta da telemetria: sobrevive à troca de máquina. */
  private bloqueio = false;
  private hora = 14;
  private relogioAmostra = 0;
  private destruido = false;
  private cancelarTrocaGrade: (() => void) | null = null;
  private cancelarTrocaQuarteirao: (() => void) | null = null;

  /**
   * Fabrica do simulador.
   *
   * O construtor deixou de ser publico porque o motor de fisica agora e
   * WebAssembly: ninguem pode criar um `World` antes de o Rapier estar
   * carregado. Concentrar a espera aqui e o que garante que nao existe
   * caminho de codigo capaz de montar a cena cedo demais — e o `await` fica
   * num lugar so, em vez de espalhado por cada chamador.
   */
  static async criar(opcoes: OpcoesSimulador): Promise<Simulador> {
    await garantirFisica();
    return new Simulador(opcoes);
  }

  private constructor(opcoes: OpcoesSimulador) {
    this.opcoes = opcoes;

    // Sem caminho de cenário: a fazenda é construída em código, não carregada.
    this.world = new World(opcoes.container);
    this.world.params.Pointer_Lock = true;

    this.fazenda = construirFazenda(this.world);

    // Grade trocada ao vivo (upload de MDE ou do CAR): reconstrói a malha e o
    // collider do terreno e devolve a máquina à partida do relevo novo — sem
    // recriar o mundo nem recarregar a página. É o que faz o botão "Mudar
    // para gêmeo" surtir efeito na cena, não só nos números.
    this.cancelarTrocaGrade = aoTrocarGrade(() => {
      if (this.destruido) return;
      this.fazenda.reconstruirTerreno();
      this.maquina?.spawnPoint.position.set(PARTIDA.x, alturaEm(PARTIDA.x, PARTIDA.z), PARTIDA.z);
      this.voltarASede();
    });

    // Recorte urbano trocado ao vivo (area selecionada no mapa do /gemeo):
    // refaz so o quarteirao. Nao devolve a maquina a partida como a troca de
    // grade faz — o relevo continua o mesmo, e teletransportar quem esta
    // dirigindo porque a rua chegou seria gratuito.
    this.cancelarTrocaQuarteirao = aoTrocarQuarteirao(() => {
      if (this.destruido) return;
      this.fazenda.reconstruirCidade();
    });

    this.chuva = new Chuva(this.world.camera);
    this.world.graphicsWorld.add(this.chuva.pontos);
    this.world.registerUpdatable(this.chuva);

    this.controleCamera = new ControleCamera(this.world, () => this.maquina);
    this.world.registerUpdatable(this.controleCamera);

    // Amostragem para a interface, a 12 Hz.
    this.world.registerUpdatable({
      updateOrder: 30,
      update: (passo: number) => this.aposQuadro(passo),
    });

    this.definirHora(14);
    this.criarMaquina(opcoes.maquina);
    this.carregarOperador();
  }

  /* ---------------- máquina e operador ---------------- */

  private criarMaquina(id: string): MaquinaAgricola {
    const modelo = montarMaquina(id);
    const maquina = new MaquinaAgricola(modelo);

    // Ponto de nascimento: usado pelo respawn do próprio Sketchbook quando a
    // máquina sai dos limites do campo.
    const marco = new THREE.Object3D();
    marco.position.set(PARTIDA.x, alturaEm(PARTIDA.x, PARTIDA.z), PARTIDA.z);
    this.world.graphicsWorld.add(marco);
    maquina.spawnPoint = marco;

    this.world.add(maquina);
    maquina.reposicionar(
      PARTIDA.x,
      alturaEm(PARTIDA.x, PARTIDA.z) + modelo.especificacao.alturaCgM + 0.5,
      PARTIDA.z,
      RUMO_PARTIDA,
    );
    maquina.definirImplemento(this.implementoLigado);
    maquina.definirBloqueio(this.bloqueio);
    maquina.definirLuzes(this.hora < 6.6 || this.hora > 17.6);

    this.maquina = maquina;
    return maquina;
  }

  /**
   * Traz o operador e o senta na máquina.
   *
   * É o personagem do Sketchbook, com o mesmo esqueleto e as mesmas animações
   * do pacote original — inclusive o estado de dirigir. Sentar nele já no
   * início é o que faz a cena abrir dirigível; a tecla F desce da máquina e o
   * operador passa a andar a pé pelo campo.
   */
  private carregarOperador(): void {
    const carregador = new LoadingManager(this.world);
    carregador.onFinishedCallback = () => {
      this.world.setTimeScale(1);
      UIManager.reportReady();
    };
    carregador.loadGLTF(CAMINHO_OPERADOR, (modelo: unknown) => {
      if (this.destruido || !this.maquina) return;
      const operador = new Character(modelo);
      this.world.add(operador);
      operador.teleportToVehicle(this.maquina, this.maquina.seats[0]!);
      operador.takeControl();
      this.personagem = operador;
    });
  }

  trocarMaquina(id: string): void {
    if (!this.maquina || this.maquina.modelo.especificacao.id === id) return;

    const x = this.maquina.collision.position.x;
    const z = this.maquina.collision.position.z;
    const guinada = new THREE.Euler().setFromQuaternion(this.maquina.quaternion, "YXZ").y;
    const tinhaOperador = this.personagem?.controlledObject === this.maquina;

    this.world.remove(this.maquina);
    const nova = this.criarMaquina(id);
    nova.reposicionar(x, alturaEm(x, z) + nova.modelo.especificacao.alturaCgM + 0.5, z, guinada);

    if (tinhaOperador && this.personagem) {
      this.personagem.teleportToVehicle(nova, nova.seats[0]!);
      this.personagem.takeControl();
    }
  }

  get especificacao() {
    return this.maquina?.modelo.especificacao ?? montarMaquina("trator").especificacao;
  }

  get estado(): EstadoVeiculo | null {
    return this.maquina?.estado ?? null;
  }

  voltarASede(): void {
    if (!this.maquina) return;
    const alturaCg = this.maquina.modelo.especificacao.alturaCgM;
    this.maquina.reposicionar(
      PARTIDA.x,
      alturaEm(PARTIDA.x, PARTIDA.z) + alturaCg + 0.5,
      PARTIDA.z,
      RUMO_PARTIDA,
    );
  }

  /* ---------------- ambiente ---------------- */

  definirCamera(modo: ModoCamera): void {
    this.controleCamera.modo = modo;
    this.maquina?.setFirstPersonView(modo === "cabine");
  }

  /**
   * Hora do dia (0..24) traduzida em elevação e azimute do sol.
   * Nasce às 6h, pino às 12h, põe às 18h.
   */
  definirHora(hora: number): void {
    this.hora = hora;
    const t = (hora - 6) / 12;
    this.world.sky.phi = Math.max(-6, Math.sin(Math.PI * t) * 68);
    this.world.sky.theta = 95 + t * 170;
    this.maquina?.definirLuzes(hora < 6.6 || hora > 17.6);
  }

  /** Exposicao da cena. 1 = a iluminacao original do Sketchbook. */
  definirBrilho(brilho: number): void {
    this.world.sky.brilho = brilho;
  }

  definirChuva(chuva: number): void {
    this.world.sky.rain = chuva;
    this.chuva.definirIntensidade(chuva);
  }

  definirImplemento(ligado: boolean): void {
    this.implementoLigado = ligado;
    this.maquina?.definirImplemento(ligado);
  }

  /**
   * Bloqueio remoto: a plataforma mandou desligar (ou ligar) na resposta de um
   * pacote de telemetria. É o simulador fazendo o papel do relé de ignição que
   * a placa física ainda não tem — o motor morre, o acelerador não responde.
   */
  definirBloqueio(ativo: boolean): void {
    this.bloqueio = ativo;
    this.maquina?.definirBloqueio(ativo);
  }

  pausar(pausado: boolean): void {
    if (pausado) {
      this.maquina?.soltarComandos();
      this.world.pause();
    } else {
      this.world.start();
    }
  }

  /**
   * Aciona um comando como se a tecla tivesse sido pressionada — é o que faz
   * os botões da tela funcionarem em aparelho de toque, pelo mesmo caminho do
   * teclado, sem duplicar a lógica de nenhum comando.
   */
  pressionar(codigo: string, pressionado: boolean): void {
    this.world.inputManager.pressVirtual(codigo, pressionado);
  }

  destruir(): void {
    this.destruido = true;
    this.cancelarTrocaGrade?.();
    this.cancelarTrocaGrade = null;
    this.cancelarTrocaQuarteirao?.();
    this.cancelarTrocaQuarteirao = null;
    if (this.maquina) this.world.remove(this.maquina);
    if (this.personagem) this.world.remove(this.personagem);
    this.fazenda.descartar();
    this.chuva.descartar();
    this.world.dispose();
    UIManager.reset();
  }

  /* ---------------- por quadro ---------------- */

  private aposQuadro(passo: number): void {
    if (!this.maquina) return;
    // A tela não precisa de 60 amostras por segundo: 12 bastam e evitam
    // redesenhar o React inteiro a cada quadro.
    this.relogioAmostra += passo;
    if (this.relogioAmostra >= 1 / 12) {
      this.relogioAmostra = 0;
      this.opcoes.aoAmostrar(this.maquina.estado);
    }
  }
}
