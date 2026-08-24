import { i as __toESM } from "../_runtime.mjs";
import { n as require_react, r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { a as Painel, n as Campo, o as Vazio, s as baixarCSV, t as Botao } from "./comuns-B02plO_7.mjs";
import { _ as useEstado, g as useEscopo } from "./estado-DEL90OQy.mjs";
import { a as SeloRisco } from "./selos-r0frgZRy.mjs";
import { n as Shell, t as Cabecalho } from "./layout-DOiMW8Wt.mjs";
import { t as GraficoComparacao } from "./graficos-BMDbRYet.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/comparar-CGPVCvM3.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function Comparar() {
	const estado = useEstado();
	const { equipamentos } = useEscopo();
	const [sel, setSel] = (0, import_react.useState)(() => equipamentos.slice(0, 2).map((e) => e.id));
	const alternar = (id) => setSel((s) => s.includes(id) ? s.filter((x) => x !== id) : s.length >= 4 ? s : [...s, id]);
	const escolhidos = estado.estados.filter((e) => sel.includes(e.equipamentoId));
	const serie = (0, import_react.useMemo)(() => {
		const tamanho = Math.max(0, ...escolhidos.map((e) => e.historicoScore.length));
		return Array.from({ length: tamanho }, (_, i) => {
			const linha = { rotulo: `#${i + 1}` };
			for (const e of escolhidos) {
				const nome = equipamentos.find((x) => x.id === e.equipamentoId)?.nome ?? e.equipamentoId;
				const ponto = e.historicoScore[e.historicoScore.length - tamanho + i];
				if (ponto) linha[nome] = ponto.score;
			}
			return linha;
		});
	}, [escolhidos, equipamentos]);
	const CORES = [
		"#38bdf8",
		"#f97316",
		"#a78bfa",
		"#34d399"
	];
	const chaves = escolhidos.map((e, i) => {
		const nome = equipamentos.find((x) => x.id === e.equipamentoId)?.nome ?? e.equipamentoId;
		return {
			chave: nome,
			nome,
			cor: CORES[i % CORES.length]
		};
	});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, { children: [
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cabecalho, {
			titulo: "Comparação de equipamentos",
			descricao: "Selecione de dois a quatro equipamentos para comparar exposição, drivers e evolução do score. Útil para justificar priorização de intervenção e para leitura de portfólio.",
			acoes: escolhidos.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
				tamanho: "sm",
				onClick: () => baixarCSV("comparacao.csv", escolhidos.map((e) => ({
					equipamento: equipamentos.find((x) => x.id === e.equipamentoId)?.nome,
					score: e.avaliacao.score,
					faixa: e.avaliacao.faixa,
					tendencia: e.tendencia,
					distancia_agua_m: e.avaliacao.features.distanciaAguaM,
					chuva_1h_mm: e.avaliacao.features.precipitacao1hMm,
					umidade_solo_pct: e.avaliacao.features.umidadeSoloPct,
					declividade_pct: e.avaliacao.features.declividadePct,
					impacto_g: e.avaliacao.features.picoImpactoG,
					online: e.online
				}))),
				children: "Exportar comparação"
			})
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
			titulo: `Equipamentos selecionados (${sel.length}/4)`,
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "flex flex-wrap gap-1.5",
				children: equipamentos.map((e) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					onClick: () => alternar(e.id),
					className: `selo ${sel.includes(e.id) ? "selo-ia" : "selo-neutro"}`,
					"aria-pressed": sel.includes(e.id),
					children: e.nome
				}, e.id))
			})
		}),
		escolhidos.length < 2 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "mt-4",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
				semCorpo: true,
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Vazio, {
					titulo: "Escolha ao menos dois equipamentos",
					descricao: "A comparação exige pelo menos duas máquinas do seu escopo."
				})
			})
		}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "mt-4",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
				titulo: "Evolução comparada do score",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(GraficoComparacao, {
					dados: serie,
					chaves
				})
			})
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4",
			children: escolhidos.map((e) => {
				return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Painel, {
					titulo: equipamentos.find((x) => x.id === e.equipamentoId)?.nome ?? e.equipamentoId,
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "mb-3",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloRisco, {
								faixa: e.avaliacao.faixa,
								score: e.avaliacao.score
							})
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dl", {
							className: "grid grid-cols-2 gap-2",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
									rotulo: "Tendência",
									valor: e.tendencia
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
									rotulo: "Confiança",
									valor: `${Math.round(e.avaliacao.confianca * 100)}%`,
									mono: true
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
									rotulo: "Água",
									valor: `${Math.round(e.avaliacao.features.distanciaAguaM)} m`,
									mono: true
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
									rotulo: "Chuva 1 h",
									valor: `${e.avaliacao.features.precipitacao1hMm} mm`,
									mono: true
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
									rotulo: "Solo",
									valor: `${e.avaliacao.features.umidadeSoloPct}%`,
									mono: true
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
									rotulo: "Declive",
									valor: `${e.avaliacao.features.declividadePct}%`,
									mono: true
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "mt-3 border-t border-linha pt-2 text-xs text-muted-foreground",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "font-medium text-foreground",
									children: "Driver dominante:"
								}),
								" ",
								e.avaliacao.drivers[0]?.rotulo ?? "n/d"
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-1 text-xs text-muted-foreground",
							children: e.avaliacao.recomendacao.acao
						})
					]
				}, e.equipamentoId);
			})
		})] })
	] });
}
//#endregion
export { Comparar as component };
