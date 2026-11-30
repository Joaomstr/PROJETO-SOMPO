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
  h: number; // altura visível (pode ser menor que a imagem: recorte)
  imgX?: number; // recorte: primeira coluna/linha da imagem que aparece
  imgY?: number;
  imgLargura?: number; // largura real da imagem, quando w recorta
  imgAltura?: number; // altura real da imagem, quando h recorta
  url: string;
  encaixe?: "cobrir" | "conter";
  fundo?: string;
  // Recortes nítidos (resolução do monitor) sobre a mesma região da captura inteira.
  // `opacidade`: pares [quadro, opacidade] para trocar de imagem no meio de um zoom.
  nitidos?: (Retangulo & { img: string; opacidade?: [number, number][] })[];
  cobrir?: (Retangulo & { cor?: string; img?: string })[]; // esconde a seta real da captura
  camera?: Camera[]; // quadros relativos ao início do plano
  cursor?: { pontos: PontoCursor[]; cliques?: number[]; desde?: number; surge?: boolean };
  destaques?: (Retangulo & { de: number; ate: number })[];
};

const CW = JANELA.largura;
const CH = JANELA.conteudoAltura;
const suave = Easing.bezier(...CURVA);
const limitar = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

// Câmera: centro (cx, cy) no quadro da captura e zoom z (1 = captura inteira).
// O zoom é interpolado em escala logarítmica, para a velocidade aparente ser constante.
const camera = (p: Plano, f: number) => {
  const chaves = p.camera?.length ? p.camera : [{ f: 0, cx: p.w / 2, cy: p.h / 2, z: 1 }];
  const pega = (valores: number[]) =>
    chaves.length === 1
      ? valores[0]
      : interpolate(
          f,
          chaves.map((c) => c.f),
          valores,
          { ...limitar, easing: suave },
        );
  const base =
    p.encaixe === "conter" ? Math.min(CW / p.w, CH / p.h) : Math.max(CW / p.w, CH / p.h);
  const S = base * Math.exp(pega(chaves.map((c) => Math.log(c.z))));
  let tx = CW / 2 - pega(chaves.map((c) => c.cx)) * S;
  let ty = CH / 2 - pega(chaves.map((c) => c.cy)) * S;
  if (p.encaixe !== "conter") {
    tx = Math.min(0, Math.max(CW - p.w * S, tx));
    ty = Math.min(0, Math.max(CH - p.h * S, ty));
  }
  return { S, tx, ty };
};

// Caminho levemente curvo entre dois pontos (Bézier quadrática), como a mão faz.
const curva = (a: PontoCursor, b: PontoCursor, t: number) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const cx = (a.x + b.x) / 2 - dy * 0.12;
  const cy = (a.y + b.y) / 2 + dx * 0.12;
  const u = 1 - t;
  return { x: u * u * a.x + 2 * u * t * cx + t * t * b.x, y: u * u * a.y + 2 * u * t * cy + t * t * b.y };
};

const posicaoCursor = (pontos: PontoCursor[], f: number) => {
  if (f <= pontos[0].f) return { x: pontos[0].x, y: pontos[0].y };
  for (let i = 0; i < pontos.length - 1; i++) {
    const a = pontos[i];
    const b = pontos[i + 1];
    if (f <= b.f) {
      const t = interpolate(f, [a.f, b.f], [0, 1], { ...limitar, easing: Easing.bezier(0.45, 0, 0.2, 1) });
      return curva(a, b, t);
    }
  }
  const ultimo = pontos[pontos.length - 1];
  return { x: ultimo.x, y: ultimo.y };
};

// Seta padrão do Windows: branca com contorno preto, no tamanho da seta real das capturas
// (cerca de 17 × 26 px no quadro 1568 × 744), por isso escala junto com a câmera.
const Seta: React.FC<{ x: number; y: number; tamanho: number; aperto: number; opacidade: number }> = ({
  x,
  y,
  tamanho,
  aperto,
  opacidade,
}) => (
  <svg
    width={17 * tamanho}
    height={27 * tamanho}
    viewBox="0 0 17 27"
    style={{
      position: "absolute",
      left: x - 1 * tamanho,
      top: y - 1 * tamanho,
      opacity: opacidade,
      scale: String(aperto),
      transformOrigin: "0 0",
      overflow: "visible",
    }}
  >
    <path
      d="M1 1 L1 23.5 L6.4 18.2 L10.2 26.2 L13.6 24.7 L9.9 16.9 L16.6 16.9 Z"
      fill="#FFFFFF"
      stroke="#000000"
      strokeWidth="1.4"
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
  const desde = cursor?.desde ?? 0;
  const aparece = !cursor
    ? 0
    : cursor.surge
      ? interpolate(f, [desde, desde + 5], [0, 1], limitar)
      : f >= desde
        ? 1
        : 0;
  const cliques = cursor?.cliques ?? [];
  const aperto = cliques.reduce((acc, c) => (f >= c && f < c + 4 ? 0.9 : acc), 1);

  return (
    <div style={{ position: "absolute", inset: 0, backgroundColor: p.fundo ?? COR.marinho }}>
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: p.w,
          height: p.h,
          overflow: "hidden",
          transformOrigin: "0 0",
          translate: `${tx}px ${ty}px`,
          scale: String(S),
        }}
      >
        <Img
          src={staticFile(`raw/${p.img}`)}
          style={{
            position: "absolute",
            left: -(p.imgX ?? 0),
            top: -(p.imgY ?? 0),
            width: p.imgLargura ?? p.w,
            height: p.imgAltura ?? p.h,
          }}
        />
        {(p.cobrir ?? []).map((c, i) =>
          c.img ? (
            <div key={i} style={{ position: "absolute", left: c.x, top: c.y, width: c.w, height: c.h, overflow: "hidden" }}>
              <Img
                src={staticFile(`raw/${c.img}`)}
                style={{
                  position: "absolute",
                  left: -c.x - (p.imgX ?? 0),
                  top: -c.y - (p.imgY ?? 0),
                  width: p.imgLargura ?? p.w,
                  height: p.imgAltura ?? p.h,
                }}
              />
            </div>
          ) : (
            <div key={i} style={{ position: "absolute", left: c.x, top: c.y, width: c.w, height: c.h, backgroundColor: c.cor }} />
          ),
        )}
        {(p.nitidos ?? []).map((n) => (
          <Img
            key={n.img}
            src={staticFile(`raw/${n.img}`)}
            style={{
              position: "absolute",
              left: n.x,
              top: n.y,
              width: n.w,
              height: n.h,
              opacity: n.opacidade
                ? interpolate(
                    f,
                    n.opacidade.map((o) => o[0]),
                    n.opacidade.map((o) => o[1]),
                    limitar,
                  )
                : 1,
            }}
          />
        ))}
      </div>

      {(p.destaques ?? []).map((d, i) => {
        const a = paraTela(d.x, d.y);
        const op = interpolate(f, [d.de, d.de + 8, d.ate - 6, d.ate], [0, 1, 1, 0], limitar);
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: a.x - 6,
              top: a.y - 6,
              width: d.w * S + 12,
              height: d.h * S + 12,
              boxSizing: "border-box",
              borderRadius: 8,
              border: `3px solid ${COR.ambar}`,
              opacity: op,
            }}
          />
        );
      })}

      {cliques.map((c) => {
        if (!cursor || f < c || f > c + 10) return null;
        const pc = posicaoCursor(cursor.pontos, c);
        const pt = paraTela(pc.x, pc.y);
        const t = interpolate(f, [c, c + 10], [0, 1], { ...limitar, easing: Easing.bezier(0.16, 1, 0.3, 1) });
        const r = 26;
        return (
          <div
            key={c}
            style={{
              position: "absolute",
              left: pt.x - r,
              top: pt.y - r,
              width: 2 * r,
              height: 2 * r,
              borderRadius: r,
              border: "2.5px solid rgba(255,255,255,0.95)",
              boxShadow: "0 0 0 1px rgba(0,0,0,0.35)",
              opacity: 1 - t,
              scale: String(0.3 + t * 0.9),
            }}
          />
        );
      })}

      {telaC && <Seta x={telaC.x} y={telaC.y} tamanho={S} aperto={aperto} opacidade={aparece} />}
    </div>
  );
};
