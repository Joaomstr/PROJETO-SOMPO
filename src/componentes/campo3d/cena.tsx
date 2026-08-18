import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  CORREGO,
  ENCOSTA,
  LADO,
  LAGO,
  PEDREGULHO,
  SEDE,
  alturaEm,
  distanciaAguaM,
  encharcamentoEm,
  limitarAoCampo,
  rugosidadeEm,
} from "@/dominio/campo3d/terreno";
import {
  SENSORES_INICIAIS,
  avancarSensores,
  diagnosticar,
  type Clima,
  type EstadoSensores,
  type EstadoTrator,
  type FalhaInjetada,
  type IdSensor,
} from "@/dominio/campo3d/sensores";

export interface AmostraCampo {
  trator: EstadoTrator;
  sensores: EstadoSensores;
  diagnostico: ReturnType<typeof diagnosticar>;
}

/* ------------------------------------------------------------------ */
/* Terreno                                                             */
/* ------------------------------------------------------------------ */

const COR_TALHAO = new THREE.Color("#4a5d2f");
const COR_TALHAO_CLARO = new THREE.Color("#63783c");
const COR_VARZEA = new THREE.Color("#3d4a33");
const COR_PEDRA = new THREE.Color("#6b6559");
const COR_ENCOSTA = new THREE.Color("#5a5334");
const COR_SEDE = new THREE.Color("#7a7264");

/**
 * Malha do terreno gerada pela MESMA função de altura que os sensores usam.
 * Uma única fonte de verdade: o que se vê inclinar é o que o MPU6050 mede.
 */
function Terreno() {
  const geometria = useMemo(() => {
    const segmentos = 140;
    const g = new THREE.PlaneGeometry(LADO, LADO, segmentos, segmentos);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes["position"] as THREE.BufferAttribute;
    const cores = new Float32Array(pos.count * 3);
    const cor = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = alturaEm(x, z);
      pos.setY(i, y);

      const dPedra = Math.hypot(x - PEDREGULHO.x, z - PEDREGULHO.z);
      const dSede = Math.hypot(x - SEDE.x, z - SEDE.z);
      const dEncosta = Math.hypot(x - ENCOSTA.x, z - ENCOSTA.z);
      const molhado = encharcamentoEm(x, z);

      if (dSede < SEDE.raio) cor.copy(COR_SEDE);
      else if (dPedra < PEDREGULHO.raio)
        cor.copy(COR_PEDRA).lerp(COR_TALHAO, dPedra / PEDREGULHO.raio);
      else if (molhado > 0.15) cor.copy(COR_TALHAO).lerp(COR_VARZEA, molhado);
      else if (dEncosta < ENCOSTA.raio)
        cor.copy(COR_TALHAO).lerp(COR_ENCOSTA, 1 - dEncosta / ENCOSTA.raio);
      else {
        // Faixas de plantio: dão escala e deixam o movimento perceptível.
        const linha = (Math.sin(x * 0.35) + 1) / 2;
        cor.copy(COR_TALHAO).lerp(COR_TALHAO_CLARO, linha * 0.55);
      }
      cores[i * 3] = cor.r;
      cores[i * 3 + 1] = cor.g;
      cores[i * 3 + 2] = cor.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(cores, 3));
    g.computeVertexNormals();
    return g;
  }, []);

  return (
    <mesh geometry={geometria} receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.95} metalness={0} />
    </mesh>
  );
}

/** Lâmina d'água do lago e do córrego — o risco de perda total do MVP. */
function Agua() {
  const anguloCorrego = Math.atan2(CORREGO.z2 - CORREGO.z1, CORREGO.x2 - CORREGO.x1);
  const compCorrego = Math.hypot(CORREGO.x2 - CORREGO.x1, CORREGO.z2 - CORREGO.z1);
  return (
    <group>
      <mesh position={[LAGO.x, -2.6, LAGO.z]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[LAGO.raio, 64]} />
        <meshStandardMaterial
          color="#1e4c6b"
          transparent
          opacity={0.86}
          roughness={0.15}
          metalness={0.5}
        />
      </mesh>
      <mesh
        position={[(CORREGO.x1 + CORREGO.x2) / 2, -2.6, (CORREGO.z1 + CORREGO.z2) / 2]}
        rotation={[-Math.PI / 2, 0, -anguloCorrego]}
      >
        <planeGeometry args={[compCorrego, CORREGO.largura]} />
        <meshStandardMaterial
          color="#1e4c6b"
          transparent
          opacity={0.86}
          roughness={0.15}
          metalness={0.5}
        />
      </mesh>
    </group>
  );
}

/** Galpão da sede: referência visual para o operador se localizar. */
function Sede() {
  const y = alturaEm(SEDE.x, SEDE.z);
  return (
    <group position={[SEDE.x, y, SEDE.z]}>
      <mesh position={[0, 3, 0]} castShadow>
        <boxGeometry args={[18, 6, 11]} />
        <meshStandardMaterial color="#8a8577" roughness={0.9} />
      </mesh>
      <mesh position={[0, 6.6, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[13, 3.4, 4]} />
        <meshStandardMaterial color="#5d4a3c" roughness={0.9} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* SAM-001 embarcada — a placa dentro do trator                        */
/* ------------------------------------------------------------------ */

const CORES_LED = {
  power: "#22c55e",
  esp32: "#22c55e",
  sensores: "#22c55e",
  com: "#22c55e",
  alerta: "#ef4444",
} as const;

/**
 * A placa desenhada em 3D sobre o capô, em escala exagerada de propósito: o
 * objetivo é ver a SAM-001 reagindo, não representá-la em tamanho real.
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
    if (pulso.current) {
      // Onda que sai da placa a cada envio: é o "sendo chamada" ficando visível.
      const t = transmitindo ? (relogio.current % 1.2) / 1.2 : 0;
      const m = pulso.current;
      m.visible = transmitindo;
      m.scale.setScalar(0.4 + t * 3.2);
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.opacity = transmitindo ? (1 - t) * 0.55 : 0;
    }
  });

  // Cor embutida em cada LED: indexar um Record por string devolveria
  // `string | undefined` e o material do three não aceita undefined.
  const leds: Array<{ id: string; ativo: boolean; x: number; cor: string }> = [
    { id: "power", ativo: true, x: -1.05, cor: CORES_LED.power },
    { id: "esp32", ativo: true, x: -0.55, cor: CORES_LED.esp32 },
    { id: "sensores", ativo: sensoresAtivos.size > 0, x: -0.05, cor: CORES_LED.sensores },
    { id: "com", ativo: !semWifi, x: 0.45, cor: CORES_LED.com },
    { id: "alerta", ativo: alerta, x: 0.95, cor: CORES_LED.alerta },
  ];

  return (
    <group position={[0, 2.35, 0.15]}>
      {/* Placa */}
      <mesh castShadow>
        <boxGeometry args={[2.8, 0.14, 1.9]} />
        <meshStandardMaterial color="#0f5132" roughness={0.6} metalness={0.2} />
      </mesh>
      {/* Módulo ESP32 */}
      <mesh position={[0, 0.19, -0.15]} castShadow>
        <boxGeometry args={[1.3, 0.24, 0.75]} />
        <meshStandardMaterial color="#1c1c1c" roughness={0.5} metalness={0.6} />
      </mesh>
      {/* Blindagem metálica do módulo */}
      <mesh position={[0, 0.33, -0.28]}>
        <boxGeometry args={[0.9, 0.06, 0.4]} />
        <meshStandardMaterial color="#b9bcc2" metalness={0.9} roughness={0.25} />
      </mesh>
      {/* LEDs de diagnóstico */}
      {leds.map((l) => (
        <mesh key={l.id} position={[l.x, 0.16, 0.62]}>
          <sphereGeometry args={[0.11, 12, 12]} />
          <meshStandardMaterial
            color={l.cor}
            emissive={l.cor}
            emissiveIntensity={l.ativo ? (l.id === "alerta" ? 3.2 : 1.9) : 0.04}
            toneMapped={false}
          />
        </mesh>
      ))}
      {/* Conectores J1–J6 na borda */}
      {[-1.1, -0.66, -0.22, 0.22, 0.66, 1.1].map((x, i) => (
        <mesh key={i} position={[x, 0.13, -0.82]}>
          <boxGeometry args={[0.3, 0.18, 0.16]} />
          <meshStandardMaterial color="#e8e2d0" roughness={0.8} />
        </mesh>
      ))}
      {/* Onda de transmissão */}
      <mesh ref={pulso} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.3, 0]}>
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

/** Halo que marca qual sensor disparou, ancorado no ponto do trator onde ele fica. */
function MarcadorSensor({
  posicao,
  cor,
  ativo,
}: {
  posicao: [number, number, number];
  cor: string;
  ativo: boolean;
}) {
  const anel = useRef<THREE.Mesh>(null);
  const t = useRef(0);
  useFrame((_, dt) => {
    t.current += dt;
    if (!anel.current) return;
    anel.current.visible = ativo;
    const f = t.current % 1;
    anel.current.scale.setScalar(0.5 + f * 1.4);
    (anel.current.material as THREE.MeshBasicMaterial).opacity = ativo ? (1 - f) * 0.9 : 0;
  });
  return (
    <mesh ref={anel} position={posicao} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.45, 0.62, 24]} />
      <meshBasicMaterial
        color={cor}
        transparent
        opacity={0}
        side={THREE.DoubleSide}
        toneMapped={false}
      />
    </mesh>
  );
}

/* ------------------------------------------------------------------ */
/* Trator                                                              */
/* ------------------------------------------------------------------ */

function Trator({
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
  return (
    <group>
      {/* Chassi */}
      <mesh position={[0, 1.35, -0.2]} castShadow>
        <boxGeometry args={[2.3, 1.1, 4.2]} />
        <meshStandardMaterial color="#166534" roughness={0.55} metalness={0.25} />
      </mesh>
      {/* Capô */}
      <mesh position={[0, 1.85, 1.35]} castShadow>
        <boxGeometry args={[1.9, 0.95, 1.8]} />
        <meshStandardMaterial color="#15803d" roughness={0.5} metalness={0.3} />
      </mesh>
      {/* Cabine */}
      <mesh position={[0, 2.7, -0.9]} castShadow>
        <boxGeometry args={[2.0, 1.7, 1.9]} />
        <meshStandardMaterial
          color="#1f2937"
          roughness={0.3}
          metalness={0.4}
          transparent
          opacity={0.72}
        />
      </mesh>
      {/* Escapamento */}
      <mesh position={[0.75, 2.6, 1.9]} castShadow>
        <cylinderGeometry args={[0.12, 0.14, 1.9, 10]} />
        <meshStandardMaterial color="#4b5563" metalness={0.8} roughness={0.4} />
      </mesh>
      {/* Rodas traseiras (grandes) e dianteiras */}
      {[
        [-1.35, 0.95, -1.5, 0.95],
        [1.35, 0.95, -1.5, 0.95],
        [-1.15, 0.62, 1.65, 0.62],
        [1.15, 0.62, 1.65, 0.62],
      ].map(([x, r, z], i) => (
        <mesh key={i} position={[x!, r!, z!]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[r!, r!, 0.5, 18]} />
          <meshStandardMaterial color="#111827" roughness={0.95} />
        </mesh>
      ))}

      <PlacaSAM001
        sensoresAtivos={sensoresAtivos}
        alerta={alerta}
        transmitindo={transmitindo}
        semWifi={semWifi}
      />

      {/* Onde cada sensor está fisicamente instalado no trator */}
      <MarcadorSensor posicao={[0, 1.9, 2.3]} cor="#f97316" ativo={sensoresAtivos.has("ds18b20")} />
      <MarcadorSensor posicao={[0, 3.6, -0.9]} cor="#38bdf8" ativo={sensoresAtivos.has("dht22")} />
      <MarcadorSensor
        posicao={[0, 0.9, -0.2]}
        cor="#a78bfa"
        ativo={sensoresAtivos.has("mpu6050")}
      />
      <MarcadorSensor
        posicao={[-1.2, 1.1, 0.6]}
        cor="#fbbf24"
        ativo={sensoresAtivos.has("pressao")}
      />
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Direção, física e câmera                                            */
/* ------------------------------------------------------------------ */

export interface ComandosCampo {
  frente: boolean;
  re: boolean;
  esquerda: boolean;
  direita: boolean;
  freio: boolean;
}

const CORES_SENSOR: Record<IdSensor, string> = {
  ds18b20: "#f97316",
  dht22: "#38bdf8",
  mpu6050: "#a78bfa",
  pressao: "#fbbf24",
  wifi: "#22d3ee",
};

function Mundo({
  comandos,
  clima,
  falha,
  transmitindo,
  aoAmostrar,
  orbita,
  reiniciarEm,
}: {
  comandos: React.RefObject<ComandosCampo>;
  clima: Clima;
  falha: FalhaInjetada;
  transmitindo: boolean;
  aoAmostrar: (a: AmostraCampo) => void;
  orbita: React.RefObject<{ azimute: number; elevacao: number; zoom: number }>;
  reiniciarEm: number;
}) {
  const grupo = useRef<THREE.Group>(null);
  const { camera } = useThree();

  const trator = useRef<EstadoTrator>({ x: SEDE.x, z: SEDE.z + 34, rumo: 0, velocidadeKmh: 0 });
  const sensores = useRef<EstadoSensores>({ ...SENSORES_INICIAIS });
  const inicio = useRef(performance.now());
  const desdeAmostra = useRef(0);
  const [ativos, setAtivos] = useState<Set<IdSensor>>(new Set());

  useEffect(() => {
    trator.current = { x: SEDE.x, z: SEDE.z + 34, rumo: 0, velocidadeKmh: 0 };
    sensores.current = { ...SENSORES_INICIAIS };
  }, [reiniciarEm]);

  useFrame((_, deltaBruto) => {
    const dt = Math.min(0.05, deltaBruto);
    const c = comandos.current;
    const t = trator.current;

    /* --- direção --- */
    const encharcado = encharcamentoEm(t.x, t.z);
    const inclinacao =
      alturaEm(t.x + Math.sin(t.rumo) * 3, t.z + Math.cos(t.rumo) * 3) - alturaEm(t.x, t.z);
    // Subir custa velocidade; solo mole também. É o que liga a direção à física.
    const resistencia = 1 - Math.min(0.72, Math.max(0, inclinacao) * 0.22 + encharcado * 0.45);
    const aceleracao = (c.frente ? 13 : 0) - (c.re ? 8 : 0);
    const arrasto = c.freio ? 22 : 3.4;

    t.velocidadeKmh += aceleracao * resistencia * dt;
    t.velocidadeKmh -= Math.sign(t.velocidadeKmh) * arrasto * dt;
    if (Math.abs(t.velocidadeKmh) < 0.25) t.velocidadeKmh = 0;
    t.velocidadeKmh = Math.max(-12, Math.min(32, t.velocidadeKmh));

    // Esterço proporcional à velocidade: parado o trator não gira sozinho.
    const fatorGiro = Math.min(1, Math.abs(t.velocidadeKmh) / 9);
    const giro =
      ((c.esquerda ? 1 : 0) - (c.direita ? 1 : 0)) *
      1.5 *
      fatorGiro *
      dt *
      Math.sign(t.velocidadeKmh || 1);
    t.rumo += giro;

    const passoM = (t.velocidadeKmh / 3.6) * dt;
    t.x = limitarAoCampo(t.x + Math.sin(t.rumo) * passoM);
    t.z = limitarAoCampo(t.z + Math.cos(t.rumo) * passoM);

    /* --- sensores --- */
    sensores.current = avancarSensores(sensores.current, t, clima, falha, dt);

    /* --- pose visual: o trator inclina de verdade sobre o relevo --- */
    if (grupo.current) {
      const y = alturaEm(t.x, t.z);
      grupo.current.position.set(t.x, y, t.z);
      const frente = alturaEm(t.x + Math.sin(t.rumo) * 2, t.z + Math.cos(t.rumo) * 2);
      const tras = alturaEm(t.x - Math.sin(t.rumo) * 2, t.z - Math.cos(t.rumo) * 2);
      const dir = alturaEm(t.x + Math.cos(t.rumo) * 1.4, t.z - Math.sin(t.rumo) * 1.4);
      const esq = alturaEm(t.x - Math.cos(t.rumo) * 1.4, t.z + Math.sin(t.rumo) * 1.4);
      const arfagem = Math.atan2(frente - tras, 4);
      const rolagem = Math.atan2(dir - esq, 2.8);
      grupo.current.rotation.set(0, t.rumo, 0);
      grupo.current.rotateX(-arfagem);
      grupo.current.rotateZ(rolagem);
      // Trepidação visível quando o piso é ruim.
      const vib = rugosidadeEm(t.x, t.z) * Math.min(1, Math.abs(t.velocidadeKmh) / 32);
      grupo.current.position.y += Math.sin(performance.now() * 0.03) * vib * 0.12;
    }

    /* --- câmera orbital que segue o trator --- */
    const o = orbita.current;
    const alvo = new THREE.Vector3(t.x, alturaEm(t.x, t.z) + 2.4, t.z);
    const raio = o.zoom;
    const px = alvo.x + Math.sin(o.azimute) * Math.cos(o.elevacao) * raio;
    const pz = alvo.z + Math.cos(o.azimute) * Math.cos(o.elevacao) * raio;
    const py = alvo.y + Math.sin(o.elevacao) * raio;
    camera.position.lerp(new THREE.Vector3(px, py, pz), 1 - Math.pow(0.001, dt));
    camera.lookAt(alvo);

    /* --- amostragem para a interface (8 Hz, não a cada quadro) --- */
    desdeAmostra.current += dt;
    if (desdeAmostra.current >= 0.125) {
      desdeAmostra.current = 0;
      const diag = diagnosticar(sensores.current, t, falha);
      const novos = new Set(diag.ocorrencias.map((o2) => o2.sensor));
      setAtivos((prev) =>
        prev.size === novos.size && [...novos].every((s) => prev.has(s)) ? prev : novos,
      );
      aoAmostrar({ trator: { ...t }, sensores: { ...sensores.current }, diagnostico: diag });
    }
  });

  const alertaAtivo = ativos.size > 0;

  return (
    <>
      <hemisphereLight args={["#bcd9ff", "#3c3524", 1.15]} />
      <directionalLight
        position={[90, 120, 60]}
        intensity={clima.chuva > 0.5 ? 1.0 : 2.1}
        castShadow
        shadow-mapSize={[1024, 1024]}
      />
      <fog attach="fog" args={[clima.chuva > 0.5 ? "#6b7280" : "#9db8cc", 190, 460]} />
      <color attach="background" args={[clima.chuva > 0.5 ? "#5f6b78" : "#89a7c2"]} />

      <Terreno />
      <Agua />
      <Sede />

      <group ref={grupo}>
        <Trator
          sensoresAtivos={ativos}
          alerta={alertaAtivo}
          transmitindo={transmitindo}
          semWifi={falha === "perda_wifi"}
        />
      </group>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Canvas                                                              */
/* ------------------------------------------------------------------ */

export function CampoCanvas(props: {
  comandos: React.RefObject<ComandosCampo>;
  clima: Clima;
  falha: FalhaInjetada;
  transmitindo: boolean;
  aoAmostrar: (a: AmostraCampo) => void;
  reiniciarEm: number;
}) {
  const orbita = useRef({ azimute: Math.PI, elevacao: 0.42, zoom: 26 });
  const arrastando = useRef<{ x: number; y: number } | null>(null);
  const caixa = useRef<HTMLDivElement>(null);

  // O React registra `wheel` como passivo, então `preventDefault()` num
  // onWheel é ignorado e a roda rola a página inteira em vez de aproximar a
  // câmera. Listener nativo com passive:false é o que resolve.
  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const aoRolar = (e: WheelEvent) => {
      e.preventDefault();
      const o = orbita.current;
      o.zoom = Math.max(9, Math.min(150, o.zoom + e.deltaY * 0.03));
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
        o.elevacao = Math.max(0.06, Math.min(1.35, o.elevacao + dy * 0.004));
      }}
    >
      <Canvas
        shadows
        camera={{ fov: 55, near: 0.5, far: 900, position: [0, 20, 40] }}
        dpr={[1, 1.8]}
      >
        <Mundo {...props} orbita={orbita} />
      </Canvas>
    </div>
  );
}

export { CORES_SENSOR };
