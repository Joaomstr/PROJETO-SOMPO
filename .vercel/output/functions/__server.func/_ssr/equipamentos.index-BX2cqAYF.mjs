import { i as __toESM } from "../_runtime.mjs";
import { n as require_react, r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { st as Download } from "../_libs/lucide-react.mjs";
import { a as Painel, l as tempoRelativo, o as Vazio, s as baixarCSV, t as Botao } from "./comuns-B02plO_7.mjs";
import { g as Link, v as useNavigate } from "../_libs/@tanstack/react-router+[...].mjs";
import { _ as useEstado, h as useCatalogo } from "./estado-DEL90OQy.mjs";
import { a as SeloRisco, r as SeloOnline, s as SeloSimulado } from "./selos-r0frgZRy.mjs";
import { n as Shell, t as Cabecalho } from "./layout-DOiMW8Wt.mjs";
import { i as MiniLinha } from "./graficos-BMDbRYet.mjs";
import { t as Route } from "./equipamentos.index-B4IG527t.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/equipamentos.index-BX2cqAYF.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function Equipamentos() {
	const estado = useEstado();
	const catalogo = useCatalogo();
	const navigate = useNavigate({ from: "/equipamentos/" });
	const f = Route.useSearch();
	const permitidas = estado.sessao?.usuario.fazendasPermitidas ?? [];
	const linhas = (0, import_react.useMemo)(() => {
		return catalogo.EQUIPAMENTOS.filter((e) => permitidas.includes(e.fazendaId)).filter((e) => !f.fazenda || e.fazendaId === f.fazenda).filter((e) => !f.q || `${e.nome} ${e.modelo} ${e.condutor}`.toLowerCase().includes(f.q.toLowerCase())).map((e) => ({
			eq: e,
			est: estado.estados.find((s) => s.equipamentoId === e.id)
		})).filter((l) => !f.faixa || l.est?.avaliacao.faixa === f.faixa).sort((a, b) => (b.est?.avaliacao.score ?? 0) - (a.est?.avaliacao.score ?? 0));
	}, [
		estado.estados,
		f.fazenda,
		f.q,
		f.faixa,
		permitidas
	]);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, { children: [
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cabecalho, {
			titulo: "Equipamentos monitorados",
			descricao: "Inventário da frota segurada com risco atual, tendência das últimas leituras e saúde do rastreador ESP32.",
			acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloSimulado, {}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
				tamanho: "sm",
				onClick: () => baixarCSV("equipamentos.csv", linhas.map(({ eq, est }) => ({
					id: eq.id,
					nome: eq.nome,
					tipo: eq.tipo,
					modelo: eq.modelo,
					condutor: eq.condutor,
					valor_segurado: eq.valorSeguradoBRL,
					score: est?.avaliacao.score,
					faixa: est?.avaliacao.faixa,
					online: est?.online,
					ultimo_contato: est?.ultimoContato
				}))),
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "size-3.5" }), " Exportar CSV"]
			})] })
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mb-3 flex flex-wrap gap-2",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
					value: f.q ?? "",
					onChange: (e) => void navigate({ search: (p) => ({
						...p,
						q: e.target.value || void 0
					}) }),
					placeholder: "Buscar por nome, modelo ou condutor",
					"aria-label": "Buscar equipamentos",
					className: "h-8 min-w-[260px] flex-1 rounded-md border border-input bg-superficie px-3 text-xs"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
					value: f.faixa ?? "",
					onChange: (e) => void navigate({ search: (p) => ({
						...p,
						faixa: e.target.value || void 0
					}) }),
					"aria-label": "Filtrar por faixa de risco",
					className: "h-8 rounded-md border border-input bg-superficie px-2 text-xs",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
							value: "",
							children: "Todas as faixas"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
							value: "baixo",
							children: "Baixo"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
							value: "moderado",
							children: "Moderado"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
							value: "alto",
							children: "Alto"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
							value: "critico",
							children: "Crítico"
						})
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
					value: f.fazenda ?? "",
					onChange: (e) => void navigate({ search: (p) => ({
						...p,
						fazenda: e.target.value || void 0
					}) }),
					"aria-label": "Filtrar por unidade",
					className: "h-8 rounded-md border border-input bg-superficie px-2 text-xs",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
						value: "",
						children: "Todas as unidades"
					}), catalogo.FAZENDAS.filter((x) => permitidas.includes(x.id)).map((x) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
						value: x.id,
						children: x.nome
					}, x.id))]
				})
			]
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
			titulo: `Frota (${linhas.length})`,
			semCorpo: true,
			children: linhas.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Vazio, {
				titulo: "Nenhum equipamento encontrado",
				descricao: "Ajuste os filtros para ampliar o escopo da busca."
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "overflow-x-auto",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
					className: "tabela",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Equipamento" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Tipo" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Condutor" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Unidade" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Tendência" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Último contato" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Conexão" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Risco" })
					] }) }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", { children: linhas.map(({ eq, est }) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
							to: "/equipamentos/$id",
							params: { id: eq.id },
							className: "text-primary underline-offset-4 hover:underline",
							children: eq.nome
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "text-[11px] text-muted-foreground",
							children: [
								eq.modelo,
								" · ",
								eq.ano
							]
						})] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
							className: "capitalize",
							children: eq.tipo
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
							className: "text-muted-foreground",
							children: eq.condutor
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: catalogo.FAZENDAS.find((x) => x.id === eq.fazendaId)?.nome }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
							className: "w-24",
							children: est && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MiniLinha, { dados: est.historicoScore.slice(-14).map((h) => h.score) })
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
							className: "whitespace-nowrap text-muted-foreground",
							children: est ? tempoRelativo(est.ultimoContato) : "—"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: est && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloOnline, { online: est.online }) }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: est && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloRisco, {
							faixa: est.avaliacao.faixa,
							score: est.avaliacao.score
						}) })
					] }, eq.id)) })]
				})
			})
		})
	] });
}
//#endregion
export { Equipamentos as component };
