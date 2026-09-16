import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Boxes, MapPinned, Route as RotaIcone } from "lucide-react";
import { useCatalogo, useEstado } from "@/app/estado";
import { Shell, Cabecalho } from "@/componentes/layout";
import { Painel, Campo, Vazio, Botao, dataHora, tempoRelativo } from "@/componentes/comuns";
import {
  SeloRisco,
  SeloOnline,
  SeloSimulado,
  SeloDegradado,
  SeloOrigem,
} from "@/componentes/selos";
import { GraficoDrivers, GraficoHistoricoScore } from "@/componentes/graficos";
import { PainelPlacaFisica } from "@/componentes/placa/painel-placa-fisica";
import { obterRegiao } from "@/dominio/ambiente.functions";
import { obterRota } from "@/dominio/mapa.functions";
import { AcompanhamentoGemeo } from "@/componentes/simulador/gemeo/acompanhamento-gemeo";
import { PainelBloqueio } from "@/componentes/bloqueio-maquina";

export const Route = createFileRoute("/equipamentos/$id")({
  head: () => ({
    meta: [
      { title: "Ficha do equipamento · Agro Risco" },
      {
        name: "description",
        content:
          "Telemetria, histórico de score, fatores de risco explicáveis e recomendações para um equipamento agrícola segurado.",
      },
      { property: "og:title", content: "Ficha do equipamento · Agro Risco" },
      {
        property: "og:description",
        content: "Risco explicável, telemetria e alertas do equipamento monitorado.",
      },
    ],
  }),
  component: Detalhe,
  // Vindo de um clique na máquina no /gemeo: ?gemeo=true abre a ficha com a
  // janela 3D ao lado, seguindo a máquina. Sem o parâmetro é a ficha comum.
  // `bloqueio` vem do botão "Desligar o trator" do alerta: a ficha abre já
  // com a confirmação de desligamento à mostra.
  validateSearch: (s: Record<string, unknown>) => ({
    ...(s["gemeo"] === true || s["gemeo"] === "true" || s["gemeo"] === "1"
      ? { gemeo: true as const }
      : {}),
    ...(s["bloqueio"] === true || s["bloqueio"] === "true" || s["bloqueio"] === "1"
      ? { bloqueio: true as const }
      : {}),
  }),
  notFoundComponent: () => (
    <Shell>
      <Vazio
        titulo="Equipamento não encontrado"
        descricao="Verifique o identificador ou volte à lista da frota."
        acao={
          <Link to="/equipamentos" className="selo selo-neutro">
            Voltar à frota
          </Link>
        }
      />
    </Shell>
  ),
});

function Detalhe() {
  const { id } = Route.useParams();
  const { gemeo = false, bloqueio = false } = Route.useSearch();
  const navigate = useNavigate({ from: "/equipamentos/$id" });
  const definirGemeo = (ligado: boolean) =>
    void navigate({
      to: "/equipamentos/$id",
      params: { id },
      search: ligado ? { gemeo: true } : {},
      replace: true,
    });
  const estado = useEstado();
  const catalogo = useCatalogo();
  const eq = catalogo.EQUIPAMENTOS.find((e) => e.id === id);
  // Mesma guarda de `alertas.$id`: o catálogo chega do banco depois do primeiro
  // render, então "não achei" só significa 404 depois que a carga terminou.
  // Sem isso, abrir a ficha por link direto ou recarregar a página caía sempre
  // em "Equipamento não encontrado".
  if (!eq && estado.pronto) throw notFound();
  const est = estado.estados.find((e) => e.equipamentoId === id);
  const alertas = estado.alertas.filter((a) => a.equipamentoId === id).slice(0, 10);
  const disp = catalogo.DISPOSITIVOS.find((d) => d.equipamentoId === eq?.id);
  const fazenda = catalogo.FAZENDAS.find((f) => f.id === eq?.fazendaId);

  const [regiao, setRegiao] = useState<string | null>(null);
  const [rota, setRota] = useState<{ distanciaM: number; duracaoS: number } | null>(null);
  const [calculandoRota, setCalculandoRota] = useState(false);

  useEffect(() => {
    if (!est) return;
    let vivo = true;
    setRegiao(null);
    void obterRegiao({ data: { lat: est.telemetria.lat, lon: est.telemetria.lon } })
      .then((r) => {
        if (vivo) setRegiao(r.regiao);
      })
      .catch(() => {
        if (vivo) setRegiao(null);
      });
    return () => {
      vivo = false;
    };
  }, [est?.telemetria.lat, est?.telemetria.lon]);

  const calcularRota = async () => {
    if (!est || !fazenda) return;
    setCalculandoRota(true);
    try {
      const r = await obterRota({
        data: {
          origemLat: est.telemetria.lat,
          origemLon: est.telemetria.lon,
          destinoLat: fazenda.lat,
          destinoLon: fazenda.lon,
          base: estado.configMapa.osrmUrl,
        },
      });
      if (!r.degradado) setRota({ distanciaM: r.distanciaM, duracaoS: r.duracaoS });
    } finally {
      setCalculandoRota(false);
    }
  };

  // Depois de todos os hooks, nunca antes: o catálogo ainda pode estar a
  // caminho do banco, e a ficha só pode desistir quando a carga terminar.
  if (!eq)
    return (
      <Shell>
        <Cabecalho titulo="Carregando equipamento…" />
      </Shell>
    );

  if (!est)
    return (
      <Shell>
        <Cabecalho
          titulo={eq.nome}
          descricao="Aguardando o primeiro ciclo de telemetria deste equipamento."
        />
      </Shell>
    );

  return (
    <Shell>
      <Cabecalho
        titulo={eq.nome}
        descricao={`${eq.modelo} · ${eq.ano} · condutor ${eq.condutor} · ${catalogo.FAZENDAS.find((f) => f.id === eq.fazendaId)?.nome}`}
        acoes={
          <>
            <Link to="/equipamentos" className="selo selo-neutro">
              <ArrowLeft className="size-3" /> Frota
            </Link>
            <Botao
              tamanho="sm"
              variante={gemeo ? "primario" : "secundario"}
              onClick={() => definirGemeo(!gemeo)}
              titulo="Abre a cena 3D da unidade ao lado da ficha, com a câmera travada nesta máquina"
            >
              <Boxes className="size-3.5" aria-hidden /> {gemeo ? "3D seguindo" : "Seguir no 3D"}
            </Botao>
            <SeloRisco faixa={est.avaliacao.faixa} score={est.avaliacao.score} />
            <SeloOnline online={est.online} />
            {est.telemetria.simulado && <SeloSimulado compacto />}
            {est.avaliacao.degradado && (
              <SeloDegradado
                {...(est.avaliacao.motivoDegradacao
                  ? { motivo: est.avaliacao.motivoDegradacao }
                  : {})}
              />
            )}
          </>
        }
      />

      {/*
        Com a janela 3D ligada a ficha ganha uma coluna à direita, fixa na
        rolagem: o operador lê o histórico lá embaixo e a máquina continua à
        vista. Em tela estreita a janela vem primeiro, e a ficha embaixo.
      */}
      <div className={gemeo ? "grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_440px]" : ""}>
        {gemeo && (
          <div className="xl:sticky xl:top-4 xl:order-2 xl:self-start">
            <AcompanhamentoGemeo
              equipamentoId={eq.id}
              fazendaId={eq.fazendaId}
              aoFechar={() => definirGemeo(false)}
            />
          </div>
        )}
        <div className="grade-12 xl:order-1">
          <div className="col-span-12 space-y-4 lg:col-span-8">
            <Painel
              titulo="Por que este score"
              acoes={<span className="selo selo-neutro numero">{est.avaliacao.versaoModelo}</span>}
            >
              <p className="text-sm leading-relaxed">
                {est.avaliacao.recomendacao.narrativaExecutiva}
              </p>
              <div className="mt-3">
                <GraficoDrivers drivers={est.avaliacao.drivers} />
              </div>
              <div className="mt-3 rounded-md border border-linha bg-superficie-alta p-3">
                <p className="text-xs font-semibold text-muted-foreground">
                  Recomendação ({est.avaliacao.recomendacao.prazo})
                </p>
                <p className="mt-1 text-sm">{est.avaliacao.recomendacao.acao}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {est.avaliacao.recomendacao.detalheOperacional}
                </p>
              </div>
            </Painel>

            <Painel titulo="Histórico de score">
              <GraficoHistoricoScore dados={est.historicoScore} />
              <p className="mt-2 text-xs text-muted-foreground">
                Tendência atual: <strong>{est.tendencia}</strong> ·{" "}
                <span className="numero">{est.historicoScore.length}</span> pacote(s) no histórico ·
                rastreador <span className="numero">{est.deviceId}</span>
              </p>
            </Painel>

            <Painel titulo="Alertas do equipamento" semCorpo>
              {alertas.length === 0 ? (
                <Vazio
                  titulo="Sem alertas registrados"
                  descricao="Nenhuma condição deste equipamento ultrapassou os limiares."
                />
              ) : (
                <ul className="divide-y divide-linha/60">
                  {alertas.map((a) => (
                    <li key={a.id} className="px-3 py-2">
                      <Link
                        to="/alertas/$id"
                        params={{ id: a.id }}
                        className="text-sm text-primary underline-offset-4 hover:underline"
                      >
                        {a.titulo}
                      </Link>
                      <p className="text-[11px] text-muted-foreground">
                        {tempoRelativo(a.criadoEm)} · {a.severidade} · {a.estado}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Painel>
          </div>

          <div className="col-span-12 space-y-4 lg:col-span-4">
            <PainelBloqueio equipamento={eq} estado={est} abrirConfirmacao={bloqueio} />

            <Painel titulo="Telemetria do último pacote">
              <div className="space-y-1.5">
                <Campo rotulo="Recebido" valor={dataHora(est.telemetria.timestamp)} mono />
                <Campo
                  rotulo="Posição"
                  valor={`${est.telemetria.lat.toFixed(5)}, ${est.telemetria.lon.toFixed(5)}`}
                  mono
                />
                <Campo
                  rotulo="Fix válido"
                  valor={
                    est.telemetria.fixValido
                      ? "sim"
                      : `não (fallback ${est.telemetria.ciclosFallback} ciclos)`
                  }
                />
                <Campo
                  rotulo="Satélites / HDOP"
                  valor={`${est.telemetria.satelites} / ${est.telemetria.hdop}`}
                  mono
                />
                <Campo rotulo="Velocidade" valor={`${est.telemetria.velocidadeKmh} km/h`} mono />
                <Campo rotulo="Pico de impacto" valor={`${est.telemetria.picoImpactoG} g`} mono />
                <Campo rotulo="Tensão" valor={`${est.telemetria.tensaoAlimentacaoV} V`} mono />
                <Campo rotulo="RSSI Wi-Fi" valor={`${est.telemetria.rssiWifi} dBm`} mono />
                <Campo rotulo="Origem" valor={<SeloOrigem origem={est.telemetria.origem} />} />
              </div>
            </Painel>

            <Painel titulo="Localização e rota">
              <div className="space-y-1.5">
                <div className="flex items-start gap-1.5 text-xs">
                  <MapPinned
                    className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
                    aria-hidden
                  />
                  <span className="text-muted-foreground">
                    {regiao ?? "Consultando endereço via Nominatim…"}
                  </span>
                </div>
              </div>
              <Botao
                tamanho="sm"
                className="mt-3 w-full"
                onClick={() => void calcularRota()}
                disabled={calculandoRota}
              >
                <RotaIcone className="size-3.5" aria-hidden />{" "}
                {calculandoRota ? "Calculando (OSRM)…" : "Rota até a sede (OSRM)"}
              </Botao>
              {rota && (
                <p className="numero mt-1.5 text-xs text-muted-foreground">
                  {(rota.distanciaM / 1000).toFixed(1)} km · {Math.round(rota.duracaoS / 60)} min
                  até {fazenda?.nome}
                </p>
              )}
            </Painel>

            <Painel titulo="Dispositivo e apólice">
              <div className="space-y-1.5">
                <Campo rotulo="Device ID (Traccar)" valor={disp?.deviceId ?? "—"} mono />
                <Campo rotulo="Firmware" valor={disp?.firmware ?? "—"} mono />
                <Campo rotulo="Hardware" valor={disp?.modeloHardware ?? "—"} />
                <Campo
                  rotulo="Intervalo de reporte"
                  valor={`${disp?.intervaloReporteS ?? 0} s`}
                  mono
                />
                <Campo
                  rotulo="Valor segurado"
                  valor={eq.valorSeguradoBRL.toLocaleString("pt-BR", {
                    style: "currency",
                    currency: "BRL",
                  })}
                  mono
                />
              </div>
            </Painel>

            <Painel titulo="Fontes ambientais">
              <ul className="space-y-1.5 text-xs text-muted-foreground">
                {est.avaliacao.fontes.map((f, i) => (
                  <li key={i} className="flex items-center justify-between gap-2">
                    <span>{f.fonte}</span>
                    <span className="numero">
                      {f.cache} · {Math.round(f.idadeSegundos)}s
                    </span>
                  </li>
                ))}
              </ul>
            </Painel>

            {/*
            O painel só acende com pacote de perfil `physical`. Enquanto não
            houver um, o vazio diz isso — antes, um pacote do /campo-3d pintava
            as luzes dos componentes e a tela afirmava que o hardware estava
            bem sem que placa nenhuma tivesse falado.
          */}
            {est.placa ? (
              <PainelPlacaFisica
                placa={est.placa.saude}
                online={est.placa.online}
                firmware={disp?.firmware ?? est.telemetria.firmware}
                ultimoContato={est.placa.recebidaEm}
                medidoEm={est.placa.medidaEm}
              />
            ) : (
              <Painel titulo="SAM-001.3 · REV11">
                <p className="text-xs text-muted-foreground">
                  Nenhum pacote da placa física para este equipamento ainda. O diagnóstico por
                  componente só usa telemetria de perfil <code className="numero">physical</code> —
                  pacotes do simulador 3D não acendem estas luzes, senão não haveria como saber que
                  peça do hardware está mesmo funcionando.
                </p>
              </Painel>
            )}
          </div>
        </div>
      </div>
    </Shell>
  );
}
