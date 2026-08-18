import type { FaixaRisco, OrigemDado, Severidade } from "@/dominio/tipos";
import {
  AlertTriangle,
  Bot,
  CircleDot,
  FlaskConical,
  ShieldAlert,
  SignalLow,
  TriangleAlert,
} from "lucide-react";

const CLASSE: Record<FaixaRisco, string> = {
  baixo: "selo selo-baixo",
  moderado: "selo selo-moderado",
  alto: "selo selo-alto",
  critico: "selo selo-critico",
};
const ROTULO: Record<FaixaRisco, string> = {
  baixo: "Baixo",
  moderado: "Moderado",
  alto: "Alto",
  critico: "Crítico",
};

export function SeloRisco({ faixa, score }: { faixa: FaixaRisco; score?: number }) {
  const Icone =
    faixa === "critico"
      ? ShieldAlert
      : faixa === "alto"
        ? TriangleAlert
        : faixa === "moderado"
          ? AlertTriangle
          : CircleDot;
  return (
    <span className={CLASSE[faixa]} title={`Faixa de risco: ${ROTULO[faixa]}`}>
      <Icone className="size-3" aria-hidden />
      {ROTULO[faixa]}
      {score !== undefined && <span className="numero opacity-80">{score}</span>}
    </span>
  );
}

export function SeloSeveridade({ s }: { s: Severidade }) {
  const map: Record<Severidade, FaixaRisco> = {
    info: "baixo",
    atencao: "moderado",
    alto: "alto",
    critico: "critico",
  };
  const rot: Record<Severidade, string> = {
    info: "Informativo",
    atencao: "Atenção",
    alto: "Alto",
    critico: "Crítico",
  };
  return <span className={CLASSE[map[s]]}>{rot[s]}</span>;
}

export function SeloSimulado({ compacto = false }: { compacto?: boolean }) {
  return (
    <span
      className="selo selo-simulado"
      title="Dado gerado pelo simulador de telemetria — não provém de hardware físico"
    >
      <FlaskConical className="size-3" aria-hidden />
      {compacto ? "SIM" : "Dado simulado"}
    </span>
  );
}

export function SeloSintetico() {
  return (
    <span
      className="selo selo-simulado"
      title="Modelo treinado exclusivamente com dados sintéticos; não é estimativa atuarial"
    >
      <FlaskConical className="size-3" aria-hidden />
      Modelo sintético
    </span>
  );
}

export function SeloDegradado({ motivo }: { motivo?: string }) {
  return (
    <span
      className="selo selo-degradado"
      title={motivo ?? "Avaliação apoiada em dado incompleto ou cache expirado"}
    >
      <SignalLow className="size-3" aria-hidden />
      Dado degradado
    </span>
  );
}

export function SeloIA({ texto = "IA" }: { texto?: string }) {
  return (
    <span className="selo selo-ia">
      <Bot className="size-3" aria-hidden />
      {texto}
    </span>
  );
}

export function SeloOrigem({ origem }: { origem: OrigemDado }) {
  const rot: Record<OrigemDado, string> = {
    real: "Real",
    simulado: "Simulado",
    mock: "Mock",
    degradado: "Degradado",
  };
  const cls =
    origem === "real"
      ? "selo selo-baixo"
      : origem === "degradado"
        ? "selo selo-degradado"
        : "selo selo-simulado";
  return <span className={cls}>{rot[origem]}</span>;
}

export function SeloOnline({ online }: { online: boolean }) {
  return (
    <span className={online ? "selo selo-baixo" : "selo selo-neutro"}>
      <CircleDot className="size-3" aria-hidden />
      {online ? "Online" : "Sem contato"}
    </span>
  );
}
