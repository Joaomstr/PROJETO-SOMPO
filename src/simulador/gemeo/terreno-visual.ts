/**
 * O campo do gêmeo digital, em malha.
 *
 * A altura de cada vértice vem de `alturaEm` e a cor de `zonaEm` — as mesmas
 * funções que a física do simulador dirigível consulta. Não há segunda fonte de
 * relevo: se o terreno mudar (a frente do MDE troca a grade), esta malha muda
 * junto, porque ela não guarda altura nenhuma, só amostra.
 *
 * Por que uma malha própria e não a de `fazenda/cenario.ts`: aquela monta a
 * fazenda inteira DENTRO de um `World` do Sketchbook (corpos de colisão em
 * `world.physicsWorld`, materiais registrados em `world.sky.csm`, oceano como
 * atualizável do laço). O gêmeo não tem física nem personagem — nenhuma máquina
 * aqui é dirigida — então construir um `World` para depois não usá-lo seria
 * pagar caro por nada. O que se reaproveita é o que importa: o campo de alturas.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { construirCoberturaVisual } from "../cobertura-visual";
import { construirCamadasCar } from "../camadas-car";
import { criarMaterialSolo, type MaterialSolo } from "../material-solo";
import { construirBlocoTerreno } from "../bloco-terreno";
import {
  alturaEm,
  CORREGO,
  encharcamentoEm,
  LADO,
  LAGO,
  NIVEL_AGUA,
  RES,
  restricaoEm,
  temContornoConhecido,
  texturaSatelite,
  zonaEm,
  type Zona,
} from "@/dominio/campo3d/terreno";
import { chaoPlanoDaMaquete } from "@/dominio/campo3d/urbano";

/** Paleta por zona — a mesma leitura do minimapa, em três dimensões. */
const COR_ZONA: Record<Zona, string> = {
  talhao: "#5a7038",
  declive: "#6d6440",
  varzea: "#39482f",
  pedregulho: "#7d7767",
  agua: "#2c3d3f",
  sede: "#8d8677",
  estrada: "#9c8a68",
};

export interface CampoVisual {
  grupo: THREE.Group;
  /** Chuva mudou: só um uniforme do shader — nada é reconstruído. */
  atualizarClima(): void;
  /** Camada de navegabilidade ligada/desligada: idem. */
  atualizarCamadas(): void;
  descartar(): void;
}

/**
 * O chão com micro-textura por classe de solo (`material-solo.ts`). Só a cor
 * muda: a altura de cada vértice continua vindo de `alturaEm`, como sempre.
 */
function malhaTerrenoSolo(solo: MaterialSolo): THREE.Mesh {
  const g = new THREE.PlaneGeometry(LADO, LADO, RES - 1, RES - 1);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes["position"] as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setY(i, alturaEm(pos.getX(i), pos.getZ(i)));
  g.computeVertexNormals();
  const malha = new THREE.Mesh(g, solo.material);
  malha.receiveShadow = true;
  return malha;
}

/** O chão de antes — pintura por zona ou foto lisa. Reserva para quando o material do solo não monta. */
function malhaTerreno(): THREE.Mesh {
  const g = new THREE.PlaneGeometry(LADO, LADO, RES - 1, RES - 1);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes["position"] as THREE.BufferAttribute;
  const cores = new Float32Array(pos.count * 3);
  const cor = new THREE.Color();
  const seco = new THREE.Color(COR_ZONA.talhao).lerp(new THREE.Color("#7e8f46"), 0.5);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, alturaEm(x, z));

    const zona = zonaEm(x, z);
    cor.set(COR_ZONA[zona]);
    if (zona === "talhao") {
      // Faixas de plantio: dão escala e deixam o movimento das máquinas legível.
      cor.lerp(seco, ((Math.sin(x * 0.42) + 1) / 2) * 0.45);
      // Margem ainda não encharcada o bastante para virar várzea, mas já escura.
      cor.lerp(new THREE.Color(COR_ZONA.varzea), encharcamentoEm(x, z) * 0.6);
    }
    cores[i * 3] = cor.r;
    cores[i * 3 + 1] = cor.g;
    cores[i * 3 + 2] = cor.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(cores, 3));
  g.computeVertexNormals();

  // Com imagem de satélite, o chão é a fotografia real drapejada; sem ela, a
  // pintura por zona. flipY=false: a linha 0 do canvas é o norte, como o v=0.
  /**
   * Quarteirão urbano carregado = modo MAQUETE: chão cinza liso, sem foto.
   *
   * A foto de satélite drapejada no relevo é o que fez o teste anterior virar
   * um borrão — e num vídeo de demonstração ela atrapalha duas vezes: compete
   * com o ponto do veículo, que é o assunto, e estica na parede. Na maquete o
   * chão é neutro e quem desenha a forma é a sombra.
   *
   * Fora do urbano nada muda: fazenda continua com a foto real por cima do
   * relevo, que é onde ela ajuda de verdade.
   */
  const textura = texturaSatelite();
  // O desenho da cena pré-montada (`estilo: "mapa"`) vence a maquete: ele JÁ é
  // rua, calçada, quadra e parque na projeção exata do campo — é o chão que a
  // cena existe para mostrar. Só o quarteirão vivo da Overpass, sem desenho,
  // fica no cinza liso.
  const foto = textura?.estilo === "mapa" || !chaoPlanoDaMaquete() ? textura : null;
  let material: THREE.MeshStandardMaterial;
  if (foto) {
    const tex = new THREE.TextureLoader().load(foto.dataUrl);
    tex.flipY = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 16;
    material = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.96, metalness: 0 });
    pintarParedes(material);
    // Fora do contorno do imóvel o chão escurece — a fazenda "cortadinha".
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
  } else if (chaoPlanoDaMaquete()) {
    // Cinza de maquete. `flatShading` deixa cada face do relevo com a própria
    // normal, e é o que faz meio-fio, rampa e talude aparecerem na sombra em
    // vez de derreterem num degradê.
    material = new THREE.MeshStandardMaterial({
      color: 0xcfccc7,
      roughness: 1,
      metalness: 0,
      flatShading: true,
    });
  } else {
    material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.96,
      metalness: 0,
    });
  }
  const malha = new THREE.Mesh(g, material);
  malha.receiveShadow = true;
  return malha;
}

/**
 * Pinta de parede as faces quase verticais do relevo.
 *
 * O PROBLEMA QUE ISTO RESOLVE
 * A foto de satélite é tirada de CIMA e drapejada no campo de alturas. Onde o
 * relevo é plano, cada pixel cai onde deve. Onde ele é uma parede de prédio —
 * e com o LiDAR MDS a cidade é feita de paredes — a mesma fileira de pixels é
 * esticada por trinta metros de altura. O resultado na tela é o borrão vertical
 * listrado que fez o quarteirão parecer derretido.
 *
 * Nenhuma foto de satélite conserta isso, porque a fachada simplesmente não foi
 * fotografada: o avião olhava para baixo. O Google Earth tem fachada porque voa
 * câmera obliqua, que não existe como dado aberto.
 *
 * Então, em vez de esticar um pixel que não descreve a parede, a parede recebe
 * uma cor de concreto — que é honesta (não afirma textura que ninguém mediu) e
 * lê muito melhor: o prédio vira um bloco com topo fotografado e lateral lisa,
 * em vez de um borrão.
 *
 * A mistura é gradual (`smoothstep`) para o telhado não ganhar contorno duro na
 * beirada, e guarda um resto da luminância da foto para a parede acompanhar a
 * cor do quarteirão em vez de virar um cinza uniforme.
 */
function pintarParedes(material: THREE.MeshStandardMaterial): void {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vNormalMundo;")
      // `objectNormal` existe a partir de <beginnormal_vertex>; a normal do
      // MUNDO é o que interessa aqui, e não a de vista que o three.js já passa:
      // "vertical" tem de ser vertical no campo, não na câmera.
      .replace(
        "#include <beginnormal_vertex>",
        "#include <beginnormal_vertex>\nvNormalMundo = normalize(mat3(modelMatrix) * objectNormal);",
      );

    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vNormalMundo;")
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        {
          float deitado = abs(normalize(vNormalMundo).y);
          // 1.0 no plano, 0.0 na vertical. A faixa 0.62..0.30 é a transição:
          // telhado e rua ficam com a foto, a parede vira concreto.
          float parede = 1.0 - smoothstep(0.30, 0.62, deitado);
          float luz = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          vec3 concreto = vec3(0.58, 0.57, 0.55) * (0.72 + 0.45 * luz);
          diffuseColor.rgb = mix(diffuseColor.rgb, concreto, parede);
        }`,
      );
  };
  // Trocar o shader depois de compilado exige avisar o three.js.
  material.customProgramCacheKey = () => "solo-com-parede";
}

/** Lâmina de água do lago e do córrego, no nível em que a máquina submerge. */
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

  const malha = new THREE.Mesh(
    junta,
    new THREE.MeshStandardMaterial({
      color: "#2f6f86",
      roughness: 0.15,
      metalness: 0.2,
      transparent: true,
      opacity: 0.86,
    }),
  );
  malha.rotation.x = -Math.PI / 2;
  malha.position.y = NIVEL_AGUA;
  malha.renderOrder = 1;
  return malha;
}

export function construirCampoVisual(): CampoVisual {
  const grupo = new THREE.Group();
  // Micro-textura por classe de solo, tingida pela foto. Se o material não
  // montar (sem `document`, como na bancada), o chão de sempre.
  // Desenho de cena pré-montada (`estilo: "mapa"`) vai drapejado como está:
  // micro-textura de terra por cima de asfalto pintado seria solo inventado.
  const foto = texturaSatelite();
  const solo = foto?.estilo === "mapa" ? null : criarMaterialSolo({ foto });
  grupo.add(solo ? malhaTerrenoSolo(solo) : malhaTerreno());
  // A maquete: paredes de corte, fundo e pedestal por baixo do relevo.
  grupo.add(construirBlocoTerreno().grupo);
  grupo.add(malhaAgua());
  // Árvores, construções e água detectadas na imagem de satélite — o mesmo
  // construtor da cena dirigível, para os dois chãos serem o mesmo chão.
  const cobertura = construirCoberturaVisual();
  if (cobertura) grupo.add(cobertura.grupo);
  // Divisa, APP e Reserva Legal — o dado jurídico do CAR sobre o relevo.
  const camadas = construirCamadasCar();
  if (camadas) grupo.add(camadas.grupo);

  return {
    grupo,
    atualizarClima() {
      solo?.atualizarClima();
    },
    atualizarCamadas() {
      solo?.atualizarCamadas();
    },
    descartar() {
      grupo.traverse((o) => {
        const malha = o as THREE.Mesh;
        if (!malha.isMesh) return;
        malha.geometry?.dispose();
        const mats = Array.isArray(malha.material) ? malha.material : [malha.material];
        for (const m of mats) if (m !== solo?.material) m?.dispose();
      });
      // As texturas de detalhe são compartilhadas entre reconstruções; o
      // material e os mapas de dados deste campo, não.
      solo?.descartar();
      grupo.clear();
    },
  };
}
