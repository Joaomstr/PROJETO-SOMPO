import { i as __toESM } from "../_runtime.mjs";
import { n as require_react, r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { N as Printer, it as FileText } from "../_libs/lucide-react.mjs";
import { a as Painel, c as dataHora, i as KPI, s as baixarCSV, t as Botao } from "./comuns-B02plO_7.mjs";
import { _ as useEstado, g as useEscopo, h as useCatalogo } from "./estado-DEL90OQy.mjs";
import { n as Shell, t as Cabecalho } from "./layout-DOiMW8Wt.mjs";
import { r as GraficoHistoricoScore } from "./graficos-BMDbRYet.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/relatorios-DcBmwqMN.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function Relatorios() {
	const estado = useEstado();
	const catalogo = useCatalogo();
	const { equipamentos } = useEscopo();
	const [periodo, setPeriodo] = (0, import_react.useState)("24h");
	const corte = periodo === "24h" ? 24 * 36e5 : periodo === "7d" ? 168 * 36e5 : Infinity;
	const dentro = (iso) => Date.now() - new Date(iso).getTime() <= corte;
	const ids = new Set(equipamentos.map((e) => e.id));
	const alertas = estado.alertas.filter((a) => ids.has(a.equipamentoId) && dentro(a.criadoEm));
	const acoes = estado.acoesIA.filter((a) => dentro(a.criadoEm));
	const trilha = estado.auditoria.filter((r) => dentro(r.em));
	const estados = estado.estados.filter((e) => ids.has(e.equipamentoId));
	const serie = (0, import_react.useMemo)(() => {
		const pontos = /* @__PURE__ */ new Map();
		for (const e of estados) for (const h of e.historicoScore) {
			const chave = h.em.slice(0, 16);
			const p = pontos.get(chave) ?? {
				soma: 0,
				n: 0
			};
			pontos.set(chave, {
				soma: p.soma + h.score,
				n: p.n + 1
			});
		}
		return [...pontos.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-40).map(([em, v]) => ({
			em,
			score: Number((v.soma / v.n).toFixed(1))
		}));
	}, [estados]);
	const porSeveridade = [
		"critico",
		"alto",
		"atencao",
		"info"
	].map((s) => ({
		s,
		n: alertas.filter((a) => a.severidade === s).length
	}));
	const falsosPositivos = alertas.filter((a) => a.classificacao === "falso_positivo").length;
	const procedentes = alertas.filter((a) => a.classificacao === "procedente").length;
	const precisao = procedentes + falsosPositivos > 0 ? Math.round(procedentes / (procedentes + falsosPositivos) * 100) : 0;
	const degradados = estados.filter((e) => e.avaliacao.degradado).length;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, { children: [
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cabecalho, {
			titulo: "Relatórios",
			descricao: "Consolidação do período selecionado a partir da trilha de auditoria. Nenhum número é recalculado fora da trilha: o relatório é reprodutível.",
			acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "flex gap-1",
				children: [
					"24h",
					"7d",
					"tudo"
				].map((p) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					onClick: () => setPeriodo(p),
					className: `selo ${periodo === p ? "selo-ia" : "selo-neutro"}`,
					children: p
				}, p))
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
				tamanho: "sm",
				onClick: () => window.print(),
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Printer, {
					className: "size-3.5",
					"aria-hidden": true
				}), " Imprimir / PDF"]
			})] })
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "grid grid-cols-2 gap-3 lg:grid-cols-4",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
					rotulo: "Alertas no período",
					valor: alertas.length,
					icone: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FileText, { className: "size-4 text-muted-foreground" })
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
					rotulo: "Precisão dos alertas",
					valor: precisao,
					sufixo: "%",
					tom: precisao >= 70 ? "baixo" : "moderado",
					detalhe: `${procedentes} procedentes · ${falsosPositivos} falsos positivos`
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
					rotulo: "Ações da IA",
					valor: acoes.length,
					tom: "ia",
					detalhe: `${acoes.filter((a) => a.estado === "aceita").length} aceitas`
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
					rotulo: "Avaliações degradadas",
					valor: degradados,
					tom: degradados ? "moderado" : "baixo",
					detalhe: "Fonte ambiental indisponível ou expirada"
				})
			]
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mt-4 grid grid-cols-1 gap-3 lg:grid-cols-3",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
				titulo: "Score médio da frota",
				className: "lg:col-span-2",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(GraficoHistoricoScore, { dados: serie })
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
				titulo: "Alertas por severidade",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
					className: "space-y-2",
					children: porSeveridade.map(({ s, n }) => {
						const total = alertas.length || 1;
						return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between text-xs",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "capitalize",
								children: s
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "numero",
								children: n
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "mt-1 h-1.5 overflow-hidden rounded bg-muted",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: `h-full ${s === "critico" ? "bg-risco-critico" : s === "alto" ? "bg-risco-alto" : s === "atencao" ? "bg-risco-moderado" : "bg-risco-baixo"}`,
								style: { width: `${n / total * 100}%` }
							})
						})] }, s);
					})
				})
			})]
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
				titulo: "Relatório de exposição por equipamento",
				acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
					tamanho: "sm",
					onClick: () => baixarCSV(`exposicao-${periodo}.csv`, estados.map((e) => ({
						equipamento: catalogo.EQUIPAMENTOS.find((x) => x.id === e.equipamentoId)?.nome,
						score: e.avaliacao.score,
						faixa: e.avaliacao.faixa,
						tendencia: e.tendencia,
						online: e.online,
						ultimo_contato: e.ultimoContato,
						driver_principal: e.avaliacao.drivers[0]?.rotulo ?? "",
						recomendacao: e.avaliacao.recomendacao.acao,
						modelo: e.avaliacao.versaoModelo,
						degradado: e.avaliacao.degradado
					}))),
					children: "CSV"
				}),
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "text-xs text-muted-foreground",
					children: [
						estados.length,
						" equipamento(s) no escopo. Score médio",
						" ",
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "numero",
							children: estados.length ? (estados.reduce((a, e) => a + e.avaliacao.score, 0) / estados.length).toFixed(1) : "0"
						}),
						", sendo ",
						estados.filter((e) => e.avaliacao.faixa === "critico").length,
						" em faixa crítica."
					]
				})
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
				titulo: "Relatório de conformidade e auditoria",
				acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
					tamanho: "sm",
					onClick: () => baixarCSV(`auditoria-${periodo}.csv`, trilha.map((r) => ({
						em: r.em,
						tipo: r.tipo,
						ator: r.ator,
						perfil: r.perfil,
						entidade: r.entidade,
						entidade_id: r.entidadeId,
						resumo: r.resumo,
						origem: r.origem,
						dados_sinteticos: r.dadosSinteticos,
						chave: r.chave
					}))),
					children: "CSV"
				}),
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "text-xs text-muted-foreground",
					children: [
						trilha.length,
						" registro(s) de auditoria no período, dos quais",
						" ",
						trilha.filter((r) => r.dadosSinteticos).length,
						" marcados como originados de dados sintéticos. Último registro em ",
						trilha[0] ? dataHora(trilha[0].em) : "—",
						"."
					]
				})
			})]
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
			className: "mt-4 text-[11px] text-muted-foreground",
			children: [
				"Documento gerado em ",
				dataHora((/* @__PURE__ */ new Date()).toISOString()),
				" · protótipo acadêmico · não constitui laudo técnico nem estimativa atuarial."
			]
		})
	] });
}
//#endregion
export { Relatorios as component };
