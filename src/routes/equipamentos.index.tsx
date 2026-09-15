import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo } from "react";
import { Download } from "lucide-react";
import { z } from "zod";
import { useCatalogo, useEscopo, useEstado } from "@/app/estado";
import { Shell, Cabecalho } from "@/componentes/layout";
import { Painel, Vazio, Botao, baixarCSV, tempoRelativo } from "@/componentes/comuns";
import { SeloRisco, SeloOnline, SeloSimulado } from "@/componentes/selos";
import { MiniLinha } from "@/componentes/graficos";

const busca = z.object({
  q: z.string().optional(),
  faixa: z.string().optional(),
  fazenda: z.string().optional(),
});

export const Route = createFileRoute("/equipamentos/")({
  validateSearch: busca,
  head: () => ({
    meta: [
      { title: "Equipamentos monitorados · Agro Risco" },
      {
        name: "description",
        content:
          "Frota agrícola segurada com score de risco, tendência, conectividade do rastreador e último contato.",
      },
      { property: "og:title", content: "Equipamentos monitorados · Agro Risco" },
      {
        property: "og:description",
        content: "Inventário da frota com risco, tendência e telemetria do dispositivo.",
      },
    ],
  }),
  component: Equipamentos,
});

function Equipamentos() {
  const estado = useEstado();
  const catalogo = useCatalogo();
  const navigate = useNavigate({ from: "/equipamentos/" });
  const f = Route.useSearch();
  // Lista vazia = acesso a todas (admin/analista). Quem resolve isso é
  // `useEscopo`, e só ele — ler `fazendasPermitidas` cru aqui deixava a tela
  // vazia para o superadmin, que é justamente quem enxerga a carteira inteira.
  const { permitidas } = useEscopo();

  const linhas = useMemo(() => {
    return catalogo.EQUIPAMENTOS.filter((e) => permitidas.includes(e.fazendaId))
      .filter((e) => !f.fazenda || e.fazendaId === f.fazenda)
      .filter(
        (e) =>
          !f.q || `${e.nome} ${e.modelo} ${e.condutor}`.toLowerCase().includes(f.q.toLowerCase()),
      )
      .map((e) => ({ eq: e, est: estado.estados.find((s) => s.equipamentoId === e.id) }))
      .filter((l) => !f.faixa || l.est?.avaliacao.faixa === f.faixa)
      .sort((a, b) => (b.est?.avaliacao.score ?? 0) - (a.est?.avaliacao.score ?? 0));
  }, [estado.estados, f.fazenda, f.q, f.faixa, permitidas]);

  return (
    <Shell>
      <Cabecalho
        titulo="Equipamentos monitorados"
        descricao="Inventário da frota segurada com risco atual, tendência das últimas leituras e saúde do rastreador ESP32."
        acoes={
          <>
            <SeloSimulado />
            <Botao
              tamanho="sm"
              onClick={() =>
                baixarCSV(
                  "equipamentos.csv",
                  linhas.map(({ eq, est }) => ({
                    id: eq.id,
                    nome: eq.nome,
                    tipo: eq.tipo,
                    modelo: eq.modelo,
                    condutor: eq.condutor,
                    valor_segurado: eq.valorSeguradoBRL,
                    score: est?.avaliacao.score,
                    faixa: est?.avaliacao.faixa,
                    online: est?.online,
                    ultimo_contato: est?.ultimoContato,
                  })),
                )
              }
            >
              <Download className="size-3.5" /> Exportar CSV
            </Botao>
          </>
        }
      />

      <div className="mb-3 flex flex-wrap gap-2">
        <input
          value={f.q ?? ""}
          onChange={(e) =>
            void navigate({
              search: (p: z.infer<typeof busca>) => ({ ...p, q: e.target.value || undefined }),
            })
          }
          placeholder="Buscar por nome, modelo ou condutor"
          aria-label="Buscar equipamentos"
          className="h-8 min-w-[260px] flex-1 rounded-md border border-input bg-superficie px-3 text-xs"
        />
        <select
          value={f.faixa ?? ""}
          onChange={(e) =>
            void navigate({
              search: (p: z.infer<typeof busca>) => ({ ...p, faixa: e.target.value || undefined }),
            })
          }
          aria-label="Filtrar por faixa de risco"
          className="h-8 rounded-md border border-input bg-superficie px-2 text-xs"
        >
          <option value="">Todas as faixas</option>
          <option value="baixo">Baixo</option>
          <option value="moderado">Moderado</option>
          <option value="alto">Alto</option>
          <option value="critico">Crítico</option>
        </select>
        <select
          value={f.fazenda ?? ""}
          onChange={(e) =>
            void navigate({
              search: (p: z.infer<typeof busca>) => ({
                ...p,
                fazenda: e.target.value || undefined,
              }),
            })
          }
          aria-label="Filtrar por unidade"
          className="h-8 rounded-md border border-input bg-superficie px-2 text-xs"
        >
          <option value="">Todas as unidades</option>
          {catalogo.FAZENDAS.filter((x) => permitidas.includes(x.id)).map((x) => (
            <option key={x.id} value={x.id}>
              {x.nome}
            </option>
          ))}
        </select>
      </div>

      <Painel titulo={`Frota (${linhas.length})`} semCorpo>
        {linhas.length === 0 ? (
          <Vazio
            titulo="Nenhum equipamento encontrado"
            descricao="Ajuste os filtros para ampliar o escopo da busca."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="tabela">
              <thead>
                <tr>
                  <th>Equipamento</th>
                  <th>Tipo</th>
                  <th>Condutor</th>
                  <th>Unidade</th>
                  <th>Tendência</th>
                  <th>Último contato</th>
                  <th>Conexão</th>
                  <th>Risco</th>
                </tr>
              </thead>
              <tbody>
                {linhas.map(({ eq, est }) => (
                  <tr key={eq.id}>
                    <td>
                      <Link
                        to="/equipamentos/$id"
                        params={{ id: eq.id }}
                        className="text-primary underline-offset-4 hover:underline"
                      >
                        {eq.nome}
                      </Link>
                      <div className="text-[11px] text-muted-foreground">
                        {eq.modelo} · {eq.ano}
                      </div>
                    </td>
                    <td className="capitalize">{eq.tipo}</td>
                    <td className="text-muted-foreground">{eq.condutor}</td>
                    <td>{catalogo.FAZENDAS.find((x) => x.id === eq.fazendaId)?.nome}</td>
                    <td className="w-24">
                      {est && (
                        <MiniLinha
                          dados={est.historicoScore.slice(-14).map((h) => h.score)}
                          faixa={est.avaliacao.faixa}
                        />
                      )}
                    </td>
                    <td className="whitespace-nowrap text-muted-foreground">
                      {est ? tempoRelativo(est.ultimoContato) : "—"}
                    </td>
                    <td>{est && <SeloOnline online={est.online} />}</td>
                    <td>
                      {est && <SeloRisco faixa={est.avaliacao.faixa} score={est.avaliacao.score} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Painel>
    </Shell>
  );
}
