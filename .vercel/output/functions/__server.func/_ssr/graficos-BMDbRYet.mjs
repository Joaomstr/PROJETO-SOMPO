import { r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { a as XAxis, c as CartesianGrid, d as ResponsiveContainer, f as Tooltip, i as YAxis, l as Bar, n as BarChart, o as Area, r as LineChart, s as Line, t as AreaChart, u as Cell } from "../_libs/recharts+[...].mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/graficos-BMDbRYet.js
var import_jsx_runtime = require_jsx_runtime();
var COR = {
	baixo: "var(--risco-baixo)",
	moderado: "var(--risco-moderado)",
	alto: "var(--risco-alto)",
	critico: "var(--risco-critico)"
};
var eixo = {
	stroke: "var(--muted-foreground)",
	fontSize: 11
};
var tooltipEstilo = {
	contentStyle: {
		background: "var(--popover)",
		border: "1px solid var(--linha)",
		borderRadius: 8,
		fontSize: 12
	},
	labelStyle: { color: "var(--muted-foreground)" }
};
function GraficoHistoricoScore({ dados, altura = 200 }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ResponsiveContainer, {
		width: "100%",
		height: altura,
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(AreaChart, {
			data: dados.map((d) => ({
				hora: new Date(d.em).toLocaleTimeString("pt-BR", {
					hour: "2-digit",
					minute: "2-digit"
				}),
				score: d.score
			})),
			margin: {
				top: 8,
				right: 8,
				left: -18,
				bottom: 0
			},
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("defs", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("linearGradient", {
					id: "gradScore",
					x1: "0",
					y1: "0",
					x2: "0",
					y2: "1",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("stop", {
						offset: "0%",
						stopColor: "var(--risco-alto)",
						stopOpacity: .5
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("stop", {
						offset: "100%",
						stopColor: "var(--risco-alto)",
						stopOpacity: .02
					})]
				}) }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CartesianGrid, {
					stroke: "var(--linha)",
					strokeDasharray: "3 3",
					vertical: false
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(XAxis, {
					dataKey: "hora",
					tick: eixo,
					tickLine: false,
					axisLine: false,
					minTickGap: 24
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(YAxis, {
					domain: [0, 100],
					tick: eixo,
					tickLine: false,
					axisLine: false,
					width: 38
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Tooltip, {
					...tooltipEstilo,
					formatter: (v) => [`${v}`, "Score"]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Area, {
					type: "monotone",
					dataKey: "score",
					stroke: "var(--risco-alto)",
					strokeWidth: 2,
					fill: "url(#gradScore)"
				})
			]
		})
	});
}
function GraficoDrivers({ drivers, altura = 230 }) {
	const serie = drivers.filter((d) => d.contribuicao > .1).slice(0, 7).map((d) => ({
		nome: d.rotulo.length > 24 ? d.rotulo.slice(0, 23) + "…" : d.rotulo,
		contribuicao: d.contribuicao
	}));
	if (!serie.length) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
		className: "p-4 text-xs text-muted-foreground",
		children: "Nenhum driver com contribuição relevante neste ciclo."
	});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ResponsiveContainer, {
		width: "100%",
		height: altura,
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(BarChart, {
			data: serie,
			layout: "vertical",
			margin: {
				top: 4,
				right: 16,
				left: 8,
				bottom: 4
			},
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CartesianGrid, {
					stroke: "var(--linha)",
					strokeDasharray: "3 3",
					horizontal: false
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(XAxis, {
					type: "number",
					tick: eixo,
					tickLine: false,
					axisLine: false
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(YAxis, {
					type: "category",
					dataKey: "nome",
					tick: {
						...eixo,
						fontSize: 11
					},
					width: 150,
					tickLine: false,
					axisLine: false
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Tooltip, {
					...tooltipEstilo,
					formatter: (v) => [`${v} pts`, "Contribuição"]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Bar, {
					dataKey: "contribuicao",
					radius: [
						0,
						4,
						4,
						0
					],
					children: serie.map((s, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cell, { fill: s.contribuicao > 18 ? COR.critico : s.contribuicao > 10 ? COR.alto : s.contribuicao > 5 ? COR.moderado : COR.baixo }, i))
				})
			]
		})
	});
}
function GraficoComparacao({ dados, chaves, altura = 260 }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ResponsiveContainer, {
		width: "100%",
		height: altura,
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(LineChart, {
			data: dados,
			margin: {
				top: 8,
				right: 12,
				left: -14,
				bottom: 0
			},
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CartesianGrid, {
					stroke: "var(--linha)",
					strokeDasharray: "3 3",
					vertical: false
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(XAxis, {
					dataKey: "rotulo",
					tick: eixo,
					tickLine: false,
					axisLine: false
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(YAxis, {
					tick: eixo,
					tickLine: false,
					axisLine: false,
					width: 38
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Tooltip, { ...tooltipEstilo }),
				chaves.map((k) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Line, {
					type: "monotone",
					dataKey: k.chave,
					name: k.nome,
					stroke: k.cor,
					strokeWidth: 2,
					dot: false
				}, k.chave))
			]
		})
	});
}
function MiniLinha({ dados }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ResponsiveContainer, {
		width: "100%",
		height: 28,
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LineChart, {
			data: dados.map((v, i) => ({
				i,
				v
			})),
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Line, {
				type: "monotone",
				dataKey: "v",
				stroke: dados.length > 1 && dados[dados.length - 1] > dados[0] ? "var(--risco-alto)" : "var(--risco-baixo)",
				strokeWidth: 1.6,
				dot: false
			})
		})
	});
}
//#endregion
export { MiniLinha as i, GraficoDrivers as n, GraficoHistoricoScore as r, GraficoComparacao as t };
