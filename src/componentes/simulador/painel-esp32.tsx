import { useEffect, useRef } from "react";
import { Cpu, Thermometer, Droplets, Move3d, Gauge, Wifi, WifiOff, Volume2 } from "lucide-react";
import type { EstadoSensores, IdSensor, Ocorrencia } from "@/dominio/campo3d/sensores";
import { LIMIARES_FIRMWARE } from "@/dominio/campo3d/sensores";

/**
 * A SAM-001 desenhada como ela é.
 *
 * POR QUE UM DESENHO DA PLACA, E NÃO UMA LISTA DE NÚMEROS
 * Quem vê a demonstração precisa entender, sem explicação, que existe uma
 * placa física com sensores ligados em pinos específicos e que os números da
 * tela vêm de lá. Uma tabela não faz isso; um DevKit desenhado com a pinagem
 * real, os fios saindo de cada GPIO e o LED piscando quando o dado sobe, faz.
 *
 * A pinagem é a do ESP32 DevKit V1 de verdade (30 pinos), e os pinos marcados
 * são exatamente os do `config.h` REV J. Os limiares mostrados são os DA PLACA,
 * não os do servidor: são julgamentos diferentes e ambos importam. A placa
 * avisa o condutor pelo buzzer com regras conservadoras e locais; o servidor
 * decide o score vendo clima e geofence.
 */

/* ------------------------------------------------------------------ */
/* Pinagem real do DevKit V1                                           */
/* ------------------------------------------------------------------ */

const PINOS_ESQUERDA = [
  "3V3",
  "GND",
  "D15",
  "D2",
  "D4",
  "RX2",
  "TX2",
  "D5",
  "D18",
  "D19",
  "D21",
  "RX0",
  "TX0",
  "D22",
  "D23",
];
const PINOS_DIREITA = [
  "VIN",
  "GND",
  "D13",
  "D12",
  "D14",
  "D27",
  "D26",
  "D25",
  "D33",
  "D32",
  "D35",
  "D34",
  "VN",
  "VP",
  "EN",
];

interface Sensor {
  id: IdSensor;
  rotulo: string;
  curto: string;
  gpio: string;
  /** Rótulo do pino no desenho da placa. */
  pinos: string[];
  icone: typeof Cpu;
  cor: string;
  /** Lado da placa em que o módulo é desenhado. */
  lado: "esq" | "dir";
  /** Posição vertical do módulo no desenho (unidades do viewBox). */
  y: number;
}

const SENSORES: Sensor[] = [
  {
    id: "ds18b20",
    rotulo: "DS18B20 · bloco do motor",
    curto: "DS18B20",
    gpio: "GPIO4 · conector J1",
    pinos: ["D4"],
    icone: Thermometer,
    cor: "#f97316",
    lado: "esq",
    y: 74,
  },
  {
    id: "dht22",
    rotulo: "DHT22 · ar da cabine",
    curto: "DHT22",
    gpio: "GPIO23 · conector J3",
    pinos: ["D23"],
    icone: Droplets,
    cor: "#38bdf8",
    lado: "esq",
    y: 158,
  },
  {
    id: "mpu6050",
    rotulo: "MPU6050 · chassi",
    curto: "MPU6050",
    gpio: "GPIO21/22 (I²C) · J2",
    pinos: ["D21", "D22"],
    icone: Move3d,
    cor: "#a78bfa",
    lado: "esq",
    y: 242,
  },
  {
    id: "pressao",
    rotulo: "Transdutor 0–10 bar",
    curto: "PRESSÃO",
    gpio: "GPIO34 (ADC1) · J5",
    pinos: ["D34"],
    icone: Gauge,
    cor: "#fbbf24",
    lado: "dir",
    y: 158,
  },
  {
    id: "wifi",
    rotulo: "Rádio Wi-Fi 2,4 GHz",
    curto: "Wi-Fi",
    gpio: "interno ao módulo",
    pinos: [],
    icone: Wifi,
    cor: "#22d3ee",
    lado: "dir",
    y: 74,
  },
];

/* ------------------------------------------------------------------ */
/* Desenho da placa                                                    */
/* ------------------------------------------------------------------ */

const LARGURA = 460;
const ALTURA = 320;
/** Retângulo da placa dentro do viewBox. */
const PLACA = { x: 186, y: 30, l: 88, a: 262 };
const PASSO_PINO = (PLACA.a - 62) / (PINOS_ESQUERDA.length - 1);
const Y_PRIMEIRO_PINO = PLACA.y + 46;

function yDoPino(indice: number): number {
  return Y_PRIMEIRO_PINO + indice * PASSO_PINO;
}

function localDoPino(nome: string): { x: number; y: number; lado: "esq" | "dir" } | null {
  const iEsq = PINOS_ESQUERDA.indexOf(nome);
  if (iEsq >= 0) return { x: PLACA.x + 7, y: yDoPino(iEsq), lado: "esq" };
  const iDir = PINOS_DIREITA.indexOf(nome);
  if (iDir >= 0) return { x: PLACA.x + PLACA.l - 7, y: yDoPino(iDir), lado: "dir" };
  return null;
}

function Placa({
  sensoresAtivos,
  semWifi,
  alerta,
  transmitindo,
}: {
  sensoresAtivos: Set<IdSensor>;
  semWifi: boolean;
  alerta: boolean;
  transmitindo: boolean;
}) {
  return (
    <svg
      viewBox={`0 0 ${LARGURA} ${ALTURA}`}
      className="w-full"
      role="img"
      aria-label="Placa SAM-001 (ESP32 DevKit V1) com os sensores ligados aos pinos"
    >
      <defs>
        <linearGradient id="pcb" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0f3b2c" />
          <stop offset="100%" stopColor="#0a2a20" />
        </linearGradient>
        <linearGradient id="blindagem" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#cfd6da" />
          <stop offset="55%" stopColor="#9aa4aa" />
          <stop offset="100%" stopColor="#c3cbd0" />
        </linearGradient>
      </defs>

      {/* ---- fios até os módulos ---- */}
      {SENSORES.flatMap((s) =>
        s.pinos.map((nomePino, i) => {
          const pino = localDoPino(nomePino);
          if (!pino) return null;
          const xModulo = s.lado === "esq" ? 128 : LARGURA - 128;
          const yModulo = s.y + 14 + i * 11;
          const controle = s.lado === "esq" ? -46 : 46;
          const ativo = sensoresAtivos.has(s.id);
          return (
            <path
              key={`${s.id}-${nomePino}`}
              d={`M ${xModulo} ${yModulo} C ${xModulo + controle} ${yModulo}, ${pino.x - controle} ${pino.y}, ${pino.x} ${pino.y}`}
              fill="none"
              stroke={s.cor}
              strokeWidth={2.1}
              strokeLinecap="round"
              opacity={ativo ? 1 : 0.55}
              strokeDasharray={transmitindo ? "7 5" : undefined}
            >
              {transmitindo && (
                <animate
                  attributeName="stroke-dashoffset"
                  from="24"
                  to="0"
                  dur="0.8s"
                  repeatCount="indefinite"
                />
              )}
            </path>
          );
        }),
      )}

      {/* ---- módulos dos sensores ---- */}
      {SENSORES.map((s) => {
        const ativo = sensoresAtivos.has(s.id);
        const x = s.lado === "esq" ? 26 : LARGURA - 128;
        return (
          <g key={s.id}>
            <rect
              x={x}
              y={s.y}
              width={102}
              height={44}
              rx={5}
              fill="#132030"
              stroke={ativo ? s.cor : "#2c3a4a"}
              strokeWidth={ativo ? 2 : 1.2}
            />
            <rect x={x + 6} y={s.y + 7} width={18} height={18} rx={3} fill={s.cor} opacity={0.25} />
            <circle cx={x + 15} cy={s.y + 16} r={4.4} fill={s.cor} opacity={ativo ? 1 : 0.6} />
            <text x={x + 30} y={s.y + 19} fontSize={10.5} fill="#dbe6f0" fontWeight="600">
              {s.curto}
            </text>
            <text x={x + 8} y={s.y + 37} fontSize={8.4} fill="#7f93a8">
              {s.gpio}
            </text>
          </g>
        );
      })}

      {/* ---- placa ---- */}
      <rect
        x={PLACA.x}
        y={PLACA.y}
        width={PLACA.l}
        height={PLACA.a}
        rx={5}
        fill="url(#pcb)"
        stroke="#07231a"
        strokeWidth={1.4}
      />
      {/* furos de fixação */}
      {[
        [PLACA.x + 7, PLACA.y + 7],
        [PLACA.x + PLACA.l - 7, PLACA.y + 7],
        [PLACA.x + 7, PLACA.y + PLACA.a - 7],
        [PLACA.x + PLACA.l - 7, PLACA.y + PLACA.a - 7],
      ].map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r={2.6} fill="#061a14" />
      ))}

      {/* módulo ESP-WROOM-32 com a antena impressa */}
      <rect
        x={PLACA.x + 13}
        y={PLACA.y + 16}
        width={PLACA.l - 26}
        height={70}
        rx={2.5}
        fill="url(#blindagem)"
        stroke="#7c868c"
      />
      <text
        x={PLACA.x + PLACA.l / 2}
        y={PLACA.y + 48}
        textAnchor="middle"
        fontSize={7.6}
        fill="#39434a"
        fontWeight="700"
      >
        ESP-WROOM-32
      </text>
      <text
        x={PLACA.x + PLACA.l / 2}
        y={PLACA.y + 60}
        textAnchor="middle"
        fontSize={5.8}
        fill="#5b666d"
      >
        FCC ID: 2AC7Z-ESPWROOM32
      </text>
      {/* antena serpentina no topo da placa */}
      <path
        d={`M ${PLACA.x + 22} ${PLACA.y + 10} h 8 v -5 h 8 v 5 h 8 v -5 h 8 v 5 h 8`}
        fill="none"
        stroke={semWifi ? "#3f4b57" : "#d8b34a"}
        strokeWidth={2}
      />

      {/* botões EN e BOOT */}
      {[
        { x: PLACA.x + 16, rot: "EN" },
        { x: PLACA.x + PLACA.l - 32, rot: "BOOT" },
      ].map((b) => (
        <g key={b.rot}>
          <rect x={b.x} y={PLACA.y + 236} width={16} height={12} rx={2} fill="#2b3238" />
          <rect x={b.x + 4} y={PLACA.y + 239} width={8} height={6} rx={1} fill="#d8dde0" />
          <text x={b.x + 8} y={PLACA.y + 256} textAnchor="middle" fontSize={5.6} fill="#8fb8a4">
            {b.rot}
          </text>
        </g>
      ))}

      {/* conector micro-USB */}
      <rect
        x={PLACA.x + PLACA.l / 2 - 13}
        y={PLACA.y + PLACA.a - 8}
        width={26}
        height={14}
        rx={2}
        fill="#aeb6bb"
        stroke="#7d868c"
      />
      <rect
        x={PLACA.x + PLACA.l / 2 - 9}
        y={PLACA.y + PLACA.a - 5}
        width={18}
        height={7}
        rx={1.5}
        fill="#3a4247"
      />

      {/* barras de pinos */}
      {[PINOS_ESQUERDA, PINOS_DIREITA].map((coluna, ic) =>
        coluna.map((nome, i) => {
          const esq = ic === 0;
          const x = esq ? PLACA.x + 7 : PLACA.x + PLACA.l - 7;
          const y = yDoPino(i);
          const usado = SENSORES.some((s) => s.pinos.includes(nome));
          const sensor = SENSORES.find((s) => s.pinos.includes(nome));
          return (
            <g key={`${ic}-${nome}`}>
              <rect x={x - 4} y={y - 4} width={8} height={8} rx={1} fill="#1a1d1f" />
              <circle
                cx={x}
                cy={y}
                r={2.6}
                fill={usado ? (sensor?.cor ?? "#d8b34a") : "#c9a227"}
                opacity={usado ? 1 : 0.75}
              />
              <text
                x={esq ? x + 8 : x - 8}
                y={y + 2.6}
                textAnchor={esq ? "start" : "end"}
                fontSize={6.2}
                fill={usado ? "#e9f2ea" : "#79957f"}
                fontWeight={usado ? "700" : "400"}
              >
                {nome}
              </text>
            </g>
          );
        }),
      )}

      {/* LEDs de bordo */}
      <g>
        <circle cx={PLACA.x + 22} cy={PLACA.y + 96} r={3.4} fill="#e5484d">
          <animate
            attributeName="opacity"
            values="1;0.75;1"
            dur="2.4s"
            repeatCount="indefinite"
          />
        </circle>
        <text x={PLACA.x + 28} y={PLACA.y + 99} fontSize={5.6} fill="#8fb8a4">
          PWR
        </text>
        <circle
          cx={PLACA.x + PLACA.l - 22}
          cy={PLACA.y + 96}
          r={3.4}
          fill={transmitindo ? "#3b82f6" : "#1c3350"}
        >
          {transmitindo && (
            <animate attributeName="r" values="3.4;4.6;3.4" dur="0.5s" repeatCount="indefinite" />
          )}
        </circle>
        <text
          x={PLACA.x + PLACA.l - 28}
          y={PLACA.y + 99}
          textAnchor="end"
          fontSize={5.6}
          fill="#8fb8a4"
        >
          LED
        </text>
      </g>

      {/* buzzer, ligado no lado de baixo */}
      <g transform={`translate(${LARGURA - 128} 244)`}>
        <rect
          x={0}
          y={0}
          width={102}
          height={44}
          rx={5}
          fill="#132030"
          stroke={alerta ? "#e5484d" : "#2c3a4a"}
          strokeWidth={alerta ? 2 : 1.2}
        />
        <circle cx={20} cy={22} r={11} fill="#1b1f24" stroke="#39424b" />
        <circle cx={20} cy={22} r={3} fill="#0b0e11" />
        <text x={38} y={20} fontSize={10.5} fill="#dbe6f0" fontWeight="600">
          BUZZER
        </text>
        <text x={38} y={33} fontSize={8.4} fill="#7f93a8">
          GPIO13 · J4
        </text>
        {alerta &&
          [1, 2, 3].map((i) => (
            <circle
              key={i}
              cx={20}
              cy={22}
              r={11 + i * 5}
              fill="none"
              stroke="#e5484d"
              strokeWidth={1.4}
              opacity={0}
            >
              <animate
                attributeName="opacity"
                values="0.85;0"
                dur="1s"
                begin={`${i * 0.22}s`}
                repeatCount="indefinite"
              />
              <animate
                attributeName="r"
                values={`${11 + i * 2};${20 + i * 6}`}
                dur="1s"
                begin={`${i * 0.22}s`}
                repeatCount="indefinite"
              />
            </circle>
          ))}
      </g>

      {/* rótulo do rádio */}
      <g transform={`translate(${LARGURA - 128} 74)`}>
        <path
          d={`M 96 26 C 130 26, 130 -6, ${PLACA.x + PLACA.l - (LARGURA - 128)} 6`}
          fill="none"
          stroke={semWifi ? "#3f4b57" : "#22d3ee"}
          strokeWidth={2}
          strokeDasharray="4 4"
          opacity={0.7}
        />
      </g>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Monitor serial                                                      */
/* ------------------------------------------------------------------ */

/**
 * O que sairia pela USB.
 *
 * O firmware REV J escreve no serial a cada leitura. Mostrar as mesmas linhas
 * aqui é o que convence quem já abriu um monitor serial de que o pacote é o
 * pacote — e é onde o operador vê o instante exato em que um limiar disparou.
 */
function MonitorSerial({ linhas }: { linhas: string[] }) {
  const fim = useRef<HTMLDivElement>(null);
  useEffect(() => {
    fim.current?.scrollIntoView({ block: "end" });
  }, [linhas]);

  return (
    <div className="max-h-40 overflow-y-auto rounded-md border border-linha bg-[#080c11] p-2">
      {linhas.length === 0 ? (
        <p className="numero text-[10px] text-muted-foreground">
          Aguardando a primeira leitura da placa…
        </p>
      ) : (
        <pre className="numero whitespace-pre-wrap break-all text-[10px] leading-relaxed text-[#8fd8a8]">
          {linhas.join("\n")}
        </pre>
      )}
      <div ref={fim} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Painel                                                              */
/* ------------------------------------------------------------------ */

export function PainelESP32({
  sensores,
  ocorrencias,
  semWifi,
  alertaDispositivo,
  transmitindo,
  pacotesEnviados,
  linhasSerial,
}: {
  sensores: EstadoSensores;
  ocorrencias: Ocorrencia[];
  semWifi: boolean;
  alertaDispositivo: boolean;
  transmitindo: boolean;
  pacotesEnviados: number;
  linhasSerial: string[];
}) {
  const acionados = new Set(ocorrencias.map((o) => o.sensor));
  // Alarme disparado só porque o limiar do firmware está abaixo da faixa normal
  // de trabalho do motor — não porque exista risco. Vale avisar, não esconder.
  const limiarBaixoDemais =
    sensores.temperaturaMotorC >= LIMIARES_FIRMWARE.temperaturaC && sensores.temperaturaMotorC < 95;

  const valorDe = (id: IdSensor): { texto: string; alerta: boolean } => {
    switch (id) {
      case "ds18b20":
        return {
          texto: `${sensores.temperaturaMotorC.toFixed(1)} °C`,
          alerta: sensores.temperaturaMotorC >= LIMIARES_FIRMWARE.temperaturaC,
        };
      case "dht22":
        return {
          texto: `${sensores.temperaturaArC.toFixed(1)} °C · ${sensores.umidadePct.toFixed(0)} %`,
          alerta: sensores.umidadePct >= LIMIARES_FIRMWARE.umidadePct,
        };
      case "mpu6050":
        return {
          texto: `${sensores.inclinacaoGraus.toFixed(1)}° · ${sensores.vibracaoG.toFixed(2)} g`,
          alerta:
            sensores.inclinacaoGraus >= LIMIARES_FIRMWARE.inclinacaoGraus ||
            sensores.vibracaoG >= LIMIARES_FIRMWARE.vibracaoG,
        };
      case "pressao":
        return {
          texto: `${sensores.pressaoEntradaV.toFixed(2)} V → ${sensores.pressaoBar.toFixed(1)} bar`,
          alerta: sensores.pressaoBar < 2.5,
        };
      case "wifi":
        return { texto: semWifi ? "desconectado" : "conectado", alerta: semWifi };
    }
  };

  return (
    <div className="rounded-lg border border-linha bg-painel">
      <div className="flex items-center justify-between border-b border-linha px-3 py-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold">
          <Cpu className="size-3.5 text-primary" aria-hidden /> SAM-001 REV J
        </span>
        <span className={`selo ${transmitindo ? "selo-ia" : "selo-neutro"}`}>
          {transmitindo ? "transmitindo" : "em repouso"}
        </span>
      </div>

      <div className="border-b border-linha bg-[#0b1118] px-2 py-2">
        <Placa
          sensoresAtivos={acionados}
          semWifi={semWifi}
          alerta={alertaDispositivo}
          transmitindo={transmitindo}
        />
      </div>

      {/* Leituras */}
      <div className="divide-y divide-linha/60">
        {SENSORES.map((s) => {
          const v = valorDe(s.id);
          const ativo = acionados.has(s.id);
          const Icone = s.id === "wifi" && semWifi ? WifiOff : s.icone;
          return (
            <div
              key={s.id}
              className={`flex items-center gap-2.5 px-3 py-2 transition-colors ${ativo ? "bg-risco-alto-fraco/40" : ""}`}
            >
              <span
                className="flex size-7 shrink-0 items-center justify-center rounded-md transition-all"
                style={{
                  background: ativo ? `${s.cor}22` : "var(--superficie-alta)",
                  boxShadow: ativo ? `0 0 0 1px ${s.cor}` : "none",
                }}
              >
                <Icone
                  className="size-3.5"
                  style={{ color: ativo ? s.cor : "var(--muted-foreground)" }}
                  aria-hidden
                />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11px] font-medium">{s.rotulo}</p>
                <p className="numero text-[10px] text-muted-foreground">{s.gpio}</p>
              </div>
              <span
                className={`numero text-xs ${v.alerta ? "text-risco-critico" : "text-foreground"}`}
              >
                {v.texto}
              </span>
            </div>
          );
        })}
      </div>

      {/* Monitor serial */}
      <div className="border-t border-linha p-3">
        <div className="mb-1.5 flex items-center justify-between">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Monitor serial · 115200 baud
          </p>
          <span className="numero text-[10px] text-muted-foreground">
            {pacotesEnviados} pacote(s)
          </span>
        </div>
        <MonitorSerial linhas={linhasSerial} />
        <p className="mt-1.5 text-[10px] text-muted-foreground">
          Limiares do <code className="numero">config.h</code>: {LIMIARES_FIRMWARE.temperaturaC} °C ·{" "}
          {LIMIARES_FIRMWARE.umidadePct} % · {LIMIARES_FIRMWARE.inclinacaoGraus}° ·{" "}
          {LIMIARES_FIRMWARE.vibracaoG} g
        </p>
        {limiarBaixoDemais && (
          <p className="mt-1.5 rounded border border-risco-moderado/40 bg-risco-moderado-fraco px-2 py-1 text-[10px] text-risco-moderado">
            <strong>Achado do simulador:</strong> o motor está a{" "}
            {sensores.temperaturaMotorC.toFixed(0)} °C, que é faixa normal de trabalho para um
            diesel agrícola — mas acima de{" "}
            <code className="numero">ALERT_TEMPERATURE_C = {LIMIARES_FIRMWARE.temperaturaC}</code>{" "}
            do <code className="numero">config.h</code>. Com o DS18B20 no bloco do motor, esse
            limiar deixa o buzzer tocando o turno inteiro e o condutor aprende a ignorá-lo. Provável
            ajuste: 95–105 °C.
          </p>
        )}
      </div>

      {/* O que a placa percebeu */}
      <div className="border-t border-linha p-3">
        <p className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          <Volume2
            className={`size-3 ${alertaDispositivo ? "animate-pulse text-risco-critico" : ""}`}
            aria-hidden
          />
          Detectado a bordo
        </p>
        {ocorrencias.length === 0 ? (
          <p className="text-[11px] text-muted-foreground">
            Nenhuma condição de risco. A placa segue medindo e enviando normalmente.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {ocorrencias.map((o, i) => (
              <li key={i} className="flex items-start gap-1.5">
                <span
                  className={`mt-0.5 selo ${
                    o.severidade === "critico"
                      ? "selo-critico"
                      : o.severidade === "alto"
                        ? "selo-alto"
                        : "selo-moderado"
                  }`}
                >
                  {o.severidade}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] font-medium leading-tight">{o.titulo}</span>
                  <span className="block text-[10px] leading-tight text-muted-foreground">
                    {o.detalhe}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
