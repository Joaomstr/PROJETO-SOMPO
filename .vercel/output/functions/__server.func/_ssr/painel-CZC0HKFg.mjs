import { i as __toESM } from "../_runtime.mjs";
import { n as require_react, r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { A as RefreshCw, J as LoaderCircle, Ot as Activity, _ as Sparkles, bt as Check, ct as Database, l as TriangleAlert, mt as Circle, nt as Gauge, wt as Bot, y as Signal } from "../_libs/lucide-react.mjs";
import { a as Painel, i as KPI, l as tempoRelativo, o as Vazio, r as EsqueletoPainel, t as Botao } from "./comuns-B02plO_7.mjs";
import { g as Link } from "../_libs/@tanstack/react-router+[...].mjs";
import { _ as useEstado, f as priorizar, g as useEscopo, h as useCatalogo, v as useMotor } from "./estado-DEL90OQy.mjs";
import { a as SeloRisco, n as SeloIA, r as SeloOnline, t as SeloDegradado } from "./selos-r0frgZRy.mjs";
import { n as Shell, t as Cabecalho } from "./layout-DOiMW8Wt.mjs";
import { i as MiniLinha } from "./graficos-BMDbRYet.mjs";
import { t as RailIA } from "./rail-ia-Dq8MUarw.mjs";
import { t as diagnosticoBanco } from "./catalogo.functions-DWm_lJXM.mjs";
import { t as gerarResumoIA } from "./ia.functions-B__cclZE.mjs";
import { t as MapaOperacional } from "./mapa-DPm0LMPo.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/painel-CZC0HKFg.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
/**
* O que aparece no lugar de um dashboard vazio.
*
* Um portal recém-instalado não tem frota, nem telemetria, nem alertas — e um
* painel de zeros não diz se está quebrado ou só vazio. Esta tela responde
* exatamente isso: qual passo já está feito, qual falta, e o link para fazê-lo.
*/
function EstadoInicial() {
	const estado = useEstado();
	const catalogo = useCatalogo();
	const motor = useMotor();
	const [diag, setDiag] = (0, import_react.useState)(null);
	const [verificando, setVerificando] = (0, import_react.useState)(false);
	const real = estado.sessao?.real ?? false;
	(0, import_react.useEffect)(() => {
		if (!real) return;
		let vivo = true;
		setVerificando(true);
		diagnosticoBanco().then((d) => {
			if (vivo) setDiag(d);
		}).catch(() => {}).finally(() => {
			if (vivo) setVerificando(false);
		});
		return () => {
			vivo = false;
		};
	}, [real]);
	const faltando = diag?.tabelas.filter((t) => !t.ok) ?? [];
	const schemaOk = diag ? diag.completo : null;
	const passos = [
		{
			feito: schemaOk === true,
			titulo: "Aplicar o schema no Supabase",
			descricao: schemaOk === true ? "Todas as tabelas esperadas existem no projeto conectado." : schemaOk === false ? `Faltam ${faltando.length} tabela(s): ${faltando.map((t) => t.tabela).join(", ")}. Cole supabase/consolidado/schema-completo.sql no SQL Editor do projeto.` : verificando ? "Verificando o schema do projeto conectado…" : "Não verificado: entre com o superadmin real para que a plataforma confira tabela a tabela. Se o banco estiver zerado, cole supabase/consolidado/schema-completo.sql no SQL Editor.",
			link: null
		},
		{
			feito: catalogo.CLIENTES.length > 0 && catalogo.FAZENDAS.length > 0,
			titulo: "Cadastrar cliente e fazenda",
			descricao: `${catalogo.CLIENTES.length} cliente(s) e ${catalogo.FAZENDAS.length} fazenda(s) cadastrados. A fazenda define a sede (lat/lon) e recebe as geofences de água.`,
			link: {
				para: "/fazendas",
				rotulo: "Abrir Fazendas"
			}
		},
		{
			feito: catalogo.EQUIPAMENTOS.length > 0,
			titulo: "Cadastrar equipamentos",
			descricao: `${catalogo.EQUIPAMENTOS.length} equipamento(s) na frota. Cada trator segurado que receberá um rastreador.`,
			link: {
				para: "/fazendas",
				rotulo: "Abrir Fazendas"
			}
		},
		{
			feito: catalogo.GEOFENCES.length > 0,
			titulo: "Mapear corpos d'água (geofences)",
			descricao: catalogo.GEOFENCES.length > 0 ? `${catalogo.GEOFENCES.length} área(s) mapeada(s).` : "Sem geofence, a distância de água não entra no score e toda avaliação sai degradada. Em /fazendas há busca automática via Overpass.",
			link: {
				para: "/fazendas",
				rotulo: "Buscar corpos d'água"
			}
		},
		{
			feito: catalogo.DISPOSITIVOS.length > 0,
			titulo: "Provisionar o rastreador",
			descricao: `${catalogo.DISPOSITIVOS.length} dispositivo(s) provisionado(s). Gera o token que o firmware usa para enviar telemetria.`,
			link: {
				para: "/provisionamento",
				rotulo: "Provisionar"
			}
		},
		{
			feito: estado.estados.length > 0,
			titulo: "Receber o primeiro pacote",
			descricao: "Ligue a placa em campo, ou dirija o trator no simulador 3D com o envio ativado — o painel liga sozinho quando o pacote chega.",
			link: {
				para: "/campo-3d",
				rotulo: "Abrir simulador"
			}
		}
	];
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-4",
		children: [
			estado.erroCarga && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-start gap-2 rounded-lg border border-risco-critico/40 bg-risco-critico-fraco p-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, {
					className: "mt-0.5 size-4 shrink-0 text-risco-critico",
					"aria-hidden": true
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-sm font-medium text-risco-critico",
					children: "Falha ao carregar o banco"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-0.5 text-xs text-risco-critico/90",
					children: estado.erroCarga
				})] })]
			}),
			!real && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-lg border border-risco-moderado/40 bg-risco-moderado-fraco p-3 text-xs text-risco-moderado",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "Sessão de acesso local." }), " A interface está aberta, mas nenhum dado do banco é carregado e nenhuma ação de administração funciona. Entre com o superadmin real na tela de login para operar o portal."]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Painel, {
				titulo: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "flex items-center gap-1.5",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Database, {
						className: "size-4 text-primary",
						"aria-hidden": true
					}), " Colocar o portal em operação"]
				}),
				acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
					tamanho: "sm",
					onClick: () => void motor?.carregarTudo(),
					disabled: estado.carregando,
					children: [estado.carregando ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, {
						className: "size-3.5 animate-spin",
						"aria-hidden": true
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, {
						className: "size-3.5",
						"aria-hidden": true
					}), "Atualizar"]
				}),
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mb-3 text-xs text-muted-foreground",
					children: "O portal opera apenas com dados reais — não há frota de demonstração. Estes são os passos que faltam para a primeira máquina aparecer no painel."
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ol", {
					className: "space-y-2",
					children: passos.map((p, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
						className: "flex items-start gap-2.5 rounded-md border border-linha bg-superficie p-2.5",
						children: [
							p.feito ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, {
								className: "mt-0.5 size-4 shrink-0 text-risco-baixo",
								"aria-hidden": true
							}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Circle, {
								className: "mt-0.5 size-4 shrink-0 text-muted-foreground",
								"aria-hidden": true
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0 flex-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: `text-sm font-medium ${p.feito ? "text-muted-foreground line-through" : ""}`,
									children: [
										i + 1,
										". ",
										p.titulo
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "mt-0.5 text-[11px] leading-relaxed text-muted-foreground",
									children: p.descricao
								})]
							}),
							!p.feito && p.link && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
								to: p.link.para,
								className: "selo selo-neutro shrink-0",
								children: p.link.rotulo
							})
						]
					}, i))
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
				titulo: "Chaves e integrações",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "text-xs text-muted-foreground",
					children: [
						"As APIs abertas (clima, mapa, rotas, corpos d'água) funcionam sem chave. Para os resumos e respostas com IA generativa, cole a chave da OpenAI ou da Anthropic em",
						" ",
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
							to: "/configuracoes",
							className: "text-primary underline-offset-4 hover:underline",
							children: "/configuracoes"
						}),
						" ",
						"e clique em Testar. Sem chave, o sistema continua funcionando com a lógica determinística — nunca quebra, apenas deixa de gerar texto livre."
					]
				})
			})
		]
	});
}
function Painel_() {
	const estado = useEstado();
	const catalogo = useCatalogo();
	const { permitidas, equipamentos } = useEscopo();
	const [selecionado, setSelecionado] = (0, import_react.useState)(null);
	const [resumoIA, setResumoIA] = (0, import_react.useState)(null);
	const [gerandoIA, setGerandoIA] = (0, import_react.useState)(false);
	const ids = (0, import_react.useMemo)(() => new Set(equipamentos.map((e) => e.id)), [equipamentos]);
	const estados = estado.estados.filter((e) => ids.has(e.equipamentoId));
	const alertas = estado.alertas.filter((a) => ids.has(a.equipamentoId));
	const fazendas = catalogo.FAZENDAS.filter((f) => permitidas.includes(f.id));
	const criticos = estados.filter((e) => e.avaliacao.faixa === "critico");
	const atencao = estados.filter((e) => e.avaliacao.faixa === "alto" || e.avaliacao.faixa === "moderado");
	const naoReconhecidos = alertas.filter((a) => a.estado === "novo");
	const offline = estados.filter((e) => !e.online);
	const media = estados.length ? Number((estados.reduce((a, e) => a + e.avaliacao.score, 0) / estados.length).toFixed(1)) : 0;
	const integOk = estado.integracoes.filter((i) => i.status === "ok").length;
	const prioridade = priorizar(estados, equipamentos, alertas);
	if (!estado.pronto && estado.carregando) return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cabecalho, {
		titulo: "Dashboard operacional",
		descricao: "Carregando frota, telemetria e alertas do banco…"
	}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "grade-12",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "col-span-12 painel",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(EsqueletoPainel, { linhas: 4 })
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "col-span-12 painel lg:col-span-8",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(EsqueletoPainel, { linhas: 8 })
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "col-span-12 painel lg:col-span-4",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(EsqueletoPainel, { linhas: 8 })
			})
		]
	})] });
	if (!estados.length) return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cabecalho, {
		titulo: "Dashboard operacional",
		descricao: "Nenhuma telemetria recebida ainda — o painel liga sozinho assim que o primeiro pacote chegar."
	}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(EstadoInicial, {})] });
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, {
		rail: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RailIA, {}),
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cabecalho, {
				titulo: "Dashboard operacional",
				descricao: "Primeira dobra com visão executiva da frota. Ordenação por risco, mapa com corpos d'água e recomendações proativas da IA no rail à direita.",
				acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
					to: "/mapa",
					className: "selo selo-neutro",
					children: "Abrir mapa completo"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
					to: "/alertas",
					className: "selo selo-neutro",
					children: "Ver alertas"
				})] })
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
						rotulo: "Críticos agora",
						valor: criticos.length,
						tom: "critico",
						icone: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "size-4 text-risco-critico" }),
						detalhe: "Faixa crítica no último ciclo"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
						rotulo: "Em atenção",
						valor: atencao.length,
						tom: "moderado",
						icone: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "size-4 text-risco-moderado" }),
						detalhe: "Moderado + alto"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
						rotulo: "Alertas não reconhecidos",
						valor: naoReconhecidos.length,
						tom: "alto",
						icone: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "size-4 text-risco-alto" }),
						detalhe: "Aguardando triagem"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
						rotulo: "Dispositivos offline",
						valor: offline.length,
						tom: offline.length ? "alto" : "baixo",
						icone: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Signal, { className: "size-4 text-muted-foreground" }),
						detalhe: "Sem telemetria no ciclo"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
						rotulo: "Score médio da frota",
						valor: media,
						tom: media >= 60 ? "alto" : media >= 35 ? "moderado" : "baixo",
						icone: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Gauge, { className: "size-4 text-muted-foreground" }),
						detalhe: `${estados.length} máquina(s) reportando`
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
						rotulo: "Saúde das integrações",
						valor: `${integOk}/${estado.integracoes.length}`,
						tom: integOk === estado.integracoes.length ? "baixo" : "moderado",
						icone: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Activity, { className: "size-4 text-muted-foreground" }),
						detalhe: "Fontes externas em cache"
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grade-12",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "col-span-12 space-y-4 xl:col-span-4",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
						titulo: "Lista priorizada por risco",
						semCorpo: true,
						acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloIA, { texto: "Ordenada pela IA" }),
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "max-h-[420px] overflow-y-auto",
							children: prioridade.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Vazio, {
								titulo: "Nenhum equipamento no escopo",
								descricao: "Selecione outra unidade ou verifique as permissões do perfil."
							}) : prioridade.slice(0, 12).map((p) => {
								const eq = equipamentos.find((x) => x.id === p.equipamentoId);
								const est = estados.find((x) => x.equipamentoId === p.equipamentoId);
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Link, {
									to: "/equipamentos/$id",
									params: { id: eq.id },
									className: "flex items-center gap-3 border-b border-linha/60 px-3 py-2 transition-colors hover:bg-superficie-alta",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "min-w-0 flex-1",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
												className: "truncate text-sm font-medium",
												children: eq.nome
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
												className: "truncate text-[11px] text-muted-foreground",
												children: p.motivo
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "w-16 shrink-0",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MiniLinha, { dados: est.historicoScore.slice(-12).map((h) => h.score) })
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloRisco, {
											faixa: est.avaliacao.faixa,
											score: est.avaliacao.score
										})
									]
								}, p.equipamentoId);
							})
						})
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
						titulo: "Alertas mais recentes",
						semCorpo: true,
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "max-h-72 overflow-y-auto",
							children: alertas.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Vazio, {
								titulo: "Sem alertas no período",
								descricao: "Nenhuma condição ultrapassou os limiares configurados."
							}) : alertas.slice(0, 8).map((a) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Link, {
								to: "/alertas/$id",
								params: { id: a.id },
								className: "block border-b border-linha/60 px-3 py-2 transition-colors hover:bg-superficie-alta",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "truncate text-sm",
										children: a.titulo
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "shrink-0 text-[11px] text-muted-foreground",
										children: tempoRelativo(a.criadoEm)
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mt-1 flex flex-wrap items-center gap-1.5",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloRisco, { faixa: a.severidade === "critico" ? "critico" : a.severidade === "alto" ? "alto" : "moderado" }),
										a.degradado && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloDegradado, {}),
										a.estado !== "novo" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "selo selo-neutro",
											children: a.estado
										})
									]
								})]
							}, a.id))
						})
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "col-span-12 space-y-4 xl:col-span-8",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
							titulo: "Mapa da frota com corpos d'água e camada de risco",
							semCorpo: true,
							acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-2",
								children: [selecionado && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
									to: "/equipamentos/$id",
									params: { id: selecionado },
									className: "selo selo-neutro",
									children: "Abrir selecionado"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
									to: "/mapa",
									className: "selo selo-neutro",
									children: "Expandir"
								})]
							}),
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MapaOperacional, {
								fazendas,
								equipamentos,
								estados,
								selecionado,
								aoSelecionar: setSelecionado,
								altura: 420,
								tileUrl: estado.configMapa.tileUrl,
								atribuicao: estado.configMapa.atribuicao
							})
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
							titulo: "Top equipamentos críticos",
							semCorpo: true,
							children: criticos.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Vazio, {
								titulo: "Nenhum equipamento em faixa crítica",
								descricao: "A operação segue sem exposição imediata. A IA continua monitorando deterioração antes do limiar."
							}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "overflow-x-auto",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
									className: "tabela",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Equipamento" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Condutor" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Driver dominante" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Água" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Solo" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Recomendação" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Estado" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Score" })
									] }) }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", { children: criticos.map((e) => {
										const eq = equipamentos.find((x) => x.id === e.equipamentoId);
										return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
												to: "/equipamentos/$id",
												params: { id: eq.id },
												className: "text-primary underline-offset-4 hover:underline",
												children: eq.nome
											}) }),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
												className: "text-muted-foreground",
												children: eq.condutor
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: e.avaliacao.drivers[0].rotulo }),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
												className: "numero",
												children: [e.avaliacao.features.distanciaAguaM, " m"]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
												className: "numero",
												children: [e.avaliacao.features.umidadeSoloPct, "%"]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
												className: "max-w-[240px] truncate",
												title: e.avaliacao.recomendacao.acao,
												children: e.avaliacao.recomendacao.acao
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloOnline, { online: e.online }) }),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloRisco, {
												faixa: e.avaliacao.faixa,
												score: e.avaliacao.score
											}) })
										] }, e.equipamentoId);
									}) })]
								})
							})
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
							titulo: "Resumo operacional do dia",
							acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
								tamanho: "sm",
								variante: "ia",
								disabled: gerandoIA || !estado.resumoIA,
								onClick: async () => {
									if (!estado.resumoIA) return;
									setGerandoIA(true);
									try {
										const contexto = `Título: ${estado.resumoIA.titulo}\nExecutivo: ${estado.resumoIA.executivo}\nOperacional: ${estado.resumoIA.operacional}\nTécnico: ${estado.resumoIA.tecnico}\nDestaques: ${estado.resumoIA.destaques.join("; ") || "nenhum"}`;
										setResumoIA(await gerarResumoIA({ data: { contextoOperacional: contexto } }));
									} finally {
										setGerandoIA(false);
									}
								},
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, {
										className: "size-3.5",
										"aria-hidden": true
									}),
									" ",
									gerandoIA ? "Gerando…" : "Gerar com IA real"
								]
							}),
							children: resumoIA?.real ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-sm leading-relaxed text-foreground",
								children: resumoIA.texto
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "mt-2 flex items-center gap-1.5 text-[11px] text-ia",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Bot, {
										className: "size-3",
										"aria-hidden": true
									}),
									" Gerado por ",
									resumoIA.provedor,
									" (",
									resumoIA.modelo,
									")"
								]
							})] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-sm leading-relaxed text-foreground",
									children: estado.resumoIA?.executivo
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "mt-2 text-xs leading-relaxed text-muted-foreground",
									children: estado.resumoIA?.tecnico
								}),
								resumoIA?.motivoFallback && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "mt-2 text-[11px] text-muted-foreground",
									children: [
										"IA real não usada neste ciclo: ",
										resumoIA.motivoFallback,
										" — exibindo lógica determinística."
									]
								})
							] })
						})
					]
				})]
			})
		]
	});
}
//#endregion
export { Painel_ as component };
