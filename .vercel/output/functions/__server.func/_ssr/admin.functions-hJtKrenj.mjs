import { c as createServerFn } from "./createServerFn-CIHAFgYl.mjs";
import { t as requireSupabaseAuth } from "./auth-middleware-R-ECZzQl.mjs";
import { t as createServerRpc } from "./createServerRpc-B90ckaqP.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/admin.functions-hJtKrenj.js
/**
* Funções de servidor do painel de superadministração.
*
* Regras:
*  - toda escrita exige papel superadmin/admin verificado no servidor;
*  - segredos (chaves de IA) nunca voltam ao navegador em texto puro;
*  - todo teste de integração é real (faz a chamada) e registra latência e detalhe.
*/
var MASCARA = "••••••••";
/** Valores de configuração são sempre escalares serializáveis. */
function mascarar(valor) {
	const saida = {};
	for (const [k, v] of Object.entries(valor)) saida[k] = /chave|secret|token|senha|apiKey/i.test(k) && typeof v === "string" && v.length > 0 ? MASCARA : v;
	return saida;
}
/** Lança se o usuário autenticado não for admin/superadmin — reusado por outros módulos *.functions.ts. */
async function exigirAdmin(context) {
	const { data } = await context.supabase.rpc("is_admin", { _user_id: context.userId });
	if (data !== true) throw new Error("Acesso restrito a administradores.");
}
var listarConfiguracoes_createServerFn_handler = createServerRpc({
	id: "5347be1ed0a8fae358e11d0e3451e0b8b8111c1fa60c0304b0b50cb44cc4efe0",
	name: "listarConfiguracoes",
	filename: "src/lib/admin.functions.ts"
}, (opts) => listarConfiguracoes.__executeServer(opts));
var listarConfiguracoes = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(listarConfiguracoes_createServerFn_handler, async ({ context }) => {
	const { data, error } = await context.supabase.from("configuracao_integracoes").select("*").order("categoria").order("rotulo");
	if (error) throw new Error(error.message);
	return (data ?? []).map((c) => ({
		...c,
		valor: mascarar(c.valor ?? {})
	}));
});
var salvarConfiguracao_createServerFn_handler = createServerRpc({
	id: "1f64c5f6e0efac44d9069ad59774ae126c51ca702a354e8e58421a4982e7b83f",
	name: "salvarConfiguracao",
	filename: "src/lib/admin.functions.ts"
}, (opts) => salvarConfiguracao.__executeServer(opts));
var salvarConfiguracao = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(salvarConfiguracao_createServerFn_handler, async ({ data, context }) => {
	await exigirAdmin(context);
	const { supabaseAdmin } = await import("./client.server-C9Htigz1.mjs");
	const { data: atual } = await supabaseAdmin.from("configuracao_integracoes").select("valor").eq("chave", data.chave).maybeSingle();
	const mesclado = { ...atual?.valor ?? {} };
	for (const [k, v] of Object.entries(data.valor)) {
		if (v === MASCARA) continue;
		mesclado[k] = v;
	}
	const { error } = await supabaseAdmin.from("configuracao_integracoes").update({
		valor: mesclado,
		...data.ativo === void 0 ? {} : { ativo: data.ativo }
	}).eq("chave", data.chave);
	if (error) throw new Error(error.message);
	await supabaseAdmin.from("auditoria").insert({
		ator: context.userId,
		perfil: "admin",
		tipo: "config",
		entidade: "configuracao_integracoes",
		entidade_id: data.chave,
		resumo: `Configuração "${data.chave}" atualizada`,
		saidas: mascarar(mesclado),
		chave: `cfg-${data.chave}-${Date.now()}`
	});
	return { ok: true };
});
async function medir(fn) {
	const t0 = Date.now();
	try {
		return {
			status: "ok",
			detalhe: await fn(),
			latencia: Date.now() - t0
		};
	} catch (e) {
		return {
			status: "falha",
			detalhe: e instanceof Error ? e.message : "erro desconhecido",
			latencia: Date.now() - t0
		};
	}
}
async function comTempo(url, init = {}, ms = 12e3) {
	const ctrl = new AbortController();
	const t = setTimeout(() => ctrl.abort(), ms);
	try {
		const r = await fetch(url, {
			...init,
			signal: ctrl.signal
		});
		if (!r.ok) throw new Error(`HTTP ${r.status}`);
		return r;
	} finally {
		clearTimeout(t);
	}
}
var testarIntegracao_createServerFn_handler = createServerRpc({
	id: "e3acd15184161d1609fb5300f0312f2ebbfe25b558246332efdac1e947591cd1",
	name: "testarIntegracao",
	filename: "src/lib/admin.functions.ts"
}, (opts) => testarIntegracao.__executeServer(opts));
var testarIntegracao = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(testarIntegracao_createServerFn_handler, async ({ data, context }) => {
	await exigirAdmin(context);
	const { supabaseAdmin } = await import("./client.server-C9Htigz1.mjs");
	const { data: cfg } = await supabaseAdmin.from("configuracao_integracoes").select("valor").eq("chave", data.chave).maybeSingle();
	const v = cfg?.valor ?? {};
	const resultado = await medir(async () => {
		switch (data.chave) {
			case "open_meteo": return `Open-Meteo respondeu com ${(await (await comTempo("https://api.open-meteo.com/v1/forecast?latitude=-21.2&longitude=-47.8&hourly=precipitation&forecast_days=1")).json()).hourly?.time?.length ?? 0} horas de previsão.`;
			case "nominatim": return `Geocodificação reversa: ${(await (await comTempo("https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=-21.2&lon=-47.8&zoom=12", { headers: { "User-Agent": "agro-risco-sompo/1.0" } })).json()).display_name ?? "sem nome"}`;
			case "overpass": return `Overpass retornou ${(await (await comTempo("https://overpass-api.de/api/interpreter", {
				method: "POST",
				body: "data=" + encodeURIComponent(`[out:json][timeout:20];(way["natural"="water"](around:3000,-21.2,-47.8););out center 5;`),
				headers: { "Content-Type": "application/x-www-form-urlencoded" }
			}, 25e3)).json()).elements?.length ?? 0} feições hídricas na amostra.`;
			case "osrm": {
				const rota = (await (await comTempo(`${String(v["url"] || "https://router.project-osrm.org")}/route/v1/driving/-47.80,-21.20;-47.75,-21.15?overview=false`)).json()).routes?.[0];
				return rota ? `Rota calculada: ${(rota.distance / 1e3).toFixed(1)} km em ${(rota.duration / 60).toFixed(0)} min.` : "OSRM respondeu sem rotas.";
			}
			case "osm_tiles":
				await comTempo("https://tile.openstreetmap.org/10/380/580.png", { headers: { "User-Agent": "agro-risco-sompo/1.0" } });
				return "Tile de teste (z10) carregado do servidor padrão do OpenStreetMap.";
			case "traccar": {
				const base = String(v["url"] ?? "").replace(/\/$/, "");
				if (!base) throw new Error("URL do servidor Traccar não configurada.");
				const j = await (await comTempo(`${base}/api/server`)).json();
				return `Traccar acessível${j.version ? ` (versão ${j.version})` : ""}.`;
			}
			case "ia": {
				const provedor = String(v["provedor"] ?? "determinístico");
				if (provedor !== "openai" && provedor !== "anthropic") throw new Error("Nenhum provedor de IA generativa configurado. Escolha OpenAI ou Anthropic, com chave própria, para que haja o que testar.");
				const chave = String(v["chaveApi"] ?? "");
				if (!chave) throw new Error(`Chave de API do provedor ${provedor} não cadastrada.`);
				if (provedor === "openai") return `OpenAI autenticada: ${(await (await comTempo("https://api.openai.com/v1/models", { headers: { Authorization: `Bearer ${chave}` } })).json()).data?.length ?? 0} modelos disponíveis.`;
				return `Anthropic autenticada: ${(await (await comTempo("https://api.anthropic.com/v1/models", { headers: {
					"x-api-key": chave,
					"anthropic-version": "2023-06-01"
				} })).json()).data?.length ?? 0} modelos disponíveis.`;
			}
			case "hardware": {
				const { count } = await supabaseAdmin.from("dispositivos_campo").select("id", {
					count: "exact",
					head: true
				}).eq("ativo", true);
				return `${count ?? 0} dispositivo(s) ativo(s) provisionado(s) com estes parâmetros.`;
			}
			default: throw new Error("Integração sem rotina de teste definida.");
		}
	});
	await supabaseAdmin.from("configuracao_integracoes").update({
		ultimo_teste_em: (/* @__PURE__ */ new Date()).toISOString(),
		ultimo_teste_status: resultado.status,
		ultimo_teste_detalhe: resultado.detalhe,
		ultimo_teste_latencia_ms: resultado.latencia
	}).eq("chave", data.chave);
	return resultado;
});
var listarDispositivos_createServerFn_handler = createServerRpc({
	id: "d31e75d9e4c7b328d5fee0c98f7b8eb9fb3a882bed5e9d640bd580768f82ad6e",
	name: "listarDispositivos",
	filename: "src/lib/admin.functions.ts"
}, (opts) => listarDispositivos.__executeServer(opts));
var listarDispositivos = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(listarDispositivos_createServerFn_handler, async ({ context }) => {
	const { data, error } = await context.supabase.from("dispositivos_campo").select("*").order("provisionado_em", { ascending: false });
	if (error) throw new Error(error.message);
	return data ?? [];
});
async function hashToken(token) {
	const bytes = new TextEncoder().encode(token);
	const digest = await crypto.subtle.digest("SHA-256", bytes);
	return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
var provisionarDispositivo_createServerFn_handler = createServerRpc({
	id: "8ce51b8ee1d0dcf09e352d851c1862592b997aa91e3326e28daedef38f83a0b5",
	name: "provisionarDispositivo",
	filename: "src/lib/admin.functions.ts"
}, (opts) => provisionarDispositivo.__executeServer(opts));
var provisionarDispositivo = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(provisionarDispositivo_createServerFn_handler, async ({ data, context }) => {
	await exigirAdmin(context);
	const { supabaseAdmin } = await import("./client.server-C9Htigz1.mjs");
	const token = `agr_${crypto.randomUUID().replace(/-/g, "")}`;
	const { error } = await supabaseAdmin.from("dispositivos_campo").upsert({
		device_id: data.deviceId,
		equipamento_id: data.equipamentoId,
		fazenda_id: data.fazendaId,
		apelido: data.apelido,
		firmware: data.firmware,
		intervalo_reporte_s: data.intervaloReporteS,
		tem_gps: data.temGps ?? false,
		tem_can: data.temCan ?? false,
		tem_mecanica: true,
		pressao_v_min: data.pressaoVMin ?? null,
		pressao_v_max: data.pressaoVMax ?? null,
		pressao_bar_min: data.pressaoBarMin ?? null,
		pressao_bar_max: data.pressaoBarMax ?? null,
		token_hash: await hashToken(token),
		token_prefixo: token.slice(0, 12),
		ativo: true
	}, { onConflict: "device_id" });
	if (error) throw new Error(error.message);
	await supabaseAdmin.from("auditoria").insert({
		ator: context.userId,
		perfil: "admin",
		tipo: "config",
		entidade: "dispositivos_campo",
		entidade_id: data.deviceId,
		resumo: `Dispositivo ${data.deviceId} provisionado`,
		chave: `disp-${data.deviceId}-${Date.now()}`
	});
	return { token };
});
var alternarDispositivo_createServerFn_handler = createServerRpc({
	id: "6833e8eb1949acd977ee53ef8b6d3452b10bb39e8be0dbde768b739414b03430",
	name: "alternarDispositivo",
	filename: "src/lib/admin.functions.ts"
}, (opts) => alternarDispositivo.__executeServer(opts));
var alternarDispositivo = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(alternarDispositivo_createServerFn_handler, async ({ data, context }) => {
	await exigirAdmin(context);
	const { supabaseAdmin } = await import("./client.server-C9Htigz1.mjs");
	const { error } = await supabaseAdmin.from("dispositivos_campo").update({ ativo: data.ativo }).eq("device_id", data.deviceId);
	if (error) throw new Error(error.message);
	return { ok: true };
});
var listarTelemetriaReal_createServerFn_handler = createServerRpc({
	id: "da0ac3ceeb7983838da6e4b74c7691f4e357598918c626aafda299cf2975010c",
	name: "listarTelemetriaReal",
	filename: "src/lib/admin.functions.ts"
}, (opts) => listarTelemetriaReal.__executeServer(opts));
var listarTelemetriaReal = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).inputValidator((d) => d ?? {}).handler(listarTelemetriaReal_createServerFn_handler, async ({ data, context }) => {
	const { data: linhas, error } = await context.supabase.from("eventos_telemetria").select("*").order("recebido_em", { ascending: false }).limit(data.limite ?? 50);
	if (error) throw new Error(error.message);
	return linhas ?? [];
});
var meuPerfil_createServerFn_handler = createServerRpc({
	id: "64e9ddc54fd57d0d60fa261bd901319b49687148dee90a4fef935180e27f41b0",
	name: "meuPerfil",
	filename: "src/lib/admin.functions.ts"
}, (opts) => meuPerfil.__executeServer(opts));
var meuPerfil = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(meuPerfil_createServerFn_handler, async ({ context }) => {
	const [{ data: perfil }, { data: papeis }] = await Promise.all([context.supabase.from("perfis_usuario").select("*").eq("user_id", context.userId).maybeSingle(), context.supabase.from("papeis_usuario").select("role").eq("user_id", context.userId)]);
	return {
		perfil,
		papeis: (papeis ?? []).map((r) => r.role)
	};
});
var listarUsuarios_createServerFn_handler = createServerRpc({
	id: "1c5fec4eb08f080726e312a951f8ef8c059e858f6828b8fe6ffaef98f6323b29",
	name: "listarUsuarios",
	filename: "src/lib/admin.functions.ts"
}, (opts) => listarUsuarios.__executeServer(opts));
var listarUsuarios = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(listarUsuarios_createServerFn_handler, async ({ context }) => {
	await exigirAdmin(context);
	const [{ data: perfis }, { data: papeis }] = await Promise.all([context.supabase.from("perfis_usuario").select("*").order("created_at"), context.supabase.from("papeis_usuario").select("*")]);
	return (perfis ?? []).map((p) => ({
		...p,
		papeis: (papeis ?? []).filter((r) => r.user_id === p.user_id).map((r) => r.role)
	}));
});
var convidarUsuario_createServerFn_handler = createServerRpc({
	id: "dbbdac8381f354a832a3d72f868179f64e036fee989a98cf16242171b9ae2ebd",
	name: "convidarUsuario",
	filename: "src/lib/admin.functions.ts"
}, (opts) => convidarUsuario.__executeServer(opts));
var convidarUsuario = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(convidarUsuario_createServerFn_handler, async ({ data, context }) => {
	await exigirAdmin(context);
	const { supabaseAdmin } = await import("./client.server-C9Htigz1.mjs");
	const { data: convite, error } = await supabaseAdmin.auth.admin.inviteUserByEmail(data.email, { data: { nome: data.nome } });
	if (error) throw new Error(error.message);
	await supabaseAdmin.from("auditoria").insert({
		ator: context.userId,
		perfil: "admin",
		tipo: "acao_usuario",
		entidade: "convite",
		entidade_id: convite.user?.id ?? data.email,
		resumo: `Convite enviado para ${data.email}`,
		chave: `convite-${data.email}-${Date.now()}`
	});
	return { ok: true };
});
var definirPapel_createServerFn_handler = createServerRpc({
	id: "ce73da780da7dae9c87a4d2857949aef3b4466e2ab0fb28661bee162ab0f826e",
	name: "definirPapel",
	filename: "src/lib/admin.functions.ts"
}, (opts) => definirPapel.__executeServer(opts));
var definirPapel = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(definirPapel_createServerFn_handler, async ({ data, context }) => {
	await exigirAdmin(context);
	const { supabaseAdmin } = await import("./client.server-C9Htigz1.mjs");
	if (data.conceder) await supabaseAdmin.from("papeis_usuario").upsert({
		user_id: data.userId,
		role: data.role
	}, { onConflict: "user_id,role" });
	else await supabaseAdmin.from("papeis_usuario").delete().eq("user_id", data.userId).eq("role", data.role);
	await supabaseAdmin.from("auditoria").insert({
		ator: context.userId,
		perfil: "admin",
		tipo: "acao_usuario",
		entidade: "papeis_usuario",
		entidade_id: data.userId,
		resumo: `${data.conceder ? "Concedido" : "Revogado"} papel ${data.role}`,
		chave: `papel-${data.userId}-${data.role}-${Date.now()}`
	});
	return { ok: true };
});
var meusPapeis_createServerFn_handler = createServerRpc({
	id: "69ab0081e89a7f311a3a459f04e239205fca7c1938c3e5a7a9cc13679720e9c0",
	name: "meusPapeis",
	filename: "src/lib/admin.functions.ts"
}, (opts) => meusPapeis.__executeServer(opts));
var meusPapeis = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(meusPapeis_createServerFn_handler, async ({ context }) => {
	const { data } = await context.supabase.from("papeis_usuario").select("role").eq("user_id", context.userId);
	return {
		userId: context.userId,
		papeis: (data ?? []).map((r) => r.role)
	};
});
var salvarPoliticas_createServerFn_handler = createServerRpc({
	id: "11217c17fc8c3a5dc922f22e9db2c798041a01b220a4b4108df7aced6017d9eb",
	name: "salvarPoliticas",
	filename: "src/lib/admin.functions.ts"
}, (opts) => salvarPoliticas.__executeServer(opts));
var salvarPoliticas = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(salvarPoliticas_createServerFn_handler, async ({ data, context }) => {
	await exigirAdmin(context);
	const { supabaseAdmin } = await import("./client.server-C9Htigz1.mjs");
	const { error } = await supabaseAdmin.from("politicas_risco").update({
		valor: data.valor,
		atualizado_por: context.userId
	}).eq("chave", "global");
	if (error) throw new Error(error.message);
	return { ok: true };
});
var lerPoliticas_createServerFn_handler = createServerRpc({
	id: "1e378017e93eaed62fc5486537f0ff5fdda742820c27bff4eaa4189557677001",
	name: "lerPoliticas",
	filename: "src/lib/admin.functions.ts"
}, (opts) => lerPoliticas.__executeServer(opts));
var lerPoliticas = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(lerPoliticas_createServerFn_handler, async ({ context }) => {
	const { data } = await context.supabase.from("politicas_risco").select("valor").eq("chave", "global").maybeSingle();
	return data?.valor ?? {};
});
//#endregion
export { alternarDispositivo_createServerFn_handler, convidarUsuario_createServerFn_handler, definirPapel_createServerFn_handler, lerPoliticas_createServerFn_handler, listarConfiguracoes_createServerFn_handler, listarDispositivos_createServerFn_handler, listarTelemetriaReal_createServerFn_handler, listarUsuarios_createServerFn_handler, meuPerfil_createServerFn_handler, meusPapeis_createServerFn_handler, provisionarDispositivo_createServerFn_handler, salvarConfiguracao_createServerFn_handler, salvarPoliticas_createServerFn_handler, testarIntegracao_createServerFn_handler };
