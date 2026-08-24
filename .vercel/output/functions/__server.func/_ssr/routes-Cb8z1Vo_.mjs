import { i as __toESM } from "../_runtime.mjs";
import { n as require_react, r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { Et as ArrowRight, J as LoaderCircle, S as ShieldCheck, rt as FlaskConical } from "../_libs/lucide-react.mjs";
import { t as Botao } from "./comuns-B02plO_7.mjs";
import { t as supabase } from "./client-BH36c4Ch.mjs";
import { g as Link, v as useNavigate } from "../_libs/@tanstack/react-router+[...].mjs";
import { f as meuPerfil } from "./admin.functions-DRygc-UJ.mjs";
import { _ as useEstado, v as useMotor } from "./estado-DEL90OQy.mjs";
import { s as usandoCredencialPadrao, t as autenticarLocalmente } from "./acesso-local-ra61w6UE.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/routes-Cb8z1Vo_.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
var ROLE_PARA_PERFIL = {
	superadmin: "admin",
	admin: "admin",
	gestor: "gestor",
	analista: "analista",
	tecnico: "tecnico",
	condutor: "condutor"
};
function Login() {
	const motor = useMotor();
	const estado = useEstado();
	const navigate = useNavigate();
	const [email, setEmail] = (0, import_react.useState)("");
	const [senha, setSenha] = (0, import_react.useState)("");
	const [erro, setErro] = (0, import_react.useState)(null);
	const [carregando, setCarregando] = (0, import_react.useState)(false);
	const [padraoEmUso, setPadraoEmUso] = (0, import_react.useState)(false);
	(0, import_react.useEffect)(() => setPadraoEmUso(usandoCredencialPadrao()), []);
	/**
	* Entrada pelo acesso local (src/dominio/acesso-local.ts): destrava a
	* interface sem Supabase. Não recebe `real: true` — as serverFn de admin
	* continuam exigindo JWT do servidor, e a sessão fica marcada como local
	* no cabeçalho para ninguém confundir os dois níveis de acesso.
	*/
	const entrarLocalmente = async () => {
		if (!await autenticarLocalmente(email, senha)) return false;
		const usuario = {
			id: "acesso-local",
			nome: "Superadministrador (acesso local)",
			email: email.trim().toLowerCase(),
			perfil: "admin",
			fazendasPermitidas: [],
			ativo: true
		};
		motor?.entrar(usuario, { origem: "local" });
		navigate({ to: "/painel" });
		return true;
	};
	const entrar = async (e) => {
		e.preventDefault();
		setErro(null);
		setCarregando(true);
		try {
			let data = null;
			try {
				const r = await supabase.auth.signInWithPassword({
					email,
					password: senha
				});
				if (!r.error && r.data.session) data = r.data;
			} catch {}
			if (!data?.session) {
				if (await entrarLocalmente()) return;
				setErro("E-mail ou senha inválidos.");
				return;
			}
			const meu = await meuPerfil().catch(() => null);
			if (!meu) {
				if (await entrarLocalmente()) return;
				setErro("Autenticado no Supabase, mas o servidor não respondeu — faltam as variáveis de ambiente na Vercel. Use a credencial de acesso local para entrar enquanto isso.");
				await supabase.auth.signOut();
				return;
			}
			if (!meu.papeis.length) {
				setErro("Este usuário não tem nenhum papel atribuído na plataforma. Peça a um superadmin para liberar acesso em /usuarios.");
				await supabase.auth.signOut();
				return;
			}
			const perfilView = ROLE_PARA_PERFIL[meu.papeis.includes("superadmin") ? "superadmin" : meu.papeis.includes("admin") ? "admin" : meu.papeis[0]] ?? "gestor";
			const fazendasPermitidas = meu.perfil?.fazendas_permitidas ?? [];
			const usuario = {
				id: data.session.user.id,
				nome: meu.perfil?.nome ?? data.session.user.email ?? "Usuário",
				email: data.session.user.email ?? email,
				perfil: perfilView,
				fazendasPermitidas,
				ativo: meu.perfil?.ativo ?? true
			};
			motor?.entrar(usuario, {
				real: true,
				origem: "supabase",
				authUserId: data.session.user.id
			});
			navigate({ to: perfilView === "condutor" ? "/condutor" : "/painel" });
		} catch (ex) {
			setErro(ex instanceof Error ? ex.message : "Falha inesperada ao entrar.");
		} finally {
			setCarregando(false);
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "grid min-h-screen grid-cols-1 lg:grid-cols-2",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
			className: "hidden flex-col justify-between border-r border-linha bg-painel p-10 lg:flex",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, {
						className: "size-6 text-primary",
						"aria-hidden": true
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "text-sm font-semibold",
						children: "Agro Risco · Farm Guardian AI"
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "max-w-lg",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
							className: "text-3xl font-semibold leading-tight",
							children: "Prevenção de perdas em equipamentos agrícolas segurados, com telemetria de baixo custo e IA explicável."
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-4 text-sm text-muted-foreground",
							children: "Tratores antigos sem telemetria nativa recebem um módulo ESP32 com GNSS e IMU alimentado pela bateria de 12 V. A telemetria chega ao endpoint de ingestão real, é enriquecida com dados ambientais abertos (Open-Meteo, Overpass, Nominatim) e transformada em score de risco explicável, alerta e recomendação acionável — com ou sem IA generativa configurada."
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("ul", {
							className: "mt-6 space-y-2 text-sm text-muted-foreground",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: "• Eixo do MVP: proximidade de água e terreno crítico" }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: "• Toda decisão da IA é auditável, reversível e rastreável" }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: "• Acesso único de superadmin; demais perfis são lentes de visualização internas" })
							]
						})
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "flex items-center gap-2 text-xs text-muted-foreground",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(FlaskConical, {
						className: "size-4 text-simulado",
						"aria-hidden": true
					}), "O modelo de score foi calibrado com dados sintéticos e não constitui estimativa atuarial."]
				})
			]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("section", {
			className: "flex items-center justify-center p-6",
			id: "conteudo",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "w-full max-w-md",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
						className: "text-xl font-semibold",
						children: "Acesso administrativo"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-1 text-xs text-muted-foreground",
						children: "Login único, real, autenticado via Supabase Auth. Não há cadastro público — credenciais são emitidas pelo superadmin."
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
						className: "mt-5 space-y-3",
						onSubmit: (e) => void entrar(e),
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "block text-xs font-medium text-muted-foreground",
								children: ["Usuário ou e-mail", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									value: email,
									onChange: (e) => setEmail(e.target.value),
									type: "text",
									required: true,
									autoFocus: true,
									className: "mt-1 h-10 w-full rounded-md border border-input bg-superficie px-3 text-sm text-foreground",
									autoComplete: "username"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "block text-xs font-medium text-muted-foreground",
								children: ["Senha", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									value: senha,
									onChange: (e) => setSenha(e.target.value),
									type: "password",
									required: true,
									className: "mt-1 h-10 w-full rounded-md border border-input bg-superficie px-3 text-sm text-foreground",
									autoComplete: "current-password"
								})]
							}),
							erro && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								role: "alert",
								className: "rounded-md border border-risco-critico/40 bg-risco-critico-fraco px-3 py-2 text-xs text-risco-critico",
								children: erro
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
								type: "submit",
								variante: "primario",
								className: "w-full",
								disabled: carregando,
								children: carregando ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, {
									className: "size-4 animate-spin",
									"aria-hidden": true
								}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: ["Entrar ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ArrowRight, {
									className: "size-4",
									"aria-hidden": true
								})] })
							})
						]
					}),
					padraoEmUso && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mt-4 rounded-md border border-risco-moderado/40 bg-risco-moderado-fraco px-3 py-2 text-[11px] text-risco-moderado",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "Acesso local com credencial de fábrica." }),
							" Ela viaja no código público do site — enquanto não for trocada em",
							" ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
								to: "/acesso-local",
								className: "underline underline-offset-2",
								children: "/acesso-local"
							}),
							", considere este endereço acessível a quem conhecer o padrão."
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mt-6 flex items-center justify-between text-xs",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
							to: "/recuperar-acesso",
							className: "text-primary underline-offset-4 hover:underline",
							children: "Esqueci minha senha"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
							to: "/documentacao",
							className: "text-muted-foreground underline-offset-4 hover:underline",
							children: "Documentação do projeto"
						})]
					}),
					estado.sessao && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "mt-4 text-xs text-muted-foreground",
						children: [
							"Sessão ativa de ",
							estado.sessao.usuario.nome,
							".",
							" ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
								to: "/painel",
								className: "text-primary underline-offset-4 hover:underline",
								children: "Continuar"
							})
						]
					})
				]
			})
		})]
	});
}
//#endregion
export { Login as component };
