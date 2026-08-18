import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { z } from "zod";
import { useEstado, useMotor } from "@/app/estado";
import { catalogo } from "@/dominio/motor";
import { Shell, Cabecalho } from "@/componentes/layout";
import { Painel, Vazio, Botao, baixarCSV, dataHora, tempoRelativo } from "@/componentes/comuns";
import { SeloDegradado, SeloSeveridade, SeloOrigem } from "@/componentes/selos";
import { RailIA } from "@/componentes/rail-ia";
import { listarAlertasReais, atualizarAlertaReal } from "@/dominio/alertas.functions";
import type { Alerta } from "@/dominio/tipos";

type AlertaReal = Awaited<ReturnType<typeof listarAlertasReais>>[number];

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
  const navigate = useNavigate({ from: "/alertas/" });
  const filtros = Route.useSearch();

  const [alertasReais, setAlertasReais] = useState<AlertaReal[]>([]);
  const [carregandoReais, setCarregandoReais] = useState(true);
  const [erroReais, setErroReais] = useState<string | null>(null);
  const [atualizandoReal, setAtualizandoReal] = useState<string | null>(null);

  const carregarAlertasReais = async () => {
    try {
      setAlertasReais(await listarAlertasReais({ data: { limite: 100 } }));
      setErroReais(null);
    } catch (e) {
      setErroReais(e instanceof Error ? e.message : "Falha ao carregar alertas reais.");
    } finally {
      setCarregandoReais(false);
    }
  };

  useEffect(() => {
    void carregarAlertasReais();
    const t = setInterval(() => void carregarAlertasReais(), 30000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const marcarAlertaReal = async (
    id: string,
    estadoNovo: string,
    classificacao?: string | null,
  ) => {
    setAtualizandoReal(id);
    try {
      await atualizarAlertaReal({ data: { id, estado: estadoNovo, classificacao } });
      await carregarAlertasReais();
    } catch (e) {
      setErroReais(e instanceof Error ? e.message : "Falha ao atualizar alerta.");
    } finally {
      setAtualizandoReal(null);
    }
  };

  const permitidas = estado.sessao?.usuario.fazendasPermitidas ?? [];
  const escopo = useMemo(
    () => catalogo.EQUIPAMENTOS.filter((e) => permitidas.includes(e.fazendaId)),
    [permitidas],
  );
  const ids = new Set(escopo.map((e) => e.id));

  const lista = estado.alertas
    .filter((a) => ids.has(a.equipamentoId))
    .filter((a) => !filtros.severidade || a.severidade === filtros.severidade)
    .filter((a) => !filtros.estado || a.estado === filtros.estado)
    .filter((a) => !filtros.fazenda || a.fazendaId === filtros.fazenda)
    .filter((a) => {
      if (!filtros.q) return true;
      const eq = catalogo.EQUIPAMENTOS.find((e) => e.id === a.equipamentoId);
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
    <Shell rail={<RailIA />}>
      <Cabecalho
        titulo="Centro de alertas"
        descricao="Filtros são refletidos na URL e podem ser compartilhados com a equipe. Alertas correlatos são agrupados por fazenda e severidade quando a política de agrupamento está ativa."
        acoes={
          <Botao
            tamanho="sm"
            onClick={() =>
              baixarCSV(
                "alertas.csv",
                lista.map((a) => ({
                  id: a.id,
                  equipamento: catalogo.EQUIPAMENTOS.find((e) => e.id === a.equipamentoId)?.nome,
                  severidade: a.severidade,
                  estado: a.estado,
                  criado_em: a.criadoEm,
                  titulo: a.titulo,
                  contexto: a.contexto,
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
                  {faz?.nome} · {sev} · <span className="numero">{itens.length}</span>
                </span>
              );
            })}
          </div>
        </Painel>
      )}

      <Painel titulo="Alertas" semCorpo>
        {lista.length === 0 ? (
          <Vazio
            titulo="Nenhum alerta corresponde aos filtros"
            descricao="Ajuste a busca ou limpe os filtros. Se nenhum alerta existir, a operação está dentro dos limiares configurados."
            acao={
              <Botao tamanho="sm" onClick={() => void navigate({ search: {} })}>
                Limpar filtros
              </Botao>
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
                  <th>Estado</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((a) => {
                  const eq = catalogo.EQUIPAMENTOS.find((e) => e.id === a.equipamentoId);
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
                      <td>{eq?.nome}</td>
                      <td
                        className="max-w-[320px] truncate text-muted-foreground"
                        title={a.contexto}
                      >
                        {a.contexto}
                      </td>
                      <td className="max-w-[220px] truncate">{a.recomendacao}</td>
                      <td
                        className="whitespace-nowrap text-muted-foreground"
                        title={dataHora(a.criadoEm)}
                      >
                        {tempoRelativo(a.criadoEm)}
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
                                motor?.atualizarAlerta(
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
                              motor?.atualizarAlerta(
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

      <div className="mt-4">
        <Painel
          titulo="Alertas reais recebidos de campo"
          semCorpo
          acoes={
            carregandoReais ? undefined : (
              <span className="numero selo selo-baixo">{alertasReais.length}</span>
            )
          }
        >
          {erroReais && (
            <p className="m-3 rounded-md border border-risco-critico/40 bg-risco-critico-fraco px-3 py-2 text-xs text-risco-critico">
              {erroReais}
            </p>
          )}
          {carregandoReais ? (
            <p className="p-4 text-sm text-muted-foreground">Carregando…</p>
          ) : alertasReais.length === 0 ? (
            <Vazio
              titulo="Nenhum alerta real ainda"
              descricao="Assim que um rastreador provisionado enviar telemetria de risco alto ou crítico para /api/public/telemetria, o alerta aparece aqui — em tempo real, se você estiver com o app aberto."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="tabela">
                <thead>
                  <tr>
                    <th>Severidade</th>
                    <th>Título</th>
                    <th>Dispositivo</th>
                    <th>Contexto</th>
                    <th>Criado</th>
                    <th>Origem</th>
                    <th>Estado</th>
                    <th>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {alertasReais.map((a) => (
                    <tr key={a.id} className={a.degradado ? "faixa-simulada" : undefined}>
                      <td>
                        <SeloSeveridade s={a.severidade as Alerta["severidade"]} />
                      </td>
                      <td className="max-w-[220px] truncate" title={a.titulo}>
                        {a.titulo}
                      </td>
                      <td className="numero">{a.device_id}</td>
                      <td
                        className="max-w-[280px] truncate text-muted-foreground"
                        title={a.contexto}
                      >
                        {a.contexto}
                      </td>
                      <td
                        className="whitespace-nowrap text-muted-foreground"
                        title={dataHora(a.criado_em)}
                      >
                        {tempoRelativo(a.criado_em)}
                      </td>
                      <td>
                        <SeloOrigem origem="real" />
                      </td>
                      <td>
                        <span className="selo selo-neutro">{a.estado}</span>
                      </td>
                      <td>
                        <div className="flex gap-1">
                          {a.estado === "novo" && (
                            <Botao
                              tamanho="sm"
                              disabled={atualizandoReal === a.id}
                              onClick={() => void marcarAlertaReal(a.id, "reconhecido")}
                            >
                              Reconhecer
                            </Botao>
                          )}
                          <Botao
                            tamanho="sm"
                            variante="fantasma"
                            disabled={atualizandoReal === a.id}
                            onClick={() =>
                              void marcarAlertaReal(a.id, "descartado", "falso_positivo")
                            }
                          >
                            Falso positivo
                          </Botao>
                        </div>
                      </td>
                    </tr>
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
