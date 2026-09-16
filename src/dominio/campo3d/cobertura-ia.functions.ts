/**
 * Refino da cobertura 3D por IA — Claude olha a MESMA imagem de satélite e
 * devolve o que a heurística de cor não alcança: a casa meio encoberta, o
 * galpão de telha escura, o açude barrento, a mancha de mata que ficou de fora.
 *
 * A chave é a da Anthropic cadastrada em /configuracoes → Provedores de IA —
 * mesma regra do resto do projeto: chave própria, só no servidor, nunca no
 * bundle. Sem chave (ou com provedor OpenAI selecionado), a função degrada com
 * instrução clara em vez de fingir que refinou.
 *
 * O contrato de coordenadas é o da imagem: frações [0..1] com origem no canto
 * NOROESTE (x cresce para leste, y cresce para o SUL — linha 0 = norte).
 * `cobertura.ts` converte para os metros locais do campo.
 */
import { createServerFn } from "@tanstack/react-start";
import Anthropic from "@anthropic-ai/sdk";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export interface DeteccaoIA {
  classe: "construcao" | "arvores" | "agua";
  /** Centro, em fração [0..1] da imagem (origem no canto noroeste). */
  cx: number;
  cy: number;
  /** Extensão, em fração [0..1] da imagem. */
  larguraFrac: number;
  alturaFrac: number;
  /** O que a IA acha que é ("casa", "galpão", "açude"…) — vai para a tela. */
  rotulo: string;
}

export interface RespostaRefinoIA {
  deteccoes: DeteccaoIA[];
  modelo: string;
  degradado: boolean;
  detalhe?: string;
}

const SISTEMA =
  "Você analisa UMA imagem de satélite de uma propriedade rural brasileira para um gêmeo " +
  "digital 3D. Sua tarefa é ser EXAUSTIVO no que é visível — o classificador de cor que roda " +
  "antes de você já pega o óbvio; você existe para o resto. " +
  "CONSTRUÇÕES: TODAS, uma a uma — casa pequena, galpão (mesmo de telhado escuro ou " +
  "enferrujado), silo, estufa, curral, edificação parcialmente coberta por árvore. " +
  "ÁGUA: todo açude, represa, tanque de piscicultura e trecho de rio — INCLUSIVE os " +
  "esverdeados, barrentos ou com aguapé, que enganam classificador de cor. Lagoa verde é água, " +
  "não mata. " +
  "MATA: manchas de mata fechada que pareçam subrepresentadas (mata seca, sombra densa, " +
  "eucaliptal). " +
  "NÃO invente o que não está visível; na dúvida sobre a CLASSE, escolha a mais provável e " +
  "diga no rótulo (ex.: 'açude esverdeado', 'galpão de telha escura'). Responda SOMENTE com " +
  "JSON válido, sem cerca de código, no formato: " +
  '{"deteccoes":[{"classe":"construcao|arvores|agua","cx":0.0,"cy":0.0,"larguraFrac":0.0,' +
  '"alturaFrac":0.0,"rotulo":"texto curto"}]} — cx/cy são o CENTRO do objeto em frações [0..1] ' +
  "da imagem com origem no canto superior esquerdo; larguraFrac/alturaFrac a extensão. " +
  "Liste cada construção e cada corpo d'água individualmente; agrupe mata por mancha contígua.";

export const refinarCoberturaIA = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      /** JPEG da imagem de satélite, como data-URL (o mesmo drapejado no 3D). */
      imagemDataUrl: string;
      ladoM: number;
    }) => d,
  )
  .handler(async ({ data, context }): Promise<RespostaRefinoIA> => {
    const degradar = (detalhe: string): RespostaRefinoIA => ({
      deteccoes: [],
      modelo: "",
      degradado: true,
      detalhe,
    });

    const casadoDaUrl = /^data:image\/(jpeg|png);base64,(.+)$/.exec(data.imagemDataUrl);
    if (!casadoDaUrl) return degradar("A imagem não veio como data-URL JPEG/PNG válida.");
    if (data.imagemDataUrl.length > 8_000_000) {
      return degradar("Imagem grande demais para o refino (limite ~6 MB).");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: linha } = await supabaseAdmin
      .from("configuracao_integracoes")
      .select("valor, ativo")
      .eq("chave", "ia")
      .maybeSingle();
    const cfg = (linha?.valor ?? {}) as { provedor?: string; chaveApi?: string };
    if (linha?.ativo === false) return degradar("Provedor de IA desativado em /configuracoes.");
    // A chave de /configuracoes manda; sem ela vale ANTHROPIC_API_KEY do ambiente.
    const { resolverCredencialIA } = await import("@/dominio/ia-credencial.server");
    const cred = resolverCredencialIA(cfg);
    if (cred.provedor !== "anthropic" || !cred.chaveApi) {
      return degradar(
        "O refino por visão usa a API da Anthropic: selecione o provedor Anthropic e cadastre " +
          "a chave em /configuracoes → Provedores de IA, ou defina ANTHROPIC_API_KEY no ambiente.",
      );
    }

    const modelo = "claude-opus-5";
    try {
      const anthropic = new Anthropic({ apiKey: cred.chaveApi });
      const resposta = await anthropic.messages.create({
        model: modelo,
        max_tokens: 16000,
        thinking: { type: "adaptive" },
        system: SISTEMA,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image",
                source: {
                  type: "base64",
                  media_type: `image/${casadoDaUrl[1]}` as "image/jpeg" | "image/png",
                  data: casadoDaUrl[2]!,
                },
              },
              {
                type: "text",
                text:
                  `A imagem cobre um quadrado de ${Math.round(data.ladoM)} m de lado. ` +
                  "Liste as detecções no JSON combinado.",
              },
            ],
          },
        ],
      });

      if (resposta.stop_reason === "refusal") {
        return degradar("O modelo recusou a análise desta imagem.");
      }
      const texto = resposta.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text)
        .join("")
        .trim()
        // Tolerância a cerca de código apesar da instrução — custa nada.
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/, "");
      const bruto = JSON.parse(texto) as { deteccoes?: unknown[] };
      const deteccoes: DeteccaoIA[] = [];
      for (const d of bruto.deteccoes ?? []) {
        const o = d as Record<string, unknown>;
        const classe = o["classe"];
        if (classe !== "construcao" && classe !== "arvores" && classe !== "agua") continue;
        const cx = Number(o["cx"]);
        const cy = Number(o["cy"]);
        const larguraFrac = Number(o["larguraFrac"]);
        const alturaFrac = Number(o["alturaFrac"]);
        if (![cx, cy, larguraFrac, alturaFrac].every((v) => Number.isFinite(v))) continue;
        if (cx < 0 || cx > 1 || cy < 0 || cy > 1) continue;
        deteccoes.push({
          classe,
          cx,
          cy,
          larguraFrac: Math.max(0.001, Math.min(1, larguraFrac)),
          alturaFrac: Math.max(0.001, Math.min(1, alturaFrac)),
          rotulo: String(o["rotulo"] ?? classe).slice(0, 60),
        });
        if (deteccoes.length >= 250) break;
      }

      try {
        await supabaseAdmin.from("auditoria").insert({
          ator: context.userId,
          perfil: "ia",
          tipo: "config",
          entidade: "cobertura_3d",
          entidade_id: "",
          resumo:
            `Refino de cobertura por visão (${modelo}): ${deteccoes.length} detecção(ões) ` +
            `num recorte de ${Math.round(data.ladoM)} m`,
          chave: `cob-ia-${Date.now()}`,
        });
      } catch {
        /* auditoria indisponível não invalida o refino */
      }

      return { deteccoes, modelo, degradado: false };
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError) {
        return degradar("A chave da Anthropic foi recusada — confira em /configuracoes.");
      }
      if (e instanceof Anthropic.RateLimitError) {
        return degradar("Limite de requisições da Anthropic — tente de novo em instantes.");
      }
      if (e instanceof SyntaxError) {
        return degradar("O modelo não devolveu JSON legível — tente de novo.");
      }
      return degradar(e instanceof Error ? e.message : "Falha desconhecida no refino por IA.");
    }
  });
