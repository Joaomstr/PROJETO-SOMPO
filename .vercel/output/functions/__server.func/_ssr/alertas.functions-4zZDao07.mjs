import { c as createServerFn } from "./createServerFn-CIHAFgYl.mjs";
import { t as requireSupabaseAuth } from "./auth-middleware-R-ECZzQl.mjs";
import { t as createServerRpc } from "./createServerRpc-B90ckaqP.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/alertas.functions-4zZDao07.js
/**
* Alertas reais (tabela `alertas_campo`, gerada pela ingestão física em
* /api/public/telemetria) — distintos dos alertas simulados que vivem em
* memória no motor (src/dominio/motor.ts). Mesmo grant já concedido na
* migração original (`SELECT, UPDATE ... TO authenticated`), então usa o
* cliente escopado por RLS do usuário (`context.supabase`), sem exigir
* admin — mesma régua do `atualizarAlerta()` simulado.
*/
var listarAlertasReais_createServerFn_handler = createServerRpc({
	id: "b4e6589d4129fcf5cf543cc0d70a55e92d22e1f248cae602d2738cde22da7b9d",
	name: "listarAlertasReais",
	filename: "src/dominio/alertas.functions.ts"
}, (opts) => listarAlertasReais.__executeServer(opts));
var listarAlertasReais = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).inputValidator((d) => d ?? {}).handler(listarAlertasReais_createServerFn_handler, async ({ data, context }) => {
	const { data: linhas, error } = await context.supabase.from("alertas_campo").select("*").order("criado_em", { ascending: false }).limit(data.limite ?? 100);
	if (error) throw new Error(error.message);
	return linhas ?? [];
});
var atualizarAlertaReal_createServerFn_handler = createServerRpc({
	id: "55c5b023786bcef5a6a2fd7b7c016b514a2f946bea9ef458b2b33bd7abff6782",
	name: "atualizarAlertaReal",
	filename: "src/dominio/alertas.functions.ts"
}, (opts) => atualizarAlertaReal.__executeServer(opts));
var atualizarAlertaReal = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(atualizarAlertaReal_createServerFn_handler, async ({ data, context }) => {
	const { error } = await context.supabase.from("alertas_campo").update({
		estado: data.estado,
		...data.classificacao !== void 0 ? { classificacao: data.classificacao } : {}
	}).eq("id", data.id);
	if (error) throw new Error(error.message);
	return { ok: true };
});
//#endregion
export { atualizarAlertaReal_createServerFn_handler, listarAlertasReais_createServerFn_handler };
