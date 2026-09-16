/**
 * A câmera do gêmeo digital: órbita com D-pad suave, modo drone e a barreira
 * do chão.
 *
 * ÓRBITA (padrão) — o `OrbitControls` do three continua cuidando do mouse
 * (arrastar gira, roda aproxima, botão direito desloca). O que entra por cima:
 *   · D-pad/WASD deslocam o alvo pelo campo com aceleração e frenagem
 *     suavizadas, na velocidade proporcional à distância (longe = rápido);
 *   · PageUp/PageDown (ou Q/E) aproximam e afastam;
 *   · a BARREIRA: a cada quadro a câmera é mantida acima do relevo, com uma
 *     folga fixa. Aproximar demais ou girar num vale nunca mostra o campo por
 *     baixo — o `OrbitControls` lê a posição corrigida no quadro seguinte e o
 *     ângulo se acomoda sozinho, sem tranco.
 *
 * DRONE — câmera livre, como um drone com gimbal: WASD anda na direção do
 * olhar, Space/E sobe, Q desce, Shift é turbo; setas (ou arrastar o mouse)
 * giram o gimbal; a roda dá um impulso à frente. Tudo passa por filtros de
 * primeira ordem — velocidade e ângulos correm atrás do comando com uma
 * constante de tempo — e é isso que dá o movimento contínuo, sem o "pula
 * um passo" de tecla. A barreira vale aqui também.
 *
 * Nada aqui guarda relevo: o piso de cada ponto vem de `alturaEm`, então a
 * barreira acompanha o terreno real da fazenda e muda junto com a grade.
 */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { LADO } from "@/dominio/campo3d/terreno";
// A câmera vive no MUNDO, que é o campo espelhado em z (mundo.ts): toda altura
// de relevo consultada aqui passa pela conversão.
import { alturaNoMundo } from "./mundo";

export type ModoCamera = "orbita" | "drone";

/** Folga mínima entre a câmera e o relevo (m): a barreira invisível. */
const FOLGA_CHAO = 2.5;
/** Constantes de tempo (s) dos filtros: menor = mais nervoso. */
const TAU_VELOCIDADE = 0.32;
const TAU_GIMBAL = 0.14;
const TAU_DPAD = 0.24;
/** Giro do gimbal pelas setas (rad/s) e pelo mouse (rad/px). */
const GIRO_TECLA = 1.25;
const GIRO_MOUSE = 0.0032;
/** Velocidade do drone (m/s): cresce com a altura sobre o chão; turbo no Shift. */
const VEL_MINIMA = 9;
const VEL_MAXIMA = 140;
const TURBO = 2.6;
/** Inclinação máxima do gimbal (rad): quase reto para baixo, nunca de ponta-cabeça. */
const PITCH_MAXIMO = Math.PI / 2 - 0.06;

const TECLAS = new Set([
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
  "KeyQ",
  "KeyE",
  "Space",
  "ShiftLeft",
  "ShiftRight",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "PageUp",
  "PageDown",
]);

export interface CameraGemeo {
  /** O `OrbitControls` por baixo — para quem enquadra e segue máquinas. */
  controles: OrbitControls;
  modo(): ModoCamera;
  definirModo(m: ModoCamera): void;
  alternarModo(): ModoCamera;
  /** Onde a cena considera que se está olhando: alvo da órbita ou o chão à frente do drone. */
  pontoDeInteresse(saida: THREE.Vector3): THREE.Vector3;
  /** Um passo de simulação; substitui `controles.update()`. */
  atualizar(dt: number): void;
  aoMudarModo(fn: (m: ModoCamera) => void): () => void;
  destruir(): void;
}

/** Cota mínima da câmera neste ponto do campo. */
function pisoEm(x: number, z: number): number {
  return alturaNoMundo(x, z) + FOLGA_CHAO;
}

/** Filtro de primeira ordem: quanto do caminho até o alvo se anda neste quadro. */
function passo(dt: number, tau: number): number {
  return 1 - Math.exp(-dt / tau);
}

export function criarCameraGemeo(
  camera: THREE.PerspectiveCamera,
  superficie: HTMLElement,
  container: HTMLElement,
): CameraGemeo {
  const controles = new OrbitControls(camera, superficie);
  controles.enableDamping = true;
  controles.dampingFactor = 0.08;
  controles.maxPolarAngle = Math.PI / 2 - 0.05;
  controles.minDistance = 6;
  controles.maxDistance = LADO * 1.2;

  let modo: ModoCamera = "orbita";
  const ouvintes = new Set<(m: ModoCamera) => void>();
  const teclas = new Set<string>();
  /** As teclas só valem com o mouse sobre a cena ou a cena focada. */
  let sobre = false;
  container.tabIndex = container.tabIndex >= 0 ? container.tabIndex : 0;
  container.style.outline = "none";

  /* ---------- estado do drone ---------- */
  let yaw = 0;
  let pitch = 0;
  let yawAlvo = 0;
  let pitchAlvo = 0;
  const velocidade = new THREE.Vector3();
  const desejada = new THREE.Vector3();
  const frente = new THREE.Vector3();
  const lado = new THREE.Vector3();

  /* ---------- estado do D-pad na órbita ---------- */
  const velPan = new THREE.Vector3();
  const panDesejado = new THREE.Vector3();
  let zoomTeclado = 0;

  /* ---------- eventos ---------- */
  const campoDeTexto = (alvo: EventTarget | null) => {
    const el = alvo as HTMLElement | null;
    if (!el || !el.tagName) return false;
    const tag = el.tagName.toLowerCase();
    return tag === "input" || tag === "textarea" || tag === "select" || el.isContentEditable;
  };
  const ativa = () => sobre || document.activeElement === container;
  const aoTecla = (e: KeyboardEvent) => {
    if (campoDeTexto(e.target) || !ativa()) return;
    if (e.code === "KeyV" && e.type === "keydown" && !e.repeat) {
      alternarModo();
      e.preventDefault();
      return;
    }
    if (!TECLAS.has(e.code)) return;
    if (e.type === "keydown") teclas.add(e.code);
    else teclas.delete(e.code);
    e.preventDefault();
  };
  const aoEntrar = () => {
    sobre = true;
  };
  const aoSair = () => {
    sobre = false;
    teclas.clear();
  };
  const aoPerderFoco = () => teclas.clear();
  const aoPonteiroBaixo = () => container.focus({ preventScroll: true });
  window.addEventListener("keydown", aoTecla);
  window.addEventListener("keyup", aoTecla);
  window.addEventListener("blur", aoPerderFoco);
  container.addEventListener("pointerenter", aoEntrar);
  container.addEventListener("pointerleave", aoSair);
  container.addEventListener("pointerdown", aoPonteiroBaixo);

  // Mouse no modo drone: arrastar gira o gimbal; a roda dá um impulso à frente.
  let arrasto: { id: number; x: number; y: number } | null = null;
  const aoArrastoInicio = (e: PointerEvent) => {
    if (modo !== "drone" || e.button !== 0) return;
    arrasto = { id: e.pointerId, x: e.clientX, y: e.clientY };
    superficie.setPointerCapture(e.pointerId);
  };
  const aoArrastoMove = (e: PointerEvent) => {
    if (!arrasto || arrasto.id !== e.pointerId) return;
    yawAlvo -= (e.clientX - arrasto.x) * GIRO_MOUSE;
    pitchAlvo = THREE.MathUtils.clamp(
      pitchAlvo - (e.clientY - arrasto.y) * GIRO_MOUSE,
      -PITCH_MAXIMO,
      PITCH_MAXIMO,
    );
    arrasto.x = e.clientX;
    arrasto.y = e.clientY;
  };
  const aoArrastoFim = (e: PointerEvent) => {
    if (arrasto?.id === e.pointerId) {
      superficie.releasePointerCapture(e.pointerId);
      arrasto = null;
    }
  };
  const aoRoda = (e: WheelEvent) => {
    if (modo !== "drone") return;
    e.preventDefault();
    // Impulso ao longo do olhar: roda para frente aproxima do que se vê.
    direcaoDoOlhar(frente);
    velocidade.addScaledVector(frente, -Math.sign(e.deltaY) * velocidadeMaxima() * 0.6);
  };
  superficie.addEventListener("pointerdown", aoArrastoInicio);
  superficie.addEventListener("pointermove", aoArrastoMove);
  superficie.addEventListener("pointerup", aoArrastoFim);
  superficie.addEventListener("pointercancel", aoArrastoFim);
  superficie.addEventListener("wheel", aoRoda, { passive: false });

  /* ---------- geometria do olhar ---------- */
  function direcaoDoOlhar(saida: THREE.Vector3): THREE.Vector3 {
    return saida.set(
      -Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      -Math.cos(yaw) * Math.cos(pitch),
    );
  }
  function aplicarOrientacao(): void {
    camera.rotation.set(pitch, yaw, 0, "YXZ");
  }
  function alturaSobreOChao(): number {
    return Math.max(0, camera.position.y - alturaNoMundo(camera.position.x, camera.position.z));
  }
  function velocidadeMaxima(): number {
    return THREE.MathUtils.clamp(VEL_MINIMA + alturaSobreOChao() * 0.55, VEL_MINIMA, VEL_MAXIMA);
  }
  /** Ponto do chão onde o olhar do drone bate (marcha simples ao longo do raio). */
  function chaoAFrente(saida: THREE.Vector3): THREE.Vector3 {
    direcaoDoOlhar(frente);
    const p = saida.copy(camera.position);
    const passoM = 4;
    for (let i = 0; i < Math.ceil((LADO * 1.5) / passoM); i++) {
      p.addScaledVector(frente, passoM);
      if (p.y <= alturaNoMundo(p.x, p.z)) {
        p.y = alturaNoMundo(p.x, p.z);
        return p;
      }
    }
    // Olhando para o céu: um ponto à frente, na altura da câmera.
    return saida.copy(camera.position).addScaledVector(direcaoDoOlhar(frente), 80);
  }

  /* ---------- modos ---------- */
  function definirModo(m: ModoCamera): void {
    if (m === modo) return;
    if (m === "drone") {
      // Parte da orientação que a órbita deixou: sem salto na troca.
      camera.getWorldDirection(frente);
      pitch = Math.asin(THREE.MathUtils.clamp(frente.y, -1, 1));
      yaw = Math.atan2(-frente.x, -frente.z);
      yawAlvo = yaw;
      pitchAlvo = pitch;
      velocidade.set(0, 0, 0);
      controles.enabled = false;
      aplicarOrientacao();
    } else {
      // Volta a orbitar em torno do chão que o drone estava olhando.
      controles.target.copy(chaoAFrente(new THREE.Vector3()));
      controles.enabled = true;
      arrasto = null;
      velPan.set(0, 0, 0);
      controles.update();
    }
    modo = m;
    for (const fn of ouvintes) fn(modo);
  }
  function alternarModo(): ModoCamera {
    definirModo(modo === "orbita" ? "drone" : "orbita");
    return modo;
  }

  /* ---------- um quadro ---------- */
  const eixo = (neg: string, pos: string) => (teclas.has(pos) ? 1 : 0) - (teclas.has(neg) ? 1 : 0);

  function passoOrbita(dt: number): void {
    // D-pad/WASD: deslocam alvo e câmera juntos, no plano horizontal da câmera.
    const avanco = eixo("KeyS", "KeyW") + eixo("ArrowDown", "ArrowUp");
    const lateral = eixo("KeyA", "KeyD") + eixo("ArrowLeft", "ArrowRight");
    camera.getWorldDirection(frente);
    frente.y = 0;
    if (frente.lengthSq() < 1e-6) frente.set(0, 0, -1);
    frente.normalize();
    lado.set(-frente.z, 0, frente.x);
    const distancia = camera.position.distanceTo(controles.target);
    const vmax = Math.max(10, distancia * 0.9);
    panDesejado
      .set(0, 0, 0)
      .addScaledVector(frente, THREE.MathUtils.clamp(avanco, -1, 1) * vmax)
      .addScaledVector(lado, THREE.MathUtils.clamp(lateral, -1, 1) * vmax);
    velPan.lerp(panDesejado, passo(dt, TAU_DPAD));
    if (velPan.lengthSq() > 1e-4) {
      controles.target.addScaledVector(velPan, dt);
      camera.position.addScaledVector(velPan, dt);
      // O alvo acompanha o relevo por onde passa, sem afundar nele.
      const chao = alturaNoMundo(controles.target.x, controles.target.z) + 0.5;
      if (controles.target.y < chao) {
        camera.position.y += chao - controles.target.y;
        controles.target.y = chao;
      }
    }
    // Aproximar/afastar pelo teclado: fator exponencial, suavizado.
    const zoom = eixo("KeyQ", "KeyE") + eixo("PageDown", "PageUp");
    zoomTeclado += (zoom - zoomTeclado) * passo(dt, TAU_DPAD);
    if (Math.abs(zoomTeclado) > 1e-3) {
      const fator = Math.exp(-zoomTeclado * 1.4 * dt);
      const nova = THREE.MathUtils.clamp(
        distancia * fator,
        controles.minDistance,
        controles.maxDistance,
      );
      camera.position
        .sub(controles.target)
        .multiplyScalar(nova / distancia)
        .add(controles.target);
    }
    controles.update();
    // A barreira: nunca abaixo do relevo, venha o mouse, a roda ou o teclado.
    const piso = pisoEm(camera.position.x, camera.position.z);
    if (camera.position.y < piso) camera.position.y = piso;
  }

  function passoDrone(dt: number): void {
    // Gimbal: setas empurram o alvo do ângulo; o ângulo corre atrás dele.
    yawAlvo -= eixo("ArrowLeft", "ArrowRight") * GIRO_TECLA * dt;
    pitchAlvo = THREE.MathUtils.clamp(
      pitchAlvo + eixo("ArrowDown", "ArrowUp") * GIRO_TECLA * dt,
      -PITCH_MAXIMO,
      PITCH_MAXIMO,
    );
    const g = passo(dt, TAU_GIMBAL);
    yaw += (yawAlvo - yaw) * g;
    pitch += (pitchAlvo - pitch) * g;
    aplicarOrientacao();

    // Translação: WASD no plano do olhar (o drone anda para onde aponta,
    // inclusive para baixo), Space/E sobem, Q/PageDown descem, Shift é turbo.
    direcaoDoOlhar(frente);
    lado.set(-frente.z, 0, frente.x).normalize();
    const turbo = teclas.has("ShiftLeft") || teclas.has("ShiftRight") ? TURBO : 1;
    const vmax = velocidadeMaxima() * turbo;
    desejada
      .set(0, 0, 0)
      .addScaledVector(frente, eixo("KeyS", "KeyW"))
      .addScaledVector(lado, eixo("KeyA", "KeyD"));
    desejada.y +=
      (teclas.has("Space") || teclas.has("KeyE") || teclas.has("PageUp") ? 1 : 0) -
      (teclas.has("KeyQ") || teclas.has("PageDown") ? 1 : 0);
    if (desejada.lengthSq() > 1) desejada.normalize();
    desejada.multiplyScalar(vmax);
    velocidade.lerp(desejada, passo(dt, TAU_VELOCIDADE));
    camera.position.addScaledVector(velocidade, dt);

    // Barreira e cerca: acima do relevo, dentro de uma caixa generosa do campo.
    const piso = pisoEm(camera.position.x, camera.position.z);
    if (camera.position.y < piso) {
      camera.position.y = piso;
      if (velocidade.y < 0) velocidade.y = 0;
    }
    const limite = LADO * 0.8;
    camera.position.x = THREE.MathUtils.clamp(camera.position.x, -limite, limite);
    camera.position.z = THREE.MathUtils.clamp(camera.position.z, -limite, limite);
    camera.position.y = Math.min(camera.position.y, LADO * 1.5);
  }

  return {
    controles,
    modo: () => modo,
    definirModo,
    alternarModo,
    pontoDeInteresse(saida) {
      return modo === "orbita" ? saida.copy(controles.target) : chaoAFrente(saida);
    },
    atualizar(dt) {
      if (modo === "orbita") passoOrbita(dt);
      else passoDrone(dt);
    },
    aoMudarModo(fn) {
      ouvintes.add(fn);
      return () => ouvintes.delete(fn);
    },
    destruir() {
      window.removeEventListener("keydown", aoTecla);
      window.removeEventListener("keyup", aoTecla);
      window.removeEventListener("blur", aoPerderFoco);
      container.removeEventListener("pointerenter", aoEntrar);
      container.removeEventListener("pointerleave", aoSair);
      container.removeEventListener("pointerdown", aoPonteiroBaixo);
      superficie.removeEventListener("pointerdown", aoArrastoInicio);
      superficie.removeEventListener("pointermove", aoArrastoMove);
      superficie.removeEventListener("pointerup", aoArrastoFim);
      superficie.removeEventListener("pointercancel", aoArrastoFim);
      superficie.removeEventListener("wheel", aoRoda);
      ouvintes.clear();
      controles.dispose();
    },
  };
}
