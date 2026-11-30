import React from "react";
import { Easing, interpolate, useCurrentFrame } from "remotion";
import { COR, FONTE, LEGENDA_Y } from "../tema";

const limitar = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const entrada = Easing.bezier(0.16, 1, 0.3, 1);

const Caixa: React.FC<{ children: React.ReactNode; barra: number }> = ({ children, barra }) => (
  <div
    style={{
      display: "flex",
      alignItems: "center",
      gap: 20,
      padding: "18px 34px 18px 24px",
      borderRadius: 14,
      backgroundColor: "rgba(11,20,38,0.92)",
      border: `1px solid ${COR.marinhoBorda}`,
      boxShadow: "0 12px 30px rgba(0,0,0,0.35)",
    }}
  >
    <div style={{ width: 6, height: barra, borderRadius: 3, backgroundColor: COR.ambar }} />
    <div>{children}</div>
  </div>
);

// Legenda: sempre no mesmo lugar, abaixo da janela, entra e sai em 6 quadros.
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
        opacity: interpolate(f, [0, 6, dur - 6, dur], [0, 1, 1, 0], limitar),
        translate: `0px ${interpolate(f, [0, 6], [10, 0], { ...limitar, easing: entrada })}px`,
      }}
    >
      <Caixa barra={44}>
        <div style={{ fontFamily: FONTE, fontWeight: 600, fontSize: 44, color: COR.branco, letterSpacing: -0.4 }}>
          {texto}
        </div>
      </Caixa>
    </div>
  );
};

// Título do gancho: estilo próprio (maior, sem a barra âmbar das legendas). O subtítulo
// entra no corte do quadro `subDe`, em âmbar, logo abaixo da caixa.
export const Titulo: React.FC<{ titulo: string; sub: string; subDe: number; dur: number }> = ({
  titulo,
  sub,
  subDe,
  dur,
}) => {
  const f = useCurrentFrame();
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: 893,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        opacity: interpolate(f, [0, 8, dur - 6, dur], [0, 1, 1, 0], limitar),
      }}
    >
      <div
        style={{
          padding: "14px 40px 16px",
          borderRadius: 16,
          backgroundColor: "rgba(11,20,38,0.94)",
          border: `1px solid ${COR.marinhoBorda}`,
          boxShadow: "0 14px 34px rgba(0,0,0,0.4)",
          fontFamily: FONTE,
          fontWeight: 600,
          fontSize: 60,
          color: COR.branco,
          letterSpacing: -1.2,
          translate: `0px ${interpolate(f, [0, 10], [14, 0], { ...limitar, easing: entrada })}px`,
        }}
      >
        {titulo}
      </div>
      <div
        style={{
          marginTop: 14,
          fontFamily: FONTE,
          fontWeight: 600,
          fontSize: 32,
          color: COR.ambar,
          letterSpacing: 0.2,
          opacity: interpolate(f, [subDe, subDe + 8], [0, 1], limitar),
          translate: `0px ${interpolate(f, [subDe, subDe + 10], [8, 0], { ...limitar, easing: entrada })}px`,
          textShadow: "0 2px 10px rgba(0,0,0,0.5)",
        }}
      >
        {sub}
      </div>
    </div>
  );
};
