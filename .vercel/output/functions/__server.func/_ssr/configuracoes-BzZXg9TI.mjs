import { i as __toESM } from "../_runtime.mjs";
import { n as require_react, r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { D as Save, X as Link2, dt as Cloud, gt as CircleQuestionMark, ht as CircleX, l as TriangleAlert, lt as Cpu, t as Zap, ut as Copy, v as SlidersVertical, vt as CircleCheck, wt as Bot } from "../_libs/lucide-react.mjs";
import { a as Painel, c as dataHora, t as Botao } from "./comuns-B02plO_7.mjs";
import { g as Link } from "../_libs/@tanstack/react-router+[...].mjs";
import { c as listarConfiguracoes, g as testarIntegracao, h as salvarPoliticas, m as salvarConfiguracao, s as lerPoliticas } from "./admin.functions-DRygc-UJ.mjs";
import { _ as useEstado, v as useMotor } from "./estado-DEL90OQy.mjs";
import { n as Shell, t as Cabecalho } from "./layout-DOiMW8Wt.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/configuracoes-BzZXg9TI.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
var CAMPO_SECRETO = /chave|secret|token|senha|apiKey/i;
/** Um campo do JSON de configuração, com tipo de input inferido do valor atual. */
function CampoConfig({ chave, valor, onChange }) {
	const rotulo = chave.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
	if (typeof valor === "boolean") return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
		className: "flex items-center justify-between gap-3 py-1.5 text-sm",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "text-muted-foreground",
			children: rotulo
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
			type: "checkbox",
			checked: valor,
			onChange: (e) => onChange(e.target.checked),
			className: "size-4 accent-primary"
		})]
	});
	if (typeof valor === "number") return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
		className: "block text-xs text-muted-foreground",
		children: [rotulo, /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
			type: "number",
			value: valor,
			onChange: (e) => onChange(e.target.value === "" ? 0 : Number(e.target.value)),
			className: "numero mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm text-foreground"
		})]
	});
	const secreto = CAMPO_SECRETO.test(chave);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
		className: "block text-xs text-muted-foreground",
		children: [rotulo, /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
			type: secreto ? "password" : "text",
			value: valor ?? "",
			placeholder: secreto ? "••••••••" : void 0,
			onChange: (e) => onChange(e.target.value),
			className: "mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm text-foreground",
			autoComplete: "off"
		})]
	});
}
/** Renderiza um input por chave do objeto `valor` — usado para as integrações de schema simples (APIs abertas, hardware). */
function FormularioConfigGenerico({ valor, onChange }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "grid grid-cols-1 gap-2.5 sm:grid-cols-2",
		children: Object.entries(valor).map(([k, v]) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CampoConfig, {
			chave: k,
			valor: v,
			onChange: (novo) => onChange({
				...valor,
				[k]: novo
			})
		}, k))
	});
}
function SeloTeste({ status }) {
	if (!status) return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
		className: "selo selo-neutro",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleQuestionMark, {
			className: "size-3",
			"aria-hidden": true
		}), " nunca testado"]
	});
	if (status === "ok") return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
		className: "selo selo-baixo",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, {
			className: "size-3",
			"aria-hidden": true
		}), " ok"]
	});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
		className: "selo selo-critico",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleX, {
			className: "size-3",
			"aria-hidden": true
		}), " falha"]
	});
}
function CartaoIntegracao({ titulo, descricao, ativo, onToggleAtivo, ultimoTeste, onTestar, testando, onSalvar, salvando, children }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Painel, {
		titulo,
		acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "flex items-center gap-2",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloTeste, { status: ultimoTeste?.status }), onToggleAtivo && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
				className: "flex items-center gap-1.5 text-[11px] text-muted-foreground",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
					type: "checkbox",
					checked: ativo,
					onChange: (e) => onToggleAtivo(e.target.checked),
					className: "size-3.5 accent-primary"
				}), "ativo"]
			})]
		}),
		children: [
			descricao && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mb-3 text-xs text-muted-foreground",
				children: descricao
			}),
			children,
			ultimoTeste?.em && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "mt-3 text-[11px] text-muted-foreground",
				children: [
					"Último teste ",
					dataHora(ultimoTeste.em),
					ultimoTeste.latenciaMs != null && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "numero",
						children: [
							" · ",
							ultimoTeste.latenciaMs,
							" ms"
						]
					}),
					ultimoTeste.detalhe && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [" · ", ultimoTeste.detalhe] })
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-3 flex gap-2 border-t border-linha pt-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
					tamanho: "sm",
					onClick: onTestar,
					disabled: testando,
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Zap, {
							className: "size-3.5",
							"aria-hidden": true
						}),
						" ",
						testando ? "Testando…" : "Testar agora"
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
					tamanho: "sm",
					variante: "primario",
					onClick: onSalvar,
					disabled: salvando,
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Save, {
							className: "size-3.5",
							"aria-hidden": true
						}),
						" ",
						salvando ? "Salvando…" : "Salvar"
					]
				})]
			})
		]
	});
}
var ABAS = [
	{
		id: "ia",
		rotulo: "Provedores de IA",
		icone: Bot
	},
	{
		id: "apis",
		rotulo: "APIs abertas",
		icone: Cloud
	},
	{
		id: "hardware",
		rotulo: "Rastreadores e hardware",
		icone: Cpu
	},
	{
		id: "politicas",
		rotulo: "Políticas de risco",
		icone: SlidersVertical
	}
];
function Configuracoes() {
	const motor = useMotor();
	const sessaoLocal = useEstado().sessao?.origem === "local";
	const [aba, setAba] = (0, import_react.useState)("ia");
	const [linhas, setLinhas] = (0, import_react.useState)([]);
	const [edicoes, setEdicoes] = (0, import_react.useState)({});
	const [ativos, setAtivos] = (0, import_react.useState)({});
	const [testando, setTestando] = (0, import_react.useState)({});
	const [salvando, setSalvando] = (0, import_react.useState)({});
	const [resultadoTeste, setResultadoTeste] = (0, import_react.useState)({});
	const [politicas, setPoliticas] = (0, import_react.useState)(null);
	const [salvandoPoliticas, setSalvandoPoliticas] = (0, import_react.useState)(false);
	const [erro, setErro] = (0, import_react.useState)(null);
	const [carregando, setCarregando] = (0, import_react.useState)(true);
	const carregar = async () => {
		setCarregando(true);
		try {
			const [confs, pol] = await Promise.all([listarConfiguracoes(), lerPoliticas()]);
			setLinhas(confs);
			const ed = {};
			const at = {};
			const rt = {};
			for (const c of confs) {
				ed[c.chave] = c.chave === "ia" ? {
					chaveApi: "",
					custoEstimadoPorChamadaBRL: .05,
					...c.valor
				} : c.valor;
				at[c.chave] = c.ativo;
				rt[c.chave] = {
					em: c.ultimo_teste_em,
					status: c.ultimo_teste_status,
					detalhe: c.ultimo_teste_detalhe,
					latenciaMs: c.ultimo_teste_latencia_ms
				};
			}
			setEdicoes(ed);
			setAtivos(at);
			setResultadoTeste(rt);
			setPoliticas(pol);
			setErro(null);
		} catch (e) {
			setErro(e instanceof Error ? e.message : "Falha ao carregar configurações — confirme que está autenticado como superadmin.");
		} finally {
			setCarregando(false);
		}
	};
	(0, import_react.useEffect)(() => {
		carregar();
	}, []);
	const testar = async (chave) => {
		setTestando((s) => ({
			...s,
			[chave]: true
		}));
		try {
			const r = await testarIntegracao({ data: { chave } });
			setResultadoTeste((s) => ({
				...s,
				[chave]: {
					em: (/* @__PURE__ */ new Date()).toISOString(),
					status: r.status === "ok" ? "ok" : "falha",
					detalhe: r.detalhe,
					latenciaMs: r.latencia
				}
			}));
		} catch (e) {
			setResultadoTeste((s) => ({
				...s,
				[chave]: {
					em: (/* @__PURE__ */ new Date()).toISOString(),
					status: "falha",
					detalhe: e instanceof Error ? e.message : "erro",
					latenciaMs: null
				}
			}));
		} finally {
			setTestando((s) => ({
				...s,
				[chave]: false
			}));
		}
	};
	const salvar = async (chave) => {
		setSalvando((s) => ({
			...s,
			[chave]: true
		}));
		try {
			await salvarConfiguracao({ data: {
				chave,
				valor: edicoes[chave] ?? {},
				...ativos[chave] === void 0 ? {} : { ativo: ativos[chave] }
			} });
			if (chave === "osm_tiles" || chave === "osrm") motor?.definirConfigMapa({
				tileUrl: String(edicoes["osm_tiles"]?.["url"] ?? "https://tile.openstreetmap.org/{z}/{x}/{y}.png"),
				atribuicao: String(edicoes["osm_tiles"]?.["atribuicao"] ?? "© OpenStreetMap contributors"),
				osrmUrl: String(edicoes["osrm"]?.["url"] ?? "https://router.project-osrm.org")
			});
		} catch (e) {
			setErro(e instanceof Error ? e.message : "Falha ao salvar.");
		} finally {
			setSalvando((s) => ({
				...s,
				[chave]: false
			}));
		}
	};
	const salvarPoliticasAgora = async () => {
		if (!politicas) return;
		setSalvandoPoliticas(true);
		try {
			await salvarPoliticas({ data: { valor: politicas } });
			motor?.definirPoliticas(politicas);
		} catch (e) {
			setErro(e instanceof Error ? e.message : "Falha ao salvar políticas.");
		} finally {
			setSalvandoPoliticas(false);
		}
	};
	const porCategoria = (0, import_react.useMemo)(() => {
		const m = /* @__PURE__ */ new Map();
		for (const l of linhas) m.set(l.categoria, [...m.get(l.categoria) ?? [], l]);
		return m;
	}, [linhas]);
	const linhaIA = linhas.find((l) => l.chave === "ia");
	const endpointIngestao = typeof window !== "undefined" ? `${window.location.origin}/api/public/telemetria` : "/api/public/telemetria";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, { children: [
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cabecalho, {
			titulo: "Configurações",
			descricao: "Painel de superadmin: chaves de API, provedores de IA, integrações abertas, hardware embarcado e políticas de risco. Segredos nunca voltam ao navegador em texto puro — campos mascarados preservam o valor salvo se você não os alterar."
		}),
		sessaoLocal && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mb-3 flex items-start gap-2 rounded-md border border-risco-moderado/40 bg-risco-moderado-fraco px-3 py-2 text-xs text-risco-moderado",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, {
				className: "mt-0.5 size-4 shrink-0",
				"aria-hidden": true
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { children: [
				"Você entrou pelo",
				" ",
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
					to: "/acesso-local",
					className: "underline underline-offset-2",
					children: "acesso local"
				}),
				". Esta tela lê e grava no Supabase, então ela só passa a funcionar depois que as migrações forem aplicadas e as variáveis de ambiente do servidor estiverem cadastradas na Vercel."
			] })]
		}),
		erro && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mb-3 rounded-md border border-risco-critico/40 bg-risco-critico-fraco px-3 py-2 text-xs text-risco-critico",
			children: erro
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "mb-4 flex flex-wrap gap-1.5",
			children: ABAS.map((a) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				onClick: () => setAba(a.id),
				className: `selo ${aba === a.id ? "selo-ia" : "selo-neutro"}`,
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(a.icone, {
						className: "size-3",
						"aria-hidden": true
					}),
					" ",
					a.rotulo
				]
			}, a.id))
		}),
		carregando ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "p-4 text-sm text-muted-foreground",
			children: "Carregando configurações do servidor…"
		}) }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
			aba === "ia" && linhaIA && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-1 gap-3 lg:grid-cols-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(CartaoIntegracao, {
					titulo: "Provedor de IA generativa",
					descricao: "OpenAI ou Anthropic, sempre com chave própria. Sem provedor configurado, o sistema nunca quebra — cai para a lógica determinística já existente.",
					ativo: ativos["ia"] ?? true,
					onToggleAtivo: (v) => setAtivos((s) => ({
						...s,
						ia: v
					})),
					ultimoTeste: resultadoTeste["ia"],
					testando: testando["ia"] ?? false,
					onTestar: () => void testar("ia"),
					salvando: salvando["ia"] ?? false,
					onSalvar: () => void salvar("ia"),
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 gap-2.5 sm:grid-cols-2",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "block text-xs text-muted-foreground",
								children: ["Provedor", /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
									value: String(edicoes["ia"]?.["provedor"] ?? "determinístico"),
									onChange: (e) => setEdicoes((s) => ({
										...s,
										ia: {
											...s["ia"],
											provedor: e.target.value
										}
									})),
									className: "mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: "determinístico",
											children: "Nenhum — lógica determinística"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: "openai",
											children: "OpenAI (chave própria)"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: "anthropic",
											children: "Anthropic (chave própria)"
										})
									]
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CampoConfig, {
								chave: "modelo",
								valor: String(edicoes["ia"]?.["modelo"] ?? ""),
								onChange: (v) => setEdicoes((s) => ({
									...s,
									ia: {
										...s["ia"],
										modelo: v
									}
								}))
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CampoConfig, {
								chave: "chaveApi",
								valor: String(edicoes["ia"]?.["chaveApi"] ?? ""),
								onChange: (v) => setEdicoes((s) => ({
									...s,
									ia: {
										...s["ia"],
										chaveApi: v
									}
								}))
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CampoConfig, {
								chave: "temperatura",
								valor: Number(edicoes["ia"]?.["temperatura"] ?? .2),
								onChange: (v) => setEdicoes((s) => ({
									...s,
									ia: {
										...s["ia"],
										temperatura: v
									}
								}))
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CampoConfig, {
								chave: "maxTokens",
								valor: Number(edicoes["ia"]?.["maxTokens"] ?? 700),
								onChange: (v) => setEdicoes((s) => ({
									...s,
									ia: {
										...s["ia"],
										maxTokens: v
									}
								}))
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CampoConfig, {
								chave: "limiteDiaBRL",
								valor: Number(edicoes["ia"]?.["limiteDiaBRL"] ?? 20),
								onChange: (v) => setEdicoes((s) => ({
									...s,
									ia: {
										...s["ia"],
										limiteDiaBRL: v
									}
								}))
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CampoConfig, {
								chave: "custoEstimadoPorChamadaBRL",
								valor: Number(edicoes["ia"]?.["custoEstimadoPorChamadaBRL"] ?? .05),
								onChange: (v) => setEdicoes((s) => ({
									...s,
									ia: {
										...s["ia"],
										custoEstimadoPorChamadaBRL: v
									}
								}))
							})
						]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "mt-2 text-[11px] text-muted-foreground",
						children: [
							"Modelo — exemplos: OpenAI ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
								className: "numero",
								children: "gpt-4.1"
							}),
							" ou",
							" ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
								className: "numero",
								children: "gpt-5"
							}),
							"; Anthropic",
							" ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
								className: "numero",
								children: "claude-sonnet-5"
							}),
							" ou",
							" ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
								className: "numero",
								children: "claude-opus-5"
							}),
							". O limite diário é uma estimativa (nº de chamadas × custo estimado por chamada), não o faturamento exato do provedor."
						]
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
					titulo: "Como a IA real é usada no produto",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("ul", {
						className: "space-y-2 text-xs text-muted-foreground",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [
								"• ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
									className: "text-foreground",
									children: "Resumo operacional"
								}),
								" (Dashboard e Painel da IA): narrativa gerada pelo modelo a partir do estado calculado deterministicamente."
							] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [
								"• ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
									className: "text-foreground",
									children: "Perguntar à IA"
								}),
								" (Painel da IA): pergunta livre respondida com o contexto operacional atual como grounding."
							] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: "• Toda chamada real fica registrada na auditoria do servidor com custo estimado, para o limite diário funcionar mesmo entre sessões diferentes." }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: "• Sem chave configurada, as mesmas telas continuam funcionando com a lógica determinística de src/dominio/ia.ts — nunca ficam vazias." })
						]
					})
				})]
			}),
			aba === "apis" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "grid grid-cols-1 gap-3 lg:grid-cols-2",
				children: (porCategoria.get("apis_abertas") ?? []).map((l) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CartaoIntegracao, {
					titulo: l.rotulo,
					ativo: ativos[l.chave] ?? true,
					onToggleAtivo: (v) => setAtivos((s) => ({
						...s,
						[l.chave]: v
					})),
					ultimoTeste: resultadoTeste[l.chave],
					testando: testando[l.chave] ?? false,
					onTestar: () => void testar(l.chave),
					salvando: salvando[l.chave] ?? false,
					onSalvar: () => void salvar(l.chave),
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FormularioConfigGenerico, {
						valor: edicoes[l.chave] ?? {},
						onChange: (v) => setEdicoes((s) => ({
							...s,
							[l.chave]: v
						}))
					})
				}, l.chave))
			}),
			aba === "hardware" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-1 gap-3 lg:grid-cols-2",
				children: [(porCategoria.get("hardware") ?? []).map((l) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CartaoIntegracao, {
					titulo: l.rotulo,
					ativo: ativos[l.chave] ?? true,
					onToggleAtivo: (v) => setAtivos((s) => ({
						...s,
						[l.chave]: v
					})),
					ultimoTeste: resultadoTeste[l.chave],
					testando: testando[l.chave] ?? false,
					onTestar: () => void testar(l.chave),
					salvando: salvando[l.chave] ?? false,
					onSalvar: () => void salvar(l.chave),
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FormularioConfigGenerico, {
						valor: edicoes[l.chave] ?? {},
						onChange: (v) => setEdicoes((s) => ({
							...s,
							[l.chave]: v
						}))
					})
				}, l.chave)), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Painel, {
					titulo: "Endpoint de ingestão real (o que o ESP32 chama)",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("code", {
							className: "numero flex-1 truncate rounded border border-linha bg-background px-2 py-1.5 text-xs",
							children: ["POST ", endpointIngestao]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
							tamanho: "sm",
							onClick: () => {
								navigator.clipboard.writeText(endpointIngestao);
							},
							titulo: "Copiar URL",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, {
								className: "size-3.5",
								"aria-hidden": true
							})
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "mt-2 text-xs text-muted-foreground",
						children: [
							"Autenticado por token de dispositivo (gerado uma vez em",
							" ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link2, {
								className: "inline size-3",
								"aria-hidden": true
							}),
							" /provisionamento). Parâmetros:",
							" ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
								className: "numero",
								children: "id, token, lat, lon, timestamp, speed(nós), bearing, altitude, sat, hdop, impacto(g), vbat, fw, fix, fallback"
							}),
							" ",
							"— via querystring ou corpo JSON/form. Contrato completo em /documentacao."
						]
					})]
				})]
			}),
			aba === "politicas" && politicas && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Painel, {
				titulo: "Políticas e limiares de risco",
				acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
					tamanho: "sm",
					variante: "primario",
					onClick: () => void salvarPoliticasAgora(),
					disabled: salvandoPoliticas,
					children: salvandoPoliticas ? "Salvando…" : "Salvar políticas"
				}),
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mb-3 text-xs text-muted-foreground",
					children: "Persistidas no servidor e válidas para todos os usuários — inclusive a ingestão real de telemetria."
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3",
					children: Object.entries(politicas).map(([k, v]) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CampoConfig, {
						chave: k,
						valor: v,
						onChange: (novo) => setPoliticas((s) => ({
							...s ?? {},
							[k]: novo
						}))
					}, k))
				})]
			})
		] })
	] });
}
//#endregion
export { Configuracoes as component };
