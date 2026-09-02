/**
 * A cena do gêmeo digital: o campo da fazenda com a frota inteira em cima.
 *
 * DIFERENÇA PARA O /campo-3d, EM UMA FRASE
 * Lá existe UMA máquina, dirigida por quem está na frente do teclado, e a
 * física decide onde ela vai — o simulador PRODUZ telemetria. Aqui existem N
 * máquinas, nenhuma dirigida, e quem decide onde cada uma está é o pacote que
 * chegou do Supabase — o gêmeo CONSOME telemetria. As duas telas convivem: a
 * primeira alimenta a segunda quando não há hardware em campo.
 *
 * POR QUE NÃO HÁ FÍSICA NENHUMA NESTA CENA
 * Nenhum corpo rígido é criado, nenhum `World` do Sketchbook é construído e
 * portanto `garantirFisica()` (o `RAPIER.init()` da frente 1) não é chamado:
 * o contrato exige a inicialização antes de construir um `World`, e aqui não
 * há World nenhum. Simular dinâmica para depois sobrescrever o resultado com a
 * posição do pacote seria gastar WASM para produzir um número que é descartado.
 * A montagem é assíncrona mesmo assim — a geração do campo cede um quadro para
 * a tela conseguir pintar o aviso de carregamento, e a assinatura já está
 * pronta caso algum dia esta cena passe a precisar de corpos.
 */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { alturaEm, LADO, SEDE } from "@/dominio/campo3d/terreno";
import { construirCampoVisual, type CampoVisual } from "./terreno-visual";
import { MaquinaVisual } from "./maquina-visual";
import type { MaquinaRemota } from "./frota";

/** Folga mínima, em metros, entre a câmera e o relevo abaixo dela. */
const FOLGA_CHAO_M = 2.5;

export interface OpcoesGemeo {
  container: HTMLElement;
  /** Hora do dia (0..24) — posiciona o sol. */
  hora?: number;
}

export interface CenaGemeo {
  /** Recebe a frota corrente. Máquinas somem, aparecem e se movem por aqui. */
  sincronizar(maquinas: MaquinaRemota[]): void;
  /** Trava a câmera numa máquina (ou solta, com `null`). */
  seguir(equipamentoId: string | null): void;
  definirHora(hora: number): void;
  /** Enquadra a frota inteira — ou o campo, se não houver máquina posicionada. */
  enquadrar(): void;
  /**
   * Regenera a malha do campo a partir da grade de altura corrente.
   *
   * Existe para a integração ligar em `aoTrocarGrade` (terreno.ts) quando a
   * frente do MDE trocar o relevo procedural pelo relevo real da fazenda. Esta
   * cena NÃO assina o evento sozinha: pelo contrato entre as frentes, quem
   * reconstrói é a integração.
   */
  reconstruirCampo(): void;
  destruir(): void;
}

/**
 * Um quadro de folga, para o aviso de carregamento aparecer antes do trabalho
 * pesado. O `setTimeout` não é redundância decorativa: em aba de fundo o
 * navegador congela `requestAnimationFrame`, e sem a corrida a montagem ficaria
 * pendurada para sempre em vez de terminar e esperar a aba voltar.
 */
function proximoQuadro(): Promise<void> {
  return new Promise((r) => {
    let feito = false;
    const uma = () => {
      if (feito) return;
      feito = true;
      r();
    };
    requestAnimationFrame(uma);
    setTimeout(uma, 50);
  });
}

export async function montarGemeo(opcoes: OpcoesGemeo): Promise<CenaGemeo> {
  const { container } = opcoes;

  /* ---------------- renderizador e sobreposição ---------------- */
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.domElement.style.display = "block";
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";
  container.appendChild(renderer.domElement);

  // Rótulos: HTML por cima do canvas, movidos por projeção a cada quadro. É mais
  // legível que texto em textura e não custa um redesenho do React por quadro.
  const camadaRotulos = document.createElement("div");
  camadaRotulos.style.cssText =
    "position:absolute;inset:0;pointer-events:none;overflow:hidden;font-size:11px;";
  container.appendChild(camadaRotulos);

  /* ---------------- cena, câmera, luz ---------------- */
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#8fb3cc");
  scene.fog = new THREE.Fog("#8fb3cc", LADO * 0.55, LADO * 1.5);

  const camera = new THREE.PerspectiveCamera(52, 16 / 9, 0.5, LADO * 4);
  camera.position.set(SEDE.x + 90, alturaEm(SEDE.x, SEDE.z) + 110, SEDE.z + 150);

  const controles = new OrbitControls(camera, renderer.domElement);
  controles.enableDamping = true;
  controles.dampingFactor = 0.08;
  controles.maxPolarAngle = Math.PI / 2 - 0.05;
  controles.minDistance = 12;
  controles.maxDistance = LADO * 1.2;
  controles.target.set(SEDE.x, alturaEm(SEDE.x, SEDE.z), SEDE.z);

  scene.add(new THREE.HemisphereLight("#bcd8f0", "#4a4a34", 1.15));
  const sol = new THREE.DirectionalLight("#fff2d8", 2.1);
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  // A sombra cobre uma caixa em volta do alvo da câmera, não o campo inteiro:
  // 800 m num mapa de 2048 daria uma sombra de pixel gordo e sem serventia.
  const c = sol.shadow.camera;
  c.left = -140;
  c.right = 140;
  c.top = 140;
  c.bottom = -140;
  c.near = 1;
  c.far = 900;
  scene.add(sol);
  scene.add(sol.target);

  let hora = opcoes.hora ?? 14;
  const direcaoSol = new THREE.Vector3();
  function posicionarSol() {
    const t = (hora - 6) / 12;
    const elevacao = Math.max(0.12, Math.sin(Math.PI * t)) * 1.2;
    const azimute = (95 + t * 170) * (Math.PI / 180);
    direcaoSol.set(Math.cos(azimute), elevacao, Math.sin(azimute)).normalize();
    sol.intensity = 0.7 + Math.max(0, Math.sin(Math.PI * t)) * 1.6;
  }
  posicionarSol();

  await proximoQuadro();

  /* ---------------- campo ---------------- */
  let campo: CampoVisual | null = construirCampoVisual();
  scene.add(campo.grupo);

  /* ---------------- máquinas ---------------- */
  const maquinas = new Map<string, MaquinaVisual>();
  const rotulos = new Map<string, HTMLDivElement>();
  let seguindo: string | null = null;

  function criarRotulo(): HTMLDivElement {
    const el = document.createElement("div");
    el.style.cssText =
      "position:absolute;transform:translate(-50%,-100%);white-space:nowrap;padding:2px 6px;" +
      "border-radius:6px;border:1px solid rgba(255,255,255,0.22);background:rgba(12,16,22,0.78);" +
      "color:#e8eef5;backdrop-filter:blur(2px);line-height:1.3;";
    camadaRotulos.appendChild(el);
    return el;
  }

  function textoRotulo(d: MaquinaRemota): string {
    const marca = !d.online
      ? { cor: "#9aa4b2", txt: "sem contato" }
      : d.simulado
        ? { cor: "#c39cf0", txt: "simulado" }
        : { cor: "#5ee39a", txt: "real" };
    const fora = d.foraDoCampo ? " · fora do campo" : "";
    return (
      `<span style="font-weight:600">${escapar(d.nome)}</span>` +
      `<span style="color:${marca.cor};margin-left:6px">● ${marca.txt}${fora}</span>`
    );
  }

  function sincronizar(lista: MaquinaRemota[]): void {
    const vistos = new Set<string>();
    for (const d of lista) {
      vistos.add(d.equipamentoId);
      const existente = maquinas.get(d.equipamentoId);
      if (existente && !existente.precisaRemontar(d)) {
        existente.atualizar(d);
      } else {
        if (existente) {
          existente.descartar();
          maquinas.delete(d.equipamentoId);
        }
        const nova = new MaquinaVisual(d);
        scene.add(nova.raiz);
        maquinas.set(d.equipamentoId, nova);
      }
      let rot = rotulos.get(d.equipamentoId);
      if (!rot) {
        rot = criarRotulo();
        rotulos.set(d.equipamentoId, rot);
      }
      rot.innerHTML = textoRotulo(d);
    }
    // Quem saiu da lista some da cena: equipamento sem posição não fica um
    // fantasma parado no último lugar conhecido.
    for (const [id, m] of maquinas) {
      if (vistos.has(id)) continue;
      m.descartar();
      maquinas.delete(id);
      rotulos.get(id)?.remove();
      rotulos.delete(id);
    }
  }

  function seguir(id: string | null): void {
    seguindo = id;
  }

  function enquadrar(): void {
    const alvos = [...maquinas.values()];
    if (!alvos.length) {
      controles.target.set(SEDE.x, alturaEm(SEDE.x, SEDE.z), SEDE.z);
      camera.position.set(SEDE.x + 90, alturaEm(SEDE.x, SEDE.z) + 110, SEDE.z + 150);
      return;
    }
    const caixa = new THREE.Box3();
    for (const m of alvos) caixa.expandByPoint(m.posicao);
    const centro = caixa.getCenter(new THREE.Vector3());
    const raio = Math.max(40, caixa.getSize(new THREE.Vector3()).length() * 0.6);
    seguindo = null;
    controles.target.copy(centro);
    camera.position.set(centro.x + raio * 0.7, centro.y + raio * 0.9, centro.z + raio * 1.1);
  }

  /* ---------------- laço ---------------- */
  const projetado = new THREE.Vector3();
  const alvoSeguir = new THREE.Vector3();
  let ultimo = performance.now();
  let largura = 1;
  let altura = 1;

  function redimensionar() {
    const l = container.clientWidth || 1;
    const a = container.clientHeight || 1;
    if (l === largura && a === altura) return;
    largura = l;
    altura = a;
    renderer.setSize(l, a, false);
    camera.aspect = l / a;
    camera.updateProjectionMatrix();
  }
  redimensionar();
  const observador = new ResizeObserver(() => redimensionar());
  observador.observe(container);

  renderer.setAnimationLoop(() => {
    const agora = performance.now();
    const dt = Math.min(0.25, (agora - ultimo) / 1000);
    ultimo = agora;

    for (const m of maquinas.values()) m.aplicarPose(dt);

    if (seguindo) {
      const alvo = maquinas.get(seguindo);
      if (alvo) {
        alvoSeguir.copy(alvo.posicao);
        controles.target.lerp(alvoSeguir, 1 - Math.exp(-dt / 0.35));
      } else {
        seguindo = null;
      }
    }
    controles.update();

    // A câmera não passa por baixo do chão.
    //
    // `maxPolarAngle` não resolve isto: ele mede o ângulo em relação ao ALVO,
    // e o alvo fica na altura de UM ponto do campo. Num terreno inclinado a
    // câmera desce abaixo da malha muito antes de encostar naquele limite —
    // era exatamente assim que a tela acabava mostrando o campo por baixo.
    // O piso de verdade é o relevo lido na coluna onde a câmera está.
    const piso = alturaEm(camera.position.x, camera.position.z) + FOLGA_CHAO_M;
    if (camera.position.y < piso) camera.position.y = piso;

    // O sol acompanha o alvo para a caixa de sombra ficar sempre onde se olha.
    sol.target.position.copy(controles.target);
    sol.position.copy(controles.target).addScaledVector(direcaoSol, 320);
    sol.target.updateMatrixWorld();

    // Rótulos: projeção do ponto acima da máquina para pixels do container.
    for (const [id, rot] of rotulos) {
      const m = maquinas.get(id);
      if (!m) {
        rot.style.display = "none";
        continue;
      }
      projetado.copy(m.posicao);
      projetado.y += 5.2;
      projetado.project(camera);
      const atras = projetado.z > 1;
      const fora =
        projetado.x < -1.1 || projetado.x > 1.1 || projetado.y < -1.1 || projetado.y > 1.1;
      if (atras || fora) {
        rot.style.display = "none";
        continue;
      }
      rot.style.display = "block";
      rot.style.left = `${((projetado.x + 1) / 2) * largura}px`;
      rot.style.top = `${((1 - projetado.y) / 2) * altura}px`;
    }

    renderer.render(scene, camera);
  });

  return {
    sincronizar,
    seguir,
    enquadrar,
    reconstruirCampo() {
      if (campo) {
        scene.remove(campo.grupo);
        campo.descartar();
      }
      campo = construirCampoVisual();
      scene.add(campo.grupo);
      // As máquinas encostam no terreno novo já no próximo quadro, porque a
      // altura é lida de `alturaEm` a cada pose — nenhuma delas guarda altura.
    },
    definirHora(h: number) {
      hora = Math.max(0, Math.min(24, h));
      posicionarSol();
    },
    destruir() {
      renderer.setAnimationLoop(null);
      observador.disconnect();
      controles.dispose();
      for (const m of maquinas.values()) m.descartar();
      maquinas.clear();
      for (const r of rotulos.values()) r.remove();
      rotulos.clear();
      camadaRotulos.remove();
      if (campo) {
        scene.remove(campo.grupo);
        campo.descartar();
        campo = null;
      }
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

function escapar(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === '"' ? "&quot;" : "&#39;",
  );
}
