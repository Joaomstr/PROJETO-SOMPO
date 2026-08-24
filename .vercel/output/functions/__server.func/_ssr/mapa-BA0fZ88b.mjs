import { i as __toESM } from "../_runtime.mjs";
import { n as require_react, r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { O as Route } from "../_libs/lucide-react.mjs";
import { a as Painel, n as Campo, o as Vazio, t as Botao } from "./comuns-B02plO_7.mjs";
import { g as Link } from "../_libs/@tanstack/react-router+[...].mjs";
import { _ as useEstado, d as obterRota, h as useCatalogo } from "./estado-DEL90OQy.mjs";
import { a as SeloRisco, r as SeloOnline } from "./selos-r0frgZRy.mjs";
import { n as Shell, t as Cabecalho } from "./layout-DOiMW8Wt.mjs";
import { t as MapaOperacional } from "./mapa-DPm0LMPo.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/mapa-BA0fZ88b.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function Mapa() {
	const estado = useEstado();
	const catalogo = useCatalogo();
	const [sel, setSel] = (0, import_react.useState)(null);
	const [rota, setRota] = (0, import_react.useState)(null);
	const [calculandoRota, setCalculandoRota] = (0, import_react.useState)(false);
	const permitidas = estado.sessao?.usuario.fazendasPermitidas ?? [];
	const equipamentos = (0, import_react.useMemo)(() => catalogo.EQUIPAMENTOS.filter((e) => permitidas.includes(e.fazendaId)), [permitidas]);
	const ids = new Set(equipamentos.map((e) => e.id));
	const estados = estado.estados.filter((e) => ids.has(e.equipamentoId));
	const fazendas = catalogo.FAZENDAS.filter((f) => permitidas.includes(f.id));
	const eq = equipamentos.find((e) => e.id === sel);
	const est = estados.find((e) => e.equipamentoId === sel);
	const fazendaDoSelecionado = eq ? catalogo.FAZENDAS.find((f) => f.id === eq.fazendaId) : void 0;
	(0, import_react.useEffect)(() => {
		setRota(null);
	}, [sel]);
	const calcularRotaSegura = async () => {
		if (!est || !fazendaDoSelecionado) return;
		setCalculandoRota(true);
		try {
			const r = await obterRota({ data: {
				origemLat: est.telemetria.lat,
				origemLon: est.telemetria.lon,
				destinoLat: fazendaDoSelecionado.lat,
				destinoLon: fazendaDoSelecionado.lon,
				base: estado.configMapa.osrmUrl
			} });
			if (!r.degradado) setRota({
				pontos: r.geometria,
				distanciaM: r.distanciaM,
				duracaoS: r.duracaoS
			});
		} finally {
			setCalculandoRota(false);
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cabecalho, {
		titulo: "Mapa operacional",
		descricao: "Geofences de corpo d'água, posição do equipamento e faixa de risco. Posições em fallback (sem fix GPS válido) aparecem com contorno tracejado."
	}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "grade-12",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "col-span-12 lg:col-span-8",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
				titulo: "Frota e áreas críticas",
				semCorpo: true,
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MapaOperacional, {
					fazendas,
					equipamentos,
					estados,
					selecionado: sel,
					aoSelecionar: setSel,
					altura: 620,
					tileUrl: estado.configMapa.tileUrl,
					atribuicao: estado.configMapa.atribuicao,
					...rota?.pontos ? { rota: rota.pontos } : {}
				})
			})
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "col-span-12 space-y-4 lg:col-span-4",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
				titulo: "Detalhe da seleção",
				children: !eq || !est ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Vazio, {
					titulo: "Nenhum equipamento selecionado",
					descricao: "Clique em um marcador do mapa para inspecionar telemetria, risco e recomendação."
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "space-y-2",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-center gap-1.5",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloRisco, {
									faixa: est.avaliacao.faixa,
									score: est.avaliacao.score
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloOnline, { online: est.online }),
								est.telemetria.posicaoFallback && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "selo selo-neutro",
									children: "posição em fallback"
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
							rotulo: "Equipamento",
							valor: eq.nome
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
							rotulo: "Condutor",
							valor: eq.condutor
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
							rotulo: "Distância da água",
							valor: `${est.avaliacao.features.distanciaAguaM} m`,
							mono: true
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
							rotulo: "Chuva 24h",
							valor: `${est.avaliacao.features.precipitacao24hMm} mm`,
							mono: true
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
							rotulo: "Umidade do solo",
							valor: `${est.avaliacao.features.umidadeSoloPct}%`,
							mono: true
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
							rotulo: "Velocidade",
							valor: `${est.telemetria.velocidadeKmh} km/h`,
							mono: true
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
							rotulo: "Satélites / HDOP",
							valor: `${est.telemetria.satelites} / ${est.telemetria.hdop}`,
							mono: true
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "rounded-md border border-linha bg-superficie-alta p-2 text-xs",
							children: est.avaliacao.recomendacao.acao
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
							to: "/equipamentos/$id",
							params: { id: eq.id },
							className: "selo selo-neutro",
							children: "Abrir ficha completa"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "border-t border-linha pt-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
								tamanho: "sm",
								onClick: () => void calcularRotaSegura(),
								disabled: calculandoRota,
								className: "w-full",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Route, {
										className: "size-3.5",
										"aria-hidden": true
									}),
									" ",
									calculandoRota ? "Calculando rota (OSRM)…" : "Rota até a sede (OSRM)"
								]
							}), rota && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "mt-1.5 numero text-xs text-muted-foreground",
								children: [
									(rota.distanciaM / 1e3).toFixed(1),
									" km · ",
									Math.round(rota.duracaoS / 60),
									" ",
									"min até ",
									fazendaDoSelecionado?.nome
								]
							})]
						})
					]
				})
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
				titulo: "Legenda",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("ul", {
					className: "space-y-1.5 text-xs text-muted-foreground",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "selo selo-risco-baixo",
							children: "baixo"
						}), " operação dentro do esperado"] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "selo selo-risco-moderado",
							children: "moderado"
						}), " monitorar no turno"] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "selo selo-risco-alto",
							children: "alto"
						}), " ação em até 1 hora"] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "selo selo-risco-critico",
							children: "crítico"
						}), " ação imediata"] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: "Polígonos azuis representam corpos d'água e áreas alagáveis." })
					]
				})
			})]
		})]
	})] });
}
//#endregion
export { Mapa as component };
