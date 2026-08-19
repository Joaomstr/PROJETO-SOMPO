import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  CORREGO,
  ENCOSTA,
  ESTRADA,
  LADO,
  LAGO,
  METADE,
  NIVEL_AGUA,
  PARTIDA,
  PEDREGULHO,
  SEDE,
  alturaEm,
  distanciaAguaM,
  distanciaEstrada,
  encharcamentoEm,
  rugosidadeEm,
} from "@/dominio/campo3d/terreno";
import {
  DT_FISICA,
  MAQUINA,
  criarVeiculo,
  passoFisica,
  type ComandosVeiculo,
  type EstadoVeiculo,
} from "@/dominio/campo3d/veiculo";
import {
  SENSORES_INICIAIS,
  avancarSensores,
  diagnosticar,
  type Clima,
  type EstadoSensores,
  type FalhaInjetada,
  type IdSensor,
} from "@/dominio/campo3d/sensores";

export interface AmostraCampo {
  veiculo: EstadoVeiculo;
  sensores: EstadoSensores;
  diagnostico: ReturnType<typeof diagnosticar>;
}

export type ModoCamera = "perseguicao" | "cabine" | "orbital" | "cinematica";

/* ------------------------------------------------------------------ */
/* Terreno                                                             */
/* ------------------------------------------------------------------ */

const COR_TALHAO = new THREE.Color("#4c5f31");
const COR_TALHAO_SECO = new THREE.Color("#6b7d40");
const COR_VARZEA = new THREE.Color("#2f3d2a");
const COR_PEDRA = new THREE.Color("#6d675a");
const COR_ENCOSTA = new THREE.Color("#5d5636");
const COR_SEDE = new THREE.Color("#7b7365");
const COR_ESTRADA = new THREE.Color("#8a7a5e");

/**
 * Malha do terreno, gerada da MESMA função de altura que a física amostra.
 *
 * A resolução é alta (400×400 = 160 mil vértices) porque o relevo é o
 * protagonista: é ele que inclina a máquina e produz o risco. Como a geometria
 * é estática, o custo é pago uma vez na montagem e some depois.
 */
function Terreno() {
  const geometria = useMemo(() => {
    const segmentos = 400;
    const g = new THREE.PlaneGeometry(LADO, LADO, segmentos, segmentos);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes["position"] as THREE.BufferAttribute;
    const cores = new Float32Array(pos.count * 3);
    const cor = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, alturaEm(x, z));

      const molhado = encharcamentoEm(x, z);
      const dPedra = Math.hypot(x - PEDREGULHO.x, z - PEDREGULHO.z);
      const dSede = Math.hypot(x - SEDE.x, z - SEDE.z);
      const dEncosta = Math.hypot(x - ENCOSTA.x, z - ENCOSTA.z);
      const dEstrada = distanciaEstrada(x, z);

      if (dEstrada < ESTRADA.largura * 0.85) {
        cor.copy(COR_ESTRADA);
      } else if (dSede < SEDE.raio) {
        cor.copy(COR_SEDE).lerp(COR_TALHAO, Math.min(1, dSede / SEDE.raio));
      } else if (dPedra < PEDREGULHO.raio) {
        cor.copy(COR_PEDRA).lerp(COR_TALHAO, dPedra / PEDREGULHO.raio);
      } else if (molhado > 0.12) {
        cor.copy(COR_TALHAO).lerp(COR_VARZEA, molhado);
      } else if (dEncosta < ENCOSTA.raio) {
        cor.copy(COR_TALHAO).lerp(COR_ENCOSTA, 1 - dEncosta / ENCOSTA.raio);
      } else {
        // Faixas de plantio: dão escala e deixam o movimento perceptível.
        const linha = (Math.sin(x * 0.42) + 1) / 2;
        cor.copy(COR_TALHAO).lerp(COR_TALHAO_SECO, linha * 0.5);
      }
      // Um pouco de variação por vértice quebra o aspecto de plástico liso.
      const ruidoCor = (Math.sin(x * 3.1 + z * 1.7) + Math.sin(x * 0.9 - z * 2.3)) * 0.022;
      cores[i * 3] = Math.max(0, cor.r + ruidoCor);
      cores[i * 3 + 1] = Math.max(0, cor.g + ruidoCor);
      cores[i * 3 + 2] = Math.max(0, cor.b + ruidoCor * 0.5);
    }
    g.setAttribute("color", new THREE.BufferAttribute(cores, 3));
    g.computeVertexNormals();
    return g;
  }, []);

  return (
    <mesh geometry={geometria} receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.96} metalness={0} />
    </mesh>
  );
}

/** Lâmina de água com ondulação — o risco de perda total do MVP. */
function Agua() {
  const lago = useRef<THREE.Mesh>(null);
  const corrego = useRef<THREE.Mesh>(null);
  const rel = useRef(0);

  useFrame((_, dt) => {
    rel.current += dt;
    // Ondulação leve: sobe e desce alguns centímetros e desliza a textura.
    const y = NIVEL_AGUA + Math.sin(rel.current * 0.7) * 0.07;
    if (lago.current) lago.current.position.y = y;
    if (corrego.current) corrego.current.position.y = y;
  });

  const anguloCorrego = Math.atan2(CORREGO.z2 - CORREGO.z1, CORREGO.x2 - CORREGO.x1);
  const compCorrego = Math.hypot(CORREGO.x2 - CORREGO.x1, CORREGO.z2 - CORREGO.z1);

  return (
    <group>
      <mesh ref={lago} position={[LAGO.x, NIVEL_AGUA, LAGO.z]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[LAGO.raio, 96]} />
        <meshStandardMaterial
          color="#1b4a6b"
          transparent
          opacity={0.88}
          roughness={0.08}
          metalness={0.72}
        />
      </mesh>
      <mesh
        ref={corrego}
        position={[(CORREGO.x1 + CORREGO.x2) / 2, NIVEL_AGUA, (CORREGO.z1 + CORREGO.z2) / 2]}
        rotation={[-Math.PI / 2, 0, -anguloCorrego]}
      >
        <planeGeometry args={[compCorrego, CORREGO.largura]} />
        <meshStandardMaterial
          color="#1b4a6b"
          transparent
          opacity={0.88}
          roughness={0.08}
          metalness={0.72}
        />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Vegetação instanciada                                               */
/* ------------------------------------------------------------------ */

/**
 * Plantação e árvores em InstancedMesh.
 *
 * São 9 mil objetos numa única chamada de desenho. Sem instanciar, cada moita
 * seria um draw call e a cena não passaria de 15 quadros por segundo — é o
 * mesmo motivo pelo qual jogos usam instancing para grama e folhagem.
 */
function Vegetacao() {
  const { plantas, arvores } = useMemo(() => {
    const matriz = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    const escala = new THREE.Vector3();
    const pos = new THREE.Vector3();

    const listaPlantas: THREE.Matrix4[] = [];
    const listaArvores: THREE.Matrix4[] = [];

    // PRNG simples e determinístico: o campo é sempre o mesmo.
    let semente = 1337;
    const rnd = () => {
      semente = (semente * 1664525 + 1013904223) % 4294967296;
      return semente / 4294967296;
    };

    for (let i = 0; i < 9000; i++) {
      const x = (rnd() - 0.5) * LADO * 0.96;
      const z = (rnd() - 0.5) * LADO * 0.96;
      const y = alturaEm(x, z);
      if (y <= NIVEL_AGUA + 0.4) continue; // não planta dentro da água
      if (distanciaEstrada(x, z) < ESTRADA.largura) continue; // nem na estrada
      if (Math.hypot(x - SEDE.x, z - SEDE.z) < SEDE.raio) continue; // nem no pátio

      const molhado = encharcamentoEm(x, z);
      const dAgua = distanciaAguaM(x, z);

      // Árvores só na mata ciliar, perto da água — é onde elas existiriam.
      if (dAgua < 60 && rnd() > 0.82) {
        pos.set(x, y, z);
        escala.setScalar(0.75 + rnd() * 0.85);
        quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * Math.PI * 2);
        matriz.compose(pos, quat, escala);
        listaArvores.push(matriz.clone());
        continue;
      }

      // Cultura mais rala onde o solo está encharcado.
      if (molhado > 0.5 && rnd() > 0.35) continue;
      pos.set(x, y, z);
      const alt = 0.6 + rnd() * 0.7;
      escala.set(0.85 + rnd() * 0.4, alt, 0.85 + rnd() * 0.4);
      quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * Math.PI);
      matriz.compose(pos, quat, escala);
      listaPlantas.push(matriz.clone());
    }
    return { plantas: listaPlantas, arvores: listaArvores };
  }, []);

  const refPlantas = useRef<THREE.InstancedMesh>(null);
  const refArvores = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    if (refPlantas.current) {
      plantas.forEach((m, i) => refPlantas.current!.setMatrixAt(i, m));
      refPlantas.current.instanceMatrix.needsUpdate = true;
    }
    if (refArvores.current) {
      arvores.forEach((m, i) => refArvores.current!.setMatrixAt(i, m));
      refArvores.current.instanceMatrix.needsUpdate = true;
    }
  }, [plantas, arvores]);

  return (
    <group>
      <instancedMesh
        ref={refPlantas}
        args={[undefined, undefined, plantas.length]}
        castShadow
        frustumCulled
      >
        <coneGeometry args={[0.45, 1.5, 5]} />
        <meshStandardMaterial color="#5f7a33" roughness={0.9} />
      </instancedMesh>
      <instancedMesh
        ref={refArvores}
        args={[undefined, undefined, arvores.length]}
        castShadow
        frustumCulled
      >
        <coneGeometry args={[2.6, 9, 7]} />
        <meshStandardMaterial color="#2f4a24" roughness={0.92} />
      </instancedMesh>
    </group>
  );
}

/** Galpão da sede: referência visual para o operador se localizar. */
function Sede() {
  const y = alturaEm(SEDE.x, SEDE.z);
  return (
    <group position={[SEDE.x, y, SEDE.z]}>
      <mesh position={[0, 3.2, 0]} castShadow receiveShadow>
        <boxGeometry args={[26, 6.4, 15]} />
        <meshStandardMaterial color="#8d8779" roughness={0.9} />
      </mesh>
      <mesh position={[0, 7.6, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[19, 4.2, 4]} />
        <meshStandardMaterial color="#5d4a3c" roughness={0.9} />
      </mesh>
      {/* Silo, para dar silhueta reconhecível de longe */}
      <mesh position={[19, 6, -6]} castShadow>
        <cylinderGeometry args={[3.4, 3.4, 12, 20]} />
        <meshStandardMaterial color="#b9b3a4" metalness={0.4} roughness={0.6} />
      </mesh>
      <mesh position={[19, 13, -6]} castShadow>
        <coneGeometry args={[3.8, 3, 20]} />
        <meshStandardMaterial color="#8e887a" metalness={0.4} roughness={0.6} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Partículas: poeira, respingo e fumaça                               */
/* ------------------------------------------------------------------ */

const MAX_PARTICULAS = 220;

interface Particula {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  vida: number;
  vidaMax: number;
  tamanho: number;
  tipo: 0 | 1 | 2; // 0 poeira, 1 respingo, 2 fumaça
}

/**
 * Sistema de partículas em um único InstancedMesh, com pool fixo.
 *
 * Poeira sob a roda que patina, respingo quando entra na água e fumaça de
 * escapamento sob carga. Não é enfeite: é o retorno visual que informa o
 * operador de que a máquina está patinando ou forçando — a mesma informação
 * que o acelerômetro e a carga do motor estão registrando.
 */
function Particulas({ veiculo }: { veiculo: React.RefObject<EstadoVeiculo> }) {
  const malha = useRef<THREE.InstancedMesh>(null);
  const pool = useRef<Particula[]>(
    Array.from({ length: MAX_PARTICULAS }, () => ({
      x: 0,
      y: -9999,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      vida: 0,
      vidaMax: 1,
      tamanho: 1,
      tipo: 0 as const,
    })),
  );
  const proxima = useRef(0);
  const matriz = useMemo(() => new THREE.Matrix4(), []);
  const cor = useMemo(() => new THREE.Color(), []);
  const acumulador = useRef(0);

  const emitir = (p: Partial<Particula>) => {
    const part = pool.current[proxima.current % MAX_PARTICULAS]!;
    proxima.current++;
    Object.assign(part, p);
    part.vida = part.vidaMax;
  };

  useFrame((_, dt) => {
    const v = veiculo.current;
    if (!v || !malha.current) return;
    const passo = Math.min(0.05, dt);
    acumulador.current += passo;

    // Emissão: uma rajada a cada ~40 ms, proporcional ao que está acontecendo.
    if (acumulador.current > 0.04) {
      acumulador.current = 0;
      for (const roda of v.rodas) {
        if (!roda.noChao) continue;
        const molhado = encharcamentoEm(roda.contatoX, roda.contatoZ);
        const intensidade = Math.abs(roda.slip) * 0.8 + Math.abs(v.velocidadeFrenteMs) * 0.045;
        if (intensidade < 0.12) continue;
        const naAgua = v.submersoM > 0.05;
        emitir({
          x: roda.contatoX + (Math.random() - 0.5) * 0.6,
          y: roda.contatoY + 0.15,
          z: roda.contatoZ + (Math.random() - 0.5) * 0.6,
          vx: (Math.random() - 0.5) * 2.4 - v.vx * 0.25,
          vy: 0.9 + Math.random() * 1.7 * intensidade,
          vz: (Math.random() - 0.5) * 2.4 - v.vz * 0.25,
          vidaMax: naAgua || molhado > 0.4 ? 0.55 : 1.35,
          tamanho: 0.35 + Math.random() * 0.5 * (1 + intensidade),
          tipo: naAgua || molhado > 0.4 ? 1 : 0,
        });
      }
      // Fumaça do escapamento sob carga.
      if (v.acelerador > 0.35) {
        const c = Math.cos(v.guinada);
        const s = Math.sin(v.guinada);
        const ex = v.x + (0.75 * c + 1.5 * s);
        const ez = v.z + (-0.75 * s + 1.5 * c);
        emitir({
          x: ex,
          y: v.y + 2.5,
          z: ez,
          vx: (Math.random() - 0.5) * 0.4,
          vy: 1.6 + Math.random(),
          vz: (Math.random() - 0.5) * 0.4,
          vidaMax: 1.9,
          tamanho: 0.3 + Math.random() * 0.35,
          tipo: 2,
        });
      }
    }

    // Integração e escrita das matrizes.
    for (let i = 0; i < MAX_PARTICULAS; i++) {
      const p = pool.current[i]!;
      if (p.vida <= 0) {
        matriz.makeScale(0, 0, 0);
        malha.current.setMatrixAt(i, matriz);
        continue;
      }
      p.vida -= passo;
      p.vy -= (p.tipo === 2 ? -1.1 : 7.2) * passo; // fumaça sobe, poeira cai
      p.x += p.vx * passo;
      p.y += p.vy * passo;
      p.z += p.vz * passo;
      p.vx *= 1 - passo * 1.6;
      p.vz *= 1 - passo * 1.6;

      const t = Math.max(0, p.vida / p.vidaMax);
      const escala = p.tamanho * (p.tipo === 2 ? 1 + (1 - t) * 2.4 : 0.4 + t * 0.9);
      matriz.makeScale(escala, escala, escala);
      matriz.setPosition(p.x, p.y, p.z);
      malha.current.setMatrixAt(i, matriz);

      if (p.tipo === 0) cor.setRGB(0.62, 0.55, 0.42);
      else if (p.tipo === 1) cor.setRGB(0.55, 0.7, 0.82);
      else cor.setRGB(0.18, 0.18, 0.2);
      malha.current.setColorAt(i, cor);
    }
    malha.current.instanceMatrix.needsUpdate = true;
    if (malha.current.instanceColor) malha.current.instanceColor.needsUpdate = true;
  });

  return (
    <instancedMesh ref={malha} args={[undefined, undefined, MAX_PARTICULAS]} frustumCulled={false}>
      <sphereGeometry args={[1, 6, 5]} />
      <meshBasicMaterial transparent opacity={0.42} depthWrite={false} />
    </instancedMesh>
  );
}

/** Chuva: plano de partículas que acompanha a câmera. */
function Chuva({ intensidade }: { intensidade: number }) {
  const pontos = useRef<THREE.Points>(null);
  const { camera } = useThree();
  const QTD = 2600;

  const geometria = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(QTD * 3);
    for (let i = 0; i < QTD; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 90;
      pos[i * 3 + 1] = Math.random() * 55;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);

  useFrame((_, dt) => {
    if (!pontos.current || intensidade <= 0.01) return;
    const attr = pontos.current.geometry.attributes["position"] as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const queda = 34 * dt;
    for (let i = 0; i < QTD; i++) {
      arr[i * 3 + 1]! -= queda;
      if (arr[i * 3 + 1]! < 0) arr[i * 3 + 1] = 55;
    }
    attr.needsUpdate = true;
    // Segue a câmera para a chuva nunca "acabar" à frente do jogador.
    pontos.current.position.set(camera.position.x, 0, camera.position.z);
  });

  if (intensidade <= 0.01) return null;
  return (
    <points ref={pontos} geometry={geometria}>
      <pointsMaterial
        color="#9dc4e0"
        size={0.16}
        transparent
        opacity={0.28 + intensidade * 0.42}
        sizeAttenuation
        depthWrite={false}
      />
    </points>
  );
}

/* ------------------------------------------------------------------ */
/* Trator                                                              */
/* ------------------------------------------------------------------ */

const CORES_LED = {
  power: "#22c55e",
  esp32: "#22c55e",
  sensores: "#22c55e",
  com: "#22c55e",
  alerta: "#ef4444",
} as const;

/**
 * A SAM-001 desenhada sobre o capô, em escala exagerada de propósito: o
 * objetivo é ver a placa reagindo, não representá-la em tamanho real.
 * Cada LED corresponde ao mesmo GPIO da REV J (13, 14, 26, 33).
 */
function PlacaSAM001({
  sensoresAtivos,
  alerta,
  transmitindo,
  semWifi,
}: {
  sensoresAtivos: Set<IdSensor>;
  alerta: boolean;
  transmitindo: boolean;
  semWifi: boolean;
}) {
  const pulso = useRef<THREE.Mesh>(null);
  const relogio = useRef(0);

  useFrame((_, dt) => {
    relogio.current += dt;
    if (!pulso.current) return;
    // Onda que sai da placa a cada envio: é o "sendo chamada" ficando visível.
    const t = transmitindo ? (relogio.current % 1.2) / 1.2 : 0;
    pulso.current.visible = transmitindo;
    pulso.current.scale.setScalar(0.4 + t * 3.4);
    (pulso.current.material as THREE.MeshBasicMaterial).opacity = transmitindo ? (1 - t) * 0.55 : 0;
  });

  const leds: Array<{ id: string; ativo: boolean; x: number; cor: string }> = [
    { id: "power", ativo: true, x: -0.52, cor: CORES_LED.power },
    { id: "esp32", ativo: true, x: -0.27, cor: CORES_LED.esp32 },
    { id: "sensores", ativo: sensoresAtivos.size > 0, x: -0.02, cor: CORES_LED.sensores },
    { id: "com", ativo: !semWifi, x: 0.23, cor: CORES_LED.com },
    { id: "alerta", ativo: alerta, x: 0.48, cor: CORES_LED.alerta },
  ];

  return (
    <group position={[0, 1.62, 1.05]}>
      <mesh castShadow>
        <boxGeometry args={[1.4, 0.07, 0.95]} />
        <meshStandardMaterial color="#0f5132" roughness={0.6} metalness={0.2} />
      </mesh>
      <mesh position={[0, 0.1, -0.08]} castShadow>
        <boxGeometry args={[0.65, 0.12, 0.38]} />
        <meshStandardMaterial color="#1c1c1c" roughness={0.5} metalness={0.6} />
      </mesh>
      <mesh position={[0, 0.17, -0.14]}>
        <boxGeometry args={[0.45, 0.03, 0.2]} />
        <meshStandardMaterial color="#b9bcc2" metalness={0.9} roughness={0.25} />
      </mesh>
      {leds.map((l) => (
        <mesh key={l.id} position={[l.x, 0.08, 0.31]}>
          <sphereGeometry args={[0.055, 10, 10]} />
          <meshStandardMaterial
            color={l.cor}
            emissive={l.cor}
            emissiveIntensity={l.ativo ? (l.id === "alerta" ? 3.4 : 2) : 0.04}
            toneMapped={false}
          />
        </mesh>
      ))}
      <mesh ref={pulso} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.16, 0]}>
        <ringGeometry args={[0.9, 1.15, 32]} />
        <meshBasicMaterial
          color="#38bdf8"
          transparent
          opacity={0}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

/** Uma roda, posicionada pela suspensão e girada pela velocidade angular. */
function Roda({ indice, veiculo }: { indice: number; veiculo: React.RefObject<EstadoVeiculo> }) {
  const grupo = useRef<THREE.Group>(null);
  const pneu = useRef<THREE.Mesh>(null);

  useFrame(() => {
    const v = veiculo.current;
    if (!v || !grupo.current) return;
    const r = v.rodas[indice];
    if (!r) return;
    // A roda sobe e desce dentro do curso: é a suspensão trabalhando, visível.
    const folga = MAQUINA.cursoSuspensaoM - r.compressaoM;
    grupo.current.position.set(r.ancoraX, -folga, r.ancoraZ);
    grupo.current.rotation.y = r.direcional ? v.esterco : 0;
    if (pneu.current) pneu.current.rotation.x = r.giro;
  });

  const traseira = indice >= 2;
  const raio = traseira ? MAQUINA.raioRodaTraseiraM : MAQUINA.raioRodaDianteiraM;
  const largura = traseira ? 0.55 : 0.36;

  return (
    <group ref={grupo}>
      <mesh ref={pneu} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[raio, raio, largura, 22]} />
        <meshStandardMaterial color="#14181f" roughness={0.95} />
      </mesh>
      {/* Aro, para o giro ser perceptível */}
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[raio * 0.45, raio * 0.45, largura + 0.03, 12]} />
        <meshStandardMaterial color="#9aa3ad" metalness={0.7} roughness={0.4} />
      </mesh>
    </group>
  );
}

function Trator({
  veiculo,
  sensoresAtivos,
  alerta,
  transmitindo,
  semWifi,
  farois,
}: {
  veiculo: React.RefObject<EstadoVeiculo>;
  sensoresAtivos: Set<IdSensor>;
  alerta: boolean;
  transmitindo: boolean;
  semWifi: boolean;
  farois: boolean;
}) {
  return (
    <group>
      {/* Chassi */}
      <mesh position={[0, 1.0, -0.35]} castShadow receiveShadow>
        <boxGeometry args={[1.55, 0.75, 2.9]} />
        <meshStandardMaterial color="#166534" roughness={0.5} metalness={0.35} />
      </mesh>
      {/* Capô */}
      <mesh position={[0, 1.32, 1.05]} castShadow>
        <boxGeometry args={[1.25, 0.72, 1.75]} />
        <meshStandardMaterial color="#15803d" roughness={0.45} metalness={0.4} />
      </mesh>
      {/* Grade frontal */}
      <mesh position={[0, 1.18, 1.94]} castShadow>
        <boxGeometry args={[1.1, 0.5, 0.12]} />
        <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.5} />
      </mesh>
      {/* Cabine: montantes + vidro */}
      <mesh position={[0, 2.15, -0.75]} castShadow>
        <boxGeometry args={[1.5, 1.35, 1.5]} />
        <meshStandardMaterial
          color="#1f2937"
          roughness={0.15}
          metalness={0.3}
          transparent
          opacity={0.42}
        />
      </mesh>
      <mesh position={[0, 2.9, -0.75]} castShadow>
        <boxGeometry args={[1.65, 0.12, 1.65]} />
        <meshStandardMaterial color="#166534" roughness={0.6} />
      </mesh>
      {/* Escapamento */}
      <mesh position={[0.52, 2.1, 1.6]} castShadow>
        <cylinderGeometry args={[0.08, 0.1, 1.7, 10]} />
        <meshStandardMaterial color="#3f4854" metalness={0.85} roughness={0.35} />
      </mesh>
      {/* Faróis */}
      <mesh position={[-0.45, 1.55, 1.92]}>
        <sphereGeometry args={[0.13, 12, 12]} />
        <meshStandardMaterial
          color="#fff8dc"
          emissive="#fff2c0"
          emissiveIntensity={farois ? 3.2 : 0.1}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0.45, 1.55, 1.92]}>
        <sphereGeometry args={[0.13, 12, 12]} />
        <meshStandardMaterial
          color="#fff8dc"
          emissive="#fff2c0"
          emissiveIntensity={farois ? 3.2 : 0.1}
          toneMapped={false}
        />
      </mesh>
      {farois && (
        <spotLight
          position={[0, 1.6, 2]}
          target-position={[0, 0, 22]}
          angle={0.6}
          penumbra={0.5}
          intensity={90}
          distance={60}
          color="#fff4d0"
        />
      )}

      {[0, 1, 2, 3].map((i) => (
        <Roda key={i} indice={i} veiculo={veiculo} />
      ))}

      <PlacaSAM001
        sensoresAtivos={sensoresAtivos}
        alerta={alerta}
        transmitindo={transmitindo}
        semWifi={semWifi}
      />
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Céu e iluminação                                                    */
/* ------------------------------------------------------------------ */

/**
 * Céu com gradiente e sol posicionado pela hora do dia.
 *
 * A hora não é enfeite: ela muda a temperatura ambiente que alimenta o DHT22 e
 * o modelo térmico do motor, e é a diferença entre operar de dia e à noite —
 * cenário real em colheita, e onde o risco sobe.
 */
function Ceu({ horaDoDia, chuva }: { horaDoDia: number; chuva: number }) {
  const { cor, corHorizonte, intensidadeSol, posicaoSol, intensidadeAmbiente } = useMemo(() => {
    // 0h..24h → altura do sol.
    const angulo = ((horaDoDia - 6) / 12) * Math.PI;
    const altura = Math.sin(angulo);
    const dia = Math.max(0, altura);
    const crepusculo = Math.max(0, 1 - Math.abs(altura) * 3.2);

    const noite = new THREE.Color("#0a1224");
    const meioDia = new THREE.Color("#7fa8cc");
    const tarde = new THREE.Color("#e08a4a");
    const c = noite
      .clone()
      .lerp(meioDia, dia)
      .lerp(tarde, crepusculo * 0.6);
    const h = noite
      .clone()
      .lerp(new THREE.Color("#b8d2e6"), dia)
      .lerp(new THREE.Color("#f2b077"), crepusculo * 0.75);

    if (chuva > 0.4) {
      const cinza = new THREE.Color("#5c6773");
      c.lerp(cinza, (chuva - 0.4) * 1.2);
      h.lerp(cinza, (chuva - 0.4) * 1.2);
    }

    return {
      cor: c,
      corHorizonte: h,
      intensidadeSol: Math.max(0.05, dia * 2.6) * (1 - chuva * 0.55),
      intensidadeAmbiente: 0.25 + dia * 0.75 * (1 - chuva * 0.3),
      posicaoSol: [
        Math.cos(angulo) * 260,
        Math.max(-30, altura * 260),
        Math.sin(angulo * 0.6) * 160,
      ] as [number, number, number],
    };
  }, [horaDoDia, chuva]);

  const geoCeu = useMemo(() => {
    const g = new THREE.SphereGeometry(1400, 32, 20);
    return g;
  }, []);

  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        corTopo: { value: new THREE.Color() },
        corBase: { value: new THREE.Color() },
      },
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 corTopo;
        uniform vec3 corBase;
        varying vec3 vPos;
        void main() {
          float h = clamp(normalize(vPos).y * 0.5 + 0.5, 0.0, 1.0);
          gl_FragColor = vec4(mix(corBase, corTopo, pow(h, 0.75)), 1.0);
        }
      `,
    });
  }, []);

  useEffect(() => {
    (material.uniforms["corTopo"]!.value as THREE.Color).copy(cor);
    (material.uniforms["corBase"]!.value as THREE.Color).copy(corHorizonte);
  }, [material, cor, corHorizonte]);

  return (
    <>
      <mesh geometry={geoCeu} material={material} frustumCulled={false} />
      <hemisphereLight
        args={[corHorizonte.getHex(), "#3a3427", intensidadeAmbiente]}
        intensity={intensidadeAmbiente}
      />
      <directionalLight
        position={posicaoSol}
        intensity={intensidadeSol}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-90}
        shadow-camera-right={90}
        shadow-camera-top={90}
        shadow-camera-bottom={-90}
        shadow-camera-near={1}
        shadow-camera-far={520}
        shadow-bias={-0.0006}
      />
      <fog attach="fog" args={[corHorizonte.getHex(), chuva > 0.4 ? 130 : 260, 900]} />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Mundo: física, câmera e amostragem                                  */
/* ------------------------------------------------------------------ */

function Mundo({
  comandos,
  clima,
  falha,
  transmitindo,
  aoAmostrar,
  orbita,
  reiniciarEm,
  modoCamera,
  horaDoDia,
  veiculoRef,
}: {
  comandos: React.RefObject<ComandosVeiculo>;
  clima: Clima;
  falha: FalhaInjetada;
  transmitindo: boolean;
  aoAmostrar: (a: AmostraCampo) => void;
  orbita: React.RefObject<{ azimute: number; elevacao: number; zoom: number }>;
  reiniciarEm: number;
  modoCamera: ModoCamera;
  horaDoDia: number;
  veiculoRef: React.RefObject<EstadoVeiculo>;
}) {
  const grupo = useRef<THREE.Group>(null);
  const { camera } = useThree();

  const sensores = useRef<EstadoSensores>({ ...SENSORES_INICIAIS });
  const desdeAmostra = useRef(0);
  const acumuladorFisica = useRef(0);
  const [ativos, setAtivos] = useState<Set<IdSensor>>(new Set());
  const alvoCamera = useRef(new THREE.Vector3());
  const tempo = useRef(0);

  useEffect(() => {
    veiculoRef.current = criarVeiculo(PARTIDA.x, PARTIDA.z, 0);
    sensores.current = { ...SENSORES_INICIAIS };
  }, [reiniciarEm, veiculoRef]);

  useFrame((_, deltaBruto) => {
    const v = veiculoRef.current;
    const c = comandos.current;
    if (!v || !c) return;

    const dt = Math.min(0.1, deltaBruto);
    tempo.current += dt;

    /* --- física em passo fixo: estável mesmo com queda de quadros --- */
    acumuladorFisica.current += dt;
    let passos = 0;
    while (acumuladorFisica.current >= DT_FISICA && passos < 8) {
      passoFisica(v, c, clima.chuva, DT_FISICA);
      acumuladorFisica.current -= DT_FISICA;
      passos++;
    }
    if (passos === 8) acumuladorFisica.current = 0; // evita espiral da morte

    /* --- sensores --- */
    sensores.current = avancarSensores(sensores.current, v, clima, falha, dt);

    /* --- pose visual: a atitude vem da física, não do terreno --- */
    if (grupo.current) {
      grupo.current.position.set(v.x, v.y, v.z);
      grupo.current.rotation.set(0, v.guinada, 0);
      grupo.current.rotateX(v.arfagem);
      grupo.current.rotateZ(-v.rolagem);
    }

    /* --- câmera --- */
    const alturaOlho = v.y + 1.4;
    const cosG = Math.cos(v.guinada);
    const sinG = Math.sin(v.guinada);

    if (modoCamera === "cabine") {
      // Dentro da cabine, chacoalhando junto com o chassi.
      const ox = 0;
      const oz = -0.55;
      camera.position.set(
        v.x + (ox * cosG + oz * sinG),
        v.y + 2.15 + Math.sin(v.rolagem) * 0.2,
        v.z + (-ox * sinG + oz * cosG),
      );
      const frente = new THREE.Vector3(
        v.x + sinG * 30,
        alturaOlho + v.arfagem * 18,
        v.z + cosG * 30,
      );
      camera.up.set(Math.sin(-v.rolagem), Math.cos(v.rolagem), 0);
      camera.lookAt(frente);
    } else if (modoCamera === "cinematica") {
      // Câmera solta que orbita devagar e sempre enquadra a máquina.
      const raio = 26;
      const a = tempo.current * 0.16;
      const px = v.x + Math.sin(a) * raio;
      const pz = v.z + Math.cos(a) * raio;
      const py = alturaEm(px, pz) + 9 + Math.sin(tempo.current * 0.3) * 2.5;
      camera.position.lerp(new THREE.Vector3(px, py, pz), 1 - Math.pow(0.004, dt));
      camera.up.set(0, 1, 0);
      alvoCamera.current.lerp(new THREE.Vector3(v.x, v.y + 1.4, v.z), 1 - Math.pow(0.001, dt));
      camera.lookAt(alvoCamera.current);
    } else if (modoCamera === "perseguicao") {
      // Atrás e um pouco acima, com atraso — dá noção de velocidade.
      const distancia = 13;
      const px = v.x - sinG * distancia;
      const pz = v.z - cosG * distancia;
      const py = Math.max(alturaEm(px, pz) + 3.2, v.y + 5.4);
      camera.position.lerp(new THREE.Vector3(px, py, pz), 1 - Math.pow(0.0015, dt));
      camera.up.set(0, 1, 0);
      alvoCamera.current.lerp(
        new THREE.Vector3(v.x + sinG * 6, v.y + 1.9, v.z + cosG * 6),
        1 - Math.pow(0.0008, dt),
      );
      camera.lookAt(alvoCamera.current);
    } else {
      // Orbital: o operador controla com o mouse.
      const o = orbita.current;
      const alvo = new THREE.Vector3(v.x, v.y + 1.6, v.z);
      const raio = o.zoom;
      const px = alvo.x + Math.sin(o.azimute) * Math.cos(o.elevacao) * raio;
      const pz = alvo.z + Math.cos(o.azimute) * Math.cos(o.elevacao) * raio;
      const py = Math.max(alturaEm(px, pz) + 2, alvo.y + Math.sin(o.elevacao) * raio);
      camera.position.lerp(new THREE.Vector3(px, py, pz), 1 - Math.pow(0.0008, dt));
      camera.up.set(0, 1, 0);
      camera.lookAt(alvo);
    }

    /* --- amostragem para a interface (10 Hz, não a cada quadro) --- */
    desdeAmostra.current += dt;
    if (desdeAmostra.current >= 0.1) {
      desdeAmostra.current = 0;
      const diag = diagnosticar(sensores.current, v, falha);
      const novos = new Set(diag.ocorrencias.map((o) => o.sensor));
      setAtivos((prev) =>
        prev.size === novos.size && [...novos].every((s) => prev.has(s)) ? prev : novos,
      );
      aoAmostrar({ veiculo: v, sensores: { ...sensores.current }, diagnostico: diag });
    }
  });

  const alertaAtivo = ativos.size > 0;
  const noturno = horaDoDia < 6.5 || horaDoDia > 18;

  return (
    <>
      <Ceu horaDoDia={horaDoDia} chuva={clima.chuva} />
      <Terreno />
      <Agua />
      <Vegetacao />
      <Sede />
      <Chuva intensidade={clima.chuva} />
      <Particulas veiculo={veiculoRef} />

      <group ref={grupo}>
        <Trator
          veiculo={veiculoRef}
          sensoresAtivos={ativos}
          alerta={alertaAtivo}
          transmitindo={transmitindo}
          semWifi={falha === "perda_wifi"}
          farois={noturno || clima.chuva > 0.6}
        />
      </group>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Canvas                                                              */
/* ------------------------------------------------------------------ */

export function CampoCanvas(props: {
  comandos: React.RefObject<ComandosVeiculo>;
  clima: Clima;
  falha: FalhaInjetada;
  transmitindo: boolean;
  aoAmostrar: (a: AmostraCampo) => void;
  reiniciarEm: number;
  modoCamera: ModoCamera;
  horaDoDia: number;
  veiculoRef: React.RefObject<EstadoVeiculo>;
}) {
  const orbita = useRef({ azimute: Math.PI, elevacao: 0.42, zoom: 24 });
  const arrastando = useRef<{ x: number; y: number } | null>(null);
  const caixa = useRef<HTMLDivElement>(null);

  // O React registra `wheel` como passivo, então `preventDefault()` num onWheel
  // é ignorado e a roda rola a página inteira em vez de aproximar a câmera.
  // Listener nativo com passive:false é o que resolve.
  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const aoRolar = (e: WheelEvent) => {
      e.preventDefault();
      const o = orbita.current;
      o.zoom = Math.max(7, Math.min(180, o.zoom + e.deltaY * 0.03));
    };
    el.addEventListener("wheel", aoRolar, { passive: false });
    return () => el.removeEventListener("wheel", aoRolar);
  }, []);

  return (
    <div
      ref={caixa}
      className="relative h-full w-full touch-none cursor-grab active:cursor-grabbing"
      onPointerDown={(e) => {
        arrastando.current = { x: e.clientX, y: e.clientY };
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
      }}
      onPointerUp={() => {
        arrastando.current = null;
      }}
      onPointerMove={(e) => {
        if (!arrastando.current) return;
        const dx = e.clientX - arrastando.current.x;
        const dy = e.clientY - arrastando.current.y;
        arrastando.current = { x: e.clientX, y: e.clientY };
        const o = orbita.current;
        o.azimute -= dx * 0.006;
        o.elevacao = Math.max(0.04, Math.min(1.4, o.elevacao + dy * 0.004));
      }}
    >
      <Canvas
        shadows
        camera={{ fov: 58, near: 0.4, far: 1600, position: [0, 20, 40] }}
        dpr={[1, 1.9]}
        gl={{ antialias: true, powerPreference: "high-performance" }}
      >
        <Mundo {...props} orbita={orbita} />
      </Canvas>
    </div>
  );
}

export { METADE };
