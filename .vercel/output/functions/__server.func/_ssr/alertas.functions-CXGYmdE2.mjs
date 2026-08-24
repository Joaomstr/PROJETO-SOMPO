import { c as createServerFn } from "./createServerFn-CIHAFgYl.mjs";
import { t as requireSupabaseAuth } from "./auth-middleware-R-ECZzQl.mjs";
import { r as createSsrRpc } from "./admin.functions-DRygc-UJ.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/alertas.functions-CXGYmdE2.js
createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).inputValidator((d) => d ?? {}).handler(createSsrRpc("b4e6589d4129fcf5cf543cc0d70a55e92d22e1f248cae602d2738cde22da7b9d"));
var atualizarAlertaReal = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(createSsrRpc("55c5b023786bcef5a6a2fd7b7c016b514a2f946bea9ef458b2b33bd7abff6782"));
//#endregion
export { atualizarAlertaReal };
