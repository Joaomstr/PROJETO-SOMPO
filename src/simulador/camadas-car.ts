/**
 * As camadas LEGAIS do CAR, em três dimensões — a ideia da extrusão temática
 * aplicada ao que o seguro precisa ver: onde o imóvel termina e onde a máquina
 * não deveria entrar.
 *
 *  - Contorno do imóvel: cortina alta e discreta na divisa — a "cerca" do
 *    gêmeo. Azul institucional.
 *  - APP (Área de Preservação Permanente): cortina ciano translúcida.
 *  - Reserva Legal: cortina verde-escura translúcida.
 *
 * São cortinas verticais apoiadas no relevo (base em `alturaEm`, a mesma
 * função da física), não platôs: o interior fica livre para a fotografia de
 * satélite contar o que existe lá; a cortina marca o LIMITE, que é o dado
 * jurídico do CAR. Compartilhado pelas duas cenas, como toda a cobertura.
 */
import * as THREE from "three";
import { alturaEm, recorteCarAtual, visibilidadeCamadas } from "@/dominio/campo3d/terreno";

export interface CamadasCar {
  grupo: THREE.Group;
  descartar(): void;
}

const PASSO_AMOSTRA_M = 8;

interface EstiloCamada {
  cor: string;
  alturaM: number;
  opacidade: number;
}

const ESTILO: Record<"contorno" | "app" | "reservaLegal", EstiloCamada> = {
  contorno: { cor: "#2b6cb0", alturaM: 7, opacidade: 0.28 },
  app: { cor: "#0e9f9f", alturaM: 4, opacidade: 0.3 },
  reservaLegal: { cor: "#1e5e2e", alturaM: 5, opacidade: 0.3 },
};

/** Cortina vertical ao longo de um anel, apoiada no relevo. */
function cortinaDoAnel(
  anel: Array<[number, number]>,
  alturaM: number,
): THREE.BufferGeometry | null {
  if (anel.length < 3) return null;
  // Reamostra as arestas: sem isso a cortina atravessa morro entre dois
  // vértices distantes do shapefile.
  const pontos: Array<[number, number]> = [];
  for (let i = 0; i < anel.length; i++) {
    const [x0, z0] = anel[i]!;
    const [x1, z1] = anel[(i + 1) % anel.length]!;
    const distancia = Math.hypot(x1 - x0, z1 - z0);
    const passos = Math.max(1, Math.ceil(distancia / PASSO_AMOSTRA_M));
    for (let k = 0; k < passos; k++) {
      pontos.push([x0 + ((x1 - x0) * k) / passos, z0 + ((z1 - z0) * k) / passos]);
    }
  }
  const n = pontos.length;
  const posicoes = new Float32Array(n * 2 * 3);
  const indices = new Uint32Array(n * 6);
  for (let i = 0; i < n; i++) {
    const [x, z] = pontos[i]!;
    const base = alturaEm(x, z) + 0.05;
    posicoes.set([x, base, z], i * 6);
    posicoes.set([x, base + alturaM, z], i * 6 + 3);
    const a = i * 2;
    const b = ((i + 1) % n) * 2;
    indices.set([a, b, a + 1, b, b + 1, a + 1], i * 6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(posicoes, 3));
  g.setIndex(new THREE.BufferAttribute(indices, 1));
  g.computeVertexNormals();
  return g;
}

/** Monta as camadas do recorte corrente, ou `null` se não houver recorte. */
export function construirCamadasCar(): CamadasCar | null {
  const recorte = recorteCarAtual();
  if (!recorte) return null;

  const grupo = new THREE.Group();
  const descartaveis: Array<THREE.BufferGeometry | THREE.Material> = [];

  const desenhar = (
    registros: Array<Array<Array<[number, number]>>>,
    estilo: EstiloCamada,
  ): void => {
    if (!registros.length) return;
    const material = new THREE.MeshBasicMaterial({
      color: estilo.cor,
      transparent: true,
      opacity: estilo.opacidade,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    descartaveis.push(material);
    for (const registro of registros) {
      for (const anel of registro) {
        const geometria = cortinaDoAnel(anel, estilo.alturaM);
        if (!geometria) continue;
        const malha = new THREE.Mesh(geometria, material);
        malha.renderOrder = 2;
        grupo.add(malha);
        descartaveis.push(geometria);
      }
    }
  };

  const vis = visibilidadeCamadas();
  if (vis.contorno) desenhar(recorte.contorno, ESTILO.contorno);
  if (vis.app) desenhar(recorte.app, ESTILO.app);
  if (vis.reservaLegal) desenhar(recorte.reservaLegal, ESTILO.reservaLegal);

  return {
    grupo,
    descartar() {
      for (const d of descartaveis) d.dispose();
      grupo.clear();
    },
  };
}
