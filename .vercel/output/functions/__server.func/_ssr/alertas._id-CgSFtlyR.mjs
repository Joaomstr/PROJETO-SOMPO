import { r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { Dt as ArrowLeft } from "../_libs/lucide-react.mjs";
import { a as Painel, c as dataHora, l as tempoRelativo, o as Vazio, t as Botao } from "./comuns-B02plO_7.mjs";
import { P as notFound, g as Link } from "../_libs/@tanstack/react-router+[...].mjs";
import { _ as useEstado, h as useCatalogo, v as useMotor } from "./estado-DEL90OQy.mjs";
import { a as SeloRisco, o as SeloSeveridade, t as SeloDegradado } from "./selos-r0frgZRy.mjs";
import { n as Shell, t as Cabecalho } from "./layout-DOiMW8Wt.mjs";
import { t as Route } from "./alertas._id-vEV-ubSs.mjs";
import { n as GraficoDrivers } from "./graficos-BMDbRYet.mjs";
import { t as RailIA } from "./rail-ia-Dq8MUarw.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/alertas._id-CgSFtlyR.js
var import_jsx_runtime = require_jsx_runtime();
function DetalheAlerta() {
	const { id } = Route.useParams();
	const estado = useEstado();
	const catalogo = useCatalogo();
	const motor = useMotor();
	const alerta = estado.alertas.find((a) => a.id === id);
	if (!alerta && estado.pronto) throw notFound();
	if (!alerta) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Shell, { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cabecalho, { titulo: "Carregando alerta…" }) });
	const eq = catalogo.EQUIPAMENTOS.find((e) => e.id === alerta.equipamentoId);
	const est = estado.estados.find((e) => e.equipamentoId === alerta.equipamentoId);
	const trilha = estado.auditoria.filter((r) => r.entidadeId === alerta.id).slice(0, 20);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, {
		rail: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RailIA, { equipamentoId: alerta.equipamentoId }),
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cabecalho, {
			titulo: alerta.titulo,
			descricao: `Alerta gerado ${tempoRelativo(alerta.criadoEm)} a partir de ${alerta.origem}.`,
			acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Link, {
				to: "/alertas",
				className: "selo selo-neutro",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ArrowLeft, { className: "size-3" }), " Voltar"]
			}), eq && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
				to: "/equipamentos/$id",
				params: { id: eq.id },
				className: "selo selo-neutro",
				children: "Abrir equipamento"
			})] })
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "grade-12",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "col-span-12 space-y-4 lg:col-span-8",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Painel, {
						titulo: "Contexto do alerta",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mb-3 flex flex-wrap gap-1.5",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloSeveridade, { s: alerta.severidade }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "selo selo-neutro",
										children: alerta.estado
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "selo selo-neutro numero",
										children: dataHora(alerta.criadoEm)
									}),
									alerta.degradado && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloDegradado, {}),
									est && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloRisco, {
										faixa: est.avaliacao.faixa,
										score: est.avaliacao.score
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-sm leading-relaxed",
								children: alerta.contexto
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mt-3 rounded-md border border-linha bg-superficie-alta p-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-xs font-semibold text-muted-foreground",
									children: "Recomendação operacional"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "mt-1 text-sm",
									children: alerta.recomendacao
								})]
							})
						]
					}),
					est && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Painel, {
						titulo: "Por que este score",
						acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "selo selo-neutro numero",
							children: est.avaliacao.versaoModelo
						}),
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(GraficoDrivers, { drivers: est.avaliacao.drivers }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-3 text-xs leading-relaxed text-muted-foreground",
							children: est.avaliacao.recomendacao.detalheOperacional
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
						titulo: "Trilha de auditoria deste alerta",
						semCorpo: true,
						children: trilha.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Vazio, {
							titulo: "Sem registros ainda",
							descricao: "Ações de reconhecimento e tratativa aparecerão aqui."
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ol", {
							className: "divide-y divide-linha/60",
							children: trilha.map((r) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
								className: "px-3 py-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-xs",
									children: r.resumo
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "mt-0.5 text-[11px] text-muted-foreground numero",
									children: [
										dataHora(r.em),
										" · ",
										r.ator,
										" · ",
										r.tipo
									]
								})]
							}, r.id))
						})
					})
				]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "col-span-12 space-y-4 lg:col-span-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Painel, {
					titulo: "Tratativa",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-col gap-2",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
								variante: "primario",
								onClick: () => void motor?.atualizarAlerta(alerta.id, { estado: "reconhecido" }, "Alerta reconhecido"),
								children: "Reconhecer alerta"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
								onClick: () => void motor?.atualizarAlerta(alerta.id, { estado: "em_tratativa" }, "Alerta movido para tratativa"),
								children: "Marcar em tratativa"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
								onClick: () => void motor?.atualizarAlerta(alerta.id, {
									estado: "resolvido",
									classificacao: "procedente"
								}, "Alerta resolvido como procedente"),
								children: "Resolver como procedente"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
								variante: "fantasma",
								onClick: () => void motor?.atualizarAlerta(alerta.id, {
									estado: "descartado",
									classificacao: "falso_positivo"
								}, "Alerta classificado como falso positivo"),
								children: "Classificar como falso positivo"
							})
						]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-3 text-[11px] text-muted-foreground",
						children: "Toda decisão registra ator, horário e justificativa na trilha de auditoria — inclusive rejeições de sugestões da IA."
					})]
				}), eq && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
					titulo: "Equipamento e responsáveis",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dl", {
						className: "space-y-1.5 text-xs",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex justify-between gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", {
									className: "text-muted-foreground",
									children: "Equipamento"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { children: eq.nome })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex justify-between gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", {
									className: "text-muted-foreground",
									children: "Condutor"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { children: eq.condutor })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex justify-between gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", {
									className: "text-muted-foreground",
									children: "Fazenda"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { children: catalogo.FAZENDAS.find((f) => f.id === eq.fazendaId)?.nome ?? "—" })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex justify-between gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", {
									className: "text-muted-foreground",
									children: "Dispositivo"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", {
									className: "numero",
									children: catalogo.DISPOSITIVOS.find((d) => d.equipamentoId === eq.id)?.deviceId ?? "—"
								})]
							})
						]
					})
				})]
			})]
		})]
	});
}
//#endregion
export { DetalheAlerta as component };
