import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { FileText, Printer } from "lucide-react";
import { useCatalogo, useEscopo, useEstado } from "@/app/estado";
import { Shell, Cabecalho } from "@/componentes/layout";
import { Painel, KPI, Botao, baixarCSV, dataHora } from "@/componentes/comuns";
import { GraficoHistoricoScore } from "@/componentes/graficos";

export const Route = createFileRoute("/relatorios")({
  head: () => ({
    meta: [
      { title: "Relatórios operacionais · Agro Risco" },
      {
        name: "description",
        content:
          "Relatórios de exposição, alertas, desempenho da IA e conformidade da telemetria, prontos para exportação em CSV e impressão.",
      },
      { property: "og:title", content: "Relatórios operacionais · Agro Risco" },
      {
        property: "og:description",
        content: "Relatórios executivos e técnicos gerados a partir da trilha de auditoria.",
      },
    ],
  }),
  component: Relatorios,
});

type Periodo = "24h" | "7d" | "tudo";

function Relatorios() {
  const estado = useEstado();
  const catalogo = useCatalogo();
  const { equipamentos } = useEscopo();
  const [periodo, setPeriodo] = useState<Periodo>("24h");

  const corte = periodo === "24h" ? 24 * 3600e3 : periodo === "7d" ? 7 * 24 * 3600e3 : Infinity;
  const dentro = (iso: string) => Date.now() - new Date(iso).getTime() <= corte;

  const ids = new Set(equipamentos.map((e) => e.id));
  const alertas = estado.alertas.filter((a) => ids.has(a.equipamentoId) && dentro(a.criadoEm));
  const acoes = estado.acoesIA.filter((a) => dentro(a.criadoEm));
  const trilha = estado.auditoria.filter((r) => dentro(r.em));
  const estados = estado.estados.filter((e) => ids.has(e.equipamentoId));

  const serie = useMemo(() => {
    const pontos = new Map<string, { soma: number; n: number }>();
    for (const e of estados) {
      for (const h of e.historicoScore) {
        const chave = h.em.slice(0, 16);
        const p = pontos.get(chave) ?? { soma: 0, n: 0 };
        pontos.set(chave, { soma: p.soma + h.score, n: p.n + 1 });
      }
    }
    return [...pontos.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-40)
      .map(([em, v]) => ({ em, score: Number((v.soma / v.n).toFixed(1)) }));
  }, [estados]);

  const porSeveridade = (["critico", "alto", "atencao", "info"] as const).map((s) => ({
    s,
    n: alertas.filter((a) => a.severidade === s).length,
  }));
  const falsosPositivos = alertas.filter((a) => a.classificacao === "falso_positivo").length;
  const procedentes = alertas.filter((a) => a.classificacao === "procedente").length;
  const precisao =
    procedentes + falsosPositivos > 0
      ? Math.round((procedentes / (procedentes + falsosPositivos)) * 100)
      : 0;
  const degradados = estados.filter((e) => e.avaliacao.degradado).length;

  return (
    <Shell>
      <Cabecalho
        titulo="Relatórios"
        descricao="Consolidação do período selecionado a partir da trilha de auditoria. Nenhum número é recalculado fora da trilha: o relatório é reprodutível."
        acoes={
          <>
            <div className="flex gap-1">
              {(["24h", "7d", "tudo"] as Periodo[]).map((p) => (
                <button
                  key={p}
                  onClick={() => setPeriodo(p)}
                  className={`selo ${periodo === p ? "selo-ia" : "selo-neutro"}`}
                >
                  {p}
                </button>
              ))}
            </div>
            <Botao tamanho="sm" onClick={() => window.print()}>
              <Printer className="size-3.5" aria-hidden /> Imprimir / PDF
            </Botao>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KPI
          rotulo="Alertas no período"
          valor={alertas.length}
          icone={<FileText className="size-4 text-muted-foreground" />}
        />
        <KPI
          rotulo="Precisão dos alertas"
          valor={precisao}
          sufixo="%"
          tom={precisao >= 70 ? "baixo" : "moderado"}
          detalhe={`${procedentes} procedentes · ${falsosPositivos} falsos positivos`}
        />
        <KPI
          rotulo="Ações da IA"
          valor={acoes.length}
          tom="ia"
          detalhe={`${acoes.filter((a) => a.estado === "aceita").length} aceitas`}
        />
        <KPI
          rotulo="Avaliações degradadas"
          valor={degradados}
          tom={degradados ? "moderado" : "baixo"}
          detalhe="Fonte ambiental indisponível ou expirada"
        />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Painel titulo="Score médio da frota" className="lg:col-span-2">
          <GraficoHistoricoScore dados={serie} />
        </Painel>
        <Painel titulo="Alertas por severidade">
          <ul className="space-y-2">
            {porSeveridade.map(({ s, n }) => {
              const total = alertas.length || 1;
              return (
                <li key={s}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="capitalize">{s}</span>
                    <span className="numero">{n}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded bg-muted">
                    <div
                      className={`h-full ${s === "critico" ? "bg-risco-critico" : s === "alto" ? "bg-risco-alto" : s === "atencao" ? "bg-risco-moderado" : "bg-risco-baixo"}`}
                      style={{ width: `${(n / total) * 100}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </Painel>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Painel
          titulo="Relatório de exposição por equipamento"
          acoes={
            <Botao
              tamanho="sm"
              onClick={() =>
                baixarCSV(
                  `exposicao-${periodo}.csv`,
                  estados.map((e) => ({
                    equipamento: catalogo.EQUIPAMENTOS.find((x) => x.id === e.equipamentoId)?.nome,
                    score: e.avaliacao.score,
                    faixa: e.avaliacao.faixa,
                    tendencia: e.tendencia,
                    online: e.online,
                    ultimo_contato: e.ultimoContato,
                    driver_principal: e.avaliacao.drivers[0]?.rotulo ?? "",
                    recomendacao: e.avaliacao.recomendacao.acao,
                    modelo: e.avaliacao.versaoModelo,
                    degradado: e.avaliacao.degradado,
                  })),
                )
              }
            >
              CSV
            </Botao>
          }
        >
          <p className="text-xs text-muted-foreground">
            {estados.length} equipamento(s) no escopo. Score médio{" "}
            <span className="numero">
              {estados.length
                ? (estados.reduce((a, e) => a + e.avaliacao.score, 0) / estados.length).toFixed(1)
                : "0"}
            </span>
            , sendo {estados.filter((e) => e.avaliacao.faixa === "critico").length} em faixa
            crítica.
          </p>
        </Painel>

        <Painel
          titulo="Relatório de conformidade e auditoria"
          acoes={
            <Botao
              tamanho="sm"
              onClick={() =>
                baixarCSV(
                  `auditoria-${periodo}.csv`,
                  trilha.map((r) => ({
                    em: r.em,
                    tipo: r.tipo,
                    ator: r.ator,
                    perfil: r.perfil,
                    entidade: r.entidade,
                    entidade_id: r.entidadeId,
                    resumo: r.resumo,
                    origem: r.origem,
                    dados_sinteticos: r.dadosSinteticos,
                    chave: r.chave,
                  })),
                )
              }
            >
              CSV
            </Botao>
          }
        >
          <p className="text-xs text-muted-foreground">
            {trilha.length} registro(s) de auditoria no período, dos quais{" "}
            {trilha.filter((r) => r.dadosSinteticos).length} marcados como originados de dados
            sintéticos. Último registro em {trilha[0] ? dataHora(trilha[0].em) : "—"}.
          </p>
        </Painel>
      </div>

      <p className="mt-4 text-[11px] text-muted-foreground">
        Documento gerado em {dataHora(new Date().toISOString())} · protótipo acadêmico · não
        constitui laudo técnico nem estimativa atuarial.
      </p>
    </Shell>
  );
}
