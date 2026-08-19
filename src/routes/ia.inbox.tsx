import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Check, X, Clock } from "lucide-react";
import { useCatalogo, useEscopo, useEstado, useMotor } from "@/app/estado";
import { Shell, Cabecalho } from "@/componentes/layout";
import { Painel, Vazio, Botao, dataHora, baixarCSV } from "@/componentes/comuns";
import { SeloIA } from "@/componentes/selos";
import type { AcaoIA } from "@/dominio/tipos";

export const Route = createFileRoute("/ia/inbox")({
  head: () => ({
    meta: [
      { title: "Inbox de ações da IA · Agro Risco" },
      {
        name: "description",
        content:
          "Fila de recomendações da IA para aceitar, rejeitar ou ignorar, com justificativa, insumos, confiança e registro em auditoria.",
      },
      { property: "og:title", content: "Inbox de ações da IA · Agro Risco" },
      {
        property: "og:description",
        content:
          "Decisões humanas sobre recomendações automáticas, sempre reversíveis e rastreáveis.",
      },
    ],
  }),
  component: Inbox,
});

const FILTROS: Array<{ id: AcaoIA["estado"] | "todas"; rotulo: string }> = [
  { id: "pendente", rotulo: "Pendentes" },
  { id: "aceita", rotulo: "Aceitas" },
  { id: "rejeitada", rotulo: "Rejeitadas" },
  { id: "ignorada", rotulo: "Ignoradas" },
  { id: "todas", rotulo: "Todas" },
];

function Inbox() {
  const estado = useEstado();
  const catalogo = useCatalogo();
  const motor = useMotor();
  const { equipamentos } = useEscopo();
  const [filtro, setFiltro] = useState<AcaoIA["estado"] | "todas">("pendente");

  const ids = new Set(equipamentos.map((e) => e.id));
  const lista = estado.acoesIA
    .filter((a) => !a.equipamentoId || ids.has(a.equipamentoId))
    .filter((a) => filtro === "todas" || a.estado === filtro);

  return (
    <Shell>
      <Cabecalho
        titulo="Inbox de ações da IA"
        descricao="Cada recomendação declara insumos, confiança e versão da lógica. Aceitar ou rejeitar é uma decisão humana registrada na trilha de auditoria e sempre reversível."
        acoes={
          <Botao
            tamanho="sm"
            onClick={() =>
              baixarCSV(
                "acoes-ia.csv",
                lista.map((a) => ({
                  id: a.id,
                  criado_em: a.criadoEm,
                  tipo: a.tipo,
                  titulo: a.titulo,
                  equipamento:
                    catalogo.EQUIPAMENTOS.find((e) => e.id === a.equipamentoId)?.nome ?? "-",
                  confianca: a.confianca,
                  estado: a.estado,
                  justificativa: a.justificativa,
                  acao_sugerida: a.acaoSugerida,
                  versao: a.versaoLogica,
                })),
              )
            }
          >
            Exportar decisões
          </Botao>
        }
      />

      <div className="mb-3 flex flex-wrap gap-1.5">
        {FILTROS.map((f) => (
          <button
            key={f.id}
            onClick={() => setFiltro(f.id)}
            className={`selo ${filtro === f.id ? "selo-ia" : "selo-neutro"}`}
          >
            {f.rotulo}
            <span className="numero ml-1">
              {f.id === "todas"
                ? estado.acoesIA.length
                : estado.acoesIA.filter((a) => a.estado === f.id).length}
            </span>
          </button>
        ))}
      </div>

      {lista.length === 0 ? (
        <Painel semCorpo>
          <Vazio
            titulo="Nada nesta fila"
            descricao="Quando a IA identificar deterioração, agrupamento de incidentes ou provável falso positivo, a recomendação aparece aqui para decisão."
          />
        </Painel>
      ) : (
        <div className="space-y-3">
          {lista.map((a) => {
            const eq = catalogo.EQUIPAMENTOS.find((e) => e.id === a.equipamentoId);
            return (
              <Painel key={a.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <SeloIA texto={a.tipo.replace("_", " ")} />
                      <span className="selo selo-neutro">
                        confiança {Math.round(a.confianca * 100)}%
                      </span>
                      {a.degradado && <span className="selo selo-degradado">dado degradado</span>}
                      <span
                        className={`selo ${a.estado === "aceita" ? "selo-baixo" : a.estado === "rejeitada" ? "selo-critico" : a.estado === "ignorada" ? "selo-neutro" : "selo-moderado"}`}
                      >
                        {a.estado}
                      </span>
                    </div>
                    <h3 className="mt-2 text-sm font-semibold">{a.titulo}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">{a.justificativa}</p>
                    <p className="mt-2 text-xs">
                      <span className="font-medium">Ação sugerida:</span> {a.acaoSugerida}
                    </p>
                    {eq && (
                      <Link
                        to="/equipamentos/$id"
                        params={{ id: eq.id }}
                        className="mt-1 inline-block text-xs text-primary hover:underline"
                      >
                        {eq.nome}
                      </Link>
                    )}
                    <details className="mt-2">
                      <summary className="cursor-pointer text-[11px] uppercase tracking-wide text-muted-foreground">
                        Insumos considerados ({a.insumos.length})
                      </summary>
                      <ul className="mt-1 space-y-0.5 text-[11px] text-muted-foreground">
                        {a.insumos.map((i, k) => (
                          <li key={k}>• {i}</li>
                        ))}
                      </ul>
                    </details>
                    <p className="mt-2 flex items-center gap-1 text-[11px] text-muted-foreground">
                      <Clock className="size-3" aria-hidden /> {dataHora(a.criadoEm)} · lógica{" "}
                      {a.versaoLogica}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col gap-1.5">
                    <Botao
                      tamanho="sm"
                      variante="primario"
                      onClick={() => motor?.decidirAcaoIA(a.id, "aceita")}
                      disabled={a.estado === "aceita"}
                    >
                      <Check className="size-3.5" aria-hidden /> Aceitar
                    </Botao>
                    <Botao
                      tamanho="sm"
                      variante="perigo"
                      onClick={() => motor?.decidirAcaoIA(a.id, "rejeitada")}
                      disabled={a.estado === "rejeitada"}
                    >
                      <X className="size-3.5" aria-hidden /> Rejeitar
                    </Botao>
                    <Botao
                      tamanho="sm"
                      variante="fantasma"
                      onClick={() => motor?.decidirAcaoIA(a.id, "ignorada")}
                    >
                      Ignorar
                    </Botao>
                  </div>
                </div>
              </Painel>
            );
          })}
        </div>
      )}
    </Shell>
  );
}
