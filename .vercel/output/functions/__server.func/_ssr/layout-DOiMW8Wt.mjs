import { i as __toESM } from "../_runtime.mjs";
import { n as require_react, r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { $ as KeyRound, Ct as Boxes, E as ScrollText, H as Map, M as Radar, Ot as Activity, S as ShieldCheck, St as Building2, V as Menu, Y as ListChecks, Z as LayoutDashboard, it as FileText, l as TriangleAlert, lt as Cpu, p as Tractor, q as LogOut, r as Wrench, s as Users, tt as GitCompare, w as Settings, wt as Bot, xt as ChartColumn, yt as ChevronDown } from "../_libs/lucide-react.mjs";
import { t as Botao } from "./comuns-B02plO_7.mjs";
import { t as supabase } from "./client-BH36c4Ch.mjs";
import { g as Link, l as useRouterState, v as useNavigate } from "../_libs/@tanstack/react-router+[...].mjs";
import { _ as useEstado, h as useCatalogo, v as useMotor } from "./estado-DEL90OQy.mjs";
import { c as SeloSintetico, n as SeloIA } from "./selos-r0frgZRy.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/layout-DOiMW8Wt.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
var NAV = [
	{
		para: "/painel",
		rotulo: "Dashboard",
		icone: LayoutDashboard,
		perfis: [
			"gestor",
			"analista",
			"admin",
			"tecnico"
		],
		grupo: "Operação"
	},
	{
		para: "/alertas",
		rotulo: "Centro de alertas",
		icone: TriangleAlert,
		perfis: [
			"gestor",
			"analista",
			"admin"
		],
		grupo: "Operação"
	},
	{
		para: "/mapa",
		rotulo: "Mapa operacional",
		icone: Map,
		perfis: [
			"gestor",
			"analista",
			"admin",
			"tecnico"
		],
		grupo: "Operação"
	},
	{
		para: "/equipamentos",
		rotulo: "Equipamentos",
		icone: Tractor,
		perfis: [
			"gestor",
			"analista",
			"admin",
			"tecnico"
		],
		grupo: "Operação"
	},
	{
		para: "/ia",
		rotulo: "Painel da IA",
		icone: Bot,
		perfis: [
			"gestor",
			"analista",
			"admin"
		],
		grupo: "Inteligência"
	},
	{
		para: "/ia/inbox",
		rotulo: "Inbox de ações",
		icone: ListChecks,
		perfis: [
			"gestor",
			"analista",
			"admin"
		],
		grupo: "Inteligência"
	},
	{
		para: "/comparar",
		rotulo: "Comparação",
		icone: GitCompare,
		perfis: [
			"gestor",
			"analista",
			"admin"
		],
		grupo: "Inteligência"
	},
	{
		para: "/campo-3d",
		rotulo: "Campo 3D",
		icone: Boxes,
		perfis: [
			"gestor",
			"analista",
			"admin",
			"tecnico"
		],
		grupo: "Inteligência"
	},
	{
		para: "/portfolio",
		rotulo: "Portfólio Sompo",
		icone: Building2,
		perfis: ["analista", "admin"],
		grupo: "Sompo"
	},
	{
		para: "/auditoria",
		rotulo: "Auditoria",
		icone: ScrollText,
		perfis: [
			"analista",
			"admin",
			"gestor"
		],
		grupo: "Sompo"
	},
	{
		para: "/relatorios",
		rotulo: "Relatórios",
		icone: FileText,
		perfis: [
			"gestor",
			"analista",
			"admin"
		],
		grupo: "Sompo"
	},
	{
		para: "/dispositivos",
		rotulo: "Dispositivos",
		icone: Cpu,
		perfis: ["tecnico", "admin"],
		grupo: "Campo"
	},
	{
		para: "/provisionamento",
		rotulo: "Provisionamento",
		icone: Wrench,
		perfis: ["tecnico", "admin"],
		grupo: "Campo",
		somenteReal: true
	},
	{
		para: "/simulacao",
		rotulo: "Central de simulação",
		icone: Radar,
		perfis: [
			"tecnico",
			"admin",
			"gestor",
			"analista"
		],
		grupo: "Campo"
	},
	{
		para: "/saude",
		rotulo: "Saúde do sistema",
		icone: Activity,
		perfis: [
			"tecnico",
			"admin",
			"analista"
		],
		grupo: "Campo"
	},
	{
		para: "/configuracoes",
		rotulo: "Configurações",
		icone: Settings,
		perfis: ["admin"],
		grupo: "Administração",
		somenteReal: true
	},
	{
		para: "/usuarios",
		rotulo: "Usuários e perfis",
		icone: Users,
		perfis: ["admin"],
		grupo: "Administração",
		somenteReal: true
	},
	{
		para: "/fazendas",
		rotulo: "Fazendas e unidades",
		icone: Building2,
		perfis: ["admin", "gestor"],
		grupo: "Administração"
	},
	{
		para: "/acesso-local",
		rotulo: "Acesso local",
		icone: KeyRound,
		perfis: ["admin"],
		grupo: "Administração",
		somenteReal: true
	},
	{
		para: "/documentacao",
		rotulo: "Documentação",
		icone: ChartColumn,
		perfis: [
			"admin",
			"analista",
			"gestor",
			"tecnico",
			"condutor"
		],
		grupo: "Administração"
	}
];
var GRUPOS = [
	"Operação",
	"Inteligência",
	"Sompo",
	"Campo",
	"Administração"
];
var PERFIS_VISUALIZACAO = [
	{
		id: "admin",
		rotulo: "Administrador"
	},
	{
		id: "gestor",
		rotulo: "Gestor de frota"
	},
	{
		id: "analista",
		rotulo: "Analista Sompo"
	},
	{
		id: "tecnico",
		rotulo: "Técnico de campo"
	},
	{
		id: "condutor",
		rotulo: "Condutor"
	}
];
function Shell({ children, rail }) {
	const estado = useEstado();
	const catalogo = useCatalogo();
	const motor = useMotor();
	const navigate = useNavigate();
	const rota = useRouterState({ select: (s) => s.location.pathname });
	const [aberto, setAberto] = (0, import_react.useState)(false);
	const [trocaAberta, setTrocaAberta] = (0, import_react.useState)(false);
	const perfil = estado.sessao?.perfil ?? "gestor";
	const real = estado.sessao?.real ?? false;
	const local = estado.sessao?.origem === "local";
	/** Sessão própria (Supabase ou acesso local), em oposição à lente "visualizar como". */
	const autenticado = real || local;
	const itens = NAV.filter((i) => i.perfis.includes(perfil) && (!i.somenteReal || autenticado));
	const fazenda = catalogo.FAZENDAS.find((f) => f.id === estado.sessao?.fazendaId);
	const cliente = catalogo.CLIENTES.find((c) => c.id === fazenda?.clienteId);
	const criticos = estado.estados.filter((e) => e.avaliacao.faixa === "critico").length;
	const naoLidos = estado.alertas.filter((a) => a.estado === "novo").length;
	const comSimulado = estado.estados.some((e) => e.telemetria.simulado);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "min-h-screen bg-background",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", {
			className: `fixed inset-y-0 left-0 z-40 w-60 border-r border-linha bg-painel transition-transform lg:translate-x-0 ${aberto ? "translate-x-0" : "-translate-x-full"}`,
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex h-14 items-center gap-2 border-b border-linha px-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, {
					className: "size-5 text-primary",
					"aria-hidden": true
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "leading-tight",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-sm font-semibold",
						children: "Agro Risco"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-[10px] uppercase tracking-widest text-muted-foreground",
						children: "Challenge Sompo"
					})]
				})]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("nav", {
				className: "flex h-[calc(100vh-3.5rem)] flex-col gap-4 overflow-y-auto p-3 pb-8",
				"aria-label": "Navegação principal",
				children: [GRUPOS.map((g) => {
					const doGrupo = itens.filter((i) => i.grupo === g);
					if (!doGrupo.length) return null;
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "px-2 pb-1 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/70",
						children: g
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "space-y-0.5",
						children: doGrupo.map((i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Link, {
							to: i.para,
							className: "nav-item",
							onClick: () => setAberto(false),
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(i.icone, {
									className: "size-4 shrink-0",
									"aria-hidden": true
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "flex-1 truncate",
									children: i.rotulo
								}),
								i.para === "/alertas" && naoLidos > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "selo selo-critico numero",
									children: naoLidos
								})
							]
						}, i.para))
					})] }, g);
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mt-auto space-y-2 border-t border-linha pt-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Link, {
						to: "/condutor",
						className: "nav-item",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Tractor, {
							className: "size-4",
							"aria-hidden": true
						}), " Experiência do condutor"]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
						variante: "fantasma",
						tamanho: "sm",
						className: "w-full justify-start",
						onClick: () => {
							if (real) supabase.auth.signOut();
							motor?.sair();
							navigate({ to: "/" });
						},
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LogOut, {
							className: "size-4",
							"aria-hidden": true
						}), " Sair"]
					})]
				})]
			})]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "lg:pl-60",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
					className: "sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-linha bg-painel/95 px-4 backdrop-blur",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							className: "lg:hidden",
							onClick: () => setAberto((v) => !v),
							"aria-label": "Abrir navegação",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Menu, { className: "size-5" })
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "min-w-0 flex-1",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "truncate text-sm font-medium",
								children: [
									cliente?.nome ?? "Todos os clientes",
									" ",
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-muted-foreground",
										children: "/"
									}),
									" ",
									fazenda?.nome ?? "—"
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "truncate text-[11px] text-muted-foreground",
								children: [
									fazenda ? `${fazenda.municipio}/${fazenda.uf} · ${fazenda.areaHa} ha` : "Selecione uma unidade",
									" ",
									"·",
									" ",
									estado.carregando ? "sincronizando com o banco…" : `${estado.estados.length} máquina(s) reportando`
								]
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "hidden items-center gap-2 md:flex",
							children: [
								criticos > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Link, {
									to: "/alertas",
									className: "selo selo-critico",
									children: [criticos, " crítico(s) agora"]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: `selo ${comSimulado ? "selo-simulado" : "selo-baixo"}`,
									children: comSimulado ? "frota com telemetria simulada" : "dados reais"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloSintetico, {}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
									to: "/selecionar-unidade",
									className: "selo selo-neutro",
									children: "Trocar unidade"
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2 border-l border-linha pl-3",
							children: [autenticado && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "relative",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									onClick: () => setTrocaAberta((v) => !v),
									className: "selo selo-neutro",
									"aria-haspopup": "listbox",
									"aria-expanded": trocaAberta,
									title: "Trocar a lente de visualização sem sair da sessão real de superadmin",
									children: ["Visualizar como ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronDown, {
										className: "size-3",
										"aria-hidden": true
									})]
								}), trocaAberta && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "absolute right-0 top-full z-40 mt-1 w-48 rounded-md border border-linha bg-popover p-1 shadow-flutuante",
									children: PERFIS_VISUALIZACAO.map((p) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										onClick: () => {
											motor?.definirPerfilVisualizacao(p.id);
											setTrocaAberta(false);
											navigate({ to: p.id === "condutor" ? "/condutor" : "/painel" });
										},
										className: `flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-xs hover:bg-superficie-alta ${perfil === p.id ? "text-primary" : "text-foreground"}`,
										children: p.rotulo
									}, p.id))
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "hidden text-right sm:block",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-xs font-medium leading-tight",
									children: estado.sessao?.usuario.nome ?? "Visitante"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "text-[10px] uppercase tracking-wide text-muted-foreground",
									children: [
										perfil,
										real && " · superadmin real",
										local && " · acesso local"
									]
								})]
							})]
						})
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: rail ? "grid grid-cols-1 gap-4 p-4 xl:grid-cols-[minmax(0,1fr)_340px]" : "p-4",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("main", {
						className: "min-w-0",
						id: "conteudo",
						children
					}), rail && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", {
						className: "min-w-0 space-y-4",
						"aria-label": "Insights da IA",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "flex items-center gap-2",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloIA, { texto: "Rail de inteligência" })
						}), rail]
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("footer", {
					className: "border-t border-linha px-4 py-3 text-[11px] text-muted-foreground",
					children: ["Protótipo acadêmico · Challenge Sompo Seguros · scores produzidos por modelo treinado exclusivamente com dados sintéticos · telemetria do modo simulado não provém de hardware físico. Rota atual: ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "numero",
						children: rota
					})]
				})
			]
		})]
	});
}
function Cabecalho({ titulo, descricao, acoes }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "mb-4 flex flex-wrap items-end justify-between gap-3",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
			className: "text-xl font-semibold tracking-tight",
			children: titulo
		}), descricao && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mt-0.5 max-w-3xl text-xs text-muted-foreground",
			children: descricao
		})] }), acoes && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "flex flex-wrap items-center gap-2",
			children: acoes
		})]
	});
}
//#endregion
export { Shell as n, Cabecalho as t };
