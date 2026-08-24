import { c as createServerFn } from "./createServerFn-CIHAFgYl.mjs";
import { t as requireSupabaseAuth } from "./auth-middleware-R-ECZzQl.mjs";
import { a as exigirAdmin } from "./admin.functions-DRygc-UJ.mjs";
import { t as createServerRpc } from "./createServerRpc-B90ckaqP.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/mapa.functions-B2ugf6Mc.js
/**
* Funções de servidor para o mapa real: configuração de tiles OSM (definida
* pelo superadmin em /configuracoes), rotas alternativas via OSRM e CRUD de
* geofences reais (populadas via Overpass em /fazendas).
*
* Mesma regra do resto do projeto: indisponibilidade externa nunca vira
* "sucesso" silencioso — sempre volta com `degradado: true` e um motivo.
*/
var TILE_PADRAO = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
var ATRIBUICAO_PADRAO = "© OpenStreetMap contributors";
var OSRM_PADRAO = "https://router.project-osrm.org";
async function comTempo(url, ms = 12e3, init = {}) {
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
var obterConfigMapa_createServerFn_handler = createServerRpc({
	id: "f33277a0cc3396ef4c1bfeddc99063f42a26109d7f1ab5494f0bd284a91349c6",
	name: "obterConfigMapa",
	filename: "src/dominio/mapa.functions.ts"
}, (opts) => obterConfigMapa.__executeServer(opts));
var obterConfigMapa = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(obterConfigMapa_createServerFn_handler, async ({ context }) => {
	const { data } = await context.supabase.from("configuracao_integracoes").select("chave, valor, ativo").in("chave", [
		"osm_tiles",
		"osrm",
		"overpass"
	]);
	const linha = (chave) => data?.find((d) => d.chave === chave);
	const tiles = linha("osm_tiles")?.valor;
	const osrm = linha("osrm")?.valor;
	return {
		tileUrl: tiles?.url || TILE_PADRAO,
		atribuicao: tiles?.atribuicao || ATRIBUICAO_PADRAO,
		osrmUrl: osrm?.url || OSRM_PADRAO,
		overpassAtivo: linha("overpass")?.ativo !== false
	};
});
var obterRota_createServerFn_handler = createServerRpc({
	id: "c9ff2b9c238996240e9d2e4a04145024a7fe5449be7b72be83f0889a352a10fd",
	name: "obterRota",
	filename: "src/dominio/mapa.functions.ts"
}, (opts) => obterRota.__executeServer(opts));
var obterRota = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(obterRota_createServerFn_handler, async ({ data }) => {
	const url = `${(data.base || OSRM_PADRAO).replace(/\/$/, "")}/route/v1/driving/${data.origemLon},${data.origemLat};${data.destinoLon},${data.destinoLat}?overview=full&geometries=geojson`;
	try {
		const rota = (await (await comTempo(url, 1e4)).json()).routes?.[0];
		if (!rota) throw new Error("OSRM não retornou rota entre os pontos informados.");
		return {
			distanciaM: Math.round(rota.distance),
			duracaoS: Math.round(rota.duration),
			geometria: rota.geometry.coordinates.map(([lon, lat]) => [lat, lon]),
			fonte: "OSRM (Open Source Routing Machine)",
			degradado: false
		};
	} catch (e) {
		return {
			distanciaM: 0,
			duracaoS: 0,
			geometria: [],
			fonte: "OSRM indisponível",
			degradado: true,
			detalhe: e instanceof Error ? e.message : "erro desconhecido"
		};
	}
});
var listarGeofences_createServerFn_handler = createServerRpc({
	id: "c450e1ba9998b47d154534d5d475863c3f33f7e40f437556bc35fef6e0839567",
	name: "listarGeofences",
	filename: "src/dominio/mapa.functions.ts"
}, (opts) => listarGeofences.__executeServer(opts));
var listarGeofences = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).inputValidator((d) => d ?? {}).handler(listarGeofences_createServerFn_handler, async ({ data, context }) => {
	let query = context.supabase.from("geofences").select("*").eq("ativo", true);
	if (data.fazendaId) query = query.eq("fazenda_id", data.fazendaId);
	const { data: linhas, error } = await query.order("created_at", { ascending: false });
	if (error) throw new Error(error.message);
	return linhas ?? [];
});
var salvarGeofence_createServerFn_handler = createServerRpc({
	id: "3e032e969be9e1304d97d612e1cf6ae3d4376327db931b9ddfc5cee0c88c3f54",
	name: "salvarGeofence",
	filename: "src/dominio/mapa.functions.ts"
}, (opts) => salvarGeofence.__executeServer(opts));
var salvarGeofence = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(salvarGeofence_createServerFn_handler, async ({ data, context }) => {
	await exigirAdmin(context);
	const { supabaseAdmin } = await import("./client.server-C9Htigz1.mjs");
	const { data: linha, error } = await supabaseAdmin.from("geofences").insert({
		fazenda_id: data.fazendaId,
		nome: data.nome,
		tipo: data.tipo,
		pontos: data.pontos,
		fonte: data.fonte,
		criado_por: context.userId
	}).select("*").single();
	if (error) throw new Error(error.message);
	await supabaseAdmin.from("auditoria").insert({
		ator: context.userId,
		perfil: "admin",
		tipo: "config",
		entidade: "geofences",
		entidade_id: linha.id,
		resumo: `Geofence "${data.nome}" criada para ${data.fazendaId} (fonte: ${data.fonte})`,
		chave: `geo-${linha.id}-${Date.now()}`
	});
	return linha;
});
var removerGeofence_createServerFn_handler = createServerRpc({
	id: "b386ef429af37de022cd86ef0b97e9b00657911f7b6609cdc26145d3e8f9376f",
	name: "removerGeofence",
	filename: "src/dominio/mapa.functions.ts"
}, (opts) => removerGeofence.__executeServer(opts));
var removerGeofence = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(removerGeofence_createServerFn_handler, async ({ data, context }) => {
	await exigirAdmin(context);
	const { supabaseAdmin } = await import("./client.server-C9Htigz1.mjs");
	const { error } = await supabaseAdmin.from("geofences").update({ ativo: false }).eq("id", data.id);
	if (error) throw new Error(error.message);
	await supabaseAdmin.from("auditoria").insert({
		ator: context.userId,
		perfil: "admin",
		tipo: "config",
		entidade: "geofences",
		entidade_id: data.id,
		resumo: "Geofence desativada",
		chave: `geo-rm-${data.id}-${Date.now()}`
	});
	return { ok: true };
});
//#endregion
export { listarGeofences_createServerFn_handler, obterConfigMapa_createServerFn_handler, obterRota_createServerFn_handler, removerGeofence_createServerFn_handler, salvarGeofence_createServerFn_handler };
