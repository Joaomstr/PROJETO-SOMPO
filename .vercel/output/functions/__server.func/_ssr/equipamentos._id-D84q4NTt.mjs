import { i as __toESM } from "../_runtime.mjs";
import { n as require_react, r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { Dt as ArrowLeft, O as Route, U as MapPinned } from "../_libs/lucide-react.mjs";
import { a as Painel, c as dataHora, l as tempoRelativo, n as Campo, o as Vazio, t as Botao } from "./comuns-B02plO_7.mjs";
import { P as notFound, g as Link } from "../_libs/@tanstack/react-router+[...].mjs";
import { _ as useEstado, d as obterRota, h as useCatalogo, u as obterRegiao } from "./estado-DEL90OQy.mjs";
import { a as SeloRisco, i as SeloOrigem, r as SeloOnline, s as SeloSimulado, t as SeloDegradado } from "./selos-r0frgZRy.mjs";
import { n as Shell, t as Cabecalho } from "./layout-DOiMW8Wt.mjs";
import { n as GraficoDrivers, r as GraficoHistoricoScore } from "./graficos-BMDbRYet.mjs";
import { t as RailIA } from "./rail-ia-Dq8MUarw.mjs";
import { t as Route$1 } from "./equipamentos._id-DtweCKEL.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/equipamentos._id-D84q4NTt.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function Detalhe() {
	const { id } = Route$1.useParams();
	const estado = useEstado();
	const catalogo = useCatalogo();
	const eq = catalogo.EQUIPAMENTOS.find((e) => e.id === id);
	if (!eq) throw notFound();
	const est = estado.estados.find((e) => e.equipamentoId === id);
	const alertas = estado.alertas.filter((a) => a.equipamentoId === id).slice(0, 10);
	const disp = catalogo.DISPOSITIVOS.find((d) => d.equipamentoId === eq.id);
	const fazenda = catalogo.FAZENDAS.find((f) => f.id === eq.fazendaId);
	const [regiao, setRegiao] = (0, import_react.useState)(null);
	const [rota, setRota] = (0, import_react.useState)(null);
	const [calculandoRota, setCalculandoRota] = (0, import_react.useState)(false);
	(0, import_react.useEffect)(() => {
		if (!est) return;
		let vivo = true;
		setRegiao(null);
		obterRegiao({ data: {
			lat: est.telemetria.lat,
			lon: est.telemetria.lon
		} }).then((r) => {
			if (vivo) setRegiao(r.regiao);
		}).catch(() => {
			if (vivo) setRegiao(null);
		});
		return () => {
			vivo = false;
		};
	}, [est?.telemetria.lat, est?.telemetria.lon]);
	const calcularRota = async () => {
		if (!est || !fazenda) return;
		setCalculandoRota(true);
		try {
			const r = await obterRota({ data: {
				origemLat: est.telemetria.lat,
				origemLon: est.telemetria.lon,
				destinoLat: fazenda.lat,
				destinoLon: fazenda.lon,
				base: estado.configMapa.osrmUrl
			} });
			if (!r.degradado) setRota({
				distanciaM: r.distanciaM,
				duracaoS: r.duracaoS
			});
		} finally {
			setCalculandoRota(false);
		}
	};
	if (!est) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Shell, { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cabecalho, {
		titulo: eq.nome,
		descricao: "Aguardando o primeiro ciclo de telemetria deste equipamento."
	}) });
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, {
		rail: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RailIA, { equipamentoId: eq.id }),
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cabecalho, {
			titulo: eq.nome,
			descricao: `${eq.modelo} · ${eq.ano} · condutor ${eq.condutor} · ${catalogo.FAZENDAS.find((f) => f.id === eq.fazendaId)?.nome}`,
			acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Link, {
					to: "/equipamentos",
					className: "selo selo-neutro",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ArrowLeft, { className: "size-3" }), " Frota"]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloRisco, {
					faixa: est.avaliacao.faixa,
					score: est.avaliacao.score
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloOnline, { online: est.online }),
				est.telemetria.simulado && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloSimulado, { compacto: true }),
				est.avaliacao.degradado && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloDegradado, { ...est.avaliacao.motivoDegradacao ? { motivo: est.avaliacao.motivoDegradacao } : {} })
			] })
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "grade-12",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "col-span-12 space-y-4 lg:col-span-8",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Painel, {
						titulo: "Por que este score",
						acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "selo selo-neutro numero",
							children: est.avaliacao.versaoModelo
						}),
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-sm leading-relaxed",
								children: est.avaliacao.recomendacao.narrativaExecutiva
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "mt-3",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(GraficoDrivers, { drivers: est.avaliacao.drivers })
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mt-3 rounded-md border border-linha bg-superficie-alta p-3",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
										className: "text-xs font-semibold text-muted-foreground",
										children: [
											"Recomendação (",
											est.avaliacao.recomendacao.prazo,
											")"
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "mt-1 text-sm",
										children: est.avaliacao.recomendacao.acao
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "mt-1 text-xs text-muted-foreground",
										children: est.avaliacao.recomendacao.detalheOperacional
									})
								]
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Painel, {
						titulo: "Histórico de score",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(GraficoHistoricoScore, { dados: est.historicoScore }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "mt-2 text-xs text-muted-foreground",
							children: [
								"Tendência atual: ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: est.tendencia }),
								" ·",
								" ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "numero",
									children: est.historicoScore.length
								}),
								" pacote(s) no histórico · rastreador ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "numero",
									children: est.deviceId
								})
							]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
						titulo: "Alertas do equipamento",
						semCorpo: true,
						children: alertas.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Vazio, {
							titulo: "Sem alertas registrados",
							descricao: "Nenhuma condição deste equipamento ultrapassou os limiares."
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
							className: "divide-y divide-linha/60",
							children: alertas.map((a) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
								className: "px-3 py-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
									to: "/alertas/$id",
									params: { id: a.id },
									className: "text-sm text-primary underline-offset-4 hover:underline",
									children: a.titulo
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "text-[11px] text-muted-foreground",
									children: [
										tempoRelativo(a.criadoEm),
										" · ",
										a.severidade,
										" · ",
										a.estado
									]
								})]
							}, a.id))
						})
					})
				]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "col-span-12 space-y-4 lg:col-span-4",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
						titulo: "Telemetria do último pacote",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-1.5",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
									rotulo: "Recebido",
									valor: dataHora(est.telemetria.timestamp),
									mono: true
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
									rotulo: "Posição",
									valor: `${est.telemetria.lat.toFixed(5)}, ${est.telemetria.lon.toFixed(5)}`,
									mono: true
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
									rotulo: "Fix válido",
									valor: est.telemetria.fixValido ? "sim" : `não (fallback ${est.telemetria.ciclosFallback} ciclos)`
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
									rotulo: "Satélites / HDOP",
									valor: `${est.telemetria.satelites} / ${est.telemetria.hdop}`,
									mono: true
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
									rotulo: "Velocidade",
									valor: `${est.telemetria.velocidadeKmh} km/h`,
									mono: true
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
									rotulo: "Pico de impacto",
									valor: `${est.telemetria.picoImpactoG} g`,
									mono: true
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
									rotulo: "Tensão",
									valor: `${est.telemetria.tensaoAlimentacaoV} V`,
									mono: true
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
									rotulo: "RSSI Wi-Fi",
									valor: `${est.telemetria.rssiWifi} dBm`,
									mono: true
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
									rotulo: "Origem",
									valor: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloOrigem, { origem: est.telemetria.origem })
								})
							]
						})
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Painel, {
						titulo: "Localização e rota",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "space-y-1.5",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-start gap-1.5 text-xs",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(MapPinned, {
										className: "mt-0.5 size-3.5 shrink-0 text-muted-foreground",
										"aria-hidden": true
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-muted-foreground",
										children: regiao ?? "Consultando endereço via Nominatim…"
									})]
								})
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
								tamanho: "sm",
								className: "mt-3 w-full",
								onClick: () => void calcularRota(),
								disabled: calculandoRota,
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Route, {
										className: "size-3.5",
										"aria-hidden": true
									}),
									" ",
									calculandoRota ? "Calculando (OSRM)…" : "Rota até a sede (OSRM)"
								]
							}),
							rota && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "numero mt-1.5 text-xs text-muted-foreground",
								children: [
									(rota.distanciaM / 1e3).toFixed(1),
									" km · ",
									Math.round(rota.duracaoS / 60),
									" min até",
									" ",
									fazenda?.nome
								]
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
						titulo: "Dispositivo e apólice",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-1.5",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
									rotulo: "Device ID (Traccar)",
									valor: disp?.deviceId ?? "—",
									mono: true
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
									rotulo: "Firmware",
									valor: disp?.firmware ?? "—",
									mono: true
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
									rotulo: "Hardware",
									valor: disp?.modeloHardware ?? "—"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
									rotulo: "Intervalo de reporte",
									valor: `${disp?.intervaloReporteS ?? 0} s`,
									mono: true
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
									rotulo: "Valor segurado",
									valor: eq.valorSeguradoBRL.toLocaleString("pt-BR", {
										style: "currency",
										currency: "BRL"
									}),
									mono: true
								})
							]
						})
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
						titulo: "Fontes ambientais",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
							className: "space-y-1.5 text-xs text-muted-foreground",
							children: est.avaliacao.fontes.map((f, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
								className: "flex items-center justify-between gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: f.fonte }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "numero",
									children: [
										f.cache,
										" · ",
										Math.round(f.idadeSegundos),
										"s"
									]
								})]
							}, i))
						})
					})
				]
			})]
		})]
	});
}
//#endregion
export { Detalhe as component };
