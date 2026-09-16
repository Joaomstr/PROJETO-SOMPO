import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Bot, Send, Sparkles, Trash2, X } from "lucide-react";
import { useEstado } from "@/app/estado";
import { conversarComIA, type MensagemIA, type ResultadoIA } from "@/dominio/ia.functions";

/**
 * O chat com a IA — um botão na barra do aplicativo e um painel lateral que
 * acompanha o operador por todas as telas.
 *
 * A conversa mora fora do React (e no sessionStorage) porque o Shell é
 * remontado a cada rota: sem isto, trocar de tela apagaria o chat. O servidor
 * remonta o contexto a cada mensagem, só com o que a conta enxerga — o
 * cliente não manda contexto nenhum, e nem poderia decidir o que a IA vê.
 */
export interface MensagemChat extends MensagemIA {
  id: string;
  em: string;
  meta?: {
    real: boolean;
    provedor: string;
    modelo: string;
    motivoFallback?: string;
  };
}

interface EstadoChat {
  aberto: boolean;
  mensagens: MensagemChat[];
  enviando: boolean;
  erro: string | null;
}

const CHAVE = "agro-risco.chat-ia.v1";

const SUGESTOES = [
  "Resumo operacional de agora: o que importa e o que fazer primeiro",
  "Quais máquinas estão em risco alto ou crítico, e por quê?",
  "Alertas abertos que precisam de ação hoje",
  "Há máquina sem contato há mais de uma hora?",
];

let estado: EstadoChat = { aberto: false, mensagens: [], enviando: false, erro: null };
const ouvintes = new Set<() => void>();

function recuperar(): void {
  try {
    const bruto = sessionStorage.getItem(CHAVE);
    if (!bruto) return;
    const j = JSON.parse(bruto) as Partial<EstadoChat>;
    estado = {
      ...estado,
      aberto: !!j.aberto,
      mensagens: Array.isArray(j.mensagens) ? j.mensagens : [],
    };
  } catch {
    /* storage indisponível ou corrompido: começa do zero */
  }
}
let recuperado = false;

function mudar(parcial: Partial<EstadoChat>): void {
  estado = { ...estado, ...parcial };
  try {
    sessionStorage.setItem(
      CHAVE,
      JSON.stringify({ aberto: estado.aberto, mensagens: estado.mensagens.slice(-40) }),
    );
  } catch {
    /* sem storage, sem persistência — o chat continua funcionando na tela */
  }
  for (const f of ouvintes) f();
}

function assinar(f: () => void): () => void {
  if (!recuperado) {
    recuperado = true;
    recuperar();
  }
  ouvintes.add(f);
  return () => {
    ouvintes.delete(f);
  };
}

const VAZIO: EstadoChat = { aberto: false, mensagens: [], enviando: false, erro: null };

export function useChatIA(): EstadoChat {
  return useSyncExternalStore(
    assinar,
    () => estado,
    () => VAZIO,
  );
}

export function abrirChat(): void {
  mudar({ aberto: true });
}
export function fecharChat(): void {
  mudar({ aberto: false });
}
export function alternarChat(): void {
  mudar({ aberto: !estado.aberto });
}
export function limparChat(): void {
  mudar({ mensagens: [], erro: null });
}

let contador = 0;
const novoId = () => `${Date.now().toString(36)}-${(contador++).toString(36)}`;

/** Manda uma pergunta; a resposta entra na conversa quando o servidor voltar. */
export async function enviarMensagem(texto: string): Promise<void> {
  const limpo = texto.trim();
  if (!limpo || estado.enviando) return;
  const pergunta: MensagemChat = {
    id: novoId(),
    papel: "usuario",
    texto: limpo,
    em: new Date().toISOString(),
  };
  mudar({ mensagens: [...estado.mensagens, pergunta], enviando: true, erro: null, aberto: true });
  try {
    const historico: MensagemIA[] = estado.mensagens
      .slice(-12)
      .map((m) => ({ papel: m.papel, texto: m.texto }));
    const r: ResultadoIA = await conversarComIA({ data: { mensagens: historico } });
    const resposta: MensagemChat = {
      id: novoId(),
      papel: "assistente",
      texto: r.real
        ? r.texto
        : `Não consegui responder com a IA real agora: ${r.motivoFallback ?? "motivo desconhecido"}`,
      em: new Date().toISOString(),
      meta: {
        real: r.real,
        provedor: r.provedor,
        modelo: r.modelo,
        ...(r.motivoFallback ? { motivoFallback: r.motivoFallback } : {}),
      },
    };
    mudar({ mensagens: [...estado.mensagens, resposta], enviando: false });
  } catch (e) {
    mudar({
      enviando: false,
      erro: e instanceof Error ? e.message : "Falha ao falar com o servidor.",
    });
  }
}

/** Abre o chat já perguntando — é o que o painel usa para pedir o resumo. */
export function abrirChatCom(texto: string): void {
  mudar({ aberto: true });
  void enviarMensagem(texto);
}

/* ------------------------------------------------------------------ */
/* Botão da barra do aplicativo                                        */
/* ------------------------------------------------------------------ */

export function BotaoChatIA() {
  const { aberto } = useChatIA();
  return (
    <button
      type="button"
      onClick={alternarChat}
      className={`selo selo-ia ${aberto ? "ring-1 ring-ia/50" : ""}`}
      title="Conversar com a IA sobre a sua frota — ela responde só com o que a sua conta enxerga"
      aria-pressed={aberto}
    >
      <Sparkles className="size-3" aria-hidden /> Assistente
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Painel lateral                                                      */
/* ------------------------------------------------------------------ */

export function PainelChatIA() {
  const { aberto, mensagens, enviando, erro } = useChatIA();
  const sessao = useEstado().sessao;
  const podeUsar = !!sessao?.real;
  const [texto, setTexto] = useState("");
  const fim = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (aberto) fim.current?.scrollIntoView({ block: "end" });
  }, [aberto, mensagens.length, enviando]);

  useEffect(() => {
    if (aberto) campo.current?.focus();
  }, [aberto]);

  useEffect(() => {
    if (!aberto) return;
    const aoTecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") fecharChat();
    };
    window.addEventListener("keydown", aoTecla);
    return () => window.removeEventListener("keydown", aoTecla);
  }, [aberto]);

  if (!aberto) return null;

  const enviar = () => {
    if (!podeUsar) return;
    const t = texto;
    setTexto("");
    void enviarMensagem(t);
  };

  return (
    <aside
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[420px] flex-col border-l border-linha bg-painel shadow-xl"
      role="dialog"
      aria-label="Assistente de IA"
    >
      <header className="flex items-start gap-2 border-b border-linha px-4 py-3">
        <Bot className="mt-0.5 size-4 shrink-0 text-ia" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Assistente Agro Risco</p>
          <p className="text-[11px] text-muted-foreground">
            Responde em tempo real com os dados que a sua conta enxerga — unidades, máquinas,
            telemetria e alertas. Nada além disso.
          </p>
        </div>
        <button
          type="button"
          onClick={limparChat}
          className="rounded p-1 text-muted-foreground hover:bg-superficie-alta hover:text-foreground"
          title="Limpar a conversa"
        >
          <Trash2 className="size-4" aria-hidden />
        </button>
        <button
          type="button"
          onClick={fecharChat}
          className="rounded p-1 text-muted-foreground hover:bg-superficie-alta hover:text-foreground"
          title="Fechar (Esc)"
        >
          <X className="size-4" aria-hidden />
        </button>
      </header>

      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {!podeUsar && (
          <p className="rounded-md border border-linha bg-superficie-alta px-3 py-2 text-xs text-muted-foreground">
            Entre com a conta real para conversar com a IA: é o servidor que monta o que ela pode
            ver a partir do seu usuário.
          </p>
        )}
        {podeUsar && mensagens.length === 0 && (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">Pergunte o que quiser, por exemplo:</p>
            {SUGESTOES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => void enviarMensagem(s)}
                className="block w-full rounded-md border border-linha bg-superficie-alta px-3 py-2 text-left text-xs text-foreground hover:bg-accent"
              >
                {s}
              </button>
            ))}
          </div>
        )}
        {mensagens.map((m) => (
          <div
            key={m.id}
            className={`max-w-[92%] rounded-lg px-3 py-2 text-sm leading-relaxed ${
              m.papel === "usuario"
                ? "ml-auto bg-primary text-primary-foreground"
                : "bg-superficie-alta text-foreground"
            }`}
          >
            <p className="whitespace-pre-wrap">{m.texto}</p>
            {m.papel === "assistente" && m.meta && (
              <p
                className={`mt-1 text-[10px] ${m.meta.real ? "text-muted-foreground" : "text-risco-moderado"}`}
              >
                {m.meta.real ? `${m.meta.provedor} · ${m.meta.modelo}` : "IA real indisponível"}
              </p>
            )}
          </div>
        ))}
        {enviando && (
          <div className="max-w-[92%] rounded-lg bg-superficie-alta px-3 py-2 text-xs text-muted-foreground">
            Consultando os dados da sua conta e pensando…
          </div>
        )}
        {erro && (
          <p className="rounded-md border border-risco-critico/40 bg-risco-critico-fraco px-3 py-2 text-xs text-risco-critico">
            {erro}
          </p>
        )}
        <div ref={fim} />
      </div>

      <footer className="border-t border-linha p-3">
        <div className="flex items-end gap-2">
          <textarea
            ref={campo}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                enviar();
              }
            }}
            rows={2}
            disabled={!podeUsar || enviando}
            placeholder={
              podeUsar
                ? "Pergunte sobre a frota, uma máquina, um alerta…"
                : "Sessão real necessária"
            }
            className="min-h-[44px] flex-1 resize-none rounded-md border border-linha bg-superficie px-3 py-2 text-sm text-foreground disabled:opacity-60"
            aria-label="Mensagem para a IA"
          />
          <button
            type="button"
            onClick={enviar}
            disabled={!podeUsar || enviando || !texto.trim()}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-ia/50 bg-ia-fraco px-3 text-xs font-medium text-ia hover:bg-ia/20 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send className="size-3.5" aria-hidden /> Enviar
          </button>
        </div>
        <p className="mt-1.5 text-[10px] text-muted-foreground">
          Enter envia · Shift+Enter quebra linha · a IA não executa ações, só responde.
        </p>
      </footer>
    </aside>
  );
}
