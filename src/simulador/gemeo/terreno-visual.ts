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
import { construirCurvasNivel } from "./curvas-nivel";
import {
  alturaEm,
  CORREGO,
  encharcamentoEm,
  LADO,
  LAGO,
  METADE,
  NIVEL_AGUA,
  RES,
  restricaoEm,
  temContornoConhecido,
  texturaSatelite,
  zonaEm,
  type Zona,
} from "@/dominio/campo3d/terreno";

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
  /** Carta topográfica traçada sobre o relevo — `null` em campo plano. */
  curvas: { intervaloM: number; quantidade: number } | null;
  descartar(): void;
}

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
  const foto = texturaSatelite();
  let material: THREE.MeshStandardMaterial;
  if (foto) {
    const tex = new THREE.TextureLoader().load(foto.dataUrl);
    tex.flipY = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    material = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.96,
      metalness: 0,
      // Ver a nota sobre `DoubleSide` no ramo sem foto: o chão precisa existir
      // pelos dois lados, senão some quando a câmera raspa o relevo.
      side: THREE.DoubleSide,
    });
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
  } else {
    material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.96,
      metalness: 0,
      // O chão é renderizado dos DOIS lados. O padrão do three é desenhar só a
      // face de cima; bastava a câmera raspar o relevo para o terreno sumir e
      // a tela mostrar o que estava do outro lado — árvores "enterradas" e céu
      // atravessando o campo. Uma malha de espessura zero não pode depender de
      // ser vista sempre pelo lado certo.
      side: THREE.DoubleSide,
    });
  }
  const malha = new THREE.Mesh(g, material);
  malha.receiveShadow = true;
  return malha;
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
      // Mesma razão do terreno: vista de baixo, a lâmina de água não pode
      // desaparecer e deixar o lago virar um buraco.
      side: THREE.DoubleSide,
    }),
  );
  malha.rotation.x = -Math.PI / 2;
  malha.position.y = NIVEL_AGUA;
  malha.renderOrder = 1;
  return malha;
}

/**
 * Saia da borda: a parede de terra que desce do contorno do campo até abaixo
 * do ponto mais fundo do relevo.
 *
 * Sem ela a malha do terreno é uma folha de espessura zero. Vista de raspão, a
 * borda vira um corte de papel — foi o que a tela mostrava: o campo terminando
 * numa aresta fina, com o céu do outro lado. A saia fecha o volume, e de
 * qualquer ângulo o campo passa a ser um bloco de terra.
 *
 * As alturas do topo saem de `alturaEm` nos MESMOS pontos em que a malha do
 * terreno amostra sua borda (mesmo `PASSO_M`, mesmo `RES`), então não há
 * fresta entre as duas — e, como tudo aqui, nenhuma altura é guardada: se a
 * grade trocar, a saia é reconstruída junto com o resto do campo.
 */
function malhaSaia(): THREE.Mesh {
  const passo = LADO / (RES - 1);
  const contorno: Array<[number, number]> = [];
  for (let i = 0; i < RES - 1; i++) contorno.push([-METADE + i * passo, -METADE]);
  for (let i = 0; i < RES - 1; i++) contorno.push([METADE, -METADE + i * passo]);
  for (let i = RES - 1; i > 0; i--) contorno.push([-METADE + i * passo, METADE]);
  for (let i = RES - 1; i > 0; i--) contorno.push([-METADE, -METADE + i * passo]);
  contorno.push(contorno[0]!);

  const alturas = contorno.map(([x, z]) => alturaEm(x, z));
  // A base desce abaixo do ponto mais fundo do contorno E do nível da água,
  // para a saia nunca aparecer "flutuando" acima do lago.
  const base = Math.min(Math.min(...alturas), NIVEL_AGUA) - 40;

  const posicoes: number[] = [];
  for (let i = 0; i < contorno.length - 1; i++) {
    const [x0, z0] = contorno[i]!;
    const [x1, z1] = contorno[i + 1]!;
    const h0 = alturas[i]!;
    const h1 = alturas[i + 1]!;
    // Dois triângulos por segmento: topo acompanha o relevo, base é plana.
    posicoes.push(x0, h0, z0, x1, h1, z1, x1, base, z1);
    posicoes.push(x0, h0, z0, x1, base, z1, x0, base, z0);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(posicoes, 3));
  g.computeVertexNormals();

  return new THREE.Mesh(
    g,
    new THREE.MeshStandardMaterial({
      color: "#5c4b38",
      roughness: 1,
      metalness: 0,
      side: THREE.DoubleSide,
    }),
  );
}

export function construirCampoVisual(): CampoVisual {
  const grupo = new THREE.Group();
  grupo.add(malhaTerreno());
  grupo.add(malhaSaia());
  grupo.add(malhaAgua());
  // Árvores, construções e água detectadas na imagem de satélite — o mesmo
  // construtor da cena dirigível, para os dois chãos serem o mesmo chão.
  const cobertura = construirCoberturaVisual();
  if (cobertura) grupo.add(cobertura.grupo);
  // Divisa, APP e Reserva Legal — o dado jurídico do CAR sobre o relevo.
  const camadas = construirCamadasCar();
  if (camadas) grupo.add(camadas.grupo);
  // Carta topográfica do próprio relevo, por último: ela desenha por cima.
  const curvas = construirCurvasNivel();
  if (curvas) grupo.add(curvas.grupo);

  return {
    grupo,
    curvas: curvas ? { intervaloM: curvas.intervaloM, quantidade: curvas.quantidade } : null,
    descartar() {
      grupo.traverse((o) => {
        // Malha, linha ou ponto: tudo que carrega geometria e material precisa
        // devolver a memória da GPU. Testar `isMesh` deixava as curvas de nível
        // (LineSegments) vazando a cada troca de fazenda.
        const desenho = o as Partial<THREE.Mesh>;
        if (!desenho.geometry && !desenho.material) return;
        desenho.geometry?.dispose();
        const mats = Array.isArray(desenho.material) ? desenho.material : [desenho.material];
        for (const m of mats) m?.dispose();
      });
      grupo.clear();
    },
  };
}
