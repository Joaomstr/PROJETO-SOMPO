import { i as __toESM } from "../_runtime.mjs";
import { n as require_react, r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { A as RefreshCw, Ct as Boxes, j as Radio, lt as Cpu, y as Signal } from "../_libs/lucide-react.mjs";
import { a as Painel, c as dataHora, i as KPI, l as tempoRelativo, o as Vazio, t as Botao } from "./comuns-B02plO_7.mjs";
import { g as Link } from "../_libs/@tanstack/react-router+[...].mjs";
import { _ as useEstado, h as useCatalogo, v as useMotor } from "./estado-DEL90OQy.mjs";
import { a as SeloRisco, i as SeloOrigem } from "./selos-r0frgZRy.mjs";
import { n as Shell, t as Cabecalho } from "./layout-DOiMW8Wt.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/simulacao-BvivWJYJ.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function Ingestao() {
	const estado = useEstado();
	const catalogo = useCatalogo();
	const motor = useMotor();
	const porDispositivo = (0, import_react.useMemo)(() => {
		return catalogo.DISPOSITIVOS.map((d) => {
			return {
				dispositivo: d,
				estado: estado.estados.find((e) => e.deviceId === d.deviceId),
				pacotes: estado.telemetriaRecente.filter((t) => t.deviceId === d.deviceId),
				equipamento: catalogo.EQUIPAMENTOS.find((e) => e.id === d.equipamentoId)
			};
		});
	}, [
		catalogo.DISPOSITIVOS,
		catalogo.EQUIPAMENTOS,
		estado.estados,
		estado.telemetriaRecente
	]);
	const reportando = porDispositivo.filter((x) => x.estado?.online).length;
	const simulados = estado.telemetriaRecente.filter((t) => t.simulado).length;
	const reais = estado.telemetriaRecente.length - simulados;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, { children: [
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cabecalho, {
			titulo: "Ingestão de telemetria",
			descricao: "O que cada rastreador provisionado está entregando ao endpoint público. Pacotes com perfil diferente de 'physical' — inclusive os do simulador 3D — entram marcados como simulados e nunca se confundem com dado de campo.",
			acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
				tamanho: "sm",
				onClick: () => void motor?.carregarTudo(),
				disabled: estado.carregando,
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, {
					className: "size-3.5",
					"aria-hidden": true
				}), " Atualizar"]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Link, {
				to: "/campo-3d",
				className: "selo selo-neutro",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Boxes, {
					className: "size-3",
					"aria-hidden": true
				}), " Abrir simulador 3D"]
			})] })
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mb-4 grid grid-cols-2 gap-3 md:grid-cols-4",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
					rotulo: "Dispositivos provisionados",
					valor: catalogo.DISPOSITIVOS.length,
					icone: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cpu, { className: "size-4 text-muted-foreground" }),
					detalhe: "Com token emitido"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
					rotulo: "Reportando agora",
					valor: reportando,
					tom: reportando ? "baixo" : "moderado",
					icone: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Signal, { className: "size-4 text-muted-foreground" }),
					detalhe: "Dentro da janela esperada"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
					rotulo: "Pacotes reais recentes",
					valor: reais,
					tom: "baixo",
					icone: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Radio, { className: "size-4 text-muted-foreground" }),
					detalhe: "perfil physical"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
					rotulo: "Pacotes simulados",
					valor: simulados,
					tom: simulados ? "moderado" : "baixo",
					icone: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Boxes, { className: "size-4 text-muted-foreground" }),
					detalhe: "simulador 3D / bancada"
				})
			]
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
			titulo: "Rastreadores e último contato",
			semCorpo: true,
			className: "mb-4",
			children: porDispositivo.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Vazio, {
				titulo: "Nenhum rastreador provisionado",
				descricao: "Cada rastreador recebe um deviceId e um token próprios. Sem isso, o endpoint público recusa qualquer pacote — é o que impede terceiros de injetar telemetria.",
				acao: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
					to: "/provisionamento",
					className: "selo selo-neutro",
					children: "Provisionar rastreador"
				})
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "overflow-x-auto",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
					className: "tabela",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Device ID" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Equipamento" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Firmware" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Intervalo" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Último contato" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Pacotes" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Origem" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Risco" })
					] }) }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", { children: porDispositivo.map(({ dispositivo: d, estado: est, pacotes, equipamento }) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
							className: "numero",
							children: d.deviceId
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: equipamento?.nome ?? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "selo selo-moderado",
							children: "sem vínculo"
						}) }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
							className: "numero text-muted-foreground",
							children: d.firmware
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
							className: "numero text-muted-foreground",
							children: [d.intervaloReporteS, "s"]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
							className: "whitespace-nowrap",
							title: d.ultimoContato ? dataHora(d.ultimoContato) : void 0,
							children: d.ultimoContato ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: est?.online ? "text-risco-baixo" : "text-risco-moderado",
								children: tempoRelativo(d.ultimoContato)
							}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-muted-foreground",
								children: "aguardando 1º pacote"
							})
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
							className: "numero",
							children: pacotes.length
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: est ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloOrigem, { origem: est.telemetria.origem }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "—" }) }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: est ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloRisco, {
							faixa: est.avaliacao.faixa,
							score: est.avaliacao.score
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "text-muted-foreground",
							children: "—"
						}) })
					] }, d.deviceId)) })]
				})
			})
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
			titulo: "Últimos pacotes recebidos",
			semCorpo: true,
			children: estado.telemetriaRecente.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Vazio, {
				titulo: "Nenhum pacote ainda",
				descricao: "Ligue a placa em campo ou dirija o trator no simulador 3D com o envio ativado. Cada pacote é avaliado no servidor e aparece aqui em tempo real.",
				acao: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
					to: "/campo-3d",
					className: "selo selo-neutro",
					children: "Abrir simulador 3D"
				})
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "max-h-[420px] overflow-auto",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
					className: "tabela",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Recebido" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Device" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Posição" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Vel." }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Impacto" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Fix" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Origem" })
					] }) }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", { children: estado.telemetriaRecente.slice(0, 60).map((t) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
						className: t.simulado ? "faixa-simulada" : void 0,
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
								className: "whitespace-nowrap text-muted-foreground",
								title: dataHora(t.timestamp),
								children: tempoRelativo(t.timestamp)
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
								className: "numero",
								children: t.deviceId
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
								className: "numero text-muted-foreground",
								children: [
									t.lat.toFixed(5),
									", ",
									t.lon.toFixed(5)
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
								className: "numero",
								children: [t.velocidadeKmh.toFixed(1), " km/h"]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
								className: "numero",
								children: [t.picoImpactoG.toFixed(2), " g"]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: t.fixValido ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "selo selo-baixo",
								children: "ok"
							}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "selo selo-moderado",
								children: "sem fix"
							}) }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloOrigem, { origem: t.origem }) })
						]
					}, t.id)) })]
				})
			})
		})
	] });
}
//#endregion
export { Ingestao as component };
