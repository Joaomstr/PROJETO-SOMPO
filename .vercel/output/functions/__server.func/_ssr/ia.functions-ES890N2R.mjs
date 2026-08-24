import { c as createServerFn } from "./createServerFn-CIHAFgYl.mjs";
import { t as requireSupabaseAuth } from "./auth-middleware-R-ECZzQl.mjs";
import { t as createServerRpc } from "./createServerRpc-B90ckaqP.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/ia.functions-ES890N2R.js
/**
* IA generativa real (OpenAI ou Anthropic, sempre com chave propria).
*
* Regra inegociável do projeto: a plataforma NUNCA quebra por falta de IA.
* Sem provedor configurado, sem chave, ou com custo diário estourado, as
* funções abaixo devolvem `real:false` com `motivoFallback` e a tela volta
* para a lógica determinística de src/dominio/ia.ts — nunca lança erro para
* o usuário final nem interrompe o ciclo operacional.
*/
var SISTEMA_PADRAO = "Você é o copiloto de risco operacional da plataforma Agro Risco (proteção de equipamentos agrícolas segurados: tratores, colheitadeiras, pulverizadores). Responda sempre em português do Brasil, de forma direta, factual e operacional — nunca genérica. Baseie-se estritamente nos dados fornecidos no contexto; nunca invente número, coordenada ou nome de equipamento que não esteja lá. Quando o contexto indicar dados sintéticos ou simulados, deixe isso explícito na resposta. Não é laudo técnico nem estimativa atuarial.";
async function custoHojeBRL(supabaseAdmin) {
	const inicio = /* @__PURE__ */ new Date();
	inicio.setHours(0, 0, 0, 0);
	const { data } = await supabaseAdmin.from("auditoria").select("saidas").eq("entidade", "ia_chamada").gte("em", inicio.toISOString());
	return (data ?? []).reduce((a, r) => a + Number(r.saidas?.custoEstimadoBRL ?? 0), 0);
}
async function registrarChamada(supabaseAdmin, ator, custoEstimadoBRL, tipo) {
	await supabaseAdmin.from("auditoria").insert({
		ator,
		perfil: "ia",
		tipo: "acao_ia",
		entidade: "ia_chamada",
		entidade_id: tipo,
		resumo: `Chamada real de IA (${tipo})`,
		saidas: { custoEstimadoBRL },
		chave: `ia-chamada-${tipo}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
	});
}
async function chamarProvedor(cfg, sistema, usuario) {
	const provedor = cfg.provedor ?? "determinístico";
	const maxTokens = cfg.maxTokens ?? 700;
	const temperatura = cfg.temperatura ?? .2;
	if (provedor === "openai") {
		if (!cfg.chaveApi) throw new Error("Chave de API da OpenAI não cadastrada em /configuracoes.");
		const r = await fetch("https://api.openai.com/v1/chat/completions", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Authorization: `Bearer ${cfg.chaveApi}`
			},
			body: JSON.stringify({
				model: cfg.modelo || "gpt-4.1",
				temperature: temperatura,
				max_tokens: maxTokens,
				messages: [{
					role: "system",
					content: sistema
				}, {
					role: "user",
					content: usuario
				}]
			})
		});
		if (!r.ok) throw new Error(`OpenAI respondeu ${r.status}: ${(await r.text()).slice(0, 240)}`);
		return ((await r.json()).choices?.[0]?.message?.content ?? "").trim();
	}
	if (provedor === "anthropic") {
		if (!cfg.chaveApi) throw new Error("Chave de API da Anthropic não cadastrada em /configuracoes.");
		const r = await fetch("https://api.anthropic.com/v1/messages", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				"x-api-key": cfg.chaveApi,
				"anthropic-version": "2023-06-01"
			},
			body: JSON.stringify({
				model: cfg.modelo || "claude-sonnet-5",
				max_tokens: maxTokens,
				temperature: temperatura,
				system: sistema,
				messages: [{
					role: "user",
					content: usuario
				}]
			})
		});
		if (!r.ok) throw new Error(`Anthropic respondeu ${r.status}: ${(await r.text()).slice(0, 240)}`);
		return ((await r.json()).content ?? []).map((b) => b.text ?? "").join("").trim();
	}
	throw new Error(`Provedor de IA "${provedor}" não é atendido. Configure OpenAI ou Anthropic, com chave própria, em /configuracoes → Provedores de IA.`);
}
async function executar(sistema, usuario, tipo, userId) {
	const fallback = (motivoFallback) => ({
		texto: "",
		provedor: "determinístico",
		modelo: "lógica-determinística",
		real: false,
		motivoFallback
	});
	const { supabaseAdmin } = await import("./client.server-C9Htigz1.mjs");
	const { data: linha } = await supabaseAdmin.from("configuracao_integracoes").select("valor, ativo").eq("chave", "ia").maybeSingle();
	const cfg = linha?.valor ?? {};
	if (linha?.ativo === false) return fallback("Provedor de IA desativado em /configuracoes.");
	const provedor = cfg.provedor ?? "determinístico";
	if (provedor !== "openai" && provedor !== "anthropic") return fallback("Nenhum provedor de IA generativa configurado. Escolha OpenAI ou Anthropic, com chave própria, em /configuracoes → Provedores de IA.");
	if (!cfg.chaveApi) return fallback(`Nenhuma chave de API cadastrada para ${provedor}. Configure em /configuracoes → Provedores de IA.`);
	const limite = cfg.limiteDiaBRL ?? 20;
	const custoChamada = cfg.custoEstimadoPorChamadaBRL ?? .05;
	const gastoHoje = await custoHojeBRL(supabaseAdmin);
	if (gastoHoje + custoChamada > limite) return fallback(`Limite diário de custo de IA atingido (estimado R$ ${gastoHoje.toFixed(2)} de R$ ${limite.toFixed(2)}). Ajuste o limite em /configuracoes ou aguarde a virada do dia.`);
	try {
		const texto = await chamarProvedor(cfg, sistema, usuario);
		if (!texto) return fallback("O provedor de IA respondeu vazio neste ciclo.");
		await registrarChamada(supabaseAdmin, userId, custoChamada, tipo);
		return {
			texto,
			provedor,
			modelo: cfg.modelo || "padrão do provedor",
			real: true
		};
	} catch (e) {
		return fallback(e instanceof Error ? e.message : "Falha desconhecida ao chamar o provedor de IA.");
	}
}
/** Regera, com um LLM real, o resumo operacional a partir do contexto já computado deterministicamente. */
var gerarResumoIA_createServerFn_handler = createServerRpc({
	id: "7f425a5acd568f5c8c1c885b7455a5ffb8b729c62771815d3e880d61c5d8542d",
	name: "gerarResumoIA",
	filename: "src/dominio/ia.functions.ts"
}, (opts) => gerarResumoIA.__executeServer(opts));
var gerarResumoIA = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(gerarResumoIA_createServerFn_handler, async ({ data, context }) => {
	return executar(SISTEMA_PADRAO, "Gere um resumo operacional executivo (até 110 palavras) da frota agrícola a partir destes dados já calculados pelo motor de risco determinístico. Não recalcule nada — apenas explique e priorize em linguagem natural:\n\n" + data.contextoOperacional, "resumo", context.userId);
});
var perguntarIA_createServerFn_handler = createServerRpc({
	id: "278b21c271bb64b86f37ea78ff5e08f14279dab7b1169cd4bff635de5e843dbf",
	name: "perguntarIA",
	filename: "src/dominio/ia.functions.ts"
}, (opts) => perguntarIA.__executeServer(opts));
var perguntarIA = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(perguntarIA_createServerFn_handler, async ({ data, context }) => {
	return executar(SISTEMA_PADRAO, `Contexto operacional atual da frota (gerado pelo motor de risco):\n${data.contextoOperacional}\n\nPergunta do usuário: ${data.pergunta}\n\nResponda apenas com base no contexto acima. Se a pergunta não puder ser respondida com esses dados, diga isso explicitamente.`, "pergunta", context.userId);
});
//#endregion
export { gerarResumoIA_createServerFn_handler, perguntarIA_createServerFn_handler };
