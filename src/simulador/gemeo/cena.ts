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
import { alturaEm, LADO, SEDE } from "@/dominio/campo3d/terreno";
import { ESPELHO_Z, paraCampo, paraMundo } from "./mundo";
import { criarCameraGemeo, type ModoCamera } from "./camera-gemeo";
import { aoMudarClima, rotaSegura, type RotaSegura } from "@/dominio/campo3d/solo";
import { construirCampoVisual, type CampoVisual } from "./terreno-visual";
import { construirCidadeVisual, type CidadeVisual } from "../fazenda/cidade";
import { chaoPlanoDaMaquete } from "@/dominio/campo3d/urbano";
import { MaquinaVisual } from "./maquina-visual";
import type { MaquinaRemota } from "./frota";

export interface OpcoesGemeo {
  container: HTMLElement;
  /** Hora do dia (0..24) — posiciona o sol. */
  hora?: number;
  /**
   * Rota segura da máquina seguida até a sede, recalculada quando ela anda.
   * `null` quando nenhuma máquina está sendo seguida ou o mapa de solo não
   * existe ainda.
   */
  aoRota?: (rota: RotaSegura | null) => void;
  /** A câmera trocou de modo (tecla V ou botão) — para a tela refletir. */
  aoMudarModoCamera?: (modo: ModoCamera) => void;
  /**
   * O operador clicou numa máquina (no modelo, na baliza ou no rótulo). Sem
   * isto a cena não escuta clique nenhum — e o cursor não muda de forma.
   */
  aoClicarMaquina?: (equipamentoId: string) => void;
}

export interface CenaGemeo {
  /** Recebe a frota corrente. Máquinas somem, aparecem e se movem por aqui. */
  sincronizar(maquinas: MaquinaRemota[]): void;
  /** Trava a câmera numa máquina (ou solta, com `null`). */
  seguir(equipamentoId: string | null): void;
  /** Órbita (mouse + D-pad) ou drone (WASD + gimbal). */
  definirModoCamera(modo: ModoCamera): void;
  modoCamera(): ModoCamera;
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
  /**
   * Regenera o quarteirao urbano a partir do recorte corrente (`urbano.ts`).
   *
   * Separado de `reconstruirCampo` porque sao duas fontes independentes: rua
   * nova nao exige refazer relevo, e relevo novo nao pode apagar a rua. Como
   * o campo, esta cena NAO assina o evento sozinha — quem reconstroi e a
   * integracao, pelo mesmo contrato entre as frentes.
   */
  reconstruirQuarteirao(): void;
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
  /**
   * Céu de fazenda ou fundo de maquete. Na maquete (quarteirão vivo da Overpass,
   * chão plano) o fundo é um cinza-claro neutro e a névoa começa mais perto:
   * prédio distante desbota, prédio perto fica nítido, e é esse contraste que dá
   * profundidade num cenário sem cor. A cena pré-montada NÃO é maquete: tem
   * relevo medido e fica com o céu de sempre. Recalculado a cada troca.
   */
  const pintarFundo = () => {
    const maquete = chaoPlanoDaMaquete();
    const cor = maquete ? "#e6e4e0" : "#8fb3cc";
    scene.background = new THREE.Color(cor);
    scene.fog = new THREE.Fog(cor, LADO * (maquete ? 0.35 : 0.55), LADO * (maquete ? 1.1 : 1.5));
  };
  pintarFundo();
  // Tudo o que vem do campo mora aqui, espelhado em z — ver mundo.ts. A câmera
  // e o alvo da órbita ficam fora e convertem com paraMundo/paraCampo.
  const mundo = new THREE.Group();
  mundo.name = "campo-espelhado";
  mundo.scale.z = ESPELHO_Z;
  scene.add(mundo);
  /** A sede em coordenadas do mundo — recalculada a cada uso, porque SEDE muda com a grade. */
  const sedeNoMundo = () => paraMundo(new THREE.Vector3(SEDE.x, alturaEm(SEDE.x, SEDE.z), SEDE.z));

  const camera = new THREE.PerspectiveCamera(52, 16 / 9, 0.5, LADO * 4);
  {
    const s = sedeNoMundo();
    camera.position.set(s.x + 90, s.y + 110, s.z + 150);
  }

  // Órbita com D-pad, modo drone e a barreira do chão (camera-gemeo.ts).
  const camara = criarCameraGemeo(camera, renderer.domElement, container);
  const controles = camara.controles;
  controles.target.copy(sedeNoMundo());
  const cancelarModo = camara.aoMudarModo((m) => opcoes.aoMudarModoCamera?.(m));

  mundo.add(new THREE.HemisphereLight("#bcd8f0", "#4a4a34", 1.15));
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
  mundo.add(sol);
  mundo.add(sol.target);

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
  mundo.add(campo.grupo);
  // Quarteirao urbano: so existe quando a unidade selecionada cai em area com
  // edificacao mapeada no OSM. Em fazenda no meio do mato fica `null`, e a
  // cena segue sendo o campo.
  let quarteirao: CidadeVisual | null = construirCidadeVisual();
  if (quarteirao) mundo.add(quarteirao.grupo);
  // Chuva medida (ou simulada) muda um uniforme do chão — nada é reconstruído.
  const cancelarClima = aoMudarClima(() => campo?.atualizarClima());

  /* ---------------- rota segura ---------------- */
  // A linha âmbar do ponto onde a máquina seguida está até a sede, sem cruzar
  // zona não-vai (`solo.ts`). Só existe para a máquina seguida: 300 rotas ao
  // mesmo tempo seriam um novelo, não informação.
  let rotaMalha: THREE.Mesh | null = null;
  let rotaOrigem: { x: number; z: number } | null = null;

  function limparRota(avisar: boolean): void {
    if (rotaMalha) {
      mundo.remove(rotaMalha);
      rotaMalha.geometry.dispose();
      (rotaMalha.material as THREE.Material).dispose();
      rotaMalha = null;
    }
    rotaOrigem = null;
    if (avisar) opcoes.aoRota?.(null);
  }

  function tracarRota(m: MaquinaVisual | undefined): void {
    if (!m) {
      limparRota(true);
      return;
    }
    const origem = { x: m.posicao.x, z: m.posicao.z };
    // Recalcula só quando a máquina realmente saiu do lugar.
    if (rotaOrigem && Math.hypot(origem.x - rotaOrigem.x, origem.z - rotaOrigem.z) < 3) return;
    const r = rotaSegura(origem);
    limparRota(false);
    rotaOrigem = origem;
    if (r && !r.bloqueada && r.pontos.length >= 2) {
      // Os pontos vêm simplificados (retas longas); densificar e reassentar
      // cada amostra em `alturaEm` faz a linha acompanhar o relevo em vez de
      // atravessar um morro por dentro.
      const vertices = r.pontos.map((p) => new THREE.Vector3(p.x, 0, p.z));
      const segmentos = Math.max(8, Math.min(400, Math.round(r.comprimentoM / 3)));
      const amostras = new THREE.CatmullRomCurve3(vertices, false, "centripetal")
        .getPoints(segmentos)
        .map((p) => new THREE.Vector3(p.x, alturaEm(p.x, p.z) + 0.6, p.z));
      const geometria = new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(amostras, false, "centripetal"),
        amostras.length,
        0.55,
        6,
        false,
      );
      rotaMalha = new THREE.Mesh(
        geometria,
        new THREE.MeshStandardMaterial({ color: "#f2b632", emissive: "#6e4a00", roughness: 0.6 }),
      );
      rotaMalha.renderOrder = 2;
      mundo.add(rotaMalha);
    }
    opcoes.aoRota?.(r);
  }

  /* ---------------- máquinas ---------------- */
  const maquinas = new Map<string, MaquinaVisual>();
  const rotulos = new Map<string, HTMLDivElement>();
  let seguindo: string | null = null;
  let vistosAntes = new Set<string>();
  /**
   * Seguir uma máquina que está longe é ir até ela: enquanto este vetor
   * existe, a câmera corre para (máquina + vetor) a cada quadro e solta quando
   * chega. O vetor guarda o azimute que a câmera já tinha, para a chegada não
   * girar o mundo — só aproxima e desce.
   */
  let aproximacao: THREE.Vector3 | null = null;
  const DISTANCIA_PERTO = 110;
  function aproximarDe(id: string): void {
    const m = maquinas.get(id);
    if (!m) return;
    const alvo = paraMundo(new THREE.Vector3().copy(m.posicao));
    if (camera.position.distanceTo(alvo) <= DISTANCIA_PERTO) return;
    const direcao = new THREE.Vector3().subVectors(camera.position, alvo);
    direcao.y = 0;
    if (direcao.lengthSq() < 1) direcao.set(1, 0, 1);
    aproximacao = direcao.normalize().multiplyScalar(34).setY(19);
  }

  function criarRotulo(id: string): HTMLDivElement {
    const el = document.createElement("div");
    el.style.cssText =
      "position:absolute;transform:translate(-50%,-100%);white-space:nowrap;padding:2px 6px;" +
      "border-radius:6px;border:1px solid rgba(255,255,255,0.22);background:rgba(12,16,22,0.78);" +
      "color:#e8eef5;backdrop-filter:blur(2px);line-height:1.3;";
    // Com clique ligado, o rótulo é um alvo maior e mais fácil que o trator.
    if (opcoes.aoClicarMaquina) {
      el.style.pointerEvents = "auto";
      el.style.cursor = "pointer";
      el.title = "Abrir a ficha do equipamento";
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        opcoes.aoClicarMaquina?.(id);
      });
    }
    camadaRotulos.appendChild(el);
    return el;
  }

  /* ---------------- clique na máquina ---------------- */
  // Um raio da câmera pelo ponto do clique, contra cada máquina (modelo e
  // baliza). O grupo do campo é espelhado em z, mas o raio é testado no
  // espaço local de cada malha, então a escala negativa não confunde o teste.
  const raio = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function maquinaSob(clientX: number, clientY: number): MaquinaVisual | null {
    const r = renderer.domElement.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return null;
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    raio.setFromCamera(ndc, camera);
    let melhor: { m: MaquinaVisual; d: number } | null = null;
    for (const m of maquinas.values()) {
      const toques = raio.intersectObject(m.raiz, true);
      const perto = toques[0];
      if (perto && (!melhor || perto.distance < melhor.d)) melhor = { m, d: perto.distance };
    }
    return melhor?.m ?? null;
  }
  // Clique = apertar e soltar no mesmo lugar, rápido. Arrastar é girar a
  // câmera e não pode abrir ficha nenhuma.
  let toque: { x: number; y: number; t: number } | null = null;
  const aoApertar = (e: PointerEvent) => {
    toque = e.button === 0 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
  };
  const aoSoltar = (e: PointerEvent) => {
    const t = toque;
    toque = null;
    if (!t || e.button !== 0) return;
    if (Math.hypot(e.clientX - t.x, e.clientY - t.y) > 6 || performance.now() - t.t > 450) return;
    const m = maquinaSob(e.clientX, e.clientY);
    if (m) opcoes.aoClicarMaquina?.(m.equipamentoId);
  };
  const aoMover = (e: PointerEvent) => {
    if (e.buttons !== 0) return;
    renderer.domElement.style.cursor = maquinaSob(e.clientX, e.clientY) ? "pointer" : "";
  };
  if (opcoes.aoClicarMaquina) {
    renderer.domElement.addEventListener("pointerdown", aoApertar);
    renderer.domElement.addEventListener("pointerup", aoSoltar);
    renderer.domElement.addEventListener("pointermove", aoMover);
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
        mundo.add(nova.raiz);
        maquinas.set(d.equipamentoId, nova);
      }
      let rot = rotulos.get(d.equipamentoId);
      if (!rot) {
        rot = criarRotulo(d.equipamentoId);
        rotulos.set(d.equipamentoId, rot);
      }
      rot.innerHTML = textoRotulo(d);
    }
    // A máquina seguida acabou de aparecer (a cena nasceu antes do pacote):
    // a câmera vai até ela agora.
    if (seguindo && !aproximacao && maquinas.has(seguindo) && !vistosAntes.has(seguindo)) {
      aproximarDe(seguindo);
    }
    vistosAntes = vistos;
    // Quem saiu da lista some da cena: equipamento sem posição não fica um
    // fantasma parado no último lugar conhecido.
    for (const [id, m] of maquinas) {
      if (vistos.has(id)) continue;
      m.descartar();
      maquinas.delete(id);
      rotulos.get(id)?.remove();
      rotulos.delete(id);
    }
    if (seguindo) tracarRota(maquinas.get(seguindo));
  }

  function seguir(id: string | null): void {
    seguindo = id;
    aproximacao = null;
    // Seguir é orbitar em volta da máquina; o drone não segue ninguém.
    if (id) {
      camara.definirModo("orbita");
      aproximarDe(id);
    }
    tracarRota(id ? maquinas.get(id) : undefined);
  }

  function enquadrar(): void {
    camara.definirModo("orbita");
    const alvos = [...maquinas.values()];
    if (!alvos.length) {
      const s = sedeNoMundo();
      controles.target.copy(s);
      camera.position.set(s.x + 90, s.y + 110, s.z + 150);
      return;
    }
    const caixa = new THREE.Box3();
    for (const m of alvos) caixa.expandByPoint(m.posicao);
    // As máquinas estão em coordenadas do campo; o alvo da órbita, no mundo.
    const centro = paraMundo(caixa.getCenter(new THREE.Vector3()));
    const alcance = Math.max(40, caixa.getSize(new THREE.Vector3()).length() * 0.6);
    seguindo = null;
    aproximacao = null;
    controles.target.copy(centro);
    camera.position.set(
      centro.x + alcance * 0.7,
      centro.y + alcance * 0.9,
      centro.z + alcance * 1.1,
    );
  }

  /* ---------------- laço ---------------- */
  const projetado = new THREE.Vector3();
  const alvoSeguir = new THREE.Vector3();
  const desejada = new THREE.Vector3();
  const pontoInteresse = new THREE.Vector3();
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
      // Máquina seguida ainda sem pose (a cena nasceu antes do pacote): a
      // câmera espera; `sincronizar` chama a aproximação quando ela chegar.
      const alvo = maquinas.get(seguindo);
      if (alvo) {
        paraMundo(alvoSeguir.copy(alvo.posicao));
        controles.target.lerp(alvoSeguir, 1 - Math.exp(-dt / 0.35));
        if (aproximacao) {
          desejada.copy(alvoSeguir).add(aproximacao);
          camera.position.lerp(desejada, 1 - Math.exp(-dt / 0.45));
          if (camera.position.distanceTo(desejada) < 0.8) aproximacao = null;
        }
      }
    }
    camara.atualizar(dt);

    // O sol acompanha o ponto olhado para a caixa de sombra ficar sempre onde se olha.
    // O ponto vem no mundo (câmera); o sol mora no grupo do campo.
    paraCampo(camara.pontoDeInteresse(pontoInteresse));
    sol.target.position.copy(pontoInteresse);
    sol.position.copy(pontoInteresse).addScaledVector(direcaoSol, 320);
    sol.target.updateMatrixWorld();

    // Rótulos: projeção do ponto acima da máquina para pixels do container.
    for (const [id, rot] of rotulos) {
      const m = maquinas.get(id);
      if (!m) {
        rot.style.display = "none";
        continue;
      }
      paraMundo(projetado.copy(m.posicao));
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
    definirModoCamera: (m) => camara.definirModo(m),
    modoCamera: () => camara.modo(),
    reconstruirCampo() {
      if (campo) {
        mundo.remove(campo.grupo);
        campo.descartar();
      }
      campo = construirCampoVisual();
      mundo.add(campo.grupo);
      // As máquinas encostam no terreno novo já no próximo quadro, porque a
      // altura é lida de `alturaEm` a cada pose — nenhuma delas guarda altura.
      // A rota, não: ela foi calculada sobre o mapa de solo antigo.
      limparRota(false);
      if (seguindo) tracarRota(maquinas.get(seguindo));
    },
    reconstruirQuarteirao() {
      // Descartar primeiro: dois quarteiroes sobrepostos deixariam a rua da
      // unidade anterior desenhada por cima do relevo desta.
      if (quarteirao) {
        mundo.remove(quarteirao.grupo);
        quarteirao.descartar();
      }
      quarteirao = construirCidadeVisual();
      if (quarteirao) mundo.add(quarteirao.grupo);
      pintarFundo();
    },
    definirHora(h: number) {
      hora = Math.max(0, Math.min(24, h));
      posicionarSol();
    },
    destruir() {
      renderer.setAnimationLoop(null);
      observador.disconnect();
      renderer.domElement.removeEventListener("pointerdown", aoApertar);
      renderer.domElement.removeEventListener("pointerup", aoSoltar);
      renderer.domElement.removeEventListener("pointermove", aoMover);
      cancelarModo();
      camara.destruir();
      cancelarClima();
      limparRota(false);
      for (const m of maquinas.values()) m.descartar();
      maquinas.clear();
      for (const r of rotulos.values()) r.remove();
      rotulos.clear();
      camadaRotulos.remove();
      if (campo) {
        mundo.remove(campo.grupo);
        campo.descartar();
        campo = null;
      }
      if (quarteirao) {
        mundo.remove(quarteirao.grupo);
        quarteirao.descartar();
        quarteirao = null;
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
