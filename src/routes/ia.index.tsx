import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Bot, TrendingUp, Gauge, Send, Sparkles } from "lucide-react";
import { useCatalogo, useEstado } from "@/app/estado";
import { priorizar } from "@/dominio/ia";
import { Shell, Cabecalho } from "@/componentes/layout";
import { Painel, KPI, Vazio, Botao, baixarCSV, dataHora } from "@/componentes/comuns";
import { SeloIA, SeloRisco, SeloDegradado } from "@/componentes/selos";
import { RailIA } from "@/componentes/rail-ia";
import { useEscopo } from "@/app/estado";
import { perguntarIA, type ResultadoIA } from "@/dominio/ia.functions";

export const Route = createFileRoute("/ia/")({
  head: () => ({
    meta: [
      { title: "Painel da IA · Agro Risco" },
      {
        name: "description",
        content:
          "Como a inteligência artificial priorizou a frota: ranking, tendências, confiança, insumos e narrativas em três níveis de leitura.",
      },
      { property: "og:title", content: "Painel da IA · Agro Risco" },
      {
        property: "og:description",
        content: "Transparência total da priorização automática e das narrativas geradas.",
      },
    ],
  }),
  component: PainelIA,
});

function PainelIA() {
  const estado = useEstado();
  const catalogo = useCatalogo();
  const { equipamentos } = useEscopo();
  const [pergunta, setPergunta] = useState("");
  const [resposta, setResposta] = useState<ResultadoIA | null>(null);
  const [perguntando, setPerguntando] = useState(false);

  const ids = new Set(equipamentos.map((e) => e.id));
  const estados = estado.estados.filter((e) => ids.has(e.equipamentoId));
  const alertas = estado.alertas.filter((a) => ids.has(a.equipamentoId));

  const ranking = useMemo(
    () => priorizar(estados, equipamentos, alertas),
    [estados, equipamentos, alertas],
  );
  const resumo = estado.resumoIA;

  const perguntar = async () => {
    if (!pergunta.trim()) return;
    setPerguntando(true);
    try {
      const contexto =
        `${resumo ? `Resumo: ${resumo.titulo}. ${resumo.executivo} ${resumo.tecnico}` : "Sem resumo ainda."}\n` +
        `Ranking de prioridade (top 8): ${ranking
          .slice(0, 8)
          .map((r, i) => {
            const nome =
              catalogo.EQUIPAMENTOS.find((e) => e.id === r.equipamentoId)?.nome ?? r.equipamentoId;
            return `${i + 1}. ${nome} (prioridade ${r.prioridade}, tendência ${r.tendencia})`;
          })
          .join("; ")}`;
      setResposta(
        await perguntarIA({ data: { pergunta: pergunta.trim(), contextoOperacional: contexto } }),
      );
    } finally {
      setPerguntando(false);
    }
  };

  const pendentes = estado.acoesIA.filter((a) => a.estado === "pendente").length;
  const decididas = estado.acoesIA.filter((a) => a.estado !== "pendente");
  const aceitacao = decididas.length
    ? Math.round((decididas.filter((a) => a.estado === "aceita").length / decididas.length) * 100)
    : 0;

  return (
    <Shell rail={<RailIA />}>
      <Cabecalho
        titulo="Painel da inteligência artificial"
        descricao="Toda saída da IA é determinística, versionada e auditável. O ranking abaixo combina score, tendência, alertas abertos, valor segurado e estado de conexão."
        acoes={
          <>
            <SeloIA texto={resumo?.versaoLogica ?? "lógica IA"} />
            <Botao
              tamanho="sm"
              onClick={() =>
                baixarCSV(
                  "priorizacao-ia.csv",
                  ranking.map((r, i) => ({
                    posicao: i + 1,
                    equipamento: catalogo.EQUIPAMENTOS.find((e) => e.id === r.equipamentoId)?.nome,
                    prioridade: r.prioridade,
                    tendencia: r.tendencia,
                    confianca: r.confianca,
                    degradado: r.degradado,
                    motivo: r.motivo,
                  })),
                )
              }
            >
              Exportar ranking
            </Botao>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KPI
          rotulo="Ações pendentes"
          valor={pendentes}
          tom="ia"
          icone={<Bot className="size-4 text-ia" />}
          detalhe="Aguardando decisão humana"
        />
        <KPI
          rotulo="Taxa de aceitação"
          valor={aceitacao}
          sufixo="%"
          detalhe={`${decididas.length} decisão(ões) registrada(s)`}
        />
        <KPI
          rotulo="Confiança média"
          valor={resumo ? Math.round(resumo.confianca * 100) : 0}
          sufixo="%"
          icone={<Gauge className="size-4 text-muted-foreground" />}
        />
        <KPI
          rotulo="Em deterioração"
          valor={estados.filter((e) => e.tendencia === "piorando").length}
          tom="alto"
          icone={<TrendingUp className="size-4 text-risco-alto" />}
          detalhe="Detectado antes do limiar crítico"
        />
      </div>

      {resumo && (
        <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-3">
          <Painel titulo="Leitura executiva">
            <p className="text-sm leading-relaxed text-muted-foreground">{resumo.executivo}</p>
          </Painel>
          <Painel titulo="Leitura operacional">
            <p className="text-sm leading-relaxed text-muted-foreground">{resumo.operacional}</p>
          </Painel>
          <Painel titulo="Leitura técnica">
            <p className="text-sm leading-relaxed text-muted-foreground">{resumo.tecnico}</p>
          </Painel>
        </div>
      )}

      <div className="mt-4">
        <Painel
          titulo={
            <span className="flex items-center gap-2">
              <Sparkles className="size-4 text-ia" aria-hidden /> Perguntar à IA
            </span>
          }
        >
          <p className="mb-2 text-xs text-muted-foreground">
            Pergunta livre respondida com o estado operacional atual como contexto (não com dados
            externos). Precisa de um provedor de IA configurado em /configuracoes — sem ele, mostra
            o motivo aqui mesmo.
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <textarea
              value={pergunta}
              onChange={(e) => setPergunta(e.target.value)}
              rows={2}
              placeholder="ex.: qual equipamento merece atenção primeiro e por quê?"
              className="min-w-[240px] flex-1 rounded-md border border-input bg-superficie px-3 py-2 text-sm"
            />
            <Botao
              variante="ia"
              onClick={() => void perguntar()}
              disabled={perguntando || !pergunta.trim()}
            >
              <Send className="size-3.5" aria-hidden /> {perguntando ? "Perguntando…" : "Perguntar"}
            </Botao>
          </div>
          {resposta && (
            <div className="mt-3 rounded-md border border-linha bg-superficie-alta p-3">
              {resposta.real ? (
                <>
                  <p className="text-sm leading-relaxed">{resposta.texto}</p>
                  <p className="mt-2 text-[11px] text-ia">
                    Gerado por {resposta.provedor} ({resposta.modelo})
                  </p>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Sem resposta de IA real: {resposta.motivoFallback}
                </p>
              )}
            </div>
          )}
        </Painel>
      </div>

      <div className="mt-4">
        <Painel
          titulo="Ranking de priorização"
          semCorpo
          acoes={
            <Link to="/ia/inbox" className="selo selo-ia">
              Inbox de ações
            </Link>
          }
        >
          {ranking.length === 0 ? (
            <Vazio
              titulo="Sem equipamentos no escopo"
              descricao="Selecione outra unidade para ver a priorização."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-linha text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Equipamento</th>
                    <th className="px-3 py-2">Prioridade</th>
                    <th className="px-3 py-2">Risco</th>
                    <th className="px-3 py-2">Tendência</th>
                    <th className="px-3 py-2">Confiança</th>
                    <th className="px-3 py-2">Por que</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-linha/60">
                  {ranking.map((r, i) => {
                    const eq = catalogo.EQUIPAMENTOS.find((e) => e.id === r.equipamentoId);
                    const st = estados.find((e) => e.equipamentoId === r.equipamentoId);
                    return (
                      <tr key={r.equipamentoId} className="hover:bg-superficie-alta/60">
                        <td className="numero px-3 py-2 text-muted-foreground">{i + 1}</td>
                        <td className="px-3 py-2">
                          <Link
                            to="/equipamentos/$id"
                            params={{ id: r.equipamentoId }}
                            className="font-medium hover:underline"
                          >
                            {eq?.nome ?? r.equipamentoId}
                          </Link>
                        </td>
                        <td className="numero px-3 py-2 font-semibold">{r.prioridade}</td>
                        <td className="px-3 py-2">
                          {st && (
                            <SeloRisco faixa={st.avaliacao.faixa} score={st.avaliacao.score} />
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`selo ${r.tendencia === "piorando" ? "selo-alto" : r.tendencia === "melhorando" ? "selo-baixo" : "selo-neutro"}`}
                          >
                            {r.tendencia}
                          </span>
                        </td>
                        <td className="numero px-3 py-2">{Math.round(r.confianca * 100)}%</td>
                        <td className="max-w-md px-3 py-2 text-xs text-muted-foreground">
                          {r.motivo}
                          {r.degradado && (
                            <span className="ml-2 inline-block">
                              <SeloDegradado motivo="Fonte ambiental degradada" />
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Painel>
      </div>

      {resumo && (
        <p className="mt-3 text-[11px] text-muted-foreground">
          Resumo gerado em {dataHora(resumo.em)} · lógica {resumo.versaoLogica} · dados sintéticos
          no modo simulado.
        </p>
      )}
    </Shell>
  );
}
