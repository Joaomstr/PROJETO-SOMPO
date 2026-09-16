/**
 * IA generativa real (OpenAI ou Anthropic, sempre com chave propria).
 *
 * Regra inegociável do projeto: a plataforma NUNCA quebra por falta de IA.
 * Sem provedor configurado, sem chave, ou com custo diário estourado, as
 * funções abaixo devolvem `real:false` com `motivoFallback` e a tela volta
 * para a lógica determinística de src/dominio/ia.ts — nunca lança erro para
 * o usuário final nem interrompe o ciclo operacional.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export interface ResultadoIA {
  texto: string;
  provedor: "openai" | "anthropic" | "determinístico";
  modelo: string;
  real: boolean;
  motivoFallback?: string;
}

interface ConfigIA {
  provedor?: string;
  modelo?: string;
  chaveApi?: string;
  temperatura?: number;
  maxTokens?: number;
  limiteDiaBRL?: number;
  custoEstimadoPorChamadaBRL?: number;
}

const SISTEMA_PADRAO =
  "Você é o copiloto de risco operacional da plataforma Agro Risco (proteção de equipamentos agrícolas segurados: " +
  "tratores, colheitadeiras, pulverizadores). Responda sempre em português do Brasil, de forma direta, factual e " +
  "operacional — nunca genérica. Baseie-se estritamente nos dados fornecidos no contexto; nunca invente número, " +
  "coordenada ou nome de equipamento que não esteja lá. Quando o contexto indicar dados sintéticos ou simulados, " +
  "deixe isso explícito na resposta. Não é laudo técnico nem estimativa atuarial.";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SupabaseAdminLike = any;

async function custoHojeBRL(supabaseAdmin: SupabaseAdminLike): Promise<number> {
  const inicio = new Date();
  inicio.setHours(0, 0, 0, 0);
  const { data } = await supabaseAdmin
    .from("auditoria")
    .select("saidas")
    .eq("entidade", "ia_chamada")
    .gte("em", inicio.toISOString());
  return ((data ?? []) as Array<{ saidas: { custoEstimadoBRL?: number } | null }>).reduce(
    (a, r) => a + Number(r.saidas?.custoEstimadoBRL ?? 0),
    0,
  );
}

async function registrarChamada(
  supabaseAdmin: SupabaseAdminLike,
  ator: string,
  custoEstimadoBRL: number,
  tipo: string,
) {
  await supabaseAdmin.from("auditoria").insert({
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

async function chamarProvedor(cfg: ConfigIA, sistema: string, usuario: string): Promise<string> {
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
          { role: "user", content: usuario },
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
        messages: [{ role: "user", content: usuario }],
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

  // Sem gateway gerenciado: o projeto so fala com provedor de chave propria.
  // Quem chega aqui cai no determinístico via `executar`, que trata o erro.
  throw new Error(
    `Provedor de IA "${provedor}" não é atendido. Configure OpenAI ou Anthropic, ` +
      `com chave própria, em /configuracoes → Provedores de IA.`,
  );
}

async function executar(
  sistema: string,
  usuario: string,
  tipo: string,
  userId: string,
): Promise<ResultadoIA> {
  const fallback = (motivoFallback: string): ResultadoIA => ({
    texto: "",
    provedor: "determinístico",
    modelo: "lógica-determinística",
    real: false,
    motivoFallback,
  });

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: linha } = await supabaseAdmin
    .from("configuracao_integracoes")
    .select("valor, ativo")
    .eq("chave", "ia")
    .maybeSingle();
  const cfg = (linha?.valor ?? {}) as ConfigIA;
  if (linha?.ativo === false) return fallback("Provedor de IA desativado em /configuracoes.");

  // A chave de /configuracoes manda; sem ela vale ANTHROPIC_API_KEY ou
  // OPENAI_API_KEY do ambiente (ia-credencial.server.ts).
  const { resolverCredencialIA, semChaveTexto } = await import("@/dominio/ia-credencial.server");
  const cred = resolverCredencialIA(cfg);
  if (cred.provedor === "determinístico" || !cred.chaveApi) return fallback(semChaveTexto(cred));
  const provedor = cred.provedor;
  cfg.provedor = provedor;
  cfg.chaveApi = cred.chaveApi;

  const limite = cfg.limiteDiaBRL ?? 20;
  const custoChamada = cfg.custoEstimadoPorChamadaBRL ?? 0.05;
  const gastoHoje = await custoHojeBRL(supabaseAdmin);
  if (gastoHoje + custoChamada > limite) {
    return fallback(
      `Limite diário de custo de IA atingido (estimado R$ ${gastoHoje.toFixed(2)} de R$ ${limite.toFixed(2)}). ` +
        `Ajuste o limite em /configuracoes ou aguarde a virada do dia.`,
    );
  }

  try {
    const texto = await chamarProvedor(cfg, sistema, usuario);
    if (!texto) return fallback("O provedor de IA respondeu vazio neste ciclo.");
    await registrarChamada(supabaseAdmin, userId, custoChamada, tipo);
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

/** Regera, com um LLM real, o resumo operacional a partir do contexto já computado deterministicamente. */
export const gerarResumoIA = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { contextoOperacional: string }) => d)
  .handler(async ({ data, context }): Promise<ResultadoIA> => {
    const usuario =
      `Gere um resumo operacional executivo (até 110 palavras) da frota agrícola a partir destes dados já calculados ` +
      `pelo motor de risco determinístico. Não recalcule nada — apenas explique e priorize em linguagem natural:\n\n` +
      data.contextoOperacional;
    return executar(SISTEMA_PADRAO, usuario, "resumo", context.userId);
  });

/** Pergunta livre da tela /ia, respondida com o estado operacional atual como contexto. */
export const perguntarIA = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { pergunta: string; contextoOperacional: string }) => d)
  .handler(async ({ data, context }): Promise<ResultadoIA> => {
    const usuario =
      `Contexto operacional atual da frota (gerado pelo motor de risco):\n${data.contextoOperacional}\n\n` +
      `Pergunta do usuário: ${data.pergunta}\n\n` +
      `Responda apenas com base no contexto acima. Se a pergunta não puder ser respondida com esses dados, diga isso explicitamente.`;
    return executar(SISTEMA_PADRAO, usuario, "pergunta", context.userId);
  });
