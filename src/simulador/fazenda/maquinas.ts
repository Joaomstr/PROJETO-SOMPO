/**
 * Catálogo de máquinas agrícolas, montadas peça por peça.
 *
 * COMO ISTO CONVERSA COM O SKETCHBOOK
 * O `Vehicle` do Sketchbook lê a máquina de um arquivo `.glb` exportado do
 * Blender: ele percorre a cena e procura objetos marcados em `userData` —
 * `wheel`, `seat`, `collision`, `camera`, `steering_wheel`. Nada nele exige que
 * a cena tenha vindo de um arquivo.
 *
 * Então as máquinas daqui são montadas em código e entregues no MESMO formato
 * (`{ scene }`), com as mesmas marcações. O motor não sabe a diferença — e o
 * repositório não carrega um único megabyte de modelo binário, a troca de
 * máquina é instantânea e o desenho é versionado como código, não como blob.
 *
 * CONVENÇÃO DE COORDENADAS
 * As máquinas são desenhadas com Y = 0 no chão e +Z para a frente (a mesma
 * frente que o veículo de raycast usa, `indexForwardAxis: 2`). No fim da
 * montagem tudo desce `alturaCgM`, porque a física põe o centro de massa na
 * ORIGEM do corpo: é essa altura que decide em que inclinação a máquina tomba.
 *
 * As especificações não são inventadas. Massa, entre-eixos, potência e raio de
 * roda vêm das faixas reais de cada classe, porque são elas que decidem em que
 * inclinação a máquina tomba e com quanta lama ela atola.
 */

import * as THREE from "three";
import { COR, blocoM, chapaM, cilindro, material, operador, roda, telha } from "./lego";

/* ------------------------------------------------------------------ */
/* Especificação                                                       */
/* ------------------------------------------------------------------ */

export interface EspecificacaoMaquina {
  id: string;
  nome: string;
  categoria: string;
  resumo: string;
  massaKg: number;
  potenciaCv: number;
  motor: {
    rpmMinimo: number;
    rpmTorqueMax: number;
    rpmPotenciaMax: number;
    rpmCorte: number;
    torqueMaxNm: number;
  };
  /** Relações totais motor→roda. Índice 0 é a ré, 1 é o neutro. */
  marchas: number[];
  /** Esterçamento máximo das rodas direcionais (rad). */
  estercoMaxRad: number;
  /** Altura do centro de gravidade acima do chão (m). */
  alturaCgM: number;
  suspensao: {
    rigidez: number;
    cursoRepouso: number;
    cursoMax: number;
    amortCompressao: number;
    amortRelaxamento: number;
    /** Atrito de referência do pneu em piso firme. */
    atritoBase: number;
    /** 0 = nunca tomba, 1 = tomba com facilidade. Trator alto fica perto de 1. */
    influenciaRolagem: number;
  };
  /** Nome do implemento acoplado. */
  implemento: string;
  /** Carga extra no motor (0..1) com o implemento engatado. */
  cargaImplemento: number;
}

/** Peça que gira sozinha: molinete, tomada de força, giroflex. */
export interface PecaGiratoria {
  objeto: THREE.Object3D;
  eixo: "x" | "y" | "z";
  rpm: number;
  comImplemento: boolean;
}

/**
 * O que uma máquina montada entrega.
 * `scene` tem o formato que o `Vehicle` do Sketchbook espera receber.
 */
export interface ModeloMaquina {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  especificacao: EspecificacaoMaquina;
  giratorias: PecaGiratoria[];
  farois: THREE.Mesh[];
}

/* ------------------------------------------------------------------ */
/* Marcadores lidos pelo Sketchbook                                    */
/* ------------------------------------------------------------------ */

/** Marca uma roda. O Sketchbook lê `steering` e `drive` do `userData`. */
function marcarRoda(objeto: THREE.Object3D, direcional: boolean, motriz: boolean): THREE.Object3D {
  objeto.userData = {
    data: "wheel",
    steering: direcional ? "true" : "false",
    drive: motriz ? "awd" : "none",
  };
  return objeto;
}

/**
 * Caixa de colisão.
 *
 * O Sketchbook usa `child.scale` como METADE das dimensões — é como o Blender
 * exporta um "empty" de caixa. Mantido igual para não divergir do original.
 */
function caixaColisao(
  largura: number,
  altura: number,
  profundidade: number,
  x: number,
  y: number,
  z: number,
): THREE.Object3D {
  const marcador = new THREE.Object3D();
  marcador.scale.set(largura / 2, altura / 2, profundidade / 2);
  marcador.position.set(x, y, z);
  marcador.userData = { data: "collision", shape: "box" };
  return marcador;
}

/** Banco do operador, com o ponto por onde o personagem entra. */
function banco(
  x: number,
  y: number,
  z: number,
  nomeEntrada: string,
): { assento: THREE.Object3D; entrada: THREE.Object3D } {
  const assento = new THREE.Object3D();
  assento.position.set(x, y, z);
  assento.userData = {
    data: "seat",
    seat_type: "driver",
    entry_points: nomeEntrada,
  };

  const entrada = new THREE.Object3D();
  entrada.name = nomeEntrada;
  // Ao lado da máquina, na altura do estribo: é de onde o operador sobe.
  entrada.position.set(x - 1.5, y - 0.6, z);

  return { assento, entrada };
}

/** Ponto de vista da câmera em primeira pessoa (tecla V no Sketchbook). */
function pontoCamera(x: number, y: number, z: number): THREE.Object3D {
  const o = new THREE.Object3D();
  o.position.set(x, y, z);
  o.userData = { data: "camera" };
  return o;
}

function pos(o: THREE.Object3D, x: number, y: number, z: number): THREE.Object3D {
  o.position.set(x, y, z);
  return o;
}

/* ------------------------------------------------------------------ */
/* Peças comuns                                                        */
/* ------------------------------------------------------------------ */

function farol(raio = 0.1): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(raio, raio * 0.85, 0.07, 14),
    material(0xfff1c9, { emissivo: 0 }),
  );
  m.rotation.x = Math.PI / 2;
  return m;
}

/** Giroflex do teto — o pisca laranja que toda máquina de campo tem. */
function giroflex(): { objeto: THREE.Group; giratoria: PecaGiratoria } {
  const g = new THREE.Group();
  g.add(cilindro(0.075, 0.05, COR.cinzaEscuro, { segmentos: 12 }));
  const domo = cilindro(0.07, 0.12, COR.laranja, { segmentos: 12, opacidade: 0.75 });
  domo.position.y = 0.085;
  g.add(domo);
  const refletor = chapaM(0.11, 0.08, 0.03, COR.branco, { emissivo: 1.4 });
  refletor.position.y = 0.085;
  g.add(refletor);
  return { objeto: g, giratoria: { objeto: g, eixo: "y", rpm: 120, comImplemento: false } };
}

/**
 * Cabine envidraçada.
 *
 * O vidro translúcido é o detalhe que separa "caixa colorida" de "máquina":
 * é por ele que se enxerga o operador sentado lá dentro.
 */
function cabine(
  largura: number,
  altura: number,
  profundidade: number,
  corEstrutura: number,
): THREE.Group {
  const g = new THREE.Group();
  const esp = 0.07;

  const piso = chapaM(largura, 0.06, profundidade, COR.cinzaEscuro);
  piso.position.y = 0.03;
  g.add(piso);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const coluna = chapaM(esp, altura, esp, corEstrutura);
      coluna.position.set((sx * (largura - esp)) / 2, altura / 2, (sz * (profundidade - esp)) / 2);
      g.add(coluna);
    }
  }

  const vidro = (l: number, a: number, p: number, x: number, y: number, z: number) => {
    const v = chapaM(l, a, p, COR.transparente, { opacidade: 0.32 });
    v.position.set(x, y, z);
    v.castShadow = false;
    g.add(v);
  };
  vidro(largura - esp, altura - 0.22, 0.03, 0, altura / 2 + 0.06, profundidade / 2 - 0.02);
  vidro(largura - esp, altura - 0.32, 0.03, 0, altura / 2 + 0.02, -profundidade / 2 + 0.02);
  vidro(0.03, altura - 0.3, profundidade - esp, -largura / 2 + 0.02, altura / 2, 0);
  vidro(0.03, altura - 0.3, profundidade - esp, largura / 2 - 0.02, altura / 2, 0);

  const teto = blocoM(largura + 0.1, 0.09, profundidade + 0.14, corEstrutura);
  teto.position.set(0, altura + 0.045, 0.03);
  g.add(teto);

  return g;
}

/** Banco, volante, painel e o boneco do operador. */
function interiorCabine(alturaPiso: number): { grupo: THREE.Group; volante: THREE.Object3D } {
  const g = new THREE.Group();

  const assento = chapaM(0.42, 0.1, 0.42, COR.preto);
  assento.position.set(0, alturaPiso + 0.4, -0.22);
  g.add(assento);
  const encosto = chapaM(0.42, 0.5, 0.09, COR.preto);
  encosto.position.set(0, alturaPiso + 0.68, -0.42);
  encosto.rotation.x = -0.14;
  g.add(encosto);

  const coluna = cilindro(0.028, 0.36, COR.cinzaEscuro, { segmentos: 10 });
  coluna.position.set(0, alturaPiso + 0.6, 0.33);
  coluna.rotation.x = 0.42;
  g.add(coluna);

  const volante = new THREE.Group();
  volante.add(new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 8, 22), material(COR.preto, {})));
  volante.add(chapaM(0.3, 0.02, 0.03, COR.cinzaEscuro));
  volante.position.set(0, alturaPiso + 0.78, 0.41);
  volante.rotation.x = Math.PI / 2 - 0.42;
  volante.userData = { data: "steering_wheel" };
  g.add(volante);

  const painel = chapaM(0.34, 0.16, 0.05, COR.preto, { emissivo: 0.2 });
  painel.position.set(0, alturaPiso + 0.72, 0.5);
  painel.rotation.x = 0.35;
  g.add(painel);

  const boneco = operador();
  boneco.position.set(0, alturaPiso + 0.32, -0.2);
  g.add(boneco);

  return { grupo: g, volante };
}

/**
 * Fecha a montagem.
 *
 * Desce tudo `alturaCgM` para que a origem do modelo — que é onde a física
 * coloca o centro de massa — fique na altura real do centro de gravidade.
 */
function finalizar(
  scene: THREE.Group,
  especificacao: EspecificacaoMaquina,
  giratorias: PecaGiratoria[],
  farois: THREE.Mesh[],
): ModeloMaquina {
  for (const filho of scene.children) {
    filho.position.y -= especificacao.alturaCgM;
  }
  scene.updateMatrixWorld(true);
  return { scene, animations: [], especificacao, giratorias, farois };
}

/* ------------------------------------------------------------------ */
/* Trator                                                              */
/* ------------------------------------------------------------------ */

export function montarTrator(): ModeloMaquina {
  const scene = new THREE.Group();
  const giratorias: PecaGiratoria[] = [];
  const farois: THREE.Mesh[] = [];
  const corpo = new THREE.Group();

  const VERDE = COR.verde;
  const AMARELO = COR.amarelo;

  // Chassi e transmissão: a espinha da máquina, do diferencial ao eixo dianteiro.
  corpo.add(pos(blocoM(1.0, 0.5, 3.5, VERDE), 0, 0.85, 0.1));
  corpo.add(pos(chapaM(1.24, 0.42, 1.5, COR.cinzaEscuro), 0, 0.78, -1.05));

  // Capô com a queda característica para a frente.
  corpo.add(pos(blocoM(0.98, 0.42, 1.55, VERDE), 0, 1.32, 1.18));
  const quedaCapo = telha(6, 3.4, 4.7, VERDE);
  quedaCapo.position.set(0, 1.36, 2.06);
  corpo.add(quedaCapo);
  corpo.add(pos(chapaM(0.9, 0.34, 0.08, COR.cinzaEscuro), 0, 1.2, 2.33));
  corpo.add(pos(chapaM(1.02, 0.1, 1.5, AMARELO), 0, 1.54, 1.18));

  // Contrapeso dianteiro — a peça que impede o trator de empinar sob carga.
  corpo.add(pos(blocoM(0.86, 0.3, 0.26, COR.cinzaEscuro), 0, 0.82, 2.36));

  const cab = cabine(1.44, 1.42, 1.72, VERDE);
  cab.position.set(0, 1.16, -0.58);
  corpo.add(cab);
  const interior = interiorCabine(1.16);
  interior.grupo.position.z = -0.58;
  corpo.add(interior.grupo);

  // Para-lamas traseiros: dão o volume que faz o trator parecer trator.
  for (const lado of [-1, 1]) {
    corpo.add(pos(blocoM(0.6, 0.14, 1.5, VERDE), lado * 0.86, 1.6, -1.05));
    corpo.add(pos(chapaM(0.1, 0.7, 1.5, VERDE), lado * 1.11, 1.28, -1.05));
    corpo.add(pos(chapaM(0.36, 0.06, 0.3, COR.cinzaEscuro), lado * 0.82, 0.62, -0.05));
  }

  const escape = cilindro(0.058, 1.25, COR.cinzaEscuro, { metalico: true, segmentos: 14 });
  escape.position.set(0.4, 2.07, 0.72);
  corpo.add(escape);
  const chapeuEscape = cilindro(0.078, 0.09, COR.cinzaEscuro, { metalico: true, segmentos: 14 });
  chapeuEscape.position.set(0.4, 2.72, 0.72);
  corpo.add(chapeuEscape);
  const filtroAr = cilindro(0.09, 0.55, COR.cinza, { metalico: true, segmentos: 14 });
  filtroAr.position.set(-0.4, 1.8, 0.9);
  corpo.add(filtroAr);

  // Engate de três pontos e tomada de força.
  corpo.add(pos(chapaM(0.9, 0.12, 0.5, COR.cinzaEscuro), 0, 0.62, -2.0));
  for (const lado of [-1, 1]) {
    const braco = chapaM(0.09, 0.09, 0.8, COR.laranja);
    braco.position.set(lado * 0.36, 0.5, -2.2);
    braco.rotation.x = 0.22;
    corpo.add(braco);
  }
  const tomadaForca = cilindro(0.07, 0.16, COR.cinza, { metalico: true, segmentos: 12 });
  tomadaForca.rotation.x = Math.PI / 2;
  tomadaForca.position.set(0, 0.66, -2.16);
  corpo.add(tomadaForca);
  giratorias.push({ objeto: tomadaForca, eixo: "y", rpm: 540, comImplemento: true });

  for (const [x, y, z] of [
    [-0.34, 1.24, 2.36],
    [0.34, 1.24, 2.36],
    [-0.56, 2.6, 0.24],
    [0.56, 2.6, 0.24],
  ] as const) {
    const f = farol(z > 1 ? 0.1 : 0.085);
    f.position.set(x, y, z);
    corpo.add(f);
    farois.push(f);
  }
  const pisca = giroflex();
  pisca.objeto.position.set(0.55, 2.66, -0.4);
  corpo.add(pisca.objeto);
  giratorias.push(pisca.giratoria);

  scene.add(corpo);

  // Rodas: traseiras grandes e motrizes, dianteiras menores e direcionais.
  for (const lado of [-1, 1]) {
    const r = roda(0.78, 0.52, AMARELO, 18);
    r.position.set(lado * 0.86, 0.78, -1.05);
    scene.add(marcarRoda(r, false, true));
  }
  for (const lado of [-1, 1]) {
    const r = roda(0.52, 0.34, AMARELO, 14);
    r.position.set(lado * 0.78, 0.52, 1.32);
    // Tração nas quatro rodas: é o que decide se ele sai da várzea.
    scene.add(marcarRoda(r, true, true));
  }

  scene.add(caixaColisao(1.3, 0.8, 3.6, 0, 0.9, 0.2));
  scene.add(caixaColisao(1.5, 1.5, 1.8, 0, 1.85, -0.58));
  const assento = banco(0, 1.5, -0.8, "entrada_trator");
  scene.add(assento.assento, assento.entrada);
  scene.add(pontoCamera(0, 1.98, -0.34));

  const especificacao: EspecificacaoMaquina = {
    id: "trator",
    nome: "Trator 75 cv",
    categoria: "Trator agrícola 4×4",
    resumo:
      "Máquina de uso geral da frota. Centro de gravidade alto e bitola estreita: é a que tomba primeiro em encosta.",
    massaKg: 3400,
    potenciaCv: 75,
    motor: {
      rpmMinimo: 850,
      rpmTorqueMax: 1500,
      rpmPotenciaMax: 2200,
      rpmCorte: 2600,
      torqueMaxNm: 310,
    },
    // Relações totais motor→roda. A última define a velocidade de transporte:
    // 22 dá 33 km/h a 2200 rpm com roda de 0,87 m, que é a faixa de um trator
    // utilitário de 75 cv. Antes era 16 — 45 km/h, velocidade de picape.
    marchas: [-90, 0, 180, 110, 68, 42, 26, 22],
    estercoMaxRad: 0.62,
    alturaCgM: 1.02,
    suspensao: {
      rigidez: 34,
      cursoRepouso: 0.26,
      cursoMax: 0.18,
      amortCompressao: 4.2,
      amortRelaxamento: 2.6,
      atritoBase: 2.6,
      // Alto de propósito: sem isso o trator nunca tomba e o produto perde o
      // fenômeno que ele existe para prever.
      influenciaRolagem: 0.85,
    },
    implemento: "Tomada de força (540 rpm)",
    cargaImplemento: 0.34,
  };

  return finalizar(scene, especificacao, giratorias, farois);
}

/* ------------------------------------------------------------------ */
/* Colheitadeira                                                       */
/* ------------------------------------------------------------------ */

export function montarColheitadeira(): ModeloMaquina {
  const scene = new THREE.Group();
  const giratorias: PecaGiratoria[] = [];
  const farois: THREE.Mesh[] = [];
  const corpo = new THREE.Group();

  const VERMELHO = COR.vermelho;
  const CINZA = COR.cinzaEscuro;

  corpo.add(pos(blocoM(2.5, 1.3, 5.2, VERMELHO), 0, 1.75, -0.6));
  corpo.add(pos(chapaM(2.62, 0.5, 5.3, CINZA), 0, 1.05, -0.6));

  // Tanque graneleiro com as abas dobráveis levantadas.
  corpo.add(pos(blocoM(2.3, 0.9, 2.6, VERMELHO), 0, 2.9, -0.9));
  for (const lado of [-1, 1]) {
    const aba = chapaM(0.12, 0.7, 2.5, COR.amarelo);
    aba.position.set(lado * 1.2, 3.6, -0.9);
    aba.rotation.z = lado * 0.42;
    corpo.add(aba);
  }

  // Tubo de descarga apontando para a esquerda.
  const tubo = cilindro(0.19, 3.4, COR.amarelo, { segmentos: 16 });
  tubo.rotation.z = Math.PI / 2;
  tubo.rotation.y = 0.32;
  tubo.position.set(-1.85, 3.15, -0.4);
  corpo.add(tubo);
  corpo.add(pos(cilindro(0.24, 0.42, CINZA, { segmentos: 14 }), -3.35, 2.9, -0.95));

  const cab = cabine(1.6, 1.5, 1.7, COR.branco);
  cab.position.set(0.42, 2.4, 1.55);
  corpo.add(cab);
  const interior = interiorCabine(2.4);
  interior.grupo.position.set(0.42, 0, 1.55);
  corpo.add(interior.grupo);

  // Escada de acesso: a máquina é alta, e a escada mostra isso.
  for (let i = 0; i < 4; i++) {
    corpo.add(pos(chapaM(0.5, 0.05, 0.22, CINZA), 1.42, 0.7 + i * 0.42, 1.15 - i * 0.06));
  }

  // Plataforma de corte e molinete.
  const plataforma = new THREE.Group();
  plataforma.add(pos(blocoM(5.2, 0.55, 0.9, VERMELHO), 0, 1.0, 0));
  plataforma.add(pos(chapaM(5.2, 0.3, 0.5, COR.cinza), 0, 0.72, 0.5));
  for (let i = 0; i < 26; i++) {
    plataforma.add(
      pos(chapaM(0.08, 0.06, 0.24, COR.cromado, { metalico: true }), -2.5 + i * 0.2, 0.66, 0.72),
    );
  }
  for (const lado of [-1, 1]) {
    const divisor = telha(3.1, 6.9, 7.8, VERMELHO);
    divisor.position.set(lado * 2.6, 1.05, 0.55);
    plataforma.add(divisor);
  }

  const molinete = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const barra = chapaM(5.0, 0.09, 0.09, COR.amarelo);
    barra.position.set(0, Math.cos(a) * 0.52, Math.sin(a) * 0.52);
    molinete.add(barra);
    for (let d = 0; d < 12; d++) {
      const dedo = chapaM(0.04, 0.22, 0.04, COR.branco);
      dedo.position.set(-2.3 + d * 0.42, Math.cos(a) * 0.36, Math.sin(a) * 0.36);
      molinete.add(dedo);
    }
  }
  molinete.position.set(0, 1.55, 0.35);
  plataforma.add(molinete);
  giratorias.push({ objeto: molinete, eixo: "x", rpm: 32, comImplemento: true });

  plataforma.position.set(0, 0, 3.0);
  corpo.add(plataforma);

  for (const [x, y, z] of [
    [-1.0, 2.05, 2.4],
    [1.0, 2.05, 2.4],
    [-0.5, 3.75, 1.9],
    [1.3, 3.75, 1.9],
  ] as const) {
    const f = farol(0.11);
    f.position.set(x, y, z);
    corpo.add(f);
    farois.push(f);
  }
  const pisca = giroflex();
  pisca.objeto.position.set(-0.6, 3.85, 1.5);
  corpo.add(pisca.objeto);
  giratorias.push(pisca.giratoria);

  scene.add(corpo);

  for (const lado of [-1, 1]) {
    const r = roda(0.95, 0.72, COR.cinzaEscuro, 20);
    r.position.set(lado * 1.18, 0.95, 1.1);
    scene.add(marcarRoda(r, false, true));
  }
  for (const lado of [-1, 1]) {
    const r = roda(0.58, 0.42, COR.cinzaEscuro, 14);
    r.position.set(lado * 0.92, 0.58, -2.5);
    scene.add(marcarRoda(r, true, false));
  }

  scene.add(caixaColisao(2.6, 1.4, 5.3, 0, 1.75, -0.6));
  scene.add(caixaColisao(2.3, 1.0, 2.6, 0, 2.9, -0.9));
  scene.add(caixaColisao(5.2, 0.7, 1.0, 0, 1.0, 3.0));
  const assento = banco(0.42, 2.75, 1.35, "entrada_colheitadeira");
  scene.add(assento.assento, assento.entrada);
  scene.add(pontoCamera(0.42, 3.2, 2.2));

  const especificacao: EspecificacaoMaquina = {
    id: "colheitadeira",
    nome: "Colheitadeira 250 cv",
    categoria: "Colheitadeira automotriz",
    resumo:
      "Doze toneladas com o tanque cheio e a massa toda em cima. Não tomba fácil, mas quando afunda na várzea não sai sozinha.",
    massaKg: 12400,
    potenciaCv: 250,
    motor: {
      rpmMinimo: 800,
      rpmTorqueMax: 1450,
      rpmPotenciaMax: 2100,
      rpmCorte: 2400,
      torqueMaxNm: 1150,
    },
    // Colheitadeira anda pouco em estrada: 25 km/h no topo, com a penúltima
    // marcha em 19. Antes o topo era 33 km/h, rápido demais para 12,4 t.
    marchas: [-90, 0, 200, 110, 60, 44, 35],
    estercoMaxRad: 0.72,
    alturaCgM: 1.72,
    suspensao: {
      rigidez: 30,
      cursoRepouso: 0.2,
      cursoMax: 0.12,
      amortCompressao: 4.6,
      amortRelaxamento: 2.9,
      atritoBase: 2.9,
      influenciaRolagem: 0.72,
    },
    implemento: "Plataforma de corte (5,2 m)",
    cargaImplemento: 0.46,
  };

  return finalizar(scene, especificacao, giratorias, farois);
}

/* ------------------------------------------------------------------ */
/* Pulverizador autopropelido                                          */
/* ------------------------------------------------------------------ */

export function montarPulverizador(): ModeloMaquina {
  const scene = new THREE.Group();
  const giratorias: PecaGiratoria[] = [];
  const farois: THREE.Mesh[] = [];
  const corpo = new THREE.Group();

  const BRANCO = COR.branco;
  const AZUL = COR.azul;

  // Vão livre altíssimo: o pulverizador passa por cima da lavoura crescida.
  corpo.add(pos(blocoM(1.5, 0.55, 4.6, BRANCO), 0, 2.0, 0));
  for (const lado of [-1, 1]) {
    corpo.add(pos(chapaM(0.26, 1.3, 0.3, AZUL), lado * 1.15, 1.5, 1.5));
    corpo.add(pos(chapaM(0.26, 1.3, 0.3, AZUL), lado * 1.15, 1.5, -1.7));
    corpo.add(pos(chapaM(0.9, 0.24, 0.24, AZUL), lado * 0.7, 2.0, 1.5));
    corpo.add(pos(chapaM(0.9, 0.24, 0.24, AZUL), lado * 0.7, 2.0, -1.7));
  }

  const tanque = cilindro(0.72, 2.4, BRANCO, { segmentos: 22 });
  tanque.rotation.x = Math.PI / 2;
  tanque.position.set(0, 2.9, -0.9);
  corpo.add(tanque);
  const cinta = cilindro(0.75, 0.1, AZUL, { segmentos: 22 });
  cinta.rotation.x = Math.PI / 2;
  cinta.position.set(0, 2.9, -0.2);
  corpo.add(cinta);

  const cab = cabine(1.4, 1.4, 1.5, BRANCO);
  cab.position.set(0, 2.3, 1.5);
  corpo.add(cab);
  const interior = interiorCabine(2.3);
  interior.grupo.position.z = 1.5;
  corpo.add(interior.grupo);

  // Barras de pulverização abertas: 12 m de vão, com os bicos à mostra.
  for (const lado of [-1, 1]) {
    const barra = new THREE.Group();
    barra.add(pos(chapaM(5.6, 0.12, 0.12, COR.amarelo), lado * 3.8, 0, 0));
    barra.add(pos(chapaM(5.6, 0.06, 0.06, COR.amarelo), lado * 3.8, -0.22, 0));
    for (let i = 0; i < 12; i++) {
      const x = lado * (1.2 + i * 0.46);
      barra.add(pos(chapaM(0.05, 0.2, 0.05, COR.cinzaEscuro), x, -0.14, 0));
      barra.add(pos(cilindro(0.035, 0.09, AZUL, { segmentos: 8 }), x, -0.27, 0));
      if (i % 3 === 0) {
        const diagonal = chapaM(0.5, 0.04, 0.04, COR.amarelo);
        diagonal.position.set(x + lado * 0.23, -0.11, 0);
        diagonal.rotation.z = lado * 0.44;
        barra.add(diagonal);
      }
    }
    barra.position.set(0, 1.85, -2.3);
    corpo.add(barra);
  }
  corpo.add(pos(chapaM(0.5, 0.5, 0.3, COR.amarelo), 0, 1.85, -2.3));

  for (const [x, y, z] of [
    [-0.55, 2.15, 2.3],
    [0.55, 2.15, 2.3],
    [-0.5, 3.75, 1.85],
    [0.5, 3.75, 1.85],
  ] as const) {
    const f = farol(0.09);
    f.position.set(x, y, z);
    corpo.add(f);
    farois.push(f);
  }
  const pisca = giroflex();
  pisca.objeto.position.set(0, 3.82, 1.2);
  corpo.add(pisca.objeto);
  giratorias.push(pisca.giratoria);

  scene.add(corpo);

  for (const lado of [-1, 1]) {
    const frente = roda(0.92, 0.3, BRANCO, 22);
    frente.position.set(lado * 1.42, 0.92, 1.5);
    scene.add(marcarRoda(frente, true, true));
    const tras = roda(0.92, 0.3, BRANCO, 22);
    tras.position.set(lado * 1.42, 0.92, -1.7);
    scene.add(marcarRoda(tras, false, true));
  }

  scene.add(caixaColisao(1.7, 0.7, 4.7, 0, 2.05, 0));
  scene.add(caixaColisao(1.5, 1.5, 1.6, 0, 3.0, 1.5));
  scene.add(caixaColisao(1.5, 1.5, 2.5, 0, 2.9, -0.9));
  const assento = banco(0, 2.65, 1.3, "entrada_pulverizador");
  scene.add(assento.assento, assento.entrada);
  scene.add(pontoCamera(0, 3.05, 1.95));

  const especificacao: EspecificacaoMaquina = {
    id: "pulverizador",
    nome: "Pulverizador 160 cv",
    categoria: "Pulverizador autopropelido",
    resumo:
      "Vão livre de 1,8 m e barras de 12 m. O centro de gravidade mais alto da frota: é a máquina que tomba com menos inclinação.",
    massaKg: 8600,
    potenciaCv: 160,
    motor: {
      rpmMinimo: 820,
      rpmTorqueMax: 1500,
      rpmPotenciaMax: 2200,
      rpmCorte: 2500,
      torqueMaxNm: 720,
    },
    // Pulverizador autopropelido é a máquina rápida do pátio: 39 km/h de topo.
    // Antes eram 50 km/h, o que só existe em veículo de estrada.
    marchas: [-80, 0, 180, 105, 60, 34, 22],
    estercoMaxRad: 0.68,
    alturaCgM: 1.95,
    suspensao: {
      rigidez: 28,
      cursoRepouso: 0.3,
      cursoMax: 0.22,
      amortCompressao: 3.8,
      amortRelaxamento: 2.4,
      atritoBase: 2.2,
      influenciaRolagem: 0.94,
    },
    implemento: "Barras de pulverização (12 m)",
    cargaImplemento: 0.22,
  };

  return finalizar(scene, especificacao, giratorias, farois);
}

/* ------------------------------------------------------------------ */
/* Pá carregadeira                                                     */
/* ------------------------------------------------------------------ */

export function montarCarregadeira(): ModeloMaquina {
  const scene = new THREE.Group();
  const giratorias: PecaGiratoria[] = [];
  const farois: THREE.Mesh[] = [];
  const corpo = new THREE.Group();

  const AMARELO = COR.amareloOuro;

  corpo.add(pos(blocoM(1.7, 0.8, 2.2, AMARELO), 0, 1.0, -1.2));
  corpo.add(pos(blocoM(1.5, 0.7, 1.8, AMARELO), 0, 1.0, 0.9));
  corpo.add(pos(chapaM(1.8, 0.3, 0.6, COR.cinzaEscuro), 0, 1.0, -0.2));
  // Contrapeso traseiro: sem ele a carregadeira empina com a caçamba cheia.
  corpo.add(pos(blocoM(1.6, 0.6, 0.4, COR.cinzaEscuro), 0, 1.0, -2.35));

  const cab = cabine(1.32, 1.32, 1.4, AMARELO);
  cab.position.set(0, 1.4, -1.1);
  corpo.add(cab);
  const interior = interiorCabine(1.4);
  interior.grupo.position.z = -1.1;
  corpo.add(interior.grupo);

  const lanca = new THREE.Group();
  for (const lado of [-1, 1]) {
    const braco = chapaM(0.16, 0.3, 2.6, AMARELO);
    braco.position.set(lado * 0.62, 0.22, 1.1);
    braco.rotation.x = -0.2;
    lanca.add(braco);
    const hidraulico = cilindro(0.07, 1.2, COR.cromado, { metalico: true, segmentos: 12 });
    hidraulico.position.set(lado * 0.62, -0.24, 0.6);
    hidraulico.rotation.x = Math.PI / 2 - 0.5;
    lanca.add(hidraulico);
  }
  const cacamba = new THREE.Group();
  cacamba.add(pos(chapaM(1.9, 0.62, 0.1, COR.cinzaEscuro), 0, 0.3, -0.42));
  cacamba.add(pos(chapaM(1.9, 0.1, 0.9, COR.cinzaEscuro), 0, 0.02, 0));
  for (const lado of [-1, 1]) {
    cacamba.add(pos(chapaM(0.08, 0.62, 0.9, COR.cinzaEscuro), lado * 0.91, 0.3, 0));
  }
  for (let i = 0; i < 7; i++) {
    cacamba.add(
      pos(chapaM(0.11, 0.09, 0.24, COR.cromado, { metalico: true }), -0.72 + i * 0.24, 0.0, 0.53),
    );
  }
  cacamba.position.set(0, 0.02, 2.5);
  lanca.add(cacamba);
  lanca.position.set(0, 1.5, 0);
  corpo.add(lanca);

  for (const [x, y, z] of [
    [-0.6, 1.3, 1.78],
    [0.6, 1.3, 1.78],
    [-0.5, 2.78, -0.5],
    [0.5, 2.78, -0.5],
  ] as const) {
    const f = farol(0.09);
    f.position.set(x, y, z);
    corpo.add(f);
    farois.push(f);
  }
  const pisca = giroflex();
  pisca.objeto.position.set(0, 2.84, -1.1);
  corpo.add(pisca.objeto);
  giratorias.push(pisca.giratoria);

  scene.add(corpo);

  for (const lado of [-1, 1]) {
    const frente = roda(0.72, 0.5, AMARELO, 16);
    frente.position.set(lado * 0.9, 0.72, 1.0);
    scene.add(marcarRoda(frente, true, true));
    const tras = roda(0.72, 0.5, AMARELO, 16);
    tras.position.set(lado * 0.9, 0.72, -1.5);
    scene.add(marcarRoda(tras, false, true));
  }

  scene.add(caixaColisao(1.8, 0.9, 5.0, 0, 1.0, -0.3));
  scene.add(caixaColisao(1.4, 1.4, 1.5, 0, 2.05, -1.1));
  scene.add(caixaColisao(1.9, 0.7, 0.9, 0, 1.55, 2.5));
  const assento = banco(0, 1.75, -1.3, "entrada_carregadeira");
  scene.add(assento.assento, assento.entrada);
  scene.add(pontoCamera(0, 2.15, -0.7));

  const especificacao: EspecificacaoMaquina = {
    id: "carregadeira",
    nome: "Pá carregadeira 120 cv",
    categoria: "Carregadeira frontal 4×4",
    resumo:
      "Baixa, pesada e com tração nas quatro rodas. Atravessa o pedregulho e o barro — e é a que mais sacode o chassi.",
    massaKg: 7200,
    potenciaCv: 120,
    motor: {
      rpmMinimo: 800,
      rpmTorqueMax: 1400,
      rpmPotenciaMax: 2100,
      rpmCorte: 2450,
      torqueMaxNm: 560,
    },
    // Pá carregadeira: 37 km/h de deslocamento. Antes eram 45 km/h.
    marchas: [-70, 0, 160, 90, 45, 24, 18],
    estercoMaxRad: 0.75,
    alturaCgM: 1.1,
    suspensao: {
      rigidez: 36,
      cursoRepouso: 0.18,
      cursoMax: 0.1,
      amortCompressao: 5.2,
      amortRelaxamento: 3.2,
      atritoBase: 3.1,
      influenciaRolagem: 0.6,
    },
    implemento: "Caçamba de 1,9 m³",
    cargaImplemento: 0.3,
  };

  return finalizar(scene, especificacao, giratorias, farois);
}

/* ------------------------------------------------------------------ */
/* Catálogo                                                            */
/* ------------------------------------------------------------------ */

export const CATALOGO_MAQUINAS = [
  { id: "trator", nome: "Trator 75 cv", montar: montarTrator },
  { id: "colheitadeira", nome: "Colheitadeira 250 cv", montar: montarColheitadeira },
  { id: "pulverizador", nome: "Pulverizador 160 cv", montar: montarPulverizador },
  { id: "carregadeira", nome: "Pá carregadeira 120 cv", montar: montarCarregadeira },
] as const;

export type IdMaquina = (typeof CATALOGO_MAQUINAS)[number]["id"];

export function montarMaquina(id: string): ModeloMaquina {
  const item = CATALOGO_MAQUINAS.find((m) => m.id === id) ?? CATALOGO_MAQUINAS[0];
  return item.montar();
}
