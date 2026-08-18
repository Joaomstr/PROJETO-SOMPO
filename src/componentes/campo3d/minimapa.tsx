import { useEffect, useRef } from "react";
import {
  CORREGO,
  ENCOSTA,
  LADO,
  LAGO,
  METADE,
  PEDREGULHO,
  SEDE,
  encharcamentoEm,
  zonaEm,
} from "@/dominio/campo3d/terreno";

/**
 * Minimapa do campo.
 *
 * Existe por um motivo prático: sem ele, o operador não tem como saber onde
 * estão a encosta, a água e o pedregulho — e uma demonstração em que a pessoa
 * fica perdida procurando o risco não demonstra nada. O fundo é desenhado uma
 * única vez a partir das MESMAS funções de zona do terreno 3D.
 */
const TAM = 190;

export function Minimapa({ x, z, rumo }: { x: number; z: number; rumo: number }) {
  const fundo = useRef<HTMLCanvasElement | null>(null);
  const frente = useRef<HTMLCanvasElement>(null);

  // Fundo estático: zonas do campo, pintadas por amostragem.
  useEffect(() => {
    const c = document.createElement("canvas");
    c.width = TAM;
    c.height = TAM;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const passo = LADO / TAM;
    for (let px = 0; px < TAM; px++) {
      for (let py = 0; py < TAM; py++) {
        const mx = -METADE + px * passo;
        const mz = -METADE + py * passo;
        const zona = zonaEm(mx, mz);
        const molhado = encharcamentoEm(mx, mz);
        ctx.fillStyle =
          zona === "agua"
            ? "#1e4c6b"
            : zona === "sede"
              ? "#7a7264"
              : zona === "pedregulho"
                ? "#6b6559"
                : zona === "declive"
                  ? "#8a7a3f"
                  : molhado > 0.15
                    ? "#3d4a33"
                    : "#4a5d2f";
        ctx.fillRect(px, py, 1, 1);
      }
    }
    fundo.current = c;
  }, []);

  // Camada dinâmica: posição e rumo do trator.
  useEffect(() => {
    const cv = frente.current;
    const bg = fundo.current;
    if (!cv || !bg) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, TAM, TAM);
    ctx.drawImage(bg, 0, 0);

    const px = ((x + METADE) / LADO) * TAM;
    const py = ((z + METADE) / LADO) * TAM;

    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, TAM - 1, TAM - 1);

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-rumo);
    ctx.fillStyle = "#f8fafc";
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4, 5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-4, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [x, z, rumo]);

  const marcador = (mx: number, mz: number) => ({
    left: `${((mx + METADE) / LADO) * 100}%`,
    top: `${((mz + METADE) / LADO) * 100}%`,
  });

  return (
    <div className="relative" style={{ width: TAM, height: TAM }}>
      <canvas ref={frente} width={TAM} height={TAM} className="rounded-md border border-linha" />
      {[
        { pos: LAGO, texto: "lago" },
        { pos: ENCOSTA, texto: "encosta" },
        { pos: PEDREGULHO, texto: "pedras" },
        { pos: SEDE, texto: "sede" },
        {
          pos: { x: (CORREGO.x1 + CORREGO.x2) / 2, z: (CORREGO.z1 + CORREGO.z2) / 2 },
          texto: "córrego",
        },
      ].map((m) => (
        <span
          key={m.texto}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap text-[8px] font-medium text-white/80"
          style={{ ...marcador(m.pos.x, m.pos.z), textShadow: "0 1px 2px rgba(0,0,0,0.9)" }}
        >
          {m.texto}
        </span>
      ))}
    </div>
  );
}
