/**
 * A maquete: o bloco de terra debaixo do relevo.
 *
 * Sozinha, a malha do terreno é uma casca de zero espessura — vista de lado,
 * a fazenda flutua no céu como uma folha. Este módulo fecha o sólido: quatro
 * paredes que descem da borda do relevo até uma base plana, o fundo, e um
 * pedestal escuro por baixo, como numa maquete física de escola.
 *
 * As paredes NÃO guardam altura: o topo de cada uma amostra `alturaEm` nas
 * MESMAS coordenadas dos vértices de borda da malha do terreno (mesma conta
 * da `PlaneGeometry`, bit a bit), então a emenda é exata e, quando a grade
 * troca, o bloco é reconstruído junto com a malha.
 *
 * A cor é por vértice, sem textura: funciona igual na bancada (sem `document`)
 * e no navegador. O corte mostra o que um barranco mostra — a faixa escura de
 * húmus logo abaixo da grama, depois o subsolo em estratos horizontais, com
 * bandas avermelhadas de laterita, o solo típico do interior do Brasil.
 */
import * as THREE from "three";
import { alturaEm, LADO, RES } from "@/dominio/campo3d/terreno";

export interface BlocoTerreno {
  grupo: THREE.Group;
  /** Cota da base do bloco (m): o fundo plano e o topo do pedestal. */
  yBase: number;
  descartar(): void;
}

/** Linhas de vértices entre o relevo e a base — densas perto do topo, onde está o húmus. */
const LINHAS = 22;
/** Espessura da faixa de húmus (m) abaixo da superfície. */
const HUMUS_M = 1.4;

const COR = {
  humus: new THREE.Color("#3a2e22"),
  humusClaro: new THREE.Color("#5a4632"),
  subsoloEscuro: new THREE.Color("#7a5a3e"),
  subsoloClaro: new THREE.Color("#a98a66"),
  laterita: new THREE.Color("#9a4f2f"),
  fundo: new THREE.Color("#4a3b2d"),
  pedestal: "#2a2c30",
};

/** Ruído determinístico e suave, sem tabela: bom o bastante para quebrar linhas retas. */
function ondula(a: number, b: number): number {
  return (Math.sin(a * 0.37 + b * 0.11) + Math.sin(a * 0.089 - b * 0.23) * 0.6) / 1.6;
}

/**
 * Cor do corte na cota `y`, a `profundidade` metros abaixo da superfície e na
 * posição `u` ao longo da parede. Estratos são função da cota ABSOLUTA — é
 * assim que camadas geológicas aparecem num barranco: horizontais, cortando o
 * relevo — enquanto o húmus acompanha a superfície.
 */
function corDoCorte(y: number, profundidade: number, u: number, t: number, saida: THREE.Color) {
  const yOnd = y + ondula(u, y) * 0.9;
  const estrato = (Math.sin(yOnd * 0.42) + Math.sin(yOnd * 1.35 + u * 0.02) * 0.5 + 1.5) / 3;
  saida.copy(COR.subsoloEscuro).lerp(COR.subsoloClaro, estrato);
  // Bandas de laterita, mais raras e mais largas que os estratos.
  const banda = Math.max(0, Math.sin(yOnd * 0.13 + 1.9) - 0.45) / 0.55;
  saida.lerp(COR.laterita, banda * 0.55);
  // Húmus: escuro e fino logo abaixo da grama, com a borda irregular.
  const espessura = HUMUS_M * (0.75 + (0.5 * (ondula(u * 1.7, 3) + 1)) / 2);
  if (profundidade < espessura * 1.8) {
    const f = 1 - Math.min(1, profundidade / (espessura * 1.8));
    const humus = COR.humus.clone().lerp(COR.humusClaro, Math.min(1, profundidade / espessura));
    saida.lerp(humus, f * f);
  }
  // Perto da base o corte fica mais fundo e mais escuro — sombra de maquete.
  saida.lerp(COR.fundo, t * t * 0.35);
}

/**
 * Uma parede: `pontos` são os vértices de borda do relevo em ordem, com a
 * altura já amostrada; a parede desce deles até `yBase`. Os triângulos são
 * enrolados para a normal apontar para `fora` (o vetor unitário que sai do
 * bloco por esta face).
 */
function parede(
  pontos: Array<{ x: number; y: number; z: number }>,
  yBase: number,
  fora: THREE.Vector3,
): THREE.BufferGeometry {
  const n = pontos.length;
  const posicoes = new Float32Array(n * (LINHAS + 1) * 3);
  const cores = new Float32Array(n * (LINHAS + 1) * 3);
  const cor = new THREE.Color();
  for (let j = 0; j <= LINHAS; j++) {
    // Linhas adensadas no topo: o húmus tem 1,4 m e a parede pode ter 200 m.
    const t = Math.pow(j / LINHAS, 1.7);
    for (let i = 0; i < n; i++) {
      const p = pontos[i]!;
      const y = p.y + (yBase - p.y) * t;
      const k = (j * n + i) * 3;
      posicoes[k] = p.x;
      posicoes[k + 1] = y;
      posicoes[k + 2] = p.z;
      corDoCorte(y, p.y - y, i, t, cor);
      cores[k] = cor.r;
      cores[k + 1] = cor.g;
      cores[k + 2] = cor.b;
    }
  }
  const indices: number[] = [];
  for (let j = 0; j < LINHAS; j++) {
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i;
      const b = a + 1;
      const c = a + n;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(posicoes, 3));
  g.setAttribute("color", new THREE.BufferAttribute(cores, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  // Se a ordem dos pontos deixou a normal para dentro, inverte a face.
  const normal = g.attributes["normal"] as THREE.BufferAttribute;
  const meio = Math.floor(posicoes.length / 3 / 2);
  const nx = normal.getX(meio);
  const ny = normal.getY(meio);
  const nz = normal.getZ(meio);
  if (nx * fora.x + ny * fora.y + nz * fora.z < 0) {
    const idx = g.getIndex()!;
    for (let k = 0; k < idx.count; k += 3) {
      const b = idx.getX(k + 1);
      idx.setX(k + 1, idx.getX(k + 2));
      idx.setX(k + 2, b);
    }
    g.computeVertexNormals();
  }
  return g;
}

/**
 * A profundidade do bloco abaixo do ponto mais baixo do relevo: proporcional
 * ao lado, para a maquete de um campo de 800 m e a de 12 km terem a mesma
 * proporção quando enquadradas inteiras.
 */
function profundidadeDoBloco(lado: number): number {
  return Math.min(260, Math.max(30, lado * 0.07));
}

export function construirBlocoTerreno(): BlocoTerreno {
  const lado = LADO;
  const res = RES;
  // A MESMA conta da PlaneGeometry(lado, lado, res-1, res-1) girada em -90°
  // em X: x = ix*seg - metade, z = iz*seg - metade. Reproduzir a expressão,
  // e não o valor, é o que garante a emenda exata com a malha do terreno.
  const seg = lado / (res - 1);
  const metade = lado / 2;
  const coord = (i: number) => i * seg - metade;

  const norte: Array<{ x: number; y: number; z: number }> = [];
  const sul: Array<{ x: number; y: number; z: number }> = [];
  const oeste: Array<{ x: number; y: number; z: number }> = [];
  const leste: Array<{ x: number; y: number; z: number }> = [];
  const z0 = coord(0);
  const z1 = coord(res - 1);
  let minimo = Infinity;
  for (let i = 0; i < res; i++) {
    const c = coord(i);
    const yN = alturaEm(c, z0);
    const yS = alturaEm(c, z1);
    const yO = alturaEm(z0, c);
    const yL = alturaEm(z1, c);
    norte.push({ x: c, y: yN, z: z0 });
    sul.push({ x: c, y: yS, z: z1 });
    oeste.push({ x: z0, y: yO, z: c });
    leste.push({ x: z1, y: yL, z: c });
    minimo = Math.min(minimo, yN, yS, yO, yL);
  }
  // O interior pode ser mais fundo que a borda (um vale): amostra grossa
  // para o fundo do bloco ficar abaixo de TODO o relevo.
  const passos = 96;
  for (let iz = 0; iz <= passos; iz++) {
    for (let ix = 0; ix <= passos; ix++) {
      minimo = Math.min(
        minimo,
        alturaEm(coord((ix * (res - 1)) / passos), coord((iz * (res - 1)) / passos)),
      );
    }
  }
  const yBase = minimo - profundidadeDoBloco(lado);

  const grupo = new THREE.Group();
  grupo.name = "bloco-terreno";
  const materialCorte = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  const paredes = [
    parede(norte, yBase, new THREE.Vector3(0, 0, -1)),
    parede(sul, yBase, new THREE.Vector3(0, 0, 1)),
    parede(oeste, yBase, new THREE.Vector3(-1, 0, 0)),
    parede(leste, yBase, new THREE.Vector3(1, 0, 0)),
  ];
  for (const g of paredes) {
    const m = new THREE.Mesh(g, materialCorte);
    m.receiveShadow = true;
    grupo.add(m);
  }

  // Fundo: um plano virado para baixo, na cota da base.
  const fundoG = new THREE.PlaneGeometry(lado, lado);
  fundoG.rotateX(Math.PI / 2);
  fundoG.translate(0, yBase, 0);
  grupo.add(
    new THREE.Mesh(fundoG, new THREE.MeshStandardMaterial({ color: COR.fundo, roughness: 1 })),
  );

  // Pedestal: a placa escura da maquete, um pouco maior que o bloco.
  const sobra = lado * 0.03;
  const espessura = Math.min(40, Math.max(3, lado * 0.012));
  const pedestalG = new THREE.BoxGeometry(lado + 2 * sobra, espessura, lado + 2 * sobra);
  pedestalG.translate(0, yBase - espessura / 2, 0);
  const pedestal = new THREE.Mesh(
    pedestalG,
    new THREE.MeshStandardMaterial({ color: COR.pedestal, roughness: 0.75, metalness: 0.05 }),
  );
  pedestal.receiveShadow = true;
  grupo.add(pedestal);

  return {
    grupo,
    yBase,
    descartar() {
      grupo.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) mat?.dispose();
      });
      grupo.clear();
    },
  };
}
