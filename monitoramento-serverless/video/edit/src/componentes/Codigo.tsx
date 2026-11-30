import React from "react";
import { Easing, interpolate, useCurrentFrame } from "remotion";
import { COR, FONTE_MONO, JANELA } from "../tema";
import { Janela } from "./Janela";

type Token = { t: string; c: string };
const limitar = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

const PY_PALAVRAS = new Set(["def", "if", "return", "import", "from", "else", "elif", "for", "in", "not", "and", "or"]);
const PY_EMBUTIDAS = new Set(["float", "str", "sum", "len", "max", "min", "Decimal"]);

// Realce simples e fiel: só colore, nunca altera o texto.
const tokensPython = (linha: string): Token[] => {
  const re = /("""[^"]*"""|"[^"]*"|#.*$|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b|\s+|.)/g;
  const out: Token[] = [];
  let anterior = "";
  for (const m of linha.matchAll(re)) {
    const t = m[0];
    let c: string = COR.branco;
    if (t.startsWith('"""')) c = COR.cinza;
    else if (t.startsWith('"')) c = COR.ambarSuave;
    else if (t.startsWith("#")) c = COR.cinzaEscuro;
    else if (/^\d/.test(t)) c = COR.ambarSuave;
    else if (PY_PALAVRAS.has(t)) c = COR.ambar;
    else if (anterior === "def") c = "#FFFFFF";
    else if (PY_EMBUTIDAS.has(t)) c = "#B9C6DE";
    else if (/^[A-Z_]{3,}$/.test(t)) c = "#B9C6DE";
    out.push({ t, c });
    if (t.trim()) anterior = t;
  }
  return out;
};

const tokensJson = (linha: string): Token[] => {
  const re = /("(?:[^"\\]|\\.)*"(?=\s*:)|"(?:[^"\\]|\\.)*"|\btrue\b|\bfalse\b|-?\b\d+(?:\.\d+)?\b|\s+|.)/g;
  const out: Token[] = [];
  for (const m of linha.matchAll(re)) {
    const t = m[0];
    const chave = /^"/.test(t) && /^\s*:/.test(linha.slice((m.index ?? 0) + t.length));
    let c: string = COR.cinza;
    if (chave) c = "#B9C6DE";
    else if (t.startsWith('"')) c = COR.ambarSuave;
    else if (/^(true|false|-?\d)/.test(t)) c = COR.ambar;
    out.push({ t, c });
  }
  return out;
};

export const Codigo: React.FC<{
  arquivo: string;
  primeiraLinha: number;
  linhas: readonly string[];
  linguagem: "python" | "json";
  destaques: { linhas: number[]; de: number }[]; // linhas reais do arquivo e quadro em que o realce entra
  fonte: number;
  alturaLinha: number;
  dur: number;
}> = ({ arquivo, primeiraLinha, linhas, linguagem, destaques, fonte, alturaLinha, dur }) => {
  const f = useCurrentFrame();
  const largura = (numero: number) => {
    const grupo = destaques.find((d) => d.linhas.includes(numero));
    if (!grupo) return 0;
    return interpolate(f, [grupo.de, grupo.de + 12], [0, 1], { ...limitar, easing: Easing.bezier(0.16, 1, 0.3, 1) });
  };
  const blocoAltura = linhas.length * alturaLinha;
  const topo = Math.max(24, (JANELA.conteudoAltura - blocoAltura) / 2);
  const tokens = linguagem === "python" ? tokensPython : tokensJson;

  return (
    <div style={{ opacity: interpolate(f, [0, 6, dur - 6, dur], [0, 1, 1, 0], limitar) }}>
      <Janela url={`monitoramento-serverless/${arquivo}`} icone="arquivo">
        <div style={{ position: "absolute", inset: 0, backgroundColor: "#0D1729" }}>
          {linhas.map((linha, i) => {
            const numero = primeiraLinha + i;
            const realce = largura(numero) > 0;
            return (
              <div
                key={i}
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  top: topo + i * alturaLinha,
                  height: alturaLinha,
                  display: "flex",
                  alignItems: "center",
                }}
              >
                {realce && (
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      top: 0,
                      bottom: 0,
                      width: `${largura(numero) * 100}%`,
                      backgroundColor: "rgba(245,165,36,0.16)",
                      borderLeft: `5px solid ${COR.ambar}`,
                    }}
                  />
                )}
                <div
                  style={{
                    position: "relative",
                    width: 96,
                    textAlign: "right",
                    paddingRight: 28,
                    fontFamily: FONTE_MONO,
                    fontSize: fonte,
                    color: realce ? COR.ambar : COR.cinzaEscuro,
                  }}
                >
                  {numero}
                </div>
                <div style={{ position: "relative", fontFamily: FONTE_MONO, fontSize: fonte, whiteSpace: "pre" }}>
                  {tokens(linha).map((tk, j) => (
                    <span key={j} style={{ color: tk.c }}>
                      {tk.t}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </Janela>
    </div>
  );
};
