import { createFileRoute } from "@tanstack/react-router";
import { Fragment, useState } from "react";
import { useEstado } from "@/app/estado";
import { Shell, Cabecalho } from "@/componentes/layout";
import { Painel, Vazio, Botao, baixarCSV, dataHora } from "@/componentes/comuns";
import { SeloOrigem } from "@/componentes/selos";
import type { RegistroAuditoria } from "@/dominio/tipos";

export const Route = createFileRoute("/auditoria")({
  head: () => ({
    meta: [
      { title: "Trilha de auditoria · Agro Risco" },
      {
        name: "description",
        content:
          "Registro imutável de inferências, alertas, decisões da IA, ações humanas e mudanças de configuração, com insumos, saídas e versão do modelo.",
      },
      { property: "og:title", content: "Trilha de auditoria · Agro Risco" },
      {
        property: "og:description",
        content: "Rastreabilidade completa de cada decisão automática e humana da plataforma.",
      },
    ],
  }),
  component: Auditoria,
});

const TIPOS: Array<RegistroAuditoria["tipo"] | "todos"> = [
  "todos",
  "inferencia",
  "alerta",
  "acao_ia",
  "acao_usuario",
  "config",
  "simulacao",
  "ingestao",
];

function Auditoria() {
  const estado = useEstado();
  const [tipo, setTipo] = useState<RegistroAuditoria["tipo"] | "todos">("todos");
  const [q, setQ] = useState("");
  const [aberto, setAberto] = useState<string | null>(null);

  const lista = estado.auditoria
    .filter((r) => tipo === "todos" || r.tipo === tipo)
    .filter(
      (r) => !q || `${r.resumo} ${r.entidadeId} ${r.ator}`.toLowerCase().includes(q.toLowerCase()),
    )
    .slice(0, 400);

  return (
    <Shell>
      <Cabecalho
        titulo="Trilha de auditoria"
        descricao="Cada linha é idempotente: o mesmo evento nunca gera dois registros. Insumos e saídas ficam disponíveis para reconstrução da decisão, exigência do requisito de rastreabilidade do desafio."
        acoes={
          <Botao
            tamanho="sm"
            onClick={() =>
              baixarCSV(
                "auditoria.csv",
                lista.map((r) => ({
                  em: r.em,
                  ator: r.ator,
                  perfil: r.perfil,
                  tipo: r.tipo,
                  entidade: r.entidade,
                  entidade_id: r.entidadeId,
                  resumo: r.resumo,
                  origem: r.origem,
                  dados_sinteticos: r.dadosSinteticos,
                  versao_modelo: r.versaoModelo ?? "",
                  chave: r.chave,
                })),
              )
            }
          >
            Exportar trilha
          </Botao>
        }
      />

      <Painel>
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por resumo, entidade ou ator"
            className="h-8 min-w-56 flex-1 rounded-md border border-input bg-superficie px-2 text-xs"
          />
          <div className="flex flex-wrap gap-1">
            {TIPOS.map((t) => (
              <button
                key={t}
                onClick={() => setTipo(t)}
                className={`selo ${tipo === t ? "selo-ia" : "selo-neutro"}`}
              >
                {t.replace("_", " ")}
              </button>
            ))}
          </div>
        </div>
      </Painel>

      <div className="mt-3">
        <Painel semCorpo>
          {lista.length === 0 ? (
            <Vazio
              titulo="Nenhum registro"
              descricao="Ajuste os filtros ou aguarde o próximo ciclo de inferência."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-linha text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">Quando</th>
                    <th className="px-3 py-2">Tipo</th>
                    <th className="px-3 py-2">Ator</th>
                    <th className="px-3 py-2">Resumo</th>
                    <th className="px-3 py-2">Origem</th>
                    <th className="px-3 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-linha/60">
                  {lista.map((r) => (
                    <Fragment key={r.id}>
                      <tr className="hover:bg-superficie-alta/60">
                        <td className="numero whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">
                          {dataHora(r.em)}
                        </td>
                        <td className="px-3 py-2">
                          <span className="selo selo-neutro">{r.tipo.replace("_", " ")}</span>
                        </td>
                        <td className="px-3 py-2 text-xs">
                          {r.ator} <span className="text-muted-foreground">({r.perfil})</span>
                        </td>
                        <td className="max-w-md px-3 py-2 text-xs">{r.resumo}</td>
                        <td className="px-3 py-2">
                          <SeloOrigem origem={r.origem} />
                        </td>
                        <td className="px-3 py-2 text-right">
                          <Botao
                            tamanho="sm"
                            variante="fantasma"
                            onClick={() => setAberto(aberto === r.id ? null : r.id)}
                          >
                            {aberto === r.id ? "Fechar" : "Detalhes"}
                          </Botao>
                        </td>
                      </tr>
                      {aberto === r.id && (
                        <tr className="bg-superficie">
                          <td colSpan={6} className="px-3 py-3">
                            <dl className="grid grid-cols-1 gap-3 text-xs md:grid-cols-2">
                              <div>
                                <dt className="mb-1 uppercase tracking-wide text-muted-foreground">
                                  Insumos
                                </dt>
                                <pre className="numero max-h-52 overflow-auto rounded border border-linha bg-background p-2 text-[11px]">
                                  {JSON.stringify(r.insumos ?? {}, null, 2)}
                                </pre>
                              </div>
                              <div>
                                <dt className="mb-1 uppercase tracking-wide text-muted-foreground">
                                  Saídas
                                </dt>
                                <pre className="numero max-h-52 overflow-auto rounded border border-linha bg-background p-2 text-[11px]">
                                  {JSON.stringify(r.saidas ?? {}, null, 2)}
                                </pre>
                              </div>
                            </dl>
                            <p className="mt-2 text-[11px] text-muted-foreground">
                              Entidade {r.entidade}:{r.entidadeId} · modelo{" "}
                              {r.versaoModelo ?? "n/a"} · chave de idempotência{" "}
                              <span className="numero">{r.chave}</span>
                            </p>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Painel>
      </div>
    </Shell>
  );
}
