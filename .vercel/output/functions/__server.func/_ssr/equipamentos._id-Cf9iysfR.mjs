import { r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { o as Vazio } from "./comuns-B02plO_7.mjs";
import { g as Link } from "../_libs/@tanstack/react-router+[...].mjs";
import { n as Shell } from "./layout-DOiMW8Wt.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/equipamentos._id-Cf9iysfR.js
var import_jsx_runtime = require_jsx_runtime();
var SplitNotFoundComponent = () => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Shell, { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Vazio, {
	titulo: "Equipamento não encontrado",
	descricao: "Verifique o identificador ou volte à lista da frota.",
	acao: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
		to: "/equipamentos",
		className: "selo selo-neutro",
		children: "Voltar à frota"
	})
}) });
//#endregion
export { SplitNotFoundComponent as notFoundComponent };
