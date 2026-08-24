import { i as __toESM } from "../_runtime.mjs";
import { n as require_react, r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { Ot as Activity, ct as Database, i as Wifi, lt as Cpu } from "../_libs/lucide-react.mjs";
import { a as Painel, c as dataHora, i as KPI, l as tempoRelativo, n as Campo, t as Botao } from "./comuns-B02plO_7.mjs";
import { _ as useEstado, c as obterClima, h as useCatalogo } from "./estado-DEL90OQy.mjs";
import { n as Shell, t as Cabecalho } from "./layout-DOiMW8Wt.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/saude-CvP5SNHb.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function Saude() {
	const estado = useEstado();
	const catalogo = useCatalogo();
	const [ping, setPing] = (0, import_react.useState)(null);
	const [testando, setTestando] = (0, import_react.useState)(false);
	const offline = estado.estados.filter((e) => !e.online);
	const degradados = estado.estados.filter((e) => e.avaliacao.degradado);
	const ambientes = Object.values(estado.ambientes);
	const cacheHits = ambientes.filter((a) => a.fonte.cache === "hit").length;
	const testar = async () => {
		setTestando(true);
		const t0 = Date.now();
		try {
			const f = catalogo.FAZENDAS[0];
			const c = await obterClima({ data: {
				lat: f.lat,
				lon: f.lon
			} });
			setPing({
				ms: Date.now() - t0,
				detalhe: `${c.fonte} · cache ${c.cache} · idade ${c.idadeSegundos}s · célula ${c.celula}`
			});
		} catch (e) {
			setPing({
				ms: Date.now() - t0,
				detalhe: e instanceof Error ? e.message : "falha desconhecida",
				erro: true
			});
		} finally {
			setTestando(false);
		}
	};
	(0, import_react.useEffect)(() => {
		testar();
	}, []);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, { children: [
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cabecalho, {
			titulo: "Saúde do sistema",
			descricao: "Indisponibilidade de fonte externa nunca é convertida em valor favorável: a plataforma marca a avaliação como degradada e reduz a confiança declarada.",
			acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
				tamanho: "sm",
				onClick: () => void testar(),
				disabled: testando,
				children: testando ? "Testando…" : "Testar clima agora"
			})
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "grid grid-cols-2 gap-3 lg:grid-cols-4",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
					rotulo: "Dispositivos sem contato",
					valor: offline.length,
					tom: offline.length ? "alto" : "baixo",
					icone: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Wifi, { className: "size-4 text-muted-foreground" })
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
					rotulo: "Avaliações degradadas",
					valor: degradados.length,
					tom: degradados.length ? "moderado" : "baixo",
					icone: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Activity, { className: "size-4 text-muted-foreground" })
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
					rotulo: "Células em cache",
					valor: `${cacheHits}/${ambientes.length}`,
					icone: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Database, { className: "size-4 text-muted-foreground" }),
					detalhe: "Consultas ambientais reaproveitadas"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
					rotulo: "Pacotes em memória",
					valor: estado.telemetriaRecente.length,
					tom: "ia",
					icone: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cpu, { className: "size-4 text-ia" }),
					detalhe: estado.carregando ? "Sincronizando…" : "Atualizado por Realtime"
				})
			]
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
				titulo: "Integrações declaradas",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
					className: "divide-y divide-linha/60",
					children: estado.integracoes.map((i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
						className: "flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "min-w-0",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-sm font-medium",
								children: i.nome
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-xs text-muted-foreground",
								children: i.detalhe
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: `selo shrink-0 ${i.status === "ok" ? "selo-baixo" : i.status === "degradado" ? "selo-moderado" : "selo-critico"}`,
							children: i.status
						})]
					}, i.nome))
				})
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
				titulo: "Teste ao vivo de fonte ambiental",
				children: ping ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dl", {
					className: "grid grid-cols-2 gap-3",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
							rotulo: "Latência",
							valor: `${ping.ms} ms`,
							mono: true
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
							rotulo: "Resultado",
							valor: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: ping.erro ? "text-risco-critico" : "text-risco-baixo",
								children: ping.erro ? "falha" : "ok"
							})
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "col-span-2",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
								rotulo: "Detalhe",
								valor: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-xs",
									children: ping.detalhe
								})
							})
						})
					]
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-xs text-muted-foreground",
					children: "Executando primeira sondagem…"
				})
			})]
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
				titulo: "Frescor da telemetria por equipamento",
				semCorpo: true,
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "max-h-80 overflow-auto",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
						className: "w-full text-sm",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", {
							className: "sticky top-0 border-b border-linha bg-painel text-left text-[11px] uppercase tracking-wide text-muted-foreground",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									children: "Equipamento"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									children: "Último contato"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									children: "Satélites"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									children: "Bateria"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									children: "Estado"
								})
							] })
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", {
							className: "divide-y divide-linha/60",
							children: estado.estados.map((e) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: "px-3 py-1.5",
									children: catalogo.EQUIPAMENTOS.find((x) => x.id === e.equipamentoId)?.nome
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: "px-3 py-1.5 text-xs text-muted-foreground",
									children: tempoRelativo(e.ultimoContato)
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: "numero px-3 py-1.5 text-xs",
									children: e.telemetria.satelites
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
									className: "numero px-3 py-1.5 text-xs",
									children: [e.telemetria.tensaoAlimentacaoV.toFixed(2), " V"]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: "px-3 py-1.5",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: `selo ${e.online ? "selo-baixo" : "selo-critico"}`,
										children: e.online ? "online" : "sem contato"
									})
								})
							] }, e.equipamentoId))
						})]
					})
				})
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
				titulo: "Fontes ambientais por fazenda",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
					className: "space-y-2.5",
					children: ambientes.map((a) => {
						return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
							className: "border-b border-linha/60 pb-2 last:border-0 last:pb-0",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "text-sm font-medium",
										children: catalogo.FAZENDAS.find((x) => x.id === a.fazendaId)?.nome ?? a.fazendaId
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: `selo ${a.degradado ? "selo-degradado" : "selo-baixo"}`,
										children: a.degradado ? "degradado" : a.fonte.cache
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "mt-0.5 text-[11px] text-muted-foreground",
									children: [
										a.fonte.fonte,
										" · célula ",
										a.fonte.celula,
										" · coletado",
										" ",
										dataHora(a.fonte.coletadoEm),
										" · idade",
										" ",
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "numero",
											children: [a.fonte.idadeSegundos, "s"]
										})
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "numero mt-0.5 text-[11px] text-muted-foreground",
									children: [
										"chuva 1h ",
										a.precipitacao1hMm,
										" mm · 24h ",
										a.precipitacao24hMm,
										" mm · solo",
										" ",
										a.umidadeSoloPct,
										"% · vento ",
										a.ventoKmh,
										" km/h · ",
										a.temperaturaC,
										" °C"
									]
								})
							]
						}, a.fazendaId);
					})
				})
			})]
		})
	] });
}
//#endregion
export { Saude as component };
