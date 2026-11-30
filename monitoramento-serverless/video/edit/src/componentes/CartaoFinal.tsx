import React from "react";
import { Easing, interpolate, useCurrentFrame } from "remotion";
import { COR, FONTE } from "../tema";

const limitar = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const entrada = Easing.bezier(0.16, 1, 0.3, 1);

const useSobe = () => {
  const f = useCurrentFrame();
  return (atraso: number) => ({
    opacity: interpolate(f, [atraso, atraso + 8], [0, 1], limitar),
    translate: `0px ${interpolate(f, [atraso, atraso + 12], [16, 0], { ...limitar, easing: entrada })}px`,
  });
};

const Rotulo: React.FC<{ texto: string; estilo: React.CSSProperties }> = ({ texto, estilo }) => (
  <div style={{ ...estilo, fontFamily: FONTE, fontWeight: 700, fontSize: 30, color: COR.ambar, letterSpacing: 1.5 }}>
    {texto}
  </div>
);

export const CartaoResumo: React.FC<{ resumo: string; tecnologias: string[]; dur: number }> = ({
  resumo,
  tecnologias,
  dur,
}) => {
  const f = useCurrentFrame();
  const sobe = useSobe();
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0 170px",
        opacity: interpolate(f, [dur - 6, dur], [1, 0], limitar),
      }}
    >
      <Rotulo texto="SOMPO SAFE · TRABALHO FIAP" estilo={sobe(0)} />
      <div style={{ ...sobe(4), fontFamily: FONTE, fontWeight: 700, fontSize: 84, color: COR.branco, letterSpacing: -1.6, marginTop: 16 }}>
        {resumo}
      </div>
      <div style={{ ...sobe(14), display: "flex", flexWrap: "wrap", gap: 18, marginTop: 52 }}>
        {tecnologias.map((t) => (
          <div
            key={t}
            style={{
              fontFamily: FONTE,
              fontWeight: 600,
              fontSize: 34,
              color: COR.branco,
              padding: "14px 28px",
              borderRadius: 12,
              backgroundColor: COR.marinhoClaro,
              border: `1px solid ${COR.marinhoBorda}`,
            }}
          >
            {t}
          </div>
        ))}
      </div>
    </div>
  );
};

export const CartaoGrupo: React.FC<{ titulo: string; grupo: string[]; dur: number }> = ({ titulo, grupo, dur }) => {
  const f = useCurrentFrame();
  const sobe = useSobe();
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0 170px",
        opacity: interpolate(f, [0, 6, dur - 10, dur], [0, 1, 1, 0], limitar),
      }}
    >
      <Rotulo texto="GRUPO" estilo={sobe(0)} />
      <div style={{ ...sobe(3), fontFamily: FONTE, fontWeight: 700, fontSize: 76, color: COR.branco, letterSpacing: -1.4, marginTop: 14 }}>
        {titulo}
      </div>
      <div style={{ ...sobe(10), marginTop: 50, display: "grid", gridTemplateColumns: "1fr 1fr", gap: "22px 60px" }}>
        {grupo.map((g) => (
          <div key={g} style={{ fontFamily: FONTE, fontWeight: 500, fontSize: 38, color: COR.branco }}>
            {g}
          </div>
        ))}
      </div>
    </div>
  );
};
