/**
 * Da posição do pacote até a pose no campo — e a suavização entre pacotes.
 *
 * DUAS COISAS DIFERENTES, DELIBERADAMENTE SEPARADAS NESTE ARQUIVO:
 *
 * 1. `poseNoCampo` é DADO. Recebe a posição já convertida em metros e devolve
 *    onde a máquina encosta no terreno e como o chassi fica inclinado. A altura
 *    vem de `alturaEm` e a inclinação de `normalEm`, as mesmas funções que a
 *    física do simulador usa — não existe segunda fonte de altura no projeto.
 *
 * 2. `InterpoladorPose` é ENFEITE VISUAL. A telemetria chega a cada dezenas de
 *    segundos; sem suavização a máquina saltaria de um ponto a outro e a cena
 *    pareceria travada. O interpolador só decide COMO o objeto 3D caminha entre
 *    dois pontos conhecidos — ele nunca inventa um ponto novo, nunca extrapola
 *    à frente do último pacote e sempre converge para o valor medido. Se a
 *    pergunta for "onde a máquina está?", a resposta é o pacote (`MaquinaRemota`),
 *    não a posição corrente do objeto na tela.
 *
 * Extrapolação por velocidade e rumo (dead reckoning) ficou de fora de propósito:
 * ela desenharia a máquina num lugar onde nenhum dado disse que ela esteve.
 */
import { alturaEm, normalEm } from "@/dominio/campo3d/terreno";

/** Pose de uma máquina assentada no terreno. */
export interface PoseCampo {
  x: number;
  y: number;
  z: number;
  /** Guinada em radianos, em torno de Y. 0 = frente do modelo apontando para +z (norte). */
  rumoRad: number;
  /** Normal do terreno sob a máquina (unitária) — inclina o chassi conforme o relevo. */
  normal: [number, number, number];
}

/**
 * Assenta a máquina no terreno.
 *
 * `alturaCgM` entra porque a origem dos modelos do catálogo fica na altura do
 * centro de gravidade (`finalizar()` em `fazenda/maquinas.ts` desce as peças
 * por esse valor). Somá-la é o que faz os pneus tocarem o chão em vez de o
 * modelo afundar meio metro.
 */
export function poseNoCampo(x: number, z: number, rumoRad: number, alturaCgM: number): PoseCampo {
  return {
    x,
    y: alturaEm(x, z) + alturaCgM,
    z,
    rumoRad,
    normal: normalEm(x, z),
  };
}

/* ------------------------------------------------------------------ */
/* Suavização entre pacotes                                            */
/* ------------------------------------------------------------------ */

/**
 * Constante de tempo da suavização, em segundos. Com τ = 0,8 s a máquina cobre
 * ~95% da distância até o ponto medido em 2,4 s — rápido o bastante para o
 * pacote novo mandar na cena, lento o bastante para não piscar.
 */
export const TAU_S = 0.8;

/**
 * Acima disto a suavização é abandonada e a máquina é reposicionada de uma vez.
 *
 * Deslizar 500 m em dois segundos não seria "movimento suave": seria uma
 * animação inventada entre dois pontos que não têm nada a ver um com o outro
 * (troca de unidade, rastreador que passou horas offline, correção de fix).
 * Nesse caso o corte seco é mais honesto — e é visível.
 */
export const SALTO_M = 400;

export interface AlvoPose {
  x: number;
  z: number;
  rumoRad: number;
}

/** Menor diferença angular entre dois ângulos, em radianos (−π, π]. */
export function menorArco(de: number, para: number): number {
  const dois = Math.PI * 2;
  let d = (para - de) % dois;
  if (d > Math.PI) d -= dois;
  if (d < -Math.PI) d += dois;
  return d;
}

/**
 * Caminha da posição desenhada até a posição medida.
 *
 * Só guarda números: nada de three.js aqui, para que a cadeia inteira
 * (telemetria → metros → pose) possa ser conferida fora do navegador.
 */
export class InterpoladorPose {
  private x = 0;
  private z = 0;
  private rumo = 0;
  private alvo: AlvoPose = { x: 0, z: 0, rumoRad: 0 };
  private iniciado = false;
  /** true quando o último `definirAlvo` foi longe demais para suavizar. */
  saltou = false;

  constructor(private readonly tau: number = TAU_S) {}

  /** Posição desenhada agora — pode estar atrás do pacote, e é esse o ponto. */
  get atual(): AlvoPose {
    return { x: this.x, z: this.z, rumoRad: this.rumo };
  }

  /** Distância que ainda falta até o ponto medido, em metros. */
  get restanteM(): number {
    return Math.hypot(this.alvo.x - this.x, this.alvo.z - this.z);
  }

  /** Recebe o pacote novo. O primeiro chega sem animação: não há de onde vir. */
  definirAlvo(alvo: AlvoPose): void {
    this.alvo = alvo;
    const distante = Math.hypot(alvo.x - this.x, alvo.z - this.z) > SALTO_M;
    this.saltou = !this.iniciado || distante;
    if (this.saltou) {
      this.x = alvo.x;
      this.z = alvo.z;
      this.rumo = alvo.rumoRad;
      this.iniciado = true;
    }
  }

  /**
   * Avança a suavização `dt` segundos. Converge para o alvo e nunca o
   * ultrapassa: o fator é 1 − e^(−dt/τ), sempre em (0, 1).
   */
  avancar(dt: number): AlvoPose {
    if (!this.iniciado) return this.atual;
    const passo = Math.max(0, Math.min(0.25, dt));
    const f = 1 - Math.exp(-passo / this.tau);
    this.x += (this.alvo.x - this.x) * f;
    this.z += (this.alvo.z - this.z) * f;
    this.rumo += menorArco(this.rumo, this.alvo.rumoRad) * f;
    return this.atual;
  }
}
