import React from "react";
import { COR, FONTE, JANELA } from "../tema";

// Janela de navegador simples: três pontos, cadeado e a URL real da captura.
export const Janela: React.FC<{
  url: string;
  icone?: "cadeado" | "arquivo";
  children: React.ReactNode;
}> = ({ url, icone = "cadeado", children }) => {
  return (
    <div
      style={{
        position: "absolute",
        left: JANELA.x,
        top: JANELA.y,
        width: JANELA.largura,
        height: JANELA.barra + JANELA.conteudoAltura,
        borderRadius: JANELA.raio,
        overflow: "hidden",
        backgroundColor: COR.marinhoClaro,
        boxShadow: "0 28px 70px rgba(0,0,0,0.45), 0 0 0 1px rgba(255,255,255,0.06)",
      }}
    >
      <div
        style={{
          height: JANELA.barra,
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "0 18px",
          backgroundColor: COR.marinhoClaro,
          borderBottom: `1px solid ${COR.marinhoBorda}`,
        }}
      >
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            style={{ width: 13, height: 13, borderRadius: 7, backgroundColor: COR.marinhoBorda }}
          />
        ))}
        <div
          style={{
            marginLeft: 18,
            flex: 1,
            height: 28,
            borderRadius: 8,
            backgroundColor: COR.marinho,
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "0 14px",
            overflow: "hidden",
          }}
        >
          {icone === "cadeado" ? (
            <svg width="13" height="15" viewBox="0 0 13 15">
              <rect x="1" y="6.5" width="11" height="8" rx="2" fill={COR.cinza} />
              <path d="M3.5 6.5V4.5a3 3 0 0 1 6 0v2" stroke={COR.cinza} strokeWidth="1.6" fill="none" />
            </svg>
          ) : (
            <svg width="13" height="15" viewBox="0 0 13 15">
              <path d="M1 1h7l4 4v9H1z" fill="none" stroke={COR.cinza} strokeWidth="1.5" />
            </svg>
          )}
          <div
            style={{
              fontFamily: FONTE,
              fontSize: 16,
              color: COR.cinza,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {url}
          </div>
        </div>
      </div>
      <div
        style={{
          position: "relative",
          width: JANELA.largura,
          height: JANELA.conteudoAltura,
          overflow: "hidden",
        }}
      >
        {children}
      </div>
    </div>
  );
};
