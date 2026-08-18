import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Building2, Droplets, MapPin, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Shell, Cabecalho } from "@/componentes/layout";
import { Painel, Botao, Vazio } from "@/componentes/comuns";
import { catalogo } from "@/dominio/motor";
import { distanciaMetros } from "@/dominio/risco";
import { GEOFENCES } from "@/dominio/seed";
import { obterCorposDeAgua, obterRegiao, type CorpoAguaOSM } from "@/dominio/ambiente.functions";
import { listarGeofences, salvarGeofence, removerGeofence } from "@/dominio/mapa.functions";

export const Route = createFileRoute("/fazendas")({
  head: () => ({
    meta: [
      { title: "Fazendas e unidades · Agro Risco" },
      {
        name: "description",
        content:
          "Unidades monitoradas e geofences reais de corpos d'água, populadas via Overpass API a partir da posição de cada fazenda.",
      },
      { property: "og:title", content: "Fazendas e unidades · Agro Risco" },
      {
        property: "og:description",
        content: "Gestão de unidades e geofences reais da plataforma Agro Risco.",
      },
    ],
  }),
  component: Fazendas,
});

type Geofence = Awaited<ReturnType<typeof listarGeofences>>[number];

function pontoComoPoligono(lat: number, lon: number, meiosM = 70): Array<[number, number]> {
  const dLat = meiosM / 111320;
  const dLon = meiosM / (111320 * Math.cos((lat * Math.PI) / 180));
  return [
    [lat - dLat, lon - dLon],
    [lat - dLat, lon + dLon],
    [lat + dLat, lon + dLon],
    [lat + dLat, lon - dLon],
  ];
}

function CartaoFazenda({ fazenda }: { fazenda: (typeof catalogo.FAZENDAS)[number] }) {
  const [regiao, setRegiao] = useState<string | null>(null);
  const [reais, setReais] = useState<Geofence[]>([]);
  const [candidatos, setCandidatos] = useState<CorpoAguaOSM[] | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [salvandoIdx, setSalvandoIdx] = useState<number | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const seed = GEOFENCES.filter((g) => g.fazendaId === fazenda.id);

  const carregarReais = async () => {
    try {
      setReais(await listarGeofences({ data: { fazendaId: fazenda.id } }));
    } catch {
      /* silencioso — a listagem de sintéticas continua disponível */
    }
  };

  useEffect(() => {
    void carregarReais();
    void obterRegiao({ data: { lat: fazenda.lat, lon: fazenda.lon } })
      .then((r) => setRegiao(r.regiao))
      .catch(() => setRegiao(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fazenda.id]);

  const buscarNoOverpass = async () => {
    setBuscando(true);
    setErro(null);
    try {
      const r = await obterCorposDeAgua({
        data: { lat: fazenda.lat, lon: fazenda.lon, raioM: 5000 },
      });
      setCandidatos(r.corpos);
      if (r.degradado) setErro(`Overpass respondeu com degradação: ${r.fonte}`);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao consultar a Overpass API.");
    } finally {
      setBuscando(false);
    }
  };

  const salvarCandidato = async (c: CorpoAguaOSM, i: number) => {
    setSalvandoIdx(i);
    try {
      const pontos =
        c.geometria && c.geometria.length >= 3 ? c.geometria : pontoComoPoligono(c.lat, c.lon);
      await salvarGeofence({
        data: {
          fazendaId: fazenda.id,
          nome: c.nome,
          tipo: c.tipo === "water" ? "corpo_agua" : c.tipo,
          pontos,
          fonte: "overpass",
        },
      });
      await carregarReais();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao salvar geofence.");
    } finally {
      setSalvandoIdx(null);
    }
  };

  const remover = async (id: string) => {
    try {
      await removerGeofence({ data: { id } });
      await carregarReais();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao remover geofence.");
    }
  };

  return (
    <Painel
      titulo={
        <span className="flex items-center gap-2">
          <Building2 className="size-4 text-muted-foreground" aria-hidden /> {fazenda.nome}
          <span className="selo selo-neutro">
            {fazenda.municipio}/{fazenda.uf}
          </span>
        </span>
      }
      acoes={<span className="numero text-xs text-muted-foreground">{fazenda.areaHa} ha</span>}
    >
      <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
        <MapPin className="mt-0.5 size-3 shrink-0" aria-hidden />
        {regiao ?? "Consultando localização real via Nominatim…"}
      </p>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
        <div>
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Geofences de demonstração (seed)
          </p>
          {seed.length === 0 ? (
            <p className="text-xs text-muted-foreground">Nenhuma.</p>
          ) : (
            <ul className="space-y-1">
              {seed.map((g) => (
                <li key={g.id} className="flex items-center gap-1.5 text-xs">
                  <span className="selo selo-simulado">seed</span> {g.nome}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Geofences reais (usadas na ingestão física)
          </p>
          {reais.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Nenhuma cadastrada ainda — busque na Overpass abaixo.
            </p>
          ) : (
            <ul className="space-y-1">
              {reais.map((g) => (
                <li key={g.id} className="flex items-center justify-between gap-1.5 text-xs">
                  <span className="flex items-center gap-1.5">
                    <span className="selo selo-baixo">real</span> {g.nome}
                  </span>
                  <button
                    onClick={() => void remover(g.id)}
                    className="text-muted-foreground hover:text-risco-critico"
                    title="Desativar geofence"
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {erro && (
        <p className="mt-3 rounded-md border border-risco-critico/40 bg-risco-critico-fraco px-3 py-2 text-xs text-risco-critico">
          {erro}
        </p>
      )}

      <div className="mt-3 border-t border-linha pt-3">
        <Botao tamanho="sm" onClick={() => void buscarNoOverpass()} disabled={buscando}>
          <Droplets className="size-3.5" aria-hidden />{" "}
          {buscando ? "Consultando Overpass…" : "Buscar corpos d'água reais (Overpass)"}
          {!buscando && <RefreshCw className="size-3" aria-hidden />}
        </Botao>

        {candidatos &&
          (candidatos.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">
              Nenhum corpo d'água encontrado num raio de 5 km desta fazenda.
            </p>
          ) : (
            <ul className="mt-2 max-h-48 space-y-1.5 overflow-auto">
              {candidatos.map((c, i) => (
                <li
                  key={i}
                  className="flex items-center justify-between gap-2 rounded border border-linha bg-superficie px-2 py-1.5 text-xs"
                >
                  <span className="min-w-0 truncate">
                    {c.nome}{" "}
                    <span className="text-muted-foreground">
                      · {c.tipo} ·{" "}
                      {Math.round(distanciaMetros([fazenda.lat, fazenda.lon], [c.lat, c.lon]))} m do
                      centro
                    </span>
                    {c.geometria && <span className="ml-1 selo selo-baixo">polígono real</span>}
                  </span>
                  <Botao
                    tamanho="sm"
                    onClick={() => void salvarCandidato(c, i)}
                    disabled={salvandoIdx === i}
                  >
                    <Plus className="size-3" aria-hidden />{" "}
                    {salvandoIdx === i ? "Salvando…" : "Salvar"}
                  </Botao>
                </li>
              ))}
            </ul>
          ))}
      </div>
    </Painel>
  );
}

function Fazendas() {
  return (
    <Shell>
      <Cabecalho
        titulo="Fazendas e unidades"
        descricao="Unidades do portfólio monitorado. As geofences reais aqui cadastradas — via Overpass API — são as únicas usadas pelo endpoint de ingestão física para calcular distância de água; o simulador continua usando a semente de demonstração."
      />
      {catalogo.CLIENTES.map((c) => {
        const fazendas = catalogo.FAZENDAS.filter((f) => f.clienteId === c.id);
        return (
          <div key={c.id} className="mb-6">
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
              {c.nome} <span className="selo selo-neutro">{c.segmento}</span>
            </h2>
            {fazendas.length === 0 ? (
              <Vazio titulo="Sem unidades" descricao="Este cliente não tem fazendas cadastradas." />
            ) : (
              <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                {fazendas.map((f) => (
                  <CartaoFazenda key={f.id} fazenda={f} />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </Shell>
  );
}
