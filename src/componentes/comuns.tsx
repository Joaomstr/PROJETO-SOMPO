import type { ReactNode } from "react";
import { Inbox, TriangleAlert, Loader2 } from "lucide-react";

export function Painel({
  titulo,
  acoes,
  children,
  className = "",
  semCorpo = false,
}: {
  titulo?: ReactNode;
  acoes?: ReactNode;
  children: ReactNode;
  className?: string;
  semCorpo?: boolean;
}) {
  return (
    <section className={`painel ${className}`}>
      {(titulo || acoes) && (
        <header className="painel-cabecalho">
          <h2 className="painel-titulo">{titulo}</h2>
          {acoes}
        </header>
      )}
      {semCorpo ? children : <div className="painel-corpo">{children}</div>}
    </section>
  );
}

export function KPI({
  rotulo,
  valor,
  sufixo,
  detalhe,
  tom = "neutro",
  icone,
}: {
  rotulo: string;
  valor: ReactNode;
  sufixo?: string;
  detalhe?: string;
  tom?: "neutro" | "critico" | "alto" | "moderado" | "baixo" | "ia";
  icone?: ReactNode;
}) {
  const cor =
    tom === "critico"
      ? "text-risco-critico"
      : tom === "alto"
        ? "text-risco-alto"
        : tom === "moderado"
          ? "text-risco-moderado"
          : tom === "baixo"
            ? "text-risco-baixo"
            : tom === "ia"
              ? "text-ia"
              : "text-foreground";
  return (
    <div className="painel px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {rotulo}
        </span>
        {icone}
      </div>
      <div className={`numero mt-1 text-3xl font-semibold leading-none ${cor}`}>
        {valor}
        {sufixo && (
          <span className="ml-1 text-base font-normal text-muted-foreground">{sufixo}</span>
        )}
      </div>
      {detalhe && <p className="mt-1.5 text-xs text-muted-foreground">{detalhe}</p>}
    </div>
  );
}

export function Vazio({
  titulo,
  descricao,
  acao,
}: {
  titulo: string;
  descricao: string;
  acao?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      <Inbox className="size-8 text-muted-foreground" aria-hidden />
      <p className="text-sm font-medium text-foreground">{titulo}</p>
      <p className="max-w-md text-xs text-muted-foreground">{descricao}</p>
      {acao}
    </div>
  );
}

export function ErroBloco({
  titulo,
  descricao,
  acao,
}: {
  titulo: string;
  descricao: string;
  acao?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-risco-critico/40 bg-risco-critico-fraco px-6 py-10 text-center">
      <TriangleAlert className="size-7 text-risco-critico" aria-hidden />
      <p className="text-sm font-semibold text-foreground">{titulo}</p>
      <p className="max-w-md text-xs text-muted-foreground">{descricao}</p>
      {acao}
    </div>
  );
}

export function Carregando({ texto = "Carregando dados operacionais…" }: { texto?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 px-6 py-12 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" aria-hidden />
      {texto}
    </div>
  );
}

export function Esqueleto({ className = "h-4 w-full" }: { className?: string }) {
  return <div className={`esqueleto ${className}`} aria-hidden />;
}

export function EsqueletoPainel({ linhas = 5 }: { linhas?: number }) {
  return (
    <div className="space-y-2 p-4">
      {Array.from({ length: linhas }).map((_, i) => (
        <Esqueleto key={i} className={`h-6 ${i % 3 === 0 ? "w-3/4" : "w-full"}`} />
      ))}
    </div>
  );
}

export function Campo({
  rotulo,
  valor,
  mono = false,
}: {
  rotulo: string;
  valor: ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">{rotulo}</dt>
      <dd className={`truncate text-sm text-foreground ${mono ? "numero" : ""}`}>{valor}</dd>
    </div>
  );
}

export function Botao({
  children,
  onClick,
  variante = "secundario",
  tamanho = "md",
  type = "button",
  disabled,
  titulo,
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  variante?: "primario" | "secundario" | "perigo" | "fantasma" | "ia";
  tamanho?: "sm" | "md";
  type?: "button" | "submit";
  disabled?: boolean;
  titulo?: string;
  className?: string;
}) {
  const base =
    "inline-flex items-center justify-center gap-1.5 rounded-md border font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50";
  const v =
    variante === "primario"
      ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90"
      : variante === "perigo"
        ? "border-destructive/60 bg-destructive/15 text-risco-critico hover:bg-destructive/25"
        : variante === "ia"
          ? "border-ia/50 bg-ia-fraco text-ia hover:bg-ia/20"
          : variante === "fantasma"
            ? "border-transparent bg-transparent text-muted-foreground hover:bg-superficie-alta hover:text-foreground"
            : "border-linha bg-superficie-alta text-foreground hover:bg-accent";
  const t = tamanho === "sm" ? "h-7 px-2 text-xs" : "h-9 px-3 text-sm";
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={titulo}
      className={`${base} ${v} ${t} ${className}`}
    >
      {children}
    </button>
  );
}

export function baixarCSV(nome: string, linhas: Array<Record<string, unknown>>) {
  if (!linhas.length) return;
  const colunas = Object.keys(linhas[0]!);
  const escapar = (v: unknown) =>
    `"${String(v ?? "")
      .replace(/"/g, '""')
      .replace(/\n/g, " ")}"`;
  const csv = [
    colunas.join(";"),
    ...linhas.map((l) => colunas.map((c) => escapar(l[c])).join(";")),
  ].join("\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  URL.revokeObjectURL(url);
}

export function tempoRelativo(iso: string) {
  const d = Date.now() - new Date(iso).getTime();
  const m = Math.round(d / 60000);
  if (m < 1) return "agora";
  if (m < 60) return `há ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `há ${h} h`;
  return `há ${Math.round(h / 24)} d`;
}

export function hora(iso: string) {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export function dataHora(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}
