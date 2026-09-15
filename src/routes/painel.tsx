import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Activity, AlertTriangle, Bot, Gauge, Signal, Sparkles, TriangleAlert } from "lucide-react";
import { useCatalogo, useEscopo, useEstado } from "@/app/estado";
import { priorizar } from "@/dominio/ia";
import { Shell, Cabecalho } from "@/componentes/layout";
import {
  KPI,
  Painel as PainelComum,
  Vazio,
  EsqueletoPainel,
  Botao,
  tempoRelativo,
} from "@/componentes/comuns";
import { SeloRisco, SeloDegradado, SeloOnline } from "@/componentes/selos";
import { EstadoInicial } from "@/componentes/estado-inicial";
import { MapaOperacional } from "@/componentes/mapa";
import { BotaoWhatsAppAlerta } from "@/componentes/whatsapp";
import { MiniLinha } from "@/componentes/graficos";
import {
  MapaBrasil,
  ROTULO_METRICA,
  formatarMetrica,
  type MetricaUf,
} from "@/componentes/mapa-brasil";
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
  const perfilSessao = estado.sessao?.perfil ?? "gestor";
  const [metricaUf, setMetricaUf] = useState<MetricaUf>("valor");
  const [ufFiltro, setUfFiltro] = useState<string | null>(null);
  const [gerandoIA, setGerandoIA] = useState(false);

  // O clique no mapa do Brasil filtra o painel inteiro para a UF escolhida.
  const equipamentosVisiveis = useMemo(() => {
    if (!ufFiltro) return equipamentos;
    const fazendasDaUf = new Set(
      catalogo.FAZENDAS.filter((f) => f.uf.toUpperCase() === ufFiltro).map((f) => f.id),
    );
    return equipamentos.filter((e) => fazendasDaUf.has(e.fazendaId));
  }, [equipamentos, catalogo.FAZENDAS, ufFiltro]);
  const ids = useMemo(() => new Set(equipamentosVisiveis.map((e) => e.id)), [equipamentosVisiveis]);
  const estados = estado.estados.filter((e) => ids.has(e.equipamentoId));
  const alertas = estado.alertas.filter((a) => ids.has(a.equipamentoId));
  const fazendas = catalogo.FAZENDAS.filter(
    (f) => permitidas.includes(f.id) && (!ufFiltro || f.uf.toUpperCase() === ufFiltro),
  );
  const valorSeguradoTotal = equipamentosVisiveis.reduce((s, e) => s + e.valorSeguradoBRL, 0);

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
    <Shell>
      <Cabecalho
        titulo="Dashboard operacional"
        descricao="Visão executiva da frota: ordenação por risco, mapa com corpos d'água e alertas em tempo real."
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

      {/* Carteira Brasil — visão de seguradora (Sompo): admin e analista.
          O gestor/cliente cai direto nos números da própria operação. */}
      {(perfilSessao === "admin" || perfilSessao === "analista") && (
        <PainelComum
          titulo={
            <span className="flex items-center gap-2 text-xs">
              Carteira no Brasil
              {ufFiltro && (
                <button onClick={() => setUfFiltro(null)} className="selo selo-neutro">
                  filtrando: {ufFiltro} ✕
                </button>
              )}
            </span>
          }
          acoes={
            <div className="flex gap-1">
              {(Object.keys(ROTULO_METRICA) as MetricaUf[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setMetricaUf(m)}
                  className={`selo ${metricaUf === m ? "selo-ia" : "selo-neutro"}`}
                  title={ROTULO_METRICA[m]}
                >
                  {m === "equipamentos"
                    ? "máquinas"
                    : m === "fazendas"
                      ? "fazendas"
                      : m === "valor"
                        ? "valor"
                        : "risco"}
                </button>
              ))}
            </div>
          }
          className="mb-4"
        >
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,420px)_1fr]">
            <MapaBrasil
              catalogo={estado.catalogo}
              estados={estado.estados}
              metrica={metricaUf}
              ufSelecionada={ufFiltro}
              aoSelecionarUf={setUfFiltro}
            />
            <div className="grid grid-cols-2 content-start gap-3">
              <KPI
                rotulo="Valor segurado"
                valor={formatarMetrica(valorSeguradoTotal, "valor")}
                detalhe={ufFiltro ? `na UF ${ufFiltro}` : "em toda a carteira"}
              />
              <KPI
                rotulo="Fazendas"
                valor={fazendas.length}
                detalhe={ufFiltro ? `em ${ufFiltro}` : "seguradas"}
              />
              <KPI
                rotulo="Equipamentos"
                valor={equipamentosVisiveis.length}
                detalhe="frota cadastrada"
              />
              <KPI
                rotulo="Reportando agora"
                valor={estados.length}
                detalhe="com telemetria recente"
              />
            </div>
          </div>
          <p className="mt-2 text-[10px] text-muted-foreground">
            Clique numa UF para filtrar o painel. Mapa: Simplemaps (uso comercial livre).
          </p>
        </PainelComum>
      )}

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
          <PainelComum titulo="Lista priorizada por risco" semCorpo>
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
                        <MiniLinha
                          dados={est.historicoScore.slice(-12).map((h) => h.score)}
                          faixa={est.avaliacao.faixa}
                        />
                      </div>
                      <SeloRisco faixa={est.avaliacao.faixa} score={est.avaliacao.score} />
                    </Link>
                  );
                })
              )}
            </div>
          </PainelComum>

          <PainelComum titulo="Alertas mais recentes" semCorpo>
            <div className="max-h-72 overflow-y-auto">
              {alertas.length === 0 ? (
                <Vazio
                  titulo="Sem alertas no período"
                  descricao="Nenhuma condição ultrapassou os limiares configurados."
                />
              ) : (
                alertas.slice(0, 8).map((a) => {
                  // O gestor a avisar é o cliente dono da fazenda do alerta.
                  const fazenda = catalogo.FAZENDAS.find((f) => f.id === a.fazendaId);
                  const cliente = catalogo.CLIENTES.find((c) => c.id === fazenda?.clienteId);
                  const equipamento = catalogo.EQUIPAMENTOS.find((e) => e.id === a.equipamentoId);
                  return (
                    <div
                      key={a.id}
                      className="flex items-center gap-2 border-b border-linha/60 pr-2 transition-colors hover:bg-superficie-alta"
                    >
                      <Link
                        to="/alertas/$id"
                        params={{ id: a.id }}
                        className="block min-w-0 flex-1 px-3 py-2"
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
                          {a.estado !== "novo" && (
                            <span className="selo selo-neutro">{a.estado}</span>
                          )}
                        </div>
                      </Link>
                      <BotaoWhatsAppAlerta
                        alerta={a}
                        cliente={cliente}
                        equipamento={equipamento}
                        fazenda={fazenda}
                      />
                    </div>
                  );
                })
              )}
            </div>
          </PainelComum>
        </div>

        {/* Área central: mapa */}
        <div className="col-span-12 space-y-4 xl:col-span-8">
          <PainelComum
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
          </PainelComum>

          <PainelComum titulo="Top equipamentos críticos" semCorpo>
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
          </PainelComum>

          <PainelComum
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
          </PainelComum>
        </div>
      </div>
    </Shell>
  );
}
