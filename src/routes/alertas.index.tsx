import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo } from "react";
import { Download } from "lucide-react";
import { z } from "zod";
import { useCatalogo, useEscopo, useEstado, useMotor } from "@/app/estado";
import { veTudo } from "@/dominio/escopo";
import { Shell, Cabecalho } from "@/componentes/layout";
import { Painel, Vazio, Botao, baixarCSV, dataHora, tempoRelativo } from "@/componentes/comuns";
import { SeloDegradado, SeloSeveridade, SeloOrigem } from "@/componentes/selos";
import type { Alerta } from "@/dominio/tipos";
import { contextoParaTela } from "@/dominio/alertas-texto";

const busca = z.object({
  severidade: z.string().optional(),
  estado: z.string().optional(),
  fazenda: z.string().optional(),
  q: z.string().optional(),
});

export const Route = createFileRoute("/alertas/")({
  validateSearch: busca,
  head: () => ({
    meta: [
      { title: "Centro de alertas · Agro Risco" },
      {
        name: "description",
        content:
          "Triagem de alertas de risco agrícola com severidade, contexto, recomendação, reconhecimento e trilha temporal.",
      },
      { property: "og:title", content: "Centro de alertas · Agro Risco" },
      {
        property: "og:description",
        content: "Reconheça, classifique e investigue alertas de risco da frota agrícola.",
      },
    ],
  }),
  component: Alertas,
});

function Alertas() {
  const estado = useEstado();
  const motor = useMotor();
  const catalogo = useCatalogo();
  const { permitidas, equipamentos } = useEscopo();
  const navigate = useNavigate({ from: "/alertas/" });
  const filtros = Route.useSearch();

  // Uma única fila: os alertas do motor SÃO os de `alertas_campo`, carregados na
  // sessão e atualizados por Realtime. Antes havia duas tabelas na tela (uma
  // simulada em memória, outra real) — o operador tinha que saber qual olhar.
  const idsEscopo = useMemo(() => new Set(equipamentos.map((e) => e.id)), [equipamentos]);
  const fazendasPermitidas = useMemo(() => new Set(permitidas), [permitidas]);
  // Quem vê a carteira inteira (administração, analista) também vê o alerta de
  // dispositivo ainda sem equipamento nem unidade — ele não pode sumir da fila.
  // Para usuário de cliente esse alerta não é dele: sem unidade, não há como
  // atribuí-lo, e mostrá-lo era exatamente o vazamento de "alertas dos outros".
  const carteiraInteira = estado.sessao
    ? veTudo(estado.sessao.usuario, estado.sessao.origem)
    : true;

  const lista = estado.alertas
    .filter((a) => {
      const noEscopo = idsEscopo.has(a.equipamentoId) || fazendasPermitidas.has(a.fazendaId);
      return noEscopo || (carteiraInteira && (!a.equipamentoId || !a.fazendaId));
    })
    .filter((a) => !filtros.severidade || a.severidade === filtros.severidade)
    .filter((a) => !filtros.estado || a.estado === filtros.estado)
    .filter((a) => !filtros.fazenda || a.fazendaId === filtros.fazenda)
    .filter((a) => {
      if (!filtros.q) return true;
      const eq = equipamentos.find((e) => e.id === a.equipamentoId);
      return `${a.titulo} ${a.contexto} ${eq?.nome ?? ""}`
        .toLowerCase()
        .includes(filtros.q.toLowerCase());
    });

  const atualizar = (patch: Partial<z.infer<typeof busca>>) =>
    void navigate({ search: (prev: z.infer<typeof busca>) => ({ ...prev, ...patch }) });

  const grupos = new Map<string, Alerta[]>();
  if (estado.politicas.agruparAlertas) {
    for (const a of lista) {
      const chave = `${a.fazendaId}::${a.severidade}`;
      grupos.set(chave, [...(grupos.get(chave) ?? []), a]);
    }
  }

  return (
    <Shell>
      <Cabecalho
        titulo="Centro de alertas"
        descricao="Alertas abertos pela ingestão de telemetria, em tempo real. Filtros são refletidos na URL e podem ser compartilhados com a equipe."
        acoes={
          <Botao
            tamanho="sm"
            disabled={lista.length === 0}
            onClick={() =>
              baixarCSV(
                "alertas.csv",
                lista.map((a) => ({
                  id: a.id,
                  equipamento: equipamentos.find((e) => e.id === a.equipamentoId)?.nome ?? "",
                  severidade: a.severidade,
                  estado: a.estado,
                  criado_em: a.criadoEm,
                  titulo: a.titulo,
                  contexto: contextoParaTela(a.contexto),
                  recomendacao: a.recomendacao,
                  origem: a.origem,
                  degradado: a.degradado,
                })),
              )
            }
          >
            <Download className="size-3.5" /> Exportar CSV
          </Botao>
        }
      />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input
          value={filtros.q ?? ""}
          onChange={(e) => atualizar({ q: e.target.value || undefined })}
          placeholder="Buscar por equipamento, título ou contexto"
          className="h-8 min-w-[260px] flex-1 rounded-md border border-input bg-superficie px-3 text-xs"
          aria-label="Buscar alertas"
        />
        <select
          value={filtros.severidade ?? ""}
          onChange={(e) => atualizar({ severidade: e.target.value || undefined })}
          className="h-8 rounded-md border border-input bg-superficie px-2 text-xs"
          aria-label="Filtrar por severidade"
        >
          <option value="">Todas as severidades</option>
          <option value="critico">Crítico</option>
          <option value="alto">Alto</option>
          <option value="atencao">Atenção</option>
          <option value="info">Informativo</option>
        </select>
        <select
          value={filtros.estado ?? ""}
          onChange={(e) => atualizar({ estado: e.target.value || undefined })}
          className="h-8 rounded-md border border-input bg-superficie px-2 text-xs"
          aria-label="Filtrar por estado"
        >
          <option value="">Todos os estados</option>
          <option value="novo">Novo</option>
          <option value="reconhecido">Reconhecido</option>
          <option value="em_tratativa">Em tratativa</option>
          <option value="resolvido">Resolvido</option>
          <option value="descartado">Descartado</option>
        </select>
        <select
          value={filtros.fazenda ?? ""}
          onChange={(e) => atualizar({ fazenda: e.target.value || undefined })}
          className="h-8 rounded-md border border-input bg-superficie px-2 text-xs"
          aria-label="Filtrar por fazenda"
        >
          <option value="">Todas as unidades</option>
          {catalogo.FAZENDAS.filter((f) => permitidas.includes(f.id)).map((f) => (
            <option key={f.id} value={f.id}>
              {f.nome}
            </option>
          ))}
        </select>
        <span className="numero selo selo-neutro">{lista.length} alerta(s)</span>
      </div>

      {estado.politicas.agruparAlertas && grupos.size > 0 && (
        <Painel titulo="Agrupamento por unidade e severidade" className="mb-4">
          <div className="flex flex-wrap gap-2">
            {[...grupos.entries()].map(([chave, itens]) => {
              const [fid, sev] = chave.split("::");
              const faz = catalogo.FAZENDAS.find((f) => f.id === fid);
              return (
                <span key={chave} className="selo selo-neutro">
                  {faz?.nome ?? "sem unidade"} · {sev} ·{" "}
                  <span className="numero">{itens.length}</span>
                </span>
              );
            })}
          </div>
        </Painel>
      )}

      <Painel titulo="Alertas" semCorpo>
        {lista.length === 0 ? (
          <Vazio
            titulo={
              estado.alertas.length
                ? "Nenhum alerta corresponde aos filtros"
                : "Nenhum alerta aberto"
            }
            descricao={
              estado.alertas.length
                ? "Ajuste a busca ou limpe os filtros."
                : "Assim que um rastreador provisionado enviar telemetria de risco alto ou crítico, o alerta aparece aqui — em tempo real, sem recarregar a página."
            }
            acao={
              estado.alertas.length ? (
                <Botao tamanho="sm" onClick={() => void navigate({ search: {} })}>
                  Limpar filtros
                </Botao>
              ) : (
                <Link to="/provisionamento" className="selo selo-neutro">
                  Provisionar rastreador
                </Link>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="tabela">
              <thead>
                <tr>
                  <th>Severidade</th>
                  <th>Alerta</th>
                  <th>Equipamento</th>
                  <th>Contexto</th>
                  <th>Recomendação</th>
                  <th>Criado</th>
                  <th>Origem</th>
                  <th>Estado</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((a) => {
                  const eq = equipamentos.find((e) => e.id === a.equipamentoId);
                  return (
                    <tr key={a.id} className={a.degradado ? "faixa-simulada" : undefined}>
                      <td>
                        <SeloSeveridade s={a.severidade} />
                      </td>
                      <td className="max-w-[260px]">
                        <Link
                          to="/alertas/$id"
                          params={{ id: a.id }}
                          className="text-primary underline-offset-4 hover:underline"
                        >
                          {a.titulo}
                        </Link>
                        {a.degradado && (
                          <div className="mt-1">
                            <SeloDegradado />
                          </div>
                        )}
                      </td>
                      <td>{eq?.nome ?? a.equipamentoId ?? "—"}</td>
                      <td
                        className="max-w-[320px] truncate text-muted-foreground"
                        title={contextoParaTela(a.contexto)}
                      >
                        {contextoParaTela(a.contexto)}
                      </td>
                      <td className="max-w-[220px] truncate">{a.recomendacao}</td>
                      <td
                        className="whitespace-nowrap text-muted-foreground"
                        title={dataHora(a.criadoEm)}
                      >
                        {tempoRelativo(a.criadoEm)}
                      </td>
                      <td>
                        <SeloOrigem origem={a.origem} />
                      </td>
                      <td>
                        <span className="selo selo-neutro">{a.estado}</span>
                      </td>
                      <td>
                        <div className="flex gap-1">
                          {a.estado === "novo" && (
                            <Botao
                              tamanho="sm"
                              onClick={() =>
                                void motor?.atualizarAlerta(
                                  a.id,
                                  { estado: "reconhecido" },
                                  "Alerta reconhecido",
                                )
                              }
                            >
                              Reconhecer
                            </Botao>
                          )}
                          <Botao
                            tamanho="sm"
                            variante="fantasma"
                            onClick={() =>
                              void motor?.atualizarAlerta(
                                a.id,
                                { estado: "descartado", classificacao: "falso_positivo" },
                                "Classificado como falso positivo",
                              )
                            }
                          >
                            Falso positivo
                          </Botao>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Painel>
    </Shell>
  );
}
