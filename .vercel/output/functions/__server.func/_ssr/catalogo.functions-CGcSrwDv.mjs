import { c as createServerFn } from "./createServerFn-CIHAFgYl.mjs";
import { t as requireSupabaseAuth } from "./auth-middleware-R-ECZzQl.mjs";
import { a as exigirAdmin } from "./admin.functions-DRygc-UJ.mjs";
import { t as createServerRpc } from "./createServerRpc-B90ckaqP.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/catalogo.functions-CGcSrwDv.js
/**
* CRUD do catálogo real (clientes, fazendas, equipamentos).
*
* Leitura é feita direto pelo cliente Supabase do navegador (RLS permite
* SELECT a autenticados) — aqui ficam só as escritas, que exigem papel de
* admin verificado no servidor e passam pela service role.
*/
async function auditar(supabaseAdmin, userId, entidade, entidadeId, resumo) {
	await supabaseAdmin.from("auditoria").insert({
		ator: userId,
		perfil: "admin",
		tipo: "config",
		entidade,
		entidade_id: entidadeId,
		resumo,
		chave: `cat-${entidade}-${entidadeId}-${Date.now()}`
	});
}
var salvarCliente_createServerFn_handler = createServerRpc({
	id: "9b565f25492d167481fce1123492d9e9e1753f48707363af225c90af879f74ba",
	name: "salvarCliente",
	filename: "src/dominio/catalogo.functions.ts"
}, (opts) => salvarCliente.__executeServer(opts));
var salvarCliente = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(salvarCliente_createServerFn_handler, async ({ data, context }) => {
	await exigirAdmin(context);
	const { supabaseAdmin } = await import("./client.server-C9Htigz1.mjs");
	const linha = {
		nome: data.nome.trim(),
		apolice: data.apolice?.trim() ?? "",
		segmento: data.segmento?.trim() ?? ""
	};
	if (!linha.nome) throw new Error("Nome do cliente é obrigatório.");
	const { data: salvo, error } = await (data.id ? supabaseAdmin.from("clientes").update(linha).eq("id", data.id).select("id").single() : supabaseAdmin.from("clientes").insert(linha).select("id").single());
	if (error) throw new Error(error.message);
	await auditar(supabaseAdmin, context.userId, "clientes", salvo.id, `Cliente "${linha.nome}" ${data.id ? "atualizado" : "criado"}`);
	return { id: salvo.id };
});
var excluirCliente_createServerFn_handler = createServerRpc({
	id: "70dab60f2c17c3370d3765f022f9e155da94cfcfab8876be3742806c623a5732",
	name: "excluirCliente",
	filename: "src/dominio/catalogo.functions.ts"
}, (opts) => excluirCliente.__executeServer(opts));
var excluirCliente = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(excluirCliente_createServerFn_handler, async ({ data, context }) => {
	await exigirAdmin(context);
	const { supabaseAdmin } = await import("./client.server-C9Htigz1.mjs");
	const { error } = await supabaseAdmin.from("clientes").delete().eq("id", data.id);
	if (error) throw new Error(error.message);
	await auditar(supabaseAdmin, context.userId, "clientes", data.id, "Cliente excluído");
	return { ok: true };
});
var salvarFazenda_createServerFn_handler = createServerRpc({
	id: "0716d514431d621f25b9a8530bdfe97cd269876555f24b3f4903c7d03aa5c8b4",
	name: "salvarFazenda",
	filename: "src/dominio/catalogo.functions.ts"
}, (opts) => salvarFazenda.__executeServer(opts));
var salvarFazenda = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(salvarFazenda_createServerFn_handler, async ({ data, context }) => {
	await exigirAdmin(context);
	const { supabaseAdmin } = await import("./client.server-C9Htigz1.mjs");
	if (!data.nome.trim()) throw new Error("Nome da fazenda é obrigatório.");
	if (!Number.isFinite(data.lat) || !Number.isFinite(data.lon)) throw new Error("Coordenadas inválidas — informe lat/lon da sede.");
	const linha = {
		cliente_id: data.clienteId,
		nome: data.nome.trim(),
		municipio: data.municipio?.trim() ?? "",
		uf: data.uf?.trim().toUpperCase() ?? "",
		lat: data.lat,
		lon: data.lon,
		area_ha: data.areaHa ?? 0
	};
	const { data: salvo, error } = await (data.id ? supabaseAdmin.from("fazendas").update(linha).eq("id", data.id).select("id").single() : supabaseAdmin.from("fazendas").insert(linha).select("id").single());
	if (error) throw new Error(error.message);
	await auditar(supabaseAdmin, context.userId, "fazendas", salvo.id, `Fazenda "${linha.nome}" ${data.id ? "atualizada" : "criada"}`);
	return { id: salvo.id };
});
var excluirFazenda_createServerFn_handler = createServerRpc({
	id: "88a95bc452c3f2d03637a1bb437d4b8f1eef069e1af4126d3a65369181b3902b",
	name: "excluirFazenda",
	filename: "src/dominio/catalogo.functions.ts"
}, (opts) => excluirFazenda.__executeServer(opts));
var excluirFazenda = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(excluirFazenda_createServerFn_handler, async ({ data, context }) => {
	await exigirAdmin(context);
	const { supabaseAdmin } = await import("./client.server-C9Htigz1.mjs");
	const { error } = await supabaseAdmin.from("fazendas").delete().eq("id", data.id);
	if (error) throw new Error(error.message);
	await auditar(supabaseAdmin, context.userId, "fazendas", data.id, "Fazenda excluída");
	return { ok: true };
});
var salvarEquipamento_createServerFn_handler = createServerRpc({
	id: "6ee66f41449b0c0ad766b41445e3231a6f05725bc4a5c13915e0bd55dd568b8b",
	name: "salvarEquipamento",
	filename: "src/dominio/catalogo.functions.ts"
}, (opts) => salvarEquipamento.__executeServer(opts));
var salvarEquipamento = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(salvarEquipamento_createServerFn_handler, async ({ data, context }) => {
	await exigirAdmin(context);
	const { supabaseAdmin } = await import("./client.server-C9Htigz1.mjs");
	if (!data.nome.trim()) throw new Error("Nome do equipamento é obrigatório.");
	const linha = {
		fazenda_id: data.fazendaId,
		nome: data.nome.trim(),
		tipo: data.tipo ?? "trator",
		modelo: data.modelo?.trim() ?? "",
		ano: data.ano ?? null,
		condutor: data.condutor?.trim() ?? "",
		valor_segurado_brl: data.valorSeguradoBRL ?? 0
	};
	const { data: salvo, error } = await (data.id ? supabaseAdmin.from("equipamentos").update(linha).eq("id", data.id).select("id").single() : supabaseAdmin.from("equipamentos").insert(linha).select("id").single());
	if (error) throw new Error(error.message);
	await auditar(supabaseAdmin, context.userId, "equipamentos", salvo.id, `Equipamento "${linha.nome}" ${data.id ? "atualizado" : "criado"}`);
	return { id: salvo.id };
});
var excluirEquipamento_createServerFn_handler = createServerRpc({
	id: "4459678e56c8b4609b423b9b0473e9dd323e2b512a488201a1dedcafbd86d439",
	name: "excluirEquipamento",
	filename: "src/dominio/catalogo.functions.ts"
}, (opts) => excluirEquipamento.__executeServer(opts));
var excluirEquipamento = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(excluirEquipamento_createServerFn_handler, async ({ data, context }) => {
	await exigirAdmin(context);
	const { supabaseAdmin } = await import("./client.server-C9Htigz1.mjs");
	const { error } = await supabaseAdmin.from("equipamentos").delete().eq("id", data.id);
	if (error) throw new Error(error.message);
	await auditar(supabaseAdmin, context.userId, "equipamentos", data.id, "Equipamento excluído");
	return { ok: true };
});
var excluirGeofence_createServerFn_handler = createServerRpc({
	id: "aa97b82d6d5c60932d37e74a4ae25a670cfa4fe917ad589f932b523bc39cd4cc",
	name: "excluirGeofence",
	filename: "src/dominio/catalogo.functions.ts"
}, (opts) => excluirGeofence.__executeServer(opts));
var excluirGeofence = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(excluirGeofence_createServerFn_handler, async ({ data, context }) => {
	await exigirAdmin(context);
	const { supabaseAdmin } = await import("./client.server-C9Htigz1.mjs");
	const { error } = await supabaseAdmin.from("geofences").update({ ativo: false }).eq("id", data.id);
	if (error) throw new Error(error.message);
	return { ok: true };
});
var TABELAS_NECESSARIAS = [
	"perfis_usuario",
	"papeis_usuario",
	"configuracao_integracoes",
	"politicas_risco",
	"dispositivos_campo",
	"eventos_telemetria",
	"alertas_campo",
	"auditoria",
	"geofences",
	"clientes",
	"fazendas",
	"equipamentos",
	"checkins_condutor"
];
/**
* Confere tabela a tabela se o schema esperado existe no projeto Supabase
* conectado — transforma "aplicar as migrações" de instrução em checklist
* verificável com um clique.
*/
var diagnosticoBanco_createServerFn_handler = createServerRpc({
	id: "ca82d2ced3466039ae4052df57cde4d3e4b542f4d2bb7020e87969c644614cb9",
	name: "diagnosticoBanco",
	filename: "src/dominio/catalogo.functions.ts"
}, (opts) => diagnosticoBanco.__executeServer(opts));
var diagnosticoBanco = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(diagnosticoBanco_createServerFn_handler, async () => {
	const { supabaseAdmin } = await import("./client.server-C9Htigz1.mjs");
	const resultados = await Promise.all(TABELAS_NECESSARIAS.map(async (tabela) => {
		const { count, error } = await supabaseAdmin.from(tabela).select("*", {
			count: "exact",
			head: true
		});
		return {
			tabela,
			ok: !error,
			linhas: count ?? 0,
			detalhe: error ? error.message : null
		};
	}));
	return {
		tabelas: resultados,
		completo: resultados.every((r) => r.ok),
		arquivo: "supabase/consolidado/schema-completo.sql"
	};
});
//#endregion
export { diagnosticoBanco_createServerFn_handler, excluirCliente_createServerFn_handler, excluirEquipamento_createServerFn_handler, excluirFazenda_createServerFn_handler, excluirGeofence_createServerFn_handler, salvarCliente_createServerFn_handler, salvarEquipamento_createServerFn_handler, salvarFazenda_createServerFn_handler };
