/**
 * Bancada de ensaio: roda o simulador DE VERDADE, sem navegador.
 *
 * POR QUE ISTO EXISTE
 * A física do campo 3D não é nossa: é o motor portado do Sketchbook (three.js
 * + Rapier) dirigindo uma `MaquinaAgricola` sobre a fazenda de `cenario.ts`.
 * Um banco de provas que reimplementasse esse laço estaria testando a
 * reimplementação, não o produto — e passaria verde enquanto a telemetria real
 * saía errada. Então a bancada não imita o simulador: ela monta o mesmo mundo,
 * a mesma máquina e o mesmo terreno de colisão que a tela monta, e roda o
 * mesmo laço de quadro.
 *
 * O QUE PRECISOU SER CONTORNADO, E POR QUÊ
 * O `World` do Sketchbook mistura duas coisas no construtor: o desenho
 * (renderizador WebGL, composer, câmera, gerenciador de entrada, observador de
 * redimensionamento) e a física (mundo do Rapier, passo fixo, laço). Sob o Bun
 * não existe WebGL nem `document`, então o construtor é intransponível — mas
 * os MÉTODOS não dependem de nada disso. A bancada cria o objeto com
 * `Object.create(World.prototype)`, o que produz um `World` legítimo com todos
 * os métodos reais e nenhum construtor executado, e preenche à mão apenas os
 * campos que o caminho da física lê. Consequência prática: `update`,
 * `updatePhysics`, `add` e o respawn por fora de limites rodam aqui EXATAMENTE
 * como rodam em produção, sem uma linha duplicada. Se alguém mudar o laço de
 * física, a bancada muda junto — que é o ponto.
 *
 * O que NÃO é exercitado aqui é só o que depende de pixel: sombras, pós-
 * processamento, câmera e entrada de teclado. Os comandos entram por
 * `triggerAction`, que é o mesmo método que o teclado chama.
 *
 * A CRIAÇÃO É ASSÍNCRONA, e não é escolha: o Rapier é WebAssembly e precisa
 * de `await garantirFisica()` antes de qualquer corpo existir. É a mesma
 * espera que a tela faz em `Simulador.criar`.
 */

import * as THREE from "three";
import { World } from "../src/simulador/sketchbook/world/World";
import { MundoFisico, Vec3 } from "../src/simulador/sketchbook/physics/motor";
import { garantirFisica } from "../src/simulador/fisica";
import { construirFazenda, type Fazenda } from "../src/simulador/fazenda/cenario";
import { MaquinaAgricola } from "../src/simulador/fazenda/maquina-agricola";
import { montarMaquina } from "../src/simulador/fazenda/maquinas";
import { alturaEm, PARTIDA } from "../src/dominio/campo3d/terreno";
import type { EstadoVeiculo } from "../src/dominio/campo3d/veiculo";

/**
 * O `Ocean` dimensiona o shader da água por `window.innerWidth`. É a única
 * coisa fora do canvas que o caminho da física atravessa, e ela só lê medidas.
 * Um objeto com as medidas basta — nada aqui finge ser um navegador.
 */
if (typeof (globalThis as { window?: unknown }).window === "undefined") {
  (globalThis as { window?: unknown }).window = {
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1,
  };
}

/** Passo do laço, igual ao de produção (`physicsFrameRate = 60`). */
export const PASSO_S = 1 / 60;

/**
 * Comandos do operador, nos nomes do projeto.
 *
 * Por baixo são as ações do Sketchbook; o mapa fica aqui para que os ensaios
 * não precisem conhecer os nomes em inglês do motor de terceiros.
 */
export type Comando = "acelerar" | "re" | "frear" | "esquerda" | "direita";

const ACAO: Record<Comando, string> = {
  acelerar: "throttle",
  re: "reverse",
  frear: "brake",
  esquerda: "left",
  direita: "right",
};

export interface Bancada {
  readonly mundo: World;
  readonly maquina: MaquinaAgricola;
  /** Estado vivo publicado pela máquina — o mesmo objeto que `sensores.ts` lê. */
  readonly estado: EstadoVeiculo;
  /** Avança o mundo pelo tempo pedido, em passos de 1/60 s. */
  rodar(segundos: number): void;
  /** Aciona ou solta um comando, pelo mesmo caminho que a tecla percorre. */
  comandar(comando: Comando, pressionado: boolean): void;
  /** Solta todos os comandos. */
  soltar(): void;
  /** Recoloca a máquina em pé num ponto do campo e deixa a suspensão assentar. */
  posicionar(x: number, z: number, guinada?: number, assentarS?: number): void;
  descartar(): void;
}

export interface OpcoesBancada {
  /** Identificador do catálogo: `trator`, `colheitadeira`, `pulverizador`... */
  maquina?: string;
  /** Onde nascer. Por padrão, o mesmo ponto de partida da tela. */
  x?: number;
  z?: number;
  guinada?: number;
  /** Segundos de assentamento antes de devolver a bancada. */
  assentarS?: number;
}

/**
 * Monta um mundo completo: fazenda com colisão, máquina do catálogo e laço.
 *
 * Cada chamada devolve um mundo independente — os ensaios não compartilham
 * estado, o que importa mais do que parece: várias grandezas da máquina
 * (marcha, freio, rotação) persistem entre quadros, e um ensaio herdando o
 * resto do anterior esconderia exatamente o tipo de defeito que a bancada
 * existe para pegar.
 */
export async function criarBancada(opcoes: OpcoesBancada = {}): Promise<Bancada> {
  // Sem isto nao existe corpo rigido nenhum: o Rapier e WebAssembly.
  await garantirFisica();

  const mundo = Object.create(World.prototype) as World;

  /*
   * Estes numeros sao os do construtor do `World`. Nao da para reaproveita-lo
   * porque ele constroi o renderizador antes de chegar aqui; se algum dia
   * mudarem la, mudam aqui — e a unica duplicacao da bancada, e esta toda
   * neste bloco de proposito.
   */
  const fisica = new MundoFisico({ gravity: new Vec3(0, -9.81, 0) });

  Object.assign(mundo, {
    physicsWorld: fisica,
    physicsFrameRate: 60,
    physicsFrameTime: PASSO_S,
    physicsMaxPrediction: 60,
    graphicsWorld: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(),
    vehicles: [],
    characters: [],
    updatables: [],
    scenarios: [],
    paths: [],
    parallelPairs: [],
    // A cascata de sombras é desenho: aceita o material e não faz nada com ele.
    sky: {
      csm: { setupMaterial: () => {} },
      sunPosition: new THREE.Vector3(0, 1, 0),
      phi: 45,
      theta: 145,
      rain: 0,
    },
    params: { Time_Scale: 1 },
    timeScaleTarget: 1,
  });

  const fazenda: Fazenda = construirFazenda(mundo);

  const modelo = montarMaquina(opcoes.maquina ?? "trator");
  const maquina = new MaquinaAgricola(modelo);

  // O respawn por fora de limites do próprio Sketchbook precisa de um marco.
  const marco = new THREE.Object3D();
  marco.position.set(PARTIDA.x, alturaEm(PARTIDA.x, PARTIDA.z), PARTIDA.z);
  mundo.graphicsWorld.add(marco);
  maquina.spawnPoint = marco;

  mundo.add(maquina);

  const alturaCg = modelo.especificacao.alturaCgM;

  const bancada: Bancada = {
    mundo,
    maquina,
    estado: maquina.estado,

    rodar(segundos: number): void {
      const passos = Math.round(segundos / PASSO_S);
      for (let i = 0; i < passos; i++) mundo.update(PASSO_S, PASSO_S);
    },

    comandar(comando: Comando, pressionado: boolean): void {
      maquina.triggerAction(ACAO[comando], pressionado);
    },

    soltar(): void {
      for (const comando of Object.keys(ACAO) as Comando[]) {
        maquina.triggerAction(ACAO[comando], false);
      }
    },

    posicionar(x: number, z: number, guinada = 0, assentarS = 4): void {
      // Mesma queda de meio metro que a tela usa ao criar ou trocar a máquina:
      // se ela deixa um rastro na física, o ensaio tem que ver esse rastro.
      maquina.reposicionar(x, alturaEm(x, z) + alturaCg + 0.5, z, guinada);
      bancada.rodar(assentarS);
    },

    descartar(): void {
      mundo.remove(maquina);
      fazenda.descartar();
      // O mundo do Rapier vive na memoria linear do WASM. Os ensaios criam
      // dezenas de bancadas; sem liberar, elas se acumulam todas.
      fisica.descartar();
    },
  };

  bancada.posicionar(
    opcoes.x ?? PARTIDA.x,
    opcoes.z ?? PARTIDA.z,
    // Rumo zero aponta o nariz para +Z, a estrada que sai da sede para o
    // talhao. Era pi, de frente para o barracao a 22 m — o que so nao
    // travava a maquina porque o motor antigo descartava o rumo pedido ao
    // assentar (colava a atitude na de nascimento do corpo, sempre zero).
    opcoes.guinada ?? 0,
    opcoes.assentarS ?? 4,
  );

  return bancada;
}
