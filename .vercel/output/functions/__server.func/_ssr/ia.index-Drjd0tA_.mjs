import { i as __toESM } from "../_runtime.mjs";
import { n as require_react, r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { T as Send, _ as Sparkles, nt as Gauge, u as TrendingUp, wt as Bot } from "../_libs/lucide-react.mjs";
import { a as Painel, c as dataHora, i as KPI, o as Vazio, s as baixarCSV, t as Botao } from "./comuns-B02plO_7.mjs";
import { g as Link } from "../_libs/@tanstack/react-router+[...].mjs";
import { _ as useEstado, f as priorizar, g as useEscopo, h as useCatalogo } from "./estado-DEL90OQy.mjs";
import { a as SeloRisco, n as SeloIA, t as SeloDegradado } from "./selos-r0frgZRy.mjs";
import { n as Shell, t as Cabecalho } from "./layout-DOiMW8Wt.mjs";
import { t as RailIA } from "./rail-ia-Dq8MUarw.mjs";
import { n as perguntarIA } from "./ia.functions-B__cclZE.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/ia.index-Drjd0tA_.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function PainelIA() {
	const estado = useEstado();
	const catalogo = useCatalogo();
	const { equipamentos } = useEscopo();
	const [pergunta, setPergunta] = (0, import_react.useState)("");
	const [resposta, setResposta] = (0, import_react.useState)(null);
	const [perguntando, setPerguntando] = (0, import_react.useState)(false);
	const ids = new Set(equipamentos.map((e) => e.id));
	const estados = estado.estados.filter((e) => ids.has(e.equipamentoId));
	const alertas = estado.alertas.filter((a) => ids.has(a.equipamentoId));
	const ranking = (0, import_react.useMemo)(() => priorizar(estados, equipamentos, alertas), [
		estados,
		equipamentos,
		alertas
	]);
	const resumo = estado.resumoIA;
	const perguntar = async () => {
		if (!pergunta.trim()) return;
		setPerguntando(true);
		try {
			const contexto = `${resumo ? `Resumo: ${resumo.titulo}. ${resumo.executivo} ${resumo.tecnico}` : "Sem resumo ainda."}\nRanking de prioridade (top 8): ${ranking.slice(0, 8).map((r, i) => {
				const nome = catalogo.EQUIPAMENTOS.find((e) => e.id === r.equipamentoId)?.nome ?? r.equipamentoId;
				return `${i + 1}. ${nome} (prioridade ${r.prioridade}, tendência ${r.tendencia})`;
			}).join("; ")}`;
			setResposta(await perguntarIA({ data: {
				pergunta: pergunta.trim(),
				contextoOperacional: contexto
			} }));
		} finally {
			setPerguntando(false);
		}
	};
	const pendentes = estado.acoesIA.filter((a) => a.estado === "pendente").length;
	const decididas = estado.acoesIA.filter((a) => a.estado !== "pendente");
	const aceitacao = decididas.length ? Math.round(decididas.filter((a) => a.estado === "aceita").length / decididas.length * 100) : 0;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, {
		rail: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RailIA, {}),
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cabecalho, {
				titulo: "Painel da inteligência artificial",
				descricao: "Toda saída da IA é determinística, versionada e auditável. O ranking abaixo combina score, tendência, alertas abertos, valor segurado e estado de conexão.",
				acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloIA, { texto: resumo?.versaoLogica ?? "lógica IA" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
					tamanho: "sm",
					onClick: () => baixarCSV("priorizacao-ia.csv", ranking.map((r, i) => ({
						posicao: i + 1,
						equipamento: catalogo.EQUIPAMENTOS.find((e) => e.id === r.equipamentoId)?.nome,
						prioridade: r.prioridade,
						tendencia: r.tendencia,
						confianca: r.confianca,
						degradado: r.degradado,
						motivo: r.motivo
					}))),
					children: "Exportar ranking"
				})] })
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-2 gap-3 lg:grid-cols-4",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
						rotulo: "Ações pendentes",
						valor: pendentes,
						tom: "ia",
						icone: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Bot, { className: "size-4 text-ia" }),
						detalhe: "Aguardando decisão humana"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
						rotulo: "Taxa de aceitação",
						valor: aceitacao,
						sufixo: "%",
						detalhe: `${decididas.length} decisão(ões) registrada(s)`
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
						rotulo: "Confiança média",
						valor: resumo ? Math.round(resumo.confianca * 100) : 0,
						sufixo: "%",
						icone: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Gauge, { className: "size-4 text-muted-foreground" })
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
						rotulo: "Em deterioração",
						valor: estados.filter((e) => e.tendencia === "piorando").length,
						tom: "alto",
						icone: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TrendingUp, { className: "size-4 text-risco-alto" }),
						detalhe: "Detectado antes do limiar crítico"
					})
				]
			}),
			resumo && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-4 grid grid-cols-1 gap-3 lg:grid-cols-3",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
						titulo: "Leitura executiva",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-sm leading-relaxed text-muted-foreground",
							children: resumo.executivo
						})
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
						titulo: "Leitura operacional",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-sm leading-relaxed text-muted-foreground",
							children: resumo.operacional
						})
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
						titulo: "Leitura técnica",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-sm leading-relaxed text-muted-foreground",
							children: resumo.tecnico
						})
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "mt-4",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Painel, {
					titulo: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "flex items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, {
							className: "size-4 text-ia",
							"aria-hidden": true
						}), " Perguntar à IA"]
					}),
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mb-2 text-xs text-muted-foreground",
							children: "Pergunta livre respondida com o estado operacional atual como contexto (não com dados externos). Precisa de um provedor de IA configurado em /configuracoes — sem ele, mostra o motivo aqui mesmo."
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-end gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
								value: pergunta,
								onChange: (e) => setPergunta(e.target.value),
								rows: 2,
								placeholder: "ex.: qual equipamento merece atenção primeiro e por quê?",
								className: "min-w-[240px] flex-1 rounded-md border border-input bg-superficie px-3 py-2 text-sm"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
								variante: "ia",
								onClick: () => void perguntar(),
								disabled: perguntando || !pergunta.trim(),
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Send, {
										className: "size-3.5",
										"aria-hidden": true
									}),
									" ",
									perguntando ? "Perguntando…" : "Perguntar"
								]
							})]
						}),
						resposta && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "mt-3 rounded-md border border-linha bg-superficie-alta p-3",
							children: resposta.real ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-sm leading-relaxed",
								children: resposta.texto
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "mt-2 text-[11px] text-ia",
								children: [
									"Gerado por ",
									resposta.provedor,
									" (",
									resposta.modelo,
									")"
								]
							})] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "text-xs text-muted-foreground",
								children: ["Sem resposta de IA real: ", resposta.motivoFallback]
							})
						})
					]
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "mt-4",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
					titulo: "Ranking de priorização",
					semCorpo: true,
					acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
						to: "/ia/inbox",
						className: "selo selo-ia",
						children: "Inbox de ações"
					}),
					children: ranking.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Vazio, {
						titulo: "Sem equipamentos no escopo",
						descricao: "Selecione outra unidade para ver a priorização."
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "overflow-x-auto",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
							className: "w-full text-sm",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", {
								className: "border-b border-linha text-left text-[11px] uppercase tracking-wide text-muted-foreground",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "px-3 py-2",
										children: "#"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "px-3 py-2",
										children: "Equipamento"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "px-3 py-2",
										children: "Prioridade"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "px-3 py-2",
										children: "Risco"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "px-3 py-2",
										children: "Tendência"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "px-3 py-2",
										children: "Confiança"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
										className: "px-3 py-2",
										children: "Por que"
									})
								] })
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", {
								className: "divide-y divide-linha/60",
								children: ranking.map((r, i) => {
									const eq = catalogo.EQUIPAMENTOS.find((e) => e.id === r.equipamentoId);
									const st = estados.find((e) => e.equipamentoId === r.equipamentoId);
									return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
										className: "hover:bg-superficie-alta/60",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
												className: "numero px-3 py-2 text-muted-foreground",
												children: i + 1
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
												className: "px-3 py-2",
												children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
													to: "/equipamentos/$id",
													params: { id: r.equipamentoId },
													className: "font-medium hover:underline",
													children: eq?.nome ?? r.equipamentoId
												})
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
												className: "numero px-3 py-2 font-semibold",
												children: r.prioridade
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
												className: "px-3 py-2",
												children: st && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloRisco, {
													faixa: st.avaliacao.faixa,
													score: st.avaliacao.score
												})
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
												className: "px-3 py-2",
												children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: `selo ${r.tendencia === "piorando" ? "selo-alto" : r.tendencia === "melhorando" ? "selo-baixo" : "selo-neutro"}`,
													children: r.tendencia
												})
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
												className: "numero px-3 py-2",
												children: [Math.round(r.confianca * 100), "%"]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
												className: "max-w-md px-3 py-2 text-xs text-muted-foreground",
												children: [r.motivo, r.degradado && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "ml-2 inline-block",
													children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloDegradado, { motivo: "Fonte ambiental degradada" })
												})]
											})
										]
									}, r.equipamentoId);
								})
							})]
						})
					})
				})
			}),
			resumo && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "mt-3 text-[11px] text-muted-foreground",
				children: [
					"Resumo gerado em ",
					dataHora(resumo.em),
					" · lógica ",
					resumo.versaoLogica,
					" · dados sintéticos no modo simulado."
				]
			})
		]
	});
}
//#endregion
export { PainelIA as component };
