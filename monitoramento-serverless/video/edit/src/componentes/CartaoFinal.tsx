import React from "react";
import { Easing, interpolate, useCurrentFrame } from "remotion";
import { COR, FONTE } from "../tema";

const limitar = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const entrada = Easing.bezier(0.16, 1, 0.3, 1);

export const CartaoFinal: React.FC<{
  resumo: string;
  tecnologias: string[];
  grupo: string[];
  dur: number;
}> = ({ resumo, tecnologias, grupo, dur }) => {
  const f = useCurrentFrame();
  const sobe = (atraso: number) => ({
    opacity: interpolate(f, [atraso, atraso + 10], [0, 1], limitar),
    translate: `0px ${interpolate(f, [atraso, atraso + 14], [18, 0], { ...limitar, easing: entrada })}px`,
  });
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0 160px",
        opacity: interpolate(f, [dur - 10, dur], [1, 0], limitar),
      }}
    >
      <div style={{ ...sobe(0), fontFamily: FONTE, fontWeight: 700, fontSize: 30, color: COR.ambar, letterSpacing: 1 }}>
        SOMPO SAFE · TRABALHO FIAP
      </div>
      <div
        style={{
          ...sobe(4),
          fontFamily: FONTE,
          fontWeight: 700,
          fontSize: 76,
          color: COR.branco,
          letterSpacing: -1.4,
          marginTop: 14,
        }}
      >
        {resumo}
      </div>
      <div style={{ ...sobe(14), display: "flex", flexWrap: "wrap", gap: 16, marginTop: 44 }}>
        {tecnologias.map((t) => (
          <div
            key={t}
            style={{
              fontFamily: FONTE,
              fontWeight: 600,
              fontSize: 30,
              color: COR.branco,
              padding: "12px 24px",
              borderRadius: 12,
              backgroundColor: COR.marinhoClaro,
              border: `1px solid ${COR.marinhoBorda}`,
            }}
          >
            {t}
          </div>
        ))}
      </div>
      <div style={{ ...sobe(26), marginTop: 56, display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px 48px" }}>
        {grupo.map((g) => (
          <div key={g} style={{ fontFamily: FONTE, fontWeight: 500, fontSize: 30, color: COR.cinza }}>
            {g}
          </div>
        ))}
      </div>
    </div>
  );
};
