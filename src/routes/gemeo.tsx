import { createFileRoute, Link } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Boxes, CloudRain, Crosshair, RefreshCw, Route as RotaIcone, Sun } from "lucide-react";
import { useCatalogo, useEscopo, useEstado } from "@/app/estado";
import { Shell, Cabecalho } from "@/componentes/layout";
import { Painel, Vazio, Botao, ErroBloco } from "@/componentes/comuns";
import { ListaFrota } from "@/componentes/simulador/gemeo/lista-frota";
import { montarFrotaGemeo } from "@/simulador/gemeo/frota";
import { LADO, aoTrocarGrade } from "@/dominio/campo3d/terreno";
import {
  CHUVA_SATURACAO_MM,
  aoMudarClima,
  climaCena,
  definirClimaCena,
  type ClimaCena,
  type RotaSegura,
} from "@/dominio/campo3d/solo";
import { obterClima } from "@/dominio/ambiente.functions";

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

  const [fazendaId, setFazendaId] = useState("");
  const [seguindo, setSeguindo] = useState<string | null>(null);
  const [hora, setHora] = useState(14);
  const [enquadrarEm, setEnquadrarEm] = useState(0);
  /** "Relevo ajustado por N medições da máquina" — o selo do gêmeo fiel. */
  const [ajusteRelevo, setAjusteRelevo] = useState<string | null>(null);
  const [refinoIA, setRefinoIA] = useState<string | null>(null);
  const [versaoCamadas, setVersaoCamadas] = useState(0);
  /** Clima na sede (Open-Meteo) — é o que molha o chão da cena. */
  const [clima, setClima] = useState<ClimaCena>(() => climaCena());
  /** Chuva forçada pelo operador para ver o efeito. Sempre rotulada como simulação. */
  const [chuvaSimulada, setChuvaSimulada] = useState<number | null>(null);
  const chuvaSimuladaRef = useRef<number | null>(null);
  chuvaSimuladaRef.current = chuvaSimulada;
  /** O último clima REAL recebido, para voltar a ele depois de simular. */
  const climaReal = useRef<ClimaCena | null>(null);
  /** Rota segura da máquina seguida até a sede, vinda da cena. */
  const [rota, setRota] = useState<RotaSegura | null>(null);
  /** A grade CRUA do banco: o refino parte sempre dela, nunca de si mesmo. */
  const baseRelevo = useRef<{
    alturas: Float32Array;
    res: number;
    ladoM: number;
    cotaMediaM: number;
    rotulo: string;
  } | null>(null);
  const medicoesUsadas = useRef(0);

  // A unidade da sessão é o padrão; a troca aqui é local, para comparar
  // unidades sem mexer no escopo do resto do portal.
  useEffect(() => {
    if (!fazendaId && escopo.fazendaId) setFazendaId(escopo.fazendaId);
  }, [escopo.fazendaId, fazendaId]);

  /**
   * O terreno da unidade: mesmo contrato do /campo-3d. Ao trocar de fazenda,
   * o campo ganha o tamanho real dela; se houver relevo salvo (upload do CAR
   * ou de MDE feito em qualquer tela), ele volta a valer aqui também — e a
   * imagem de satélite vem por cima, buscada ao vivo. `aoTrocarGrade` (na
   * TelaGemeo) reconstrói a cena sozinho quando qualquer parte disso muda.
   */
  const fazendaTerreno = catalogo.FAZENDAS.find((f) => f.id === fazendaId);
  const areaHaTerreno = fazendaTerreno?.areaHa ?? 0;

  useEffect(() => aoMudarClima(() => setClima(climaCena())), []);

  // O cabeçalho cita `LADO`, que muda quando a grade real chega do banco
  // (depois do primeiro render). Sem isto ele mostrava o lado provisório —
  // "550 m" para um campo que já tinha 1.864 m.
  useEffect(() => aoTrocarGrade(() => setVersaoCamadas((v) => v + 1)), []);

  /**
   * Chuva real na sede da unidade. A mesma fonte (Open-Meteo) e a mesma
   * variável (acumulado de 24 h) que entram no score — aqui elas viram lama e
   * poça na cena. Se o operador estiver simulando, o dado real fica guardado
   * para o botão "voltar ao dado real".
   */
  useEffect(() => {
    if (!fazendaTerreno) return;
    let vivo = true;
    void obterClima({ data: { lat: fazendaTerreno.lat, lon: fazendaTerreno.lon } })
      .then((c) => {
        if (!vivo) return;
        const real: ClimaCena = {
          chuva24hMm: c.precipitacao24hMm,
          chuva1hMm: c.precipitacao1hMm,
          umidadeSoloPct: c.umidadeSoloPct,
          fonte: "open-meteo",
          coletadoEm: new Date().toISOString(),
        };
        climaReal.current = real;
        if (chuvaSimuladaRef.current === null) definirClimaCena(real);
      })
      .catch(() => {
        if (!vivo) return;
        climaReal.current = null;
        if (chuvaSimuladaRef.current === null) definirClimaCena({ fonte: "indisponivel" });
      });
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fazendaTerreno?.lat, fazendaTerreno?.lon]);

  const simularChuva = (mm: number | null) => {
    setChuvaSimulada(mm);
    if (mm === null) {
      definirClimaCena(
        climaReal.current ?? {
          chuva24hMm: 0,
          chuva1hMm: 0,
          umidadeSoloPct: 0,
          fonte: "indisponivel",
          coletadoEm: null,
        },
      );
    } else {
      definirClimaCena({ chuva24hMm: mm, fonte: "simulado" });
    }
  };
  useEffect(() => {
    if (!fazendaId || !fazendaTerreno) return;
    let vivo = true;
    void (async () => {
      const terreno = await import("@/dominio/campo3d/terreno");
      if (!vivo) return;
      // Fazenda nova, mundo limpo — a divisa/cobertura da anterior não pode
      // sobrar em cima do mapa novo (estado do terreno é global).
      terreno.voltarAoProcedural();
      baseRelevo.current = null;
      medicoesUsadas.current = 0;
      setAjusteRelevo(null);
      setRefinoIA(null);
      terreno.ajustarCampoAArea(areaHaTerreno);
      try {
        const { obterGradeTerreno } = await import("@/dominio/campo3d/terreno.functions");
        const r = await obterGradeTerreno({ data: { fazendaId } });
        if (!vivo || r.degradado || !r.grade) return;
        const { base64ParaAlturas } = await import("@/dominio/campo3d/mde");
        const grade = r.grade;
        const alturasBanco = base64ParaAlturas(grade.alturasB64);
        baseRelevo.current = {
          alturas: alturasBanco,
          res: grade.res,
          ladoM: grade.ladoM,
          cotaMediaM: grade.cotaMediaM,
          rotulo: grade.rotulo,
        };
        medicoesUsadas.current = 0;
        setAjusteRelevo(null);
        terreno.definirGradeReal({
          fonte: "mde",
          lado: grade.ladoM,
          res: grade.res,
          alturas: alturasBanco,
          rotulo: grade.rotulo,
        });
        void (async () => {
          try {
            const { baixarCarZip } = await import("@/dominio/catalogo.functions");
            const z = await baixarCarZip({ data: { fazendaId } });
            if (!vivo || !z.b64) return;
            const { lerCar, poligonosEmMetros } = await import("@/dominio/campo3d/car");
            const bytes = Uint8Array.from(atob(z.b64), (c) => c.charCodeAt(0));
            const { imovel } = await lerCar(bytes);
            if (!vivo) return;
            terreno.definirRecorteCar({ codigo: imovel.codigo, ...poligonosEmMetros(imovel) });
          } catch (e) {
            console.warn("Recorte do CAR indisponível:", e);
          }
        })();
        try {
          const { montarTexturaSatelite } = await import("@/dominio/campo3d/satelite");
          const foto = await montarTexturaSatelite({
            lat: fazendaTerreno.lat,
            lon: fazendaTerreno.lon,
            ladoM: grade.ladoM,
          });
          if (!vivo) return;
          const { montarCobertura } = await import("@/dominio/campo3d/cobertura");
          terreno.definirCobertura(montarCobertura(foto, "satélite"), false);
          // O ZIP re-parseado em paralelo geralmente já definiu o recorte —
          // se sim, as camadas vão pintadas no chão também.
          const recorteAgora = terreno.recorteCarAtual();
          if (recorteAgora) {
            const { pintarCamadasNaTextura } = await import("@/dominio/campo3d/satelite");
            terreno.definirTexturaSatelite(await pintarCamadasNaTextura(foto, recorteAgora));
          } else {
            terreno.definirTexturaSatelite(foto);
          }
          // Automático E correto: portão de cor transforma o retângulo da IA
          // em forma — só pinta onde a foto concorda.
          void (async () => {
            const { refinarCoberturaAutomatica } = await import("@/dominio/campo3d/refino-auto");
            const r = await refinarCoberturaAutomatica({
              fazendaId,
              salvas: grade.deteccoesIA.length
                ? { deteccoes: grade.deteccoesIA, modelo: grade.modeloIA }
                : null,
            });
            if (!vivo || !r.ok) return;
            setRefinoIA(
              `IA: ${r.resumo.construcoes} construção(ões), ${r.resumo.agua} água(s), ${r.resumo.mata} mata(s)`,
            );
          })();
        } catch (e) {
          console.warn("Imagem de satélite indisponível:", e);
        }
      } catch {
        // Sem servidor (ou sem tabela): o campo procedural no tamanho real basta.
      }
    })();
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fazendaId, areaHaTerreno]);

  /**
   * RELEVO MEDIDO PELA MÁQUINA — a ideia do operador virou laço: cada pacote
   * REAL traz a altitude do GPS, e por onde o trator passa o relevo do gêmeo
   * é corrigido para o que a máquina mediu (viés de GPS removido pela
   * mediana, picos descartados, correção morrendo longe do rastro —
   * `relevo-medido.ts`). Reprocessa a cada 10 medições novas, sempre a
   * partir da grade crua do banco.
   */
  useEffect(() => {
    const base = baseRelevo.current;
    if (!base || !fazendaTerreno) return;
    const dispositivosDaFazenda = new Set(
      catalogo.DISPOSITIVOS.filter((d) => d.fazendaId === fazendaId).map((d) => d.deviceId),
    );
    if (!dispositivosDaFazenda.size) return;
    const reais = estado.telemetriaRecente.filter(
      (t) =>
        dispositivosDaFazenda.has(t.deviceId) &&
        !t.simulado &&
        t.fixValido &&
        !t.posicaoFallback &&
        Number.isFinite(t.altitudeM) &&
        t.altitudeM !== 0,
    );
    if (reais.length < 8 || reais.length < medicoesUsadas.current + 10) return;
    let vivo = true;
    void (async () => {
      const { latLonParaLocal } = await import("@/dominio/campo3d/sensores");
      const { refinarGradePorMedicoes } = await import("@/dominio/campo3d/relevo-medido");
      const terreno = await import("@/dominio/campo3d/terreno");
      if (!vivo) return;
      const medicoes = reais.map((t) => {
        const pLocal = latLonParaLocal(t.lat, t.lon, fazendaTerreno.lat, fazendaTerreno.lon);
        return { x: pLocal.x, z: pLocal.z, altitudeM: t.altitudeM };
      });
      const r = refinarGradePorMedicoes(
        base.alturas,
        base.res,
        base.ladoM,
        base.cotaMediaM,
        medicoes,
      );
      if (!r || !vivo) return;
      medicoesUsadas.current = reais.length;
      terreno.definirGradeReal({
        fonte: "mde",
        lado: base.ladoM,
        res: base.res,
        alturas: r.alturas,
        rotulo: base.rotulo + ` · ajustado por ${r.pontosUsados} medições da máquina`,
      });
      setAjusteRelevo(
        `relevo ajustado por ${r.pontosUsados} medições (até ${r.maiorAjusteM.toFixed(1)} m)`,
      );
    })();
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado.telemetriaRecente, fazendaId, fazendaTerreno]);

  /** Alterna uma camada: guarda a escolha, repinta o chão e avisa a cena. */
  const alternarCamada = async (
    chave: import("@/dominio/campo3d/terreno").VisibilidadeCamadas extends infer V
      ? keyof V
      : never,
    visivel: boolean,
  ) => {
    const terreno = await import("@/dominio/campo3d/terreno");
    terreno.definirCamadaVisivel(chave, visivel);
    const foto = terreno.texturaSateliteMesmoOculta();
    const recorte = terreno.recorteCarAtual();
    if (foto && recorte) {
      const { pintarCamadasNaTextura } = await import("@/dominio/campo3d/satelite");
      terreno.definirTexturaSatelite(await pintarCamadasNaTextura(foto, recorte));
    } else {
      terreno.notificarCamadas();
    }
    setVersaoCamadas((v) => v + 1);
  };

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
      }),
    // `versaoCamadas` sobe a cada troca de grade (`aoTrocarGrade`): a frota
    // decide "fora do campo" e encosta na borda usando o LADO vivo, e o lado
    // muda quando a grade real chega do banco — sem isto, uma máquina a 900 m
    // da sede ficava "fora dos 800 m" para sempre num campo de 5,9 km.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fazendaId, catalogo.FAZENDAS, catalogo.EQUIPAMENTOS, estado.estados, versaoCamadas],
  );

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
              >
                <div className="pointer-events-none absolute bottom-3 left-1/2 hidden -translate-x-1/2 rounded bg-painel/80 px-2 py-1 text-[10px] text-muted-foreground md:block">
                  arrastar gira · roda aproxima · botão direito desloca · a baliza verde é
                  telemetria de campo, a roxa é do simulador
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
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex min-w-[220px] flex-1 items-center gap-2 text-xs text-muted-foreground">
                <Sun className="size-3.5 shrink-0" aria-hidden />
                Hora do dia
                <input
                  type="range"
                  min={5}
                  max={20}
                  step={0.5}
                  value={hora}
                  onChange={(e) => setHora(Number(e.target.value))}
                  className="flex-1"
                />
                <span className="numero w-12 text-right text-foreground">{hora.toFixed(1)} h</span>
              </label>
              <p className="text-[11px] text-muted-foreground">
                A iluminação é enfeite. O que é dado: posição, rumo e velocidade de cada pacote, e a
                altura do terreno sob a máquina, lida do mesmo campo de alturas que a física do
                simulador dirigível usa.
              </p>
            </div>

            <div className="mt-3 border-t border-linha pt-3">
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex min-w-[220px] flex-1 items-center gap-2 text-xs text-muted-foreground">
                  <CloudRain className="size-3.5 shrink-0" aria-hidden />
                  Chuva 24 h
                  <input
                    type="range"
                    min={0}
                    max={Math.round(CHUVA_SATURACAO_MM * 1.5)}
                    step={1}
                    value={Math.min(
                      Math.round(CHUVA_SATURACAO_MM * 1.5),
                      Math.round(chuvaSimulada ?? clima.chuva24hMm),
                    )}
                    onChange={(e) => simularChuva(Number(e.target.value))}
                    className="flex-1"
                  />
                  <span className="numero w-16 text-right text-foreground">
                    {(chuvaSimulada ?? clima.chuva24hMm).toFixed(0)} mm
                  </span>
                </label>
                <p className="text-[11px] text-muted-foreground">
                  {chuvaSimulada !== null ? (
                    <>
                      <span className="selo selo-simulado mr-1">simulação</span>
                      Chuva forçada para ver o efeito no chão — não é dado.{" "}
                      {climaReal.current && (
                        <button
                          type="button"
                          className="text-primary hover:underline"
                          onClick={() => simularChuva(null)}
                        >
                          voltar ao dado real ({climaReal.current.chuva24hMm.toFixed(1)} mm)
                        </button>
                      )}
                    </>
                  ) : clima.fonte === "open-meteo" ? (
                    <>
                      Open-Meteo na sede:{" "}
                      <span className="numero text-foreground">
                        {clima.chuva24hMm.toFixed(1)} mm
                      </span>{" "}
                      nas últimas 24 h · umidade do solo{" "}
                      <span className="numero text-foreground">
                        {clima.umidadeSoloPct.toFixed(0)}%
                      </span>
                      . Onde o solo é plano e baixo, a chuva vira lama e poça na cena — é a mesma
                      variável que entra no score de risco.
                    </>
                  ) : (
                    <>
                      Clima indisponível para esta sede: o chão aparece seco. Arraste para simular
                      chuva.
                    </>
                  )}
                </p>
              </div>
            </div>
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
