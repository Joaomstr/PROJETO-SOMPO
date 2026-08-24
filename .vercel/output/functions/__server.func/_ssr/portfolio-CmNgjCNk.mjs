import { i as __toESM } from "../_runtime.mjs";
import { n as require_react, r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { S as ShieldCheck, St as Building2, d as TrendingDown } from "../_libs/lucide-react.mjs";
import { a as Painel, i as KPI, s as baixarCSV, t as Botao } from "./comuns-B02plO_7.mjs";
import { g as Link } from "../_libs/@tanstack/react-router+[...].mjs";
import { _ as useEstado, h as useCatalogo } from "./estado-DEL90OQy.mjs";
import { a as SeloRisco } from "./selos-r0frgZRy.mjs";
import { n as Shell, t as Cabecalho } from "./layout-DOiMW8Wt.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/portfolio-CmNgjCNk.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
var brl = (v) => v.toLocaleString("pt-BR", {
	style: "currency",
	currency: "BRL",
	maximumFractionDigits: 0
});
function Portfolio() {
	const estado = useEstado();
	const catalogo = useCatalogo();
	const linhas = (0, import_react.useMemo)(() => {
		return catalogo.CLIENTES.map((c) => {
			const fazendas = catalogo.FAZENDAS.filter((f) => f.clienteId === c.id);
			const equipamentos = catalogo.EQUIPAMENTOS.filter((e) => fazendas.some((f) => f.id === e.fazendaId));
			const estados = estado.estados.filter((s) => equipamentos.some((e) => e.id === s.equipamentoId));
			return {
				cliente: c,
				fazendas,
				equipamentos,
				estados,
				valor: equipamentos.reduce((a, e) => a + e.valorSeguradoBRL, 0),
				emRisco: equipamentos.filter((e) => {
					const s = estados.find((x) => x.equipamentoId === e.id);
					return s && (s.avaliacao.faixa === "alto" || s.avaliacao.faixa === "critico");
				}).reduce((a, e) => a + e.valorSeguradoBRL, 0),
				media: estados.length ? estados.reduce((a, s) => a + s.avaliacao.score, 0) / estados.length : 0,
				areaHa: fazendas.reduce((a, f) => a + f.areaHa, 0)
			};
		});
	}, [estado.estados]);
	const totalSegurado = linhas.reduce((a, l) => a + l.valor, 0);
	const totalRisco = linhas.reduce((a, l) => a + l.emRisco, 0);
	const alertasResolvidos = estado.alertas.filter((a) => a.estado === "resolvido").length;
	const acoesAceitas = estado.acoesIA.filter((a) => a.estado === "aceita").length;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, { children: [
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cabecalho, {
			titulo: "Portfólio segurado",
			descricao: "Consolidação da exposição por cliente. Os valores de prevenção são estimativas de protótipo baseadas em dados sintéticos e servem para demonstrar o modelo de negócio, não para precificação.",
			acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
				tamanho: "sm",
				onClick: () => baixarCSV("portfolio.csv", linhas.map((l) => ({
					cliente: l.cliente.nome,
					apolice: l.cliente.apolice,
					segmento: l.cliente.segmento,
					fazendas: l.fazendas.length,
					equipamentos: l.equipamentos.length,
					area_ha: l.areaHa,
					valor_segurado_brl: l.valor,
					valor_em_risco_brl: l.emRisco,
					score_medio: l.media.toFixed(1)
				}))),
				children: "Exportar portfólio"
			})
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "grid grid-cols-2 gap-3 lg:grid-cols-4",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
					rotulo: "Valor segurado",
					valor: brl(totalSegurado),
					icone: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "size-4 text-primary" }),
					detalhe: `${catalogo.EQUIPAMENTOS.length} equipamentos`
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
					rotulo: "Exposto agora",
					valor: brl(totalRisco),
					tom: totalRisco > 0 ? "alto" : "baixo",
					detalhe: "Máquinas em risco alto ou crítico"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
					rotulo: "Alertas resolvidos",
					valor: alertasResolvidos,
					tom: "baixo",
					icone: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TrendingDown, { className: "size-4 text-risco-baixo" }),
					detalhe: "Intervenções concluídas no período"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
					rotulo: "Ações da IA aceitas",
					valor: acoesAceitas,
					tom: "ia",
					detalhe: "Recomendações incorporadas pela operação"
				})
			]
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "mt-4 space-y-3",
			children: linhas.map((l) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Painel, {
				titulo: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "flex items-center gap-2",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Building2, {
							className: "size-4 text-muted-foreground",
							"aria-hidden": true
						}),
						l.cliente.nome,
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "selo selo-neutro",
							children: l.cliente.segmento
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "numero text-[11px] text-muted-foreground",
							children: ["apólice ", l.cliente.apolice]
						})
					]
				}),
				acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "numero text-xs text-muted-foreground",
					children: ["score médio ", l.media.toFixed(1)]
				}),
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "grid grid-cols-2 gap-3 md:grid-cols-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-[11px] uppercase tracking-wide text-muted-foreground",
							children: "Valor segurado"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "numero text-sm font-semibold",
							children: brl(l.valor)
						})] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-[11px] uppercase tracking-wide text-muted-foreground",
							children: "Exposto agora"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: `numero text-sm font-semibold ${l.emRisco > 0 ? "text-risco-alto" : "text-risco-baixo"}`,
							children: brl(l.emRisco)
						})] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-[11px] uppercase tracking-wide text-muted-foreground",
							children: "Área monitorada"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "numero text-sm font-semibold",
							children: [l.areaHa.toLocaleString("pt-BR"), " ha"]
						})] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-[11px] uppercase tracking-wide text-muted-foreground",
							children: "Unidades"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "numero text-sm font-semibold",
							children: [
								l.fazendas.length,
								" fazenda(s) · ",
								l.equipamentos.length,
								" máquina(s)"
							]
						})] })
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "mt-3 overflow-x-auto border-t border-linha pt-3",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
						className: "w-full text-sm",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", {
							className: "text-left text-[11px] uppercase tracking-wide text-muted-foreground",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-1 pr-3",
									children: "Equipamento"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-1 pr-3",
									children: "Fazenda"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-1 pr-3",
									children: "Valor segurado"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-1 pr-3",
									children: "Risco"
								})
							] })
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", {
							className: "divide-y divide-linha/60",
							children: l.equipamentos.map((e) => {
								const s = l.estados.find((x) => x.equipamentoId === e.id);
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "py-1.5 pr-3",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
											to: "/equipamentos/$id",
											params: { id: e.id },
											className: "hover:underline",
											children: e.nome
										})
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "py-1.5 pr-3 text-xs text-muted-foreground",
										children: catalogo.FAZENDAS.find((f) => f.id === e.fazendaId)?.nome
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "numero py-1.5 pr-3 text-xs",
										children: brl(e.valorSeguradoBRL)
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "py-1.5 pr-3",
										children: s ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloRisco, {
											faixa: s.avaliacao.faixa,
											score: s.avaliacao.score
										}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "selo selo-neutro",
											children: "sem dado"
										})
									})
								] }, e.id);
							})
						})]
					})
				})]
			}, l.cliente.id))
		})
	] });
}
//#endregion
export { Portfolio as component };
