/**
 * Terreno do campo 3D — a "planta" da fazenda simulada.
 *
 * Este módulo é puro e determinístico de propósito: a mesma função de altura
 * alimenta o que se vê (a malha do three.js) e o que se mede (a inclinação que
 * o MPU6050 reporta). Se fossem duas fontes diferentes, o trator poderia
 * aparentar estar plano na tela enquanto o sensor acusa 20° — e a demonstração
 * inteira perderia o sentido.
 *
 * Sistema de coordenadas: metros, origem no centro do campo, Y para cima
 * (convenção do three.js). O campo tem LADO × LADO metros.
 */

export const LADO = 400;
export const METADE = LADO / 2;

export type Zona = "talhao" | "declive" | "varzea" | "pedregulho" | "agua" | "sede";

/** Ruído de valor com hash — barato o bastante para rodar a cada quadro. */
function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function suavizar(t: number): number {
  return t * t * (3 - 2 * t);
}

function ruido(x: number, z: number): number {
  const xi = Math.floor(x),
    zi = Math.floor(z);
  const xf = suavizar(x - xi),
    zf = suavizar(z - zi);
  const a = hash2(xi, zi),
    b = hash2(xi + 1, zi);
  const c = hash2(xi, zi + 1),
    d = hash2(xi + 1, zi + 1);
  return (a * (1 - xf) + b * xf) * (1 - zf) + (c * (1 - xf) + d * xf) * zf;
}

/* ---------------- geografia do campo ---------------- */

/** Lago: risco de atolamento e perda total se o trator entrar. */
export const LAGO = { x: -110, z: 95, raio: 46 };
/** Córrego que corta o campo na diagonal — a margem é a zona de risco. */
export const CORREGO = { x1: 150, z1: -180, x2: 20, z2: 160, largura: 14 };
/** Encosta: onde o risco de tombamento acontece de verdade. */
export const ENCOSTA = { x: 120, z: 90, raio: 105, altura: 26 };
/** Trecho pedregoso: vibração anômala no chassi. */
export const PEDREGULHO = { x: -120, z: -110, raio: 58 };
/** Várzea encharcada em volta da água: solo sem capacidade de suporte. */
export const VARZEA_EXTRA_M = 30;
/** Sede da fazenda: piso firme e plano, ponto de partida seguro. */
export const SEDE = { x: 0, z: -150, raio: 26 };

function distancia(ax: number, az: number, bx: number, bz: number) {
  return Math.hypot(ax - bx, az - bz);
}

/** Distância de um ponto ao segmento do córrego (eixo central). */
function distanciaCorrego(x: number, z: number) {
  const dx = CORREGO.x2 - CORREGO.x1,
    dz = CORREGO.z2 - CORREGO.z1;
  const comp2 = dx * dx + dz * dz;
  const t = Math.max(0, Math.min(1, ((x - CORREGO.x1) * dx + (z - CORREGO.z1) * dz) / comp2));
  return Math.hypot(x - (CORREGO.x1 + t * dx), z - (CORREGO.z1 + t * dz));
}

/** Distância até a lâmina d'água mais próxima. Zero (ou negativo) = dentro da água. */
export function distanciaAguaM(x: number, z: number): number {
  const dLago = distancia(x, z, LAGO.x, LAGO.z) - LAGO.raio;
  const dCorrego = distanciaCorrego(x, z) - CORREGO.largura / 2;
  return Math.max(0, Math.min(dLago, dCorrego));
}

/** Quanto o ponto está dentro da encosta, de 0 (fora) a 1 (topo). */
function fatorEncosta(x: number, z: number): number {
  const d = distancia(x, z, ENCOSTA.x, ENCOSTA.z);
  if (d >= ENCOSTA.raio) return 0;
  return suavizar(1 - d / ENCOSTA.raio);
}

/**
 * Altura do terreno em metros.
 *
 * Composta por: encosta (o relevo que gera inclinação real), ondulação suave do
 * talhão, aspereza local do pedregulho e a depressão da água.
 */
export function alturaEm(x: number, z: number): number {
  let y = 0;

  y += fatorEncosta(x, z) * ENCOSTA.altura;

  // Ondulação larga do talhão — pouca inclinação, só para não ser um plano morto.
  y += (ruido(x / 90, z / 90) - 0.5) * 3.2;
  y += (ruido(x / 34, z / 34) - 0.5) * 1.1;

  // Pedregulho: alta frequência, baixa amplitude. É vibração, não inclinação.
  const dPedra = distancia(x, z, PEDREGULHO.x, PEDREGULHO.z);
  if (dPedra < PEDREGULHO.raio) {
    const intensidade = suavizar(1 - dPedra / PEDREGULHO.raio);
    y += (ruido(x * 1.7, z * 1.7) - 0.5) * 1.7 * intensidade;
  }

  // A água fica numa depressão, e a margem desce até ela.
  const dAgua = distanciaAguaM(x, z);
  if (dAgua < 22) y -= (1 - dAgua / 22) ** 1.6 * 4.5;

  // Sede aplainada.
  const dSede = distancia(x, z, SEDE.x, SEDE.z);
  if (dSede < SEDE.raio) y = y * (dSede / SEDE.raio) ** 2;

  return y;
}

/**
 * Inclinação do terreno em graus, por diferenças finitas.
 * O passo de 2 m corresponde grosso modo à distância entre eixos do trator —
 * amostrar mais fino captaria textura do solo, não a postura da máquina.
 */
export function inclinacaoGrausEm(x: number, z: number): number {
  const p = 2;
  const dydx = (alturaEm(x + p, z) - alturaEm(x - p, z)) / (2 * p);
  const dydz = (alturaEm(x, z + p) - alturaEm(x, z - p)) / (2 * p);
  return (Math.atan(Math.hypot(dydx, dydz)) * 180) / Math.PI;
}

/** Aspereza local (0..1) — o que sacode o chassi sem inclinar a máquina. */
export function rugosidadeEm(x: number, z: number): number {
  const dPedra = distancia(x, z, PEDREGULHO.x, PEDREGULHO.z);
  const base = 0.08 + ruido(x / 6, z / 6) * 0.12;
  if (dPedra >= PEDREGULHO.raio) return Math.min(1, base);
  return Math.min(1, base + suavizar(1 - dPedra / PEDREGULHO.raio) * 0.85);
}

/** Solo encharcado (0..1): reduz tração, aumenta esforço do motor e risco de atolar. */
export function encharcamentoEm(x: number, z: number): number {
  const dAgua = distanciaAguaM(x, z);
  if (dAgua > VARZEA_EXTRA_M) return 0;
  return suavizar(1 - dAgua / VARZEA_EXTRA_M);
}

export function zonaEm(x: number, z: number): Zona {
  if (distanciaAguaM(x, z) <= 0.5) return "agua";
  if (distancia(x, z, SEDE.x, SEDE.z) < SEDE.raio) return "sede";
  if (encharcamentoEm(x, z) > 0.45) return "varzea";
  if (distancia(x, z, PEDREGULHO.x, PEDREGULHO.z) < PEDREGULHO.raio) return "pedregulho";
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
};

/** Mantém o trator dentro do campo. */
export function limitarAoCampo(v: number): number {
  return Math.max(-METADE + 6, Math.min(METADE - 6, v));
}
