import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Driver, FaixaRisco } from "@/dominio/tipos";

const COR: Record<FaixaRisco, string> = {
  baixo: "var(--risco-baixo)",
  moderado: "var(--risco-moderado)",
  alto: "var(--risco-alto)",
  critico: "var(--risco-critico)",
};

const eixo = { stroke: "var(--muted-foreground)", fontSize: 11 };
const tooltipEstilo = {
  contentStyle: {
    background: "var(--popover)",
    border: "1px solid var(--linha)",
    borderRadius: 8,
    fontSize: 12,
  },
  labelStyle: { color: "var(--muted-foreground)" },
};

export function GraficoHistoricoScore({
  dados,
  altura = 200,
}: {
  dados: Array<{ em: string; score: number }>;
  altura?: number;
}) {
  const serie = dados.map((d) => ({
    hora: new Date(d.em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
    score: d.score,
  }));
  return (
    <ResponsiveContainer width="100%" height={altura}>
      <AreaChart data={serie} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id="gradScore" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--risco-alto)" stopOpacity={0.5} />
            <stop offset="100%" stopColor="var(--risco-alto)" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="var(--linha)" strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="hora" tick={eixo} tickLine={false} axisLine={false} minTickGap={24} />
        <YAxis domain={[0, 100]} tick={eixo} tickLine={false} axisLine={false} width={38} />
        <Tooltip {...tooltipEstilo} formatter={(v) => [`${v}`, "Score"]} />
        <Area
          type="monotone"
          dataKey="score"
          stroke="var(--risco-alto)"
          strokeWidth={2}
          fill="url(#gradScore)"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function GraficoDrivers({ drivers, altura = 230 }: { drivers: Driver[]; altura?: number }) {
  const serie = drivers
    .filter((d) => d.contribuicao > 0.1)
    .slice(0, 7)
    .map((d) => ({
      nome: d.rotulo.length > 24 ? d.rotulo.slice(0, 23) + "…" : d.rotulo,
      contribuicao: d.contribuicao,
    }));
  if (!serie.length)
    return (
      <p className="p-4 text-xs text-muted-foreground">
        Nenhum driver com contribuição relevante neste ciclo.
      </p>
    );
  return (
    <ResponsiveContainer width="100%" height={altura}>
      <BarChart data={serie} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
        <CartesianGrid stroke="var(--linha)" strokeDasharray="3 3" horizontal={false} />
        <XAxis type="number" tick={eixo} tickLine={false} axisLine={false} />
        <YAxis
          type="category"
          dataKey="nome"
          tick={{ ...eixo, fontSize: 11 }}
          width={150}
          tickLine={false}
          axisLine={false}
        />
        <Tooltip {...tooltipEstilo} formatter={(v) => [`${v} pts`, "Contribuição"]} />
        <Bar dataKey="contribuicao" radius={[0, 4, 4, 0]}>
          {serie.map((s, i) => (
            <Cell
              key={i}
              fill={
                s.contribuicao > 18
                  ? COR.critico
                  : s.contribuicao > 10
                    ? COR.alto
                    : s.contribuicao > 5
                      ? COR.moderado
                      : COR.baixo
              }
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function GraficoComparacao({
  dados,
  chaves,
  altura = 260,
}: {
  dados: Array<Record<string, string | number>>;
  chaves: Array<{ chave: string; cor: string; nome: string }>;
  altura?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={altura}>
      <LineChart data={dados} margin={{ top: 8, right: 12, left: -14, bottom: 0 }}>
        <CartesianGrid stroke="var(--linha)" strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="rotulo" tick={eixo} tickLine={false} axisLine={false} />
        <YAxis tick={eixo} tickLine={false} axisLine={false} width={38} />
        <Tooltip {...tooltipEstilo} />
        {chaves.map((k) => (
          <Line
            key={k.chave}
            type="monotone"
            dataKey={k.chave}
            name={k.nome}
            stroke={k.cor}
            strokeWidth={2}
            dot={false}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

/**
 * Tendência do score de uma máquina. A COR é a faixa de risco atual, a mesma
 * do selo ao lado: uma linha reta em 72 é "alto e estável", não "está bem".
 * A forma da linha é que conta a tendência. Sem faixa, cai na cor da
 * tendência (sobe = vermelho), como antes.
 */
export function MiniLinha({ dados, faixa }: { dados: number[]; faixa?: FaixaRisco }) {
  const serie = dados.map((v, i) => ({ i, v }));
  const sobe = dados.length > 1 && dados[dados.length - 1]! > dados[0]!;
  const cor = faixa ? COR[faixa] : sobe ? "var(--risco-alto)" : "var(--risco-baixo)";
  return (
    <ResponsiveContainer width="100%" height={28}>
      <LineChart data={serie}>
        <Line type="monotone" dataKey="v" stroke={cor} strokeWidth={1.6} dot={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}
