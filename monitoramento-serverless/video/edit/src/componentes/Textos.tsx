import React from "react";
import { Easing, interpolate, useCurrentFrame } from "remotion";
import { COR, FONTE, LEGENDA_Y } from "../tema";

const limitar = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const entrada = Easing.bezier(0.16, 1, 0.3, 1);

// Legenda: caixa limpa, sempre no mesmo lugar, entra e sai rápido.
export const Legenda: React.FC<{ texto: string; dur: number }> = ({ texto, dur }) => {
  const f = useCurrentFrame();
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: LEGENDA_Y,
        display: "flex",
        justifyContent: "center",
        opacity: interpolate(f, [0, 6, dur - 5, dur], [0, 1, 1, 0], limitar),
        translate: `0px ${interpolate(f, [0, 8], [14, 0], { ...limitar, easing: entrada })}px`,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 18,
          padding: "16px 32px 16px 22px",
          borderRadius: 14,
          backgroundColor: "rgba(20,33,59,0.96)",
          border: `1px solid ${COR.marinhoBorda}`,
          boxShadow: "0 12px 30px rgba(0,0,0,0.35)",
        }}
      >
        <div style={{ width: 6, height: 40, borderRadius: 3, backgroundColor: COR.ambar }} />
        <div style={{ fontFamily: FONTE, fontWeight: 600, fontSize: 40, color: COR.branco, letterSpacing: -0.3 }}>
          {texto}
        </div>
      </div>
    </div>
  );
};

// Título do gancho: mesmo lugar da legenda, maior e com o nome de quem grava.
export const Titulo: React.FC<{ titulo: string; sub: string; dur: number }> = ({ titulo, sub, dur }) => {
  const f = useCurrentFrame();
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: LEGENDA_Y - 26,
        display: "flex",
        justifyContent: "center",
        opacity: interpolate(f, [0, 8, dur - 6, dur], [0, 1, 1, 0], limitar),
        translate: `0px ${interpolate(f, [0, 10], [16, 0], { ...limitar, easing: entrada })}px`,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 22,
          padding: "16px 36px 18px 24px",
          borderRadius: 16,
          backgroundColor: "rgba(20,33,59,0.97)",
          border: `1px solid ${COR.marinhoBorda}`,
          boxShadow: "0 14px 36px rgba(0,0,0,0.4)",
        }}
      >
        <div style={{ width: 7, height: 86, borderRadius: 4, backgroundColor: COR.ambar }} />
        <div>
          <div style={{ fontFamily: FONTE, fontWeight: 700, fontSize: 48, color: COR.branco, letterSpacing: -0.6 }}>
            {titulo}
          </div>
          <div style={{ fontFamily: FONTE, fontWeight: 500, fontSize: 28, color: COR.ambar, marginTop: 4 }}>{sub}</div>
        </div>
      </div>
    </div>
  );
};
