import { i as __toESM } from "../_runtime.mjs";
import { n as require_react, r as require_jsx_runtime, t as QueryClientProvider } from "../_libs/react+tanstack__react-query.mjs";
import { c as HeadContent, d as createRouter, f as Outlet, g as Link, h as createRootRouteWithContext, m as createFileRoute, p as lazyRouteComponent, s as Scripts, y as useRouter } from "../_libs/@tanstack/react-router+[...].mjs";
import { o as hashToken } from "./admin.functions-DRygc-UJ.mjs";
import { t as Toaster } from "../_libs/sonner.mjs";
import { i as climaComCache, n as ProvedorEstado, o as distanciaPoligono, r as avaliar, t as MECANICAS_NEUTRAS } from "./estado-DEL90OQy.mjs";
import { t as Route$24 } from "./alertas._id-vEV-ubSs.mjs";
import { t as Route$25 } from "./alertas.index-CIXraSkI.mjs";
import { t as Route$26 } from "./equipamentos._id-DtweCKEL.mjs";
import { t as Route$27 } from "./equipamentos.index-B4IG527t.mjs";
import { t as QueryClient } from "../_libs/tanstack__query-core.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/router-_dYtVmVh.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
var styles_default = "/assets/styles-BWKRtCJL.css";
var Toaster$1 = ({ ...props }) => {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Toaster, {
		className: "toaster group",
		toastOptions: { classNames: {
			toast: "group toast group-[.toaster]:bg-background group-[.toaster]:text-foreground group-[.toaster]:border-border group-[.toaster]:shadow-lg",
			description: "group-[.toast]:text-muted-foreground",
			actionButton: "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
			cancelButton: "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground"
		} },
		...props
	});
};
function NotFoundComponent() {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "flex min-h-screen items-center justify-center bg-background px-4",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "max-w-md text-center",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
					className: "numero text-7xl font-bold text-foreground",
					children: "404"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
					className: "mt-4 text-xl font-semibold text-foreground",
					children: "Página não encontrada"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-2 text-sm text-muted-foreground",
					children: "O endereço acessado não existe nesta plataforma ou foi movido. Verifique o link ou volte ao painel operacional."
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "mt-6 flex justify-center gap-2",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
						to: "/",
						className: "inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90",
						children: "Ir para o início"
					})
				})
			]
		})
	});
}
function ErrorComponent({ error, reset }) {
	(0, import_react.useEffect)(() => {
		console.error(error);
	}, [error]);
	const router = useRouter();
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "flex min-h-screen items-center justify-center bg-background px-4",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "max-w-md text-center",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
					className: "text-xl font-semibold tracking-tight text-foreground",
					children: "Esta página não carregou"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-2 text-sm text-muted-foreground",
					children: "Ocorreu uma falha no carregamento. Nenhum dado operacional foi perdido: o motor de risco continua processando os ciclos em segundo plano."
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-2 break-words text-xs text-muted-foreground",
					children: error.message
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mt-6 flex flex-wrap justify-center gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						onClick: () => {
							router.invalidate();
							reset();
						},
						className: "inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90",
						children: "Tentar novamente"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
						href: "/painel",
						className: "inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent",
						children: "Voltar ao painel"
					})]
				})
			]
		})
	});
}
var Route$23 = createRootRouteWithContext()({
	head: () => ({
		meta: [
			{ charSet: "utf-8" },
			{
				name: "viewport",
				content: "width=device-width, initial-scale=1"
			},
			{ title: "Agro Risco · Plataforma de risco para equipamentos agrícolas" },
			{
				name: "description",
				content: "Plataforma AI-first de monitoramento e prevenção de risco em equipamentos agrícolas segurados: telemetria, score explicável, alertas e auditoria."
			},
			{
				name: "author",
				content: "Challenge Sompo Seguros"
			},
			{
				property: "og:type",
				content: "website"
			},
			{
				name: "twitter:card",
				content: "summary_large_image"
			}
		],
		links: [
			{
				rel: "stylesheet",
				href: styles_default
			},
			{
				rel: "preconnect",
				href: "https://fonts.googleapis.com"
			},
			{
				rel: "preconnect",
				href: "https://fonts.gstatic.com",
				crossOrigin: "anonymous"
			},
			{
				rel: "stylesheet",
				href: "https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap"
			},
			{
				rel: "icon",
				href: "/favicon.svg",
				type: "image/svg+xml"
			},
			{
				rel: "alternate icon",
				href: "/favicon.ico",
				type: "image/x-icon"
			}
		]
	}),
	shellComponent: RootShell,
	component: RootComponent,
	notFoundComponent: NotFoundComponent,
	errorComponent: ErrorComponent
});
function RootShell({ children }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("html", {
		lang: "pt-BR",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("head", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(HeadContent, {}) }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("body", { children: [children, /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Scripts, {})] })]
	});
}
function RootComponent() {
	const { queryClient } = Route$23.useRouteContext();
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(QueryClientProvider, {
		client: queryClient,
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(ProvedorEstado, { children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
				href: "#conteudo",
				className: "sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-primary focus:px-3 focus:py-1.5 focus:text-primary-foreground",
				children: "Pular para o conteúdo"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Outlet, {}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Toaster$1, { position: "top-right" })
		] })
	});
}
var $$splitComponentImporter$21 = () => import("./routes-Cb8z1Vo_.mjs");
var Route$22 = createFileRoute("/")({
	head: () => ({ meta: [
		{ title: "Entrar · Agro Risco | Farm Guardian AI" },
		{
			name: "description",
			content: "Acesso administrativo único da plataforma de gestão de risco de equipamentos agrícolas segurados."
		},
		{
			property: "og:title",
			content: "Entrar · Agro Risco | Farm Guardian AI"
		},
		{
			property: "og:description",
			content: "Plataforma AI-first de risco para equipamentos agrícolas: telemetria, score explicável, alertas e auditoria."
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter$21, "component")
});
var $$splitComponentImporter$20 = () => import("./acesso-local-D42tI_Oi.mjs");
var Route$21 = createFileRoute("/acesso-local")({
	head: () => ({ meta: [
		{ title: "Acesso local · Agro Risco" },
		{
			name: "description",
			content: "Credencial de acesso à interface que não depende do Supabase: troca de e-mail e senha, e geração de hash para as variáveis de ambiente."
		},
		{
			property: "og:title",
			content: "Acesso local · Agro Risco"
		},
		{
			property: "og:description",
			content: "Gestão da credencial local da plataforma Agro Risco."
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter$20, "component")
});
var $$splitComponentImporter$19 = () => import("./auditoria-Bia7isaP.mjs");
var Route$20 = createFileRoute("/auditoria")({
	head: () => ({ meta: [
		{ title: "Trilha de auditoria · Agro Risco" },
		{
			name: "description",
			content: "Registro imutável de inferências, alertas, decisões da IA, ações humanas e mudanças de configuração, com insumos, saídas e versão do modelo."
		},
		{
			property: "og:title",
			content: "Trilha de auditoria · Agro Risco"
		},
		{
			property: "og:description",
			content: "Rastreabilidade completa de cada decisão automática e humana da plataforma."
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter$19, "component")
});
var $$splitComponentImporter$18 = () => import("./campo-3d-Dd5ciORP.mjs");
var Route$19 = createFileRoute("/campo-3d")({
	head: () => ({ meta: [
		{ title: "Campo 3D · Simulador da SAM-001" },
		{
			name: "description",
			content: "Simulador de máquinas agrícolas com física de veículo real — suspensão por roda, atrito lido do terreno e transmissão — que exercita a SAM-001 de ponta a ponta e envia telemetria pelo pipeline da plataforma."
		},
		{
			property: "og:title",
			content: "Campo 3D · Simulador da SAM-001"
		},
		{
			property: "og:description",
			content: "Simulação 3D dirigível que gera telemetria real no pipeline da plataforma."
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter$18, "component")
});
/** Uma linha do monitor serial, no formato que o firmware REV J imprime. */
var $$splitComponentImporter$17 = () => import("./comparar-CGPVCvM3.mjs");
var Route$18 = createFileRoute("/comparar")({
	head: () => ({ meta: [
		{ title: "Comparação de equipamentos · Agro Risco" },
		{
			name: "description",
			content: "Compare até quatro equipamentos lado a lado: score, drivers dominantes, telemetria e evolução do risco ao longo dos ciclos."
		},
		{
			property: "og:title",
			content: "Comparação de equipamentos · Agro Risco"
		},
		{
			property: "og:description",
			content: "Análise comparativa de risco entre máquinas da frota segurada."
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter$17, "component")
});
var $$splitComponentImporter$16 = () => import("./condutor-fLmj2A7a.mjs");
var Route$17 = createFileRoute("/condutor")({
	head: () => ({ meta: [
		{ title: "Experiência do condutor · Agro Risco" },
		{
			name: "description",
			content: "Orientação de campo simplificada: risco atual do equipamento, o que fazer agora e registro de check-in do condutor."
		},
		{
			property: "og:title",
			content: "Experiência do condutor · Agro Risco"
		},
		{
			property: "og:description",
			content: "Instrução única, clara e acionável para o operador do trator em campo."
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter$16, "component")
});
var $$splitComponentImporter$15 = () => import("./configuracoes-BzZXg9TI.mjs");
var Route$16 = createFileRoute("/configuracoes")({
	head: () => ({ meta: [
		{ title: "Configurações · Painel de superadmin" },
		{
			name: "description",
			content: "Provedores de IA (OpenAI/Anthropic), APIs abertas (Open-Meteo, Nominatim, Overpass, OSRM, tiles OSM), hardware e políticas de risco — tudo testável em tempo real."
		},
		{
			property: "og:title",
			content: "Configurações · Painel de superadmin"
		},
		{
			property: "og:description",
			content: "Central de integrações reais da plataforma Agro Risco."
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter$15, "component")
});
var $$splitComponentImporter$14 = () => import("./dispositivos-xO-hUuj8.mjs");
var Route$15 = createFileRoute("/dispositivos")({
	head: () => ({ meta: [
		{ title: "Dispositivos de campo · Agro Risco" },
		{
			name: "description",
			content: "Inventário do parque embarcado: rastreadores ESP32 provisionados, firmware, intervalo de reporte, último contato e telemetria física recebida."
		},
		{
			property: "og:title",
			content: "Dispositivos de campo · Agro Risco"
		},
		{
			property: "og:description",
			content: "Diagnóstico do hardware instalado nos tratores e da telemetria realmente recebida."
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter$14, "component")
});
/**
* Saúde dos três sensores da SAM-001, como o próprio firmware reporta.
* Distingue "sensor com falha" de "dispositivo sem esse sensor" (null) — a
* diferença importa em campo: um pede manutenção, o outro é o hardware que é assim.
*/
var $$splitComponentImporter$13 = () => import("./documentacao-DuF1ox0X.mjs");
var Route$14 = createFileRoute("/documentacao")({
	head: () => ({ meta: [
		{ title: "Documentação · Agro Risco" },
		{
			name: "description",
			content: "Visão geral do produto, arquitetura real de integrações e guia passo a passo de teste físico do rastreador até o alerta na tela."
		},
		{
			property: "og:title",
			content: "Documentação · Agro Risco"
		},
		{
			property: "og:description",
			content: "Guia de arquitetura e teste físico da plataforma Agro Risco."
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter$13, "component")
});
var $$splitComponentImporter$12 = () => import("./fazendas-C3HlccR9.mjs");
var Route$13 = createFileRoute("/fazendas")({
	head: () => ({ meta: [
		{ title: "Clientes, fazendas e frota · Agro Risco" },
		{
			name: "description",
			content: "Cadastro da operação real: clientes segurados, unidades monitoradas, frota e geofences de corpos d'água via Overpass API."
		},
		{
			property: "og:title",
			content: "Clientes, fazendas e frota · Agro Risco"
		},
		{
			property: "og:description",
			content: "Gestão do catálogo real da plataforma Agro Risco."
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter$12, "component")
});
var $$splitComponentImporter$11 = () => import("./mapa-BA0fZ88b.mjs");
var Route$12 = createFileRoute("/mapa")({
	head: () => ({ meta: [
		{ title: "Mapa operacional · Agro Risco" },
		{
			name: "description",
			content: "Mapa da frota agrícola com corpos d'água, geofences, camada de risco e detalhe do equipamento selecionado."
		},
		{
			property: "og:title",
			content: "Mapa operacional · Agro Risco"
		},
		{
			property: "og:description",
			content: "Posição, geofences e risco da frota agrícola em um único mapa."
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter$11, "component")
});
var $$splitComponentImporter$10 = () => import("./painel-CZC0HKFg.mjs");
var Route$11 = createFileRoute("/painel")({
	head: () => ({ meta: [
		{ title: "Dashboard operacional · Agro Risco" },
		{
			name: "description",
			content: "Visão executiva da frota agrícola: críticos agora, alertas não reconhecidos, dispositivos offline, score médio e recomendações proativas da IA."
		},
		{
			property: "og:title",
			content: "Dashboard operacional · Agro Risco"
		},
		{
			property: "og:description",
			content: "Priorização de risco da frota agrícola com mapa, alertas e inteligência operacional."
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter$10, "component")
});
var $$splitComponentImporter$9 = () => import("./portfolio-CmNgjCNk.mjs");
var Route$10 = createFileRoute("/portfolio")({
	head: () => ({ meta: [
		{ title: "Portfólio segurado · Agro Risco" },
		{
			name: "description",
			content: "Visão Sompo do portfólio: exposição agregada por cliente e fazenda, valor segurado sob risco elevado e potencial de redução de sinistralidade."
		},
		{
			property: "og:title",
			content: "Portfólio segurado · Agro Risco"
		},
		{
			property: "og:description",
			content: "Exposição financeira e operacional consolidada da carteira de equipamentos agrícolas."
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter$9, "component")
});
var $$splitComponentImporter$8 = () => import("./provisionamento-DztV_byz.mjs");
var Route$9 = createFileRoute("/provisionamento")({
	head: () => ({ meta: [
		{ title: "Provisionamento de dispositivos · Agro Risco" },
		{
			name: "description",
			content: "Cadastre um rastreador ESP32 físico, gere seu token de ingestão e obtenha o exemplo de requisição pronto para o firmware."
		},
		{
			property: "og:title",
			content: "Provisionamento de dispositivos · Agro Risco"
		},
		{
			property: "og:description",
			content: "Emissão de token por dispositivo para o teste físico em campo."
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter$8, "component")
});
var $$splitComponentImporter$7 = () => import("./recuperar-acesso-Dt_WAMjs.mjs");
var Route$8 = createFileRoute("/recuperar-acesso")({
	head: () => ({ meta: [
		{ title: "Recuperar acesso · Agro Risco" },
		{
			name: "description",
			content: "Redefinição de senha real via Supabase Auth para o login administrativo da plataforma."
		},
		{
			property: "og:title",
			content: "Recuperar acesso · Agro Risco"
		},
		{
			property: "og:description",
			content: "Solicite a redefinição da credencial de acesso à plataforma de risco agrícola."
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter$7, "component")
});
var $$splitComponentImporter$6 = () => import("./relatorios-DcBmwqMN.mjs");
var Route$7 = createFileRoute("/relatorios")({
	head: () => ({ meta: [
		{ title: "Relatórios operacionais · Agro Risco" },
		{
			name: "description",
			content: "Relatórios de exposição, alertas, desempenho da IA e conformidade da telemetria, prontos para exportação em CSV e impressão."
		},
		{
			property: "og:title",
			content: "Relatórios operacionais · Agro Risco"
		},
		{
			property: "og:description",
			content: "Relatórios executivos e técnicos gerados a partir da trilha de auditoria."
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter$6, "component")
});
var $$splitComponentImporter$5 = () => import("./saude-CvP5SNHb.mjs");
var Route$6 = createFileRoute("/saude")({
	head: () => ({ meta: [
		{ title: "Saúde do sistema · Agro Risco" },
		{
			name: "description",
			content: "Observabilidade da plataforma: estado das integrações externas, latência das APIs abertas, frescor da telemetria e degradações ativas."
		},
		{
			property: "og:title",
			content: "Saúde do sistema · Agro Risco"
		},
		{
			property: "og:description",
			content: "Monitoramento das dependências externas e da qualidade dos dados em tempo real."
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter$5, "component")
});
var $$splitComponentImporter$4 = () => import("./selecionar-unidade-nQqh6cqF.mjs");
var Route$5 = createFileRoute("/selecionar-unidade")({
	head: () => ({ meta: [
		{ title: "Selecionar unidade · Agro Risco" },
		{
			name: "description",
			content: "Escolha o cliente segurado e a fazenda que deseja monitorar sem perder o contexto operacional."
		},
		{
			property: "og:title",
			content: "Selecionar unidade · Agro Risco"
		},
		{
			property: "og:description",
			content: "Troca de tenant, cliente e fazenda na plataforma de risco agrícola."
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter$4, "component")
});
var $$splitComponentImporter$3 = () => import("./simulacao-BvivWJYJ.mjs");
var Route$4 = createFileRoute("/simulacao")({
	head: () => ({ meta: [
		{ title: "Ingestão de telemetria · Agro Risco" },
		{
			name: "description",
			content: "Acompanhe os pacotes recebidos de cada rastreador, a origem de cada um (campo ou simulador) e a saúde da ingestão em tempo real."
		},
		{
			property: "og:title",
			content: "Ingestão de telemetria · Agro Risco"
		},
		{
			property: "og:description",
			content: "Monitor da ingestão real de telemetria da frota agrícola."
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter$3, "component")
});
var $$splitComponentImporter$2 = () => import("./usuarios-B0ugkypV.mjs");
var Route$3 = createFileRoute("/usuarios")({
	head: () => ({ meta: [
		{ title: "Usuários e perfis · Painel de superadmin" },
		{
			name: "description",
			content: "Gestão de papéis reais (superadmin/admin/gestor/analista/técnico/condutor) e convite de novos usuários por e-mail."
		},
		{
			property: "og:title",
			content: "Usuários e perfis · Painel de superadmin"
		},
		{
			property: "og:description",
			content: "Controle de acesso da plataforma Agro Risco."
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter$2, "component")
});
var $$splitComponentImporter$1 = () => import("./ia.index-Drjd0tA_.mjs");
var Route$2 = createFileRoute("/ia/")({
	head: () => ({ meta: [
		{ title: "Painel da IA · Agro Risco" },
		{
			name: "description",
			content: "Como a inteligência artificial priorizou a frota: ranking, tendências, confiança, insumos e narrativas em três níveis de leitura."
		},
		{
			property: "og:title",
			content: "Painel da IA · Agro Risco"
		},
		{
			property: "og:description",
			content: "Transparência total da priorização automática e das narrativas geradas."
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter$1, "component")
});
var $$splitComponentImporter = () => import("./ia.inbox-Dr3Y2-B6.mjs");
var Route$1 = createFileRoute("/ia/inbox")({
	head: () => ({ meta: [
		{ title: "Inbox de ações da IA · Agro Risco" },
		{
			name: "description",
			content: "Fila de recomendações da IA para aceitar, rejeitar ou ignorar, com justificativa, insumos, confiança e registro em auditoria."
		},
		{
			property: "og:title",
			content: "Inbox de ações da IA · Agro Risco"
		},
		{
			property: "og:description",
			content: "Decisões humanas sobre recomendações automáticas, sempre reversíveis e rastreáveis."
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter, "component")
});
/** Reconhece o formato REV J sem depender de um campo único. */
function ehPacoteRevJ(corpo) {
	if (!corpo || typeof corpo !== "object") return false;
	const c = corpo;
	return typeof c["sensors"] === "object" || typeof c["imu"] === "object" || typeof c["pressure"] === "object" || typeof c["device"] === "string" && "uptime_ms" in c;
}
var finito = (v) => typeof v === "number" && Number.isFinite(v) ? v : null;
var booleano = (v) => typeof v === "boolean" ? v : null;
/**
* Converte a tensão medida em bar usando a reta do sensor calibrado.
* Sem calibração devolve null — inventar a conversão daria um número plausível
* e errado, que entraria no score como se fosse medida.
*/
function pressaoEmBar(tensaoEntradaV, cal) {
	if (tensaoEntradaV === null) return null;
	const { vMin, vMax, barMin, barMax } = cal;
	if (vMin === null || vMax === null || barMin === null || barMax === null) return null;
	if (vMax === vMin) return null;
	const fracao = (tensaoEntradaV - vMin) / (vMax - vMin);
	if (fracao < -.02 || fracao > 1.02) return null;
	const bar = barMin + fracao * (barMax - barMin);
	return Number(bar.toFixed(2));
}
function normalizarRevJ(pacote, cal) {
	const contrato = {};
	const avisos = [];
	const por = (chave, valor) => {
		if (valor !== null) contrato[chave] = String(valor);
	};
	const s = pacote.sensors ?? {};
	const ds18b20Ok = booleano(s.ds18b20_ok);
	const dht22Ok = booleano(s.dht22_ok);
	const mpu6050Ok = booleano(s.mpu6050_ok);
	if (typeof pacote.device === "string" && pacote.device.trim()) contrato["id"] = pacote.device.trim();
	por("tmotor", finito(pacote.temperature?.ds18b20_c));
	por("tamb", finito(pacote.temperature?.dht22_c));
	por("umid", finito(pacote.humidity_percent));
	por("incl", finito(pacote.imu?.tilt_deg));
	por("vibg", finito(pacote.imu?.vibration_g));
	por("rssi", finito(pacote.wifi_rssi_dbm));
	const pressaoEntradaV = finito(pacote.pressure?.sensor_input_v_est);
	const bar = pressaoEmBar(pressaoEntradaV, cal);
	if (bar !== null) por("pressao", bar);
	else if (pressaoEntradaV !== null) avisos.push("pressão recebida em tensão, sem calibração do sensor cadastrada no dispositivo — não entra no score");
	if (ds18b20Ok === false) avisos.push("DS18B20 sem leitura (falha reportada pelo firmware)");
	if (dht22Ok === false) avisos.push("DHT22 sem leitura (falha reportada pelo firmware)");
	if (mpu6050Ok === false) avisos.push("MPU6050 sem leitura: inclinação e vibração indisponíveis");
	const perfil = typeof pacote.profile === "string" ? pacote.profile : null;
	const simulado = perfil !== "physical";
	if (simulado) avisos.push(perfil === "wokwi" ? "pacote gerado pelo perfil de simulação Wokwi — não é telemetria de campo" : perfil === null ? "pacote sem perfil declarado — tratado como simulado por precaução" : `pacote do perfil "${perfil}" — não é telemetria de campo`);
	return {
		contrato,
		extras: {
			uptimeMs: finito(pacote.uptime_ms),
			perfil,
			alertaDispositivo: booleano(pacote.alert),
			ds18b20Ok,
			dht22Ok,
			mpu6050Ok,
			accelXg: finito(pacote.imu?.ax_g),
			accelYg: finito(pacote.imu?.ay_g),
			accelZg: finito(pacote.imu?.az_g),
			pressaoAdc: finito(pacote.pressure?.adc),
			pressaoGpioV: finito(pacote.pressure?.gpio34_v),
			pressaoEntradaV,
			pressaoUnidade: typeof pacote.pressure?.engineering_unit === "string" ? pacote.pressure.engineering_unit : null
		},
		simulado,
		avisos
	};
}
/**
* Endpoint público de ingestão real de telemetria — o que o SAM-001 (ESP32)
* chama em campo. Autenticado por token de dispositivo (não por sessão de
* usuário): cada rastreador provisionado em /provisionamento recebe um token
* próprio, hasheado no banco.
*
* Aceita querystring (GET-style, como o firmware/Traccar tipicamente envia) ou
* corpo JSON/form-urlencoded — o que for mais simples de implementar no firmware.
*
* Recebe dois blocos de informação:
*   1. POSIÇÃO E MOVIMENTO — GPS NEO-6M, compatível em espírito com o protocolo
*      OsmAnd (mesmos nomes de campo de `pacoteOsmAnd()` em src/dominio/simulador.ts).
*   2. ESTADO DO EQUIPAMENTO — DS18B20 (motor), sensor 0–10 bar (hidráulico),
*      MPU6050 (vibração e inclinação), DHT22 (cabine) e barramento CAN da ECU
*      (RPM, carga, combustível, horímetro, código de falha).
*
* O score é sempre recalculado aqui, no servidor, porque só o servidor enxerga
* clima real (Open-Meteo) e geofences reais (Overpass, /fazendas). O score que o
* firmware calcula a bordo é guardado para conferência, nunca substitui este.
* Nenhuma fonte indisponível vira "sucesso" silencioso.
*/
var POLITICAS_FALLBACK = {
	limiarModerado: 35,
	limiarAlto: 60,
	limiarCritico: 80,
	distanciaAguaCriticaM: 60,
	precipitacaoAlertaMm: 12,
	impactoAlertaG: 3.5,
	minutosOffline: 15,
	agruparAlertas: true,
	silenciarDegradado: false
};
/** Janela de deduplicação de alertas: um rastreador reportando a cada 30 s não pode abrir 120 alertas por hora. */
var JANELA_DEDUPE_MIN = 15;
var G = 9.80665;
function json(status, body) {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "content-type": "application/json" }
	});
}
var Route = createFileRoute("/api/public/telemetria")({ server: { handlers: {
	GET: async () => json(200, {
		ok: true,
		servico: "agro-risco-ingestao-telemetria",
		versao: "2.1.0",
		formatos: {
			"sam-001-rev-j": {
				descricao: "JSON nativo do firmware SAM-001 REV J, reconhecido automaticamente pelo corpo.",
				uso: "POST application/json para /api/public/telemetria?id=<deviceId>&token=<token>",
				observacao: "O token vai na querystring do BACKEND_URL gravado no config.h — o firmware não precisa de alteração de código.",
				perfil: "profile=wokwi marca o pacote como simulado; profile=physical entra como telemetria de campo."
			},
			"contrato-plano": {
				descricao: "Querystring ou JSON plano, para firmwares próprios e testes com curl.",
				uso: "POST /api/public/telemetria?id=..&token=..&tmotor=..&incl=..",
				campos: {
					obrigatorios: ["id", "token"],
					posicao: [
						"lat",
						"lon",
						"timestamp",
						"speed(nós)",
						"vel(km/h)",
						"bearing",
						"altitude",
						"sat",
						"hdop",
						"fix",
						"fallback"
					],
					embarcados: [
						"tmotor(°C)",
						"pressao(bar)",
						"vib(m/s²)",
						"vibg(g)",
						"incl(°)",
						"tamb(°C)",
						"umid(%)",
						"impacto(g)"
					],
					can: [
						"rpm",
						"carga(%)",
						"comb(%)",
						"hmotor(h)",
						"horas(h contínuas)",
						"dtc"
					],
					dispositivo: [
						"vbat(V)",
						"rssi",
						"fw",
						"score_disp",
						"classe"
					]
				}
			}
		},
		notas: ["Sem GPS no pacote, a posição cai para a sede da fazenda do dispositivo e a avaliação sai degradada.", "Pressão só entra no score com a calibração do sensor cadastrada no dispositivo."]
	}),
	POST: async ({ request }) => {
		try {
			const q = new URL(request.url).searchParams;
			let corpo = {};
			/** Payload nativo da SAM-001 REV J, quando o corpo vier nesse formato. */
			let pacoteRevJ = null;
			const ct = request.headers.get("content-type") || "";
			if (ct.includes("application/json")) try {
				const bruto = await request.json();
				if (ehPacoteRevJ(bruto)) pacoteRevJ = bruto;
				else corpo = bruto;
			} catch {}
			else if (ct.includes("x-www-form-urlencoded") || ct.includes("multipart/form-data")) try {
				(await request.formData()).forEach((v, k) => {
					corpo[k] = String(v);
				});
			} catch {}
			const pega = (k) => {
				const v = q.get(k) ?? corpo[k];
				return v === null || v === void 0 || v === "" ? void 0 : String(v);
			};
			const num = (k) => {
				const v = pega(k);
				if (v === void 0) return null;
				const n = Number(v);
				return Number.isFinite(n) ? n : null;
			};
			const deviceId = pega("id") ?? pacoteRevJ?.device?.trim();
			const tokenHeader = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
			const token = pega("token") ?? tokenHeader;
			if (!deviceId || !token) return json(400, {
				ok: false,
				erro: "Parâmetros obrigatórios ausentes: id (deviceId) e token.",
				dica: pacoteRevJ ? "Pacote SAM-001 reconhecido, mas sem token. Grave o token na querystring do BACKEND_URL no config.h: https://<host>/api/public/telemetria?id=<deviceId>&token=<token>" : void 0
			});
			const { supabaseAdmin } = await import("./client.server-C9Htigz1.mjs");
			const { data: disp } = await supabaseAdmin.from("dispositivos_campo").select("*").eq("device_id", deviceId).maybeSingle();
			if (!disp || !disp.ativo) return json(401, {
				ok: false,
				erro: "Dispositivo desconhecido ou inativo."
			});
			if (await hashToken(token) !== disp.token_hash) return json(401, {
				ok: false,
				erro: "Token inválido para este dispositivo."
			});
			const fazendaId = disp.fazenda_id || "";
			const equipamentoId = disp.equipamento_id || "";
			const revJ = pacoteRevJ ? normalizarRevJ(pacoteRevJ, {
				vMin: disp.pressao_v_min,
				vMax: disp.pressao_v_max,
				barMin: disp.pressao_bar_min,
				barMax: disp.pressao_bar_max
			}) : null;
			if (revJ) Object.assign(corpo, revJ.contrato);
			const latLida = num("lat");
			const lonLida = num("lon");
			const temFixReal = latLida !== null && lonLida !== null && !(latLida === 0 && lonLida === 0);
			let sede = null;
			if (!temFixReal && /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(fazendaId)) {
				const { data: faz } = await supabaseAdmin.from("fazendas").select("lat, lon").eq("id", fazendaId).maybeSingle();
				if (faz) sede = {
					lat: faz.lat,
					lon: faz.lon
				};
			}
			if (!temFixReal && !sede) return json(400, {
				ok: false,
				erro: "lat/lon ausentes e o dispositivo não está vinculado a uma fazenda cadastrada em /fazendas — impossível posicionar o pacote."
			});
			const lat = temFixReal ? latLida : sede.lat;
			const lon = temFixReal ? lonLida : sede.lon;
			const speedKnots = num("speed");
			const velDireta = num("vel");
			const velocidadeKmh = velDireta !== null ? Number(velDireta.toFixed(1)) : speedKnots !== null ? Number((speedKnots * 1.852).toFixed(1)) : 0;
			const satelites = num("sat");
			const hdop = num("hdop");
			const rumo = num("bearing") ?? num("rumo");
			const altitudeM = num("altitude");
			const fixValido = temFixReal && (pega("fix") === void 0 ? true : pega("fix") === "1");
			const posicaoFallback = !temFixReal || pega("fallback") === "1";
			const tMotor = num("tmotor");
			const pressaoBar = num("pressao");
			const inclinacao = num("incl");
			const vibMs2 = num("vib");
			const vibGDireto = num("vibg");
			const tAmbiente = num("tamb");
			const umidadeAr = num("umid");
			const vibracaoG = vibGDireto ?? (vibMs2 !== null ? Number((vibMs2 / G).toFixed(3)) : null);
			const rpm = num("rpm");
			const cargaMotor = num("carga");
			const combustivel = num("comb");
			const horasMotor = num("hmotor");
			const horasContinuas = num("horas");
			const codigoFalha = pega("dtc") ?? null;
			const bateriaV = num("vbat") ?? num("batt");
			const rssi = num("rssi");
			const firmware = pega("fw") ?? disp.firmware ?? "";
			const scoreDispositivo = num("score_disp");
			const classeDispositivo = pega("classe") ?? null;
			const impactoG = num("impacto") ?? vibracaoG ?? 1;
			const timestampUnix = num("timestamp");
			const medidoEm = timestampUnix !== null && timestampUnix > 0 ? (/* @__PURE__ */ new Date(timestampUnix * 1e3)).toISOString() : (/* @__PURE__ */ new Date()).toISOString();
			const { data: geos } = await supabaseAdmin.from("geofences").select("pontos, tipo").eq("fazenda_id", fazendaId).eq("ativo", true);
			const relevantes = (geos ?? []).filter((g) => g.tipo !== "declive");
			const distanciaAguaM = relevantes.length ? Math.min(...relevantes.map((g) => distanciaPoligono([lat, lon], g.pontos))) : 999;
			const amb = await climaComCache(lat, lon).catch(() => null);
			const ambienteDegradado = !amb || amb.degradado;
			const features = {
				distanciaAguaM: Number(distanciaAguaM.toFixed(0)),
				precipitacao1hMm: amb?.precipitacao1hMm ?? 0,
				precipitacao24hMm: amb?.precipitacao24hMm ?? 0,
				umidadeSoloPct: amb?.umidadeSoloPct ?? 30,
				declividadePct: 2,
				ventoKmh: amb?.ventoKmh ?? 0,
				picoImpactoG: impactoG,
				velocidadeKmh,
				horasOperacaoContinua: horasContinuas ?? 0
			};
			const temMecanica = tMotor !== null || pressaoBar !== null || inclinacao !== null || vibracaoG !== null || tAmbiente !== null || umidadeAr !== null || rpm !== null || cargaMotor !== null;
			const mecanicas = temMecanica ? {
				temperaturaMotorC: tMotor ?? MECANICAS_NEUTRAS.temperaturaMotorC,
				pressaoOleoBar: pressaoBar ?? MECANICAS_NEUTRAS.pressaoOleoBar,
				inclinacaoGraus: inclinacao ?? MECANICAS_NEUTRAS.inclinacaoGraus,
				vibracaoG: vibracaoG ?? MECANICAS_NEUTRAS.vibracaoG,
				rpmMotor: rpm ?? MECANICAS_NEUTRAS.rpmMotor,
				cargaMotorPct: cargaMotor ?? MECANICAS_NEUTRAS.cargaMotorPct,
				temperaturaAmbienteC: tAmbiente ?? MECANICAS_NEUTRAS.temperaturaAmbienteC,
				umidadeArPct: umidadeAr ?? MECANICAS_NEUTRAS.umidadeArPct
			} : void 0;
			const { data: polLinha } = await supabaseAdmin.from("politicas_risco").select("valor").eq("chave", "global").maybeSingle();
			const politicas = {
				...POLITICAS_FALLBACK,
				...polLinha?.valor ?? {}
			};
			const degradado = ambienteDegradado || !fixValido || posicaoFallback || relevantes.length === 0 || (revJ?.avisos.length ?? 0) > 0;
			const motivoBase = !temFixReal ? "sem fix GNSS: posição aproximada pela sede da fazenda cadastrada" : !fixValido ? "fix GNSS inválido no pacote recebido" : posicaoFallback ? "posição em fallback reportada pelo firmware" : relevantes.length === 0 ? "nenhuma geofence real cadastrada para esta fazenda em /fazendas — distância de água não avaliada com precisão" : ambienteDegradado ? amb?.fonte ?? "fonte ambiental indisponível" : void 0;
			const motivo = [...revJ?.avisos ?? [], ...motivoBase ? [motivoBase] : []].join(" · ") || void 0;
			/**
			* Perfil "wokwi" é bancada, não campo. O projeto inteiro se apoia em nunca
			* misturar dado real com simulado silenciosamente — então o pacote entra
			* marcado como simulado, e o alerta que ele gerar não vai para a fila de
			* quem está no trator.
			*/
			const origemPacote = revJ?.simulado ? "simulado" : "real";
			const fontes = [
				amb ? {
					fonte: amb.fonte,
					coletadoEm: amb.coletadoEm,
					idadeSegundos: amb.idadeSegundos,
					cache: amb.cache,
					celula: amb.celula
				} : {
					fonte: "Open-Meteo indisponível",
					coletadoEm: (/* @__PURE__ */ new Date()).toISOString(),
					idadeSegundos: 0,
					cache: "indisponivel",
					celula: ""
				},
				{
					fonte: relevantes.length ? "Geofences reais (Overpass/manual, /fazendas)" : "Sem geofence real cadastrada",
					coletadoEm: (/* @__PURE__ */ new Date()).toISOString(),
					idadeSegundos: 0,
					cache: relevantes.length ? "hit" : "indisponivel",
					celula: fazendaId
				},
				...temMecanica ? [{
					fonte: "Sensores embarcados SAM-001 (DS18B20, MPU6050, DHT22, pressão 0–10 bar" + (rpm !== null || cargaMotor !== null ? ", CAN" : "") + ")",
					coletadoEm: medidoEm,
					idadeSegundos: 0,
					cache: "hit",
					celula: deviceId
				}] : []
			];
			const avaliacao = avaliar({
				equipamentoId,
				nomeEquipamento: equipamentoId || deviceId,
				features,
				...mecanicas ? { featuresMecanicas: mecanicas } : {},
				...scoreDispositivo !== null ? { scoreDispositivo } : {},
				fontes,
				politicas,
				origem: origemPacote,
				degradado,
				...motivo ? { motivoDegradacao: motivo } : {},
				timestamp: medidoEm
			});
			const brutoSeguro = {
				...Object.fromEntries(q.entries()),
				...corpo,
				...pacoteRevJ ? { revJ: pacoteRevJ } : {}
			};
			delete brutoSeguro["token"];
			await supabaseAdmin.from("eventos_telemetria").insert({
				device_id: deviceId,
				equipamento_id: equipamentoId,
				medido_em: medidoEm,
				lat,
				lon,
				velocidade_kmh: velocidadeKmh,
				rumo,
				altitude_m: altitudeM,
				satelites,
				hdop,
				fix_valido: fixValido,
				posicao_fallback: posicaoFallback,
				pico_impacto_g: impactoG,
				bateria_v: bateriaV,
				rssi_wifi: rssi,
				firmware,
				temperatura_motor_c: tMotor,
				temperatura_ambiente_c: tAmbiente,
				umidade_ar_pct: umidadeAr,
				pressao_bar: pressaoBar,
				vibracao_g: vibracaoG,
				inclinacao_graus: inclinacao,
				rpm_motor: rpm,
				carga_motor_pct: cargaMotor,
				nivel_combustivel_pct: combustivel,
				horas_motor: horasMotor,
				codigo_falha_can: codigoFalha,
				score: avaliacao.score,
				faixa: avaliacao.faixa,
				score_ambiental: avaliacao.scoreAmbiental ?? avaliacao.score,
				score_mecanico: avaliacao.scoreMecanico ?? null,
				score_dispositivo: scoreDispositivo,
				classificacao_dispositivo: classeDispositivo,
				uptime_ms: revJ?.extras.uptimeMs ?? null,
				perfil: revJ?.extras.perfil ?? null,
				alerta_dispositivo: revJ?.extras.alertaDispositivo ?? null,
				ds18b20_ok: revJ?.extras.ds18b20Ok ?? null,
				dht22_ok: revJ?.extras.dht22Ok ?? null,
				mpu6050_ok: revJ?.extras.mpu6050Ok ?? null,
				accel_x_g: revJ?.extras.accelXg ?? null,
				accel_y_g: revJ?.extras.accelYg ?? null,
				accel_z_g: revJ?.extras.accelZg ?? null,
				pressao_adc: revJ?.extras.pressaoAdc ?? null,
				pressao_gpio_v: revJ?.extras.pressaoGpioV ?? null,
				pressao_entrada_v: revJ?.extras.pressaoEntradaV ?? null,
				pressao_unidade: revJ?.extras.pressaoUnidade ?? null,
				bruto: brutoSeguro
			});
			await supabaseAdmin.from("dispositivos_campo").update({
				ultimo_contato: (/* @__PURE__ */ new Date()).toISOString(),
				...bateriaV ? { ultima_bateria_v: bateriaV } : {}
			}).eq("device_id", deviceId);
			const corte = (/* @__PURE__ */ new Date(Date.now() - JANELA_DEDUPE_MIN * 6e4)).toISOString();
			/** Evita enxurrada: um alerta aberto do mesmo eixo na janela recente absorve os pacotes seguintes. */
			const jaAberto = async (eixo) => {
				const { data } = await supabaseAdmin.from("alertas_campo").select("id").eq("device_id", deviceId).eq("eixo", eixo).in("estado", [
					"novo",
					"reconhecido",
					"em_tratativa"
				]).gte("criado_em", corte).limit(1);
				return (data ?? []).length > 0;
			};
			const eixoDominante = avaliacao.scoreMecanico !== void 0 && avaliacao.scoreMecanico > (avaliacao.scoreAmbiental ?? 0) ? "mecanico" : "ambiental";
			const alertaRisco = (avaliacao.faixa === "alto" || avaliacao.faixa === "critico") && !await jaAberto(eixoDominante);
			if (alertaRisco) {
				const principal = avaliacao.drivers[0];
				await supabaseAdmin.from("alertas_campo").insert({
					device_id: deviceId,
					equipamento_id: equipamentoId,
					fazenda_id: fazendaId,
					severidade: avaliacao.faixa === "critico" ? "critico" : "alto",
					eixo: eixoDominante,
					titulo: `${equipamentoId || deviceId} em risco ${avaliacao.faixa} · ${principal.rotulo}`,
					contexto: `Score ${avaliacao.score} (ambiental ${avaliacao.scoreAmbiental ?? avaliacao.score}${avaliacao.scoreMecanico !== void 0 ? ` · mecânico ${avaliacao.scoreMecanico}` : ""}) · ${principal.rotulo} ${principal.valor} ${principal.unidade} · água ${features.distanciaAguaM} m · solo ${features.umidadeSoloPct}%`,
					recomendacao: avaliacao.recomendacao.acao,
					estado: "novo",
					origem: origemPacote,
					degradado
				});
			}
			const alertaFalha = codigoFalha !== null && codigoFalha !== "" && !await jaAberto("can");
			if (alertaFalha) await supabaseAdmin.from("alertas_campo").insert({
				device_id: deviceId,
				equipamento_id: equipamentoId,
				fazenda_id: fazendaId,
				severidade: "alto",
				eixo: "can",
				codigo_falha_can: codigoFalha,
				titulo: `Código de falha ${codigoFalha} na ECU de ${equipamentoId || deviceId}`,
				contexto: `Reportado pelo barramento CAN em ${new Date(medidoEm).toLocaleString("pt-BR")}. Este código vem da própria ECU do fabricante — não é uma estimativa da plataforma.`,
				recomendacao: "Encaminhar para diagnóstico na manutenção com o código informado.",
				estado: "novo",
				origem: origemPacote,
				degradado: false
			});
			try {
				await supabaseAdmin.from("auditoria").insert({
					ator: `dispositivo:${deviceId}`,
					perfil: "sistema",
					tipo: "ingestao",
					entidade: "eventos_telemetria",
					entidade_id: deviceId,
					resumo: `Telemetria real recebida de ${deviceId}: score ${avaliacao.score} (${avaliacao.faixa})`,
					insumos: {
						lat,
						lon,
						velocidadeKmh,
						satelites,
						hdop,
						mecanicas: mecanicas ?? null,
						codigoFalha: codigoFalha ?? null
					},
					saidas: {
						score: avaliacao.score,
						faixa: avaliacao.faixa,
						scoreAmbiental: avaliacao.scoreAmbiental ?? avaliacao.score,
						scoreMecanico: avaliacao.scoreMecanico ?? null,
						scoreDispositivo
					},
					origem: origemPacote,
					dados_sinteticos: origemPacote === "simulado",
					chave: `ing:${deviceId}:${medidoEm}`
				});
			} catch {}
			return json(200, {
				ok: true,
				deviceId,
				equipamentoId,
				score: avaliacao.score,
				faixa: avaliacao.faixa,
				scoreAmbiental: avaliacao.scoreAmbiental ?? avaliacao.score,
				scoreMecanico: avaliacao.scoreMecanico ?? null,
				driverDominante: avaliacao.drivers[0]?.rotulo ?? null,
				recomendacao: avaliacao.recomendacao.acao,
				narrativaCondutor: avaliacao.recomendacao.narrativaCondutor,
				alertaAberto: alertaRisco || alertaFalha,
				perfil: revJ?.extras.perfil ?? null,
				origem: origemPacote,
				avisos: revJ?.avisos ?? [],
				degradado,
				motivoDegradacao: motivo ?? null
			});
		} catch (e) {
			console.error("[ingestao-telemetria]", e);
			return json(500, {
				ok: false,
				erro: e instanceof Error ? e.message : "Erro interno ao processar telemetria."
			});
		}
	}
} } });
var IndexRoute = Route$22.update({
	id: "/",
	path: "/",
	getParentRoute: () => Route$23
});
var AcessoLocalRoute = Route$21.update({
	id: "/acesso-local",
	path: "/acesso-local",
	getParentRoute: () => Route$23
});
var AuditoriaRoute = Route$20.update({
	id: "/auditoria",
	path: "/auditoria",
	getParentRoute: () => Route$23
});
var Campo3dRoute = Route$19.update({
	id: "/campo-3d",
	path: "/campo-3d",
	getParentRoute: () => Route$23
});
var CompararRoute = Route$18.update({
	id: "/comparar",
	path: "/comparar",
	getParentRoute: () => Route$23
});
var CondutorRoute = Route$17.update({
	id: "/condutor",
	path: "/condutor",
	getParentRoute: () => Route$23
});
var ConfiguracoesRoute = Route$16.update({
	id: "/configuracoes",
	path: "/configuracoes",
	getParentRoute: () => Route$23
});
var DispositivosRoute = Route$15.update({
	id: "/dispositivos",
	path: "/dispositivos",
	getParentRoute: () => Route$23
});
var DocumentacaoRoute = Route$14.update({
	id: "/documentacao",
	path: "/documentacao",
	getParentRoute: () => Route$23
});
var FazendasRoute = Route$13.update({
	id: "/fazendas",
	path: "/fazendas",
	getParentRoute: () => Route$23
});
var MapaRoute = Route$12.update({
	id: "/mapa",
	path: "/mapa",
	getParentRoute: () => Route$23
});
var PainelRoute = Route$11.update({
	id: "/painel",
	path: "/painel",
	getParentRoute: () => Route$23
});
var PortfolioRoute = Route$10.update({
	id: "/portfolio",
	path: "/portfolio",
	getParentRoute: () => Route$23
});
var ProvisionamentoRoute = Route$9.update({
	id: "/provisionamento",
	path: "/provisionamento",
	getParentRoute: () => Route$23
});
var RecuperarAcessoRoute = Route$8.update({
	id: "/recuperar-acesso",
	path: "/recuperar-acesso",
	getParentRoute: () => Route$23
});
var RelatoriosRoute = Route$7.update({
	id: "/relatorios",
	path: "/relatorios",
	getParentRoute: () => Route$23
});
var SaudeRoute = Route$6.update({
	id: "/saude",
	path: "/saude",
	getParentRoute: () => Route$23
});
var SelecionarUnidadeRoute = Route$5.update({
	id: "/selecionar-unidade",
	path: "/selecionar-unidade",
	getParentRoute: () => Route$23
});
var SimulacaoRoute = Route$4.update({
	id: "/simulacao",
	path: "/simulacao",
	getParentRoute: () => Route$23
});
var UsuariosRoute = Route$3.update({
	id: "/usuarios",
	path: "/usuarios",
	getParentRoute: () => Route$23
});
var AlertasIndexRoute = Route$25.update({
	id: "/alertas/",
	path: "/alertas/",
	getParentRoute: () => Route$23
});
var AlertasIdRoute = Route$24.update({
	id: "/alertas/$id",
	path: "/alertas/$id",
	getParentRoute: () => Route$23
});
var EquipamentosIndexRoute = Route$27.update({
	id: "/equipamentos/",
	path: "/equipamentos/",
	getParentRoute: () => Route$23
});
var EquipamentosIdRoute = Route$26.update({
	id: "/equipamentos/$id",
	path: "/equipamentos/$id",
	getParentRoute: () => Route$23
});
var IaIndexRoute = Route$2.update({
	id: "/ia/",
	path: "/ia/",
	getParentRoute: () => Route$23
});
var rootRouteChildren = {
	IndexRoute,
	AcessoLocalRoute,
	AuditoriaRoute,
	Campo3dRoute,
	CompararRoute,
	CondutorRoute,
	ConfiguracoesRoute,
	DispositivosRoute,
	DocumentacaoRoute,
	FazendasRoute,
	MapaRoute,
	PainelRoute,
	PortfolioRoute,
	ProvisionamentoRoute,
	RecuperarAcessoRoute,
	RelatoriosRoute,
	SaudeRoute,
	SelecionarUnidadeRoute,
	SimulacaoRoute,
	UsuariosRoute,
	AlertasIdRoute,
	EquipamentosIdRoute,
	IaInboxRoute: Route$1.update({
		id: "/ia/inbox",
		path: "/ia/inbox",
		getParentRoute: () => Route$23
	}),
	AlertasIndexRoute,
	EquipamentosIndexRoute,
	IaIndexRoute,
	ApiPublicTelemetriaRoute: Route.update({
		id: "/api/public/telemetria",
		path: "/api/public/telemetria",
		getParentRoute: () => Route$23
	})
};
var routeTree = Route$23._addFileChildren(rootRouteChildren)._addFileTypes();
var getRouter = () => {
	return createRouter({
		routeTree,
		context: { queryClient: new QueryClient() },
		scrollRestoration: true,
		defaultPreloadStaleTime: 0
	});
};
//#endregion
export { getRouter };
