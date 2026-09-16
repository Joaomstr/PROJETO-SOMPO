import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import {
  Boxes,
  CloudRain,
  Crosshair,
  Radar,
  RefreshCw,
  Route as RotaIcone,
  Sun,
} from "lucide-react";
import { useCatalogo, useEscopo, useEstado } from "@/app/estado";
import { Shell, Cabecalho } from "@/componentes/layout";
import { Painel, Vazio, Botao, ErroBloco, tempoRelativo } from "@/componentes/comuns";
import { ListaFrota } from "@/componentes/simulador/gemeo/lista-frota";
import { RecorteUrbano } from "@/componentes/simulador/gemeo/recorte-urbano";
import { montarFrotaGemeo, type MaquinaRemota } from "@/simulador/gemeo/frota";
import type { ModoCamera } from "@/simulador/gemeo/camera-gemeo";
import { LADO } from "@/dominio/campo3d/terreno";
import { useCenarioDaUnidade } from "@/componentes/simulador/gemeo/use-cenario-unidade";
import { aoMudarClima, climaCena, type ClimaCena, type RotaSegura } from "@/dominio/campo3d/solo";

// O three.js não roda no SSR e é pesado: carrega só no cliente, sob demanda.
const TelaGemeo = lazy(() =>
  import("@/componentes/simulador/gemeo/tela-gemeo").then((m) => ({ default: m.TelaGemeo })),
);

export const Route = createFileRoute("/gemeo")({
  head: () => ({
    meta: [
      { title: "Gêmeo digital · Frota em tempo real" },
      {
        name: "description",
        content:
          "Campo 3D com todos os equipamentos ativos da unidade posicionados pela telemetria mais recente recebida do rastreador — em tempo real, sem recarregar a página.",
      },
      { property: "og:title", content: "Gêmeo digital · Frota em tempo real" },
      {
        property: "og:description",
        content: "A frota inteira no terreno da fazenda, movida pelos pacotes de telemetria reais.",
      },
    ],
  }),
  component: GemeoDigital,
});

function GemeoDigital() {
  const estado = useEstado();
  const catalogo = useCatalogo();
  const escopo = useEscopo();
  const navigate = useNavigate({ from: "/gemeo" });

  const [fazendaId, setFazendaId] = useState("");
  const [seguindo, setSeguindo] = useState<string | null>(null);
  const [enquadrarEm, setEnquadrarEm] = useState(0);
  const [modoCamera, setModoCamera] = useState<ModoCamera>("orbita");
  /** Clima na sede (Open-Meteo) — é o que molha o chão da cena. */
  const [clima, setClima] = useState<ClimaCena>(() => climaCena());
  /** Rota segura da máquina seguida até a sede, vinda da cena. */
  const [rota, setRota] = useState<RotaSegura | null>(null);

  // A unidade da sessão é o padrão; a troca aqui é local, para comparar
  // unidades sem mexer no escopo do resto do portal.
  useEffect(() => {
    if (!fazendaId && escopo.fazendaId) setFazendaId(escopo.fazendaId);
  }, [escopo.fazendaId, fazendaId]);

  /**
   * O terreno da unidade — relevo salvo, foto de satélite, CAR, cena
   * pré-montada, clima e o ajuste do relevo pelas medições da máquina — vem
   * do carregador compartilhado com a ficha do equipamento
   * (`use-cenario-unidade.ts`): ir daqui para a ficha e voltar não baixa
   * nada de novo. `aoTrocarGrade` (na TelaGemeo) reconstrói a cena sozinho
   * quando qualquer parte disso muda.
   */
  const { cenaPronta, ajusteRelevo, refinoIA, versaoCamadas, alternarCamada } =
    useCenarioDaUnidade(fazendaId);

  useEffect(() => aoMudarClima(() => setClima(climaCena())), []);

  const fazendasVisiveis = useMemo(
    () => catalogo.FAZENDAS.filter((f) => escopo.permitidas.includes(f.id)),
    [catalogo.FAZENDAS, escopo.permitidas],
  );

  /**
   * A frota, recalculada a cada emissão do motor.
   *
   * É AQUI que o tempo real acontece, e ele não custa nada: `motor.ts` já assina
   * `eventos_telemetria` (canal `motor-telemetria`), refaz `estados` quando um
   * pacote entra e emite. Este `useMemo` depende de `estado.estados`, que muda
   * de identidade a cada emissão — então cada pacote novo vira, sem polling e
   * sem canal paralelo, uma frota nova e uma pose nova na cena.
   */
  const frota = useMemo(
    () =>
      montarFrotaGemeo({
        fazendaId,
        fazendas: catalogo.FAZENDAS,
        equipamentos: catalogo.EQUIPAMENTOS,
        estados: estado.estados,
        // Cena pré-montada: a frota é projetada do centro DELA, para o carro
        // cair na rua desenhada mesmo com a sede cadastrada alguns metros fora.
        centro: cenaPronta?.centro ?? null,
      }),
    // `versaoCamadas` sobe a cada troca de grade (`aoTrocarGrade`): a frota
    // decide "fora do campo" e encosta na borda usando o LADO vivo, e o lado
    // muda quando a grade real chega do banco — sem isto, uma máquina a 900 m
    // da sede ficava "fora dos 800 m" para sempre num campo de 5,9 km.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      fazendaId,
      catalogo.FAZENDAS,
      catalogo.EQUIPAMENTOS,
      estado.estados,
      versaoCamadas,
      cenaPronta,
    ],
  );

  /**
   * Hora da cena: a do ÚLTIMO pacote medido na unidade — não um controle. O
   * sol fica onde estava quando a telemetria foi medida; sem pacote, hora
   * atual. Recalcula a cada emissão do motor, como a frota.
   */
  const ultimoPacote = useMemo(() => {
    let melhor: MaquinaRemota | null = null;
    for (const m of frota.comPosicao) if (!melhor || m.medidoEm > melhor.medidoEm) melhor = m;
    return melhor;
  }, [frota.comPosicao]);
  // Só no cliente: no servidor não há pacote nem relógio do operador, e um
  // "HH:MM" calculado lá não bateria com o do navegador na hidratação.
  const [horaCena, setHoraCena] = useState({ valor: 12, texto: "--:--" });
  useEffect(() => {
    const d = ultimoPacote ? new Date(ultimoPacote.medidoEm) : new Date();
    setHoraCena({
      valor: d.getHours() + d.getMinutes() / 60,
      texto: `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`,
    });
  }, [ultimoPacote]);
  const hora = horaCena.valor;

  // Seguir uma máquina que saiu do campo (perdeu posição) não faz sentido.
  useEffect(() => {
    if (seguindo && !frota.comPosicao.some((m) => m.equipamentoId === seguindo)) setSeguindo(null);
  }, [frota.comPosicao, seguindo]);

  const simulados = frota.comPosicao.filter((m) => m.simulado).length;
  const reais = frota.comPosicao.length - simulados;
  const fazenda = fazendasVisiveis.find((f) => f.id === fazendaId);
  const semFrotaCadastrada = frota.comPosicao.length === 0 && frota.semPosicao.length === 0;

  return (
    <Shell>
      <Cabecalho
        titulo="Gêmeo digital"
        descricao={`Todos os equipamentos ativos da unidade sobre o terreno da fazenda, cada um no ponto que o último pacote de telemetria mediu. A posição chega por Realtime do Supabase — nada é recarregado à mão. O campo modelado tem ${LADO} m de lado, ancorado na sede cadastrada.`}
        acoes={
          <>
            {reais > 0 && <span className="selo selo-baixo">{reais} com dado real</span>}
            {refinoIA && <span className="selo selo-simulado">{refinoIA}</span>}
            {ajusteRelevo && (
              <span
                className="selo selo-baixo"
                title="Onde a máquina passou, o relevo é o que o GPS dela mediu — viés removido pela mediana, picos descartados"
              >
                {ajusteRelevo}
              </span>
            )}
            {simulados > 0 && <span className="selo selo-simulado">{simulados} simulado(s)</span>}
            <Botao
              tamanho="sm"
              variante={modoCamera === "drone" ? "primario" : "secundario"}
              onClick={() => setModoCamera((m) => (m === "drone" ? "orbita" : "drone"))}
              titulo="Câmera livre como um drone com gimbal: WASD anda, Space/Q sobe e desce, Shift acelera, setas ou o mouse giram (tecla V)"
            >
              <Radar className="size-3.5" aria-hidden />{" "}
              {modoCamera === "drone" ? "Modo drone ligado" : "Modo drone"}
            </Botao>
            <Botao tamanho="sm" onClick={() => setEnquadrarEm(Date.now())}>
              <Crosshair className="size-3.5" aria-hidden /> Enquadrar frota
            </Botao>
          </>
        }
      />

      {estado.erroCarga && (
        <div className="mb-4">
          <ErroBloco
            titulo="Falha ao carregar o catálogo e a telemetria"
            descricao={estado.erroCarga}
          />
        </div>
      )}

      {!estado.sessao?.real && (
        <div className="mb-4 rounded-lg border border-linha bg-superficie-alta px-4 py-3 text-xs text-muted-foreground">
          Esta sessão não é autenticada no Supabase, então o portal não carrega catálogo nem
          telemetria: o gêmeo vai aparecer vazio. Entre com a conta real para ver a frota.
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        {/* ---------------- cena ---------------- */}
        <div className="space-y-3">
          <div className="relative h-[70vh] min-h-[480px] overflow-hidden rounded-lg border border-linha">
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                  Carregando o motor 3D…
                </div>
              }
            >
              <TelaGemeo
                maquinas={frota.comPosicao}
                seguindo={seguindo}
                hora={hora}
                enquadrarEm={enquadrarEm}
                aoRota={setRota}
                modoCamera={modoCamera}
                aoMudarModoCamera={setModoCamera}
                // Clique no trator: a ficha dele abre com esta cena numa janela
                // ao lado, seguindo a máquina — ver equipamentos.$id.tsx.
                aoClicarMaquina={(id) =>
                  void navigate({
                    to: "/equipamentos/$id",
                    params: { id },
                    search: { gemeo: true },
                  })
                }
              >
                <div className="pointer-events-none absolute bottom-3 left-1/2 hidden -translate-x-1/2 rounded bg-painel/80 px-2 py-1 text-[10px] text-muted-foreground md:block">
                  {modoCamera === "drone"
                    ? "drone: WASD anda · Space/Q sobe e desce · Shift acelera · setas ou arrastar giram · V volta à órbita"
                    : "arrastar gira · roda aproxima · botão direito desloca · setas/WASD deslocam · V liga o drone"}{" "}
                  · clique numa máquina para abrir a ficha dela · a baliza verde é telemetria de
                  campo, a roxa é do simulador
                </div>
                {seguindo && rota && (
                  <div className="pointer-events-none absolute left-3 top-3 rounded bg-painel/85 px-2.5 py-1.5 text-[11px] text-foreground">
                    <span className="flex items-center gap-1.5 font-medium">
                      <RotaIcone className="size-3.5 text-[#d9a010]" aria-hidden />
                      Rota segura até a sede
                    </span>
                    {rota.bloqueada ? (
                      <span className="text-risco-critico">
                        sem caminho que não cruze zona não-vai
                      </span>
                    ) : (
                      <span className="numero text-muted-foreground">
                        {rota.comprimentoM.toFixed(0)} m
                        {rota.emAtencaoM > 0
                          ? ` · ${rota.emAtencaoM.toFixed(0)} m em zona de atenção`
                          : " · só por área livre"}
                      </span>
                    )}
                  </div>
                )}
              </TelaGemeo>
            </Suspense>
          </div>

          <Painel titulo="Ambiente da cena">
            <div className="grid gap-3 text-xs sm:grid-cols-2">
              <div className="flex items-start gap-2">
                <Sun className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                <div>
                  <p className="text-muted-foreground">Hora da cena</p>
                  <p className="numero text-sm text-foreground">{horaCena.texto}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {ultimoPacote
                      ? `do último pacote medido — ${ultimoPacote.nome}, ${tempoRelativo(ultimoPacote.medidoEm)}`
                      : "sem telemetria nesta unidade: hora atual"}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <CloudRain className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                <div>
                  <p className="text-muted-foreground">Chuva nas últimas 24 h na sede</p>
                  {clima.fonte === "open-meteo" ? (
                    <>
                      <p className="numero text-sm text-foreground">
                        {clima.chuva24hMm.toFixed(1)} mm · solo {clima.umidadeSoloPct.toFixed(0)}%
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Open-Meteo — o mesmo clima que entra no score de cada pacote. Onde o solo é
                        plano e baixo, vira lama e poça na cena.
                      </p>
                    </>
                  ) : (
                    <p className="text-[11px] text-muted-foreground">
                      Clima indisponível para esta sede: o chão aparece seco.
                    </p>
                  )}
                </div>
              </div>
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">
              Nada aqui é controle: a luz segue a hora da telemetria e a umidade segue o clima da
              unidade. O que é dado de máquina: posição, rumo, velocidade e a altura do terreno sob
              ela.
            </p>
          </Painel>

          <Painel titulo="Camadas">
            <CamadasDoGemeo aoAlternar={alternarCamada} versao={versaoCamadas} />
          </Painel>
        </div>

        {/* ---------------- frota ---------------- */}
        <div className="space-y-3">
          <Painel
            titulo="Unidade"
            acoes={
              <Link to="/campo-3d" className="text-[11px] text-primary hover:underline">
                gerar telemetria
              </Link>
            }
          >
            {fazendasVisiveis.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Nenhuma unidade cadastrada nas suas permissões.
              </p>
            ) : (
              <select
                value={fazendaId}
                onChange={(e) => {
                  setFazendaId(e.target.value);
                  setSeguindo(null);
                  setEnquadrarEm(Date.now());
                }}
                className="h-9 w-full rounded-md border border-linha bg-superficie-alta px-2 text-sm text-foreground"
              >
                {fazendasVisiveis.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nome} — {f.municipio}/{f.uf}
                  </option>
                ))}
              </select>
            )}
            {fazenda && (
              <p className="mt-2 text-[11px] text-muted-foreground">
                Sede em{" "}
                <span className="numero">
                  {fazenda.lat.toFixed(5)}, {fazenda.lon.toFixed(5)}
                </span>{" "}
                — é a âncora que converte latitude/longitude em metros do campo.
              </p>
            )}
            {frota.sede === null && fazenda && (
              <p className="mt-2 text-[11px] text-risco-alto">
                Esta unidade não tem coordenada de sede utilizável: sem âncora, nenhuma posição pode
                ser convertida para o campo.
              </p>
            )}
          </Painel>

          {/*
            Só aparece na unidade com cena pré-montada (a Anália Franco): resume o
            quarteirão que veio pronto. Fazenda não tem quarteirão, e a busca ao
            vivo na Overpass saiu da tela — ver recorte-urbano.tsx.
          */}
          <RecorteUrbano pronto={cenaPronta?.quarteirao ?? null} />

          <Painel titulo="Frota" semCorpo={semFrotaCadastrada}>
            {semFrotaCadastrada ? (
              <Vazio
                titulo="Nenhum equipamento nesta unidade"
                descricao={
                  estado.carregando
                    ? "Carregando o catálogo do banco…"
                    : "Cadastre a frota em /fazendas. O gêmeo mostra a frota real — não há máquina de demonstração."
                }
                acao={
                  <Botao tamanho="sm" onClick={() => setEnquadrarEm(Date.now())}>
                    <RefreshCw className="size-3.5" aria-hidden /> Reenquadrar
                  </Botao>
                }
              />
            ) : (
              <ListaFrota
                comPosicao={frota.comPosicao}
                semPosicao={frota.semPosicao}
                seguindo={seguindo}
                aoSeguir={setSeguindo}
              />
            )}
          </Painel>

          <Painel titulo="Como ler esta tela">
            <ul className="space-y-1.5 text-[11px] text-muted-foreground">
              <li className="flex gap-2">
                <Boxes className="mt-px size-3.5 shrink-0" aria-hidden />
                Cada máquina fica onde o último pacote disse. Entre um pacote e o seguinte o
                movimento é suavizado só para a cena não piscar — o dado é o pacote, não o caminho
                desenhado.
              </li>
              <li className="flex gap-2">
                <Boxes className="mt-px size-3.5 shrink-0" aria-hidden />
                Baliza verde: telemetria de campo. Baliza roxa: telemetria do simulador (/campo-3d),
                marcada como simulada pelo servidor. Cinza: sem contato dentro da janela esperada —
                a máquina segue no último ponto conhecido.
              </li>
              <li className="flex gap-2">
                <Boxes className="mt-px size-3.5 shrink-0" aria-hidden />
                Equipamento sem posição medida não é desenhado. Ele aparece na lista, com o motivo.
              </li>
              <li className="flex gap-2">
                <Crosshair className="mt-px size-3.5 shrink-0" aria-hidden />
                Clique numa máquina no campo (ou no rótulo dela) para abrir a ficha do equipamento
                com esta cena ao lado, seguindo a máquina enquanto a telemetria chega. Pela lista, o
                nome abre a ficha comum.
              </li>
              {cenaPronta && (
                <li className="flex gap-2">
                  <Boxes className="mt-px size-3.5 shrink-0" aria-hidden />
                  Nesta unidade ({cenaPronta.nome}) o chão é uma cena pré-montada: relevo LiDAR da
                  Prefeitura (GeoSampa 2017) só com o terreno, prédios do OpenStreetMap com a altura
                  medida e ruas desenhadas do mapa, na mesma projeção da telemetria.
                  {cenaPronta.desvioM > 5
                    ? ` A sede cadastrada está a ${Math.round(cenaPronta.desvioM)} m do centro da cena; a frota é projetada a partir do centro da cena, para cair na rua certa.`
                    : ""}
                </li>
              )}
              <li className="flex gap-2">
                <RotaIcone className="mt-px size-3.5 shrink-0" aria-hidden />O chão é a foto de
                satélite por cima de textura real de solo — terra, capim, brita e chão de mata,
                conforme o CAR e a imagem dizem. A camada Navegabilidade e a rota âmbar (ao seguir
                uma máquina) decretam não-vai só com dado — APP e Reserva Legal do CAR, água,
                declive medido, fora do imóvel; mata e construção vistas na imagem só pedem atenção.
                Nenhuma altura é inventada.
              </li>
            </ul>
          </Painel>
        </div>
      </div>
    </Shell>
  );
}

/* ------------------------------------------------------------------ */
/* Filtros de camada com legenda                                       */
/* ------------------------------------------------------------------ */

const CAMADAS_LEGENDA: Array<{
  chave: keyof import("@/dominio/campo3d/terreno").VisibilidadeCamadas;
  rotulo: string;
  cor: string;
  dica: string;
}> = [
  {
    chave: "contorno",
    rotulo: "Perímetro do imóvel",
    cor: "#2b6cb0",
    dica: "A divisa oficial do CAR — até onde a fazenda vai.",
  },
  {
    chave: "app",
    rotulo: "APP (preservação)",
    cor: "#0e9f9f",
    dica: "Área de Preservação Permanente — máquina não deve entrar.",
  },
  {
    chave: "reservaLegal",
    rotulo: "Reserva Legal",
    cor: "#1e5e2e",
    dica: "Reserva Legal averbada — área protegida do imóvel.",
  },
  {
    chave: "arvores",
    rotulo: "Mata (árvores 3D)",
    cor: "#2e4d26",
    dica: "Árvores detectadas na imagem de satélite.",
  },
  {
    chave: "construcoes",
    rotulo: "Construções",
    cor: "#8a4a35",
    dica: "Casas e galpões detectados na imagem.",
  },
  {
    chave: "agua",
    rotulo: "Água detectada",
    cor: "#2f6f86",
    dica: "Açudes, rios e tanques detectados na imagem.",
  },
  {
    chave: "navegabilidade",
    rotulo: "Navegabilidade",
    cor: "#d9a010",
    dica:
      "Onde a máquina pode ir. Verde: livre · âmbar: atenção (declive 8–15°, solo encharcado, " +
      "mata e construção detectadas na imagem) · vermelho hachurado: não-vai (APP, Reserva Legal, " +
      "água, declive acima de 15°, fora do imóvel). O vermelho nasce só de dado — CAR, geofence e " +
      "relevo medido; o que a imagem sugere pinta âmbar, nunca decreta.",
  },
];

function CamadasDoGemeo({
  aoAlternar,
  versao,
}: {
  aoAlternar: (
    chave: keyof import("@/dominio/campo3d/terreno").VisibilidadeCamadas,
    visivel: boolean,
  ) => Promise<void>;
  versao: number;
}) {
  const [vis, setVis] = useState<import("@/dominio/campo3d/terreno").VisibilidadeCamadas | null>(
    null,
  );
  useEffect(() => {
    let vivo = true;
    void import("@/dominio/campo3d/terreno").then((t) => {
      if (vivo) setVis(t.visibilidadeCamadas());
    });
    return () => {
      vivo = false;
    };
  }, [versao]);
  if (!vis) return null;
  return (
    <div className="space-y-1">
      {CAMADAS_LEGENDA.map((c) => (
        <label key={c.chave} className="flex items-center gap-2 text-xs" title={c.dica}>
          <input
            type="checkbox"
            checked={vis[c.chave]}
            onChange={(e) => void aoAlternar(c.chave, e.target.checked)}
          />
          <span
            className="inline-block size-3 shrink-0 rounded-sm border border-linha"
            style={{ background: c.cor }}
            aria-hidden
          />
          <span className="flex-1">{c.rotulo}</span>
        </label>
      ))}
      <p className="pt-1 text-[10px] text-muted-foreground">
        Os filtros valem para a cena e para a pintura no chão — a legenda é a mesma nos dois.
      </p>
    </div>
  );
}
