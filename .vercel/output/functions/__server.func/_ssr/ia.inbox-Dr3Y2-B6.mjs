import { i as __toESM } from "../_runtime.mjs";
import { n as require_react, r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { bt as Check, n as X, pt as Clock } from "../_libs/lucide-react.mjs";
import { a as Painel, c as dataHora, o as Vazio, s as baixarCSV, t as Botao } from "./comuns-B02plO_7.mjs";
import { g as Link } from "../_libs/@tanstack/react-router+[...].mjs";
import { _ as useEstado, g as useEscopo, h as useCatalogo, v as useMotor } from "./estado-DEL90OQy.mjs";
import { n as SeloIA } from "./selos-r0frgZRy.mjs";
import { n as Shell, t as Cabecalho } from "./layout-DOiMW8Wt.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/ia.inbox-Dr3Y2-B6.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
var FILTROS = [
	{
		id: "pendente",
		rotulo: "Pendentes"
	},
	{
		id: "aceita",
		rotulo: "Aceitas"
	},
	{
		id: "rejeitada",
		rotulo: "Rejeitadas"
	},
	{
		id: "ignorada",
		rotulo: "Ignoradas"
	},
	{
		id: "todas",
		rotulo: "Todas"
	}
];
function Inbox() {
	const estado = useEstado();
	const catalogo = useCatalogo();
	const motor = useMotor();
	const { equipamentos } = useEscopo();
	const [filtro, setFiltro] = (0, import_react.useState)("pendente");
	const ids = new Set(equipamentos.map((e) => e.id));
	const lista = estado.acoesIA.filter((a) => !a.equipamentoId || ids.has(a.equipamentoId)).filter((a) => filtro === "todas" || a.estado === filtro);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, { children: [
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cabecalho, {
			titulo: "Inbox de ações da IA",
			descricao: "Cada recomendação declara insumos, confiança e versão da lógica. Aceitar ou rejeitar é uma decisão humana registrada na trilha de auditoria e sempre reversível.",
			acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
				tamanho: "sm",
				onClick: () => baixarCSV("acoes-ia.csv", lista.map((a) => ({
					id: a.id,
					criado_em: a.criadoEm,
					tipo: a.tipo,
					titulo: a.titulo,
					equipamento: catalogo.EQUIPAMENTOS.find((e) => e.id === a.equipamentoId)?.nome ?? "-",
					confianca: a.confianca,
					estado: a.estado,
					justificativa: a.justificativa,
					acao_sugerida: a.acaoSugerida,
					versao: a.versaoLogica
				}))),
				children: "Exportar decisões"
			})
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "mb-3 flex flex-wrap gap-1.5",
			children: FILTROS.map((f) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				onClick: () => setFiltro(f.id),
				className: `selo ${filtro === f.id ? "selo-ia" : "selo-neutro"}`,
				children: [f.rotulo, /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "numero ml-1",
					children: f.id === "todas" ? estado.acoesIA.length : estado.acoesIA.filter((a) => a.estado === f.id).length
				})]
			}, f.id))
		}),
		lista.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
			semCorpo: true,
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Vazio, {
				titulo: "Nada nesta fila",
				descricao: "Quando a IA identificar deterioração, agrupamento de incidentes ou provável falso positivo, a recomendação aparece aqui para decisão."
			})
		}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "space-y-3",
			children: lista.map((a) => {
				const eq = catalogo.EQUIPAMENTOS.find((e) => e.id === a.equipamentoId);
				return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-start justify-between gap-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "min-w-0 flex-1",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap items-center gap-2",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloIA, { texto: a.tipo.replace("_", " ") }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "selo selo-neutro",
										children: [
											"confiança ",
											Math.round(a.confianca * 100),
											"%"
										]
									}),
									a.degradado && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "selo selo-degradado",
										children: "dado degradado"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: `selo ${a.estado === "aceita" ? "selo-baixo" : a.estado === "rejeitada" ? "selo-critico" : a.estado === "ignorada" ? "selo-neutro" : "selo-moderado"}`,
										children: a.estado
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
								className: "mt-2 text-sm font-semibold",
								children: a.titulo
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "mt-1 text-xs text-muted-foreground",
								children: a.justificativa
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "mt-2 text-xs",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-medium",
										children: "Ação sugerida:"
									}),
									" ",
									a.acaoSugerida
								]
							}),
							eq && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
								to: "/equipamentos/$id",
								params: { id: eq.id },
								className: "mt-1 inline-block text-xs text-primary hover:underline",
								children: eq.nome
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", {
								className: "mt-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("summary", {
									className: "cursor-pointer text-[11px] uppercase tracking-wide text-muted-foreground",
									children: [
										"Insumos considerados (",
										a.insumos.length,
										")"
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
									className: "mt-1 space-y-0.5 text-[11px] text-muted-foreground",
									children: a.insumos.map((i, k) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: ["• ", i] }, k))
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "mt-2 flex items-center gap-1 text-[11px] text-muted-foreground",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Clock, {
										className: "size-3",
										"aria-hidden": true
									}),
									" ",
									dataHora(a.criadoEm),
									" · lógica",
									" ",
									a.versaoLogica
								]
							})
						]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex shrink-0 flex-col gap-1.5",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
								tamanho: "sm",
								variante: "primario",
								onClick: () => motor?.decidirAcaoIA(a.id, "aceita"),
								disabled: a.estado === "aceita",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, {
									className: "size-3.5",
									"aria-hidden": true
								}), " Aceitar"]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
								tamanho: "sm",
								variante: "perigo",
								onClick: () => motor?.decidirAcaoIA(a.id, "rejeitada"),
								disabled: a.estado === "rejeitada",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, {
									className: "size-3.5",
									"aria-hidden": true
								}), " Rejeitar"]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
								tamanho: "sm",
								variante: "fantasma",
								onClick: () => motor?.decidirAcaoIA(a.id, "ignorada"),
								children: "Ignorar"
							})
						]
					})]
				}) }, a.id);
			})
		})
	] });
}
//#endregion
export { Inbox as component };
