import type { ReactNode } from "react";
import { CheckCircle2, XCircle, HelpCircle, Zap, Save } from "lucide-react";
import { Painel, Botao, dataHora } from "./comuns";
import type { ValorConfig } from "@/lib/admin.functions";

const CAMPO_SECRETO = /chave|secret|token|senha|apiKey/i;

/** Um campo do JSON de configuração, com tipo de input inferido do valor atual. */
export function CampoConfig({
  chave,
  valor,
  onChange,
}: {
  chave: string;
  valor: string | number | boolean | null;
  onChange: (v: string | number | boolean) => void;
}) {
  const rotulo = chave.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
  if (typeof valor === "boolean") {
    return (
      <label className="flex items-center justify-between gap-3 py-1.5 text-sm">
        <span className="text-muted-foreground">{rotulo}</span>
        <input
          type="checkbox"
          checked={valor}
          onChange={(e) => onChange(e.target.checked)}
          className="size-4 accent-primary"
        />
      </label>
    );
  }
  if (typeof valor === "number") {
    return (
      <label className="block text-xs text-muted-foreground">
        {rotulo}
        <input
          type="number"
          value={valor}
          onChange={(e) => onChange(e.target.value === "" ? 0 : Number(e.target.value))}
          className="numero mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm text-foreground"
        />
      </label>
    );
  }
  const secreto = CAMPO_SECRETO.test(chave);
  return (
    <label className="block text-xs text-muted-foreground">
      {rotulo}
      <input
        type={secreto ? "password" : "text"}
        value={valor ?? ""}
        placeholder={secreto ? "••••••••" : undefined}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm text-foreground"
        autoComplete="off"
      />
    </label>
  );
}

/** Renderiza um input por chave do objeto `valor` — usado para as integrações de schema simples (APIs abertas, hardware). */
export function FormularioConfigGenerico({
  valor,
  onChange,
}: {
  valor: ValorConfig;
  onChange: (v: ValorConfig) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
      {Object.entries(valor).map(([k, v]) => (
        <CampoConfig
          key={k}
          chave={k}
          valor={v}
          onChange={(novo) => onChange({ ...valor, [k]: novo })}
        />
      ))}
    </div>
  );
}

function SeloTeste({ status }: { status?: string | null | undefined }) {
  if (!status)
    return (
      <span className="selo selo-neutro">
        <HelpCircle className="size-3" aria-hidden /> nunca testado
      </span>
    );
  if (status === "ok")
    return (
      <span className="selo selo-baixo">
        <CheckCircle2 className="size-3" aria-hidden /> ok
      </span>
    );
  return (
    <span className="selo selo-critico">
      <XCircle className="size-3" aria-hidden /> falha
    </span>
  );
}

export function CartaoIntegracao({
  titulo,
  descricao,
  ativo,
  onToggleAtivo,
  ultimoTeste,
  onTestar,
  testando,
  onSalvar,
  salvando,
  children,
}: {
  titulo: string;
  descricao?: string | undefined;
  ativo?: boolean | undefined;
  onToggleAtivo?: ((v: boolean) => void) | undefined;
  ultimoTeste?:
    | {
        em: string | null;
        status: string | null;
        detalhe: string | null;
        latenciaMs: number | null;
      }
    | undefined;
  onTestar: () => void;
  testando: boolean;
  onSalvar: () => void;
  salvando: boolean;
  children: ReactNode;
}) {
  return (
    <Painel
      titulo={titulo}
      acoes={
        <div className="flex items-center gap-2">
          <SeloTeste status={ultimoTeste?.status} />
          {onToggleAtivo && (
            <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <input
                type="checkbox"
                checked={ativo}
                onChange={(e) => onToggleAtivo(e.target.checked)}
                className="size-3.5 accent-primary"
              />
              ativo
            </label>
          )}
        </div>
      }
    >
      {descricao && <p className="mb-3 text-xs text-muted-foreground">{descricao}</p>}
      {children}
      {ultimoTeste?.em && (
        <p className="mt-3 text-[11px] text-muted-foreground">
          Último teste {dataHora(ultimoTeste.em)}
          {ultimoTeste.latenciaMs != null && (
            <span className="numero"> · {ultimoTeste.latenciaMs} ms</span>
          )}
          {ultimoTeste.detalhe && <> · {ultimoTeste.detalhe}</>}
        </p>
      )}
      <div className="mt-3 flex gap-2 border-t border-linha pt-3">
        <Botao tamanho="sm" onClick={onTestar} disabled={testando}>
          <Zap className="size-3.5" aria-hidden /> {testando ? "Testando…" : "Testar agora"}
        </Botao>
        <Botao tamanho="sm" variante="primario" onClick={onSalvar} disabled={salvando}>
          <Save className="size-3.5" aria-hidden /> {salvando ? "Salvando…" : "Salvar"}
        </Botao>
      </div>
    </Painel>
  );
}
