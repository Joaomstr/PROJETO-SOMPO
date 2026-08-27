/**
 * A cobertura detectada na imagem de satélite, em três dimensões.
 *
 * Compartilhado pelas DUAS cenas (simulador dirigível e gêmeo da frota) pela
 * mesma razão de sempre: o chão tem que ser o mesmo nos dois lugares. Tudo é
 * instanciado — milhares de árvores custam UMA chamada de desenho por parte
 * (tronco, copa), e uma reconstrução inteira fica abaixo de um quadro.
 *
 * As alturas saem de `alturaEm`, a mesma função da física: árvore não flutua
 * nem afunda quando o relevo troca, porque ela nunca guardou altura própria.
 */
import * as THREE from "three";
import { alturaEm, coberturaCampo, visibilidadeCamadas } from "@/dominio/campo3d/terreno";

export interface CoberturaVisual {
  grupo: THREE.Group;
  arvores: number;
  construcoes: number;
  celulasAgua: number;
  descartar(): void;
}

function instanciar(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  posicoes: Array<{ x: number; z: number; escala?: number; giro?: number; y?: number }>,
): THREE.InstancedMesh {
  const malha = new THREE.InstancedMesh(geo, mat, posicoes.length);
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const e = new THREE.Vector3();
  const cima = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < posicoes.length; i++) {
    const item = posicoes[i]!;
    p.set(item.x, item.y ?? alturaEm(item.x, item.z), item.z);
    e.setScalar(item.escala ?? 1);
    q.setFromAxisAngle(cima, item.giro ?? 0);
    malha.setMatrixAt(i, m.compose(p, q, e));
  }
  malha.instanceMatrix.needsUpdate = true;
  malha.castShadow = true;
  malha.receiveShadow = true;
  return malha;
}

/** Monta a cobertura corrente, ou devolve `null` se não houver nenhuma. */
export function construirCoberturaVisual(): CoberturaVisual | null {
  const cobertura = coberturaCampo();
  if (!cobertura) return null;
  const grupo = new THREE.Group();
  const descartaveis: Array<THREE.BufferGeometry | THREE.Material> = [];

  /* ---- árvores: tronco + copa, instanciados separadamente ---- */
  const vis = visibilidadeCamadas();
  if (vis.arvores && cobertura.arvores.length) {
    const tronco = new THREE.CylinderGeometry(0.28, 0.42, 3.2, 6);
    tronco.translate(0, 1.6, 0);
    const copaPartes = [new THREE.ConeGeometry(2.7, 3.0, 8), new THREE.ConeGeometry(2.1, 2.6, 8)];
    copaPartes[0]!.translate(0, 4.2, 0);
    copaPartes[1]!.translate(0, 5.8, 0);
    const copa = mesclar(copaPartes);
    const matTronco = new THREE.MeshStandardMaterial({ color: "#5d4630", roughness: 0.95 });
    const matCopa = new THREE.MeshStandardMaterial({ color: "#2e4d26", roughness: 0.92 });
    const arvores = cobertura.arvores.map((a) => ({
      ...a,
      giro: (a.x * 13.37 + a.z * 7.77) % (Math.PI * 2),
    }));
    grupo.add(instanciar(tronco, matTronco, arvores));
    grupo.add(instanciar(copa, matCopa, arvores));
    descartaveis.push(tronco, copa, matTronco, matCopa);
  }

  /* ---- construções: corpo + telhado de quatro águas ---- */
  if (vis.construcoes && cobertura.construcoes.length) {
    const corpo = new THREE.BoxGeometry(1, 1, 1);
    corpo.translate(0, 0.5, 0);
    const telhado = new THREE.ConeGeometry(Math.SQRT1_2, 0.42, 4);
    telhado.rotateY(Math.PI / 4);
    telhado.translate(0, 1.21, 0);
    const matCorpo = new THREE.MeshStandardMaterial({ color: "#d8d2c4", roughness: 0.85 });
    const matTelhado = new THREE.MeshStandardMaterial({ color: "#8a4a35", roughness: 0.8 });

    // Instância por construção com escala NÃO uniforme — matriz montada à mão.
    const corpoI = new THREE.InstancedMesh(corpo, matCorpo, cobertura.construcoes.length);
    const telhadoI = new THREE.InstancedMesh(telhado, matTelhado, cobertura.construcoes.length);
    const m = new THREE.Matrix4();
    for (let i = 0; i < cobertura.construcoes.length; i++) {
      const c = cobertura.construcoes[i]!;
      const alturaParede = 3.2;
      const y = alturaEm(c.x, c.z);
      m.makeScale(c.larguraM, alturaParede, c.profundidadeM);
      m.setPosition(c.x, y, c.z);
      corpoI.setMatrixAt(i, m);
      telhadoI.setMatrixAt(i, m);
    }
    corpoI.instanceMatrix.needsUpdate = true;
    telhadoI.instanceMatrix.needsUpdate = true;
    corpoI.castShadow = telhadoI.castShadow = true;
    corpoI.receiveShadow = telhadoI.receiveShadow = true;
    grupo.add(corpoI, telhadoI);
    descartaveis.push(corpo, telhado, matCorpo, matTelhado);
  }

  /* ---- água detectada: LÂMINA CONTÍNUA, nivelada por manchas ---- */
  // O confete de quadradinhos vinha de cada célula boiar na PRÓPRIA altura do
  // terreno — água de verdade é plana. Aqui as células viram uma malha só,
  // com o nível QUANTIZADO em degraus de 75 cm: células vizinhas do mesmo
  // degrau ficam coplanares (lago espelhado); um rio descendo o vale vira uma
  // escada suave de lâminas, como açudes em sequência — não um tabuleiro.
  if (vis.agua && cobertura.agua.length) {
    const meia = cobertura.celulaM * 0.58; // 16% de sobreposição fecha as juntas
    const n = cobertura.agua.length;
    const posicoes = new Float32Array(n * 4 * 3);
    const indices = new Uint32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const c = cobertura.agua[i]!;
      const nivel = Math.round((alturaEm(c.x, c.z) + 0.14) / 0.75) * 0.75 + 0.06;
      const b = i * 12;
      posicoes.set(
        [
          c.x - meia,
          nivel,
          c.z - meia,
          c.x + meia,
          nivel,
          c.z - meia,
          c.x + meia,
          nivel,
          c.z + meia,
          c.x - meia,
          nivel,
          c.z + meia,
        ],
        b,
      );
      indices.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    }
    const geoAgua = new THREE.BufferGeometry();
    geoAgua.setAttribute("position", new THREE.BufferAttribute(posicoes, 3));
    geoAgua.setIndex(new THREE.BufferAttribute(indices, 1));
    geoAgua.computeVertexNormals();
    const matAgua = new THREE.MeshStandardMaterial({
      color: "#2f6f86",
      roughness: 0.15,
      metalness: 0.2,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const malha = new THREE.Mesh(geoAgua, matAgua);
    malha.receiveShadow = true;
    malha.renderOrder = 1;
    grupo.add(malha);
    descartaveis.push(geoAgua, matAgua);
  }

  return {
    grupo,
    arvores: cobertura.arvores.length,
    construcoes: cobertura.construcoes.length,
    celulasAgua: cobertura.agua.length,
    descartar() {
      for (const d of descartaveis) d.dispose();
      grupo.clear();
    },
  };
}

function mesclar(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  // Cópia mínima do mergeGeometries para não importar utils aqui: as copas
  // têm o mesmo layout de atributos, então concatenar índices basta.
  const total = new THREE.BufferGeometry();
  let vertices = 0;
  let indices = 0;
  for (const g of geos) {
    vertices += g.attributes["position"]!.count;
    indices += g.index ? g.index.count : 0;
  }
  const pos = new Float32Array(vertices * 3);
  const nor = new Float32Array(vertices * 3);
  const idx = new Uint32Array(indices);
  let pv = 0;
  let pi = 0;
  let base = 0;
  for (const g of geos) {
    const p = g.attributes["position"] as THREE.BufferAttribute;
    const n = g.attributes["normal"] as THREE.BufferAttribute;
    pos.set(p.array as Float32Array, pv * 3);
    nor.set(n.array as Float32Array, pv * 3);
    if (g.index) {
      for (let i = 0; i < g.index.count; i++) idx[pi++] = g.index.getX(i) + base;
    }
    pv += p.count;
    base += p.count;
    g.dispose();
  }
  total.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  total.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  total.setIndex(new THREE.BufferAttribute(idx, 1));
  return total;
}
