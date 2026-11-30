import React from "react";
import { Easing, Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { COR, CURVA, JANELA } from "../tema";

export type Retangulo = { x: number; y: number; w: number; h: number };
export type Camera = { f: number; cx: number; cy: number; z: number };
export type PontoCursor = { f: number; x: number; y: number };

export type Plano = {
  id: string;
  de: number; // quadro absoluto de início
  dur: number;
  img: string; // captura real em public/raw
  w: number; // quadro de coordenadas da captura
  h: number;
  url: string;
  encaixe?: "cobrir" | "conter";
  fundo?: string;
  nitidos?: (Retangulo & { img: string })[]; // recortes na resolução do monitor
  camera?: Camera[]; // quadros relativos ao início do plano
  cursor?: { pontos: PontoCursor[]; cliques?: number[] };
  destaques?: (Retangulo & { de: number; ate: number })[];
};

const CW = JANELA.largura;
const CH = JANELA.conteudoAltura;
const suave = Easing.bezier(...CURVA);
const limitar = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

// Câmera: centro (cx, cy) no quadro da captura e zoom z (1 = captura inteira).
const camera = (p: Plano, f: number) => {
  const chaves = p.camera?.length ? p.camera : [{ f: 0, cx: p.w / 2, cy: p.h / 2, z: 1 }];
  const pega = (k: keyof Camera) =>
    chaves.length === 1
      ? chaves[0][k]
      : interpolate(
          f,
          chaves.map((c) => c.f),
          chaves.map((c) => c[k]),
          { ...limitar, easing: suave },
        );
  const base =
    p.encaixe === "conter" ? Math.min(CW / p.w, CH / p.h) : Math.max(CW / p.w, CH / p.h);
  const S = base * pega("z");
  let tx = CW / 2 - pega("cx") * S;
  let ty = CH / 2 - pega("cy") * S;
  if (p.encaixe !== "conter") {
    tx = Math.min(0, Math.max(CW - p.w * S, tx));
    ty = Math.min(0, Math.max(CH - p.h * S, ty));
  }
  return { S, tx, ty };
};

// Caminho curvo entre dois pontos (Bézier quadrática com leve arco).
const curva = (a: PontoCursor, b: PontoCursor, t: number) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const cx = (a.x + b.x) / 2 - dy * 0.18;
  const cy = (a.y + b.y) / 2 + dx * 0.18;
  const u = 1 - t;
  return { x: u * u * a.x + 2 * u * t * cx + t * t * b.x, y: u * u * a.y + 2 * u * t * cy + t * t * b.y };
};

const posicaoCursor = (pontos: PontoCursor[], f: number) => {
  if (f <= pontos[0].f) return { x: pontos[0].x, y: pontos[0].y };
  for (let i = 0; i < pontos.length - 1; i++) {
    const a = pontos[i];
    const b = pontos[i + 1];
    if (f <= b.f) {
      const t = interpolate(f, [a.f, b.f], [0, 1], { ...limitar, easing: Easing.bezier(0.45, 0, 0.15, 1) });
      return curva(a, b, t);
    }
  }
  const ultimo = pontos[pontos.length - 1];
  return { x: ultimo.x, y: ultimo.y };
};

const Seta: React.FC<{ x: number; y: number; escala: number; opacidade: number }> = ({ x, y, escala, opacidade }) => (
  <svg
    width="34"
    height="40"
    viewBox="0 0 34 40"
    style={{
      position: "absolute",
      left: x - 6,
      top: y - 4,
      opacity: opacidade,
      scale: String(escala),
      transformOrigin: "6px 4px",
      filter: "drop-shadow(0 3px 5px rgba(0,0,0,0.45))",
    }}
  >
    <path
      d="M6 4 L6 32 L13.5 25 L18.5 36.5 L23.5 34.3 L18.6 23 L28.5 23 Z"
      fill={COR.branco}
      stroke={COR.marinho}
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
  </svg>
);

export const Tela: React.FC<{ plano: Plano }> = ({ plano: p }) => {
  const f = useCurrentFrame();
  const { S, tx, ty } = camera(p, f);
  const paraTela = (x: number, y: number) => ({ x: tx + x * S, y: ty + y * S });

  const cursor = p.cursor;
  const posC = cursor ? posicaoCursor(cursor.pontos, f) : null;
  const telaC = posC ? paraTela(posC.x, posC.y) : null;
  const aparece = cursor ? interpolate(f, [cursor.pontos[0].f - 6, cursor.pontos[0].f], [0, 1], limitar) : 0;
  const cliques = cursor?.cliques ?? [];
  const aperto = cliques.reduce((acc, c) => (f >= c && f < c + 5 ? 0.86 : acc), 1);

  return (
    <div style={{ position: "absolute", inset: 0, backgroundColor: p.fundo ?? COR.marinho }}>
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: p.w,
          height: p.h,
          transformOrigin: "0 0",
          translate: `${tx}px ${ty}px`,
          scale: String(S),
        }}
      >
        <Img src={staticFile(`raw/${p.img}`)} style={{ position: "absolute", left: 0, top: 0, width: p.w, height: p.h }} />
        {(p.nitidos ?? []).map((n) => (
          <Img
            key={n.img}
            src={staticFile(`raw/${n.img}`)}
            style={{ position: "absolute", left: n.x, top: n.y, width: n.w, height: n.h }}
          />
        ))}
      </div>

      {(p.destaques ?? []).map((d, i) => {
        const a = paraTela(d.x, d.y);
        const op = interpolate(f, [d.de, d.de + 8, d.ate - 8, d.ate], [0, 1, 1, 0], limitar);
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: a.x - 6,
              top: a.y - 6,
              width: d.w * S + 12,
              height: d.h * S + 12,
              borderRadius: 12,
              border: `3px solid ${COR.ambar}`,
              boxShadow: `0 0 0 6px rgba(245,165,36,0.18), 0 0 24px rgba(245,165,36,0.35)`,
              opacity: op,
            }}
          />
        );
      })}

      {cliques.map((c) => {
        if (!cursor || f < c || f > c + 16) return null;
        const pc = posicaoCursor(cursor.pontos, c);
        const pt = paraTela(pc.x, pc.y);
        const t = interpolate(f, [c, c + 16], [0, 1], limitar);
        return (
          <div
            key={c}
            style={{
              position: "absolute",
              left: pt.x - 22,
              top: pt.y - 22,
              width: 44,
              height: 44,
              borderRadius: 22,
              border: `3px solid ${COR.ambar}`,
              opacity: 1 - t,
              scale: String(0.5 + t * 1.3),
            }}
          />
        );
      })}

      {telaC && <Seta x={telaC.x} y={telaC.y} escala={aperto} opacidade={aparece} />}
    </div>
  );
};
