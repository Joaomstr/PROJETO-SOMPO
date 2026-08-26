import { Inbox, TriangleAlert, Loader2 } from "lucide-react";

/**
 * Blocos de interface compartilhados por todas as telas do portal.
 *
 * As anotações abaixo não são enfeite: o Campo 3D continua em TypeScript e
 * consome `Painel`, `Botao` e `Campo` daqui. Sem elas o compilador infere toda
 * prop como obrigatória — porque é isso que uma desestruturação sem valor
 * padrão parece — e recusa a tela inteira por não passar `acoes` num painel que
 * nunca teve ações.
 *
 * @typedef {import("react").ReactNode} ReactNode
 */

/**
 * @param {object} props
 * @param {ReactNode} [props.titulo]
 * @param {ReactNode} [props.acoes]
 * @param {ReactNode} props.children
 * @param {string} [props.className]
 * @param {boolean} [props.semCorpo]
 */
export function Painel({ titulo, acoes, children, className = "", semCorpo = false }) {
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

/**
 * @param {object} props
 * @param {string} props.rotulo
 * @param {ReactNode} props.valor
 * @param {string} [props.sufixo]
 * @param {string} [props.detalhe]
 * @param {"neutro" | "critico" | "alto" | "moderado" | "baixo" | "ia"} [props.tom]
 * @param {ReactNode} [props.icone]
 */
export function KPI({ rotulo, valor, sufixo, detalhe, tom = "neutro", icone }) {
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

/**
 * @param {object} props
 * @param {string} props.titulo
 * @param {string} props.descricao
 * @param {ReactNode} [props.acao]
 */
export function Vazio({ titulo, descricao, acao }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      <Inbox className="size-8 text-muted-foreground" aria-hidden />
      <p className="text-sm font-medium text-foreground">{titulo}</p>
      <p className="max-w-md text-xs text-muted-foreground">{descricao}</p>
      {acao}
    </div>
  );
}

/**
 * @param {object} props
 * @param {string} props.titulo
 * @param {string} props.descricao
 * @param {ReactNode} [props.acao]
 */
export function ErroBloco({ titulo, descricao, acao }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-risco-critico/40 bg-risco-critico-fraco px-6 py-10 text-center">
      <TriangleAlert className="size-7 text-risco-critico" aria-hidden />
      <p className="text-sm font-semibold text-foreground">{titulo}</p>
      <p className="max-w-md text-xs text-muted-foreground">{descricao}</p>
      {acao}
    </div>
  );
}

/**
 * @param {object} [props]
 * @param {string} [props.texto]
 */
export function Carregando({ texto = "Carregando dados operacionais…" }) {
  return (
    <div className="flex items-center justify-center gap-2 px-6 py-12 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" aria-hidden />
      {texto}
    </div>
  );
}

/**
 * @param {object} [props]
 * @param {string} [props.className]
 */
export function Esqueleto({ className = "h-4 w-full" }) {
  return <div className={`esqueleto ${className}`} aria-hidden />;
}

/**
 * @param {object} [props]
 * @param {number} [props.linhas]
 */
export function EsqueletoPainel({ linhas = 5 }) {
  return (
    <div className="space-y-2 p-4">
      {Array.from({ length: linhas }).map((_, i) => (
        <Esqueleto key={i} className={`h-6 ${i % 3 === 0 ? "w-3/4" : "w-full"}`} />
      ))}
    </div>
  );
}

/**
 * @param {object} props
 * @param {string} props.rotulo
 * @param {ReactNode} props.valor
 * @param {boolean} [props.mono]
 */
export function Campo({ rotulo, valor, mono = false }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">{rotulo}</dt>
      <dd className={`truncate text-sm text-foreground ${mono ? "numero" : ""}`}>{valor}</dd>
    </div>
  );
}

/**
 * @param {object} props
 * @param {ReactNode} props.children
 * @param {() => void} [props.onClick]
 * @param {"primario" | "secundario" | "perigo" | "fantasma" | "ia"} [props.variante]
 * @param {"sm" | "md"} [props.tamanho]
 * @param {"button" | "submit"} [props.type]
 * @param {boolean} [props.disabled]
 * @param {string} [props.titulo]
 * @param {string} [props.className]
 */
export function Botao({
  children,
  onClick,
  variante = "secundario",
  tamanho = "md",
  type = "button",
  disabled,
  titulo,
  className = "",
}) {
  /*
   * A borda vem de `.botao-pixel`, que usa border-image em vez de border: é o
   * SVG dos quatro pixels de canto do NES.css. A variante só troca o
   * preenchimento; a borda é sempre a mesma, preta e recortada.
   *
   * "fantasma" é a exceção e fica sem borda nenhuma — é usado onde o botão
   * precisa sumir no meio do texto, e um recorte de 4px ali viraria ruído.
   */
  const base =
    variante === "fantasma" ? "inline-flex items-center justify-center gap-1.5" : "botao-pixel";
  const v =
    variante === "primario"
      ? "bg-primary text-primary-foreground"
      : variante === "perigo"
        ? "bg-destructive text-destructive-foreground"
        : variante === "ia"
          ? "bg-ia text-white"
          : variante === "fantasma"
            ? "text-muted-foreground hover:text-foreground"
            : "bg-superficie text-foreground";
  const t = tamanho === "sm" ? "px-2 py-1 text-[0.55rem]" : "px-3 py-1.5 text-[0.62rem]";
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

/**
 * @param {string} nome
 * @param {Array<Record<string, unknown>>} linhas
 */
export function baixarCSV(nome, linhas) {
  if (!linhas.length) return;
  const colunas = Object.keys(linhas[0]);
  const escapar = (v) =>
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

/** @param {string} iso */
export function tempoRelativo(iso) {
  const d = Date.now() - new Date(iso).getTime();
  const m = Math.round(d / 60000);
  if (m < 1) return "agora";
  if (m < 60) return `há ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `há ${h} h`;
  return `há ${Math.round(h / 24)} d`;
}

/** @param {string} iso */
export function hora(iso) {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

/** @param {string} iso */
export function dataHora(iso) {
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}
