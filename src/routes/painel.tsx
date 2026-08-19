import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Activity, AlertTriangle, Bot, Gauge, Signal, Sparkles, TriangleAlert } from "lucide-react";
import { useCatalogo, useEscopo, useEstado } from "@/app/estado";
import { priorizar } from "@/dominio/ia";
import { Shell, Cabecalho } from "@/componentes/layout";
import { KPI, Painel, Vazio, EsqueletoPainel, Botao, tempoRelativo } from "@/componentes/comuns";
import { SeloRisco, SeloIA, SeloDegradado, SeloOnline } from "@/componentes/selos";
import { EstadoInicial } from "@/componentes/estado-inicial";
import { MapaOperacional } from "@/componentes/mapa";
import { MiniLinha } from "@/componentes/graficos";
import { RailIA } from "@/componentes/rail-ia";
import { gerarResumoIA, type ResultadoIA } from "@/dominio/ia.functions";

export const Route = createFileRoute("/painel")({
  head: () => ({
    meta: [
      { title: "Dashboard operacional · Agro Risco" },
      {
        name: "description",
        content:
          "Visão executiva da frota agrícola: críticos agora, alertas não reconhecidos, dispositivos offline, score médio e recomendações proativas da IA.",
      },
      { property: "og:title", content: "Dashboard operacional · Agro Risco" },
      {
        property: "og:description",
        content:
          "Priorização de risco da frota agrícola com mapa, alertas e inteligência operacional.",
      },
    ],
  }),
  component: Painel_,
});

function Painel_() {
  const estado = useEstado();
  const catalogo = useCatalogo();
  const { permitidas, equipamentos } = useEscopo();
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [resumoIA, setResumoIA] = useState<ResultadoIA | null>(null);
  const [gerandoIA, setGerandoIA] = useState(false);

  const ids = useMemo(() => new Set(equipamentos.map((e) => e.id)), [equipamentos]);
  const estados = estado.estados.filter((e) => ids.has(e.equipamentoId));
  const alertas = estado.alertas.filter((a) => ids.has(a.equipamentoId));
  const fazendas = catalogo.FAZENDAS.filter((f) => permitidas.includes(f.id));

  const criticos = estados.filter((e) => e.avaliacao.faixa === "critico");
  const atencao = estados.filter(
    (e) => e.avaliacao.faixa === "alto" || e.avaliacao.faixa === "moderado",
  );
  const naoReconhecidos = alertas.filter((a) => a.estado === "novo");
  const offline = estados.filter((e) => !e.online);
  const media = estados.length
    ? Number((estados.reduce((a, e) => a + e.avaliacao.score, 0) / estados.length).toFixed(1))
    : 0;
  const integOk = estado.integracoes.filter((i) => i.status === "ok").length;
  const prioridade = priorizar(estados, equipamentos, alertas);

  if (!estado.pronto && estado.carregando) {
    return (
      <Shell>
        <Cabecalho
          titulo="Dashboard operacional"
          descricao="Carregando frota, telemetria e alertas do banco…"
        />
        <div className="grade-12">
          <div className="col-span-12 painel">
            <EsqueletoPainel linhas={4} />
          </div>
          <div className="col-span-12 painel lg:col-span-8">
            <EsqueletoPainel linhas={8} />
          </div>
          <div className="col-span-12 painel lg:col-span-4">
            <EsqueletoPainel linhas={8} />
          </div>
        </div>
      </Shell>
    );
  }

  // Portal recém-instalado: em vez de um dashboard de zeros sem explicação,
  // mostra exatamente o que falta configurar e o caminho de cada passo.
  if (!estados.length) {
    return (
      <Shell>
        <Cabecalho
          titulo="Dashboard operacional"
          descricao="Nenhuma telemetria recebida ainda — o painel liga sozinho assim que o primeiro pacote chegar."
        />
        <EstadoInicial />
      </Shell>
    );
  }

  return (
    <Shell rail={<RailIA />}>
      <Cabecalho
        titulo="Dashboard operacional"
        descricao="Primeira dobra com visão executiva da frota. Ordenação por risco, mapa com corpos d'água e recomendações proativas da IA no rail à direita."
        acoes={
          <>
            <Link to="/mapa" className="selo selo-neutro">
              Abrir mapa completo
            </Link>
            <Link to="/alertas" className="selo selo-neutro">
              Ver alertas
            </Link>
          </>
        }
      />

      {/* Faixa de KPIs — legível à distância */}
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KPI
          rotulo="Críticos agora"
          valor={criticos.length}
          tom="critico"
          icone={<TriangleAlert className="size-4 text-risco-critico" />}
          detalhe="Faixa crítica no último ciclo"
        />
        <KPI
          rotulo="Em atenção"
          valor={atencao.length}
          tom="moderado"
          icone={<AlertTriangle className="size-4 text-risco-moderado" />}
          detalhe="Moderado + alto"
        />
        <KPI
          rotulo="Alertas não reconhecidos"
          valor={naoReconhecidos.length}
          tom="alto"
          icone={<AlertTriangle className="size-4 text-risco-alto" />}
          detalhe="Aguardando triagem"
        />
        <KPI
          rotulo="Dispositivos offline"
          valor={offline.length}
          tom={offline.length ? "alto" : "baixo"}
          icone={<Signal className="size-4 text-muted-foreground" />}
          detalhe="Sem telemetria no ciclo"
        />
        <KPI
          rotulo="Score médio da frota"
          valor={media}
          tom={media >= 60 ? "alto" : media >= 35 ? "moderado" : "baixo"}
          icone={<Gauge className="size-4 text-muted-foreground" />}
          detalhe={`${estados.length} máquina(s) reportando`}
        />
        <KPI
          rotulo="Saúde das integrações"
          valor={`${integOk}/${estado.integracoes.length}`}
          tom={integOk === estado.integracoes.length ? "baixo" : "moderado"}
          icone={<Activity className="size-4 text-muted-foreground" />}
          detalhe="Fontes externas em cache"
        />
      </div>

      <div className="grade-12">
        {/* Coluna esquerda: priorização */}
        <div className="col-span-12 space-y-4 xl:col-span-4">
          <Painel
            titulo="Lista priorizada por risco"
            semCorpo
            acoes={<SeloIA texto="Ordenada pela IA" />}
          >
            <div className="max-h-[420px] overflow-y-auto">
              {prioridade.length === 0 ? (
                <Vazio
                  titulo="Nenhum equipamento no escopo"
                  descricao="Selecione outra unidade ou verifique as permissões do perfil."
                />
              ) : (
                prioridade.slice(0, 12).map((p) => {
                  const eq = equipamentos.find((x) => x.id === p.equipamentoId)!;
                  const est = estados.find((x) => x.equipamentoId === p.equipamentoId)!;
                  return (
                    <Link
                      key={p.equipamentoId}
                      to="/equipamentos/$id"
                      params={{ id: eq.id }}
                      className="flex items-center gap-3 border-b border-linha/60 px-3 py-2 transition-colors hover:bg-superficie-alta"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{eq.nome}</p>
                        <p className="truncate text-[11px] text-muted-foreground">{p.motivo}</p>
                      </div>
                      <div className="w-16 shrink-0">
                        <MiniLinha dados={est.historicoScore.slice(-12).map((h) => h.score)} />
                      </div>
                      <SeloRisco faixa={est.avaliacao.faixa} score={est.avaliacao.score} />
                    </Link>
                  );
                })
              )}
            </div>
          </Painel>

          <Painel titulo="Alertas mais recentes" semCorpo>
            <div className="max-h-72 overflow-y-auto">
              {alertas.length === 0 ? (
                <Vazio
                  titulo="Sem alertas no período"
                  descricao="Nenhuma condição ultrapassou os limiares configurados."
                />
              ) : (
                alertas.slice(0, 8).map((a) => (
                  <Link
                    key={a.id}
                    to="/alertas/$id"
                    params={{ id: a.id }}
                    className="block border-b border-linha/60 px-3 py-2 transition-colors hover:bg-superficie-alta"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm">{a.titulo}</p>
                      <span className="shrink-0 text-[11px] text-muted-foreground">
                        {tempoRelativo(a.criadoEm)}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <SeloRisco
                        faixa={
                          a.severidade === "critico"
                            ? "critico"
                            : a.severidade === "alto"
                              ? "alto"
                              : "moderado"
                        }
                      />
                      {a.degradado && <SeloDegradado />}
                      {a.estado !== "novo" && <span className="selo selo-neutro">{a.estado}</span>}
                    </div>
                  </Link>
                ))
              )}
            </div>
          </Painel>
        </div>

        {/* Área central: mapa */}
        <div className="col-span-12 space-y-4 xl:col-span-8">
          <Painel
            titulo="Mapa da frota com corpos d'água e camada de risco"
            semCorpo
            acoes={
              <div className="flex items-center gap-2">
                {selecionado && (
                  <Link
                    to="/equipamentos/$id"
                    params={{ id: selecionado }}
                    className="selo selo-neutro"
                  >
                    Abrir selecionado
                  </Link>
                )}
                <Link to="/mapa" className="selo selo-neutro">
                  Expandir
                </Link>
              </div>
            }
          >
            <MapaOperacional
              fazendas={fazendas}
              equipamentos={equipamentos}
              estados={estados}
              selecionado={selecionado}
              aoSelecionar={setSelecionado}
              altura={420}
              tileUrl={estado.configMapa.tileUrl}
              atribuicao={estado.configMapa.atribuicao}
            />
          </Painel>

          <Painel titulo="Top equipamentos críticos" semCorpo>
            {criticos.length === 0 ? (
              <Vazio
                titulo="Nenhum equipamento em faixa crítica"
                descricao="A operação segue sem exposição imediata. A IA continua monitorando deterioração antes do limiar."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="tabela">
                  <thead>
                    <tr>
                      <th>Equipamento</th>
                      <th>Condutor</th>
                      <th>Driver dominante</th>
                      <th>Água</th>
                      <th>Solo</th>
                      <th>Recomendação</th>
                      <th>Estado</th>
                      <th>Score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {criticos.map((e) => {
                      const eq = equipamentos.find((x) => x.id === e.equipamentoId)!;
                      return (
                        <tr key={e.equipamentoId}>
                          <td>
                            <Link
                              to="/equipamentos/$id"
                              params={{ id: eq.id }}
                              className="text-primary underline-offset-4 hover:underline"
                            >
                              {eq.nome}
                            </Link>
                          </td>
                          <td className="text-muted-foreground">{eq.condutor}</td>
                          <td>{e.avaliacao.drivers[0]!.rotulo}</td>
                          <td className="numero">{e.avaliacao.features.distanciaAguaM} m</td>
                          <td className="numero">{e.avaliacao.features.umidadeSoloPct}%</td>
                          <td
                            className="max-w-[240px] truncate"
                            title={e.avaliacao.recomendacao.acao}
                          >
                            {e.avaliacao.recomendacao.acao}
                          </td>
                          <td>
                            <SeloOnline online={e.online} />
                          </td>
                          <td>
                            <SeloRisco faixa={e.avaliacao.faixa} score={e.avaliacao.score} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Painel>

          <Painel
            titulo="Resumo operacional do dia"
            acoes={
              <Botao
                tamanho="sm"
                variante="ia"
                disabled={gerandoIA || !estado.resumoIA}
                onClick={async () => {
                  if (!estado.resumoIA) return;
                  setGerandoIA(true);
                  try {
                    const contexto =
                      `Título: ${estado.resumoIA.titulo}\nExecutivo: ${estado.resumoIA.executivo}\n` +
                      `Operacional: ${estado.resumoIA.operacional}\nTécnico: ${estado.resumoIA.tecnico}\n` +
                      `Destaques: ${estado.resumoIA.destaques.join("; ") || "nenhum"}`;
                    setResumoIA(await gerarResumoIA({ data: { contextoOperacional: contexto } }));
                  } finally {
                    setGerandoIA(false);
                  }
                }}
              >
                <Sparkles className="size-3.5" aria-hidden />{" "}
                {gerandoIA ? "Gerando…" : "Gerar com IA real"}
              </Botao>
            }
          >
            {resumoIA?.real ? (
              <>
                <p className="text-sm leading-relaxed text-foreground">{resumoIA.texto}</p>
                <p className="mt-2 flex items-center gap-1.5 text-[11px] text-ia">
                  <Bot className="size-3" aria-hidden /> Gerado por {resumoIA.provedor} (
                  {resumoIA.modelo})
                </p>
              </>
            ) : (
              <>
                <p className="text-sm leading-relaxed text-foreground">
                  {estado.resumoIA?.executivo}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  {estado.resumoIA?.tecnico}
                </p>
                {resumoIA?.motivoFallback && (
                  <p className="mt-2 text-[11px] text-muted-foreground">
                    IA real não usada neste ciclo: {resumoIA.motivoFallback} — exibindo lógica
                    determinística.
                  </p>
                )}
              </>
            )}
          </Painel>
        </div>
      </div>
    </Shell>
  );
}
