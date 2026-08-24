import { i as __toESM } from "../_runtime.mjs";
import { n as require_react, r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { st as Download } from "../_libs/lucide-react.mjs";
import { a as Painel, c as dataHora, l as tempoRelativo, o as Vazio, s as baixarCSV, t as Botao } from "./comuns-B02plO_7.mjs";
import { g as Link, v as useNavigate } from "../_libs/@tanstack/react-router+[...].mjs";
import { _ as useEstado, g as useEscopo, h as useCatalogo, v as useMotor } from "./estado-DEL90OQy.mjs";
import { i as SeloOrigem, o as SeloSeveridade, t as SeloDegradado } from "./selos-r0frgZRy.mjs";
import { n as Shell, t as Cabecalho } from "./layout-DOiMW8Wt.mjs";
import { t as RailIA } from "./rail-ia-Dq8MUarw.mjs";
import { t as Route } from "./alertas.index-CIXraSkI.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/alertas.index-BaKcNdpI.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function Alertas() {
	const estado = useEstado();
	const motor = useMotor();
	const catalogo = useCatalogo();
	const { permitidas, equipamentos } = useEscopo();
	const navigate = useNavigate({ from: "/alertas/" });
	const filtros = Route.useSearch();
	const idsEscopo = (0, import_react.useMemo)(() => new Set(equipamentos.map((e) => e.id)), [equipamentos]);
	const fazendasPermitidas = (0, import_react.useMemo)(() => new Set(permitidas), [permitidas]);
	const lista = estado.alertas.filter((a) => !a.equipamentoId || idsEscopo.has(a.equipamentoId) || !a.fazendaId).filter((a) => !a.fazendaId || fazendasPermitidas.size === 0 || fazendasPermitidas.has(a.fazendaId)).filter((a) => !filtros.severidade || a.severidade === filtros.severidade).filter((a) => !filtros.estado || a.estado === filtros.estado).filter((a) => !filtros.fazenda || a.fazendaId === filtros.fazenda).filter((a) => {
		if (!filtros.q) return true;
		const eq = equipamentos.find((e) => e.id === a.equipamentoId);
		return `${a.titulo} ${a.contexto} ${eq?.nome ?? ""}`.toLowerCase().includes(filtros.q.toLowerCase());
	});
	const atualizar = (patch) => void navigate({ search: (prev) => ({
		...prev,
		...patch
	}) });
	const grupos = /* @__PURE__ */ new Map();
	if (estado.politicas.agruparAlertas) for (const a of lista) {
		const chave = `${a.fazendaId}::${a.severidade}`;
		grupos.set(chave, [...grupos.get(chave) ?? [], a]);
	}
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, {
		rail: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RailIA, {}),
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cabecalho, {
				titulo: "Centro de alertas",
				descricao: "Alertas abertos pela ingestão de telemetria, em tempo real. Filtros são refletidos na URL e podem ser compartilhados com a equipe.",
				acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
					tamanho: "sm",
					disabled: lista.length === 0,
					onClick: () => baixarCSV("alertas.csv", lista.map((a) => ({
						id: a.id,
						equipamento: equipamentos.find((e) => e.id === a.equipamentoId)?.nome ?? "",
						severidade: a.severidade,
						estado: a.estado,
						criado_em: a.criadoEm,
						titulo: a.titulo,
						contexto: a.contexto,
						recomendacao: a.recomendacao,
						origem: a.origem,
						degradado: a.degradado
					}))),
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "size-3.5" }), " Exportar CSV"]
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mb-3 flex flex-wrap items-center gap-2",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						value: filtros.q ?? "",
						onChange: (e) => atualizar({ q: e.target.value || void 0 }),
						placeholder: "Buscar por equipamento, título ou contexto",
						className: "h-8 min-w-[260px] flex-1 rounded-md border border-input bg-superficie px-3 text-xs",
						"aria-label": "Buscar alertas"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
						value: filtros.severidade ?? "",
						onChange: (e) => atualizar({ severidade: e.target.value || void 0 }),
						className: "h-8 rounded-md border border-input bg-superficie px-2 text-xs",
						"aria-label": "Filtrar por severidade",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: "",
								children: "Todas as severidades"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: "critico",
								children: "Crítico"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: "alto",
								children: "Alto"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: "atencao",
								children: "Atenção"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: "info",
								children: "Informativo"
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
						value: filtros.estado ?? "",
						onChange: (e) => atualizar({ estado: e.target.value || void 0 }),
						className: "h-8 rounded-md border border-input bg-superficie px-2 text-xs",
						"aria-label": "Filtrar por estado",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: "",
								children: "Todos os estados"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: "novo",
								children: "Novo"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: "reconhecido",
								children: "Reconhecido"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: "em_tratativa",
								children: "Em tratativa"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: "resolvido",
								children: "Resolvido"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: "descartado",
								children: "Descartado"
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
						value: filtros.fazenda ?? "",
						onChange: (e) => atualizar({ fazenda: e.target.value || void 0 }),
						className: "h-8 rounded-md border border-input bg-superficie px-2 text-xs",
						"aria-label": "Filtrar por fazenda",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
							value: "",
							children: "Todas as unidades"
						}), catalogo.FAZENDAS.filter((f) => permitidas.includes(f.id)).map((f) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
							value: f.id,
							children: f.nome
						}, f.id))]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "numero selo selo-neutro",
						children: [lista.length, " alerta(s)"]
					})
				]
			}),
			estado.politicas.agruparAlertas && grupos.size > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
				titulo: "Agrupamento por unidade e severidade",
				className: "mb-4",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "flex flex-wrap gap-2",
					children: [...grupos.entries()].map(([chave, itens]) => {
						const [fid, sev] = chave.split("::");
						return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "selo selo-neutro",
							children: [
								catalogo.FAZENDAS.find((f) => f.id === fid)?.nome ?? "sem unidade",
								" · ",
								sev,
								" ·",
								" ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "numero",
									children: itens.length
								})
							]
						}, chave);
					})
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
				titulo: "Alertas",
				semCorpo: true,
				children: lista.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Vazio, {
					titulo: estado.alertas.length ? "Nenhum alerta corresponde aos filtros" : "Nenhum alerta aberto",
					descricao: estado.alertas.length ? "Ajuste a busca ou limpe os filtros." : "Assim que um rastreador provisionado enviar telemetria de risco alto ou crítico, o alerta aparece aqui — em tempo real, sem recarregar a página.",
					acao: estado.alertas.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
						tamanho: "sm",
						onClick: () => void navigate({ search: {} }),
						children: "Limpar filtros"
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
						to: "/provisionamento",
						className: "selo selo-neutro",
						children: "Provisionar rastreador"
					})
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "overflow-x-auto",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
						className: "tabela",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Severidade" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Alerta" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Equipamento" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Contexto" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Recomendação" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Criado" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Origem" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Estado" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Ações" })
						] }) }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", { children: lista.map((a) => {
							const eq = equipamentos.find((e) => e.id === a.equipamentoId);
							return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
								className: a.degradado ? "faixa-simulada" : void 0,
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloSeveridade, { s: a.severidade }) }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
										className: "max-w-[260px]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
											to: "/alertas/$id",
											params: { id: a.id },
											className: "text-primary underline-offset-4 hover:underline",
											children: a.titulo
										}), a.degradado && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "mt-1",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloDegradado, {})
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: eq?.nome ?? a.equipamentoId ?? "—" }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "max-w-[320px] truncate text-muted-foreground",
										title: a.contexto,
										children: a.contexto
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "max-w-[220px] truncate",
										children: a.recomendacao
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "whitespace-nowrap text-muted-foreground",
										title: dataHora(a.criadoEm),
										children: tempoRelativo(a.criadoEm)
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloOrigem, { origem: a.origem }) }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "selo selo-neutro",
										children: a.estado
									}) }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex gap-1",
										children: [a.estado === "novo" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
											tamanho: "sm",
											onClick: () => void motor?.atualizarAlerta(a.id, { estado: "reconhecido" }, "Alerta reconhecido"),
											children: "Reconhecer"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
											tamanho: "sm",
											variante: "fantasma",
											onClick: () => void motor?.atualizarAlerta(a.id, {
												estado: "descartado",
												classificacao: "falso_positivo"
											}, "Classificado como falso positivo"),
											children: "Falso positivo"
										})]
									}) })
								]
							}, a.id);
						}) })]
					})
				})
			})
		]
	});
}
//#endregion
export { Alertas as component };
