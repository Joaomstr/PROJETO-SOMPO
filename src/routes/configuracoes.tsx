import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Bot, Cloud, Cpu, Sliders, Link2, Copy, TriangleAlert } from "lucide-react";
import { Shell, Cabecalho } from "@/componentes/layout";
import { Painel, Botao } from "@/componentes/comuns";
import { CartaoIntegracao, FormularioConfigGenerico, CampoConfig } from "@/componentes/config-form";
import {
  listarConfiguracoes,
  salvarConfiguracao,
  testarIntegracao,
  lerPoliticas,
  salvarPoliticas,
  type ValorConfig,
} from "@/lib/admin.functions";
import { useEstado, useMotor } from "@/app/estado";

export const Route = createFileRoute("/configuracoes")({
  head: () => ({
    meta: [
      { title: "Configurações · Painel de superadmin" },
      {
        name: "description",
        content:
          "Provedores de IA (OpenAI/Anthropic), APIs abertas (Open-Meteo, Nominatim, Overpass, OSRM, tiles OSM), hardware e políticas de risco — tudo testável em tempo real.",
      },
      { property: "og:title", content: "Configurações · Painel de superadmin" },
      {
        property: "og:description",
        content: "Central de integrações reais da plataforma Agro Risco.",
      },
    ],
  }),
  component: Configuracoes,
});

type LinhaConfig = Awaited<ReturnType<typeof listarConfiguracoes>>[number];
type Aba = "ia" | "apis" | "hardware" | "politicas";

const ABAS: Array<{ id: Aba; rotulo: string; icone: typeof Bot }> = [
  { id: "ia", rotulo: "Provedores de IA", icone: Bot },
  { id: "apis", rotulo: "APIs abertas", icone: Cloud },
  { id: "hardware", rotulo: "Rastreadores e hardware", icone: Cpu },
  { id: "politicas", rotulo: "Políticas de risco", icone: Sliders },
];

function Configuracoes() {
  const motor = useMotor();
  const sessaoLocal = useEstado().sessao?.origem === "local";
  const [aba, setAba] = useState<Aba>("ia");
  const [linhas, setLinhas] = useState<LinhaConfig[]>([]);
  const [edicoes, setEdicoes] = useState<Record<string, ValorConfig>>({});
  const [ativos, setAtivos] = useState<Record<string, boolean>>({});
  const [testando, setTestando] = useState<Record<string, boolean>>({});
  const [salvando, setSalvando] = useState<Record<string, boolean>>({});
  const [resultadoTeste, setResultadoTeste] = useState<
    Record<
      string,
      {
        em: string | null;
        status: string | null;
        detalhe: string | null;
        latenciaMs: number | null;
      }
    >
  >({});
  const [politicas, setPoliticas] = useState<Record<string, number | boolean> | null>(null);
  const [salvandoPoliticas, setSalvandoPoliticas] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);

  const carregar = async () => {
    setCarregando(true);
    try {
      const [confs, pol] = await Promise.all([listarConfiguracoes(), lerPoliticas()]);
      setLinhas(confs);
      const ed: Record<string, ValorConfig> = {};
      const at: Record<string, boolean> = {};
      const rt: Record<
        string,
        {
          em: string | null;
          status: string | null;
          detalhe: string | null;
          latenciaMs: number | null;
        }
      > = {};
      for (const c of confs) {
        ed[c.chave] =
          c.chave === "ia"
            ? { chaveApi: "", custoEstimadoPorChamadaBRL: 0.05, ...(c.valor as ValorConfig) }
            : (c.valor as ValorConfig);
        at[c.chave] = c.ativo;
        rt[c.chave] = {
          em: c.ultimo_teste_em,
          status: c.ultimo_teste_status,
          detalhe: c.ultimo_teste_detalhe,
          latenciaMs: c.ultimo_teste_latencia_ms,
        };
      }
      setEdicoes(ed);
      setAtivos(at);
      setResultadoTeste(rt);
      setPoliticas(pol as Record<string, number | boolean>);
      setErro(null);
    } catch (e) {
      setErro(
        e instanceof Error
          ? e.message
          : "Falha ao carregar configurações — confirme que está autenticado como superadmin.",
      );
    } finally {
      setCarregando(false);
    }
  };

  useEffect(() => {
    void carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const testar = async (chave: string) => {
    setTestando((s) => ({ ...s, [chave]: true }));
    try {
      const r = await testarIntegracao({ data: { chave } });
      setResultadoTeste((s) => ({
        ...s,
        [chave]: {
          em: new Date().toISOString(),
          status: r.status === "ok" ? "ok" : "falha",
          detalhe: r.detalhe,
          latenciaMs: r.latencia,
        },
      }));
    } catch (e) {
      setResultadoTeste((s) => ({
        ...s,
        [chave]: {
          em: new Date().toISOString(),
          status: "falha",
          detalhe: e instanceof Error ? e.message : "erro",
          latenciaMs: null,
        },
      }));
    } finally {
      setTestando((s) => ({ ...s, [chave]: false }));
    }
  };

  const salvar = async (chave: string) => {
    setSalvando((s) => ({ ...s, [chave]: true }));
    try {
      await salvarConfiguracao({
        data: {
          chave,
          valor: edicoes[chave] ?? {},
          ...(ativos[chave] === undefined ? {} : { ativo: ativos[chave] }),
        },
      });
      if (chave === "osm_tiles" || chave === "osrm") {
        // Config de mapa é lida por todos ao entrar; atualiza já na sessão atual.
        motor?.definirConfigMapa({
          tileUrl: String(
            edicoes["osm_tiles"]?.["url"] ?? "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
          ),
          atribuicao: String(
            edicoes["osm_tiles"]?.["atribuicao"] ?? "© OpenStreetMap contributors",
          ),
          osrmUrl: String(edicoes["osrm"]?.["url"] ?? "https://router.project-osrm.org"),
        });
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao salvar.");
    } finally {
      setSalvando((s) => ({ ...s, [chave]: false }));
    }
  };

  const salvarPoliticasAgora = async () => {
    if (!politicas) return;
    setSalvandoPoliticas(true);
    try {
      await salvarPoliticas({ data: { valor: politicas as never } });
      motor?.definirPoliticas(politicas as never);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao salvar políticas.");
    } finally {
      setSalvandoPoliticas(false);
    }
  };

  const porCategoria = useMemo(() => {
    const m = new Map<string, LinhaConfig[]>();
    for (const l of linhas) m.set(l.categoria, [...(m.get(l.categoria) ?? []), l]);
    return m;
  }, [linhas]);

  const linhaIA = linhas.find((l) => l.chave === "ia");
  const endpointIngestao =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/public/telemetria`
      : "/api/public/telemetria";

  return (
    <Shell>
      <Cabecalho
        titulo="Configurações"
        descricao="Painel de superadmin: chaves de API, provedores de IA, integrações abertas, hardware embarcado e políticas de risco. Segredos nunca voltam ao navegador em texto puro — campos mascarados preservam o valor salvo se você não os alterar."
      />

      {sessaoLocal && (
        <div className="mb-3 flex items-start gap-2 rounded-md border border-risco-moderado/40 bg-risco-moderado-fraco px-3 py-2 text-xs text-risco-moderado">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            Você entrou pelo{" "}
            <Link to="/acesso-local" className="underline underline-offset-2">
              acesso local
            </Link>
            . Esta tela lê e grava no Supabase, então ela só passa a funcionar depois que as
            migrações forem aplicadas e as variáveis de ambiente do servidor estiverem cadastradas
            na Vercel.
          </p>
        </div>
      )}

      {erro && (
        <p className="mb-3 rounded-md border border-risco-critico/40 bg-risco-critico-fraco px-3 py-2 text-xs text-risco-critico">
          {erro}
        </p>
      )}

      <div className="mb-4 flex flex-wrap gap-1.5">
        {ABAS.map((a) => (
          <button
            key={a.id}
            onClick={() => setAba(a.id)}
            className={`selo ${aba === a.id ? "selo-ia" : "selo-neutro"}`}
          >
            <a.icone className="size-3" aria-hidden /> {a.rotulo}
          </button>
        ))}
      </div>

      {carregando ? (
        <Painel>
          <p className="p-4 text-sm text-muted-foreground">Carregando configurações do servidor…</p>
        </Painel>
      ) : (
        <>
          {aba === "ia" && linhaIA && (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <CartaoIntegracao
                titulo="Provedor de IA generativa"
                descricao="OpenAI ou Anthropic, sempre com chave própria. Sem provedor configurado, o sistema nunca quebra — cai para a lógica determinística já existente."
                ativo={ativos["ia"] ?? true}
                onToggleAtivo={(v) => setAtivos((s) => ({ ...s, ia: v }))}
                ultimoTeste={resultadoTeste["ia"]}
                testando={testando["ia"] ?? false}
                onTestar={() => void testar("ia")}
                salvando={salvando["ia"] ?? false}
                onSalvar={() => void salvar("ia")}
              >
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <label className="block text-xs text-muted-foreground">
                    Provedor
                    <select
                      value={String(edicoes["ia"]?.["provedor"] ?? "determinístico")}
                      onChange={(e) =>
                        setEdicoes((s) => ({ ...s, ia: { ...s["ia"], provedor: e.target.value } }))
                      }
                      className="mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm"
                    >
                      <option value="determinístico">Nenhum — lógica determinística</option>
                      <option value="openai">OpenAI (chave própria)</option>
                      <option value="anthropic">Anthropic (chave própria)</option>
                    </select>
                  </label>
                  <CampoConfig
                    chave="modelo"
                    valor={String(edicoes["ia"]?.["modelo"] ?? "")}
                    onChange={(v) => setEdicoes((s) => ({ ...s, ia: { ...s["ia"], modelo: v } }))}
                  />
                  <CampoConfig
                    chave="chaveApi"
                    valor={String(edicoes["ia"]?.["chaveApi"] ?? "")}
                    onChange={(v) => setEdicoes((s) => ({ ...s, ia: { ...s["ia"], chaveApi: v } }))}
                  />
                  <CampoConfig
                    chave="temperatura"
                    valor={Number(edicoes["ia"]?.["temperatura"] ?? 0.2)}
                    onChange={(v) =>
                      setEdicoes((s) => ({ ...s, ia: { ...s["ia"], temperatura: v } }))
                    }
                  />
                  <CampoConfig
                    chave="maxTokens"
                    valor={Number(edicoes["ia"]?.["maxTokens"] ?? 700)}
                    onChange={(v) =>
                      setEdicoes((s) => ({ ...s, ia: { ...s["ia"], maxTokens: v } }))
                    }
                  />
                  <CampoConfig
                    chave="limiteDiaBRL"
                    valor={Number(edicoes["ia"]?.["limiteDiaBRL"] ?? 20)}
                    onChange={(v) =>
                      setEdicoes((s) => ({ ...s, ia: { ...s["ia"], limiteDiaBRL: v } }))
                    }
                  />
                  <CampoConfig
                    chave="custoEstimadoPorChamadaBRL"
                    valor={Number(edicoes["ia"]?.["custoEstimadoPorChamadaBRL"] ?? 0.05)}
                    onChange={(v) =>
                      setEdicoes((s) => ({
                        ...s,
                        ia: { ...s["ia"], custoEstimadoPorChamadaBRL: v },
                      }))
                    }
                  />
                </div>
                <p className="mt-2 text-[11px] text-muted-foreground">
                  Modelo — exemplos: OpenAI <code className="numero">gpt-4.1</code> ou{" "}
                  <code className="numero">gpt-5</code>; Anthropic{" "}
                  <code className="numero">claude-sonnet-5</code> ou{" "}
                  <code className="numero">claude-opus-5</code>. A temperatura vale só para a OpenAI
                  (os modelos Claude 5 não aceitam o parâmetro). O limite diário é uma estimativa
                  (nº de chamadas × custo estimado por chamada), não o faturamento exato do
                  provedor.
                </p>
              </CartaoIntegracao>

              <Painel titulo="Como a IA real é usada no produto">
                <ul className="space-y-2 text-xs text-muted-foreground">
                  <li>
                    • <strong className="text-foreground">Assistente (chat)</strong>, no botão da
                    barra do aplicativo: conversa em tempo real sobre frota, máquinas, telemetria e
                    alertas. O servidor remonta o contexto a cada mensagem só com o que a conta do
                    usuário enxerga — o cliente A não consegue perguntar pela fazenda do cliente B.
                  </li>
                  <li>
                    • <strong className="text-foreground">Resumo operacional</strong> (Dashboard): o
                    botão "Pedir à IA no chat" abre o assistente já com o pedido feito.
                  </li>
                  <li>
                    • <strong className="text-foreground">Refino do 3D por visão</strong>{" "}
                    (/campo-3d): a foto de satélite passa pelo modelo para achar mata, água e
                    construção.
                  </li>
                  <li>
                    • Toda chamada real fica registrada na auditoria do servidor com custo estimado,
                    para o limite diário funcionar mesmo entre sessões diferentes.
                  </li>
                  <li>
                    • Sem chave configurada, as mesmas telas continuam funcionando com a lógica
                    determinística de src/dominio/ia.ts — nunca ficam vazias.
                  </li>
                </ul>
              </Painel>
            </div>
          )}

          {aba === "apis" && (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {(porCategoria.get("apis_abertas") ?? []).map((l) => (
                <CartaoIntegracao
                  key={l.chave}
                  titulo={l.rotulo}
                  ativo={ativos[l.chave] ?? true}
                  onToggleAtivo={(v) => setAtivos((s) => ({ ...s, [l.chave]: v }))}
                  ultimoTeste={resultadoTeste[l.chave]}
                  testando={testando[l.chave] ?? false}
                  onTestar={() => void testar(l.chave)}
                  salvando={salvando[l.chave] ?? false}
                  onSalvar={() => void salvar(l.chave)}
                >
                  <FormularioConfigGenerico
                    valor={edicoes[l.chave] ?? {}}
                    onChange={(v) => setEdicoes((s) => ({ ...s, [l.chave]: v }))}
                  />
                </CartaoIntegracao>
              ))}
            </div>
          )}

          {aba === "hardware" && (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {(porCategoria.get("hardware") ?? []).map((l) => (
                <CartaoIntegracao
                  key={l.chave}
                  titulo={l.rotulo}
                  ativo={ativos[l.chave] ?? true}
                  onToggleAtivo={(v) => setAtivos((s) => ({ ...s, [l.chave]: v }))}
                  ultimoTeste={resultadoTeste[l.chave]}
                  testando={testando[l.chave] ?? false}
                  onTestar={() => void testar(l.chave)}
                  salvando={salvando[l.chave] ?? false}
                  onSalvar={() => void salvar(l.chave)}
                >
                  <FormularioConfigGenerico
                    valor={edicoes[l.chave] ?? {}}
                    onChange={(v) => setEdicoes((s) => ({ ...s, [l.chave]: v }))}
                  />
                </CartaoIntegracao>
              ))}

              <Painel titulo="Endpoint de ingestão real (o que o ESP32 chama)">
                <div className="flex items-center gap-2">
                  <code className="numero flex-1 truncate rounded border border-linha bg-background px-2 py-1.5 text-xs">
                    POST {endpointIngestao}
                  </code>
                  <Botao
                    tamanho="sm"
                    onClick={() => {
                      void navigator.clipboard.writeText(endpointIngestao);
                    }}
                    titulo="Copiar URL"
                  >
                    <Copy className="size-3.5" aria-hidden />
                  </Botao>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Autenticado por token de dispositivo (gerado uma vez em{" "}
                  <Link2 className="inline size-3" aria-hidden /> /provisionamento). Parâmetros:{" "}
                  <code className="numero">
                    id, token, lat, lon, timestamp, speed(nós), bearing, altitude, sat, hdop,
                    impacto(g), vbat, fw, fix, fallback
                  </code>{" "}
                  — via querystring ou corpo JSON/form. Contrato completo em /documentacao.
                </p>
              </Painel>
            </div>
          )}

          {aba === "politicas" && politicas && (
            <Painel
              titulo="Políticas e limiares de risco"
              acoes={
                <Botao
                  tamanho="sm"
                  variante="primario"
                  onClick={() => void salvarPoliticasAgora()}
                  disabled={salvandoPoliticas}
                >
                  {salvandoPoliticas ? "Salvando…" : "Salvar políticas"}
                </Botao>
              }
            >
              <p className="mb-3 text-xs text-muted-foreground">
                Persistidas no servidor e válidas para todos os usuários — inclusive a ingestão real
                de telemetria.
              </p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {Object.entries(politicas).map(([k, v]) => (
                  <CampoConfig
                    key={k}
                    chave={k}
                    valor={v}
                    onChange={(novo) =>
                      setPoliticas((s) => ({ ...(s ?? {}), [k]: novo as number | boolean }))
                    }
                  />
                ))}
              </div>
            </Painel>
          )}
        </>
      )}
    </Shell>
  );
}
