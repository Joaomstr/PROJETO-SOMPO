import { createFileRoute, Link } from "@tanstack/react-router";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  CloudRain,
  Database,
  Gamepad2,
  KeyRound,
  Pause,
  Play,
  RotateCcw,
  Send,
  Sun,
  TriangleAlert,
} from "lucide-react";
import { useCatalogo } from "@/app/estado";
import { Shell, Cabecalho } from "@/componentes/layout";
import { Painel, Botao, Campo } from "@/componentes/comuns";
import { PainelESP32 } from "@/componentes/campo3d/painel-esp32";
import { Minimapa } from "@/componentes/campo3d/minimapa";
import { HUD } from "@/componentes/campo3d/hud";
import {
  PERFIL_SIMULADOR,
  SENSORES_INICIAIS,
  extrasContratoPlano,
  localParaLatLon,
  montarPacoteRevJ,
  type Clima,
  type FalhaInjetada,
} from "@/dominio/campo3d/sensores";
import { criarVeiculo, type ComandosVeiculo, type EstadoVeiculo } from "@/dominio/campo3d/veiculo";
import { PARTIDA } from "@/dominio/campo3d/terreno";
import type { AmostraCampo, ModoCamera } from "@/componentes/campo3d/cena";

// O three.js não roda no SSR e é pesado: carrega só no cliente, sob demanda.
const CampoCanvas = lazy(() =>
  import("@/componentes/campo3d/cena").then((m) => ({ default: m.CampoCanvas })),
);

export const Route = createFileRoute("/campo-3d")({
  head: () => ({
    meta: [
      { title: "Campo 3D · Simulador da SAM-001" },
      {
        name: "description",
        content:
          "Simulador de trator com física real de suspensão, pneus e transmissão, que exercita a SAM-001 de ponta a ponta e envia telemetria pelo pipeline da plataforma.",
      },
      { property: "og:title", content: "Campo 3D · Simulador da SAM-001" },
      {
        property: "og:description",
        content: "Simulação 3D dirigível que gera telemetria real no pipeline da plataforma.",
      },
    ],
  }),
  component: Campo3D,
});

const CHAVE_CREDENCIAL = "sompo.campo3d.dispositivo.v1";

const FALHAS: Array<{ id: FalhaInjetada; rotulo: string; descricao: string }> = [
  { id: "nenhuma", rotulo: "Sem falha", descricao: "Todos os sensores respondendo." },
  {
    id: "superaquecimento",
    rotulo: "Superaquecimento",
    descricao: "Arrefecimento comprometido: o motor passa de 120 °C.",
  },
  {
    id: "vazamento_hidraulico",
    rotulo: "Vazamento hidráulico",
    descricao: "Pressão despenca para menos de 1 bar.",
  },
  {
    id: "sensor_ds18b20",
    rotulo: "DS18B20 mudo",
    descricao: "Sem temperatura do motor — avaliação degradada.",
  },
  { id: "sensor_dht22", rotulo: "DHT22 mudo", descricao: "Sem condição ambiente." },
  { id: "sensor_mpu6050", rotulo: "MPU6050 mudo", descricao: "Sem inclinação nem vibração." },
  {
    id: "perda_wifi",
    rotulo: "Perda de Wi-Fi",
    descricao: "A placa mede e alerta, mas nada chega ao servidor.",
  },
];

const CAMERAS: Array<{ id: ModoCamera; rotulo: string }> = [
  { id: "perseguicao", rotulo: "Perseguição" },
  { id: "cabine", rotulo: "Cabine" },
  { id: "orbital", rotulo: "Orbital" },
  { id: "cinematica", rotulo: "Cinemática" },
];

const ROTEIRO = [
  {
    titulo: "Encosta a leste",
    texto:
      "Suba o morro à direita: a inclinação passa de 30° e, se curvar rápido, uma roda perde o contato — o começo real de um tombamento.",
  },
  {
    titulo: "Margem do lago",
    texto:
      "Aproxime-se da água a noroeste. Na várzea o atrito cai a menos de 20%: acelerar faz patinar e afundar, não andar.",
  },
  {
    titulo: "Trecho pedregoso",
    texto: "Atravesse a mancha cinza a sudoeste em velocidade: a vibração passa de 0,80 g.",
  },
  {
    titulo: "Carga sustentada",
    texto: "Suba a encosta em marcha alta com chuva: o motor cruza 95 °C e depois 110 °C.",
  },
  {
    titulo: "Falhas injetadas",
    texto: "Derrube um sensor e veja a avaliação sair degradada em vez de otimista.",
  },
];

function Campo3D() {
  const catalogo = useCatalogo();
  const comandos = useRef<ComandosVeiculo>({
    acelerador: 0,
    freio: 0,
    direcao: 0,
    trocaMarcha: 0,
    travar: false,
  });
  const veiculoRef = useRef<EstadoVeiculo>(criarVeiculo(PARTIDA.x, PARTIDA.z, 0));

  const [amostra, setAmostra] = useState<AmostraCampo | null>(null);
  const [falha, setFalha] = useState<FalhaInjetada>("nenhuma");
  const [chuva, setChuva] = useState(0);
  const [horaDoDia, setHoraDoDia] = useState(14);
  const [modoCamera, setModoCamera] = useState<ModoCamera>("perseguicao");
  const [pausado, setPausado] = useState(false);
  const [reiniciarEm, setReiniciarEm] = useState(0);

  // Ingestão no banco
  const [deviceId, setDeviceId] = useState("");
  const [token, setToken] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [intervaloS, setIntervaloS] = useState(10);
  const [ultimaResposta, setUltimaResposta] = useState<Record<string, unknown> | null>(null);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  const [pacotes, setPacotes] = useState(0);
  const [transmitindo, setTransmitindo] = useState(false);
  const amostraRef = useRef<AmostraCampo | null>(null);
  const inicio = useRef(Date.now());

  /** Sede do dispositivo selecionado — ancora a posição local em lat/lon reais. */
  const sede = useMemo(() => {
    const disp = catalogo.DISPOSITIVOS.find((d) => d.deviceId === deviceId.trim());
    const faz =
      catalogo.FAZENDAS.find((f) => f.id === disp?.fazendaId) ?? catalogo.FAZENDAS[0] ?? null;
    return faz ? { lat: faz.lat, lon: faz.lon, nome: faz.nome } : null;
  }, [catalogo.DISPOSITIVOS, catalogo.FAZENDAS, deviceId]);

  useEffect(() => {
    try {
      const bruto = localStorage.getItem(CHAVE_CREDENCIAL);
      if (bruto) {
        const j = JSON.parse(bruto) as { deviceId?: string; token?: string };
        setDeviceId(j.deviceId ?? "");
        setToken(j.token ?? "");
      }
    } catch {
      /* credencial corrompida: o operador digita de novo */
    }
  }, []);

  const aoAmostrar = useCallback((a: AmostraCampo) => {
    amostraRef.current = a;
    setAmostra(a);
  }, []);

  /* ---------------- teclado ---------------- */
  useEffect(() => {
    const pressionadas = new Set<string>();

    const atualizar = () => {
      const c = comandos.current;
      c.acelerador = pressionadas.has("KeyW") || pressionadas.has("ArrowUp") ? 1 : 0;
      c.freio = pressionadas.has("KeyS") || pressionadas.has("ArrowDown") ? 1 : 0;
      const esq = pressionadas.has("KeyA") || pressionadas.has("ArrowLeft");
      const dir = pressionadas.has("KeyD") || pressionadas.has("ArrowRight");
      c.direcao = (dir ? 1 : 0) - (esq ? 1 : 0);
      c.travar = pressionadas.has("Space");
    };

    const digitando = () => {
      const t = document.activeElement?.tagName;
      return t === "INPUT" || t === "TEXTAREA" || t === "SELECT";
    };

    const baixo = (e: KeyboardEvent) => {
      if (digitando()) return;
      // Troca de marcha é evento, não estado: dispara uma vez por toque.
      if (e.code === "KeyE" && !e.repeat) {
        comandos.current.trocaMarcha = 1;
        setTimeout(() => (comandos.current.trocaMarcha = 0), 30);
        e.preventDefault();
        return;
      }
      if (e.code === "KeyQ" && !e.repeat) {
        comandos.current.trocaMarcha = -1;
        setTimeout(() => (comandos.current.trocaMarcha = 0), 30);
        e.preventDefault();
        return;
      }
      if (e.code === "KeyC" && !e.repeat) {
        setModoCamera((m) => {
          const i = CAMERAS.findIndex((x) => x.id === m);
          return CAMERAS[(i + 1) % CAMERAS.length]!.id;
        });
        e.preventDefault();
        return;
      }
      if (!pressionadas.has(e.code)) {
        pressionadas.add(e.code);
        atualizar();
      }
      if (
        [
          "KeyW",
          "KeyA",
          "KeyS",
          "KeyD",
          "ArrowUp",
          "ArrowDown",
          "ArrowLeft",
          "ArrowRight",
          "Space",
        ].includes(e.code)
      ) {
        e.preventDefault();
      }
    };

    const cima = (e: KeyboardEvent) => {
      if (pressionadas.delete(e.code)) atualizar();
    };
    // Perder o foco da janela com a tecla pressionada deixaria o acelerador
    // travado — o trator sairia sozinho ao voltar para a aba.
    const limpar = () => {
      pressionadas.clear();
      atualizar();
    };

    window.addEventListener("keydown", baixo);
    window.addEventListener("keyup", cima);
    window.addEventListener("blur", limpar);
    return () => {
      window.removeEventListener("keydown", baixo);
      window.removeEventListener("keyup", cima);
      window.removeEventListener("blur", limpar);
    };
  }, []);

  /* ---------------- envio ao banco ---------------- */
  useEffect(() => {
    if (!enviando || !deviceId.trim() || !token.trim()) return;
    let vivo = true;

    const enviar = async () => {
      const a = amostraRef.current;
      if (!a || !vivo) return;
      // Perda de Wi-Fi é uma falha simulada de verdade: nada sai da placa.
      if (falha === "perda_wifi") {
        setErroEnvio(
          "Wi-Fi derrubado pela falha injetada — nenhum pacote sai da placa, como em campo.",
        );
        return;
      }
      setTransmitindo(true);
      try {
        const pacote = montarPacoteRevJ(
          deviceId.trim(),
          a.sensores,
          a.veiculo,
          falha,
          Date.now() - inicio.current,
          -58,
        );
        // Posição e CAN vão pelo contrato plano da querystring: o JSON aninhado
        // continua idêntico ao que o firmware REV J monta, sem invenção.
        const extras = sede
          ? extrasContratoPlano(
              a.sensores,
              a.veiculo,
              localParaLatLon(a.veiculo.x, a.veiculo.z, sede.lat, sede.lon).lat,
              localParaLatLon(a.veiculo.x, a.veiculo.z, sede.lat, sede.lon).lon,
            )
          : {};
        const qs = new URLSearchParams({
          id: deviceId.trim(),
          token: token.trim(),
          ...extras,
        });
        const r = await fetch(`/api/public/telemetria?${qs.toString()}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(pacote),
        });
        const corpo = (await r.json()) as Record<string, unknown>;
        if (!vivo) return;
        setUltimaResposta(corpo);
        if (r.ok && corpo["ok"]) {
          setPacotes((n) => n + 1);
          setErroEnvio(null);
        } else {
          setErroEnvio(String(corpo["erro"] ?? `HTTP ${r.status}`));
        }
      } catch (e) {
        if (vivo) setErroEnvio(e instanceof Error ? e.message : "Falha de rede ao enviar.");
      } finally {
        if (vivo) setTimeout(() => setTransmitindo(false), 900);
      }
    };

    void enviar();
    const t = setInterval(() => void enviar(), Math.max(3, intervaloS) * 1000);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [enviando, deviceId, token, intervaloS, falha, sede]);

  const salvarCredencial = () => {
    localStorage.setItem(
      CHAVE_CREDENCIAL,
      JSON.stringify({ deviceId: deviceId.trim(), token: token.trim() }),
    );
  };

  const clima: Clima = { chuva, temperaturaAmbienteC: 31 - chuva * 3 - (horaDoDia < 7 ? 6 : 0) };
  const s = amostra?.sensores ?? SENSORES_INICIAIS;
  const diag = amostra?.diagnostico;

  const botaoDirecao = (rotulo: string, aplicar: (v: boolean) => void) => (
    <button
      className="selo selo-neutro select-none py-2"
      onPointerDown={() => aplicar(true)}
      onPointerUp={() => aplicar(false)}
      onPointerLeave={() => aplicar(false)}
    >
      {rotulo}
    </button>
  );

  return (
    <Shell>
      <Cabecalho
        titulo="Campo 3D"
        descricao="Simulador com física real: suspensão por roda, modelo de pneu com escorregamento, transmissão e atrito que muda com o terreno. Tombar e atolar acontecem de verdade — e o pacote gerado é idêntico ao do firmware REV J, percorrendo o pipeline real até o banco."
        acoes={
          <>
            <span className="selo selo-simulado">perfil {PERFIL_SIMULADOR}</span>
            <Botao tamanho="sm" onClick={() => setPausado((p) => !p)}>
              {pausado ? (
                <Play className="size-3.5" aria-hidden />
              ) : (
                <Pause className="size-3.5" aria-hidden />
              )}
              {pausado ? "Retomar" : "Pausar"}
            </Botao>
            <Botao tamanho="sm" onClick={() => setReiniciarEm(Date.now())}>
              <RotateCcw className="size-3.5" aria-hidden /> Voltar à sede
            </Botao>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        {/* ---------------- cena ---------------- */}
        <div className="space-y-3">
          <div className="relative h-[68vh] min-h-[460px] overflow-hidden rounded-lg border border-linha bg-[oklch(0.21_0.016_250)]">
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                  Gerando o campo…
                </div>
              }
            >
              {!pausado && (
                <CampoCanvas
                  comandos={comandos}
                  clima={clima}
                  falha={falha}
                  transmitindo={transmitindo}
                  aoAmostrar={aoAmostrar}
                  reiniciarEm={reiniciarEm}
                  modoCamera={modoCamera}
                  horaDoDia={horaDoDia}
                  veiculoRef={veiculoRef}
                />
              )}
            </Suspense>
            {pausado && (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                Simulação pausada.
              </div>
            )}

            {amostra && !pausado && (
              <>
                <HUD
                  veiculo={amostra.veiculo}
                  zona={amostra.diagnostico.zona}
                  distanciaAguaM={amostra.diagnostico.distanciaAguaM}
                  inclinacaoGraus={amostra.sensores.inclinacaoGraus}
                  temperaturaMotorC={amostra.sensores.temperaturaMotorC}
                  combustivelPct={amostra.sensores.combustivelPct}
                />
                <div className="pointer-events-none absolute right-3 top-3 rounded-md border border-linha bg-painel/85 p-1.5 backdrop-blur">
                  <Minimapa
                    x={amostra.veiculo.x}
                    z={amostra.veiculo.z}
                    rumo={amostra.veiculo.guinada}
                  />
                </div>
              </>
            )}

            {/* Seletor de câmera */}
            <div className="absolute left-3 top-3 flex gap-1 rounded-md border border-linha bg-painel/85 p-1 backdrop-blur">
              {CAMERAS.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setModoCamera(c.id)}
                  className={`selo ${modoCamera === c.id ? "selo-ia" : "selo-neutro"}`}
                  title="Alternar com a tecla C"
                >
                  {c.rotulo}
                </button>
              ))}
            </div>

            <div className="pointer-events-none absolute right-3 bottom-3 rounded bg-painel/80 px-2 py-1 text-[10px] text-muted-foreground">
              W/S acelera e freia · A/D esterça · Q/E troca marcha · espaço trava · C troca câmera
            </div>
          </div>

          {/* Controles */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <Painel
              titulo={
                <span className="flex items-center gap-1.5 text-xs">
                  <Gamepad2 className="size-3.5" aria-hidden /> Direção
                </span>
              }
            >
              <div className="grid grid-cols-3 gap-1.5 text-center text-xs">
                <span />
                {botaoDirecao("▲ W", (v) => (comandos.current.acelerador = v ? 1 : 0))}
                <span />
                {botaoDirecao("◀ A", (v) => (comandos.current.direcao = v ? -1 : 0))}
                {botaoDirecao("▼ S", (v) => (comandos.current.freio = v ? 1 : 0))}
                {botaoDirecao("▶ D", (v) => (comandos.current.direcao = v ? 1 : 0))}
              </div>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                <button
                  className="selo selo-neutro py-1.5"
                  onClick={() => {
                    comandos.current.trocaMarcha = -1;
                    setTimeout(() => (comandos.current.trocaMarcha = 0), 30);
                  }}
                >
                  Q −
                </button>
                <button
                  className="selo selo-neutro py-1.5"
                  onClick={() => {
                    comandos.current.trocaMarcha = 1;
                    setTimeout(() => (comandos.current.trocaMarcha = 0), 30);
                  }}
                >
                  E +
                </button>
              </div>
            </Painel>

            <Painel
              titulo={
                <span className="flex items-center gap-1.5 text-xs">
                  <TriangleAlert className="size-3.5" aria-hidden /> Falha injetada
                </span>
              }
            >
              <select
                value={falha}
                onChange={(e) => setFalha(e.target.value as FalhaInjetada)}
                className="h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm"
              >
                {FALHAS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.rotulo}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                {FALHAS.find((f) => f.id === falha)?.descricao}
              </p>
            </Painel>

            <Painel
              titulo={
                <span className="flex items-center gap-1.5 text-xs">
                  <CloudRain className="size-3.5" aria-hidden /> Chuva
                </span>
              }
            >
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={chuva}
                onChange={(e) => setChuva(Number(e.target.value))}
                className="w-full"
                aria-label="Intensidade de chuva"
              />
              <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
                <span>seco</span>
                <span className="numero">{(chuva * 100).toFixed(0)} %</span>
                <span>forte</span>
              </div>
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                A chuva reduz o atrito disponível, encharca o solo e satura o DHT22.
              </p>
            </Painel>

            <Painel
              titulo={
                <span className="flex items-center gap-1.5 text-xs">
                  <Sun className="size-3.5" aria-hidden /> Hora do dia
                </span>
              }
            >
              <input
                type="range"
                min={0}
                max={24}
                step={0.25}
                value={horaDoDia}
                onChange={(e) => setHoraDoDia(Number(e.target.value))}
                className="w-full"
                aria-label="Hora do dia"
              />
              <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
                <span>00h</span>
                <span className="numero">
                  {String(Math.floor(horaDoDia)).padStart(2, "0")}:
                  {String(Math.round((horaDoDia % 1) * 60)).padStart(2, "0")}
                </span>
                <span>24h</span>
              </div>
              <p className="mt-1.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                <Camera className="size-3" aria-hidden /> À noite os faróis acendem e a temperatura
                ambiente cai.
              </p>
            </Painel>
          </div>
        </div>

        {/* ---------------- lateral ---------------- */}
        <div className="space-y-3">
          <PainelESP32
            sensores={s}
            ocorrencias={diag?.ocorrencias ?? []}
            semWifi={falha === "perda_wifi"}
            alertaDispositivo={diag?.alertaDispositivo ?? false}
            transmitindo={transmitindo}
            pacotesEnviados={pacotes}
          />

          <Painel
            titulo={
              <span className="flex items-center gap-1.5 text-xs">
                <Database className="size-3.5" aria-hidden /> Enviar ao banco
              </span>
            }
          >
            <p className="mb-2 text-[11px] text-muted-foreground">
              Use o <strong>deviceId e o token</strong> de{" "}
              <Link
                to="/provisionamento"
                className="text-primary underline-offset-4 hover:underline"
              >
                /provisionamento
              </Link>
              . Os pacotes vão pelo endpoint público, iguais aos do hardware — mas com perfil{" "}
              <code className="numero">{PERFIL_SIMULADOR}</code>, então entram marcados como
              simulados e nunca se confundem com telemetria de campo.
            </p>
            {sede ? (
              <p className="mb-2 text-[11px] text-muted-foreground">
                Posição ancorada na sede de <strong>{sede.nome}</strong> — o trator aparece no mapa
                operacional andando de verdade.
              </p>
            ) : (
              <p className="mb-2 rounded border border-risco-moderado/40 bg-risco-moderado-fraco px-2 py-1 text-[11px] text-risco-moderado">
                Nenhuma fazenda cadastrada: os pacotes vão sem posição e a avaliação sai degradada.
                Cadastre em{" "}
                <Link to="/fazendas" className="underline">
                  /fazendas
                </Link>
                .
              </p>
            )}
            <div className="space-y-2">
              <label className="block text-[11px] text-muted-foreground">
                Device ID
                <input
                  value={deviceId}
                  onChange={(e) => setDeviceId(e.target.value)}
                  placeholder="SAM-001"
                  className="numero mt-1 h-8 w-full rounded-md border border-input bg-superficie px-2 text-xs"
                />
              </label>
              <label className="block text-[11px] text-muted-foreground">
                Token
                <input
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  type="password"
                  placeholder="agr_…"
                  className="numero mt-1 h-8 w-full rounded-md border border-input bg-superficie px-2 text-xs"
                />
              </label>
              <div className="flex items-end gap-2">
                <label className="block text-[11px] text-muted-foreground">
                  Intervalo (s)
                  <input
                    type="number"
                    min={3}
                    value={intervaloS}
                    onChange={(e) => setIntervaloS(Number(e.target.value) || 10)}
                    className="numero mt-1 h-8 w-20 rounded-md border border-input bg-superficie px-2 text-xs"
                  />
                </label>
                <Botao tamanho="sm" onClick={salvarCredencial} titulo="Guardar neste navegador">
                  <KeyRound className="size-3.5" aria-hidden /> Salvar
                </Botao>
                <Botao
                  tamanho="sm"
                  variante={enviando ? "perigo" : "primario"}
                  onClick={() => setEnviando((v) => !v)}
                  disabled={!deviceId.trim() || !token.trim()}
                >
                  <Send className="size-3.5" aria-hidden /> {enviando ? "Parar" : "Enviar"}
                </Botao>
              </div>
            </div>

            {erroEnvio && (
              <p className="mt-2 rounded-md border border-risco-critico/40 bg-risco-critico-fraco px-2 py-1.5 text-[11px] text-risco-critico">
                {erroEnvio}
              </p>
            )}

            {ultimaResposta?.["ok"] === true && (
              <div className="mt-2 rounded-md border border-linha bg-superficie p-2">
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Veredito do servidor
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <Campo rotulo="Score" valor={String(ultimaResposta["score"] ?? "—")} mono />
                  <Campo rotulo="Faixa" valor={String(ultimaResposta["faixa"] ?? "—")} />
                  <Campo
                    rotulo="Ambiental"
                    valor={String(ultimaResposta["scoreAmbiental"] ?? "—")}
                    mono
                  />
                  <Campo
                    rotulo="Mecânico"
                    valor={String(ultimaResposta["scoreMecanico"] ?? "—")}
                    mono
                  />
                </div>
                {typeof ultimaResposta["driverDominante"] === "string" && (
                  <p className="mt-1.5 text-[11px]">
                    <span className="text-muted-foreground">Driver dominante:</span>{" "}
                    {ultimaResposta["driverDominante"]}
                  </p>
                )}
                {typeof ultimaResposta["recomendacao"] === "string" && (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {ultimaResposta["recomendacao"]}
                  </p>
                )}
                <div className="mt-2 flex gap-2">
                  <Link to="/dispositivos" className="selo selo-neutro">
                    Ver telemetria
                  </Link>
                  <Link to="/alertas" className="selo selo-neutro">
                    Ver alertas
                  </Link>
                </div>
              </div>
            )}
          </Painel>

          <Painel titulo="Roteiro de demonstração">
            <ol className="space-y-2">
              {ROTEIRO.map((r, i) => (
                <li key={i} className="text-[11px]">
                  <span className="font-medium text-foreground">
                    {i + 1}. {r.titulo}.
                  </span>{" "}
                  <span className="text-muted-foreground">{r.texto}</span>
                </li>
              ))}
            </ol>
          </Painel>
        </div>
      </div>
    </Shell>
  );
}
