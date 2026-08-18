import { createFileRoute, Link } from "@tanstack/react-router";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import {
  CloudRain,
  Gamepad2,
  KeyRound,
  Play,
  Pause,
  RotateCcw,
  Send,
  TriangleAlert,
  Database,
} from "lucide-react";
import { Shell, Cabecalho } from "@/componentes/layout";
import { Painel, Botao, Campo } from "@/componentes/comuns";
import { PainelESP32 } from "@/componentes/campo3d/painel-esp32";
import { Minimapa } from "@/componentes/campo3d/minimapa";
import { ROTULO_ZONA } from "@/dominio/campo3d/terreno";
import {
  montarPacoteRevJ,
  PERFIL_SIMULADOR,
  SENSORES_INICIAIS,
  type Clima,
  type FalhaInjetada,
} from "@/dominio/campo3d/sensores";
import type { AmostraCampo, ComandosCampo } from "@/componentes/campo3d/cena";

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
          "Campo agrícola navegável em 3D que exercita a SAM-001 de ponta a ponta: dirija o trator, provoque cada risco e veja a telemetria chegar ao banco.",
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

const ROTEIRO = [
  {
    titulo: "Encosta a leste",
    texto:
      "Suba o morro à direita do mapa: a inclinação passa de 30° e o MPU6050 acusa risco de tombamento.",
  },
  {
    titulo: "Margem do lago",
    texto:
      "Aproxime-se da água a noroeste: a distância de água entra no score e a várzea encharca o solo.",
  },
  {
    titulo: "Trecho pedregoso",
    texto: "Atravesse a mancha cinza a sudoeste em velocidade: a vibração passa de 0,80 g.",
  },
  {
    titulo: "Carga sustentada",
    texto:
      "Suba a encosta com chuva ligada e mantenha aceleração: o motor cruza 95 °C e depois 110 °C.",
  },
  {
    titulo: "Falhas injetadas",
    texto:
      "Use o seletor de falha para derrubar um sensor e ver a avaliação sair degradada em vez de otimista.",
  },
];

function Campo3D() {
  const comandos = useRef<ComandosCampo>({
    frente: false,
    re: false,
    esquerda: false,
    direita: false,
    freio: false,
  });
  const [amostra, setAmostra] = useState<AmostraCampo | null>(null);
  const [falha, setFalha] = useState<FalhaInjetada>("nenhuma");
  const [chuva, setChuva] = useState(0);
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
    const mapa: Record<string, keyof ComandosCampo> = {
      ArrowUp: "frente",
      KeyW: "frente",
      ArrowDown: "re",
      KeyS: "re",
      ArrowLeft: "esquerda",
      KeyA: "esquerda",
      ArrowRight: "direita",
      KeyD: "direita",
      Space: "freio",
    };
    const aplicar = (e: KeyboardEvent, valor: boolean) => {
      const alvo = mapa[e.code];
      if (!alvo) return;
      // Não sequestra as setas quando o operador está digitando o token.
      const foco = document.activeElement?.tagName;
      if (foco === "INPUT" || foco === "TEXTAREA" || foco === "SELECT") return;
      e.preventDefault();
      comandos.current[alvo] = valor;
    };
    const baixo = (e: KeyboardEvent) => aplicar(e, true);
    const cima = (e: KeyboardEvent) => aplicar(e, false);
    window.addEventListener("keydown", baixo);
    window.addEventListener("keyup", cima);
    return () => {
      window.removeEventListener("keydown", baixo);
      window.removeEventListener("keyup", cima);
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
          a.trator,
          falha,
          Date.now() - inicio.current,
          -58,
        );
        const url = `/api/public/telemetria?id=${encodeURIComponent(deviceId.trim())}&token=${encodeURIComponent(token.trim())}`;
        const r = await fetch(url, {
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
  }, [enviando, deviceId, token, intervaloS, falha]);

  const salvarCredencial = () => {
    localStorage.setItem(
      CHAVE_CREDENCIAL,
      JSON.stringify({ deviceId: deviceId.trim(), token: token.trim() }),
    );
  };

  const clima: Clima = { chuva, temperaturaAmbienteC: 31 - chuva * 3 };
  const s = amostra?.sensores ?? SENSORES_INICIAIS;
  const diag = amostra?.diagnostico;
  const botaoDirecao = (rotulo: string, tecla: keyof ComandosCampo) => (
    <button
      className="selo selo-neutro select-none py-2"
      onPointerDown={() => {
        comandos.current[tecla] = true;
      }}
      onPointerUp={() => {
        comandos.current[tecla] = false;
      }}
      onPointerLeave={() => {
        comandos.current[tecla] = false;
      }}
    >
      {rotulo}
    </button>
  );

  return (
    <Shell>
      <Cabecalho
        titulo="Campo 3D"
        descricao="Dirija o trator pelo campo e provoque cada risco que a SAM-001 detecta. A física alimenta os mesmos sensores do hardware, e o pacote gerado é idêntico ao do firmware REV J — quando o envio está ligado, ele percorre o pipeline real até o banco."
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
          <div className="relative h-[62vh] min-h-[420px] overflow-hidden rounded-lg border border-linha bg-[oklch(0.21_0.016_250)]">
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                  Carregando o campo…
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
                />
              )}
            </Suspense>
            {pausado && (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                Simulação pausada.
              </div>
            )}

            {/* HUD sobre a cena */}
            {amostra && !pausado && (
              <div className="pointer-events-none absolute left-3 top-3 rounded-md border border-linha bg-painel/90 px-3 py-2 backdrop-blur">
                <p className="numero text-lg font-semibold leading-none">
                  {Math.abs(amostra.trator.velocidadeKmh).toFixed(0)}
                  <span className="ml-1 text-xs font-normal text-muted-foreground">km/h</span>
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {ROTULO_ZONA[amostra.diagnostico.zona]} · água a{" "}
                  <span className="numero">{amostra.diagnostico.distanciaAguaM.toFixed(0)}</span> m
                </p>
              </div>
            )}
            {amostra && !pausado && (
              <div className="pointer-events-none absolute right-3 top-3 rounded-md border border-linha bg-painel/90 p-1.5 backdrop-blur">
                <Minimapa x={amostra.trator.x} z={amostra.trator.z} rumo={amostra.trator.rumo} />
              </div>
            )}
            <div className="pointer-events-none absolute bottom-3 right-3 rounded bg-painel/80 px-2 py-1 text-[10px] text-muted-foreground">
              arraste para girar · roda do mouse para aproximar
            </div>
          </div>

          {/* Controles */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <Painel
              titulo={
                <span className="flex items-center gap-1.5 text-xs">
                  <Gamepad2 className="size-3.5" aria-hidden /> Direção
                </span>
              }
            >
              <div className="grid grid-cols-3 gap-1.5 text-center text-xs">
                <span />
                {botaoDirecao("▲ W", "frente")}
                <span />
                {botaoDirecao("◀ A", "esquerda")}
                {botaoDirecao("▼ S", "re")}
                {botaoDirecao("▶ D", "direita")}
              </div>
              <div className="mt-1.5">{botaoDirecao("Freio (espaço)", "freio")}</div>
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
                  <CloudRain className="size-3.5" aria-hidden /> Clima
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
                <span>chuva forte</span>
              </div>
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                A chuva encharca o solo, aumenta a carga do motor e satura o DHT22.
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
