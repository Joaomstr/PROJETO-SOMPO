/**
 * Uma máquina do gêmeo digital dentro da cena.
 *
 * POR QUE NÃO HÁ CORPO RÍGIDO AQUI
 * Estas máquinas não são dirigidas: a posição delas é um DADO que chegou por
 * telemetria. Dar-lhes um veículo de física seria pedir ao motor que simulasse
 * um movimento que já aconteceu no mundo real — e o resultado da simulação
 * brigaria com o pacote, que é a verdade. Por isso cada máquina é um objeto
 * puramente visual: recebe a pose medida, encosta no terreno com `alturaEm` e
 * se inclina com `normalEm`. Mais barato, mais estável e mais honesto.
 *
 * A baliza colorida acima do capô não é enfeite: ela é a distinção obrigatória
 * entre telemetria de campo e telemetria de demonstração, visível de longe, sem
 * depender de o operador abrir a lista lateral.
 */
import * as THREE from "three";
import { montarMaquina, type ModeloMaquina } from "../fazenda/maquinas";
import { InterpoladorPose, poseNoCampo } from "./pose";
import type { MaquinaRemota } from "./frota";

/** Cores da baliza — dado de campo, dado de simulador e contato perdido. */
export const COR_ORIGEM = {
  real: "#5ee39a",
  simulado: "#c39cf0",
  offline: "#9aa4b2",
} as const;

const CIMA = new THREE.Vector3(0, 1, 0);

/**
 * Protótipos do catálogo, montados uma vez por id e clonados por máquina.
 * Montar quatro grupos de dezenas de peças para cada trator da frota seria
 * desperdício: o clone compartilha geometria e material.
 */
const prototipos = new Map<string, ModeloMaquina>();

function prototipo(id: string): ModeloMaquina {
  let m = prototipos.get(id);
  if (!m) {
    m = montarMaquina(id);
    prototipos.set(id, m);
  }
  return m;
}

function baliza(cor: string, alturaMastro: number): THREE.Group {
  const g = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({ color: cor });

  const mastro = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, alturaMastro, 6), material);
  mastro.position.y = alturaMastro / 2;
  g.add(mastro);

  const bola = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 10), material);
  bola.position.y = alturaMastro;
  g.add(bola);

  // Anel no chão: é o que se enxerga quando a câmera está alta.
  const anel = new THREE.Mesh(
    new THREE.RingGeometry(2.6, 3.3, 32),
    new THREE.MeshBasicMaterial({
      color: cor,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    }),
  );
  anel.rotation.x = -Math.PI / 2;
  anel.position.y = 0.12;
  g.add(anel);

  return g;
}

export class MaquinaVisual {
  readonly raiz = new THREE.Group();
  readonly equipamentoId: string;

  private chassi = new THREE.Group();
  private grupoBaliza: THREE.Group;
  private interpolador = new InterpoladorPose();
  private alturaCgM: number;
  private dado: MaquinaRemota;
  private corAtual = "";
  private idModelo: string;
  private readonly quatInclinacao = new THREE.Quaternion();
  private readonly quatGuinada = new THREE.Quaternion();
  private readonly normal = new THREE.Vector3();

  constructor(dado: MaquinaRemota) {
    this.equipamentoId = dado.equipamentoId;
    this.dado = dado;
    this.idModelo = dado.idModelo;

    const modelo = prototipo(dado.idModelo);
    this.alturaCgM = modelo.especificacao.alturaCgM;
    this.chassi.add(modelo.scene.clone(true));
    this.raiz.add(this.chassi);

    this.grupoBaliza = baliza(this.corDe(dado), this.alturaCgM + 3.4);
    this.raiz.add(this.grupoBaliza);
    this.corAtual = this.corDe(dado);

    this.interpolador.definirAlvo({ x: dado.x, z: dado.z, rumoRad: dado.rumoRad });
    this.aplicarPose(0);
  }

  get telemetria(): MaquinaRemota {
    return this.dado;
  }

  /** Posição desenhada agora, em metros. Usada pela câmera de seguir e pelos rótulos. */
  get posicao(): THREE.Vector3 {
    return this.raiz.position;
  }

  private corDe(d: MaquinaRemota): string {
    if (!d.online) return COR_ORIGEM.offline;
    return d.simulado ? COR_ORIGEM.simulado : COR_ORIGEM.real;
  }

  /** Chega pacote novo (ou o mesmo pacote, revisto). Só o alvo muda. */
  atualizar(dado: MaquinaRemota): void {
    this.dado = dado;
    this.interpolador.definirAlvo({ x: dado.x, z: dado.z, rumoRad: dado.rumoRad });

    const cor = this.corDe(dado);
    if (cor !== this.corAtual) {
      this.raiz.remove(this.grupoBaliza);
      descartarArvore(this.grupoBaliza);
      this.grupoBaliza = baliza(cor, this.alturaCgM + 3.4);
      this.raiz.add(this.grupoBaliza);
      this.corAtual = cor;
    }
    if (this.interpolador.saltou) this.aplicarPose(0);
  }

  /** true quando o modelo 3D atribuído a este equipamento mudou de id. */
  precisaRemontar(dado: MaquinaRemota): boolean {
    return dado.idModelo !== this.idModelo;
  }

  /** Um quadro de suavização — enfeite visual, ver `pose.ts`. */
  aplicarPose(dt: number): void {
    const p = this.interpolador.avancar(dt);
    const pose = poseNoCampo(p.x, p.z, p.rumoRad, this.alturaCgM);

    this.raiz.position.set(pose.x, pose.y, pose.z);
    this.normal.set(pose.normal[0], pose.normal[1], pose.normal[2]);
    this.quatInclinacao.setFromUnitVectors(CIMA, this.normal);
    this.quatGuinada.setFromAxisAngle(CIMA, pose.rumoRad);
    this.chassi.quaternion.copy(this.quatInclinacao).multiply(this.quatGuinada);
  }

  descartar(): void {
    this.raiz.removeFromParent();
    // O chassi é clone de um protótipo compartilhado: geometria e material
    // continuam vivos para as outras máquinas. Só a baliza é própria.
    descartarArvore(this.grupoBaliza);
    this.raiz.clear();
  }
}

function descartarArvore(raiz: THREE.Object3D): void {
  raiz.traverse((o) => {
    const malha = o as THREE.Mesh;
    if (!malha.isMesh) return;
    malha.geometry?.dispose();
    const mats = Array.isArray(malha.material) ? malha.material : [malha.material];
    for (const m of mats) m?.dispose();
  });
}
