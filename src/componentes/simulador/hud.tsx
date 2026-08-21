import { nomeMarcha, velocidadeKmh, type EstadoVeiculo } from "@/dominio/campo3d/veiculo";
import { ROTULO_ZONA, type Zona } from "@/dominio/campo3d/terreno";

/**
 * Painel de instrumentos sobre a cena.
 *
 * Mostra o que o operador de uma máquina agrícola olha: rotação, marcha,
 * velocidade e as condições que mudam a decisão dele (distância da água,
 * patinagem, inclinação). Cada número aqui é o mesmo que a SAM-001 está
 * medindo e enviando — o HUD não tem fonte própria de verdade.
 *
 * Ele fica por cima do canvas em HTML, não dentro da cena 3D. Assim continua
 * nítido em qualquer resolução, é lido por leitor de tela e não custa um único
 * triângulo ao motor.
 */

/** Conta-giros em arco, com faixa vermelha a partir da rotação de potência. */
function Tacometro({
  rpm,
  rpmCorte,
  rpmPotencia,
}: {
  rpm: number;
  rpmCorte: number;
  rpmPotencia: number;
}) {
  const min = 0;
  const max = rpmCorte;
  const fracao = Math.max(0, Math.min(1, (rpm - min) / (max - min)));
  // Arco de 240°, começando em 150° (canto inferior esquerdo).
  const ANG_INICIO = 150;
  const ANG_TOTAL = 240;
  const raio = 42;
  const centro = 50;

  const ponto = (frac: number, r: number) => {
    const a = ((ANG_INICIO + frac * ANG_TOTAL) * Math.PI) / 180;
    return [centro + Math.cos(a) * r, centro + Math.sin(a) * r] as const;
  };

  const arco = (de: number, ate: number, r: number) => {
    const [x1, y1] = ponto(de, r);
    const [x2, y2] = ponto(ate, r);
    const grande = (ate - de) * ANG_TOTAL > 180 ? 1 : 0;
    return `M ${x1} ${y1} A ${r} ${r} 0 ${grande} 1 ${x2} ${y2}`;
  };

  const inicioVermelho = (rpmPotencia - min) / (max - min);
  const [px, py] = ponto(fracao, raio - 4);

  return (
    <svg viewBox="0 0 100 100" className="size-24" role="img" aria-label={`${rpm.toFixed(0)} rpm`}>
      <path d={arco(0, 1, raio)} fill="none" stroke="var(--linha)" strokeWidth={7} />
      <path
        d={arco(inicioVermelho, 1, raio)}
        fill="none"
        stroke="var(--risco-critico)"
        strokeWidth={7}
        opacity={0.5}
      />
      <path
        d={arco(0, Math.max(0.001, fracao), raio)}
        fill="none"
        stroke={fracao > inicioVermelho ? "var(--risco-critico)" : "var(--primary)"}
        strokeWidth={7}
        strokeLinecap="round"
      />
      <line
        x1={centro}
        y1={centro}
        x2={px}
        y2={py}
        stroke="var(--foreground)"
        strokeWidth={2.2}
        strokeLinecap="round"
      />
      <circle cx={centro} cy={centro} r={3.4} fill="var(--foreground)" />
      <text
        x={centro}
        y={centro + 26}
        textAnchor="middle"
        fontSize={13}
        fill="var(--foreground)"
        fontFamily="var(--font-mono)"
        fontWeight="600"
      >
        {rpm.toFixed(0)}
      </text>
      <text
        x={centro}
        y={centro + 35}
        textAnchor="middle"
        fontSize={7}
        fill="var(--muted-foreground)"
      >
        rpm
      </text>
    </svg>
  );
}

/**
 * Horizonte artificial.
 *
 * O número da inclinação diz quanto; este desenho diz para QUE LADO. Numa
 * encosta é a diferença entre saber que está inclinado e saber que a roda que
 * vai levantar é a de cima.
 */
function Inclinometro({ rolagem, arfagem }: { rolagem: number; arfagem: number }) {
  const grausRolagem = (rolagem * 180) / Math.PI;
  const deslocamento = Math.max(-26, Math.min(26, ((arfagem * 180) / Math.PI) * 1.1));
  const critico = Math.abs(grausRolagem) > 25;
  return (
    <svg viewBox="0 0 64 64" className="size-14" role="img" aria-label="Inclinação da máquina">
      <defs>
        <clipPath id="hud-recorte">
          <circle cx={32} cy={32} r={26} />
        </clipPath>
      </defs>
      <circle cx={32} cy={32} r={26} fill="#1b2b3a" />
      <g clipPath="url(#hud-recorte)">
        <g transform={`rotate(${-grausRolagem} 32 32) translate(0 ${deslocamento})`}>
          <rect x={-30} y={32} width={124} height={70} fill="#6b5533" />
          <rect x={-30} y={-38} width={124} height={70} fill="#2c5f86" />
          <line x1={-30} y1={32} x2={94} y2={32} stroke="#e8edf2" strokeWidth={1.4} />
        </g>
      </g>
      <path
        d="M 18 32 L 27 32 M 46 32 L 37 32 M 32 27 L 32 32"
        stroke={critico ? "var(--risco-critico)" : "var(--primary)"}
        strokeWidth={2.2}
        strokeLinecap="round"
        fill="none"
      />
      <circle
        cx={32}
        cy={32}
        r={26}
        fill="none"
        stroke={critico ? "var(--risco-critico)" : "var(--linha)"}
        strokeWidth={2}
      />
    </svg>
  );
}

/** Barra horizontal com faixa de alerta — usada para carga, patinagem e água. */
function Barra({
  rotulo,
  valor,
  maximo,
  unidade,
  limiar,
  invertido,
}: {
  rotulo: string;
  valor: number;
  maximo: number;
  unidade: string;
  /** Acima (ou abaixo, se invertido) deste valor a barra fica vermelha. */
  limiar?: number;
  invertido?: boolean;
}) {
  const frac = Math.max(0, Math.min(1, valor / maximo));
  const alerta = limiar === undefined ? false : invertido ? valor <= limiar : valor >= limiar;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[9px] uppercase tracking-wide text-muted-foreground">{rotulo}</span>
        <span className={`numero text-[11px] ${alerta ? "text-risco-critico" : "text-foreground"}`}>
          {valor.toFixed(valor < 10 ? 1 : 0)}
          <span className="ml-0.5 text-[9px] text-muted-foreground">{unidade}</span>
        </span>
      </div>
      <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-superficie-alta">
        <div
          className="h-full rounded-full transition-[width] duration-150"
          style={{
            width: `${frac * 100}%`,
            background: alerta ? "var(--risco-critico)" : "var(--primary)",
          }}
        />
      </div>
    </div>
  );
}

export function HUD({
  veiculo,
  zona,
  distanciaAguaM,
  inclinacaoGraus,
  temperaturaMotorC,
  combustivelPct,
  nomeMaquina,
  rpmCorte,
  rpmPotencia,
  implemento,
}: {
  veiculo: EstadoVeiculo;
  zona: Zona;
  distanciaAguaM: number;
  inclinacaoGraus: number;
  temperaturaMotorC: number;
  combustivelPct: number;
  nomeMaquina: string;
  rpmCorte: number;
  rpmPotencia: number;
  implemento?: string;
}) {
  const kmh = Math.abs(velocidadeKmh(veiculo));
  const rodasNoAr = veiculo.rodas.filter((r) => !r.noChao).length;

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-3">
      {/* Instrumentos principais */}
      <div className="flex items-end gap-2 rounded-lg border border-linha bg-painel/85 p-2 backdrop-blur">
        <Tacometro rpm={veiculo.rpm} rpmCorte={rpmCorte} rpmPotencia={rpmPotencia} />
        <div className="pb-1">
          <p className="numero text-4xl font-semibold leading-none tabular-nums">
            {kmh.toFixed(0)}
          </p>
          <p className="text-[10px] text-muted-foreground">km/h</p>
          <div className="mt-1.5 flex items-center gap-1.5">
            <span className="selo selo-neutro numero text-sm font-semibold">
              {nomeMarcha(veiculo.marcha)}
            </span>
            {veiculo.travado && <span className="selo selo-alto">freio</span>}
            {veiculo.implemento && <span className="selo selo-ia">TDF</span>}
          </div>
        </div>
        <div className="pb-1 pl-1">
          <Inclinometro rolagem={veiculo.rolagem} arfagem={veiculo.arfagem} />
        </div>
      </div>

      {/* Condições */}
      <div className="w-52 space-y-1.5 rounded-lg border border-linha bg-painel/85 p-2.5 backdrop-blur">
        <div>
          <p className="truncate text-[11px] font-semibold">{nomeMaquina}</p>
          {implemento && (
            <p className="truncate text-[9px] text-muted-foreground">
              {implemento} · {veiculo.implemento ? "engatado" : "desengatado"}
            </p>
          )}
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-medium">{ROTULO_ZONA[zona]}</span>
          {veiculo.tombado && <span className="selo selo-critico">TOMBOU</span>}
          {!veiculo.tombado && rodasNoAr > 0 && (
            <span className="selo selo-alto">{rodasNoAr} roda(s) no ar</span>
          )}
        </div>
        <Barra
          rotulo="Distância da água"
          valor={Math.min(999, distanciaAguaM)}
          maximo={200}
          unidade="m"
          limiar={25}
          invertido
        />
        <Barra rotulo="Inclinação" valor={inclinacaoGraus} maximo={45} unidade="°" limiar={30} />
        <Barra
          rotulo="Patinagem"
          valor={veiculo.patinagem * 100}
          maximo={100}
          unidade="%"
          limiar={55}
        />
        <Barra rotulo="Motor" valor={temperaturaMotorC} maximo={130} unidade="°C" limiar={95} />
        <Barra rotulo="Combustível" valor={combustivelPct} maximo={100} unidade="%" />
      </div>
    </div>
  );
}
