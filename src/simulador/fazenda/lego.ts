/**
 * Peças de encaixe — o vocabulário visual do simulador.
 *
 * POR QUE PEÇAS DE PLÁSTICO E NÃO UM MODELO "REALISTA"
 * Um trator modelado com pretensão fotorrealista, sem textura de verdade e sem
 * artista, vira um borrão cinza que parece defeito. Um trator montado em peças
 * de encaixe é lido na hora como estilizado de propósito: as cores chapadas
 * ficam nítidas em qualquer tela, a silhueta é reconhecível a 200 m de
 * distância e o brilho do plástico dá à cena um acabamento que geometria
 * simples normalmente não tem. É a mesma decisão do exemplo LDraw do three.js.
 *
 * COMO FUNCIONA
 * Toda peça é uma caixa com cantos arredondados (o chanfro é o que faz a luz
 * "correr" na quina e a peça parecer moldada) com os pinos de encaixe fundidos
 * na mesma geometria. Uma peça = um objeto de desenho, com pinos e tudo.
 *
 * As medidas são as reais do sistema de encaixe, convertidas para a escala do
 * campo: passo de 8 mm entre pinos e altura de 9,6 mm por bloco viram
 * `PASSO` e `ALTURA_BLOCO` em metros, de modo que um trator montado com uns 30
 * pinos de comprimento dê os ~4,4 m de um trator de verdade.
 */

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** Distância entre centros de pinos, em metros de campo. */
export const PASSO = 0.16;
/** Altura de um bloco inteiro (3 placas). */
export const ALTURA_BLOCO = PASSO * 1.2;
/** Altura de uma placa. */
export const ALTURA_PLACA = ALTURA_BLOCO / 3;

const RAIO_PINO = PASSO * 0.3;
const ALTURA_PINO = PASSO * 0.22;
const CHANFRO = PASSO * 0.045;

/** Paleta do sistema de encaixe, nas cores que o catálogo agrícola usa. */
export const COR = {
  vermelho: 0xb40a0a,
  vermelhoEscuro: 0x720e0f,
  amarelo: 0xf5cd2f,
  amareloOuro: 0xe8a30c,
  verde: 0x237841,
  verdeClaro: 0x4b9f4a,
  verdeEscuro: 0x184632,
  azul: 0x0055bf,
  azulClaro: 0x6bb1cf,
  laranja: 0xfe8a18,
  branco: 0xf4f4f4,
  cinza: 0x9ba19d,
  cinzaEscuro: 0x6c6e68,
  preto: 0x1b2a34,
  marrom: 0x583927,
  bege: 0xd9bb7c,
  areia: 0xa0a5a9,
  transparente: 0xc0e4ff,
  cromado: 0xd0d6d9,
} as const;

export type NomeCor = keyof typeof COR;

/* ------------------------------------------------------------------ */
/* Materiais                                                           */
/* ------------------------------------------------------------------ */

const cache = new Map<string, THREE.MeshStandardMaterial>();

export interface OpcoesMaterial {
  /** 0..1. Abaixo de 1 a peça vira plástico translúcido (vidro, lanterna). */
  opacidade?: number;
  /** Peça que emite luz própria (farol aceso, painel). */
  emissivo?: number;
  /** Acabamento metálico (escapamento, aro cromado). */
  metalico?: boolean;
}

/**
 * Material de plástico injetado.
 *
 * A rugosidade baixa é o detalhe que mais importa: é ela que faz a peça
 * refletir o céu e parecer plástico brilhante em vez de massinha. Como o céu
 * vira mapa de ambiente, esse reflexo é do céu daquela hora do dia.
 */
export function material(cor: number, opcoes: OpcoesMaterial = {}): THREE.MeshStandardMaterial {
  const chave = `${cor}|${opcoes.opacidade ?? 1}|${opcoes.emissivo ?? 0}|${opcoes.metalico ?? false}`;
  const existente = cache.get(chave);
  if (existente) return existente;

  const mat = new THREE.MeshStandardMaterial({
    color: cor,
    roughness: opcoes.metalico ? 0.24 : 0.33,
    metalness: opcoes.metalico ? 0.85 : 0.02,
    envMapIntensity: opcoes.metalico ? 1.6 : 0.9,
  });
  if (opcoes.opacidade !== undefined && opcoes.opacidade < 1) {
    mat.transparent = true;
    mat.opacity = opcoes.opacidade;
    mat.roughness = 0.08;
  }
  if (opcoes.emissivo) {
    mat.emissive = new THREE.Color(cor);
    mat.emissiveIntensity = opcoes.emissivo;
  }
  cache.set(chave, mat);
  return mat;
}

/** Descarta os materiais em cache — chamado ao desmontar a tela. */
export function limparMateriais(): void {
  for (const m of cache.values()) m.dispose();
  cache.clear();
}

/* ------------------------------------------------------------------ */
/* Peças                                                               */
/* ------------------------------------------------------------------ */

/**
 * Deixa a geometria no formato que a fusão aceita misturar.
 *
 * O `mergeGeometries` do three exige que TODAS as geometrias tenham o mesmo
 * conjunto de atributos e o mesmo modo de indexação. Ele não avisa em tempo de
 * compilação: quando diverge, simplesmente devolve `null`.
 *
 * E divergem: a `RoundedBoxGeometry` desfaz o índice na hora de arredondar as
 * quinas (`this.index = null`), enquanto a `CylinderGeometry` dos pinos vem
 * indexada. Sem normalizar, cada peça saía com geometria nula e a cena inteira
 * morria no primeiro quadro com "Cannot read properties of null (reading
 * 'morphAttributes')".
 *
 * A normalização é para o formato mais simples possível: sem índice e só com
 * posição e normal. Coordenada de textura não serve para nada aqui — as peças
 * são plástico de cor chapada.
 */
function paraFusao(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const plana = g.index ? g.toNonIndexed() : g;
  if (plana !== g) g.dispose();
  plana.deleteAttribute("uv");
  plana.deleteAttribute("uv1");
  return plana;
}

/**
 * Funde uma lista de geometrias, com rede de proteção.
 *
 * Se a fusão falhar mesmo assim, é melhor desenhar só a primeira parte do que
 * devolver `null` e derrubar o renderizador inteiro.
 */
function fundir(partes: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (partes.length === 1) return partes[0]!;
  const junta = mergeGeometries(partes, false);
  if (!junta) {
    console.error("Peça: geometrias incompatíveis na fusão; desenhando só o corpo.");
    return partes[0]!;
  }
  partes.forEach((g) => g.dispose());
  return junta;
}

export interface OpcoesPeca extends OpcoesMaterial {
  /** Largura em pinos (eixo X). */
  larguraPinos: number;
  /** Profundidade em pinos (eixo Z). */
  profundidadePinos: number;
  /** Altura em placas: 3 = um bloco inteiro, 1 = uma placa, 0.5 = azulejo. */
  alturaPlacas?: number;
  cor: number;
  /** Sem pinos no topo (peça lisa, tipo azulejo). */
  semPinos?: boolean;
  /** Chanfro maior deixa a peça com cara de moldada em borracha. */
  arredondamento?: number;
}

/**
 * Uma peça retangular com os pinos já fundidos.
 *
 * Fundir os pinos na mesma geometria é o que mantém o custo baixo: um trator
 * inteiro tem umas 300 saliências, e cada uma como objeto separado seria uma
 * chamada de desenho a mais por quadro.
 */
export function peca(opcoes: OpcoesPeca): THREE.Mesh {
  const largura = opcoes.larguraPinos * PASSO;
  const profundidade = opcoes.profundidadePinos * PASSO;
  const altura = (opcoes.alturaPlacas ?? 3) * ALTURA_PLACA;
  const raio = Math.min(
    opcoes.arredondamento ?? CHANFRO,
    Math.min(largura, profundidade, altura) * 0.24,
  );

  const partes: THREE.BufferGeometry[] = [
    paraFusao(new RoundedBoxGeometry(largura, altura, profundidade, 2, raio)),
  ];

  if (!opcoes.semPinos) {
    // As medidas podem ser fracionárias (uma máquina real não cai na grade),
    // então os pinos são contados por baixo e CENTRADOS na face: nunca sobra
    // meio pino pendurado na quina.
    const nx = Math.max(0, Math.floor(opcoes.larguraPinos + 1e-6));
    const nz = Math.max(0, Math.floor(opcoes.profundidadePinos + 1e-6));
    const pino = new THREE.CylinderGeometry(RAIO_PINO, RAIO_PINO * 0.98, ALTURA_PINO, 12);
    for (let ix = 0; ix < nx; ix++) {
      for (let iz = 0; iz < nz; iz++) {
        const g = paraFusao(pino.clone());
        g.translate(
          (ix - (nx - 1) / 2) * PASSO,
          altura / 2 + ALTURA_PINO / 2 - 0.001,
          (iz - (nz - 1) / 2) * PASSO,
        );
        partes.push(g);
      }
    }
    pino.dispose();
  }

  const geometria = fundir(partes);

  const malha = new THREE.Mesh(geometria, material(opcoes.cor, opcoes));
  malha.castShadow = true;
  malha.receiveShadow = true;
  return malha;
}

/** Atalho: peça lisa, sem pinos — painéis, vidros, chapas. */
export function chapa(
  larguraPinos: number,
  profundidadePinos: number,
  alturaPlacas: number,
  cor: number,
  opcoes: OpcoesMaterial = {},
): THREE.Mesh {
  return peca({
    larguraPinos,
    profundidadePinos,
    alturaPlacas,
    cor,
    semPinos: true,
    ...opcoes,
  });
}

/**
 * Peça medida em METROS em vez de pinos.
 *
 * Uma máquina agrícola de verdade não cai na grade de encaixe — o entre-eixos
 * é 2,35 m, não 14 pinos e meio. Authorar em metros e deixar os pinos caírem
 * onde couberem mantém as proporções reais e o visual de brinquedo.
 */
export function blocoM(
  largura: number,
  altura: number,
  profundidade: number,
  cor: number,
  opcoes: OpcoesMaterial & { semPinos?: boolean; arredondamento?: number } = {},
): THREE.Mesh {
  return peca({
    larguraPinos: largura / PASSO,
    profundidadePinos: profundidade / PASSO,
    alturaPlacas: altura / ALTURA_PLACA,
    cor,
    ...opcoes,
  });
}

/** Peça lisa medida em metros. */
export function chapaM(
  largura: number,
  altura: number,
  profundidade: number,
  cor: number,
  opcoes: OpcoesMaterial = {},
): THREE.Mesh {
  return blocoM(largura, altura, profundidade, cor, { ...opcoes, semPinos: true });
}

/** Telha inclinada — capô, teto de cabine, rampa de silo. */
export function telha(
  larguraPinos: number,
  profundidadePinos: number,
  alturaPlacas: number,
  cor: number,
  opcoes: OpcoesMaterial = {},
): THREE.Mesh {
  const l = larguraPinos * PASSO;
  const p = profundidadePinos * PASSO;
  const a = alturaPlacas * ALTURA_PLACA;

  // Prisma triangular: sobe de trás para a frente, na direção +Z.
  const forma = new THREE.Shape();
  forma.moveTo(-p / 2, -a / 2);
  forma.lineTo(p / 2, -a / 2);
  forma.lineTo(p / 2, a / 2);
  forma.closePath();
  const geometria = new THREE.ExtrudeGeometry(forma, {
    depth: l,
    bevelEnabled: true,
    bevelSize: CHANFRO,
    bevelThickness: CHANFRO,
    bevelSegments: 1,
  });
  geometria.rotateY(-Math.PI / 2);
  geometria.translate(l / 2, 0, 0);

  const malha = new THREE.Mesh(geometria, material(cor, opcoes));
  malha.castShadow = true;
  malha.receiveShadow = true;
  return malha;
}

/** Cilindro — tanque, silo, cano de escapamento, eixo. */
export function cilindro(
  raio: number,
  altura: number,
  cor: number,
  opcoes: OpcoesMaterial & { segmentos?: number } = {},
): THREE.Mesh {
  const g = new THREE.CylinderGeometry(raio, raio, altura, opcoes.segmentos ?? 20);
  const malha = new THREE.Mesh(g, material(cor, opcoes));
  malha.castShadow = true;
  malha.receiveShadow = true;
  return malha;
}

/* ------------------------------------------------------------------ */
/* Rodas                                                               */
/* ------------------------------------------------------------------ */

/**
 * Roda completa: pneu com garras, aro e cubo.
 *
 * O eixo de giro é o X, que é o eixo que o veículo de raycast usa. As garras
 * do pneu não são detalhe gratuito: são elas que deixam a patinagem VISÍVEL —
 * a roda gira e o desenho da banda passa correndo enquanto a máquina não sai
 * do lugar.
 */
export function roda(
  raio: number,
  largura: number,
  corAro: number = COR.amarelo,
  garras = 16,
): THREE.Group {
  const grupo = new THREE.Group();

  const pneu = new THREE.Mesh(
    new THREE.CylinderGeometry(raio, raio, largura, 28),
    material(COR.preto, {}),
  );
  pneu.rotation.z = Math.PI / 2;
  pneu.castShadow = true;
  pneu.receiveShadow = true;
  grupo.add(pneu);

  // Garras em espinha de peixe, fundidas numa geometria só.
  const partes: THREE.BufferGeometry[] = [];
  for (let i = 0; i < garras; i++) {
    const a = (i / garras) * Math.PI * 2;
    for (const lado of [-1, 1]) {
      const g = new THREE.BoxGeometry(largura * 0.44, raio * 0.13, raio * 0.34);
      const m = new THREE.Matrix4()
        .makeRotationX(a)
        .multiply(new THREE.Matrix4().makeTranslation(lado * largura * 0.25, raio * 0.97, 0))
        .multiply(new THREE.Matrix4().makeRotationX(lado * 0.5));
      g.applyMatrix4(m);
      partes.push(paraFusao(g));
    }
  }
  const garrasMalha = new THREE.Mesh(fundir(partes), material(COR.preto, {}));
  garrasMalha.castShadow = true;
  grupo.add(garrasMalha);

  const aro = new THREE.Mesh(
    new THREE.CylinderGeometry(raio * 0.6, raio * 0.6, largura * 1.04, 22),
    material(corAro, {}),
  );
  aro.rotation.z = Math.PI / 2;
  aro.castShadow = true;
  grupo.add(aro);

  // Furos do aro: seis círculos escuros que dão profundidade sem custo real.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const furo = new THREE.Mesh(
      new THREE.CylinderGeometry(raio * 0.12, raio * 0.12, largura * 1.1, 10),
      material(COR.cinzaEscuro, {}),
    );
    furo.rotation.z = Math.PI / 2;
    furo.position.set(0, Math.cos(a) * raio * 0.36, Math.sin(a) * raio * 0.36);
    grupo.add(furo);
  }

  const cubo = new THREE.Mesh(
    new THREE.CylinderGeometry(raio * 0.17, raio * 0.17, largura * 1.2, 12),
    material(COR.cinza, { metalico: true }),
  );
  cubo.rotation.z = Math.PI / 2;
  grupo.add(cubo);

  return grupo;
}

/* ------------------------------------------------------------------ */
/* Operador                                                            */
/* ------------------------------------------------------------------ */

/**
 * O boneco no banco.
 *
 * Não é enfeite: uma figura humana na cabine é a referência de escala que faz
 * o observador entender de imediato o tamanho da máquina — e, quando ela
 * inclina 30°, quem está ali dentro.
 */
export function operador(corCamisa = COR.azul, corCalca = COR.verdeEscuro): THREE.Group {
  const g = new THREE.Group();
  const e = PASSO * 1.15; // altura de referência do boneco

  const pernas = chapa(2, 1.4, 3.2, corCalca);
  pernas.position.y = e * 0.55;
  g.add(pernas);

  const torso = chapa(2, 1.3, 3.4, corCamisa);
  torso.position.y = e * 1.55;
  g.add(torso);

  for (const lado of [-1, 1]) {
    const braco = chapa(0.6, 0.8, 2.6, corCamisa);
    braco.position.set(lado * PASSO * 1.15, e * 1.55, PASSO * 0.15);
    braco.rotation.x = -0.7;
    g.add(braco);
    const mao = cilindro(PASSO * 0.19, PASSO * 0.3, COR.amarelo);
    mao.rotation.x = Math.PI / 2;
    mao.position.set(lado * PASSO * 1.05, e * 1.45, PASSO * 0.8);
    g.add(mao);
  }

  const cabeca = cilindro(PASSO * 0.38, PASSO * 0.62, COR.amarelo, { segmentos: 16 });
  cabeca.position.y = e * 2.3;
  g.add(cabeca);

  const chapeu = cilindro(PASSO * 0.42, PASSO * 0.22, COR.vermelho, { segmentos: 16 });
  chapeu.position.y = e * 2.62;
  g.add(chapeu);
  const aba = cilindro(PASSO * 0.44, PASSO * 0.06, COR.vermelho, { segmentos: 16 });
  aba.position.set(0, e * 2.5, PASSO * 0.28);
  aba.scale.z = 1.5;
  g.add(aba);

  g.traverse((o) => {
    o.castShadow = true;
  });
  return g;
}
