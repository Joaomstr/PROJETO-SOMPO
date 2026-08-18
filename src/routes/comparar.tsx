import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useEstado, useEscopo } from "@/app/estado";
import { Shell, Cabecalho } from "@/componentes/layout";
import { Painel, Vazio, Campo, Botao, baixarCSV } from "@/componentes/comuns";
import { GraficoComparacao } from "@/componentes/graficos";
import { SeloRisco } from "@/componentes/selos";

export const Route = createFileRoute("/comparar")({
  head: () => ({
    meta: [
      { title: "Comparação de equipamentos · Agro Risco" },
      {
        name: "description",
        content:
          "Compare até quatro equipamentos lado a lado: score, drivers dominantes, telemetria e evolução do risco ao longo dos ciclos.",
      },
      { property: "og:title", content: "Comparação de equipamentos · Agro Risco" },
      {
        property: "og:description",
        content: "Análise comparativa de risco entre máquinas da frota segurada.",
      },
    ],
  }),
  component: Comparar,
});

function Comparar() {
  const estado = useEstado();
  const { equipamentos } = useEscopo();
  const [sel, setSel] = useState<string[]>(() => equipamentos.slice(0, 2).map((e) => e.id));

  const alternar = (id: string) =>
    setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= 4 ? s : [...s, id]));

  const escolhidos = estado.estados.filter((e) => sel.includes(e.equipamentoId));

  const serie = useMemo(() => {
    const tamanho = Math.max(0, ...escolhidos.map((e) => e.historicoScore.length));
    return Array.from({ length: tamanho }, (_, i) => {
      const linha: Record<string, number | string> = { rotulo: `#${i + 1}` };
      for (const e of escolhidos) {
        const nome = equipamentos.find((x) => x.id === e.equipamentoId)?.nome ?? e.equipamentoId;
        const ponto = e.historicoScore[e.historicoScore.length - tamanho + i];
        if (ponto) linha[nome] = ponto.score;
      }
      return linha;
    });
  }, [escolhidos, equipamentos]);

  const CORES = ["#38bdf8", "#f97316", "#a78bfa", "#34d399"];
  const chaves = escolhidos.map((e, i) => {
    const nome = equipamentos.find((x) => x.id === e.equipamentoId)?.nome ?? e.equipamentoId;
    return { chave: nome, nome, cor: CORES[i % CORES.length]! };
  });

  return (
    <Shell>
      <Cabecalho
        titulo="Comparação de equipamentos"
        descricao="Selecione de dois a quatro equipamentos para comparar exposição, drivers e evolução do score. Útil para justificar priorização de intervenção e para leitura de portfólio."
        acoes={
          escolhidos.length > 0 && (
            <Botao
              tamanho="sm"
              onClick={() =>
                baixarCSV(
                  "comparacao.csv",
                  escolhidos.map((e) => ({
                    equipamento: equipamentos.find((x) => x.id === e.equipamentoId)?.nome,
                    score: e.avaliacao.score,
                    faixa: e.avaliacao.faixa,
                    tendencia: e.tendencia,
                    distancia_agua_m: e.avaliacao.features.distanciaAguaM,
                    chuva_1h_mm: e.avaliacao.features.precipitacao1hMm,
                    umidade_solo_pct: e.avaliacao.features.umidadeSoloPct,
                    declividade_pct: e.avaliacao.features.declividadePct,
                    impacto_g: e.avaliacao.features.picoImpactoG,
                    online: e.online,
                  })),
                )
              }
            >
              Exportar comparação
            </Botao>
          )
        }
      />

      <Painel titulo={`Equipamentos selecionados (${sel.length}/4)`}>
        <div className="flex flex-wrap gap-1.5">
          {equipamentos.map((e) => (
            <button
              key={e.id}
              onClick={() => alternar(e.id)}
              className={`selo ${sel.includes(e.id) ? "selo-ia" : "selo-neutro"}`}
              aria-pressed={sel.includes(e.id)}
            >
              {e.nome}
            </button>
          ))}
        </div>
      </Painel>

      {escolhidos.length < 2 ? (
        <div className="mt-4">
          <Painel semCorpo>
            <Vazio
              titulo="Escolha ao menos dois equipamentos"
              descricao="A comparação exige pelo menos duas máquinas do seu escopo."
            />
          </Painel>
        </div>
      ) : (
        <>
          <div className="mt-4">
            <Painel titulo="Evolução comparada do score">
              <GraficoComparacao dados={serie} chaves={chaves} />
            </Painel>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            {escolhidos.map((e) => {
              const eq = equipamentos.find((x) => x.id === e.equipamentoId);
              return (
                <Painel key={e.equipamentoId} titulo={eq?.nome ?? e.equipamentoId}>
                  <div className="mb-3">
                    <SeloRisco faixa={e.avaliacao.faixa} score={e.avaliacao.score} />
                  </div>
                  <dl className="grid grid-cols-2 gap-2">
                    <Campo rotulo="Tendência" valor={e.tendencia} />
                    <Campo
                      rotulo="Confiança"
                      valor={`${Math.round(e.avaliacao.confianca * 100)}%`}
                      mono
                    />
                    <Campo
                      rotulo="Água"
                      valor={`${Math.round(e.avaliacao.features.distanciaAguaM)} m`}
                      mono
                    />
                    <Campo
                      rotulo="Chuva 1 h"
                      valor={`${e.avaliacao.features.precipitacao1hMm} mm`}
                      mono
                    />
                    <Campo rotulo="Solo" valor={`${e.avaliacao.features.umidadeSoloPct}%`} mono />
                    <Campo
                      rotulo="Declive"
                      valor={`${e.avaliacao.features.declividadePct}%`}
                      mono
                    />
                  </dl>
                  <p className="mt-3 border-t border-linha pt-2 text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">Driver dominante:</span>{" "}
                    {e.avaliacao.drivers[0]?.rotulo ?? "n/d"}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {e.avaliacao.recomendacao.acao}
                  </p>
                </Painel>
              );
            })}
          </div>
        </>
      )}
    </Shell>
  );
}
