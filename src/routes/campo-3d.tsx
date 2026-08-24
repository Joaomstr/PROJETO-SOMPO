import { createFileRoute, Link } from "@tanstack/react-router";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CloudRain,
  Database,
  KeyRound,
  Pause,
  Play,
  RotateCcw,
  Send,
  Sun,
  SunDim,
  Tractor,
  TriangleAlert,
} from "lucide-react";
import { useCatalogo } from "@/app/estado";
import { Shell, Cabecalho } from "@/componentes/layout";
import { Painel, Botao, Campo } from "@/componentes/comuns";
import { PainelESP32 } from "@/componentes/simulador/painel-esp32";
import { Minimapa } from "@/componentes/simulador/minimapa";
import { HUD } from "@/componentes/simulador/hud";
import {
  PERFIL_SIMULADOR,
  SENSORES_INICIAIS,
  avancarSensores,
  diagnosticar,
  extrasContratoPlano,
  localParaLatLon,
  montarPacoteRevJ,
  type Clima,
  type EstadoSensores,
  type FalhaInjetada,
} from "@/dominio/campo3d/sensores";
import { criarEstadoVeiculo, type EstadoVeiculo } from "@/dominio/campo3d/veiculo";
import { CATALOGO_MAQUINAS, type ModoCamera } from "@/simulador/simulador";

// O three.js não roda no SSR e é pesado: carrega só no cliente, sob demanda.
const TelaSimulador = lazy(() =>
  import("@/componentes/simulador/tela").then((m) => ({ default: m.TelaSimulador })),
);

export const Route = createFileRoute("/campo-3d")({
  head: () => ({
    meta: [
      { title: "Campo 3D · Simulador da SAM-001" },
      {
        name: "description",
        content:
          "Simulador de máquinas agrícolas com física de veículo real — suspensão por roda, atrito lido do terreno e transmissão — que exercita a SAM-001 de ponta a ponta e envia telemetria pelo pipeline da plataforma.",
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
    titulo: "Máquina alta",
    texto:
      "Troque para o pulverizador e refaça a encosta: com o centro de gravidade a 1,95 m ele tomba antes do trator.",
  },
  {
    titulo: "Falhas injetadas",
    texto: "Derrube um sensor e veja a avaliação sair degradada em vez de otimista.",
  },
];

/** Uma linha do monitor serial, no formato que o firmware REV J imprime. */
function linhaSerial(s: EstadoSensores, enviado: boolean): string {
  const carimbo = new Date().toLocaleTimeString("pt-BR", { hour12: false });
  return (
    `[${carimbo}] T=${s.temperaturaMotorC.toFixed(1)}C ` +
    `AR=${s.temperaturaArC.toFixed(1)}C/${s.umidadePct.toFixed(0)}% ` +
    `TILT=${s.inclinacaoGraus.toFixed(1)}deg VIB=${s.vibracaoG.toFixed(2)}g ` +
    `P=${s.pressaoEntradaV.toFixed(2)}V RPM=${s.rpm.toFixed(0)} ` +
    (enviado ? "-> POST /api/public/telemetria" : "-> buffer")
  );
}

function Campo3D() {
  const catalogo = useCatalogo();

  /* ---------------- estado da cena ---------------- */
  const [maquina, setMaquina] = useState<string>("trator");
  const [modoCamera, setModoCamera] = useState<ModoCamera>("perseguicao");
  const [falha, setFalha] = useState<FalhaInjetada>("nenhuma");
  const [chuva, setChuva] = useState(0);
  const [horaDoDia, setHoraDoDia] = useState(14);
  const [brilho, setBrilho] = useState(1);
  const [implemento, setImplemento] = useState(false);
  const [pausado, setPausado] = useState(false);
  const [reiniciarEm, setReiniciarEm] = useState(0);

  const [veiculo, setVeiculo] = useState<EstadoVeiculo>(() => criarEstadoVeiculo());
  const [sensores, setSensores] = useState<EstadoSensores>(SENSORES_INICIAIS);
  const [diagnostico, setDiagnostico] = useState<ReturnType<typeof diagnosticar> | null>(null);

  /* ---------------- ingestão no banco ---------------- */
  const [deviceId, setDeviceId] = useState("");
  const [token, setToken] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [intervaloS, setIntervaloS] = useState(10);
  const [ultimaResposta, setUltimaResposta] = useState<Record<string, unknown> | null>(null);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  const [pacotes, setPacotes] = useState(0);
  const [transmitindo, setTransmitindo] = useState(false);
  const [linhasSerial, setLinhasSerial] = useState<string[]>([]);

  const amostraRef = useRef<{ veiculo: EstadoVeiculo; sensores: EstadoSensores } | null>(null);
  const sensoresRef = useRef<EstadoSensores>(SENSORES_INICIAIS);
  const climaRef = useRef<Clima>({ chuva: 0, temperaturaAmbienteC: 31 });
  const falhaRef = useRef<FalhaInjetada>("nenhuma");
  const ultimoQuadro = useRef(0);
  const inicio = useRef(Date.now());

  const clima: Clima = useMemo(
    () => ({
      chuva,
      temperaturaAmbienteC: 31 - chuva * 3 - (horaDoDia < 7 || horaDoDia > 19 ? 6 : 0),
    }),
    [chuva, horaDoDia],
  );
  climaRef.current = clima;
  falhaRef.current = falha;

  const especificacao = useMemo(
    () => CATALOGO_MAQUINAS.find((m) => m.id === maquina) ?? CATALOGO_MAQUINAS[0],
    [maquina],
  );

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

  /**
   * Cada amostra do motor avança a física dos sensores.
   *
   * O estado que chega é o objeto VIVO do simulador: ele é lido e copiado aqui,
   * nunca guardado por referência — senão o React estaria renderizando um
   * objeto que muda debaixo dele.
   */
  const aoAmostrar = useCallback((estado: EstadoVeiculo) => {
    const agora = performance.now();
    const dt = ultimoQuadro.current === 0 ? 1 / 12 : (agora - ultimoQuadro.current) / 1000;
    ultimoQuadro.current = agora;

    const novos = avancarSensores(
      sensoresRef.current,
      estado,
      climaRef.current,
      falhaRef.current,
      Math.min(0.5, dt),
    );
    sensoresRef.current = novos;

    const copia: EstadoVeiculo = { ...estado, rodas: estado.rodas.map((r) => ({ ...r })) };
    amostraRef.current = { veiculo: copia, sensores: novos };

    setVeiculo(copia);
    setSensores(novos);
    setDiagnostico(diagnosticar(novos, copia, falhaRef.current));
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
        setLinhasSerial((l) => [...l.slice(-24), linhaSerial(a.sensores, false)]);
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
        const local = sede ? localParaLatLon(a.veiculo.x, a.veiculo.z, sede.lat, sede.lon) : null;
        const extras = local
          ? extrasContratoPlano(a.sensores, a.veiculo, local.lat, local.lon)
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
        setLinhasSerial((l) => [...l.slice(-24), linhaSerial(a.sensores, true)]);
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

  return (
    <Shell>
      <Cabecalho
        titulo="Campo 3D"
        descricao="Motor de jogo de verdade (Sketchbook, three.js + cannon-es) rodando uma fazenda: veículo de raycast com suspensão por roda, atrito lido do solo a cada passo e transmissão diesel. Tombar e atolar acontecem de fato — e o pacote gerado é idêntico ao do firmware REV J, percorrendo o pipeline real até o banco."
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
          <div className="relative h-[70vh] min-h-[480px] overflow-hidden rounded-lg border border-linha">
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                  Carregando o motor 3D…
                </div>
              }
            >
              <TelaSimulador
                maquina={maquina}
                camera={modoCamera}
                hora={horaDoDia}
                chuva={chuva}
                brilho={brilho}
                pausado={pausado}
                implemento={implemento}
                reiniciarEm={reiniciarEm}
                aoAmostrar={aoAmostrar}
              >
                <HUD
                  veiculo={veiculo}
                  zona={diagnostico?.zona ?? "sede"}
                  distanciaAguaM={diagnostico?.distanciaAguaM ?? 999}
                  inclinacaoGraus={sensores.inclinacaoGraus}
                  temperaturaMotorC={sensores.temperaturaMotorC}
                  combustivelPct={sensores.combustivelPct}
                  nomeMaquina={especificacao.nome}
                  rpmCorte={2600}
                  rpmPotencia={2200}
                />
                <div className="pointer-events-none absolute right-3 top-3 rounded-md border border-linha bg-painel/85 p-1.5 backdrop-blur">
                  <Minimapa x={veiculo.x} z={veiculo.z} rumo={veiculo.guinada} />
                </div>

                {/* Seletores */}
                <div className="absolute left-3 top-3 flex flex-col gap-1.5">
                  <div className="flex flex-wrap gap-1 rounded-md border border-linha bg-painel/85 p-1 backdrop-blur">
                    {CATALOGO_MAQUINAS.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => setMaquina(m.id)}
                        className={`selo ${maquina === m.id ? "selo-ia" : "selo-neutro"}`}
                      >
                        {m.nome}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1 rounded-md border border-linha bg-painel/85 p-1 backdrop-blur">
                    {CAMERAS.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => setModoCamera(c.id)}
                        className={`selo ${modoCamera === c.id ? "selo-ia" : "selo-neutro"}`}
                        title="Alternar câmera de cabine com a tecla V"
                      >
                        {c.rotulo}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pointer-events-none absolute bottom-3 left-1/2 hidden -translate-x-1/2 rounded bg-painel/80 px-2 py-1 text-[10px] text-muted-foreground md:block">
                  clique na cena para capturar o mouse · W/S acelera e freia · A/D esterça · espaço
                  trava · V cabine · F engata o implemento · Shift+R reinicia
                </div>
              </TelaSimulador>
            </Suspense>
            {pausado && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/40 text-sm text-white">
                Simulação pausada.
              </div>
            )}
          </div>

          {/* Controles */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <Painel
              titulo={
                <span className="flex items-center gap-1.5 text-xs">
                  <Tractor className="size-3.5" aria-hidden /> Máquina
                </span>
              }
            >
              <select
                value={maquina}
                onChange={(e) => setMaquina(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm"
              >
                {CATALOGO_MAQUINAS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nome}
                  </option>
                ))}
              </select>
              <label className="mt-2 flex items-center gap-2 text-[11px] text-muted-foreground">
                <input
                  type="checkbox"
                  checked={implemento}
                  onChange={(e) => setImplemento(e.target.checked)}
                />
                Implemento engatado (tecla F na cena faz o mesmo)
              </label>
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                O implemento cobra torque do motor: a temperatura sobe e a patinagem começa antes.
              </p>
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
                  <SunDim className="size-3.5" aria-hidden /> Brilho
                </span>
              }
            >
              <input
                type="range"
                min={0.4}
                max={2}
                step={0.05}
                value={brilho}
                onChange={(e) => setBrilho(Number(e.target.value))}
                className="w-full"
                aria-label="Brilho da cena"
              />
              <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
                <span>escuro</span>
                <span className="numero">{brilho.toFixed(2)}×</span>
                <span>claro</span>
              </div>
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                Exposição da câmera. Em 1,00× a cena fica com a iluminação do motor original.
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
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                À noite os faróis acendem sozinhos e a temperatura ambiente cai.
              </p>
            </Painel>
          </div>
        </div>

        {/* ---------------- lateral ---------------- */}
        <div className="space-y-3">
          <PainelESP32
            sensores={sensores}
            ocorrencias={diagnostico?.ocorrencias ?? []}
            semWifi={falha === "perda_wifi"}
            alertaDispositivo={diagnostico?.alertaDispositivo ?? false}
            transmitindo={transmitindo}
            pacotesEnviados={pacotes}
            linhasSerial={linhasSerial}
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
              <Link to="/provisionamento" className="text-primary underline-offset-4 hover:underline">
                /provisionamento
              </Link>
              . Os pacotes vão pelo endpoint público, iguais aos do hardware — mas com perfil{" "}
              <code className="numero">{PERFIL_SIMULADOR}</code>, então entram marcados como
              simulados e nunca se confundem com telemetria de campo.
            </p>
            {sede ? (
              <p className="mb-2 text-[11px] text-muted-foreground">
                Posição ancorada na sede de <strong>{sede.nome}</strong> — a máquina aparece no mapa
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
