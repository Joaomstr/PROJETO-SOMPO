import { c as createServerFn } from "./createServerFn-CIHAFgYl.mjs";
import { t as requireSupabaseAuth } from "./auth-middleware-R-ECZzQl.mjs";
import { r as createSsrRpc } from "./admin.functions-DRygc-UJ.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/ia.functions-B__cclZE.js
/**
* IA generativa real (OpenAI ou Anthropic, sempre com chave propria).
*
* Regra inegociável do projeto: a plataforma NUNCA quebra por falta de IA.
* Sem provedor configurado, sem chave, ou com custo diário estourado, as
* funções abaixo devolvem `real:false` com `motivoFallback` e a tela volta
* para a lógica determinística de src/dominio/ia.ts — nunca lança erro para
* o usuário final nem interrompe o ciclo operacional.
*/
/** Regera, com um LLM real, o resumo operacional a partir do contexto já computado deterministicamente. */
var gerarResumoIA = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(createSsrRpc("7f425a5acd568f5c8c1c885b7455a5ffb8b729c62771815d3e880d61c5d8542d"));
/** Pergunta livre da tela /ia, respondida com o estado operacional atual como contexto. */
var perguntarIA = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(createSsrRpc("278b21c271bb64b86f37ea78ff5e08f14279dab7b1169cd4bff635de5e843dbf"));
//#endregion
export { perguntarIA as n, gerarResumoIA as t };
