import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Activity, Wifi, Database, Cpu } from "lucide-react";
import { useCatalogo, useEstado } from "@/app/estado";
import { Shell, Cabecalho } from "@/componentes/layout";
import { Painel, KPI, Botao, Campo, tempoRelativo, dataHora } from "@/componentes/comuns";
import { obterClima } from "@/dominio/ambiente.functions";

export const Route = createFileRoute("/saude")({
  head: () => ({
    meta: [
      { title: "Saúde do sistema · Agro Risco" },
      {
        name: "description",
        content:
          "Observabilidade da plataforma: estado das integrações externas, latência das APIs abertas, frescor da telemetria e degradações ativas.",
      },
      { property: "og:title", content: "Saúde do sistema · Agro Risco" },
      {
        property: "og:description",
        content: "Monitoramento das dependências externas e da qualidade dos dados em tempo real.",
      },
    ],
  }),
  component: Saude,
});

function Saude() {
  const estado = useEstado();
  const catalogo = useCatalogo();
  const [ping, setPing] = useState<{ ms: number; detalhe: string; erro?: boolean } | null>(null);
  const [testando, setTestando] = useState(false);

  const offline = estado.estados.filter((e) => !e.online);
  const degradados = estado.estados.filter((e) => e.avaliacao.degradado);
  const ambientes = Object.values(estado.ambientes);
  const cacheHits = ambientes.filter((a) => a.fonte.cache === "hit").length;

  const testar = async () => {
    setTestando(true);
    const t0 = Date.now();
    try {
      const f = catalogo.FAZENDAS[0]!;
      const c = await obterClima({ data: { lat: f.lat, lon: f.lon } });
      setPing({
        ms: Date.now() - t0,
        detalhe: `${c.fonte} · cache ${c.cache} · idade ${c.idadeSegundos}s · célula ${c.celula}`,
      });
    } catch (e) {
      setPing({
        ms: Date.now() - t0,
        detalhe: e instanceof Error ? e.message : "falha desconhecida",
        erro: true,
      });
    } finally {
      setTestando(false);
    }
  };

  useEffect(() => {
    void testar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Shell>
      <Cabecalho
        titulo="Saúde do sistema"
        descricao="Indisponibilidade de fonte externa nunca é convertida em valor favorável: a plataforma marca a avaliação como degradada e reduz a confiança declarada."
        acoes={
          <Botao tamanho="sm" onClick={() => void testar()} disabled={testando}>
            {testando ? "Testando…" : "Testar clima agora"}
          </Botao>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KPI
          rotulo="Dispositivos sem contato"
          valor={offline.length}
          tom={offline.length ? "alto" : "baixo"}
          icone={<Wifi className="size-4 text-muted-foreground" />}
        />
        <KPI
          rotulo="Avaliações degradadas"
          valor={degradados.length}
          tom={degradados.length ? "moderado" : "baixo"}
          icone={<Activity className="size-4 text-muted-foreground" />}
        />
        <KPI
          rotulo="Células em cache"
          valor={`${cacheHits}/${ambientes.length}`}
          icone={<Database className="size-4 text-muted-foreground" />}
          detalhe="Consultas ambientais reaproveitadas"
        />
        <KPI
          rotulo="Pacotes em memória"
          valor={estado.telemetriaRecente.length}
          tom="ia"
          icone={<Cpu className="size-4 text-ia" />}
          detalhe={estado.carregando ? "Sincronizando…" : "Atualizado por Realtime"}
        />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Painel titulo="Integrações declaradas">
          <ul className="divide-y divide-linha/60">
            {estado.integracoes.map((i) => (
              <li
                key={i.nome}
                className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium">{i.nome}</p>
                  <p className="text-xs text-muted-foreground">{i.detalhe}</p>
                </div>
                <span
                  className={`selo shrink-0 ${i.status === "ok" ? "selo-baixo" : i.status === "degradado" ? "selo-moderado" : "selo-critico"}`}
                >
                  {i.status}
                </span>
              </li>
            ))}
          </ul>
        </Painel>

        <Painel titulo="Teste ao vivo de fonte ambiental">
          {ping ? (
            <dl className="grid grid-cols-2 gap-3">
              <Campo rotulo="Latência" valor={`${ping.ms} ms`} mono />
              <Campo
                rotulo="Resultado"
                valor={
                  <span className={ping.erro ? "text-risco-critico" : "text-risco-baixo"}>
                    {ping.erro ? "falha" : "ok"}
                  </span>
                }
              />
              <div className="col-span-2">
                <Campo rotulo="Detalhe" valor={<span className="text-xs">{ping.detalhe}</span>} />
              </div>
            </dl>
          ) : (
            <p className="text-xs text-muted-foreground">Executando primeira sondagem…</p>
          )}
        </Painel>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Painel titulo="Frescor da telemetria por equipamento" semCorpo>
          <div className="max-h-80 overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 border-b border-linha bg-painel text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Equipamento</th>
                  <th className="px-3 py-2">Último contato</th>
                  <th className="px-3 py-2">Satélites</th>
                  <th className="px-3 py-2">Bateria</th>
                  <th className="px-3 py-2">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linha/60">
                {estado.estados.map((e) => (
                  <tr key={e.equipamentoId}>
                    <td className="px-3 py-1.5">
                      {catalogo.EQUIPAMENTOS.find((x) => x.id === e.equipamentoId)?.nome}
                    </td>
                    <td className="px-3 py-1.5 text-xs text-muted-foreground">
                      {tempoRelativo(e.ultimoContato)}
                    </td>
                    <td className="numero px-3 py-1.5 text-xs">{e.telemetria.satelites}</td>
                    <td className="numero px-3 py-1.5 text-xs">
                      {e.telemetria.tensaoAlimentacaoV.toFixed(2)} V
                    </td>
                    <td className="px-3 py-1.5">
                      <span className={`selo ${e.online ? "selo-baixo" : "selo-critico"}`}>
                        {e.online ? "online" : "sem contato"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Painel>

        <Painel titulo="Fontes ambientais por fazenda">
          <ul className="space-y-2.5">
            {ambientes.map((a) => {
              const f = catalogo.FAZENDAS.find((x) => x.id === a.fazendaId);
              return (
                <li
                  key={a.fazendaId}
                  className="border-b border-linha/60 pb-2 last:border-0 last:pb-0"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium">{f?.nome ?? a.fazendaId}</p>
                    <span className={`selo ${a.degradado ? "selo-degradado" : "selo-baixo"}`}>
                      {a.degradado ? "degradado" : a.fonte.cache}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {a.fonte.fonte} · célula {a.fonte.celula} · coletado{" "}
                    {dataHora(a.fonte.coletadoEm)} · idade{" "}
                    <span className="numero">{a.fonte.idadeSegundos}s</span>
                  </p>
                  <p className="numero mt-0.5 text-[11px] text-muted-foreground">
                    chuva 1h {a.precipitacao1hMm} mm · 24h {a.precipitacao24hMm} mm · solo{" "}
                    {a.umidadeSoloPct}% · vento {a.ventoKmh} km/h · {a.temperaturaC} °C
                  </p>
                </li>
              );
            })}
          </ul>
        </Painel>
      </div>
    </Shell>
  );
}
