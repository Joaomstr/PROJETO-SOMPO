/**
 * O quarteirão urbano na cena: prédio que se vê é prédio em que se bate.
 *
 * Mesmo compromisso do terreno em `cenario.ts` — lá a malha visual e o campo de
 * alturas da física saem da MESMA grade, e aqui a caixa que o carro acerta sai
 * do MESMO contorno que virou parede. Se fossem duas fontes, o gêmeo mostraria
 * uma calçada livre onde a física tem muro, e a demonstração perderia o sentido.
 *
 * DE ONDE VEM A GEOMETRIA
 * `urbano.ts`, que traduziu o recorte do OpenStreetMap para metros locais. Este
 * módulo não busca nada e não interpreta tag nenhuma: recebe contorno e altura
 * prontos e transforma em three.js e em corpo do Rapier.
 *
 * O QUE A COR DIZ
 * Prédio com altura medida (`height` no OSM) sai em concreto claro; prédio cuja
 * altura foi derivada de `building:levels`, ou que caiu na altura de
 * referência, sai mais escuro e fosco. Não é decoração: é o operador
 * conseguindo ver, de dentro da cena, qual silhueta é dado e qual é estimativa
 * — a mesma regra que faz o selo "simulado" existir no resto do portal.
 *
 * AS VIAS SÃO FITAS, E SÓ VISUAIS
 * O atrito e a sacudida da rua já entram pela física, em `atritoEm()` e
 * `rugosidadeEm()` do terreno. A fita desenhada aqui existe para a rua ser
 * visível; ela não tem colisor, senão haveria duas superfícies disputando o
 * mesmo ponto do chão.
 */
import * as THREE from "three";
import { Body, Convexo, Vec3 } from "../sketchbook/physics/motor";
import type { World } from "../sketchbook/world/World";
import { alturaEm, gradeAtual } from "@/dominio/campo3d/terreno";
import { quarteiraoAtual, type Predio, type Via } from "@/dominio/campo3d/urbano";

export interface Cidade {
  grupo: THREE.Group;
  corpos: Body[];
  descartar(): void;
}

/**
 * O quarteirão sem física: só malha, para quem não tem mundo de colisão.
 *
 * O /gemeo é exatamente esse caso. Ele não é o simulador dirigível — é um
 * visualizador em three.js puro, sem `World` do Sketchbook e sem corpo rígido
 * nenhum. Foi o que me escapou na primeira ligação: pendurei o quarteirão no
 * `simulador.ts`, que é do /campo-3d, e no /gemeo os prédios simplesmente não
 * nasciam, sem erro nenhum aparecer — o painel enchia de números e a cena
 * ficava verde.
 */
export interface CidadeVisual {
  grupo: THREE.Group;
  descartar(): void;
}

/** Espessura da fita de via acima do relevo, em metros. */
const ESPESSURA_VIA = 0.12;

/**
 * Paleta de MAQUETE, e a ausência de cor é o ponto.
 *
 * Isto não é a cena bonita: é o cenário de gravação. Quem assiste ao vídeo
 * precisa entender em dois segundos o que é prédio, o que é rua e onde o carro
 * está — e textura de satélite, telhado colorido e copa de árvore competem com
 * o ponto que se move, que é a única coisa que importa ali.
 *
 * Então tudo é o mesmo cinza claro, e QUEM SEPARA AS FORMAS É A SOMBRA. É a
 * mesma razão de uma maquete de arquitetura ser branca: sem cor para distrair,
 * a luz rasante entrega volume, distância e profundidade sozinha.
 *
 * A rua é só um degrau mais escura — o bastante para ler o traçado, não o
 * bastante para virar assunto.
 */
const COR = {
  predio: 0xd8d6d2,
  via: 0xa9a6a1,
  calcada: 0xc2bfba,
  chao: 0xcfccc7,
};

/** Calçada um tom acima da pista, para a borda da rua existir sem virar cor. */
function corDaVia(v: Via): number {
  return v.tipo === "pedestre" ? COR.calcada : COR.via;
}

/**
 * Altura do terreno sob o contorno, pelo ponto mais BAIXO.
 *
 * Assentar pela média deixaria metade do prédio flutuando numa ladeira — e rua
 * de São Paulo é ladeira. Pelo mais baixo, o prédio enterra um pouco no lado de
 * cima, que é o que um prédio de verdade faz com o corte do terreno.
 */
function baseDoPredio(anel: Array<[number, number]>): number {
  let menor = Number.POSITIVE_INFINITY;
  for (const [x, z] of anel) {
    const h = alturaEm(x, z);
    if (h < menor) menor = h;
  }
  return Number.isFinite(menor) ? menor : 0;
}

/**
 * Malha de um prédio: o contorno extrudado para cima.
 *
 * O `Shape` do three.js vive no plano XY e a extrusão cresce em +Z; a cena quer
 * o contorno em XZ crescendo em +Y.
 *
 * O SINAL DA ROTAÇÃO IMPORTA, E ERRAR NÃO DÁ ERRO NENHUM. Girar −90° em X leva
 * (x, y, z) para (x, z, −y): o `y` do Shape, que carrega o z do contorno,
 * chegaria ao mundo NEGADO, e o quarteirão inteiro nasceria espelhado
 * norte-sul — prédios de um lado, ruas do outro, cada coisa desenhada com
 * capricho no lugar errado. Girando +90° o mapa é (x, y, z) → (x, −z, y): o z
 * do contorno chega intacto e a extrusão aponta para −Y, que o `translate`
 * seguinte sobe para a base do prédio ficar no chão.
 */
export function geometriaPredio(p: Predio, base: number): THREE.ExtrudeGeometry {
  const forma = new THREE.Shape();
  forma.moveTo(p.anel[0]![0], p.anel[0]![1]);
  for (let i = 1; i < p.anel.length; i++) forma.lineTo(p.anel[i]![0], p.anel[i]![1]);
  forma.closePath();

  const geo = new THREE.ExtrudeGeometry(forma, { depth: p.alturaM, bevelEnabled: false });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, base + p.alturaM, 0);
  return geo;
}

/**
 * Os DOIS materiais de prédio do quarteirão inteiro — não um por prédio.
 *
 * Medido na Avenida Anália Franco: 1196 edificações num recorte de 800 m. Um
 * material por prédio seriam 1196 materiais e 1196 chamadas de desenho, o que
 * derruba o quadro sozinho, sem nenhum erro aparecer. Dois materiais
 * compartilhados fazem o three.js agrupar o lote.
 *
 * Continuam sendo DOIS, e não um: a cor é o que diz se a altura foi medida ou
 * estimada, e essa distinção vale o material extra.
 */
function materiaisPredio() {
  // Um material para o quarteirão inteiro: uma chamada de desenho, e a
  // distinção medido/estimado sai da cor porque na maquete ela seria ruído.
  // Quem precisa desse número tem ele escrito no painel, em texto.
  const unico = new THREE.MeshLambertMaterial({ color: COR.predio, flatShading: true });
  return { medido: unico, estimado: unico };
}

function malhaPredio(
  p: Predio,
  base: number,
  mats: ReturnType<typeof materiaisPredio>,
): THREE.Mesh {
  const geo = geometriaPredio(p, base);
  const material = p.alturaMedida ? mats.medido : mats.estimado;
  const malha = new THREE.Mesh(geo, material);
  malha.castShadow = true;
  malha.receiveShadow = true;
  malha.name = p.nome ?? "edificação";
  return malha;
}

/**
 * Colisor de um prédio: casco convexo do contorno extrudado.
 *
 * Casco e não caixa alinhada aos eixos: um prédio girado em relação ao norte —
 * que em São Paulo é a regra, não a exceção — teria a caixa transbordando para
 * dentro da faixa de rolamento, e o carro bateria no nada antes de chegar à
 * parede.
 *
 * O teto do casco convexo é o prédio em L: a reentrância é fechada. Na prática
 * a reentrância de um L é pátio ou recuo do próprio lote, não a rua; quando
 * isso incomodar, o passo seguinte é `Malha` (trimesh) por prédio, que o motor
 * já suporta e custa mais a montar.
 */
function corpoPredio(p: Predio, base: number): Body | null {
  // O casco precisa de volume: contorno degenerado (todos os pontos colineares)
  // faz o Rapier recusar, e recusar aqui é mais barato que tratar a exceção.
  if (p.anel.length < 3) return null;

  const v = new Float32Array(p.anel.length * 6);
  let i = 0;
  for (const [x, z] of p.anel) {
    v[i++] = x;
    v[i++] = base;
    v[i++] = z;
    v[i++] = x;
    v[i++] = base + p.alturaM;
    v[i++] = z;
  }
  try {
    const corpo = new Body({ mass: 0, atrito: 0.6 });
    corpo.addShape(new Convexo(v));
    return corpo;
  } catch {
    // Contorno que o Rapier não consegue fechar: o prédio fica visível e sem
    // colisão, o que é melhor do que derrubar a montagem do quarteirão inteiro.
    return null;
  }
}

/**
 * Fita de uma via, acompanhando o relevo.
 *
 * Um plano só não serve: numa ladeira ele atravessaria o chão de um lado e
 * flutuaria do outro. A fita é montada segmento a segmento, cada borda na
 * altura do terreno naquele ponto, com uma folga para não brigar com o chão
 * pelo mesmo pixel (z-fighting).
 */
function malhaVia(v: Via): THREE.Mesh | null {
  if (v.eixo.length < 2) return null;
  const meia = v.larguraM / 2;
  const pos: number[] = [];
  const idx: number[] = [];

  for (let i = 0; i < v.eixo.length; i++) {
    const [x, z] = v.eixo[i]!;
    // Direção do segmento: no meio do traçado usa o vizinho de trás e o da
    // frente, para a fita não quebrar a largura nas curvas.
    const [ax, az] = v.eixo[Math.max(0, i - 1)]!;
    const [bx, bz] = v.eixo[Math.min(v.eixo.length - 1, i + 1)]!;
    const dx = bx - ax;
    const dz = bz - az;
    const comp = Math.hypot(dx, dz) || 1;
    // Normal no plano: gira a direção 90°.
    const nx = (-dz / comp) * meia;
    const nz = (dx / comp) * meia;

    const e: [number, number] = [x + nx, z + nz];
    const d: [number, number] = [x - nx, z - nz];
    pos.push(e[0], alturaEm(e[0], e[1]) + ESPESSURA_VIA, e[1]);
    pos.push(d[0], alturaEm(d[0], d[1]) + ESPESSURA_VIA, d[1]);

    if (i > 0) {
      const a = (i - 1) * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();

  const malha = new THREE.Mesh(
    geo,
    new THREE.MeshLambertMaterial({ color: corDaVia(v), side: THREE.DoubleSide }),
  );
  malha.receiveShadow = true;
  malha.name = v.nome ?? v.tipo;
  return malha;
}

/**
 * Monta o quarteirão carregado. Devolve `null` quando não há recorte urbano —
 * o gêmeo continua sendo a fazenda, sem nada a acrescentar na cena.
 */
/**
 * O relevo carregado já é uma SUPERFÍCIE medida, com os volumes dentro?
 *
 * Quando a grade vem de LiDAR MDS (o seed da Anália Franco, por exemplo), o
 * prédio já existe no terreno com a forma e a altura reais. Desenhar por cima
 * a caixa extrudada do OSM põe DUAS cópias de cada edifício, uma dentro da
 * outra — foi exatamente o que apareceu no primeiro teste em tela.
 *
 * A VIA CONTINUA VINDO DO OSM, e isso é de propósito: ela é chão, não volume.
 * Não briga com o relevo, e é dela que saem o pavimento, o atrito e a
 * sacudida — coisas que nenhuma nuvem de pontos carrega.
 *
 * O TETO DESTA REGRA, DECLARADO: uma grade de MDE que seja só terreno (SRTM,
 * Copernicus) não tem prédio nenhum, e aqui ela é tratada como se tivesse. O
 * banco não guarda "isto é superfície ou terreno", e inventar a distinção
 * lendo o rótulo por substring seria pior — quebraria calado no dia em que
 * alguém reescrevesse o texto. Na prática o recorte urbano só é buscado em
 * unidade marcada como urbana, onde a grade carregada é a do LiDAR.
 */
function relevoTemVolumes(): boolean {
  return gradeAtual().fonte === "mde";
}

export function construirCidadeVisual(): CidadeVisual | null {
  const q = quarteiraoAtual();
  if (!q || (q.predios.length === 0 && q.vias.length === 0 && q.arvores.length === 0)) return null;

  const grupo = new THREE.Group();
  grupo.name = "quarteirao-urbano";
  const mats = materiaisPredio();

  for (const via of q.vias) {
    const m = malhaVia(via);
    if (m) grupo.add(m);
  }
  // Arvore NAO entra na maquete. O pedido foi explicito, e a razao e boa: copa
  // e a forma que mais esconde rua e fachada vista de cima, que e de onde o
  // video vai ser gravado.
  for (const predio of q.predios) {
    grupo.add(malhaPredio(predio, baseDoPredio(predio.anel), mats));
  }

  return { grupo, descartar: () => descartarGrupo(grupo) };
}

/** Descarte de geometria e material, com material compartilhado em mente. */
function descartarGrupo(grupo: THREE.Group): void {
  // Geometria é por prédio; material é compartilhado. Descartar o mesmo
  // material 1196 vezes não quebra, mas o Set deixa a intenção explícita.
  const jaDescartados = new Set<THREE.Material>();
  grupo.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    const lista = Array.isArray(m.material) ? m.material : [m.material];
    for (const mat of lista) {
      if (!mat || jaDescartados.has(mat)) continue;
      jaDescartados.add(mat);
      mat.dispose();
    }
  });
  grupo.clear();
}

/** O quarteirão COM colisão, para o simulador dirigível do /campo-3d. */
export function construirCidade(world: World): Cidade | null {
  const visual = construirCidadeVisual();
  if (!visual) return null;
  const q = quarteiraoAtual()!;
  const grupo = visual.grupo;
  const corpos: Body[] = [];

  // Sem casco convexo quando o relevo ja traz os volumes: o campo de alturas do
  // terreno ja e a parede, e um segundo colisor no mesmo lugar faria o veiculo
  // bater duas vezes.
  if (!relevoTemVolumes()) {
    for (const predio of q.predios) {
      const corpo = corpoPredio(predio, baseDoPredio(predio.anel));
      if (corpo) {
        world.physicsWorld.addBody(corpo);
        corpos.push(corpo);
      }
    }
  }

  // Sem isto a cascata de sombras não enxerga o objeto e o prédio fica sem
  // sombra — a mesma exigência que `cenario.ts` documenta para toda malha nova.
  const registrados = new Set<THREE.Material>();
  grupo.traverse((o) => {
    const malha = o as THREE.Mesh;
    if (!malha.isMesh) return;
    const mats = Array.isArray(malha.material) ? malha.material : [malha.material];
    for (const mat of mats) {
      if (!mat || registrados.has(mat)) continue;
      registrados.add(mat);
      world.sky.csm.setupMaterial(mat);
    }
  });

  world.graphicsWorld.add(grupo);

  return {
    grupo,
    corpos,
    descartar() {
      for (const c of corpos) world.physicsWorld.removeBody(c);
      corpos.length = 0;
      world.graphicsWorld.remove(grupo);
      visual.descartar();
    },
  };
}
