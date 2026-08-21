/**
 * Terreno do campo 3D — heightfield real, gerado uma vez e amostrado depois.
 *
 * POR QUE HEIGHTFIELD E NÃO FUNÇÃO ANALÍTICA
 * A versão anterior calculava ruído a cada consulta de altura. A física agora
 * faz 4 raycasts de suspensão por passo, a 120 Hz — 480 avaliações de FBM por
 * segundo só para as rodas, mais o terreno visual. Gerar o campo uma vez num
 * Float32Array e amostrar com interpolação bilinear é o que todo motor de jogo
 * faz, e é a diferença entre 15 e 120 quadros por segundo.
 *
 * Uma única fonte de verdade: a MESMA malha que se vê é a que as rodas tocam e
 * a que o MPU6050 mede. Se fossem duas, o trator poderia parecer plano na tela
 * enquanto o sensor acusa 20° — e a demonstração perderia o sentido.
 *
 * Coordenadas: metros, origem no centro do campo, Y para cima (convenção do
 * three.js). O campo tem LADO × LADO metros.
 */

export const LADO = 800;
export const METADE = LADO / 2;

/** Resolução do heightfield: ~3 m entre amostras, interpolado bilinearmente. */
export const RES = 256;
export const PASSO_M = LADO / (RES - 1);

export type Zona = "talhao" | "declive" | "varzea" | "pedregulho" | "agua" | "sede" | "estrada";

/* ------------------------------------------------------------------ */
/* Ruído                                                               */
/* ------------------------------------------------------------------ */

/** Hash determinístico — mesmo campo em toda máquina, toda sessão. */
function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Quintic: derivada contínua, sem as facetas que o smoothstep cúbico deixa. */
function suavizar(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function ruido(x: number, z: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = suavizar(x - xi);
  const zf = suavizar(z - zi);
  const a = hash2(xi, zi);
  const b = hash2(xi + 1, zi);
  const c = hash2(xi, zi + 1);
  const d = hash2(xi + 1, zi + 1);
  return (a * (1 - xf) + b * xf) * (1 - zf) + (c * (1 - xf) + d * xf) * zf;
}

/** Ruído fractal (soma de oitavas) — relevo em várias escalas ao mesmo tempo. */
function fbm(x: number, z: number, oitavas = 5): number {
  let soma = 0;
  let amp = 1;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < oitavas; i++) {
    soma += ruido(x * freq, z * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03; // levemente fora de 2, para as oitavas não alinharem o padrão
  }
  return soma / norm;
}

/** Ruído em crista — espinhaços em vez de colinas arredondadas. */
function ruidoCrista(x: number, z: number, oitavas = 4): number {
  let soma = 0;
  let amp = 1;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < oitavas; i++) {
    const n = 1 - Math.abs(ruido(x * freq, z * freq) * 2 - 1);
    soma += n * n * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return soma / norm;
}

/* ------------------------------------------------------------------ */
/* Geografia do campo                                                  */
/* ------------------------------------------------------------------ */

/** Lago: risco de atolamento e perda total se o trator entrar. */
export const LAGO = { x: -210, z: 180, raio: 78 };
/** Córrego que corta o campo — a margem é a zona de risco. */
export const CORREGO = { x1: 300, z1: -340, x2: 40, z2: 320, largura: 18 };
/** Encosta: onde o risco de tombamento acontece de verdade. */
export const ENCOSTA = { x: 235, z: 170, raio: 205, altura: 46 };
/** Trecho pedregoso: vibração anômala no chassi. */
export const PEDREGULHO = { x: -235, z: -215, raio: 105 };
/** Várzea encharcada em volta da água: solo sem capacidade de suporte. */
export const VARZEA_EXTRA_M = 55;
/** Sede da fazenda: piso firme e plano, ponto de partida seguro. */
export const SEDE = { x: 0, z: -300, raio: 48 };
/** Estrada de terra que liga a sede ao campo — piso firme, sem encharcamento. */
export const ESTRADA = { x1: 0, z1: -300, x2: 120, z2: 250, largura: 11 };

function dist(ax: number, az: number, bx: number, bz: number) {
  return Math.hypot(ax - bx, az - bz);
}

/** Distância de um ponto ao eixo de um segmento (córrego, estrada). */
function distSegmento(
  x: number,
  z: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
): number {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const comp2 = dx * dx + dz * dz;
  const t = comp2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / comp2));
  return Math.hypot(x - (x1 + t * dx), z - (z1 + t * dz));
}

export function distanciaCorrego(x: number, z: number) {
  return distSegmento(x, z, CORREGO.x1, CORREGO.z1, CORREGO.x2, CORREGO.z2);
}

export function distanciaEstrada(x: number, z: number) {
  return distSegmento(x, z, ESTRADA.x1, ESTRADA.z1, ESTRADA.x2, ESTRADA.z2);
}

/** Distância até a lâmina de água mais próxima. Zero = dentro da água. */
export function distanciaAguaM(x: number, z: number): number {
  const dLago = dist(x, z, LAGO.x, LAGO.z) - LAGO.raio;
  const dCorrego = distanciaCorrego(x, z) - CORREGO.largura / 2;
  return Math.max(0, Math.min(dLago, dCorrego));
}

/** Nível da lâmina de água (m). Abaixo disto, a máquina está submergindo. */
export const NIVEL_AGUA = -4.2;

function fatorEncosta(x: number, z: number): number {
  const d = dist(x, z, ENCOSTA.x, ENCOSTA.z);
  if (d >= ENCOSTA.raio) return 0;
  return suavizar(1 - d / ENCOSTA.raio);
}

/* ------------------------------------------------------------------ */
/* Heightfield                                                         */
/* ------------------------------------------------------------------ */

/**
 * Altura bruta em metros. Só roda durante a geração do campo — o resto do
 * sistema consulta `alturaEm`, que interpola a grade já pronta.
 */
function alturaBruta(x: number, z: number): number {
  let y = 0;

  // Encosta principal, com cristas para não virar uma cúpula lisa.
  const fe = fatorEncosta(x, z);
  if (fe > 0) {
    y += fe * ENCOSTA.altura * (0.72 + ruidoCrista(x / 130, z / 130) * 0.5);
  }

  // Relevo de fundo em três escalas: ondulação larga, média e textura de arado.
  y += (fbm(x / 260, z / 260, 4) - 0.5) * 13;
  y += (fbm(x / 85, z / 85, 3) - 0.5) * 3.6;
  y += (ruido(x / 22, z / 22) - 0.5) * 0.9;

  // Pedregulho: alta frequência, baixa amplitude. É vibração, não inclinação.
  const dPedra = dist(x, z, PEDREGULHO.x, PEDREGULHO.z);
  if (dPedra < PEDREGULHO.raio) {
    const i = suavizar(1 - dPedra / PEDREGULHO.raio);
    y += (ruido(x * 0.9, z * 0.9) - 0.5) * 2.9 * i;
    y += (ruido(x * 2.7, z * 2.7) - 0.5) * 1.1 * i;
  }

  // A água fica numa depressão e a margem desce até ela.
  const dAgua = distanciaAguaM(x, z);
  if (dAgua < 46) {
    const t = 1 - dAgua / 46;
    y -= t * t * 11.5;
  }
  // Dentro da água o leito continua descendo — atolar tem fundo.
  if (dAgua <= 0.01) y = Math.min(y, NIVEL_AGUA - 1.6);

  // Estrada: aterrada e aplainada, um pouco acima do talhão.
  const dEstrada = distanciaEstrada(x, z);
  if (dEstrada < ESTRADA.largura) {
    const t = suavizar(1 - dEstrada / ESTRADA.largura);
    y = y * (1 - t * 0.82) + 1.1 * t;
  }

  // Sede aplainada — ponto de partida previsível.
  const dSede = dist(x, z, SEDE.x, SEDE.z);
  if (dSede < SEDE.raio) {
    const t = suavizar(1 - dSede / SEDE.raio);
    y = y * (1 - t);
  }

  return y;
}

/** Grade de alturas, gerada uma vez no primeiro acesso. */
let grade: Float32Array | null = null;

function garantirGrade(): Float32Array {
  if (grade) return grade;
  const g = new Float32Array(RES * RES);
  for (let iz = 0; iz < RES; iz++) {
    const z = -METADE + iz * PASSO_M;
    for (let ix = 0; ix < RES; ix++) {
      const x = -METADE + ix * PASSO_M;
      g[iz * RES + ix] = alturaBruta(x, z);
    }
  }
  grade = g;
  return g;
}

/**
 * Altura do terreno em metros, por interpolação bilinear da grade.
 * É a função que a física e o render compartilham.
 */
export function alturaEm(x: number, z: number): number {
  const g = garantirGrade();
  const fx = (x + METADE) / PASSO_M;
  const fz = (z + METADE) / PASSO_M;
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  // Fora do campo: devolve a borda, para a física não cair num buraco de NaN.
  if (ix < 0 || iz < 0 || ix >= RES - 1 || iz >= RES - 1) {
    const cx = Math.max(0, Math.min(RES - 1, ix));
    const cz = Math.max(0, Math.min(RES - 1, iz));
    return g[cz * RES + cx]!;
  }
  const tx = fx - ix;
  const tz = fz - iz;
  const h00 = g[iz * RES + ix]!;
  const h10 = g[iz * RES + ix + 1]!;
  const h01 = g[(iz + 1) * RES + ix]!;
  const h11 = g[(iz + 1) * RES + ix + 1]!;
  return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
}

/**
 * Normal do terreno (vetor unitário para cima da superfície).
 * A suspensão precisa dela para saber em que direção a roda é empurrada.
 */
export function normalEm(x: number, z: number): [number, number, number] {
  const p = PASSO_M;
  const hL = alturaEm(x - p, z);
  const hR = alturaEm(x + p, z);
  const hD = alturaEm(x, z - p);
  const hU = alturaEm(x, z + p);
  const nx = hL - hR;
  const nz = hD - hU;
  const ny = 2 * p;
  const inv = 1 / Math.hypot(nx, ny, nz);
  return [nx * inv, ny * inv, nz * inv];
}

/** Inclinação do terreno em graus. */
export function inclinacaoGrausEm(x: number, z: number): number {
  const [, ny] = normalEm(x, z);
  return (Math.acos(Math.max(-1, Math.min(1, ny))) * 180) / Math.PI;
}

/* ------------------------------------------------------------------ */
/* Materiais do solo                                                   */
/* ------------------------------------------------------------------ */

/** Aspereza local (0..1) — o que sacode o chassi sem inclinar a máquina. */
export function rugosidadeEm(x: number, z: number): number {
  if (distanciaEstrada(x, z) < ESTRADA.largura * 0.8) return 0.05; // estrada é lisa
  const dPedra = dist(x, z, PEDREGULHO.x, PEDREGULHO.z);
  const base = 0.1 + ruido(x / 9, z / 9) * 0.14;
  if (dPedra >= PEDREGULHO.raio) return Math.min(1, base);
  return Math.min(1, base + suavizar(1 - dPedra / PEDREGULHO.raio) * 0.85);
}

/** Solo encharcado (0..1): reduz tração, aumenta esforço do motor e risco de atolar. */
export function encharcamentoEm(x: number, z: number): number {
  if (distanciaEstrada(x, z) < ESTRADA.largura * 0.8) return 0; // estrada drena
  const dAgua = distanciaAguaM(x, z);
  if (dAgua > VARZEA_EXTRA_M) return 0;
  return suavizar(1 - dAgua / VARZEA_EXTRA_M);
}

/**
 * Coeficiente de atrito disponível no ponto.
 *
 * É o número que decide se o trator sobe a encosta ou patina até atolar. Terra
 * firme segura bem; lama de várzea quase não segura; pedra segura muito e por
 * isso transmite todo o solavanco ao chassi.
 */
export function atritoEm(x: number, z: number): number {
  if (distanciaEstrada(x, z) < ESTRADA.largura * 0.8) return 1.05;
  const molhado = encharcamentoEm(x, z);
  const dPedra = dist(x, z, PEDREGULHO.x, PEDREGULHO.z);
  const pedra = dPedra < PEDREGULHO.raio ? suavizar(1 - dPedra / PEDREGULHO.raio) : 0;
  const base = 0.92 + pedra * 0.22;
  // Lama: cai rápido. Com 100% de encharcamento sobra ~18% do atrito.
  return Math.max(0.16, base * (1 - molhado * 0.82));
}

/**
 * Resistência ao rolamento: quanto o solo consome de tração mesmo sem a roda
 * derrapar. Lama e areia solta cobram torque só para atravessar.
 */
export function rolamentoEm(x: number, z: number): number {
  if (distanciaEstrada(x, z) < ESTRADA.largura * 0.8) return 0.018;
  const molhado = encharcamentoEm(x, z);
  return 0.055 + molhado * 0.22;
}

export function zonaEm(x: number, z: number): Zona {
  if (alturaEm(x, z) <= NIVEL_AGUA && distanciaAguaM(x, z) <= 0.5) return "agua";
  if (dist(x, z, SEDE.x, SEDE.z) < SEDE.raio) return "sede";
  if (distanciaEstrada(x, z) < ESTRADA.largura * 0.8) return "estrada";
  if (encharcamentoEm(x, z) > 0.45) return "varzea";
  if (dist(x, z, PEDREGULHO.x, PEDREGULHO.z) < PEDREGULHO.raio) return "pedregulho";
  if (fatorEncosta(x, z) > 0.25) return "declive";
  return "talhao";
}

export const ROTULO_ZONA: Record<Zona, string> = {
  talhao: "Talhão",
  declive: "Encosta",
  varzea: "Várzea encharcada",
  pedregulho: "Trecho pedregoso",
  agua: "Dentro da água",
  sede: "Sede da fazenda",
  estrada: "Estrada de serviço",
};

/** Mantém o trator dentro do campo. */
export function limitarAoCampo(v: number): number {
  return Math.max(-METADE + 12, Math.min(METADE - 12, v));
}

/** Ponto de partida: sede da fazenda, piso firme e plano. */
export const PARTIDA = { x: SEDE.x - 8, z: SEDE.z + 22 };
