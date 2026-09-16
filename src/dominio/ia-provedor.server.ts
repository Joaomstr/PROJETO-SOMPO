/**
 * IA generativa real (OpenAI ou Anthropic, sempre com chave própria) — o lado
 * do servidor, compartilhado pelo chat e por qualquer outra chamada de modelo.
 *
 * Regra inegociável do projeto: a plataforma NUNCA quebra por falta de IA.
 * Sem provedor configurado, sem chave, ou com custo diário estourado,
 * `executarIA` devolve `real:false` com `motivoFallback` e a tela decide o que
 * mostrar — nunca lança erro para o usuário final nem interrompe o ciclo
 * operacional.
 *
 * Só roda no servidor: lê a chave do banco (ou do ambiente) e nunca é
 * importado pelo navegador.
 */
import type { supabaseAdmin as Admin } from "@/integrations/supabase/client.server";

type Cliente = typeof Admin;

export interface ConfigIA {
  provedor?: string;
  modelo?: string;
  chaveApi?: string;
  temperatura?: number;
  maxTokens?: number;
  limiteDiaBRL?: number;
  custoEstimadoPorChamadaBRL?: number;
}

/** Uma fala da conversa, no vocabulário da plataforma. */
export interface MensagemIA {
  papel: "usuario" | "assistente";
  texto: string;
}

export interface ResultadoIA {
  texto: string;
  provedor: "openai" | "anthropic" | "determinístico";
  modelo: string;
  real: boolean;
  motivoFallback?: string;
}

export async function custoHojeBRL(admin: Cliente): Promise<number> {
  const inicio = new Date();
  inicio.setHours(0, 0, 0, 0);
  const { data } = await admin
    .from("auditoria")
    .select("saidas")
    .eq("entidade", "ia_chamada")
    .gte("em", inicio.toISOString());
  return ((data ?? []) as Array<{ saidas: { custoEstimadoBRL?: number } | null }>).reduce(
    (a, r) => a + Number(r.saidas?.custoEstimadoBRL ?? 0),
    0,
  );
}

export async function registrarChamada(
  admin: Cliente,
  ator: string,
  custoEstimadoBRL: number,
  tipo: string,
): Promise<void> {
  await admin.from("auditoria").insert({
    ator,
    perfil: "ia",
    tipo: "acao_ia",
    entidade: "ia_chamada",
    entidade_id: tipo,
    resumo: `Chamada real de IA (${tipo})`,
    saidas: { custoEstimadoBRL },
    chave: `ia-chamada-${tipo}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  });
}

/** Chama o provedor com o histórico inteiro — a conversa é o que dá "tempo real" ao chat. */
export async function chamarProvedor(
  cfg: ConfigIA,
  sistema: string,
  mensagens: MensagemIA[],
): Promise<string> {
  const provedor = cfg.provedor ?? "determinístico";
  const maxTokens = cfg.maxTokens ?? 700;
  const temperatura = cfg.temperatura ?? 0.2;

  if (provedor === "openai") {
    if (!cfg.chaveApi) throw new Error("Chave de API da OpenAI não cadastrada em /configuracoes.");
    const r = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.chaveApi}` },
      body: JSON.stringify({
        model: cfg.modelo || "gpt-4.1",
        temperature: temperatura,
        max_tokens: maxTokens,
        messages: [
          { role: "system", content: sistema },
          ...mensagens.map((m) => ({
            role: m.papel === "usuario" ? "user" : "assistant",
            content: m.texto,
          })),
        ],
      }),
    });
    if (!r.ok) throw new Error(`OpenAI respondeu ${r.status}: ${(await r.text()).slice(0, 240)}`);
    const j = (await r.json()) as { choices?: Array<{ message?: { content?: string } }> };
    return (j.choices?.[0]?.message?.content ?? "").trim();
  }

  if (provedor === "anthropic") {
    if (!cfg.chaveApi)
      throw new Error("Chave de API da Anthropic não cadastrada em /configuracoes.");
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": cfg.chaveApi,
        "anthropic-version": "2023-06-01",
      },
      // Sem `temperature`: os modelos Claude 5 recusam o parâmetro (HTTP 400,
      // "temperature is deprecated for this model"). A temperatura de
      // /configuracoes vale só para a OpenAI.
      body: JSON.stringify({
        model: cfg.modelo || "claude-sonnet-5",
        max_tokens: maxTokens,
        system: sistema,
        messages: mensagens.map((m) => ({
          role: m.papel === "usuario" ? "user" : "assistant",
          content: m.texto,
        })),
      }),
    });
    if (!r.ok)
      throw new Error(`Anthropic respondeu ${r.status}: ${(await r.text()).slice(0, 240)}`);
    const j = (await r.json()) as { content?: Array<{ type: string; text?: string }> };
    return (j.content ?? [])
      .map((b) => b.text ?? "")
      .join("")
      .trim();
  }

  // Sem gateway gerenciado: o projeto só fala com provedor de chave própria.
  throw new Error(
    `Provedor de IA "${provedor}" não é atendido. Configure OpenAI ou Anthropic, ` +
      `com chave própria, em /configuracoes → Provedores de IA.`,
  );
}

/**
 * Uma chamada completa: configuração do banco, chave (banco ou ambiente),
 * limite diário, provedor, auditoria. Nunca lança — devolve o fallback com o
 * motivo, para a tela dizer por que a IA real não respondeu.
 */
export async function executarIA(opcoes: {
  admin: Cliente;
  sistema: string;
  mensagens: MensagemIA[];
  tipo: string;
  userId: string;
  /** Piso de `max_tokens` para este uso (o chat precisa de folga para listas). */
  maxTokensMinimo?: number;
}): Promise<ResultadoIA> {
  const { admin } = opcoes;
  const fallback = (motivoFallback: string): ResultadoIA => ({
    texto: "",
    provedor: "determinístico",
    modelo: "lógica-determinística",
    real: false,
    motivoFallback,
  });

  const { data: linha } = await admin
    .from("configuracao_integracoes")
    .select("valor, ativo")
    .eq("chave", "ia")
    .maybeSingle();
  const cfg = { ...((linha?.valor ?? {}) as ConfigIA) };
  if (linha?.ativo === false) return fallback("Provedor de IA desativado em /configuracoes.");

  const { resolverCredencialIA, semChaveTexto } = await import("./ia-credencial.server");
  const cred = resolverCredencialIA(cfg);
  if (cred.provedor === "determinístico" || !cred.chaveApi) return fallback(semChaveTexto(cred));
  const provedor = cred.provedor;
  cfg.provedor = provedor;
  cfg.chaveApi = cred.chaveApi;
  if (opcoes.maxTokensMinimo) cfg.maxTokens = Math.max(cfg.maxTokens ?? 0, opcoes.maxTokensMinimo);

  const limite = cfg.limiteDiaBRL ?? 20;
  const custoChamada = cfg.custoEstimadoPorChamadaBRL ?? 0.05;
  const gastoHoje = await custoHojeBRL(admin);
  if (gastoHoje + custoChamada > limite) {
    return fallback(
      `Limite diário de custo de IA atingido (estimado R$ ${gastoHoje.toFixed(2)} de R$ ${limite.toFixed(2)}). ` +
        `Ajuste o limite em /configuracoes ou aguarde a virada do dia.`,
    );
  }

  try {
    const texto = await chamarProvedor(cfg, opcoes.sistema, opcoes.mensagens);
    if (!texto) return fallback("O provedor de IA respondeu vazio neste ciclo.");
    await registrarChamada(admin, opcoes.userId, custoChamada, opcoes.tipo);
    return {
      texto,
      provedor,
      modelo: cfg.modelo || (provedor === "anthropic" ? "claude-sonnet-5" : "gpt-4.1"),
      real: true,
    };
  } catch (e) {
    return fallback(
      e instanceof Error ? e.message : "Falha desconhecida ao chamar o provedor de IA.",
    );
  }
}
