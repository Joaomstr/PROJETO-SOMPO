import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { Building2, ShieldCheck, TrendingDown } from "lucide-react";
import { useCatalogo, useEstado } from "@/app/estado";
import { Shell, Cabecalho } from "@/componentes/layout";
import { Painel, KPI, Botao, baixarCSV } from "@/componentes/comuns";
import { SeloRisco } from "@/componentes/selos";

export const Route = createFileRoute("/portfolio")({
  head: () => ({
    meta: [
      { title: "Portfólio segurado · Agro Risco" },
      {
        name: "description",
        content:
          "Visão Sompo do portfólio: exposição agregada por cliente e fazenda, valor segurado sob risco elevado e potencial de redução de sinistralidade.",
      },
      { property: "og:title", content: "Portfólio segurado · Agro Risco" },
      {
        property: "og:description",
        content:
          "Exposição financeira e operacional consolidada da carteira de equipamentos agrícolas.",
      },
    ],
  }),
  component: Portfolio,
});

const brl = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

function Portfolio() {
  const estado = useEstado();
  const catalogo = useCatalogo();

  const linhas = useMemo(() => {
    return catalogo.CLIENTES.map((c) => {
      const fazendas = catalogo.FAZENDAS.filter((f) => f.clienteId === c.id);
      const equipamentos = catalogo.EQUIPAMENTOS.filter((e) =>
        fazendas.some((f) => f.id === e.fazendaId),
      );
      const estados = estado.estados.filter((s) =>
        equipamentos.some((e) => e.id === s.equipamentoId),
      );
      const valor = equipamentos.reduce((a, e) => a + e.valorSeguradoBRL, 0);
      const emRisco = equipamentos
        .filter((e) => {
          const s = estados.find((x) => x.equipamentoId === e.id);
          return s && (s.avaliacao.faixa === "alto" || s.avaliacao.faixa === "critico");
        })
        .reduce((a, e) => a + e.valorSeguradoBRL, 0);
      const media = estados.length
        ? estados.reduce((a, s) => a + s.avaliacao.score, 0) / estados.length
        : 0;
      return {
        cliente: c,
        fazendas,
        equipamentos,
        estados,
        valor,
        emRisco,
        media,
        areaHa: fazendas.reduce((a, f) => a + f.areaHa, 0),
      };
    });
  }, [estado.estados]);

  const totalSegurado = linhas.reduce((a, l) => a + l.valor, 0);
  const totalRisco = linhas.reduce((a, l) => a + l.emRisco, 0);
  const alertasResolvidos = estado.alertas.filter((a) => a.estado === "resolvido").length;
  const acoesAceitas = estado.acoesIA.filter((a) => a.estado === "aceita").length;

  return (
    <Shell>
      <Cabecalho
        titulo="Portfólio segurado"
        descricao="Consolidação da exposição por cliente. Os valores de prevenção são estimativas de protótipo baseadas em dados sintéticos e servem para demonstrar o modelo de negócio, não para precificação."
        acoes={
          <Botao
            tamanho="sm"
            onClick={() =>
              baixarCSV(
                "portfolio.csv",
                linhas.map((l) => ({
                  cliente: l.cliente.nome,
                  apolice: l.cliente.apolice,
                  segmento: l.cliente.segmento,
                  fazendas: l.fazendas.length,
                  equipamentos: l.equipamentos.length,
                  area_ha: l.areaHa,
                  valor_segurado_brl: l.valor,
                  valor_em_risco_brl: l.emRisco,
                  score_medio: l.media.toFixed(1),
                })),
              )
            }
          >
            Exportar portfólio
          </Botao>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KPI
          rotulo="Valor segurado"
          valor={brl(totalSegurado)}
          icone={<ShieldCheck className="size-4 text-primary" />}
          detalhe={`${catalogo.EQUIPAMENTOS.length} equipamentos`}
        />
        <KPI
          rotulo="Exposto agora"
          valor={brl(totalRisco)}
          tom={totalRisco > 0 ? "alto" : "baixo"}
          detalhe="Máquinas em risco alto ou crítico"
        />
        <KPI
          rotulo="Alertas resolvidos"
          valor={alertasResolvidos}
          tom="baixo"
          icone={<TrendingDown className="size-4 text-risco-baixo" />}
          detalhe="Intervenções concluídas no período"
        />
        <KPI
          rotulo="Ações da IA aceitas"
          valor={acoesAceitas}
          tom="ia"
          detalhe="Recomendações incorporadas pela operação"
        />
      </div>

      <div className="mt-4 space-y-3">
        {linhas.map((l) => (
          <Painel
            key={l.cliente.id}
            titulo={
              <span className="flex items-center gap-2">
                <Building2 className="size-4 text-muted-foreground" aria-hidden />
                {l.cliente.nome}
                <span className="selo selo-neutro">{l.cliente.segmento}</span>
                <span className="numero text-[11px] text-muted-foreground">
                  apólice {l.cliente.apolice}
                </span>
              </span>
            }
            acoes={
              <span className="numero text-xs text-muted-foreground">
                score médio {l.media.toFixed(1)}
              </span>
            }
          >
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <div>
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  Valor segurado
                </p>
                <p className="numero text-sm font-semibold">{brl(l.valor)}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  Exposto agora
                </p>
                <p
                  className={`numero text-sm font-semibold ${l.emRisco > 0 ? "text-risco-alto" : "text-risco-baixo"}`}
                >
                  {brl(l.emRisco)}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  Área monitorada
                </p>
                <p className="numero text-sm font-semibold">
                  {l.areaHa.toLocaleString("pt-BR")} ha
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  Unidades
                </p>
                <p className="numero text-sm font-semibold">
                  {l.fazendas.length} fazenda(s) · {l.equipamentos.length} máquina(s)
                </p>
              </div>
            </div>

            <div className="mt-3 overflow-x-auto border-t border-linha pt-3">
              <table className="w-full text-sm">
                <thead className="text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="py-1 pr-3">Equipamento</th>
                    <th className="py-1 pr-3">Fazenda</th>
                    <th className="py-1 pr-3">Valor segurado</th>
                    <th className="py-1 pr-3">Risco</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-linha/60">
                  {l.equipamentos.map((e) => {
                    const s = l.estados.find((x) => x.equipamentoId === e.id);
                    return (
                      <tr key={e.id}>
                        <td className="py-1.5 pr-3">
                          <Link
                            to="/equipamentos/$id"
                            params={{ id: e.id }}
                            className="hover:underline"
                          >
                            {e.nome}
                          </Link>
                        </td>
                        <td className="py-1.5 pr-3 text-xs text-muted-foreground">
                          {catalogo.FAZENDAS.find((f) => f.id === e.fazendaId)?.nome}
                        </td>
                        <td className="numero py-1.5 pr-3 text-xs">{brl(e.valorSeguradoBRL)}</td>
                        <td className="py-1.5 pr-3">
                          {s ? (
                            <SeloRisco faixa={s.avaliacao.faixa} score={s.avaliacao.score} />
                          ) : (
                            <span className="selo selo-neutro">sem dado</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Painel>
        ))}
      </div>
    </Shell>
  );
}
