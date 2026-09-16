/**
 * A fazenda: terreno, água, sede, lavoura e mata.
 *
 * Substitui o `world.glb` de 26 MB do Sketchbook. Lá o cenário era um modelo
 * exportado do Blender; aqui ele é gerado do MESMO mapa de alturas que a
 * física amostra (`dominio/campo3d/terreno.ts`). Isso não é economia de
 * arquivo: é a garantia de que o barranco que se vê na tela é o barranco que
 * inclina a máquina e que o MPU6050 mede. Se fossem duas fontes, o trator
 * poderia parecer plano enquanto o sensor acusa 20° — e a demonstração
 * perderia o sentido.
 *
 * A malha visual e o campo de alturas da física usam a MESMA grade de 256×256:
 * um triângulo na tela é um triângulo na colisão.
 *
 * O caminho de entrada no motor é o do próprio Sketchbook: corpos entram em
 * `world.physicsWorld`, malhas em `world.graphicsWorld` e todo material passa
 * por `world.sky.csm.setupMaterial` — sem isso a cascata de sombras não
 * enxerga o objeto e ele fica sem sombra.
 */

import * as THREE from "three";
import { Body, CampoDeAlturas, Caixa, Vec3 } from "../sketchbook/physics/motor";
import { construirCidade, type Cidade } from "./cidade";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  CORREGO,
  ENCOSTA,
  ESTRADA,
  LADO,
  LAGO,
  METADE,
  NIVEL_AGUA,
  PASSO_M,
  PEDREGULHO,
  RES,
  SEDE,
  alturaEm,
  distanciaAguaM,
  distanciaEstrada,
  classeCoberturaEm,
  encharcamentoEm,
  gradeAtual,
  restricaoEm,
  temContornoConhecido,
  texturaSatelite,
} from "@/dominio/campo3d/terreno";
import { construirCoberturaVisual, type CoberturaVisual } from "../cobertura-visual";
import { construirCamadasCar, type CamadasCar } from "../camadas-car";
import { criarMaterialSolo, reaplicarSolo } from "../material-solo";
import { construirBlocoTerreno } from "../bloco-terreno";
import { COR, blocoM, chapaM, cilindro, material, roda } from "./lego";
import { Ocean } from "../sketchbook/world/Ocean";
import type { World } from "../sketchbook/world/World";

/** Gerador determinístico: a fazenda é a mesma em toda máquina, toda sessão. */
function sorteio(semente: number) {
  let s = semente;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

export interface Fazenda {
  grupo: THREE.Group;
  corpos: Body[];
  /**
   * Refaz o terreno — malha visual, colisor e lamina de agua — sem recriar o
   * mundo. E o gancho que a integracao liga em `aoTrocarGrade`: quando uma
   * grade de MDE real entra no lugar da procedural, `LADO`, `METADE`,
   * `PASSO_M` e `NIVEL_AGUA` mudam de valor e tudo que foi gerado a partir
   * deles precisa nascer de novo. O resto da fazenda (sede, mata, cercas)
   * continua de pe: quem decide reconstruir o cenario inteiro e a integracao.
   */
  reconstruirTerreno(): void;
  /**
   * Refaz o quarteirao urbano quando o recorte do OSM troca.
   *
   * Separado de `reconstruirTerreno` de proposito: carregar uma rua nova nao
   * exige refazer relevo, agua e vegetacao, e refazer o relevo nao deve apagar
   * a rua que ja estava carregada. Sao duas fontes independentes.
   */
  reconstruirCidade(): void;
  descartar(): void;
}

/* ------------------------------------------------------------------ */
/* Terreno                                                             */
/* ------------------------------------------------------------------ */

const COR_TALHAO = new THREE.Color("#5a7038");
const COR_TALHAO_SECO = new THREE.Color("#7e8f46");
const COR_VARZEA = new THREE.Color("#39482f");
const COR_PEDRA = new THREE.Color("#7d7767");
const COR_ENCOSTA = new THREE.Color("#6d6440");
const COR_SEDE = new THREE.Color("#8d8677");
const COR_ESTRADA = new THREE.Color("#9c8a68");

function malhaTerreno(): THREE.Mesh {
  const g = new THREE.PlaneGeometry(LADO, LADO, RES - 1, RES - 1);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes["position"] as THREE.BufferAttribute;
  const cores = new Float32Array(pos.count * 3);
  const cor = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, alturaEm(x, z));

    const molhado = encharcamentoEm(x, z);
    const dPedra = Math.hypot(x - PEDREGULHO.x, z - PEDREGULHO.z);
    const dSede = Math.hypot(x - SEDE.x, z - SEDE.z);
    const dEncosta = Math.hypot(x - ENCOSTA.x, z - ENCOSTA.z);
    const dEstrada = distanciaEstrada(x, z);

    if (dEstrada < ESTRADA.largura * 0.85) {
      cor.copy(COR_ESTRADA);
    } else if (dSede < SEDE.raio) {
      cor.copy(COR_SEDE).lerp(COR_TALHAO, Math.min(1, dSede / SEDE.raio));
    } else if (dPedra < PEDREGULHO.raio) {
      cor.copy(COR_PEDRA).lerp(COR_TALHAO, dPedra / PEDREGULHO.raio);
    } else if (molhado > 0.12) {
      cor.copy(COR_TALHAO).lerp(COR_VARZEA, molhado);
    } else if (dEncosta < ENCOSTA.raio) {
      cor.copy(COR_TALHAO).lerp(COR_ENCOSTA, 1 - dEncosta / ENCOSTA.raio);
    } else {
      // Faixas de plantio: dão escala e deixam o movimento perceptível.
      const linha = (Math.sin(x * 0.42) + 1) / 2;
      cor.copy(COR_TALHAO).lerp(COR_TALHAO_SECO, linha * 0.45);
    }
    const ruido = (Math.sin(x * 3.1 + z * 1.7) + Math.sin(x * 0.9 - z * 2.3)) * 0.02;
    cores[i * 3] = Math.max(0, cor.r + ruido);
    cores[i * 3 + 1] = Math.max(0, cor.g + ruido);
    cores[i * 3 + 2] = Math.max(0, cor.b + ruido * 0.5);
  }
  g.setAttribute("color", new THREE.BufferAttribute(cores, 3));
  g.computeVertexNormals();

  // Com imagem de satélite, o chão é a fotografia real drapejada; sem ela,
  // a pintura por zona de sempre. flipY=false porque a linha 0 do canvas é o
  // NORTE do campo e o v=0 da malha também aponta para o norte.
  const foto = texturaSatelite();
  // O mesmo chão do gêmeo digital: micro-textura por classe de solo tingida
  // pela foto (`material-solo.ts`). Na bancada não há `document` e a fábrica
  // devolve `null` — aí vale o material liso de sempre, bit a bit.
  // Desenho de cena pré-montada (`estilo: "mapa"`) dispensa a micro-textura:
  // vai drapejado como está, pela mesma razão de `terreno-visual.ts`.
  const solo = foto?.estilo === "mapa" ? null : criarMaterialSolo({ foto });
  let material: THREE.MeshStandardMaterial;
  if (solo) {
    material = solo.material;
  } else if (foto) {
    const tex = new THREE.TextureLoader().load(foto.dataUrl);
    tex.flipY = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 16;
    material = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0 });
    // A fazenda "cortadinha": fora do contorno do CAR o chão escurece — o
    // entorno vira contexto apagado e o imóvel salta. Cor por vértice
    // MULTIPLICA o mapa no three, então dentro é branco (foto intacta).
    if (temContornoConhecido()) {
      const sombras = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const fator = restricaoEm(pos.getX(i), pos.getZ(i)) === "fora_do_imovel" ? 0.34 : 1;
        sombras[i * 3] = fator;
        sombras[i * 3 + 1] = fator;
        sombras[i * 3 + 2] = fator;
      }
      g.setAttribute("color", new THREE.BufferAttribute(sombras, 3));
      material.vertexColors = true;
    }
  } else {
    material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.95,
      metalness: 0,
    });
  }
  const malha = new THREE.Mesh(g, material);
  malha.receiveShadow = true;
  return malha;
}

/**
 * Campo de alturas da física.
 *
 * O motor de física anterior definia o campo no plano XY com a altura em Z, e
 * a origem do corpo era o CANTO da grade — o corpo precisava nascer girado
 * −90° em X e deslocado meia diagonal. No Rapier o campo já está no plano XZ
 * com a altura em Y e é CENTRADO na origem do colisor, então o corpo fica em
 * (0, 0, 0) sem rotação nenhuma.
 *
 * A indexação é a outra diferença, e ela foi MEDIDA (veja `CampoDeAlturas` em
 * `physics/motor.ts`): coluna-maior, coluna crescendo com +x e linha com +z,
 * ou seja `alturas[ix * RES + iz]`. A grade de `terreno.ts` é linha-maior por
 * z (`iz * RES + ix`); as duas percorrem o MESMO campo, só que transposto.
 *
 * `METADE`, `PASSO_M` e `LADO` são lidos aqui dentro, no momento de usar, e
 * nunca copiados para constante de módulo: eles mudam quando uma grade de MDE
 * real entra no lugar da procedural.
 */
function corpoTerreno(): Body {
  const metade = METADE;
  const passo = PASSO_M;
  const alturas = new Float32Array(RES * RES);
  for (let ix = 0; ix < RES; ix++) {
    const x = -metade + ix * passo;
    for (let iz = 0; iz < RES; iz++) {
      alturas[ix * RES + iz] = alturaEm(x, -metade + iz * passo);
    }
  }

  const corpo = new Body({ mass: 0, atrito: 0.4 });
  corpo.addShape(new CampoDeAlturas(RES, alturas, LADO));
  return corpo;
}

/* ------------------------------------------------------------------ */
/* Água                                                                */
/* ------------------------------------------------------------------ */

function malhaAgua(): THREE.Mesh {
  const lago = new THREE.CircleGeometry(LAGO.raio + 3, 64);
  lago.translate(LAGO.x, -LAGO.z, 0);

  const angulo = Math.atan2(CORREGO.z2 - CORREGO.z1, CORREGO.x2 - CORREGO.x1);
  const comprimento = Math.hypot(CORREGO.x2 - CORREGO.x1, CORREGO.z2 - CORREGO.z1);
  const corrego = new THREE.PlaneGeometry(comprimento, CORREGO.largura + 4);
  corrego.rotateZ(-angulo);
  corrego.translate((CORREGO.x1 + CORREGO.x2) / 2, -(CORREGO.z1 + CORREGO.z2) / 2, 0);

  const junta = mergeGeometries([lago, corrego], false)!;
  lago.dispose();
  corrego.dispose();

  const malha = new THREE.Mesh(junta, new THREE.MeshBasicMaterial());
  malha.rotation.x = -Math.PI / 2;
  malha.position.y = NIVEL_AGUA;
  malha.renderOrder = 1;
  return malha;
}

/* ------------------------------------------------------------------ */
/* Chuva                                                               */
/* ------------------------------------------------------------------ */

/**
 * Chuva em pontos, ancorada na câmera.
 *
 * São 6 mil gotas numa caixa de 60 m que segue a câmera: dá densidade sem
 * simular o campo inteiro. A intensidade é a MESMA variável que reduz o atrito
 * do solo — a chuva na tela e a chuva no modelo não são coisas diferentes.
 */
export class Chuva {
  updateOrder = 12;
  readonly pontos: THREE.Points;

  private static readonly TOTAL = 6000;
  private static readonly CAIXA = 60;
  private material: THREE.PointsMaterial;
  private geometria = new THREE.BufferGeometry();
  private posicoes = new Float32Array(Chuva.TOTAL * 3);
  private velocidades = new Float32Array(Chuva.TOTAL);
  private intensidade = 0;

  constructor(private readonly camera: THREE.Camera) {
    for (let i = 0; i < Chuva.TOTAL; i++) {
      this.posicoes[i * 3] = (Math.random() - 0.5) * Chuva.CAIXA;
      this.posicoes[i * 3 + 1] = Math.random() * Chuva.CAIXA;
      this.posicoes[i * 3 + 2] = (Math.random() - 0.5) * Chuva.CAIXA;
      this.velocidades[i] = 14 + Math.random() * 10;
    }
    this.geometria.setAttribute("position", new THREE.BufferAttribute(this.posicoes, 3));
    this.material = new THREE.PointsMaterial({
      color: 0xc7dbe8,
      size: 0.09,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.pontos = new THREE.Points(this.geometria, this.material);
    this.pontos.frustumCulled = false;
    this.pontos.visible = false;
  }

  definirIntensidade(v: number): void {
    this.intensidade = Math.max(0, Math.min(1, v));
    this.material.opacity = this.intensidade * 0.62;
    this.pontos.visible = this.intensidade > 0.01;
  }

  update(_timeStep: number, semEscala: number): void {
    if (!this.pontos.visible) return;
    this.pontos.position.copy(this.camera.position);

    const meia = Chuva.CAIXA / 2;
    const visiveis = Math.floor(Chuva.TOTAL * this.intensidade);
    for (let i = 0; i < visiveis; i++) {
      const iy = i * 3 + 1;
      this.posicoes[iy] = this.posicoes[iy]! - this.velocidades[i]! * semEscala;
      if (this.posicoes[iy]! < -meia) {
        this.posicoes[iy] = meia;
        this.posicoes[i * 3] = (Math.random() - 0.5) * Chuva.CAIXA;
        this.posicoes[i * 3 + 2] = (Math.random() - 0.5) * Chuva.CAIXA;
      }
    }
    this.geometria.setDrawRange(0, visiveis);
    this.geometria.attributes["position"]!.needsUpdate = true;
  }

  descartar(): void {
    this.geometria.dispose();
    this.material.dispose();
  }
}

/* ------------------------------------------------------------------ */
/* Construções                                                         */
/* ------------------------------------------------------------------ */

function pos(o: THREE.Object3D, x: number, y: number, z: number): THREE.Object3D {
  o.position.set(x, y, z);
  return o;
}

function galpao(largura: number, altura: number, profundidade: number, cor: number): THREE.Group {
  const g = new THREE.Group();
  const parede = 0.34;

  for (const lado of [-1, 1]) {
    g.add(
      pos(
        chapaM(parede, altura, profundidade, cor),
        (lado * (largura - parede)) / 2,
        altura / 2,
        0,
      ),
    );
  }
  g.add(pos(chapaM(largura, altura, parede, cor), 0, altura / 2, -(profundidade - parede) / 2));
  // A frente fica aberta: dá para entrar com o trator, e mostra o vão.
  for (const lado of [-1, 1]) {
    g.add(
      pos(
        chapaM(parede, altura, parede * 2, cor),
        (lado * (largura - parede)) / 2,
        altura / 2,
        (profundidade - parede) / 2,
      ),
    );
  }
  g.add(
    pos(blocoM(largura, 0.6, parede * 2, COR.branco), 0, altura - 0.3, (profundidade - parede) / 2),
  );

  for (const lado of [-1, 1]) {
    const agua = chapaM(largura * 0.56, 0.22, profundidade + 1.2, COR.cinzaEscuro);
    agua.position.set(lado * largura * 0.26, altura + 0.9, 0);
    agua.rotation.z = lado * -0.42;
    g.add(agua);
  }
  g.add(pos(blocoM(0.5, 0.3, profundidade + 1.3, COR.vermelho), 0, altura + 1.55, 0));

  return g;
}

function silo(raio: number, altura: number): THREE.Group {
  const g = new THREE.Group();
  g.add(
    pos(cilindro(raio, altura, COR.cinza, { metalico: true, segmentos: 24 }), 0, altura / 2, 0),
  );
  // Anéis de chapa corrugada: sem eles o silo é um tubo liso sem escala.
  for (let i = 1; i < Math.floor(altura / 1.4); i++) {
    const anel = new THREE.Mesh(
      new THREE.TorusGeometry(raio + 0.03, 0.045, 6, 24),
      material(COR.cinzaEscuro, { metalico: true }),
    );
    anel.rotation.x = Math.PI / 2;
    anel.position.y = i * 1.4;
    g.add(anel);
  }
  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(raio + 0.2, raio * 0.85, 24),
    material(COR.cinzaEscuro, { metalico: true }),
  );
  cone.position.y = altura + raio * 0.42;
  g.add(cone);
  for (let i = 0; i < Math.floor(altura / 0.5); i++) {
    g.add(pos(chapaM(0.3, 0.05, 0.05, COR.cinzaEscuro), 0, 0.4 + i * 0.5, raio + 0.12));
  }
  return g;
}

function casa(): THREE.Group {
  const g = new THREE.Group();
  g.add(pos(blocoM(9, 3.2, 7, COR.branco), 0, 1.6, 0));
  for (const lado of [-1, 1]) {
    const agua = chapaM(5.4, 0.25, 7.6, COR.vermelhoEscuro);
    agua.position.set(lado * 2.4, 4.3, 0);
    agua.rotation.z = lado * -0.5;
    g.add(agua);
  }
  g.add(pos(blocoM(0.7, 1.6, 0.7, COR.marrom), -2.6, 5.0, 0));
  g.add(pos(chapaM(1.1, 2.1, 0.12, COR.marrom), 0, 1.05, 3.52));
  for (const x of [-2.8, 2.8]) {
    g.add(pos(chapaM(1.4, 1.2, 0.12, COR.transparente, { opacidade: 0.4 }), x, 2.1, 3.52));
  }
  g.add(pos(chapaM(9.4, 0.16, 2.2, COR.marrom), 0, 0.12, 4.6));
  for (const x of [-4, 0, 4]) {
    g.add(pos(chapaM(0.24, 2.6, 0.24, COR.branco), x, 1.3, 5.5));
  }
  g.add(pos(chapaM(9.4, 0.22, 2.6, COR.vermelhoEscuro), 0, 2.7, 5.0));
  return g;
}

/** Caixa d'água sobre torre — a silhueta que se enxerga de longe. */
function torreCaixaDagua(): THREE.Group {
  const g = new THREE.Group();
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(pos(chapaM(0.22, 8, 0.22, COR.cinzaEscuro), sx * 1.1, 4, sz * 1.1));
    }
  }
  for (const y of [2.6, 5.2]) {
    g.add(pos(chapaM(2.4, 0.12, 0.12, COR.cinzaEscuro), 0, y, 1.1));
    g.add(pos(chapaM(2.4, 0.12, 0.12, COR.cinzaEscuro), 0, y, -1.1));
    g.add(pos(chapaM(0.12, 0.12, 2.4, COR.cinzaEscuro), 1.1, y, 0));
    g.add(pos(chapaM(0.12, 0.12, 2.4, COR.cinzaEscuro), -1.1, y, 0));
  }
  g.add(pos(cilindro(1.9, 2.4, COR.azulClaro, { segmentos: 20 }), 0, 9.2, 0));
  const tampa = new THREE.Mesh(new THREE.ConeGeometry(2.05, 0.9, 20), material(COR.azul, {}));
  tampa.position.y = 10.8;
  g.add(tampa);
  return g;
}

/* ------------------------------------------------------------------ */
/* Vegetação instanciada                                               */
/* ------------------------------------------------------------------ */

/**
 * Lavoura e mata em malhas instanciadas.
 *
 * São dezenas de milhares de objetos em duas chamadas de desenho. Sem
 * instanciar, cada moita seria uma chamada e a cena não passaria de 15 quadros
 * por segundo — o mesmo motivo pelo qual todo jogo instancia folhagem.
 */
function vegetacao(): THREE.Group {
  const g = new THREE.Group();
  const rnd = sorteio(20260820);

  const caule = new THREE.CylinderGeometry(0.045, 0.06, 0.7, 5);
  caule.translate(0, 0.35, 0);
  const partesPlanta: THREE.BufferGeometry[] = [caule];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const folha = new THREE.BoxGeometry(0.34, 0.03, 0.1);
    folha.translate(0.19, 0, 0);
    folha.rotateZ(0.35);
    folha.rotateY(a);
    folha.translate(0, 0.45 + i * 0.06, 0);
    partesPlanta.push(folha);
  }
  const geoPlanta = mergeGeometries(partesPlanta, false)!;
  partesPlanta.forEach((f) => f.dispose());

  const partesArvore: THREE.BufferGeometry[] = [];
  const tronco = new THREE.CylinderGeometry(0.32, 0.44, 3.4, 8);
  tronco.translate(0, 1.7, 0);
  partesArvore.push(tronco);
  for (let i = 0; i < 3; i++) {
    const copa = new THREE.ConeGeometry(2.6 - i * 0.62, 2.4, 9);
    copa.translate(0, 3.6 + i * 1.5, 0);
    partesArvore.push(copa);
  }
  const geoArvore = mergeGeometries(partesArvore, false)!;
  partesArvore.forEach((p) => p.dispose());

  const matrizesPlanta: THREE.Matrix4[] = [];
  const matrizesArvore: THREE.Matrix4[] = [];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Vector3();
  const p = new THREE.Vector3();
  const cimaY = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < 42000; i++) {
    const x = (rnd() - 0.5) * LADO * 0.96;
    const z = (rnd() - 0.5) * LADO * 0.96;
    const y = alturaEm(x, z);
    if (y <= NIVEL_AGUA + 0.5) continue;
    if (distanciaEstrada(x, z) < ESTRADA.largura) continue;
    if (Math.hypot(x - SEDE.x, z - SEDE.z) < SEDE.raio + 6) continue;

    // Onde a cobertura REAL diz mata, telhado ou água, quem planta é ela —
    // lavoura procedural dentro de floresta de verdade seria mentira dupla.
    if (classeCoberturaEm(x, z)) continue;

    const molhado = encharcamentoEm(x, z);
    const dAgua = distanciaAguaM(x, z);

    // Árvores só na mata ciliar: é onde elas existiriam de verdade.
    if (dAgua < 70 && rnd() > 0.9) {
      p.set(x, y, z);
      e.setScalar(0.7 + rnd() * 0.9);
      q.setFromAxisAngle(cimaY, rnd() * Math.PI * 2);
      matrizesArvore.push(m.compose(p, q, e).clone());
      continue;
    }
    if (molhado > 0.5 && rnd() > 0.3) continue;
    if (Math.hypot(x - PEDREGULHO.x, z - PEDREGULHO.z) < PEDREGULHO.raio && rnd() > 0.35) continue;

    p.set(x, y - 0.05, z);
    e.set(0.85 + rnd() * 0.4, 0.8 + rnd() * 0.8, 0.85 + rnd() * 0.4);
    q.setFromAxisAngle(cimaY, rnd() * Math.PI);
    matrizesPlanta.push(m.compose(p, q, e).clone());
  }

  const plantas = new THREE.InstancedMesh(
    geoPlanta,
    material(COR.verdeClaro, {}),
    matrizesPlanta.length,
  );
  matrizesPlanta.forEach((mat, i) => plantas.setMatrixAt(i, mat));
  plantas.instanceMatrix.needsUpdate = true;
  // A lavoura não projeta sombra: são dezenas de milhares de objetos e o ganho
  // visual não paga o custo. A sombra que importa — a da máquina — continua lá.
  plantas.castShadow = false;
  plantas.receiveShadow = true;
  g.add(plantas);

  const arvores = new THREE.InstancedMesh(
    geoArvore,
    material(COR.verdeEscuro, {}),
    matrizesArvore.length,
  );
  matrizesArvore.forEach((mat, i) => arvores.setMatrixAt(i, mat));
  arvores.instanceMatrix.needsUpdate = true;
  arvores.castShadow = true;
  arvores.receiveShadow = true;
  g.add(arvores);

  return g;
}

/** Fardos de feno espalhados no talhão — referência de escala e de colheita. */
function fardos(): THREE.Group {
  const g = new THREE.Group();
  const rnd = sorteio(777);
  const geo = new THREE.CylinderGeometry(0.85, 0.85, 1.3, 16);
  geo.rotateZ(Math.PI / 2);
  const malha = new THREE.InstancedMesh(geo, material(COR.bege, {}), 90);
  let n = 0;
  for (let i = 0; i < 500 && n < 90; i++) {
    const x = (rnd() - 0.5) * 620;
    const z = (rnd() - 0.5) * 620;
    const y = alturaEm(x, z);
    if (y <= NIVEL_AGUA + 2) continue;
    if (encharcamentoEm(x, z) > 0.25) continue;
    if (Math.hypot(x - SEDE.x, z - SEDE.z) < SEDE.raio + 10) continue;
    malha.setMatrixAt(
      n++,
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y + 0.85, z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * Math.PI),
        new THREE.Vector3(1, 1, 1),
      ),
    );
  }
  malha.count = n;
  malha.instanceMatrix.needsUpdate = true;
  malha.castShadow = true;
  malha.receiveShadow = true;
  g.add(malha);
  return g;
}

/** Cerca de mourões ao longo da estrada — dá direção e senso de propriedade. */
function cercas(): THREE.Group {
  const g = new THREE.Group();
  const mouroes: THREE.Matrix4[] = [];
  const arames: THREE.Matrix4[] = [];
  const passos = 150;
  const ang = Math.atan2(ESTRADA.x2 - ESTRADA.x1, ESTRADA.z2 - ESTRADA.z1);

  for (let i = 0; i <= passos; i++) {
    const t = i / passos;
    const cx = ESTRADA.x1 + (ESTRADA.x2 - ESTRADA.x1) * t;
    const cz = ESTRADA.z1 + (ESTRADA.z2 - ESTRADA.z1) * t;
    for (const lado of [-1, 1]) {
      const x = cx + Math.cos(ang) * lado * (ESTRADA.largura * 0.85);
      const z = cz - Math.sin(ang) * lado * (ESTRADA.largura * 0.85);
      const y = alturaEm(x, z);
      if (y <= NIVEL_AGUA + 1) continue;
      mouroes.push(
        new THREE.Matrix4().compose(
          new THREE.Vector3(x, y + 0.8, z),
          new THREE.Quaternion(),
          new THREE.Vector3(1, 1, 1),
        ),
      );
      if (i < passos) {
        const p2 = (i + 1) / passos;
        const px =
          ESTRADA.x1 +
          (ESTRADA.x2 - ESTRADA.x1) * p2 +
          Math.cos(ang) * lado * (ESTRADA.largura * 0.85);
        const pz =
          ESTRADA.z1 +
          (ESTRADA.z2 - ESTRADA.z1) * p2 -
          Math.sin(ang) * lado * (ESTRADA.largura * 0.85);
        const meioY = (y + alturaEm(px, pz)) / 2;
        const comp = Math.hypot(px - x, pz - z);
        for (const h of [0.55, 1.15]) {
          arames.push(
            new THREE.Matrix4().compose(
              new THREE.Vector3((x + px) / 2, meioY + h, (z + pz) / 2),
              new THREE.Quaternion().setFromEuler(
                new THREE.Euler(0, Math.atan2(px - x, pz - z), 0),
              ),
              new THREE.Vector3(1, 1, comp),
            ),
          );
        }
      }
    }
  }

  const malhaMourao = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.14, 1.6, 0.14),
    material(COR.marrom, {}),
    mouroes.length,
  );
  mouroes.forEach((m, i) => malhaMourao.setMatrixAt(i, m));
  malhaMourao.instanceMatrix.needsUpdate = true;
  malhaMourao.castShadow = true;
  g.add(malhaMourao);

  const malhaArame = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.035, 0.035, 1),
    material(COR.cinzaEscuro, {}),
    arames.length,
  );
  arames.forEach((m, i) => malhaArame.setMatrixAt(i, m));
  malhaArame.instanceMatrix.needsUpdate = true;
  g.add(malhaArame);

  return g;
}

/* ------------------------------------------------------------------ */
/* Montagem                                                            */
/* ------------------------------------------------------------------ */

export function construirFazenda(world: World): Fazenda {
  const grupo = new THREE.Group();
  const corpos: Body[] = [];

  // O terreno fica em variaveis proprias porque e a unica parte da fazenda que
  // sabe se reconstruir sozinha quando a grade de alturas troca.
  let malhaDoTerreno = malhaTerreno();
  let chao = corpoTerreno();
  grupo.add(malhaDoTerreno);
  world.physicsWorld.addBody(chao);
  corpos.push(chao);
  // A maquete: o bloco de terra por baixo do relevo. Só visual — a física
  // continua no campo de alturas.
  let bloco = construirBlocoTerreno();
  grupo.add(bloco.grupo);

  /* ---- sede ---- */
  const sede = new THREE.Group();
  const ySede = alturaEm(SEDE.x, SEDE.z);
  sede.position.set(SEDE.x, ySede, SEDE.z);

  const barracao = galpao(22, 6.4, 14, COR.vermelho);
  barracao.position.set(-16, 0, -8);
  barracao.rotation.y = Math.PI;
  sede.add(barracao);

  const oficina = galpao(14, 5.2, 10, COR.azul);
  oficina.position.set(16, 0, -14);
  oficina.rotation.y = -Math.PI / 2;
  sede.add(oficina);

  const moradia = casa();
  moradia.position.set(20, 0, 12);
  moradia.rotation.y = -0.5;
  sede.add(moradia);

  for (const [x, z, r, h] of [
    [-2, -20, 3.2, 11],
    [5, -21, 3.2, 11],
    [12, -19, 2.4, 8],
  ] as const) {
    const s = silo(r, h);
    s.position.set(x, 0, z);
    sede.add(s);
  }

  const torre = torreCaixaDagua();
  torre.position.set(-24, 0, 14);
  sede.add(torre);

  // Pátio de brita: preenche o vazio entre as construções.
  const patio = new THREE.Mesh(new THREE.CircleGeometry(30, 40), material(COR.areia, {}));
  patio.rotation.x = -Math.PI / 2;
  patio.position.y = 0.06;
  patio.receiveShadow = true;
  sede.add(patio);

  const rnd = sorteio(4242);
  for (let i = 0; i < 14; i++) {
    const caixote = blocoM(0.9, 0.7, 0.9, i % 3 === 0 ? COR.laranja : COR.marrom);
    caixote.position.set(-8 + rnd() * 16, 0.35, 4 + rnd() * 8);
    caixote.rotation.y = rnd() * Math.PI;
    sede.add(caixote);
  }

  // Uma grade aradora encostada no galpão.
  const grade = new THREE.Group();
  grade.add(pos(chapaM(3.2, 0.2, 0.2, COR.laranja), 0, 0.9, 0));
  for (let i = 0; i < 9; i++) {
    const disco = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.05, 16),
      material(COR.cinza, { metalico: true }),
    );
    disco.rotation.z = Math.PI / 2;
    disco.rotation.y = 0.3;
    disco.position.set(-1.5 + i * 0.38, 0.36, 0);
    grade.add(disco);
  }
  grade.position.set(-4, 0, -2);
  grade.rotation.y = 0.6;
  sede.add(grade);

  // Uma carreta parada, com rodas do mesmo vocabulário das máquinas.
  const carreta = new THREE.Group();
  carreta.add(pos(blocoM(2.2, 1.0, 4.2, COR.verde), 0, 1.35, 0));
  carreta.add(pos(chapaM(2.4, 0.2, 4.4, COR.cinzaEscuro), 0, 0.8, 0));
  carreta.add(pos(chapaM(0.16, 0.16, 2.2, COR.cinzaEscuro), 0, 0.7, 3.0));
  for (const lado of [-1, 1]) {
    const r = roda(0.62, 0.34, COR.preto, 14);
    r.position.set(lado * 1.15, 0.62, -0.6);
    carreta.add(r);
  }
  carreta.position.set(10, 0, 2);
  carreta.rotation.y = -0.9;
  sede.add(carreta);

  grupo.add(sede);

  // Colisão das construções: caixas simples no lugar certo.
  const solidos: Array<[number, number, number, number, number, number]> = [
    [SEDE.x - 16, ySede + 3.2, SEDE.z - 8, 22, 6.4, 14],
    [SEDE.x + 16, ySede + 2.6, SEDE.z - 14, 10, 5.2, 14],
    [SEDE.x + 20, ySede + 1.8, SEDE.z + 12, 9, 3.6, 7],
    [SEDE.x - 2, ySede + 5.5, SEDE.z - 20, 6.4, 11, 6.4],
    [SEDE.x + 5, ySede + 5.5, SEDE.z - 21, 6.4, 11, 6.4],
    [SEDE.x + 12, ySede + 4, SEDE.z - 19, 4.8, 8, 4.8],
    [SEDE.x - 24, ySede + 9.2, SEDE.z + 14, 4, 3, 4],
  ];
  for (const [x, y, z, l, a, p] of solidos) {
    const corpo = new Body({ mass: 0 });
    corpo.addShape(new Caixa(new Vec3(l / 2, a / 2, p / 2)));
    corpo.position.set(x, y, z);
    world.physicsWorld.addBody(corpo);
    corpos.push(corpo);
  }

  let vegetal = vegetacao();
  grupo.add(vegetal);
  const fardosSint = fardos();
  grupo.add(fardosSint);
  const cercasSint = cercas();
  grupo.add(cercasSint);
  let coberturaViva: CoberturaVisual | null = construirCoberturaVisual();
  if (coberturaViva) grupo.add(coberturaViva.grupo);
  let camadasCar: CamadasCar | null = construirCamadasCar();
  if (camadasCar) grupo.add(camadasCar.grupo);
  // O quarteirao urbano entra no mundo por conta propria (predio tem colisor),
  // entao NAO e filho de `grupo`: ele se registra e se descarta sozinho.
  let cidade: Cidade | null = construirCidade(world);

  // Placa de entrada: a primeira coisa que se vê ao sair do galpão.
  const placa = new THREE.Group();
  for (const lado of [-1, 1]) {
    placa.add(pos(chapaM(0.22, 4.2, 0.22, COR.marrom), lado * 2.6, 2.1, 0));
  }
  placa.add(pos(blocoM(6.2, 0.8, 0.24, COR.marrom), 0, 4.4, 0));
  placa.add(pos(chapaM(5.4, 0.5, 0.12, COR.amarelo), 0, 4.4, 0.16));
  placa.position.set(SEDE.x + 2, alturaEm(SEDE.x + 2, SEDE.z + 40), SEDE.z + 40);
  placa.rotation.y = -0.3;
  grupo.add(placa);

  /* ---- água: shader de oceano do próprio Sketchbook ---- */
  let agua = malhaAgua();
  let oceano = new Ocean(agua, world);
  grupo.add(agua);
  world.registerUpdatable(oceano);

  /* ---- sombras ---- */
  const registrados = new Set<THREE.Material>();
  grupo.traverse((filho) => {
    const malha = filho as THREE.Mesh;
    if (!malha.isMesh) return;
    if (malha !== agua) {
      malha.castShadow = malha.castShadow || filho.parent === sede;
      malha.receiveShadow = true;
    }
    const mats = Array.isArray(malha.material) ? malha.material : [malha.material];
    for (const mat of mats) {
      if (!mat || registrados.has(mat) || mat === agua.material) continue;
      registrados.add(mat);
      world.sky.csm.setupMaterial(mat);
    }
  });
  sede.traverse((o) => {
    o.castShadow = true;
    o.receiveShadow = true;
  });

  /**
   * O que é INVENTADO (sede cinematográfica, fardos, cercas, placa) só existe
   * no campo procedural. Sobre relevo e imagem REAIS, manter um galpão
   * fictício no centro da fazenda seria exatamente o lago sintético que este
   * projeto se recusa a desenhar.
   */
  function aplicarModo(): void {
    const procedural = gradeAtual().fonte === "procedural";
    sede.visible = procedural;
    fardosSint.visible = procedural;
    cercasSint.visible = procedural;
    placa.visible = procedural;
  }
  aplicarModo();

  function registrarCsm(raiz: THREE.Object3D): void {
    raiz.traverse((filho) => {
      const malha = filho as THREE.Mesh;
      if (!malha.isMesh) return;
      const mats = Array.isArray(malha.material) ? malha.material : [malha.material];
      for (const mat of mats) {
        if (!mat || registrados.has(mat)) continue;
        registrados.add(mat);
        world.sky.csm.setupMaterial(mat);
        // O CSM troca o onBeforeCompile; o chão precisa reencadear o seu.
        reaplicarSolo(mat);
      }
    });
  }
  if (coberturaViva) registrarCsm(coberturaViva.grupo);
  registrarCsm(bloco.grupo);

  world.graphicsWorld.add(grupo);

  return {
    grupo,
    corpos,

    /**
     * Terreno novo, mundo velho.
     *
     * Troca a malha visual, o colisor de campo de alturas e a lâmina d'água
     * pelos que a grade atual pede. Não toca em nada mais: a sede, a mata e as
     * cercas continuam onde estavam, porque quem decide se elas ainda fazem
     * sentido no campo novo é a integração, não o cenário.
     *
     * A ordem importa. O corpo velho sai do mundo ANTES de o novo entrar —
     * dois campos de alturas sobrepostos deixariam a máquina flutuando no mais
     * alto dos dois. E a malha antiga é descartada de verdade (`dispose`), ou
     * cada troca de grade deixaria 256×256 vértices na memória da placa.
     */
    reconstruirTerreno() {
      world.physicsWorld.removeBody(chao);
      const i = corpos.indexOf(chao);
      if (i >= 0) corpos.splice(i, 1);

      grupo.remove(malhaDoTerreno);
      malhaDoTerreno.geometry.dispose();

      malhaDoTerreno = malhaTerreno();
      grupo.add(malhaDoTerreno);
      world.sky.csm.setupMaterial(malhaDoTerreno.material as THREE.Material);
      reaplicarSolo(malhaDoTerreno.material as THREE.Material);

      chao = corpoTerreno();
      world.physicsWorld.addBody(chao);
      corpos.push(chao);

      // O bloco desce da borda do relevo: relevo novo, bloco novo.
      grupo.remove(bloco.grupo);
      bloco.descartar();
      bloco = construirBlocoTerreno();
      grupo.add(bloco.grupo);
      registrarCsm(bloco.grupo);

      // Vegetação e cobertura são filhas da grade tanto quanto a malha: sem
      // refazê-las, cada árvore ficaria flutuando na altura do relevo antigo.
      grupo.remove(vegetal);
      vegetal.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) m.geometry?.dispose();
      });
      vegetal = vegetacao();
      grupo.add(vegetal);
      registrarCsm(vegetal);

      if (coberturaViva) {
        grupo.remove(coberturaViva.grupo);
        coberturaViva.descartar();
      }
      coberturaViva = construirCoberturaVisual();
      if (coberturaViva) {
        grupo.add(coberturaViva.grupo);
        registrarCsm(coberturaViva.grupo);
      }

      if (camadasCar) {
        grupo.remove(camadasCar.grupo);
        camadasCar.descartar();
      }
      camadasCar = construirCamadasCar();
      if (camadasCar) grupo.add(camadasCar.grupo);
      aplicarModo();

      // A água também é filha da grade: o nível e o contorno saem de
      // `terreno.ts` e mudam junto com ela.
      world.unregisterUpdatable(oceano);
      grupo.remove(agua);
      agua.geometry.dispose();
      agua = malhaAgua();
      oceano = new Ocean(agua, world);
      grupo.add(agua);
      world.registerUpdatable(oceano);
    },

    reconstruirCidade() {
      // Descartar primeiro: dois quarteiroes sobrepostos deixariam o carro
      // batendo num predio invisivel do recorte anterior.
      cidade?.descartar();
      cidade = construirCidade(world);
    },

    descartar() {
      cidade?.descartar();
      for (const corpo of corpos) world.physicsWorld.removeBody(corpo);
      world.unregisterUpdatable(oceano);
      world.graphicsWorld.remove(grupo);
      grupo.traverse((o) => {
        const malha = o as THREE.Mesh;
        if (malha.isMesh) malha.geometry?.dispose();
      });
    },
  };
}
