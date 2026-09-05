import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Route as RotaIcone } from "lucide-react";
import { useCatalogo, useEscopo, useEstado } from "@/app/estado";
import { Shell, Cabecalho } from "@/componentes/layout";
import { Painel, Campo, Vazio, Botao } from "@/componentes/comuns";
import { SeloRisco, SeloOnline, SeloSimulado } from "@/componentes/selos";
import { MapaOperacional } from "@/componentes/mapa";
import { obterRota } from "@/dominio/mapa.functions";

export const Route = createFileRoute("/mapa")({
  head: () => ({
    meta: [
      { title: "Mapa operacional · Agro Risco" },
      {
        name: "description",
        content:
          "Mapa da frota agrícola com corpos d'água, geofences, camada de risco e detalhe do equipamento selecionado.",
      },
      { property: "og:title", content: "Mapa operacional · Agro Risco" },
      {
        property: "og:description",
        content: "Posição, geofences e risco da frota agrícola em um único mapa.",
      },
    ],
  }),
  component: Mapa,
});

function Mapa() {
  const estado = useEstado();
  const catalogo = useCatalogo();
  const [sel, setSel] = useState<string | null>(null);
  /** Selecionado a partir da LISTA: o mapa voa até a máquina. */
  const [voar, setVoar] = useState(false);
  const [rota, setRota] = useState<{
    pontos: Array<[number, number]>;
    distanciaM: number;
    duracaoS: number;
  } | null>(null);
  const [calculandoRota, setCalculandoRota] = useState(false);
  // Mesma regra do restante do portal: lista vazia não é "nenhuma fazenda", é
  // "sem restrição declarada". `useEscopo` é a única fonte dessa decisão.
  const { permitidas } = useEscopo();
  const equipamentos = useMemo(
    () => catalogo.EQUIPAMENTOS.filter((e) => permitidas.includes(e.fazendaId)),
    [permitidas],
  );
  const ids = new Set(equipamentos.map((e) => e.id));
  const estados = estado.estados.filter((e) => ids.has(e.equipamentoId));
  const fazendas = catalogo.FAZENDAS.filter((f) => permitidas.includes(f.id));

  const eq = equipamentos.find((e) => e.id === sel);
  const est = estados.find((e) => e.equipamentoId === sel);
  const fazendaDoSelecionado = eq
    ? catalogo.FAZENDAS.find((f) => f.id === eq.fazendaId)
    : undefined;

  useEffect(() => {
    setRota(null);
  }, [sel]);

  const posSelecionado: [number, number] | null =
    voar && est ? [est.telemetria.lat, est.telemetria.lon] : null;

  const calcularRotaSegura = async () => {
    if (!est || !fazendaDoSelecionado) return;
    setCalculandoRota(true);
    try {
      const r = await obterRota({
        data: {
          origemLat: est.telemetria.lat,
          origemLon: est.telemetria.lon,
          destinoLat: fazendaDoSelecionado.lat,
          destinoLon: fazendaDoSelecionado.lon,
          base: estado.configMapa.osrmUrl,
        },
      });
      if (!r.degradado)
        setRota({ pontos: r.geometria, distanciaM: r.distanciaM, duracaoS: r.duracaoS });
    } finally {
      setCalculandoRota(false);
    }
  };

  return (
    <Shell>
      <Cabecalho
        titulo="Mapa operacional"
        descricao="Geofences de corpo d'água, posição do equipamento e faixa de risco. Posições em fallback (sem fix GPS válido) aparecem com contorno tracejado."
      />
      <div className="grade-12">
        <div className="col-span-12 lg:col-span-8">
          <Painel titulo="Frota e áreas críticas" semCorpo>
            <MapaOperacional
              fazendas={fazendas}
              equipamentos={equipamentos}
              estados={estados}
              selecionado={sel}
              aoSelecionar={(id) => {
                setSel(id);
                setVoar(false);
              }}
              focar={posSelecionado}
              altura={620}
              tileUrl={estado.configMapa.tileUrl}
              atribuicao={estado.configMapa.atribuicao}
              {...(rota?.pontos ? { rota: rota.pontos } : {})}
            />
          </Painel>
        </div>
        <div className="col-span-12 space-y-4 lg:col-span-4">
          <Painel
            titulo="Frota"
            acoes={
              voar ? (
                <button onClick={() => setVoar(false)} className="selo selo-neutro">
                  enquadrar tudo
                </button>
              ) : undefined
            }
            semCorpo
          >
            {equipamentos.length === 0 ? (
              <p className="p-3 text-xs text-muted-foreground">Nenhum equipamento no escopo.</p>
            ) : (
              <ul className="max-h-64 divide-y divide-linha overflow-y-auto text-xs">
                {equipamentos.map((e) => {
                  const estDele = estados.find((x) => x.equipamentoId === e.id);
                  return (
                    <li key={e.id}>
                      <button
                        onClick={() => {
                          setSel(e.id);
                          // Só voa se a máquina tem posição medida.
                          setVoar(!!estDele);
                        }}
                        className={`flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-superficie-alta ${sel === e.id ? "bg-superficie-alta" : ""}`}
                      >
                        <span className="flex-1 truncate">{e.nome}</span>
                        {estDele ? (
                          <SeloRisco
                            faixa={estDele.avaliacao.faixa}
                            score={estDele.avaliacao.score}
                          />
                        ) : (
                          <span className="selo selo-neutro">sem posição</span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Painel>
          <Painel titulo="Detalhe da seleção">
            {!eq || !est ? (
              <Vazio
                titulo="Nenhum equipamento selecionado"
                descricao="Clique em um marcador do mapa para inspecionar telemetria, risco e recomendação."
              />
            ) : (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <SeloRisco faixa={est.avaliacao.faixa} score={est.avaliacao.score} />
                  <SeloOnline online={est.online} />
                  {est.telemetria.posicaoFallback && (
                    <span className="selo selo-neutro">posição em fallback</span>
                  )}
                </div>
                <Campo rotulo="Equipamento" valor={eq.nome} />
                <Campo rotulo="Condutor" valor={eq.condutor} />
                <Campo
                  rotulo="Distância da água"
                  valor={`${est.avaliacao.features.distanciaAguaM} m`}
                  mono
                />
                <Campo
                  rotulo="Chuva 24h"
                  valor={`${est.avaliacao.features.precipitacao24hMm} mm`}
                  mono
                />
                <Campo
                  rotulo="Umidade do solo"
                  valor={`${est.avaliacao.features.umidadeSoloPct}%`}
                  mono
                />
                <Campo rotulo="Velocidade" valor={`${est.telemetria.velocidadeKmh} km/h`} mono />
                <Campo
                  rotulo="Satélites / HDOP"
                  valor={`${est.telemetria.satelites} / ${est.telemetria.hdop}`}
                  mono
                />
                <p className="rounded-md border border-linha bg-superficie-alta p-2 text-xs">
                  {est.avaliacao.recomendacao.acao}
                </p>
                <Link to="/equipamentos/$id" params={{ id: eq.id }} className="selo selo-neutro">
                  Abrir ficha completa
                </Link>

                <div className="border-t border-linha pt-2">
                  <Botao
                    tamanho="sm"
                    onClick={() => void calcularRotaSegura()}
                    disabled={calculandoRota}
                    className="w-full"
                  >
                    <RotaIcone className="size-3.5" aria-hidden />{" "}
                    {calculandoRota ? "Calculando rota (OSRM)…" : "Rota até a sede (OSRM)"}
                  </Botao>
                  {rota && (
                    <p className="mt-1.5 numero text-xs text-muted-foreground">
                      {(rota.distanciaM / 1000).toFixed(1)} km · {Math.round(rota.duracaoS / 60)}{" "}
                      min até {fazendaDoSelecionado?.nome}
                    </p>
                  )}
                </div>
              </div>
            )}
          </Painel>
          <Painel titulo="Legenda">
            <ul className="space-y-1.5 text-xs text-muted-foreground">
              <li>
                <span className="selo selo-risco-baixo">baixo</span> operação dentro do esperado
              </li>
              <li>
                <span className="selo selo-risco-moderado">moderado</span> monitorar no turno
              </li>
              <li>
                <span className="selo selo-risco-alto">alto</span> ação em até 1 hora
              </li>
              <li>
                <span className="selo selo-risco-critico">crítico</span> ação imediata
              </li>
              <li>Polígonos azuis representam corpos d'água e áreas alagáveis.</li>
            </ul>
          </Painel>
        </div>
      </div>
    </Shell>
  );
}
