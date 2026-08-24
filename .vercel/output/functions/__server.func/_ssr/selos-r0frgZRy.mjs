import { r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { C as ShieldAlert, _t as CircleDot, b as SignalLow, l as TriangleAlert, rt as FlaskConical, wt as Bot } from "../_libs/lucide-react.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/selos-r0frgZRy.js
var import_jsx_runtime = require_jsx_runtime();
var CLASSE = {
	baixo: "selo selo-baixo",
	moderado: "selo selo-moderado",
	alto: "selo selo-alto",
	critico: "selo selo-critico"
};
var ROTULO = {
	baixo: "Baixo",
	moderado: "Moderado",
	alto: "Alto",
	critico: "Crítico"
};
function SeloRisco({ faixa, score }) {
	const Icone = faixa === "critico" ? ShieldAlert : faixa === "alto" ? TriangleAlert : faixa === "moderado" ? TriangleAlert : CircleDot;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
		className: CLASSE[faixa],
		title: `Faixa de risco: ${ROTULO[faixa]}`,
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icone, {
				className: "size-3",
				"aria-hidden": true
			}),
			ROTULO[faixa],
			score !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "numero opacity-80",
				children: score
			})
		]
	});
}
function SeloSeveridade({ s }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
		className: CLASSE[{
			info: "baixo",
			atencao: "moderado",
			alto: "alto",
			critico: "critico"
		}[s]],
		children: {
			info: "Informativo",
			atencao: "Atenção",
			alto: "Alto",
			critico: "Crítico"
		}[s]
	});
}
function SeloSimulado({ compacto = false }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
		className: "selo selo-simulado",
		title: "Dado gerado pelo simulador de telemetria — não provém de hardware físico",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(FlaskConical, {
			className: "size-3",
			"aria-hidden": true
		}), compacto ? "SIM" : "Dado simulado"]
	});
}
function SeloSintetico() {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
		className: "selo selo-simulado",
		title: "Modelo treinado exclusivamente com dados sintéticos; não é estimativa atuarial",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(FlaskConical, {
			className: "size-3",
			"aria-hidden": true
		}), "Modelo sintético"]
	});
}
function SeloDegradado({ motivo }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
		className: "selo selo-degradado",
		title: motivo ?? "Avaliação apoiada em dado incompleto ou cache expirado",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SignalLow, {
			className: "size-3",
			"aria-hidden": true
		}), "Dado degradado"]
	});
}
function SeloIA({ texto = "IA" }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
		className: "selo selo-ia",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Bot, {
			className: "size-3",
			"aria-hidden": true
		}), texto]
	});
}
function SeloOrigem({ origem }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
		className: origem === "real" ? "selo selo-baixo" : origem === "degradado" ? "selo selo-degradado" : "selo selo-simulado",
		children: {
			real: "Real",
			simulado: "Simulado",
			mock: "Mock",
			degradado: "Degradado"
		}[origem]
	});
}
function SeloOnline({ online }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
		className: online ? "selo selo-baixo" : "selo selo-neutro",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleDot, {
			className: "size-3",
			"aria-hidden": true
		}), online ? "Online" : "Sem contato"]
	});
}
//#endregion
export { SeloRisco as a, SeloSintetico as c, SeloOrigem as i, SeloIA as n, SeloSeveridade as o, SeloOnline as r, SeloSimulado as s, SeloDegradado as t };
