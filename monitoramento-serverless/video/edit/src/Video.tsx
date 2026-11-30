import React from "react";
import { AbsoluteFill, Sequence } from "remotion";
import { CartaoGrupo, CartaoResumo } from "./componentes/CartaoFinal";
import { Codigo } from "./componentes/Codigo";
import { Janela } from "./componentes/Janela";
import { Tela } from "./componentes/Tela";
import { Legenda, Titulo } from "./componentes/Textos";
import { CODIGOS, GRUPO, LEGENDAS, PLANOS, RESUMO, TITULO } from "./dados";
import { COR } from "./tema";

export const Video: React.FC = () => {
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(1400px 900px at 50% 38%, #13203A 0%, ${COR.marinho} 70%)`,
      }}
    >
      {PLANOS.map((p) => (
        <Sequence key={p.id} name={p.id} from={p.de} durationInFrames={p.dur} premountFor={30}>
          <Janela url={p.url}>
            <Tela plano={p} />
          </Janela>
        </Sequence>
      ))}

      {CODIGOS.map((c) => (
        <Sequence key={c.id} name={c.id} from={c.de} durationInFrames={c.dur}>
          <Codigo {...c} />
        </Sequence>
      ))}

      <Sequence name="cartao-resumo" from={RESUMO.de} durationInFrames={RESUMO.dur}>
        <CartaoResumo {...RESUMO} />
      </Sequence>

      <Sequence name="cartao-grupo" from={GRUPO.de} durationInFrames={GRUPO.dur}>
        <CartaoGrupo {...GRUPO} />
      </Sequence>

      <Sequence name="titulo" from={TITULO.de} durationInFrames={TITULO.dur}>
        <Titulo {...TITULO} />
      </Sequence>

      {LEGENDAS.map((l) => (
        <Sequence key={l.de} name={`legenda: ${l.texto}`} from={l.de} durationInFrames={l.dur}>
          <Legenda texto={l.texto} dur={l.dur} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
