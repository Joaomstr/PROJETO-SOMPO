import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowLeft, Power, ShieldQuestion } from "lucide-react";
import { useCatalogo, useEstado, useMotor } from "@/app/estado";
import { Shell, Cabecalho } from "@/componentes/layout";
import { Painel, Botao, Vazio, dataHora, tempoRelativo } from "@/componentes/comuns";
import { SeloDegradado, SeloRisco, SeloSeveridade } from "@/componentes/selos";
import { GraficoDrivers } from "@/componentes/graficos";
import { contextoParaTela } from "@/dominio/alertas-texto";

export const Route = createFileRoute("/alertas/$id")({
  head: () => ({
    meta: [
      { title: "Detalhe do alerta · Agro Risco" },
      {
        name: "description",
        content:
          "Contexto completo do alerta: fatores de risco, recomendação, histórico de tratativa e trilha de auditoria.",
      },
      { property: "og:title", content: "Detalhe do alerta · Agro Risco" },
      {
        property: "og:description",
        content: "Investigue um alerta de risco agrícola e registre a tratativa.",
      },
    ],
  }),
  component: DetalheAlerta,
  notFoundComponent: () => (
    <Shell>
      <Vazio
        titulo="Alerta não encontrado"
        descricao="O identificador informado não existe no escopo atual."
        acao={
          <Link to="/alertas" className="selo selo-neutro">
            Voltar ao centro de alertas
          </Link>
        }
      />
    </Shell>
  ),
});

function DetalheAlerta() {
  const { id } = Route.useParams();
  const estado = useEstado();
  const catalogo = useCatalogo();
  const motor = useMotor();
  /** Prévia do desligamento remoto: o comando ainda não chega à máquina. */
  const [desligamento, setDesligamento] = useState<string | null>(null);
  const alerta = estado.alertas.find((a) => a.id === id);
  if (!alerta && estado.pronto) throw notFound();
  if (!alerta)
    return (
      <Shell>
        <Cabecalho titulo="Carregando alerta…" />
      </Shell>
    );

  const eq = catalogo.EQUIPAMENTOS.find((e) => e.id === alerta.equipamentoId);
  const est = estado.estados.find((e) => e.equipamentoId === alerta.equipamentoId);
  const trilha = estado.auditoria.filter((r) => r.entidadeId === alerta.id).slice(0, 20);

  return (
    <Shell>
      <Cabecalho
        titulo={alerta.titulo}
        descricao={`Alerta gerado ${tempoRelativo(alerta.criadoEm)} a partir de ${alerta.origem}.`}
        acoes={
          <>
            <Link to="/alertas" className="selo selo-neutro">
              <ArrowLeft className="size-3" /> Voltar
            </Link>
            {eq && (
              <Link to="/equipamentos/$id" params={{ id: eq.id }} className="selo selo-neutro">
                Abrir equipamento
              </Link>
            )}
          </>
        }
      />

      <div className="grade-12">
        <div className="col-span-12 space-y-4 lg:col-span-8">
          <Painel titulo="Contexto do alerta">
            <div className="mb-3 flex flex-wrap gap-1.5">
              <SeloSeveridade s={alerta.severidade} />
              <span className="selo selo-neutro">{alerta.estado}</span>
              <span className="selo selo-neutro numero">{dataHora(alerta.criadoEm)}</span>
              {alerta.degradado && <SeloDegradado />}
              {est && <SeloRisco faixa={est.avaliacao.faixa} score={est.avaliacao.score} />}
            </div>
            <p className="text-sm leading-relaxed">{contextoParaTela(alerta.contexto)}</p>
            <div className="mt-3 rounded-md border border-linha bg-superficie-alta p-3">
              <p className="text-xs font-semibold text-muted-foreground">
                Recomendação operacional
              </p>
              <p className="mt-1 text-sm">{alerta.recomendacao}</p>
            </div>
          </Painel>

          {est && (
            <Painel
              titulo="Por que este score"
              acoes={<span className="selo selo-neutro numero">{est.avaliacao.versaoModelo}</span>}
            >
              <GraficoDrivers drivers={est.avaliacao.drivers} />
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                {est.avaliacao.recomendacao.detalheOperacional}
              </p>
            </Painel>
          )}

          <Painel titulo="Trilha de auditoria deste alerta" semCorpo>
            {trilha.length === 0 ? (
              <Vazio
                titulo="Sem registros ainda"
                descricao="Ações de reconhecimento e tratativa aparecerão aqui."
              />
            ) : (
              <ol className="divide-y divide-linha/60">
                {trilha.map((r) => (
                  <li key={r.id} className="px-3 py-2">
                    <p className="text-xs">{r.resumo}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground numero">
                      {dataHora(r.em)} · {r.ator} · {r.tipo}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </Painel>
        </div>

        <div className="col-span-12 space-y-4 lg:col-span-4">
          {(alerta.eixo === "perimetro" || alerta.eixo === "area_protegida") && (
            <Painel
              titulo={
                <span className="flex items-center gap-1.5">
                  <ShieldQuestion className="size-3.5 text-primary" aria-hidden /> É você?
                </span>
              }
            >
              <p className="text-xs leading-relaxed text-muted-foreground">
                {alerta.eixo === "perimetro"
                  ? "A máquina saiu do perímetro do imóvel. A pergunta que o gestor recebe no WhatsApp é a mesma daqui: é você ou sua equipe movendo esta máquina?"
                  : "A máquina entrou em área protegida do imóvel (Reserva Legal ou APP). Esta máquina devia estar aí?"}
              </p>
              <div className="mt-3 flex flex-col gap-2">
                <Botao
                  onClick={() =>
                    void motor?.atualizarAlerta(
                      alerta.id,
                      { estado: "resolvido", classificacao: "falso_positivo" },
                      "Gestor confirmou: movimentação autorizada",
                    )
                  }
                >
                  Sim, foi autorizado
                </Botao>
                <Botao
                  variante="perigo"
                  onClick={() =>
                    void motor?.atualizarAlerta(
                      alerta.id,
                      { estado: "em_tratativa", classificacao: "procedente" },
                      alerta.eixo === "perimetro"
                        ? "Gestor NÃO reconheceu a saída: tratar como possível furto"
                        : "Gestor NÃO reconheceu a entrada na área protegida",
                    )
                  }
                >
                  Não, ninguém da equipe está com ela
                </Botao>
                <Botao
                  variante="fantasma"
                  onClick={() =>
                    setDesligamento(
                      "Prévia: o desligamento remoto ainda não chega à máquina. A próxima revisão da SAM-001 recebe o comando de corte de ignição pelo mesmo canal da telemetria; nesta versão, nada foi enviado.",
                    )
                  }
                  titulo="Prévia da função: nesta versão o comando não é enviado à máquina"
                >
                  <Power className="size-3.5" aria-hidden /> Desligar o trator
                </Botao>
                {desligamento && (
                  <p className="rounded-md border border-risco-moderado/40 bg-risco-moderado-fraco px-2 py-1.5 text-[11px] text-risco-moderado">
                    {desligamento}
                  </p>
                )}
              </div>
            </Painel>
          )}

          <Painel titulo="Tratativa">
            <div className="flex flex-col gap-2">
              <Botao
                variante="primario"
                onClick={() =>
                  void motor?.atualizarAlerta(
                    alerta.id,
                    { estado: "reconhecido" },
                    "Alerta reconhecido",
                  )
                }
              >
                Reconhecer alerta
              </Botao>
              <Botao
                onClick={() =>
                  void motor?.atualizarAlerta(
                    alerta.id,
                    { estado: "em_tratativa" },
                    "Alerta movido para tratativa",
                  )
                }
              >
                Marcar em tratativa
              </Botao>
              <Botao
                onClick={() =>
                  void motor?.atualizarAlerta(
                    alerta.id,
                    { estado: "resolvido", classificacao: "procedente" },
                    "Alerta resolvido como procedente",
                  )
                }
              >
                Resolver como procedente
              </Botao>
              <Botao
                variante="fantasma"
                onClick={() =>
                  void motor?.atualizarAlerta(
                    alerta.id,
                    { estado: "descartado", classificacao: "falso_positivo" },
                    "Alerta classificado como falso positivo",
                  )
                }
              >
                Classificar como falso positivo
              </Botao>
            </div>
            <p className="mt-3 text-[11px] text-muted-foreground">
              Toda decisão registra ator, horário e justificativa na trilha de auditoria — inclusive
              rejeições de sugestões da IA.
            </p>
          </Painel>

          {eq && (
            <Painel titulo="Equipamento e responsáveis">
              <dl className="space-y-1.5 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">Equipamento</dt>
                  <dd>{eq.nome}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">Condutor</dt>
                  <dd>{eq.condutor}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">Fazenda</dt>
                  <dd>{catalogo.FAZENDAS.find((f) => f.id === eq.fazendaId)?.nome ?? "—"}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">Dispositivo</dt>
                  <dd className="numero">
                    {catalogo.DISPOSITIVOS.find((d) => d.equipamentoId === eq.id)?.deviceId ?? "—"}
                  </dd>
                </div>
              </dl>
            </Painel>
          )}
        </div>
      </div>
    </Shell>
  );
}
