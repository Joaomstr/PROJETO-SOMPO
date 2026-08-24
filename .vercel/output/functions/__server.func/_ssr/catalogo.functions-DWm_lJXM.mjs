import { c as createServerFn } from "./createServerFn-CIHAFgYl.mjs";
import { t as requireSupabaseAuth } from "./auth-middleware-R-ECZzQl.mjs";
import { r as createSsrRpc } from "./admin.functions-DRygc-UJ.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/catalogo.functions-DWm_lJXM.js
/**
* CRUD do catálogo real (clientes, fazendas, equipamentos).
*
* Leitura é feita direto pelo cliente Supabase do navegador (RLS permite
* SELECT a autenticados) — aqui ficam só as escritas, que exigem papel de
* admin verificado no servidor e passam pela service role.
*/
var salvarCliente = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(createSsrRpc("9b565f25492d167481fce1123492d9e9e1753f48707363af225c90af879f74ba"));
var excluirCliente = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(createSsrRpc("70dab60f2c17c3370d3765f022f9e155da94cfcfab8876be3742806c623a5732"));
var salvarFazenda = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(createSsrRpc("0716d514431d621f25b9a8530bdfe97cd269876555f24b3f4903c7d03aa5c8b4"));
var excluirFazenda = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(createSsrRpc("88a95bc452c3f2d03637a1bb437d4b8f1eef069e1af4126d3a65369181b3902b"));
var salvarEquipamento = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(createSsrRpc("6ee66f41449b0c0ad766b41445e3231a6f05725bc4a5c13915e0bd55dd568b8b"));
var excluirEquipamento = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(createSsrRpc("4459678e56c8b4609b423b9b0473e9dd323e2b512a488201a1dedcafbd86d439"));
createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(createSsrRpc("aa97b82d6d5c60932d37e74a4ae25a670cfa4fe917ad589f932b523bc39cd4cc"));
/**
* Confere tabela a tabela se o schema esperado existe no projeto Supabase
* conectado — transforma "aplicar as migrações" de instrução em checklist
* verificável com um clique.
*/
var diagnosticoBanco = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(createSsrRpc("ca82d2ced3466039ae4052df57cde4d3e4b542f4d2bb7020e87969c644614cb9"));
//#endregion
export { salvarCliente as a, excluirFazenda as i, excluirCliente as n, salvarEquipamento as o, excluirEquipamento as r, salvarFazenda as s, diagnosticoBanco as t };
