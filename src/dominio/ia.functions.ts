/**
 * O chat com a IA real (OpenAI ou Anthropic, sempre com chave própria).
 *
 * Uma função só: a conversa inteira vai e volta, e o servidor remonta o
 * contexto do usuário a cada mensagem — só com o que a conta enxerga
 * (`escopo.server.ts` + `chat-ia.server.ts`). O cliente nunca manda contexto
 * nenhum: se mandasse, seria ele quem decidiria o que a IA pode ver.
 *
 * Regra inegociável do projeto: a plataforma NUNCA quebra por falta de IA.
 * Sem provedor, sem chave, ou com custo diário estourado, a resposta volta
 * com `real:false` e `motivoFallback`, e o chat mostra o motivo.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { MensagemIA, ResultadoIA } from "./ia-provedor.server";

export type { MensagemIA, ResultadoIA };

/** Quantas falas anteriores viajam com a pergunta: memória curta, custo previsível. */
const HISTORICO_MAX = 12;
const TAMANHO_MAX = 4000;

export const conversarComIA = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { mensagens: MensagemIA[] }) => d)
  .handler(async ({ data, context }): Promise<ResultadoIA> => {
    // Saneamento: só papéis conhecidos, textos não vazios, termina na pergunta.
    const mensagens: MensagemIA[] = (Array.isArray(data.mensagens) ? data.mensagens : [])
      .filter(
        (m) =>
          m &&
          (m.papel === "usuario" || m.papel === "assistente") &&
          typeof m.texto === "string" &&
          m.texto.trim().length > 0,
      )
      .map((m) => ({ papel: m.papel, texto: m.texto.trim().slice(0, TAMANHO_MAX) }))
      .slice(-HISTORICO_MAX);
    while (mensagens.length && mensagens[0]!.papel !== "usuario") mensagens.shift();
    if (!mensagens.length || mensagens[mensagens.length - 1]!.papel !== "usuario") {
      return {
        texto: "",
        provedor: "determinístico",
        modelo: "lógica-determinística",
        real: false,
        motivoFallback: "Escreva uma pergunta para a IA responder.",
      };
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { escopoDoUsuario } = await import("./escopo.server");
    const { montarContextoDoUsuario, SISTEMA_CHAT } = await import("./chat-ia.server");
    const { executarIA } = await import("./ia-provedor.server");

    const escopo = await escopoDoUsuario(supabaseAdmin, context.userId);
    const contexto = await montarContextoDoUsuario(supabaseAdmin, escopo);
    return executarIA({
      admin: supabaseAdmin,
      sistema: `${SISTEMA_CHAT}\n\n${contexto}`,
      mensagens,
      tipo: "chat",
      userId: context.userId,
      maxTokensMinimo: 900,
    });
  });
