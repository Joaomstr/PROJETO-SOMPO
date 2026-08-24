import { i as __toESM } from "../_runtime.mjs";
import { n as require_react, r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { a as Painel, c as dataHora, o as Vazio, s as baixarCSV, t as Botao } from "./comuns-B02plO_7.mjs";
import { _ as useEstado } from "./estado-DEL90OQy.mjs";
import { i as SeloOrigem } from "./selos-r0frgZRy.mjs";
import { n as Shell, t as Cabecalho } from "./layout-DOiMW8Wt.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/auditoria-Bia7isaP.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
var TIPOS = [
	"todos",
	"inferencia",
	"alerta",
	"acao_ia",
	"acao_usuario",
	"config",
	"simulacao",
	"ingestao"
];
function Auditoria() {
	const estado = useEstado();
	const [tipo, setTipo] = (0, import_react.useState)("todos");
	const [q, setQ] = (0, import_react.useState)("");
	const [aberto, setAberto] = (0, import_react.useState)(null);
	const lista = estado.auditoria.filter((r) => tipo === "todos" || r.tipo === tipo).filter((r) => !q || `${r.resumo} ${r.entidadeId} ${r.ator}`.toLowerCase().includes(q.toLowerCase())).slice(0, 400);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, { children: [
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cabecalho, {
			titulo: "Trilha de auditoria",
			descricao: "Cada linha é idempotente: o mesmo evento nunca gera dois registros. Insumos e saídas ficam disponíveis para reconstrução da decisão, exigência do requisito de rastreabilidade do desafio.",
			acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
				tamanho: "sm",
				onClick: () => baixarCSV("auditoria.csv", lista.map((r) => ({
					em: r.em,
					ator: r.ator,
					perfil: r.perfil,
					tipo: r.tipo,
					entidade: r.entidade,
					entidade_id: r.entidadeId,
					resumo: r.resumo,
					origem: r.origem,
					dados_sinteticos: r.dadosSinteticos,
					versao_modelo: r.versaoModelo ?? "",
					chave: r.chave
				}))),
				children: "Exportar trilha"
			})
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "flex flex-wrap items-center gap-2",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
				value: q,
				onChange: (e) => setQ(e.target.value),
				placeholder: "Buscar por resumo, entidade ou ator",
				className: "h-8 min-w-56 flex-1 rounded-md border border-input bg-superficie px-2 text-xs"
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "flex flex-wrap gap-1",
				children: TIPOS.map((t) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					onClick: () => setTipo(t),
					className: `selo ${tipo === t ? "selo-ia" : "selo-neutro"}`,
					children: t.replace("_", " ")
				}, t))
			})]
		}) }),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "mt-3",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
				semCorpo: true,
				children: lista.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Vazio, {
					titulo: "Nenhum registro",
					descricao: "Ajuste os filtros ou aguarde o próximo ciclo de inferência."
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "overflow-x-auto",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
						className: "w-full text-sm",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", {
							className: "border-b border-linha text-left text-[11px] uppercase tracking-wide text-muted-foreground",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									children: "Quando"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									children: "Tipo"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									children: "Ator"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									children: "Resumo"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									children: "Origem"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { className: "px-3 py-2" })
							] })
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", {
							className: "divide-y divide-linha/60",
							children: lista.map((r) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_react.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
								className: "hover:bg-superficie-alta/60",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "numero whitespace-nowrap px-3 py-2 text-xs text-muted-foreground",
										children: dataHora(r.em)
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "px-3 py-2",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "selo selo-neutro",
											children: r.tipo.replace("_", " ")
										})
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
										className: "px-3 py-2 text-xs",
										children: [
											r.ator,
											" ",
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
												className: "text-muted-foreground",
												children: [
													"(",
													r.perfil,
													")"
												]
											})
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "max-w-md px-3 py-2 text-xs",
										children: r.resumo
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "px-3 py-2",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloOrigem, { origem: r.origem })
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "px-3 py-2 text-right",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
											tamanho: "sm",
											variante: "fantasma",
											onClick: () => setAberto(aberto === r.id ? null : r.id),
											children: aberto === r.id ? "Fechar" : "Detalhes"
										})
									})
								]
							}), aberto === r.id && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tr", {
								className: "bg-superficie",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
									colSpan: 6,
									className: "px-3 py-3",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dl", {
										className: "grid grid-cols-1 gap-3 text-xs md:grid-cols-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", {
											className: "mb-1 uppercase tracking-wide text-muted-foreground",
											children: "Insumos"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("pre", {
											className: "numero max-h-52 overflow-auto rounded border border-linha bg-background p-2 text-[11px]",
											children: JSON.stringify(r.insumos ?? {}, null, 2)
										})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", {
											className: "mb-1 uppercase tracking-wide text-muted-foreground",
											children: "Saídas"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("pre", {
											className: "numero max-h-52 overflow-auto rounded border border-linha bg-background p-2 text-[11px]",
											children: JSON.stringify(r.saidas ?? {}, null, 2)
										})] })]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
										className: "mt-2 text-[11px] text-muted-foreground",
										children: [
											"Entidade ",
											r.entidade,
											":",
											r.entidadeId,
											" · modelo",
											" ",
											r.versaoModelo ?? "n/a",
											" · chave de idempotência",
											" ",
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "numero",
												children: r.chave
											})
										]
									})]
								})
							})] }, r.id))
						})]
					})
				})
			})
		})
	] });
}
//#endregion
export { Auditoria as component };
