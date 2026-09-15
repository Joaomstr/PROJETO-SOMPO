import {
  Cable,
  Cpu,
  Droplets,
  Gauge,
  Move3d,
  Satellite,
  Thermometer,
  Volume2,
  VolumeX,
  Wifi,
} from "lucide-react";
import { tempoRelativo } from "@/componentes/comuns";
import type { ComponentePlaca, IdComponente, Luz, SaudePlaca } from "@/dominio/saude-placa";

/**
 * A SAM-001.3 física, desenhada e acesa pelo último pacote que ela mandou.
 *
 * POR QUE UM PAINEL SEPARADO DO SIMULADOR
 * O `/campo-3d` tem um painel igual na aparência, mas ele é a REV J: DevKit V1
 * de 30 pinos, buzzer no GPIO13 e sem GPS nem CAN. A placa fabricada é outra —
 * ESP32-DEVKITM-1, buzzer no GPIO25, GPS no J4, CAN no J7 — e o simulador
 * continua REV J de propósito. Um painel por hardware evita que um dos dois
 * minta sobre o que está ligado onde.
 *
 * Os GPIOs são os que o firmware REV11 imprime no boot (`printPinout`). A ORDEM
 * dos pinos no desenho é esquemática: a documentação da Espressif não publica a
 * sequência física em texto, e o projeto já apagou uma pinagem inventada.
 *
 * O que cada luz significa, e por que placa e plataforma aparecem separadas,
 * está em `src/dominio/saude-placa.ts`.
 */

/* ------------------------------------------------------------------ */
/* Hardware da SAM-001.3                                               */
/* ------------------------------------------------------------------ */

interface Modulo {
  id: IdComponente;
  curto: string;
  rotulo: string;
  gpio: string;
  /** Pinos do DevKit onde o módulo chega. */
  pads: string[];
  icone: typeof Cpu;
  cor: string;
  lado: "esq" | "dir";
  y: number;
}

const MODULOS: Modulo[] = [
  {
    id: "j1",
    curto: "MOTOR",
    rotulo: "Temperatura do motor · 1-Wire",
    gpio: "GPIO4 · conector J1",
    pads: ["IO4"],
    icone: Thermometer,
    cor: "#f97316",
    lado: "esq",
    y: 30,
  },
  {
    id: "j3",
    curto: "DHT22",
    rotulo: "DHT22 · ar da cabine",
    gpio: "GPIO23 · conector J3",
    pads: ["IO23"],
    icone: Droplets,
    cor: "#38bdf8",
    lado: "esq",
    y: 100,
  },
  {
    id: "j2",
    curto: "MPU6050",
    rotulo: "MPU6050 · chassi",
    gpio: "GPIO21/22 (I²C) · J2",
    pads: ["IO21", "IO22"],
    icone: Move3d,
    cor: "#a78bfa",
    lado: "esq",
    y: 170,
  },
  {
    id: "j4",
    curto: "GPS",
    rotulo: "GNSS NEO-M8N · posição",
    gpio: "UART GPIO32/27 · J4",
    pads: ["IO32", "IO27"],
    icone: Satellite,
    cor: "#34d399",
    lado: "esq",
    y: 240,
  },
  {
    id: "wifi",
    curto: "Wi-Fi",
    rotulo: "Rádio Wi-Fi 2,4 GHz",
    gpio: "interno ao módulo",
    pads: [],
    icone: Wifi,
    cor: "#22d3ee",
    lado: "dir",
    y: 30,
  },
  {
    id: "j5",
    curto: "PRESSÃO",
    rotulo: "SEN0257 · pressão 0–16 bar",
    gpio: "GPIO34 (ADC1) · J5",
    pads: ["IO34"],
    icone: Gauge,
    cor: "#fbbf24",
    lado: "dir",
    y: 100,
  },
  {
    id: "j7",
    curto: "CAN",
    rotulo: "CAN J1939 · ECU do trator",
    gpio: "GPIO19/18 · U4 → J7",
    pads: ["IO19", "IO18"],
    icone: Cable,
    cor: "#f472b6",
    lado: "dir",
    y: 170,
  },
];

const BUZZER = { gpio: "GPIO25 · Q1", pad: "IO25", y: 240 };

const PADS_ESQ = ["3V3", "GND", "IO4", "IO23", "IO21", "IO22", "IO32", "IO27"];
const PADS_DIR = ["5V", "GND", "IO34", "IO19", "IO18", "IO25", "IO13", "IO14", "IO26", "IO33"];

/** Os quatro LEDs de diagnóstico da PCB (LED2–LED5, vermelhos 0805 na BOM). */
const LEDS = [
  { rotulo: "SIS", gpio: "IO13" },
  { rotulo: "SEN", gpio: "IO14" },
  { rotulo: "COM", gpio: "IO26" },
  { rotulo: "ALR", gpio: "IO33" },
];

const COR_LUZ: Record<Luz, string> = {
  verde: "#22c55e",
  amarelo: "#f59e0b",
  vermelho: "#e5484d",
  cinza: "#52606d",
};

const LARGURA = 460;
const ALTURA = 320;
const PLACA = { x: 180, y: 18, l: 100, a: 290 };
const Y_PADS = PLACA.y + 112;
const ALTURA_PADS = PLACA.a - 150;
const LARGURA_MODULO = 110;

/**
 * Posição de um pino pela coluna em que ele está desenhado. Os pinos de energia
 * se repetem nas duas colunas (GND), então procurar pelo nome devolvia sempre o
 * da esquerda e o rótulo da direita saía fora da placa.
 */
function posicaoPad(indice: number, esquerda: boolean): { x: number; y: number } {
  const coluna = esquerda ? PADS_ESQ : PADS_DIR;
  return {
    x: esquerda ? PLACA.x + 8 : PLACA.x + PLACA.l - 8,
    y: Y_PADS + (indice * ALTURA_PADS) / (coluna.length - 1),
  };
}

/** Pino de destino de um fio. Só os IOs, que têm nome único nas duas colunas. */
function padXY(nome: string): { x: number; y: number } | null {
  const e = PADS_ESQ.indexOf(nome);
  if (e >= 0) return { x: PLACA.x + 8, y: Y_PADS + (e * ALTURA_PADS) / (PADS_ESQ.length - 1) };
  const d = PADS_DIR.indexOf(nome);
  if (d >= 0) {
    return { x: PLACA.x + PLACA.l - 8, y: Y_PADS + (d * ALTURA_PADS) / (PADS_DIR.length - 1) };
  }
  return null;
}

/** Pisca o elemento SVG no ritmo da gravidade: vermelho rápido, amarelo devagar. */
function Piscar({ luz, ativo }: { luz: Luz; ativo: boolean }) {
  if (!ativo) return null;
  return (
    <animate
      attributeName="opacity"
      values="1;0.2;1"
      dur={luz === "vermelho" ? "0.7s" : "1.4s"}
      repeatCount="indefinite"
    />
  );
}

/** Anéis que saem de um ponto, como o buzzer da placa quando toca. */
function Aneis({ cx, cy, raio, cor }: { cx: number; cy: number; raio: number; cor: string }) {
  return (
    <>
      {[1, 2, 3].map((i) => (
        <circle
          key={i}
          cx={cx}
          cy={cy}
          r={raio}
          fill="none"
          stroke={cor}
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
            values={`${raio + i * 2};${raio + 9 + i * 6}`}
            dur="1s"
            begin={`${i * 0.22}s`}
            repeatCount="indefinite"
          />
        </circle>
      ))}
    </>
  );
}

function Desenho({ placa, vivo }: { placa: SaudePlaca; vivo: boolean }) {
  const porId = new Map(placa.componentes.map((c) => [c.id, c]));
  const { buzzer } = placa;
  const problemas = placa.componentes.filter((c) => c.luz === "vermelho").map((c) => c.id);

  return (
    <svg
      viewBox={`0 0 ${LARGURA} ${ALTURA}`}
      className="w-full"
      role="img"
      aria-label={
        problemas.length
          ? `Placa SAM-001.3 com problema em ${problemas.join(", ")}`
          : "Placa SAM-001.3 sem componente em falha"
      }
    >
      <defs>
        <linearGradient id="pcb-fisica" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0f3b2c" />
          <stop offset="100%" stopColor="#0a2a20" />
        </linearGradient>
        <linearGradient id="blindagem-fisica" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#cfd6da" />
          <stop offset="55%" stopColor="#9aa4aa" />
          <stop offset="100%" stopColor="#c3cbd0" />
        </linearGradient>
      </defs>

      <g opacity={vivo ? 1 : 0.55}>
        {/* ---- fios ---- */}
        {MODULOS.flatMap((m) =>
          m.pads.map((pad, i) => {
            const p = padXY(pad);
            const c = porId.get(m.id);
            if (!p || !c) return null;
            const xm = m.lado === "esq" ? 20 + LARGURA_MODULO : LARGURA - 20 - LARGURA_MODULO;
            const ym = m.y + 16 + i * 11;
            const curva = m.lado === "esq" ? 40 : -40;
            const cor = c.luz === "vermelho" ? COR_LUZ.vermelho : m.cor;
            return (
              <path
                key={`${m.id}-${pad}`}
                d={`M ${xm} ${ym} C ${xm + curva} ${ym}, ${p.x - curva} ${p.y}, ${p.x} ${p.y}`}
                fill="none"
                stroke={cor}
                strokeWidth={2}
                strokeLinecap="round"
                strokeDasharray={vivo ? "7 5" : undefined}
              >
                {vivo && (
                  <animate
                    attributeName="stroke-dashoffset"
                    from="24"
                    to="0"
                    dur="0.9s"
                    repeatCount="indefinite"
                  />
                )}
              </path>
            );
          }),
        )}
        {(() => {
          const p = padXY(BUZZER.pad);
          if (!p) return null;
          const xm = LARGURA - 20 - LARGURA_MODULO;
          const ym = BUZZER.y + 22;
          return (
            <path
              d={`M ${xm} ${ym} C ${xm - 40} ${ym}, ${p.x + 40} ${p.y}, ${p.x} ${p.y}`}
              fill="none"
              stroke={buzzer.apitando ? COR_LUZ.vermelho : "#64748b"}
              strokeWidth={2}
              strokeLinecap="round"
            />
          );
        })()}

        {/* ---- módulos ---- */}
        {MODULOS.map((m) => {
          const c = porId.get(m.id);
          if (!c) return null;
          const x = m.lado === "esq" ? 20 : LARGURA - 20 - LARGURA_MODULO;
          const cor = COR_LUZ[c.luz];
          const destacado = c.luz === "vermelho" || c.luz === "amarelo";
          return (
            <g key={m.id}>
              <rect
                x={x}
                y={m.y}
                width={LARGURA_MODULO}
                height={48}
                rx={5}
                fill="#132030"
                stroke={destacado ? cor : "#2c3a4a"}
                strokeWidth={destacado ? 2 : 1.2}
              >
                <Piscar luz={c.luz} ativo={vivo && c.piscando} />
              </rect>
              {vivo && c.apitando && (
                <Aneis cx={x + 15} cy={m.y + 16} raio={6} cor={COR_LUZ.vermelho} />
              )}
              <circle cx={x + 15} cy={m.y + 16} r={5.5} fill={cor}>
                <Piscar luz={c.luz} ativo={vivo && c.piscando} />
              </circle>
              <text x={x + 28} y={m.y + 20} fontSize={10.5} fill="#dbe6f0" fontWeight="600">
                {m.curto}
              </text>
              <text x={x + 8} y={m.y + 38} fontSize={8.2} fill="#7f93a8">
                {m.gpio}
              </text>
            </g>
          );
        })}

        {/* ---- buzzer ---- */}
        <g transform={`translate(${LARGURA - 20 - LARGURA_MODULO} ${BUZZER.y})`}>
          <rect
            x={0}
            y={0}
            width={LARGURA_MODULO}
            height={48}
            rx={5}
            fill="#132030"
            stroke={buzzer.apitando ? COR_LUZ.vermelho : "#2c3a4a"}
            strokeWidth={buzzer.apitando ? 2 : 1.2}
          />
          <circle cx={20} cy={24} r={11} fill="#1b1f24" stroke="#39424b" />
          <circle cx={20} cy={24} r={3} fill="#0b0e11" />
          {vivo && buzzer.apitando && <Aneis cx={20} cy={24} raio={11} cor={COR_LUZ.vermelho} />}
          <text x={38} y={22} fontSize={10.5} fill="#dbe6f0" fontWeight="600">
            BUZZER{buzzer.apitando && buzzer.bipes > 0 ? ` ${buzzer.bipes}×` : ""}
          </text>
          <text x={38} y={36} fontSize={8.2} fill="#7f93a8">
            {BUZZER.gpio}
          </text>
        </g>

        {/* ---- DevKit ---- */}
        <rect
          x={PLACA.x}
          y={PLACA.y}
          width={PLACA.l}
          height={PLACA.a}
          rx={5}
          fill="url(#pcb-fisica)"
          stroke="#07231a"
          strokeWidth={1.4}
        />
        <rect
          x={PLACA.x + 14}
          y={PLACA.y + 18}
          width={PLACA.l - 28}
          height={66}
          rx={2.5}
          fill="url(#blindagem-fisica)"
          stroke="#7c868c"
        />
        <text
          x={PLACA.x + PLACA.l / 2}
          y={PLACA.y + 50}
          textAnchor="middle"
          fontSize={7.4}
          fill="#39434a"
          fontWeight="700"
        >
          ESP32-MINI-1
        </text>
        <text
          x={PLACA.x + PLACA.l / 2}
          y={PLACA.y + 62}
          textAnchor="middle"
          fontSize={5.8}
          fill="#5b666d"
        >
          DEVKITM-1
        </text>
        <path
          d={`M ${PLACA.x + 24} ${PLACA.y + 12} h 9 v -5 h 9 v 5 h 9 v -5 h 9 v 5 h 9`}
          fill="none"
          stroke={porId.get("wifi")?.luz === "vermelho" ? "#3f4b57" : "#d8b34a"}
          strokeWidth={2}
        />
        <path
          d={`M ${LARGURA - 20 - LARGURA_MODULO} 56 C ${PLACA.x + PLACA.l + 30} 56, ${PLACA.x + PLACA.l + 20} ${PLACA.y + 10}, ${PLACA.x + PLACA.l - 20} ${PLACA.y + 10}`}
          fill="none"
          stroke="#22d3ee"
          strokeWidth={2}
          strokeDasharray="4 4"
          opacity={0.7}
        />

        {/* pinos usados, em ordem esquemática */}
        {[PADS_ESQ, PADS_DIR].map((coluna, ic) =>
          coluna.map((nome, indice) => {
            const p = posicaoPad(indice, ic === 0);

            const esq = ic === 0;
            return (
              <g key={`${ic}-${nome}`}>
                <rect x={p.x - 4} y={p.y - 4} width={8} height={8} rx={1} fill="#1a1d1f" />
                <circle cx={p.x} cy={p.y} r={2.6} fill="#c9a227" />
                <text
                  x={esq ? p.x + 8 : p.x - 8}
                  y={p.y + 2.6}
                  textAnchor={esq ? "start" : "end"}
                  fontSize={6.2}
                  fill="#e9f2ea"
                  fontWeight="600"
                >
                  {nome}
                </text>
              </g>
            );
          }),
        )}

        {/* LEDs de diagnóstico da PCB, no ritmo que o firmware usa */}
        {LEDS.map((led, i) => {
          const x = PLACA.x + 22 + i * 19;
          const y = PLACA.y + 96;
          const aceso =
            led.rotulo === "SIS" || led.rotulo === "COM"
              ? vivo
              : led.rotulo === "SEN"
                ? true
                : buzzer.nivel !== "normal";
          const pisca =
            vivo &&
            (led.rotulo === "SIS" ||
              (led.rotulo === "SEN" && buzzer.apitando) ||
              (led.rotulo === "ALR" && buzzer.nivel !== "normal"));
          return (
            <g key={led.rotulo}>
              <circle cx={x} cy={y} r={3.2} fill={aceso ? "#ef4444" : "#3b1618"}>
                {pisca && (
                  <animate
                    attributeName="opacity"
                    values="1;0.15;1"
                    dur={led.rotulo === "ALR" && buzzer.nivel === "critico" ? "0.3s" : "1s"}
                    repeatCount="indefinite"
                  />
                )}
              </circle>
              <text x={x} y={y + 10} textAnchor="middle" fontSize={5} fill="#8fb8a4">
                {led.rotulo}
              </text>
            </g>
          );
        })}
      </g>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Painel                                                              */
/* ------------------------------------------------------------------ */

const CLASSE_PONTO: Record<Luz, string> = {
  verde: "bg-risco-baixo",
  amarelo: "bg-risco-moderado",
  vermelho: "bg-risco-critico",
  cinza: "bg-muted-foreground/40",
};

const CLASSE_LEITURA: Record<Luz, string> = {
  verde: "text-foreground",
  amarelo: "text-risco-moderado",
  vermelho: "text-risco-critico",
  cinza: "text-muted-foreground",
};

function Linha({ modulo, c, vivo }: { modulo: Modulo; c: ComponentePlaca; vivo: boolean }) {
  const Icone = modulo.icone;
  const pisca = vivo && c.piscando;
  const fundo =
    c.luz === "vermelho"
      ? "bg-risco-critico-fraco/40"
      : c.luz === "amarelo" && c.piscando
        ? "bg-risco-moderado-fraco/40"
        : "";
  const plataformaRelevante = c.plataforma && c.plataforma.faixa !== "baixo";
  return (
    <div className={`flex items-start gap-2.5 px-3 py-2 ${fundo}`}>
      <span className="relative mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-superficie-alta">
        <Icone className="size-3.5" style={{ color: modulo.cor }} aria-hidden />
        <span
          className={`absolute -right-0.5 -top-0.5 size-2.5 rounded-full ring-2 ring-painel ${CLASSE_PONTO[c.luz]} ${
            pisca
              ? c.luz === "vermelho"
                ? "animate-[pulse_0.7s_cubic-bezier(0.4,0,0.6,1)_infinite]"
                : "animate-pulse"
              : ""
          }`}
          aria-label={`luz ${c.luz}${c.piscando ? " piscando" : ""}`}
        />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[11px] font-medium">{modulo.rotulo}</p>
        <p className="numero text-[10px] text-muted-foreground">{modulo.gpio}</p>
        {c.placa.motivo && (
          <p className="mt-0.5 text-[10px] leading-snug">
            <span className="font-semibold">placa:</span> {c.placa.motivo}
            {c.apitando ? " · apitando" : ""}
          </p>
        )}
        {plataformaRelevante && (
          <p className="mt-0.5 text-[10px] leading-snug">
            <span className="font-semibold">plataforma:</span> {c.plataforma?.motivo}
          </p>
        )}
      </div>
      <span className={`numero shrink-0 text-right text-xs ${CLASSE_LEITURA[c.luz]}`}>
        {c.leitura}
      </span>
    </div>
  );
}

export function PainelPlacaFisica({
  placa,
  online,
  firmware,
  ultimoContato,
}: {
  placa: SaudePlaca;
  online: boolean;
  firmware: string;
  ultimoContato: string;
}) {
  const { buzzer } = placa;
  const comProblema = placa.componentes.some((c) => c.luz === "vermelho");
  const selo = !online
    ? { classe: "selo-neutro", texto: "sem contato" }
    : buzzer.apitando
      ? { classe: buzzer.nivel === "critico" ? "selo-critico" : "selo-alto", texto: "apitando" }
      : comProblema
        ? { classe: "selo-critico", texto: "com problema" }
        : { classe: "selo-baixo", texto: "operando" };

  return (
    <div className="rounded-lg border border-linha bg-painel">
      <div className="flex items-center justify-between gap-2 border-b border-linha px-3 py-2">
        <span className="flex min-w-0 items-center gap-1.5 text-xs font-semibold">
          <Cpu className="size-3.5 shrink-0 text-primary" aria-hidden />
          <span className="truncate">SAM-001.3 · REV11</span>
          {firmware && (
            <span className="numero truncate font-normal text-muted-foreground">{firmware}</span>
          )}
        </span>
        <span
          className={`selo ${selo.classe}`}
          title={online ? undefined : `último pacote ${tempoRelativo(ultimoContato)}`}
        >
          {selo.texto}
        </span>
      </div>

      <div className="border-b border-linha bg-[#0b1118] px-2 py-2">
        <Desenho placa={placa} vivo={online} />
      </div>

      <div className="divide-y divide-linha/60">
        {MODULOS.map((m) => {
          const c = placa.componentes.find((x) => x.id === m.id);
          return c ? <Linha key={m.id} modulo={m} c={c} vivo={online} /> : null;
        })}
        <div
          className={`flex items-start gap-2.5 px-3 py-2 ${buzzer.apitando ? "bg-risco-critico-fraco/40" : ""}`}
        >
          <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-superficie-alta">
            {buzzer.apitando ? (
              <Volume2
                className={`size-3.5 text-risco-critico ${online ? "animate-pulse" : ""}`}
                aria-hidden
              />
            ) : (
              <VolumeX className="size-3.5 text-muted-foreground" aria-hidden />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-medium">Buzzer · alarme da placa</p>
            <p className="numero text-[10px] text-muted-foreground">
              {BUZZER.gpio}
              {buzzer.codigo && buzzer.codigo !== "NONE" ? ` · ${buzzer.codigo}` : ""}
            </p>
          </div>
          <span
            className={`numero shrink-0 text-right text-xs ${buzzer.apitando ? "text-risco-critico" : "text-muted-foreground"}`}
          >
            {buzzer.explicacao}
          </span>
        </div>
      </div>

      <p className="border-t border-linha px-3 py-2 text-[10px] leading-snug text-muted-foreground">
        <strong>Vermelho piscando</strong>: falha na placa ou risco alto/crítico ·{" "}
        <strong>amarelo piscando</strong>: a placa pede atenção · <strong>amarelo fixo</strong>:
        aguardando ou risco moderado · <strong>cinza</strong>: sem leitura. &quot;placa&quot; é o
        julgamento do firmware; &quot;plataforma&quot;, o do modelo de risco.
        {placa.fonte === "colunas" &&
          " Este firmware não informa o alarme por sensor: as luzes usam só o que foi gravado nas colunas."}{" "}
        Pinos em ordem esquemática.
      </p>
    </div>
  );
}
