import { r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { Q as Layers, bt as Check, n as X, u as TrendingUp, x as ShieldQuestionMark } from "../_libs/lucide-react.mjs";
import { a as Painel, l as tempoRelativo, o as Vazio, t as Botao } from "./comuns-B02plO_7.mjs";
import { g as Link } from "../_libs/@tanstack/react-router+[...].mjs";
import { _ as useEstado, g as useEscopo, v as useMotor } from "./estado-DEL90OQy.mjs";
import { t as SeloDegradado } from "./selos-r0frgZRy.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/rail-ia-Dq8MUarw.js
var import_jsx_runtime = require_jsx_runtime();
var ICONE = {
	priorizacao: Layers,
	deterioracao: TrendingUp,
	agrupamento: Layers,
	recomendacao: Check,
	falso_positivo: ShieldQuestionMark,
	resumo: Layers
};
/** Rail lateral direito: insight da IA, resumo e ações sugeridas (US-I1..I5). */
function RailIA({ equipamentoId, limite = 6 }) {
	const estado = useEstado();
	const motor = useMotor();
	const { equipamentos } = useEscopo();
	const idsEscopo = new Set(equipamentos.map((e) => e.id));
	const acoes = estado.acoesIA.filter((a) => equipamentoId ? a.equipamentoId === equipamentoId : !a.equipamentoId || idsEscopo.has(a.equipamentoId)).filter((a) => a.estado === "pendente").slice(0, limite);
	const resumo = estado.resumoIA;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
		titulo: "O que merece atenção agora",
		children: resumo ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "text-sm font-medium",
				children: resumo.titulo
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-2 text-xs leading-relaxed text-muted-foreground",
				children: resumo.operacional
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-3 flex flex-wrap gap-1.5",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "selo selo-neutro",
						children: [
							"confiança ",
							(resumo.confianca * 100).toFixed(0),
							"%"
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "selo selo-neutro numero",
						children: resumo.versaoLogica
					}),
					resumo.degradado && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloDegradado, { motivo: "Parte das avaliações usa fonte ambiental degradada" })
				]
			}),
			resumo.destaques.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
				className: "mt-3 space-y-1 border-t border-linha pt-3 text-[11px] text-muted-foreground",
				children: resumo.destaques.slice(0, 6).map((d, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
					className: "truncate",
					children: ["• ", d]
				}, i))
			})
		] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "text-xs text-muted-foreground",
			children: "Aguardando o primeiro ciclo de telemetria."
		})
	}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
		titulo: "Ações sugeridas",
		semCorpo: true,
		acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
			to: "/ia/inbox",
			className: "selo selo-ia",
			children: "Abrir inbox"
		}),
		children: acoes.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Vazio, {
			titulo: "Nenhuma ação pendente",
			descricao: "A IA não identificou intervenção necessária neste escopo. Ações já decididas ficam registradas na auditoria."
		}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "divide-y divide-linha/60",
			children: acoes.map((a) => {
				const Icone = ICONE[a.tipo];
				const eq = equipamentos.find((x) => x.id === a.equipamentoId);
				return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("article", {
					className: "px-3 py-2.5",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-start gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icone, {
							className: "mt-0.5 size-3.5 shrink-0 text-ia",
							"aria-hidden": true
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "min-w-0",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-xs font-medium leading-snug",
									children: a.titulo
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "mt-1 text-[11px] leading-relaxed text-muted-foreground",
									children: a.justificativa
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "mt-1 text-[11px] text-ia",
									children: a.acaoSugerida
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mt-1.5 flex flex-wrap items-center gap-1.5",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "selo selo-neutro",
											children: [
												"conf. ",
												(a.confianca * 100).toFixed(0),
												"%"
											]
										}),
										eq && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "selo selo-neutro",
											children: eq.nome
										}),
										a.degradado && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloDegradado, {})
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mt-2 flex gap-1.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
										tamanho: "sm",
										variante: "ia",
										onClick: () => motor?.decidirAcaoIA(a.id, "aceita"),
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "size-3" }), " Aceitar"]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
										tamanho: "sm",
										variante: "fantasma",
										onClick: () => motor?.decidirAcaoIA(a.id, "rejeitada"),
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "size-3" }), " Rejeitar"]
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "mt-1 text-[10px] text-muted-foreground",
									children: [tempoRelativo(a.criadoEm), " · decisão registrada em auditoria"]
								})
							]
						})]
					})
				}, a.id);
			})
		})
	})] });
}
//#endregion
export { RailIA as t };
