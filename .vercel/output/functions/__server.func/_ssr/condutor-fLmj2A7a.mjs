import { i as __toESM } from "../_runtime.mjs";
import { n as require_react, r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { I as Phone, S as ShieldCheck, vt as CircleCheck } from "../_libs/lucide-react.mjs";
import { a as Painel, l as tempoRelativo, n as Campo, o as Vazio, t as Botao } from "./comuns-B02plO_7.mjs";
import { g as Link } from "../_libs/@tanstack/react-router+[...].mjs";
import { _ as useEstado, h as useCatalogo, v as useMotor } from "./estado-DEL90OQy.mjs";
import { a as SeloRisco, r as SeloOnline, t as SeloDegradado } from "./selos-r0frgZRy.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/condutor-fLmj2A7a.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function Condutor() {
	const estado = useEstado();
	const catalogo = useCatalogo();
	const motor = useMotor();
	const [obs, setObs] = (0, import_react.useState)("");
	const [feito, setFeito] = (0, import_react.useState)(null);
	const nomeCondutor = estado.sessao?.usuario.nome ?? "";
	const atual = (0, import_react.useMemo)(() => estado.estados.filter((s) => {
		const eq = catalogo.EQUIPAMENTOS.find((e) => e.id === s.equipamentoId);
		if (!eq) return false;
		if (nomeCondutor && eq.condutor === nomeCondutor) return true;
		const permitidas = estado.sessao?.usuario.fazendasPermitidas ?? [];
		return permitidas.length === 0 || permitidas.includes(eq.fazendaId);
	}), [
		estado.estados,
		estado.sessao,
		nomeCondutor,
		catalogo.EQUIPAMENTOS
	]).slice().sort((a, b) => b.avaliacao.score - a.avaliacao.score)[0];
	const eq = atual ? catalogo.EQUIPAMENTOS.find((e) => e.id === atual.equipamentoId) : void 0;
	if (!atual || !eq) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("main", {
		className: "mx-auto max-w-md p-4",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Vazio, {
			titulo: "Nenhum equipamento vinculado",
			descricao: "Nenhum equipamento do seu escopo está reportando telemetria neste momento.",
			acao: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
				to: "/",
				className: "selo selo-neutro",
				children: "Voltar ao início"
			})
		})
	});
	const rec = atual.avaliacao.recomendacao;
	const tom = atual.avaliacao.faixa === "critico" ? "border-risco-critico bg-risco-critico-fraco" : atual.avaliacao.faixa === "alto" ? "border-risco-alto bg-risco-alto-fraco" : atual.avaliacao.faixa === "moderado" ? "border-risco-moderado bg-risco-moderado-fraco" : "border-risco-baixo bg-risco-baixo-fraco";
	const registrar = (acao) => {
		motor?.registrarCheckin(eq.id, acao, obs);
		setObs("");
		setFeito(acao);
		setTimeout(() => setFeito(null), 4e3);
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
		className: "mx-auto max-w-md space-y-4 p-4",
		id: "conteudo",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
				className: "flex items-center justify-between",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, {
						className: "size-5 text-primary",
						"aria-hidden": true
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "leading-tight",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-sm font-semibold",
							children: eq.nome
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "text-[11px] text-muted-foreground",
							children: [
								eq.modelo,
								" · ",
								eq.condutor
							]
						})]
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloOnline, { online: atual.online })]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
				className: `rounded-xl border-2 p-5 text-center ${tom}`,
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-[11px] font-semibold uppercase tracking-widest text-muted-foreground",
						children: "Risco agora"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "numero mt-1 text-6xl font-semibold leading-none",
						children: Math.round(atual.avaliacao.score)
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "mt-2 flex justify-center",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloRisco, { faixa: atual.avaliacao.faixa })
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-4 text-base font-medium leading-snug",
						children: rec.narrativaCondutor
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "mt-2 text-xs text-muted-foreground",
						children: [
							"Prazo: ",
							rec.prazo,
							" · atualizado ",
							tempoRelativo(atual.avaliacao.timestamp)
						]
					}),
					atual.avaliacao.degradado && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "mt-3 flex justify-center",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloDegradado, { motivo: atual.avaliacao.motivoDegradacao ?? "Dado ambiental degradado" })
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
				titulo: "Por que este alerta",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
					className: "space-y-2",
					children: atual.avaliacao.drivers.slice(0, 3).map((d) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
						className: "flex items-start gap-2 text-sm",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: `selo ${d.direcao === "agrava" ? "selo-alto" : "selo-baixo"} mt-0.5 shrink-0`,
							children: [d.direcao === "agrava" ? "+" : "−", Math.abs(Math.round(d.contribuicao))]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "min-w-0",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "block font-medium",
								children: [
									d.rotulo,
									":",
									" ",
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "numero",
										children: [d.valor, d.unidade]
									})
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "block text-xs text-muted-foreground",
								children: d.explicacao
							})]
						})]
					}, d.feature))
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Painel, {
				titulo: "Registrar o que você fez",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
						value: obs,
						onChange: (e) => setObs(e.target.value),
						rows: 3,
						placeholder: "Observação opcional (ex.: desviei para a estrada alta, terreno encharcado no talhão 4)",
						className: "w-full rounded-md border border-input bg-superficie px-3 py-2 text-sm"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mt-3 grid grid-cols-2 gap-2",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
								variante: "primario",
								onClick: () => registrar("Recomendação seguida"),
								children: "Segui a orientação"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
								onClick: () => registrar("Operação interrompida"),
								children: "Parei a operação"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
								onClick: () => registrar("Rota alterada"),
								children: "Mudei a rota"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
								variante: "perigo",
								onClick: () => registrar("Situação de risco reportada"),
								children: "Reportar risco"
							})
						]
					}),
					feito && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "mt-3 flex items-center gap-1.5 text-xs text-risco-baixo",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, {
								className: "size-4",
								"aria-hidden": true
							}),
							" ",
							feito,
							" — registrado na auditoria."
						]
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
				titulo: "Dados do equipamento",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dl", {
					className: "grid grid-cols-2 gap-3",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
							rotulo: "Velocidade",
							valor: `${atual.telemetria.velocidadeKmh.toFixed(0)} km/h`,
							mono: true
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
							rotulo: "Distância da água",
							valor: `${Math.round(atual.avaliacao.features.distanciaAguaM)} m`,
							mono: true
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
							rotulo: "Chuva 1 h",
							valor: `${atual.avaliacao.features.precipitacao1hMm} mm`,
							mono: true
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
							rotulo: "Último contato",
							valor: tempoRelativo(atual.ultimoContato)
						})
					]
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("a", {
				href: "tel:+5508007000000",
				className: "flex items-center justify-center gap-2 rounded-md border border-linha bg-superficie-alta py-3 text-sm font-medium",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Phone, {
					className: "size-4",
					"aria-hidden": true
				}), " Acionar central de assistência"]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "pb-6 text-center text-[11px] text-muted-foreground",
				children: "Protótipo acadêmico · orientação preventiva, não substitui o julgamento do operador."
			})
		]
	});
}
//#endregion
export { Condutor as component };
