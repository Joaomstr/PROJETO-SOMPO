import { useMemo } from "react";
import {
  CORREGO,
  ESTRADA,
  LADO,
  LAGO,
  METADE,
  PEDREGULHO,
  SEDE,
  VARZEA_EXTRA_M,
} from "@/dominio/campo3d/terreno";

/**
 * Minimapa do campo — orientação espacial do operador.
 *
 * Desenha as feições que mudam a decisão de quem está dirigindo: água, várzea
 * encharcada, pedregulho, encosta, estrada e sede. É o mesmo mapa mental que o
 * modelo de risco usa, na tela.
 */
export function Minimapa({
  x,
  z,
  rumo,
  tamanho = 132,
}: {
  x: number;
  z: number;
  /** Rumo em radianos (guinada do veículo). */
  rumo: number;
  tamanho?: number;
}) {
  // Mundo (metros) → SVG (0..100), com Z crescendo para cima na tela.
  const px = (mx: number) => ((mx + METADE) / LADO) * 100;
  const py = (mz: number) => 100 - ((mz + METADE) / LADO) * 100;
  const escala = 100 / LADO;

  const anguloCorrego = useMemo(
    () => (Math.atan2(CORREGO.z2 - CORREGO.z1, CORREGO.x2 - CORREGO.x1) * 180) / Math.PI,
    [],
  );
  const compCorrego = useMemo(
    () => Math.hypot(CORREGO.x2 - CORREGO.x1, CORREGO.z2 - CORREGO.z1) * escala,
    [escala],
  );
  const anguloEstrada = useMemo(
    () => (Math.atan2(ESTRADA.z2 - ESTRADA.z1, ESTRADA.x2 - ESTRADA.x1) * 180) / Math.PI,
    [],
  );
  const compEstrada = useMemo(
    () => Math.hypot(ESTRADA.x2 - ESTRADA.x1, ESTRADA.z2 - ESTRADA.z1) * escala,
    [escala],
  );

  const jx = px(x);
  const jy = py(z);
  // O rumo do veículo é medido no plano XZ; no SVG o eixo Y está invertido.
  const grausSeta = (rumo * 180) / Math.PI;

  return (
    <svg
      viewBox="0 0 100 100"
      style={{ width: tamanho, height: tamanho }}
      role="img"
      aria-label="Minimapa do campo com a posição do trator"
    >
      <rect width={100} height={100} fill="#3f4d2c" rx={3} />

      {/* Várzea (halo em volta da água) */}
      <circle
        cx={px(LAGO.x)}
        cy={py(LAGO.z)}
        r={(LAGO.raio + VARZEA_EXTRA_M) * escala}
        fill="#4a5a3a"
        opacity={0.75}
      />
      <g
        transform={`translate(${px((CORREGO.x1 + CORREGO.x2) / 2)} ${py((CORREGO.z1 + CORREGO.z2) / 2)}) rotate(${-anguloCorrego})`}
      >
        <rect
          x={-compCorrego / 2}
          y={-((CORREGO.largura + VARZEA_EXTRA_M * 2) * escala) / 2}
          width={compCorrego}
          height={(CORREGO.largura + VARZEA_EXTRA_M * 2) * escala}
          fill="#4a5a3a"
          opacity={0.75}
        />
      </g>

      {/* Pedregulho */}
      <circle
        cx={px(PEDREGULHO.x)}
        cy={py(PEDREGULHO.z)}
        r={PEDREGULHO.raio * escala}
        fill="#6d675a"
        opacity={0.6}
      />

      {/* Estrada */}
      <g
        transform={`translate(${px((ESTRADA.x1 + ESTRADA.x2) / 2)} ${py((ESTRADA.z1 + ESTRADA.z2) / 2)}) rotate(${-anguloEstrada})`}
      >
        <rect
          x={-compEstrada / 2}
          y={-(ESTRADA.largura * escala) / 2}
          width={compEstrada}
          height={ESTRADA.largura * escala}
          fill="#8a7a5e"
          opacity={0.9}
        />
      </g>

      {/* Água */}
      <circle cx={px(LAGO.x)} cy={py(LAGO.z)} r={LAGO.raio * escala} fill="#1b4a6b" />
      <g
        transform={`translate(${px((CORREGO.x1 + CORREGO.x2) / 2)} ${py((CORREGO.z1 + CORREGO.z2) / 2)}) rotate(${-anguloCorrego})`}
      >
        <rect
          x={-compCorrego / 2}
          y={-(CORREGO.largura * escala) / 2}
          width={compCorrego}
          height={CORREGO.largura * escala}
          fill="#1b4a6b"
        />
      </g>

      {/* Sede */}
      <rect
        x={px(SEDE.x) - 2.2}
        y={py(SEDE.z) - 2.2}
        width={4.4}
        height={4.4}
        fill="#b9b3a4"
        rx={0.8}
      />

      {/* Trator */}
      <g transform={`translate(${jx} ${jy}) rotate(${grausSeta})`}>
        <circle r={5} fill="var(--primary)" opacity={0.22} />
        <path d="M 0 -4.2 L 2.8 3.4 L 0 1.9 L -2.8 3.4 Z" fill="var(--primary)" />
      </g>

      <rect width={100} height={100} fill="none" stroke="var(--linha)" strokeWidth={1} rx={3} />
    </svg>
  );
}
