import { c as createServerFn, i as TSS_SERVER_FUNCTION } from "./createServerFn-CIHAFgYl.mjs";
import { t as getServerFnById } from "../__23tanstack-start-server-fn-resolver-D9VUVUM2.mjs";
import { t as requireSupabaseAuth } from "./auth-middleware-R-ECZzQl.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/admin.functions-DRygc-UJ.js
var createSsrRpc = (functionId) => {
	const url = "/_serverFn/" + functionId;
	const serverFnMeta = { id: functionId };
	const fn = async (...args) => {
		return (await getServerFnById(functionId, { origin: "server" }))(...args);
	};
	return Object.assign(fn, {
		url,
		serverFnMeta,
		[TSS_SERVER_FUNCTION]: true
	});
};
/**
* Funções de servidor do painel de superadministração.
*
* Regras:
*  - toda escrita exige papel superadmin/admin verificado no servidor;
*  - segredos (chaves de IA) nunca voltam ao navegador em texto puro;
*  - todo teste de integração é real (faz a chamada) e registra latência e detalhe.
*/
/** Valores de configuração são sempre escalares serializáveis. */
/** Lança se o usuário autenticado não for admin/superadmin — reusado por outros módulos *.functions.ts. */
async function exigirAdmin(context) {
	const { data } = await context.supabase.rpc("is_admin", { _user_id: context.userId });
	if (data !== true) throw new Error("Acesso restrito a administradores.");
}
var listarConfiguracoes = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(createSsrRpc("5347be1ed0a8fae358e11d0e3451e0b8b8111c1fa60c0304b0b50cb44cc4efe0"));
var salvarConfiguracao = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(createSsrRpc("1f64c5f6e0efac44d9069ad59774ae126c51ca702a354e8e58421a4982e7b83f"));
var testarIntegracao = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(createSsrRpc("e3acd15184161d1609fb5300f0312f2ebbfe25b558246332efdac1e947591cd1"));
var listarDispositivos = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(createSsrRpc("d31e75d9e4c7b328d5fee0c98f7b8eb9fb3a882bed5e9d640bd580768f82ad6e"));
/** SHA-256 hex do token do dispositivo — usado tanto no provisionamento quanto na validação da ingestão real. */
async function hashToken(token) {
	const bytes = new TextEncoder().encode(token);
	const digest = await crypto.subtle.digest("SHA-256", bytes);
	return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
var provisionarDispositivo = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(createSsrRpc("8ce51b8ee1d0dcf09e352d851c1862592b997aa91e3326e28daedef38f83a0b5"));
var alternarDispositivo = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(createSsrRpc("6833e8eb1949acd977ee53ef8b6d3452b10bb39e8be0dbde768b739414b03430"));
var listarTelemetriaReal = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).inputValidator((d) => d ?? {}).handler(createSsrRpc("da0ac3ceeb7983838da6e4b74c7691f4e357598918c626aafda299cf2975010c"));
/** Dados do próprio usuário autenticado — não exige admin, só enxerga a própria linha. */
var meuPerfil = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(createSsrRpc("64e9ddc54fd57d0d60fa261bd901319b49687148dee90a4fef935180e27f41b0"));
var listarUsuarios = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(createSsrRpc("1c5fec4eb08f080726e312a951f8ef8c059e858f6828b8fe6ffaef98f6323b29"));
/** Convida um novo usuário real por e-mail (sem tela de cadastro público). Requer SMTP configurado no projeto Supabase. */
var convidarUsuario = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(createSsrRpc("dbbdac8381f354a832a3d72f868179f64e036fee989a98cf16242171b9ae2ebd"));
var definirPapel = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(createSsrRpc("ce73da780da7dae9c87a4d2857949aef3b4466e2ab0fb28661bee162ab0f826e"));
createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(createSsrRpc("69ab0081e89a7f311a3a459f04e239205fca7c1938c3e5a7a9cc13679720e9c0"));
var salvarPoliticas = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(createSsrRpc("11217c17fc8c3a5dc922f22e9db2c798041a01b220a4b4108df7aced6017d9eb"));
var lerPoliticas = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(createSsrRpc("1e378017e93eaed62fc5486537f0ff5fdda742820c27bff4eaa4189557677001"));
//#endregion
export { exigirAdmin as a, listarConfiguracoes as c, listarUsuarios as d, meuPerfil as f, testarIntegracao as g, salvarPoliticas as h, definirPapel as i, listarDispositivos as l, salvarConfiguracao as m, convidarUsuario as n, hashToken as o, provisionarDispositivo as p, createSsrRpc as r, lerPoliticas as s, alternarDispositivo as t, listarTelemetriaReal as u };
